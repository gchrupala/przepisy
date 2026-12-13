// Sync with a JSON file in a private GitHub repository, through the GitHub
// REST API and a fine-grained personal access token. Each push is a commit,
// so the repository keeps the history of the data.
//
// One repository can hold the data of several people and apps: each person
// has a folder, and each app a file in it, such as grzegorz/przepisy.json and
// zosia/maxapki.json (MaxApki, https://github.com/gchrupala/Anki).
// parsePerson turns a name into the name of the folder, the same way in all
// the apps.
//
// The user's own photos are files next to the data, one per photo:
// <person>/przepisy-zdjecia/<id>.jpg. The data name them (item.photos).

import { mergeDocs, parseDoc, photoGone, photoIds, settledDeletions, stableJson } from './store.js';

const API = 'https://api.github.com';
export const SYNC_FILE = 'przepisy.json';
export const PHOTO_DIR = 'przepisy-zdjecia';

// kind: 'auth' (bad or expired token), 'forbidden' (no write access),
// 'notFound' (no such repository or no access to it), 'public' (the
// repository is public), 'conflict' (the file changed meanwhile),
// 'network' (offline or unreachable), 'bad' (anything else).
export class SyncError extends Error {
  constructor(kind, status = 0) {
    super(kind);
    this.kind = kind;
    this.status = status;
  }
}

const KIND_BY_STATUS = { 401: 'auth', 403: 'forbidden', 404: 'notFound', 409: 'conflict', 422: 'conflict' };

// "https://github.com/owner/name(.git)" or "owner/name" -> "owner/name", or
// null when it is neither.
export function parseRepo(input) {
  const s = String(input ?? '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '');
  return /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(s) ? s : null;
}

// A person's name -> the name of their folder: lower case, letters and
// digits of any script, anything else as a single hyphen; null when nothing
// is left. The same in every app that shares the repository.
export function parsePerson(input) {
  const s = String(input ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+/, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return s || null;
}

// The data file of a person (a name from parsePerson).
export const syncPath = (person) => `${person}/${SYNC_FILE}`;

// A photo of a person.
export const photoPath = (person, id) => `${person}/${PHOTO_DIR}/${id}.jpg`;

// A path in the repository, for an address: each part encoded.
const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

// Bytes and UTF-8 text <-> base64, which the contents API uses.
export function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export const toBase64 = (text) => bytesToBase64(new TextEncoder().encode(text));

export function fromBase64(b64) {
  const binary = atob(String(b64).replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

function gitHubClient(token, fetchFn = (...a) => globalThis.fetch(...a)) {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  return {
    // no-store: a cached GET would return an old sha right after a push.
    async call(url, options = {}) {
      try {
        return await fetchFn(url, { cache: 'no-store', ...options, headers: { ...headers, ...options.headers } });
      } catch {
        throw new SyncError('network');
      }
    },
    fail(res) {
      throw new SyncError(KIND_BY_STATUS[res.status] ?? 'bad', res.status);
    },
  };
}

export function gitHubRemote({ repo, token, path, fetch }) {
  const { call, fail } = gitHubClient(token, fetch);
  const fileUrl = `${API}/repos/${repo}/contents/${encodePath(path)}`;

  return {
    // The repository must exist, be reachable with the token and be private.
    async checkRepo() {
      const res = await call(`${API}/repos/${repo}`);
      if (!res.ok) fail(res);
      const info = await res.json();
      if (!info.private) throw new SyncError('public');
    },

    // { doc, sha } of the data file, or null when there is none yet.
    async pull() {
      const res = await call(fileUrl);
      if (res.status === 404) return null;
      if (!res.ok) fail(res);
      const meta = await res.json();
      let text = meta.content ? fromBase64(meta.content) : null;
      if (text === null) {
        // Files over 1 MB come without content; fetch them raw.
        const raw = await call(fileUrl, { headers: { Accept: 'application/vnd.github.raw+json' } });
        if (!raw.ok) fail(raw);
        text = await raw.text();
      }
      let doc;
      try {
        doc = JSON.parse(text);
      } catch {
        throw new SyncError('bad');
      }
      return { doc, sha: meta.sha };
    },

    // Writes the file; sha is the version it replaces (none for a new file).
    async push(doc, sha, message) {
      const body = { message, content: toBase64(`${JSON.stringify(doc, null, 1)}\n`) };
      if (sha) body.sha = sha;
      const res = await call(fileUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) fail(res);
      return (await res.json()).content?.sha ?? null;
    },
  };
}

// The photos of a person in the repository.
export function gitHubPhotos({ repo, token, person, fetch }) {
  const { call, fail } = gitHubClient(token, fetch);
  const dirUrl = `${API}/repos/${repo}/contents/${encodePath(`${person}/${PHOTO_DIR}`)}`;
  const fileUrl = (id) => `${API}/repos/${repo}/contents/${encodePath(photoPath(person, id))}`;
  const json = { 'Content-Type': 'application/json' };

  return {
    // [{ id, sha }] of the photos in the repository.
    async list() {
      const res = await call(dirUrl);
      if (res.status === 404) return [];
      if (!res.ok) fail(res);
      const entries = await res.json();
      return (Array.isArray(entries) ? entries : [])
        .filter((e) => e?.type === 'file' && /\.jpg$/.test(e.name))
        .map((e) => ({ id: e.name.slice(0, -4), sha: e.sha }));
    },

    // A photo as a JPEG Blob, or null when there is no such file (yet).
    async get(id) {
      const res = await call(fileUrl(id), { headers: { Accept: 'application/vnd.github.raw+json' } });
      if (res.status === 404) return null;
      if (!res.ok) fail(res);
      return new Blob([await res.arrayBuffer()], { type: 'image/jpeg' });
    },

    // Uploads a photo (bytes). Photos never change, so a file that is
    // already there counts as sent. A commit that lost a race with another
    // (409) is tried again.
    async put(id, bytes) {
      const body = JSON.stringify({ message: `Przepisy: zdjęcie ${id}`, content: bytesToBase64(bytes) });
      for (let attempt = 1; ; attempt++) {
        const res = await call(fileUrl(id), { method: 'PUT', headers: json, body });
        if (res.ok || res.status === 422) return;
        if (res.status !== 409 || attempt >= 3) fail(res);
      }
    },

    // Deletes a photo; sha from list(). One that is already gone is fine.
    async remove(id, sha) {
      const body = JSON.stringify({ message: `Przepisy: usunięte zdjęcie ${id}`, sha });
      const res = await call(fileUrl(id), { method: 'DELETE', headers: json, body });
      if (!res.ok && res.status !== 404) fail(res);
    },
  };
}

// Photos added on this device go up before the data that name them, so
// that other devices find them. Ones in no recipe (deleted before they were
// sent) stay here. local: the photos on this device,
//   { list() -> [{ id, item, uploaded }], bytes(id) -> Uint8Array | null,
//     markUploaded(id), remove(id) }.
// Returns the number sent.
export async function uploadPhotos({ photos, local, doc }) {
  const referenced = photoIds(doc);
  let sent = 0;
  for (const p of await local.list()) {
    if (p.uploaded || !referenced.has(p.id)) continue;
    const bytes = await local.bytes(p.id);
    if (bytes) {
      await photos.put(p.id, bytes);
      sent += 1;
    }
    await local.markUploaded(p.id);
  }
  return sent;
}

// Photos deleted for good (photoGone) go from this device and from the
// repository. The repository is only listed when there are deletions it
// has not been checked for: settled is the count of settled deletions at
// the last check (settledDeletions). Returns the count to keep for the next
// time.
export async function prunePhotos({ photos, local, doc, now, settled = -1 }) {
  const referenced = photoIds(doc);
  const mine = await local.list();
  const itemOf = new Map(mine.map((p) => [p.id, p.item]));
  for (const p of mine) if (photoGone(doc, p.id, p.item, now, referenced)) await local.remove(p.id);
  const count = settledDeletions(doc, now);
  if (count === settled) return settled;
  for (const f of await photos.list()) {
    if (photoGone(doc, f.id, itemOf.get(f.id), now, referenced)) await photos.remove(f.id, f.sha);
  }
  return count;
}

// One sync: pull the file, merge it with the local data, apply the result
// locally and push it when the file differs. If the file changed between
// pull and push, start again (up to three times).
export async function syncOnce({ remote, getLocal, apply, now = Date.now() }) {
  for (let attempt = 1; ; attempt++) {
    const pulled = await remote.pull();
    const remoteDoc = pulled ? parseDoc(pulled.doc) : null;
    if (pulled && !remoteDoc) throw new SyncError('bad');
    const merged = mergeDocs(getLocal(), remoteDoc);
    apply(merged);
    if (remoteDoc && stableJson(merged) === stableJson(remoteDoc)) return { pushed: false };
    try {
      await remote.push(merged, pulled?.sha, `Przepisy: ${new Date(now).toISOString()}`);
      return { pushed: true };
    } catch (e) {
      if (e.kind !== 'conflict' || attempt >= 3) throw e;
    }
  }
}
