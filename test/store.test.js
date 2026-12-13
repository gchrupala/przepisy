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
  assert.equal(S.cleanUrl('https://www.instagram.com/reel/C1hfEXdLg3S/?fqnt=MXY3OWpsMmM0bWo2Mg=='), 'https://www.instagram.com/reel/C1hfEXdLg3S/');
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
  assert.deepEqual(S.servingsOf('Per 8 persone'), { min: 8, max: 8 });
  assert.deepEqual(S.servingsOf('4 porzioni'), { min: 4, max: 4 });
  assert.deepEqual(S.servingsOf('per 4-6 persone'), { min: 4, max: 6 });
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

test('labels in English', () => {
  assert.equal(S.yieldsLabel('4 porcje', 'en'), 'Serves 4');
  assert.equal(S.yieldsLabel('4-6 servings', 'en'), 'Serves 4–6');
  assert.equal(S.yieldsLabel('about 20 dumplings', 'en'), 'Makes: about 20 dumplings');
  assert.equal(S.timeLabel(90, 'en'), '1 h 30 min');
  assert.equal(S.titleOf({ url: '', title: '' }, 'en'), 'Untitled');
  assert.equal(S.titleOf({ url: '', title: '' }), 'Bez tytułu');
  // An unknown language (or an index from Array.map) means Polish.
  assert.equal(S.yieldsLabel('1', 3), 'Dla 1 osoby');
});

test('shared text of a recipe: facts, parts, numbered steps and the address; no note or tags', () => {
  const doc = S.emptyDoc();
  const { item } = S.addItem(doc, { url: 'https://example.com/pierogi?utm_source=x', title: 'Pierogi', note: 'mniej soli', tags: 'obiad' }, min(0), rnd);
  item.meta = { fetchedAt: min(1), recipe: PAGE_RECIPE };
  assert.equal(
    S.recipeText(item),
    [
      'Pierogi',
      'Dla 4 osób · 45 min',
      '',
      'Składniki',
      '',
      'Ciasto:',
      '- 200 g mąki',
      '- 2 jajka',
      '',
      'Farsz:',
      '- 300 g twarogu',
      '',
      'Przygotowanie',
      '1. Zagnieść ciasto.',
      '2. Ugotować pierogi.',
      '',
      'https://example.com/pierogi',
    ].join('\n'),
  );
  assert.match(S.recipeText(item, 'en'), /^Pierogi\nServes 4 · 45 min\n\nIngredients\n/);
  assert.match(S.recipeText(item, 'en'), /\n\nMethod\n1\. Zagnieść ciasto\./);
  // Steps are numbered on across parts.
  S.editRecipe(doc, item.id, { yields: '', ingredients: '', steps: '# A\nraz\n# B\ndwa' }, min(2));
  assert.equal(S.recipeText(item), 'Pierogi\n45 min\n\nPrzygotowanie\n\nA:\n1. raz\n\nB:\n2. dwa\n\nhttps://example.com/pierogi');
  // Markdown from the page goes.
  S.editRecipe(doc, item.id, { yields: '', ingredients: '**200 g** [mąki](https://example.com/m)', steps: '' }, min(3));
  assert.match(S.recipeText(item), /\n- 200 g mąki\n/);
  // Without a recipe and a page: only the title.
  assert.equal(S.recipeText(S.addManual(doc, { title: 'Zupa' }, min(3), rnd)), 'Zupa');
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
  assert.equal(doc.items[0].title, '');
  assert.equal(doc.items[0].sharedTitle, 'A');
  assert.deepEqual(doc.items[0].tags, ['obiad', 'zupy']);
  assert.equal(S.addItem(doc, { url: 'nie link' }, min(3), rnd), null);
});

test('the title: typed in by hand, else the recipe name from the page, else the shared one', () => {
  const doc = S.emptyDoc();
  const { item } = S.addItem(doc, { url: 'https://example.com/a', title: 'Makaron | Food | Gazeta' }, min(0), rnd);
  assert.equal(S.titleOf(item), 'Makaron | Food | Gazeta');
  item.meta = { fetchedAt: min(1), title: 'Makaron z fasolą' };
  assert.equal(S.titleOf(item), 'Makaron z fasolą');
  S.updateItem(doc, item.id, { title: 'Mac and cheese' }, min(2));
  assert.equal(S.titleOf(item), 'Mac and cheese');
  assert.equal(S.filterItems(doc.items, { query: 'food' }).length, 1);
});

test('old data: a title that names the site counts as the shared one', () => {
  const old = (id, url, title, site) => ({
    id, url, title, note: '', tags: [], status: 'todo', addedAt: 1, updatedAt: 1, doneAt: null,
    meta: { fetchedAt: 2, title: 'Z przepisu', site },
  });
  const doc = S.parseDoc({
    items: [
      old('a', 'https://www.theguardian.com/food/x', 'How to bake – recipe | Food | The Guardian', 'the Guardian'),
      old('b', 'https://aniagotuje.pl/przepis/k', 'Kapusta z grzybami | AniaGotuje.pl'),
      old('c', 'https://www.youtube.com/watch?v=x', 'Rodaballo al horno', ''),
    ],
  });
  assert.deepEqual(doc.items.map(S.titleOf), ['Z przepisu', 'Z przepisu', 'Rodaballo al horno']);
  assert.equal(doc.items[0].sharedTitle, 'How to bake – recipe | Food | The Guardian');
  // Once saved with sharedTitle, a typed title stays, even one naming the site.
  const typed = { ...doc.items[2], title: 'Rodaballo z YouTube' };
  assert.equal(S.parseDoc({ items: [typed] }).items[0].title, 'Rodaballo z YouTube');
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

test('sorting by the time a recipe was last opened', () => {
  const doc = S.emptyDoc();
  const a = S.addItem(doc, { url: 'https://example.com/a', title: 'A' }, min(0), rnd).item;
  const b = S.addItem(doc, { url: 'https://example.com/b', title: 'B' }, min(1), rnd).item;
  S.addItem(doc, { url: 'https://example.com/c', title: 'C' }, min(2), rnd);
  S.addItem(doc, { url: 'https://example.com/d', title: 'D' }, min(3), rnd);
  const titles = (opts) => S.filterItems(doc.items, opts).map(S.titleOf);
  const openedAt = { [a.id]: min(10), [b.id]: min(20), gone: min(30) };
  assert.deepEqual(titles({ openedAt }), ['D', 'C', 'B', 'A']);
  assert.deepEqual(titles({ sort: 'opened', openedAt }), ['B', 'A', 'D', 'C']);
  assert.deepEqual(titles({ sort: 'opened' }), ['D', 'C', 'B', 'A']);
  assert.deepEqual(titles({ sort: 'opened', openedAt, status: 'todo' }), ['B', 'A', 'D', 'C']);
});

test('Markdown in recipe lines: bold kept as bold, links as their text', () => {
  assert.deepEqual(S.textSpans('Por eso **pelar éstos**. Así.'), [
    { text: 'Por eso ', strong: false },
    { text: 'pelar éstos', strong: true },
    { text: '. Así.', strong: false },
  ]);
  assert.deepEqual(S.textSpans('Ver [Receta de ceviche](https://example.com/c) aquí'), [{ text: 'Ver Receta de ceviche aquí', strong: false }]);
  assert.deepEqual(S.textSpans('2 * 3 jajka, 5 ** 2'), [{ text: '2 * 3 jajka, 5 ** 2', strong: false }]);
  assert.deepEqual(S.textSpans(''), []);
});

test('scaling ingredient amounts', () => {
  assert.equal(S.scaleLine('500 g mąki pszennej np. typ 500', 2), '1000 g mąki pszennej np. typ 500');
  assert.equal(S.scaleLine('2 łyżki oleju - 50 ml', 1.5), '3 łyżki oleju - 75 ml');
  assert.equal(S.scaleLine('pół łyżeczki soli', 2), '1 łyżeczka soli');
  assert.equal(S.scaleLine('1,5 kg jabłek', 2), '3 kg jabłek');
  assert.equal(S.scaleLine('1,5 kg jabłek', 0.5), '0,8 kg jabłek');
  assert.equal(S.scaleLine('sok z ½ – 1 cytryny', 2), 'sok z 1 – 2 cytryny');
  assert.equal(S.scaleLine('1 1/2 cups flour', 2), '3 cups flour');
  assert.equal(S.scaleLine('3/4 cup milk', 2), '1½ cups milk');
  assert.equal(S.scaleLine('0.5 l water', 3), '1.5 l water');
  assert.equal(S.scaleLine('3 jajka', 0.5), '1½ jajka');
  assert.equal(S.scaleLine('tortownica 24 cm, piekarnik 180°C, 20 minut', 2), 'tortownica 24 cm, piekarnik 180°C, 20 minut');
  assert.equal(S.scaleLine('blaszka 21 x 27 cm', 2), 'blaszka 21 x 27 cm');
  assert.equal(S.scaleLine('barwnik E120', 2), 'barwnik E120');
  assert.equal(S.scaleLine('sól do smaku', 2), 'sól do smaku');
  assert.equal(S.scaleLine('200 g masła', 1), '200 g masła');
  assert.equal(S.scaleLine('100 g sera', 1 / 3), '33 g sera');
  assert.equal(S.scaleLine('300 g sera', 1.5), '450 g sera');
  assert.equal(S.scaleLine('¾ to 1 cup onion, cubed to ¾ x ¾ inch', 1.5), '1⅛ to 1½ cups onion, cubed to ¾ x ¾ inch');
  assert.equal(S.formatAmount(2.4), '2,4');
  assert.equal(S.formatAmount(0.25), '¼');
  assert.equal(S.formatAmount(333), '335');
});

test('measures written as words count as one and take the right form', () => {
  assert.equal(S.scaleLine('szklanka gorącej wody - 250 ml', 2), '2 szklanki gorącej wody - 500 ml');
  assert.equal(S.scaleLine('Szklanka mąki', 5), '5 szklanek mąki');
  assert.equal(S.scaleLine('szklanka mąki', 0.5), '½ szklanki mąki');
  assert.equal(S.scaleLine('szczypta soli', 3), '3 szczypty soli');
  assert.equal(S.scaleLine('ząbek czosnku', 1.5), '1½ ząbka czosnku');
  assert.equal(S.scaleLine('- łyżka masła', 2), '- 2 łyżki masła');
  assert.equal(S.scaleLine('a cup of flour', 2), '2 cups of flour');
  assert.equal(S.scaleLine('A pinch of salt', 0.5), '½ pinch of salt');
  assert.equal(S.scaleLine('una taza de arroz', 3), '3 tazas de arroz');
  assert.equal(S.scaleLine('1 łyżeczka soli', 2), '2 łyżeczki soli');
  assert.equal(S.scaleLine('2 łyżki oleju', 2.5), '5 łyżek oleju');
  assert.equal(S.scaleLine('2 łyżki oleju', 11), '22 łyżki oleju');
  assert.equal(S.scaleLine('1 jajko', 2), '2 jajka');
  assert.equal(S.scaleLine('2 cups flour', 0.5), '1 cup flour');
  assert.equal(S.scaleLine('1 cebula', 2), '2 cebula');
  assert.equal(S.scaleLine('cebula', 2), 'cebula');
  assert.equal(S.scaleLine('Spicchio di aglio 1', 2), 'Spicchio di aglio 2');
  assert.equal(S.scaleLine('Aglio 1 spicchio', 3), 'Aglio 3 spicchi');
  assert.equal(S.scaleLine('3 clove(s) of garlic', 2), '6 clove(s) of garlic');
});

test('titles lose a separator left at the end', () => {
  assert.equal(S.titleOf({ title: '', url: 'https://example.com/a', meta: { title: 'Kapusta z grzybami |' } }), 'Kapusta z grzybami');
  assert.equal(S.titleOf({ title: 'Leczo – ', url: 'https://example.com/a' }), 'Leczo');
  assert.equal(S.titleOf({ title: 'Pierogi | Ania Gotuje', url: 'https://example.com/a' }), 'Pierogi | Ania Gotuje');
  assert.equal(S.titleOf({ title: 'Kapusta z grzybami | AniaGotuje.pl', url: 'https://aniagotuje.pl/przepis/kapusta-z-grzybami' }), 'Kapusta z grzybami');
  assert.equal(S.titleOf({ title: 'Leczo - Kwestia Smaku', url: 'https://www.kwestiasmaku.com/przepis/leczo' }), 'Leczo');
  assert.equal(S.titleOf({ title: 'Easy pancakes | Good Food', url: 'https://www.bbcgoodfood.com/x', meta: { fetchedAt: 1, site: 'Good Food' } }), 'Easy pancakes');
  assert.equal(S.titleOf({ title: 'Dificultad: bajo | Comensales: 4', url: 'https://canalcocina.es/x' }), 'Dificultad: bajo | Comensales: 4');
  assert.equal(S.titleOf({ title: ' | ', url: 'https://example.com/a' }), 'example.com/a');
});

test('a recipe pasted as text waits for the Action, like a page', () => {
  const text = 'Moist chocolate cake\r\n\r\ningredients:\nsugar: one cup (200 gr)\nPinch of salt\n\nmix dry ingredients';
  assert.equal(S.isRecipeText(text), true);
  assert.equal(S.isRecipeText('pierogi ruskie'), false);
  assert.equal(S.isRecipeText('a\n\nb'), false);

  const doc = S.emptyDoc();
  const { item, existed } = S.addText(doc, text, min(0), rnd);
  assert.equal(existed, false);
  assert.equal(item.url, '');
  assert.equal(item.title, '');
  assert.equal(item.sourceText.includes('\r'), false);
  assert.equal(S.titleOf(item), 'Moist chocolate cake');
  assert.equal(S.isBlank(item), false);
  assert.equal(S.waitingForMeta(doc), true);
  assert.equal(S.filterItems(doc.items, { query: 'salt' }).length, 1);
  assert.equal(S.addText(doc, text, min(1), rnd).existed, true);
  assert.equal(doc.items.length, 1);

  // It survives saving; a recipe without the text gets no such field.
  const saved = S.parseDoc(JSON.parse(JSON.stringify(doc)));
  assert.equal(saved.items[0].sourceText, item.sourceText);
  assert.equal('sourceText' in S.addManual(saved, {}, min(2), rnd), false);
  assert.equal('sourceText' in S.parseDoc(JSON.parse(JSON.stringify(saved))).items[1], false);

  // The Action reads it: its title and recipe win over the first line.
  item.meta = { fetchedAt: min(3), title: 'Chocolate cake', via: 'mistral', recipe: PAGE_RECIPE };
  assert.equal(S.waitingForMeta(doc), false);
  assert.equal(S.titleOf(item), 'Chocolate cake');
  assert.equal(S.recipeSource(item), 'mistral');
});

test('page recipes lose the stray English "of" unless the page is in English', () => {
  const ingredients = (lang, items) => {
    const meta = { fetchedAt: 1, recipe: { ingredients: [{ name: '', items }] } };
    if (lang) meta.lang = lang;
    return S.parseDoc({ items: [{ id: 'a', url: 'https://example.com/a', meta }] }).items[0].meta.recipe.ingredients[0].items;
  };
  const page = ['1 kg of kapusta kiszona', '2 szt. of cebula', '1 1/2 łyżki of masła', '200 g of śliwki wędzone', 'sól do smaku'];
  const clean = ['1 kg kapusta kiszona', '2 szt. cebula', '1 1/2 łyżki masła', '200 g śliwki wędzone', 'sól do smaku'];
  assert.deepEqual(ingredients('pl-PL', page), clean);
  assert.deepEqual(ingredients('', page), clean);
  assert.deepEqual(ingredients('en-GB', ['2 cups of flour']), ['2 cups of flour']);
  assert.deepEqual(ingredients('', ['2 cups of flour']), ['2 cups of flour']);
  // A hand-corrected recipe is left as typed.
  assert.equal(S.parseRecipe({ ingredients: [{ items: ['1 kg of kapusta'] }] }).ingredients[0].items[0], '1 kg of kapusta');
});

test('an Instagram reel shared again with another tracking code is the same recipe', () => {
  const saved = 'https://www.instagram.com/reel/C1hfEXdLg3S/?fqnt=MXY3OWpsMmM0bWo2Mg==';
  // Saved before fqnt counted as tracking: the address is cleaned when the data is read.
  const doc = S.parseDoc({ items: [{ id: 'a', url: saved, addedAt: 1, updatedAt: 1 }], tombstones: {} });
  assert.equal(doc.items[0].url, 'https://www.instagram.com/reel/C1hfEXdLg3S/');
  const again = S.addItem(doc, { url: 'https://www.instagram.com/reel/C1hfEXdLg3S/?fqnt=OTHER&igsh=xyz' }, min(5), rnd);
  assert.equal(again.existed, true);
  assert.equal(doc.items.length, 1);
  // Other parameters of Instagram addresses stay.
  assert.equal(S.cleanUrl('https://www.instagram.com/reel/C1hfEXdLg3S/?img_index=2&fqnt=x'), 'https://www.instagram.com/reel/C1hfEXdLg3S/?img_index=2');
});

test('a recipe read from an Instagram caption: ingredients only, by Mistral', () => {
  const meta = {
    fetchedAt: 1796459700000,
    site: 'Instagram',
    author: 'kucharka',
    via: 'mistral',
    title: 'Ciasto migdałowe z ricottą',
    recipe: { ingredients: [{ name: '', items: ['115 g masła', '3/4 szklanki cukru', '4 jajka'] }] },
  };
  const [item] = S.parseDoc({ items: [{ id: 'a', url: 'https://www.instagram.com/reel/C1hfEXdLg3S/', meta }], tombstones: {} }).items;
  assert.equal(S.titleOf(item), 'Ciasto migdałowe z ricottą');
  assert.equal(S.recipeSource(item), 'mistral');
  assert.deepEqual(S.recipeOf(item), { ingredients: meta.recipe.ingredients, steps: [] });
  assert.equal(S.scaleLine('3/4 szklanki cukru', 2), '1½ szklanki cukru');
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

test('a recipe that is only photos waits for the Action to read them', () => {
  const doc = S.emptyDoc();
  const item = S.addManual(doc, { title: 'Sernik babci' }, min(0), rnd);
  assert.equal(S.readsPhotos(item), false);
  S.addPhoto(doc, item.id, 'p1-aaaaaa', min(1));
  S.addPhoto(doc, item.id, 'p2-bbbbbb', min(2));
  assert.equal(S.readsPhotos(item), true);
  assert.equal(S.photosToRead(item), true);
  assert.equal(S.waitingForMeta(doc), true);

  // The Action read both; meta.photos survives saving.
  item.meta = { fetchedAt: min(3), via: 'claude', title: 'Sernik', photos: ['p1-aaaaaa', 'p2-bbbbbb'], recipe: PAGE_RECIPE };
  const saved = S.parseDoc(JSON.parse(JSON.stringify(doc))).items[0];
  assert.deepEqual(saved.meta.photos, ['p1-aaaaaa', 'p2-bbbbbb']);
  assert.equal(S.photosToRead(saved), false);
  assert.equal(S.waitingForMeta(doc), false);
  assert.equal(S.recipeSource(item), 'claude');
  assert.equal(S.titleOf(item), 'Sernik babci'); // the title typed in stays

  // Another main photo is no new reading; a new or deleted photo is.
  S.setMainPhoto(doc, item.id, 'p2-bbbbbb', min(4));
  assert.equal(S.photosToRead(item), false);
  S.addPhoto(doc, item.id, 'p3-cccccc', min(5));
  assert.equal(S.photosToRead(item), true);
  S.removePhoto(doc, item.id, 'p3-cccccc', min(6));
  assert.equal(S.photosToRead(item), false);
  S.removePhoto(doc, item.id, 'p1-aaaaaa', min(7));
  assert.equal(S.photosToRead(item), true);

  // Only the first MAX_PHOTOS_READ are read.
  item.meta.photos = item.photos.slice();
  for (let i = 1; i < S.MAX_PHOTOS_READ; i++) S.addPhoto(doc, item.id, `x${i}-aaaaaa`, min(8));
  item.meta.photos = item.photos.slice();
  S.addPhoto(doc, item.id, 'y-aaaaaa', min(9));
  assert.equal(item.photos.length, S.MAX_PHOTOS_READ + 1);
  assert.equal(S.photosToRead(item), false);

  // A recipe typed in, a pasted text or a page: their photos are not read.
  S.editRecipe(doc, item.id, { yields: '', ingredients: 'twaróg', steps: '' }, min(10));
  assert.equal(S.readsPhotos(item), false);
  const text = S.addText(doc, 'Zupa\n\n2 marchewki\n1 l wody\n\nUgotować.', min(11), rnd).item;
  S.addPhoto(doc, text.id, 'z1-aaaaaa', min(12));
  assert.equal(S.readsPhotos(text), false);
});

test('photos of the recipe are told from pictures of the dish', () => {
  const doc = S.emptyDoc();
  const item = S.addManual(doc, {}, min(0), rnd);
  S.addPhoto(doc, item.id, 'p1-aaaaaa', min(1));
  S.addPhoto(doc, item.id, 'p2-bbbbbb', min(2));
  // Not read yet: a recipe that is only photos is photos of the recipe.
  assert.deepEqual(S.pagePhotos(item), ['p1-aaaaaa', 'p2-bbbbbb']);
  assert.deepEqual(S.dishPhotos(item), []);

  // The Action read them: the second shows the dish, the first lies sideways.
  item.meta = S.parseDoc({ items: [{ ...item, meta: { fetchedAt: min(3), via: 'mistral', photos: ['p1-aaaaaa', 'p2-bbbbbb'], pages: ['p1-aaaaaa'], turns: { 'p1-aaaaaa': 270, 'p2-bbbbbb': 45, bad: 90 } } }] }).items[0].meta;
  assert.deepEqual(item.meta.turns, { 'p1-aaaaaa': 270 });
  assert.deepEqual(S.pagePhotos(item), ['p1-aaaaaa']);
  assert.deepEqual(S.dishPhotos(item), ['p2-bbbbbb']);
  assert.equal(S.photoTurn(item, 'p1-aaaaaa'), 270);
  assert.equal(S.photoTurn(item, 'p2-bbbbbb'), 0);

  // A photo added later counts as a page until it is read; a correction by hand keeps what was read.
  S.addPhoto(doc, item.id, 'p3-cccccc', min(4));
  assert.deepEqual(S.pagePhotos(item), ['p1-aaaaaa', 'p3-cccccc']);
  S.editRecipe(doc, item.id, { yields: '', ingredients: 'twaróg', steps: '' }, min(5));
  assert.deepEqual(S.pagePhotos(item), ['p1-aaaaaa']);
  assert.deepEqual(S.dishPhotos(item), ['p2-bbbbbb', 'p3-cccccc']);

  // Read before the Action told them apart: all it read are pages.
  delete item.meta.pages;
  assert.deepEqual(S.pagePhotos(item), ['p1-aaaaaa', 'p2-bbbbbb']);

  // Typed in, a page or a pasted text: pictures only.
  const typed = S.addManual(doc, {}, min(6), rnd);
  S.editRecipe(doc, typed.id, { yields: '', ingredients: 'mąka', steps: '' }, min(7));
  S.addPhoto(doc, typed.id, 'p4-dddddd', min(8));
  assert.deepEqual(S.pagePhotos(typed), []);
  assert.deepEqual(S.dishPhotos(typed), ['p4-dddddd']);
  const page = S.addItem(doc, { url: 'https://example.com/zupa' }, min(9), rnd).item;
  S.addPhoto(doc, page.id, 'p5-eeeeee', min(10));
  assert.deepEqual(S.dishPhotos(page), ['p5-eeeeee']);
});
