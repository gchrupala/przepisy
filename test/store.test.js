import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/store.js';

const T0 = new Date(2026, 10, 7, 12, 0, 0).getTime();
const min = (n) => T0 + n * 60000;
let seq = 0;
const rnd = () => ((seq = (seq + 0.137) % 1), seq);

const PAGE_RECIPE = {
  yields: '4 porcje',
  time: 45,
  ingredients: [
    { name: 'Ciasto', items: ['200 g mąki', '2 jajka'] },
    { name: 'Farsz', items: ['300 g twarogu'] },
  ],
  steps: [{ name: '', items: ['Zagnieść ciasto.', 'Ugotować pierogi.'] }],
};

test('tracking parameters go, real ones stay', () => {
  assert.equal(S.cleanUrl('https://example.com/a?utm_source=x&id=5&fbclid=abc#:~:text=foo'), 'https://example.com/a?id=5');
  assert.equal(S.cleanUrl('https://www.instagram.com/p/abc/?igsh=XYZ'), 'https://www.instagram.com/p/abc/');
  assert.equal(S.cleanUrl('https://example.com/search?s=word'), 'https://example.com/search?s=word');
  assert.equal(S.cleanUrl('ftp://example.com/a'), null);
  assert.equal(S.cleanUrl('nie link'), null);
});

test('the same recipe under different spellings has one key', () => {
  const k = S.urlKey('https://www.example.com/przepis/?b=2&a=1#komentarze');
  assert.equal(k, 'example.com/przepis?a=1&b=2');
  assert.equal(S.urlKey('http://m.example.com/przepis?a=1&b=2&utm_source=t'), k);
});

test('shared text from Android apps gives an address and a title', () => {
  assert.deepEqual(S.extractShared({ text: 'Pierogi ruskie https://example.com/pierogi?utm_source=share' }), {
    url: 'https://example.com/pierogi',
    title: 'Pierogi ruskie',
  });
  assert.deepEqual(S.extractShared({ title: 'Szarlotka', text: 'https://example.com/b.' }), { url: 'https://example.com/b', title: 'Szarlotka' });
  assert.equal(S.extractShared({ text: 'sam tekst bez linku' }), null);
});

test('tags: commas or spaces, no hash, no duplicates, lower case', () => {
  assert.deepEqual(S.parseTags('Ciasta, #Wege, wege'), ['ciasta', 'wege']);
  assert.deepEqual(S.parseTags('#obiad  zupy'), ['obiad', 'zupy']);
  assert.deepEqual(S.parseTags(''), []);
});

test('servings: numbers of people, ranges, and yields that are not people', () => {
  assert.deepEqual(S.servingsOf('4'), { min: 4, max: 4 });
  assert.deepEqual(S.servingsOf('4 porcje'), { min: 4, max: 4 });
  assert.deepEqual(S.servingsOf('dla 2 osób'), { min: 2, max: 2 });
  assert.deepEqual(S.servingsOf('4-6 porcji'), { min: 4, max: 6 });
  assert.deepEqual(S.servingsOf('Serves 6'), { min: 6, max: 6 });
  assert.deepEqual(S.servingsOf('8 servings'), { min: 8, max: 8 });
  assert.equal(S.servingsOf('około 60 pierogów'), null);
  assert.equal(S.servingsOf('Makes 12'), null);
  assert.equal(S.servingsOf(''), null);
  assert.equal(S.yieldsLabel('4 porcje'), 'Dla 4 osób');
  assert.equal(S.yieldsLabel('1'), 'Dla 1 osoby');
  assert.equal(S.yieldsLabel('4-6'), 'Dla 4–6 osób');
  assert.equal(S.yieldsLabel('około 60 pierogów'), 'Ilość: około 60 pierogów');
  assert.equal(S.yieldsLabel(undefined), '');
  assert.equal(S.timeLabel(45), '45 min');
  assert.equal(S.timeLabel(90), '1 godz. 30 min');
  assert.equal(S.timeLabel(180), '3 godz.');
  assert.equal(S.timeLabel(null), '');
});

test('recipe text: one line per item, "# name" for parts, bullets and numbers go', () => {
  const text = S.sectionsToText(PAGE_RECIPE.ingredients);
  assert.equal(text, '# Ciasto\n200 g mąki\n2 jajka\n\n# Farsz\n300 g twarogu');
  assert.deepEqual(S.textToSections(text), PAGE_RECIPE.ingredients);
  assert.deepEqual(S.textToSections('1. Zagnieść ciasto.\n\n2) Ugotować.\n- sól\n  '), [
    { name: '', items: ['Zagnieść ciasto.', 'Ugotować.', 'sól'] },
  ]);
  assert.deepEqual(S.textToSections('# Pusta\n# Sos\nmasło'), [{ name: 'Sos', items: ['masło'] }]);
  assert.deepEqual(S.textToSections(''), []);
});

test('adding a recipe twice keeps one', () => {
  const doc = S.emptyDoc();
  const first = S.addItem(doc, { url: 'https://example.com/a?utm_source=x', tags: 'obiad' }, min(0), rnd);
  assert.equal(first.existed, false);
  assert.equal(first.item.url, 'https://example.com/a');
  assert.equal(first.item.status, 'todo');
  S.toggleDone(doc, first.item.id, min(1));
  assert.equal(doc.items[0].status, 'done');
  assert.equal(doc.items[0].doneAt, min(1));
  const again = S.addItem(doc, { url: 'https://www.example.com/a/', title: 'A', tags: 'zupy' }, min(2), rnd);
  assert.equal(again.existed, true);
  assert.equal(doc.items.length, 1);
  assert.equal(doc.items[0].status, 'done');
  assert.equal(doc.items[0].title, 'A');
  assert.deepEqual(doc.items[0].tags, ['obiad', 'zupy']);
  assert.equal(S.addItem(doc, { url: 'nie link' }, min(3), rnd), null);
});

test('updates stamp updatedAt only when something changed; a new address drops the page data', () => {
  const doc = S.emptyDoc();
  const { item } = S.addItem(doc, { url: 'https://example.com/a' }, min(0), rnd);
  S.updateItem(doc, item.id, { title: '' }, min(5));
  assert.equal(item.updatedAt, min(0));
  S.updateItem(doc, item.id, { title: 'Nowy', tags: 'x, y' }, min(5));
  assert.equal(item.updatedAt, min(5));
  item.meta = { fetchedAt: min(6), title: 'Strona', recipe: PAGE_RECIPE };
  S.updateItem(doc, item.id, { url: 'https://example.com/b' }, min(7));
  assert.equal(item.meta, undefined);
});

test('correcting a recipe by hand, and going back to the page recipe', () => {
  const doc = S.emptyDoc();
  const { item } = S.addItem(doc, { url: 'https://example.com/pierogi' }, min(0), rnd);
  item.meta = { fetchedAt: min(1), via: 'schema', recipe: PAGE_RECIPE };
  assert.equal(S.recipeOf(item), PAGE_RECIPE);
  assert.equal(S.recipeSource(item), 'schema');
  assert.equal(S.recipeSource({ meta: { ...item.meta, via: 'mistral' } }), 'mistral');

  // The form unchanged: no correction, nothing changes.
  S.editRecipe(doc, item.id, S.recipeToForm(PAGE_RECIPE), min(2));
  assert.equal(item.recipe, undefined);
  assert.equal(item.updatedAt, min(0));

  const form = S.recipeToForm(PAGE_RECIPE);
  S.editRecipe(doc, item.id, { ...form, yields: '6', steps: `${form.steps}\nPodawać z cebulką.` }, min(3));
  assert.equal(S.recipeSource(item), 'hand');
  assert.equal(S.recipeOf(item).yields, '6');
  assert.equal(S.recipeOf(item).time, 45);
  assert.deepEqual(S.recipeOf(item).steps[0].items.at(-1), 'Podawać z cebulką.');
  assert.equal(item.updatedAt, min(3));

  // Typing the page recipe back removes the correction.
  S.editRecipe(doc, item.id, form, min(4));
  assert.equal(item.recipe, undefined);
  assert.equal(S.recipeSource(item), 'schema');

  // Emptying everything hides a wrong page recipe.
  S.editRecipe(doc, item.id, { yields: '', ingredients: '', steps: '' }, min(5));
  assert.deepEqual(S.recipeOf(item), { ingredients: [], steps: [] });
  assert.equal(S.parseDoc(JSON.parse(JSON.stringify(doc))).items[0].recipe.steps.length, 0);
  S.updateItem(doc, item.id, { recipe: null }, min(6));
  assert.equal(S.recipeOf(item), PAGE_RECIPE);
});

test('a recipe typed in while there is none from the page', () => {
  const doc = S.emptyDoc();
  const { item } = S.addItem(doc, { url: 'https://www.instagram.com/p/abc/' }, min(0), rnd);
  item.meta = { fetchedAt: min(1), via: 'page', error: 'HTTPError: 403' };
  S.editRecipe(doc, item.id, { yields: '', ingredients: '', steps: '' }, min(2));
  assert.equal(item.recipe, undefined);
  S.editRecipe(doc, item.id, { yields: '2', ingredients: 'makaron\nczosnek', steps: 'Ugotować.' }, min(3));
  assert.deepEqual(S.recipeOf(item), {
    yields: '2',
    ingredients: [{ name: '', items: ['makaron', 'czosnek'] }],
    steps: [{ name: '', items: ['Ugotować.'] }],
  });
});

test('search ignores case and Polish accents, looks in ingredients and understands #tags', () => {
  const doc = S.emptyDoc();
  S.addItem(doc, { url: 'https://example.com/lodz', title: 'Zupa po łódzku', tags: 'zupy' }, min(0), rnd);
  S.addItem(doc, { url: 'https://example.com/b', title: 'Leczo', tags: 'wege' }, min(1), rnd);
  const third = S.addItem(doc, { url: 'https://example.com/z' }, min(2), rnd).item;
  third.meta = {
    fetchedAt: min(3),
    title: 'Placki z cukinii',
    recipe: { ingredients: [{ name: '', items: ['2 cukinie', '3 pomidorów'] }], steps: [] },
  };
  const titles = (opts) => S.filterItems(doc.items, opts).map(S.titleOf);
  assert.deepEqual(titles({ query: 'lodzku' }), ['Zupa po łódzku']);
  assert.deepEqual(titles({ query: 'cukinia' }), ['Placki z cukinii']);
  assert.deepEqual(titles({ query: 'POMIDORY' }), ['Placki z cukinii']);
  assert.deepEqual(titles({ query: '#wege' }), ['Leczo']);
  assert.deepEqual(titles({ tag: 'zupy' }), ['Zupa po łódzku']);
  S.toggleDone(doc, doc.items[0].id, min(10));
  assert.deepEqual(titles({ status: 'done' }), ['Zupa po łódzku']);
  assert.equal(S.filterItems(doc.items, { status: 'todo' }).length, 2);
  assert.deepEqual(S.tagCounts(doc.items), [['wege', 1], ['zupy', 1]]);
});

test('parseDoc drops broken items, tombstoned ones and unsafe images', () => {
  const doc = S.parseDoc({
    items: [
      {
        id: 'a',
        url: 'https://example.com/a',
        status: 'done',
        doneAt: 5,
        addedAt: 1,
        updatedAt: 5,
        tags: ['X'],
        meta: { fetchedAt: 3, image: 'javascript:alert(1)', recipe: { yields: ' 4 ', steps: [{ name: '', items: [' Krok ', ''] }, { items: [] }] } },
      },
      { id: 'b', url: 'javascript:alert(1)' },
      { id: 'c', url: 'https://example.com/c' },
      { id: 'a', url: 'https://example.com/dup' },
      { url: 'https://example.com/noid' },
    ],
    tombstones: { c: 10, bad: 'x' },
  });
  assert.deepEqual(
    doc.items.map((i) => [i.id, i.status, i.tags]),
    [['a', 'done', ['x']]],
  );
  assert.equal(doc.items[0].meta.image, undefined);
  assert.deepEqual(doc.items[0].meta.recipe, { yields: '4', ingredients: [], steps: [{ name: '', items: ['Krok'] }] });
  assert.deepEqual(doc.tombstones, { c: 10 });
  assert.equal(S.parseDoc({ machines: [] }), null);
  assert.equal(S.parseDoc(null), null);
});

function twoDevices() {
  const phone = S.emptyDoc();
  S.addItem(phone, { url: 'https://example.com/a', tags: 'obiad' }, min(0), rnd);
  const laptop = S.mergeDocs(S.emptyDoc(), phone);
  return { phone, laptop };
}

test('merging keeps recipes from both devices and the newer edit', () => {
  const { phone, laptop } = twoDevices();
  const id = phone.items[0].id;
  S.updateItem(phone, id, { title: 'Z telefonu' }, min(5));
  S.updateItem(laptop, id, { title: 'Z laptopa' }, min(6));
  S.addItem(laptop, { url: 'https://example.com/b' }, min(7), rnd);
  const m1 = S.mergeDocs(phone, laptop);
  const m2 = S.mergeDocs(laptop, phone);
  assert.equal(S.stableJson(m1), S.stableJson(m2));
  assert.equal(m1.items.length, 2);
  assert.equal(m1.items.find((i) => i.id === id).title, 'Z laptopa');
});

test('deleted recipes stay deleted after merging', () => {
  const { phone, laptop } = twoDevices();
  const id = phone.items[0].id;
  S.deleteItem(phone, id, min(5));
  S.updateItem(laptop, id, { title: 'Edycja' }, min(6));
  const m = S.mergeDocs(laptop, phone);
  assert.equal(m.items.length, 0);
  assert.equal(m.tombstones[id], min(5));
});

test('the recipe from the Action survives a later edit on a device, and a correction survives the Action', () => {
  const { phone, laptop } = twoDevices();
  const id = phone.items[0].id;
  // The Action filled in the recipe in the repository copy.
  const repo = structuredClone(phone);
  repo.items[0].meta = { fetchedAt: min(2), title: 'Pierogi', via: 'schema', recipe: PAGE_RECIPE };
  // Meanwhile the laptop marked it tried.
  S.toggleDone(laptop, id, min(3));
  const m = S.mergeDocs(laptop, repo);
  assert.equal(m.items[0].status, 'done');
  assert.deepEqual(S.recipeOf(m.items[0]), PAGE_RECIPE);
  // A correction on the phone, then the Action reads the page again.
  const phone2 = structuredClone(m);
  S.editRecipe(phone2, id, { ...S.recipeToForm(PAGE_RECIPE), yields: '8' }, min(4));
  const repo2 = structuredClone(m);
  repo2.items[0].meta = { ...repo2.items[0].meta, fetchedAt: min(5) };
  const m2 = S.mergeDocs(repo2, phone2);
  assert.equal(S.recipeOf(m2.items[0]).yields, '8');
  assert.equal(m2.items[0].meta.fetchedAt, min(5));
});

test('the same address saved on two devices becomes one recipe', () => {
  const phone = S.emptyDoc();
  const laptop = S.emptyDoc();
  const a = S.addItem(phone, { url: 'https://example.com/x', tags: 'a', note: 'z telefonu' }, min(0), rnd).item;
  const b = S.addItem(laptop, { url: 'https://www.example.com/x/', tags: 'b' }, min(1), rnd).item;
  const m1 = S.mergeDocs(phone, laptop);
  const m2 = S.mergeDocs(laptop, phone);
  assert.equal(S.stableJson(m1), S.stableJson(m2));
  assert.equal(m1.items.length, 1);
  assert.equal(m1.items[0].id, a.id);
  assert.deepEqual(m1.items[0].tags, ['a', 'b']);
  assert.ok(b.id in m1.tombstones);
  assert.equal(S.stableJson(S.mergeDocs(m1, phone)), S.stableJson(m1));
});

test('renaming and removing tags', () => {
  const doc = S.emptyDoc();
  S.addItem(doc, { url: 'https://example.com/1', tags: 'ciasto, wege' }, min(0), rnd);
  S.addItem(doc, { url: 'https://example.com/2', tags: 'ciasto' }, min(0), rnd);
  assert.equal(S.renameTag(doc, 'ciasto', 'Ciasta', min(1)), 2);
  assert.deepEqual(doc.items.map((i) => i.tags), [['ciasta', 'wege'], ['ciasta']]);
  S.renameTag(doc, 'wege', '', min(2));
  assert.deepEqual(doc.items[0].tags, ['ciasta']);
});

test('a recipe typed in by hand without a page', () => {
  const doc = S.emptyDoc();
  const item = S.addManual(doc, { title: ' Qaliye ', tags: 'ryba' }, min(0), rnd);
  assert.equal(item.url, '');
  assert.equal(item.title, 'Qaliye');
  assert.equal(S.isBlank(item), false);
  assert.equal(S.waitingForMeta(doc), false);
  S.editRecipe(doc, item.id, { yields: '2', ingredients: '300 g krewetek', steps: '1. Usmażyć cebulę.' }, min(1));
  assert.equal(S.recipeSource(item), 'hand');
  assert.deepEqual(S.recipeOf(item).ingredients, [{ name: '', items: ['300 g krewetek'] }]);
  assert.equal(S.siteOf(item), '');
  assert.equal(S.filterItems(doc.items, { query: 'krewetek' }).length, 1);

  // It survives saving and merging, and does not merge with other such recipes.
  const other = S.addManual(S.emptyDoc(), {}, min(2), rnd);
  assert.equal(S.titleOf(other), 'Bez tytułu');
  assert.equal(S.isBlank(other), true);
  const merged = S.mergeDocs(JSON.parse(JSON.stringify(doc)), { items: [other], tombstones: {} });
  assert.deepEqual(merged.items.map((i) => i.id), [item.id, other.id]);
  assert.deepEqual(merged.items[0], item);

  // An address can be added later, and taken away again.
  S.updateItem(doc, item.id, { url: 'nie link' }, min(3));
  assert.equal(item.url, '');
  S.updateItem(doc, item.id, { url: 'https://example.com/qaliye' }, min(4));
  assert.equal(item.url, 'https://example.com/qaliye');
  assert.equal(S.waitingForMeta(doc), true);
  S.updateItem(doc, item.id, { url: ' ' }, min(5));
  assert.equal(item.url, '');
});

test('parseDoc keeps recipes without a page but not items without an address field', () => {
  const doc = S.parseDoc({ items: [{ id: 'a', url: '' }, { id: 'b' }, { id: 'c', url: null }], tombstones: {} });
  assert.deepEqual(doc.items.map((i) => i.id), ['a']);
});

test('own photos: adding, the main one, deleting with a tombstone', () => {
  const doc = S.emptyDoc();
  const item = S.addManual(doc, {}, min(0), rnd);
  assert.equal(S.addPhoto(doc, item.id, 'bad id', min(1)), null);
  S.addPhoto(doc, item.id, 'p1-aaaaaa', min(1));
  S.addPhoto(doc, item.id, 'p2-bbbbbb', min(2));
  S.addPhoto(doc, item.id, 'p1-aaaaaa', min(3)); // already there
  assert.deepEqual(item.photos, ['p1-aaaaaa', 'p2-bbbbbb']);
  assert.equal(item.updatedAt, min(2));
  assert.equal(S.isBlank(item), false); // a recipe that is only a photo stays

  S.setMainPhoto(doc, item.id, 'p2-bbbbbb', min(4));
  assert.deepEqual(item.photos, ['p2-bbbbbb', 'p1-aaaaaa']);

  S.removePhoto(doc, item.id, 'p2-bbbbbb', min(5));
  assert.deepEqual(item.photos, ['p1-aaaaaa']);
  assert.equal(doc.tombstones['p2-bbbbbb'], min(5));
  assert.equal(S.removePhoto(doc, item.id, 'p2-bbbbbb', min(6)), null);
  S.removePhoto(doc, item.id, 'p1-aaaaaa', min(6));
  assert.equal('photos' in item, false);
  assert.equal(S.isBlank(item), true);

  // A recipe deleted with its photos, and brought back.
  S.addPhoto(doc, item.id, 'p3-cccccc', min(7));
  const gone = S.deleteItem(doc, item.id, min(8));
  assert.equal(doc.tombstones['p3-cccccc'], min(8));
  S.restoreItem(doc, gone);
  assert.equal('p3-cccccc' in doc.tombstones, false);
  assert.deepEqual(S.photoIds(doc), new Set(['p3-cccccc']));

  // At most MAX_PHOTOS.
  for (let i = 0; i < S.MAX_PHOTOS; i++) S.addPhoto(doc, item.id, `x${i}-aaaaaa`, min(9));
  assert.equal(item.photos.length, S.MAX_PHOTOS);
  assert.equal(S.addPhoto(doc, item.id, 'y-aaaaaa', min(10)), null);
});

test('parseDoc keeps valid photo ids, without repeats and without deleted ones', () => {
  const doc = S.parseDoc({
    items: [{ id: 'a', url: '', photos: ['p1-aaaaaa', 'p1-aaaaaa', '../x', 7, 'p2-bbbbbb', 'p3-cccccc'] }, { id: 'b', url: '', photos: 'p1-aaaaaa' }],
    tombstones: { 'p2-bbbbbb': 5 },
  });
  assert.deepEqual(doc.items[0].photos, ['p1-aaaaaa', 'p3-cccccc']);
  assert.equal('photos' in doc.items[1], false);
});

test('photos from two devices: both kept, deletions stay, nothing lost to an older app', () => {
  const phone = S.emptyDoc();
  const item = S.addManual(phone, { title: 'Sernik' }, min(0), rnd);
  S.addPhoto(phone, item.id, 'p1-aaaaaa', min(1));
  const laptop = S.mergeDocs(S.emptyDoc(), phone);

  // Added on both at once: the union, in the order of the newer edit.
  S.addPhoto(phone, item.id, 'p2-bbbbbb', min(2));
  S.addPhoto(laptop, item.id, 'p3-cccccc', min(3));
  const m1 = S.mergeDocs(phone, laptop);
  assert.equal(S.stableJson(m1), S.stableJson(S.mergeDocs(laptop, phone)));
  assert.deepEqual(m1.items[0].photos, ['p1-aaaaaa', 'p3-cccccc', 'p2-bbbbbb']);

  // Deleted on one, while the other edits the recipe: it stays deleted.
  const a = S.mergeDocs(m1, null);
  const b = S.mergeDocs(m1, null);
  S.removePhoto(a, item.id, 'p3-cccccc', min(4));
  S.updateItem(b, item.id, { note: 'Pyszny' }, min(5));
  const m2 = S.mergeDocs(b, a);
  assert.equal(S.stableJson(m2), S.stableJson(S.mergeDocs(a, b)));
  assert.deepEqual(m2.items[0].photos, ['p1-aaaaaa', 'p2-bbbbbb']);
  assert.equal(m2.items[0].note, 'Pyszny');

  // An older version of the app drops the field; the photos come back.
  const old = JSON.parse(JSON.stringify(m2));
  delete old.items[0].photos;
  old.items[0].updatedAt = min(6);
  assert.deepEqual(S.mergeDocs(m2, old).items[0].photos, ['p1-aaaaaa', 'p2-bbbbbb']);

  // A deleted recipe takes its photos along, also in the merged copy.
  S.deleteItem(a, item.id, min(7));
  const m3 = S.mergeDocs(m2, a);
  assert.equal(m3.items.length, 0);
  assert.equal(m3.tombstones['p1-aaaaaa'], min(7));
});

test('the same address saved on two devices keeps the photos of both', () => {
  const phone = S.emptyDoc();
  const laptop = S.emptyDoc();
  const p = S.addItem(phone, { url: 'https://example.com/a' }, min(0), rnd).item;
  const l = S.addItem(laptop, { url: 'https://example.com/a' }, min(1), rnd).item;
  S.addPhoto(phone, p.id, 'p1-aaaaaa', min(2));
  S.addPhoto(laptop, l.id, 'p2-bbbbbb', min(3));
  const m = S.mergeDocs(phone, laptop);
  assert.equal(m.items.length, 1);
  assert.equal(m.items[0].id, p.id);
  assert.deepEqual(m.items[0].photos, ['p2-bbbbbb', 'p1-aaaaaa']);
});

test('photos go for good only when deleted a while ago and in no recipe', () => {
  const doc = S.emptyDoc();
  const item = S.addManual(doc, { title: 'Pierogi' }, min(0), rnd);
  S.addPhoto(doc, item.id, 'p1-aaaaaa', min(0));
  S.addPhoto(doc, item.id, 'p2-bbbbbb', min(0));
  S.removePhoto(doc, item.id, 'p1-aaaaaa', min(1));
  const now = min(1) + S.PHOTO_GRACE;
  assert.equal(S.photoGone(doc, 'p1-aaaaaa', item.id, now - 1), false); // "Cofnij" may still bring it back
  assert.equal(S.photoGone(doc, 'p1-aaaaaa', item.id, now), true);
  assert.equal(S.photoGone(doc, 'p2-bbbbbb', item.id, now), false); // still in the recipe
  assert.equal(S.photoGone(doc, 'p9-zzzzzz', '', now), false); // not known: maybe not synced yet
  assert.equal(S.settledDeletions(doc, now - 1), 0);
  assert.equal(S.settledDeletions(doc, now), 1);

  // A recipe deleted by a version of the app without photos: its photos go too.
  const other = S.addManual(doc, { title: 'Bigos' }, min(2), rnd);
  S.addPhoto(doc, other.id, 'p3-cccccc', min(2));
  doc.items = doc.items.filter((i) => i.id !== other.id);
  doc.tombstones[other.id] = min(3);
  assert.equal(S.photoGone(doc, 'p3-cccccc', other.id, min(3) + S.PHOTO_GRACE), true);
});
