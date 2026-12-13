import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/store.js';
import {
  bytesToBase64,
  fromBase64,
  gitHubPhotos,
  gitHubRemote,
  parsePerson,
  parseRepo,
  photoPath,
  prunePhotos,
  SyncError,
  syncOnce,
  syncPath,
  toBase64,
  uploadPhotos,
} from '../js/sync.js';

const T0 = new Date(2026, 10, 7, 12, 0, 0).getTime();
const min = (n) => T0 + n * 60000;

// An in-memory stand-in for the data file on GitHub.
function fakeRemote() {
  const file = { doc: null, sha: null, version: 0 };
  return {
    file,
    async pull() {
      return file.doc ? { doc: structuredClone(file.doc), sha: file.sha } : null;
    },
    async push(doc, sha) {
      if ((sha ?? null) !== file.sha) throw new SyncError('conflict', 409);
      file.version += 1;
      file.doc = structuredClone(doc);
      file.sha = `sha${file.version}`;
      return file.sha;
    },
  };
}

function device() {
  const d = {
    doc: S.emptyDoc(),
    sync: (remote, now) => syncOnce({ remote, getLocal: () => d.doc, apply: (doc) => (d.doc = doc), now }),
  };
  return d;
}

test('repository names, folders and base64 with Polish letters', () => {
  assert.equal(parseRepo(' https://github.com/gchrupala/app-data.git/ '), 'gchrupala/app-data');
  assert.equal(parseRepo('app-data'), null);
  assert.equal(parsePerson(' Grzegorz  Chrupała '), 'grzegorz-chrupała');
  assert.equal(parsePerson(' - / '), null);
  assert.equal(syncPath('grzegorz'), 'grzegorz/przepisy.json');
  const text = '{"title":"Żółta łódź"}';
  assert.equal(fromBase64(toBase64(text)), text);
});

test('two devices end with the same links; nothing is pushed when nothing changed', async () => {
  const remote = fakeRemote();
  const phone = device();
  const laptop = device();
  S.addItem(phone.doc, { url: 'https://example.com/a' }, min(0));
  assert.deepEqual(await phone.sync(remote, min(1)), { pushed: true });
  S.addItem(laptop.doc, { url: 'https://example.com/b' }, min(2));
  await laptop.sync(remote, min(3));
  await phone.sync(remote, min(4));
  assert.equal(phone.doc.items.length, 2);
  assert.equal(S.stableJson(phone.doc), S.stableJson(laptop.doc));
  assert.deepEqual(await laptop.sync(remote, min(5)), { pushed: false });
  assert.equal(remote.file.version, 2);
});

test('a push that loses a race pulls again and merges', async () => {
  const remote = fakeRemote();
  const phone = device();
  S.addItem(phone.doc, { url: 'https://example.com/a' }, min(0));
  const realPush = remote.push;
  let raced = false;
  remote.push = async (doc, sha) => {
    if (!raced) {
      raced = true;
      remote.file.doc = { przepisy: 1, items: [{ id: 'x', url: 'https://example.com/x', addedAt: 1, updatedAt: 1 }], tombstones: {} };
      remote.file.sha = 'other';
    }
    return realPush(doc, sha);
  };
  await phone.sync(remote, min(1));
  assert.deepEqual(remote.file.doc.items.map((i) => i.url), ['https://example.com/x', 'https://example.com/a']);
});

test('a file that is not a Przepisy document stops the sync', async () => {
  const remote = fakeRemote();
  remote.file.doc = { machines: [] };
  remote.file.sha = 's';
  await assert.rejects(device().sync(remote, min(0)), (e) => e.kind === 'bad');
});

test('the GitHub remote: errors by status, private repositories only, pushes with sha', async () => {
  const calls = [];
  const responses = [];
  const fetch = async (url, options) => {
    calls.push({ url, options });
    const [status, body] = responses.shift();
    return { ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) };
  };
  const remote = gitHubRemote({ repo: 'o/r', token: 't', path: 'grzegorz-chrupała/przepisy.json', fetch });
  responses.push([200, { private: false }]);
  await assert.rejects(remote.checkRepo(), (e) => e.kind === 'public');
  responses.push([401, {}]);
  await assert.rejects(remote.checkRepo(), (e) => e.kind === 'auth');
  responses.push([404, {}]);
  assert.equal(await remote.pull(), null);
  assert.match(calls.at(-1).url, /contents\/grzegorz-chrupa%C5%82a\/przepisy\.json$/);
  responses.push([201, { content: { sha: 'new' } }]);
  assert.equal(await remote.push(S.emptyDoc(), 'old', 'msg'), 'new');
  const body = JSON.parse(calls.at(-1).options.body);
  assert.equal(body.sha, 'old');
  assert.equal(JSON.parse(fromBase64(body.content)).przepisy, 1);
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer t');
});

test('the photos on GitHub: paths, listing, a file already there, races and deleted files', async () => {
  const calls = [];
  const responses = [];
  const fetch = async (url, options) => {
    calls.push({ url, options });
    const [status, body] = responses.shift();
    return { ok: status < 300, status, json: async () => body, arrayBuffer: async () => new Uint8Array(body ?? []).buffer };
  };
  const photos = gitHubPhotos({ repo: 'o/r', token: 't', person: 'zosia', fetch });
  assert.equal(photoPath('zosia', 'p1-aaaaaa'), 'zosia/przepisy-zdjecia/p1-aaaaaa.jpg');

  responses.push([404, {}]);
  assert.deepEqual(await photos.list(), []);
  assert.match(calls.at(-1).url, /\/repos\/o\/r\/contents\/zosia\/przepisy-zdjecia$/);
  responses.push([200, [{ type: 'file', name: 'p1-aaaaaa.jpg', sha: 's1' }, { type: 'dir', name: 'x' }, { type: 'file', name: 'notatka.txt' }]]);
  assert.deepEqual(await photos.list(), [{ id: 'p1-aaaaaa', sha: 's1' }]);

  responses.push([200, [0xff, 0xd8, 0xff]]);
  const blob = await photos.get('p1-aaaaaa');
  assert.equal(blob.type, 'image/jpeg');
  assert.equal(blob.size, 3);
  assert.equal(calls.at(-1).options.headers.Accept, 'application/vnd.github.raw+json');
  assert.match(calls.at(-1).url, /contents\/zosia\/przepisy-zdjecia\/p1-aaaaaa\.jpg$/);
  responses.push([404, {}]);
  assert.equal(await photos.get('p2-bbbbbb'), null);

  const bytes = new Uint8Array([1, 2, 3, 250]);
  responses.push([409, {}], [201, {}]);
  await photos.put('p2-bbbbbb', bytes);
  const put = calls.at(-1);
  assert.equal(put.options.method, 'PUT');
  assert.equal(JSON.parse(put.options.body).content, bytesToBase64(bytes));
  assert.equal(JSON.parse(put.options.body).sha, undefined);
  responses.push([422, {}]); // already there
  await photos.put('p2-bbbbbb', bytes);
  responses.push([401, {}]);
  await assert.rejects(photos.put('p2-bbbbbb', bytes), (e) => e.kind === 'auth');

  responses.push([200, {}]);
  await photos.remove('p1-aaaaaa', 's1');
  assert.equal(calls.at(-1).options.method, 'DELETE');
  assert.equal(JSON.parse(calls.at(-1).options.body).sha, 's1');
  responses.push([404, {}]);
  await photos.remove('p1-aaaaaa', 's1');
});

// The photos on a device and in the repository, in memory.
function fakePhotos() {
  const repo = new Map();
  const local = new Map();
  const listed = { count: 0 };
  return {
    repo,
    local,
    listed,
    photos: {
      async list() {
        listed.count += 1;
        return [...repo.keys()].map((id) => ({ id, sha: `sha-${id}` }));
      },
      async put(id, bytes) {
        repo.set(id, bytes);
      },
      async remove(id) {
        repo.delete(id);
      },
    },
    device: {
      async list() {
        return [...local.values()].map(({ id, item, uploaded }) => ({ id, item, uploaded }));
      },
      async bytes(id) {
        return local.get(id)?.bytes ?? null;
      },
      async markUploaded(id) {
        local.get(id).uploaded = true;
      },
      async remove(id) {
        local.delete(id);
      },
    },
  };
}

test('photos go up before the data and go away a minute after they are deleted', async () => {
  const f = fakePhotos();
  const doc = S.emptyDoc();
  const item = S.addManual(doc, { title: 'Sernik' }, min(0));
  for (const id of ['p1-aaaaaa', 'p2-bbbbbb']) f.local.set(id, { id, item: item.id, uploaded: false, bytes: new Uint8Array([1]) });
  S.addPhoto(doc, item.id, 'p1-aaaaaa', min(0));
  // p2 is on the device but not yet in a recipe: it waits.
  assert.equal(await uploadPhotos({ photos: f.photos, local: f.device, doc }), 1);
  assert.deepEqual([...f.repo.keys()], ['p1-aaaaaa']);
  assert.equal(f.local.get('p1-aaaaaa').uploaded, true);
  assert.equal(await uploadPhotos({ photos: f.photos, local: f.device, doc }), 0);

  // Nothing deleted: the repository is listed once, then not any more.
  let settled = await prunePhotos({ photos: f.photos, local: f.device, doc, now: min(1) });
  settled = await prunePhotos({ photos: f.photos, local: f.device, doc, now: min(2), settled });
  assert.equal(f.listed.count, 1);

  S.removePhoto(doc, item.id, 'p1-aaaaaa', min(3));
  settled = await prunePhotos({ photos: f.photos, local: f.device, doc, now: min(3) + 1000, settled });
  assert.equal(f.listed.count, 1); // too early: "Cofnij"
  assert.ok(f.repo.has('p1-aaaaaa') && f.local.has('p1-aaaaaa'));
  settled = await prunePhotos({ photos: f.photos, local: f.device, doc, now: min(4) + 1000, settled });
  assert.equal(f.listed.count, 2);
  assert.equal(f.repo.has('p1-aaaaaa'), false);
  assert.equal(f.local.has('p1-aaaaaa'), false);
  assert.equal(f.local.has('p2-bbbbbb'), true); // never named, never deleted: kept

  // A deletion from another device, with an old time, is noticed too.
  f.repo.set('p9-zzzzzz', new Uint8Array([9]));
  doc.tombstones['p9-zzzzzz'] = min(-100);
  await prunePhotos({ photos: f.photos, local: f.device, doc, now: min(5), settled });
  assert.equal(f.repo.has('p9-zzzzzz'), false);
});
