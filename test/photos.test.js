import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isHeif } from '../js/photos.js';

// An ftyp box: size, 'ftyp', major brand, minor version, compatible brands.
function ftyp(major, ...compatible) {
  const brands = [major, '\0\0\0\0', ...compatible].join('');
  const size = 8 + brands.length;
  return new Blob([new Uint8Array([0, 0, 0, size]), `ftyp${brands}`, new Uint8Array(32)]);
}

test('HEIC is told by its ftyp box, not by its name or type', async () => {
  assert.equal(await isHeif(ftyp('heic', 'mif1', 'heic')), true);
  assert.equal(await isHeif(ftyp('mif1', 'heic')), true); // the brand only among the compatible ones
  assert.equal(await isHeif(ftyp('avif', 'mif1', 'miaf')), true); // libheif may try; browsers read AVIF first
  assert.equal(await isHeif(ftyp('isom', 'mp42')), false); // a video
  assert.equal(await isHeif(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(40).fill(0)])])), false);
  assert.equal(await isHeif(new Blob([])), false);
});
