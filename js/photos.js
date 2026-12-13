// The user's own photos on this device: the pictures in IndexedDB and the
// resizing of a picture taken or picked. Which recipe has which photo is in
// store.js; the files in the repository are in sync.js.
//
// Database przepisy-zdjecia:
//   photos: { id, item (the recipe it was added to), at, uploaded }
//   files:  id -> the photo (JPEG), `${id}:mini` -> a small square for lists
// The pictures are kept apart from the records, so that listing the records
// does not read the pictures.

const DB_NAME = 'przepisy-zdjecia';
const MAX_EDGE = 1600; // enough to read a page of a cookbook
const MINI_EDGE = 240;

let opening = null;

function db() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('photos', { keyPath: 'id' });
      req.result.createObjectStore('files');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  opening.catch(() => {
    opening = null;
  });
  return opening;
}

// Runs fn(stores) in one transaction; resolves with what fn's last request
// gave once the transaction is done.
async function run(mode, fn) {
  const t = (await db()).transaction(['photos', 'files'], mode);
  return new Promise((resolve, reject) => {
    let result;
    const req = fn({ photos: t.objectStore('photos'), files: t.objectStore('files') });
    if (req) req.onsuccess = () => (result = req.result);
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

const miniKey = (id) => `${id}:mini`;

export const savePhoto = ({ id, item, at, uploaded, full, mini }) =>
  run('readwrite', (s) => {
    s.files.put(full, id);
    s.files.put(mini, miniKey(id));
    return s.photos.put({ id, item, at, uploaded });
  });

export const listPhotos = () => run('readonly', (s) => s.photos.getAll());

// The picture (kind 'full') or its square (kind 'mini'), or undefined.
export const photoFile = (id, kind = 'full') => run('readonly', (s) => s.files.get(kind === 'mini' ? miniKey(id) : id));

export const markUploaded = (id) =>
  run('readwrite', (s) => {
    const req = s.photos.get(id);
    req.onsuccess = () => req.result && s.photos.put({ ...req.result, uploaded: true });
  });

export const forgetPhoto = (id) =>
  run('readwrite', (s) => {
    s.files.delete(id);
    s.files.delete(miniKey(id));
    s.photos.delete(id);
  });

// ---------- pictures ----------

// A picture file -> something to draw, the right way up.
async function decode(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
    } catch {
      // Some browsers decode more through <img>.
    }
  }
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch (e) {
    URL.revokeObjectURL(url);
    if (await isHeif(blob)) return decodeHeif(blob);
    throw e;
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

// ---------- HEIC ----------

// HEIC, what many phone cameras save, is read by Safari only. Elsewhere the
// libheif decoder (vendor/libheif, about 1.5 MB) reads it; it is loaded
// with the first such photo, not with the app.
const HEIF_DIR = new URL('../vendor/libheif/', import.meta.url).href;
const HEIF_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);
let heifLib = null;

// Whether the file is HEIF: an ftyp box with a HEIF brand, whatever its name
// and type say.
export async function isHeif(blob) {
  const b = new Uint8Array(await blob.slice(0, 64).arrayBuffer());
  const text = (from, to) => String.fromCharCode(...b.subarray(from, to));
  if (b.length < 16 || text(4, 8) !== 'ftyp') return false;
  const size = Math.min(b.length, (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]);
  for (let at = 8; at + 4 <= size; at += at === 8 ? 8 : 4) {
    if (HEIF_BRANDS.has(text(at, at + 4))) return true; // the major brand, then the compatible ones
  }
  return false;
}

function loadHeif() {
  heifLib ??= (async () => {
    const [wasm] = await Promise.all([
      fetch(`${HEIF_DIR}libheif.wasm`).then((r) => {
        if (!r.ok) throw new Error(`libheif.wasm: ${r.status}`);
        return r.arrayBuffer();
      }),
      new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = `${HEIF_DIR}libheif.js`;
        script.onload = resolve;
        script.onerror = () => reject(new Error('libheif.js'));
        document.head.append(script);
      }),
    ]);
    // The factory fills in the object it is given and calls back once the
    // WebAssembly is running.
    return new Promise((resolve, reject) => {
      const lib = { wasmBinary: new Uint8Array(wasm), onRuntimeInitialized: () => resolve(lib), onAbort: reject };
      self.libheif(lib);
    });
  })();
  heifLib.catch(() => {
    heifLib = null; // offline now, maybe not the next time
  });
  return heifLib;
}

// A HEIC file -> a canvas with its main picture (libheif turns it as the
// file says).
async function decodeHeif(blob) {
  const lib = await loadHeif();
  const decoder = new lib.HeifDecoder();
  const images = decoder.decode(new Uint8Array(await blob.arrayBuffer()));
  try {
    const image = images.find((i) => i.is_primary()) ?? images[0];
    if (!image) throw new Error('HEIF: no picture');
    const width = image.get_width();
    const height = image.get_height();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(width, height);
    await new Promise((resolve, reject) => image.display(pixels, (d) => (d ? resolve() : reject(new Error('HEIF: decoding')))));
    ctx.putImageData(pixels, 0, 0);
    return { source: canvas, width, height, done: () => (canvas.width = 0) };
  } finally {
    for (const i of images) i.free();
    if (decoder.decoder) lib.heif_context_free(decoder.decoder);
  }
}

// Draws (a part of) the picture at most edge pixels on its longer side, or
// as a centred square of edge pixels, as a JPEG. Drawing also leaves out
// the camera's metadata, such as the place where it was taken.
function draw(pic, edge, square, quality) {
  const side = Math.min(pic.width, pic.height);
  const [sx, sy, sw, sh] = square ? [(pic.width - side) / 2, (pic.height - side) / 2, side, side] : [0, 0, pic.width, pic.height];
  const scale = Math.min(1, edge / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // transparent parts of a PNG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(pic.source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', quality),
  );
}

// A picture from the camera or the gallery -> { full, mini } JPEG Blobs.
// Throws when the browser cannot read it.
export async function preparePhoto(file) {
  const pic = await decode(file);
  try {
    return { full: await draw(pic, MAX_EDGE, false, 0.82), mini: await draw(pic, MINI_EDGE, true, 0.75) };
  } finally {
    pic.done();
  }
}

// A picture turned clockwise by 90, 180 or 270 degrees (a page photographed
// sideways, as the Action tells), as a JPEG.
export async function turnPicture(blob, degrees) {
  const pic = await decode(blob);
  try {
    const quarter = degrees === 90 || degrees === 270;
    const canvas = document.createElement('canvas');
    canvas.width = quarter ? pic.height : pic.width;
    canvas.height = quarter ? pic.width : pic.height;
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((degrees * Math.PI) / 180);
    ctx.drawImage(pic.source, -pic.width / 2, -pic.height / 2);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', 0.9),
    );
  } finally {
    pic.done();
  }
}

// A photo from the repository (already made by preparePhoto) -> its square.
export async function miniOf(blob) {
  const pic = await decode(blob);
  try {
    return await draw(pic, MINI_EDGE, true, 0.75);
  } finally {
    pic.done();
  }
}
