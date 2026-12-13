// Data model: saved recipes, their tags and state, search and merging of
// copies from several devices. Pure logic without the DOM; the time is
// passed in as an argument.
//
// The whole state is one document, the same one that is synced:
//   { przepisy: 1, items: [Item], tombstones: { id: deletedAt } }
// Item:
//   id, url ('' for a recipe typed in by hand without a page), title (typed
//   in by hand, may be ''), sharedTitle (the title that came with a shared
//   address, usually the title of the page, may be ''), sourceText (only on a
//   recipe pasted as text: the text, which the Action reads into meta like a
//   page), note, tags [string],
//   status ('todo' | 'done' = tried), addedAt, updatedAt, doneAt (ms or null),
//   recipe (optional): the recipe as corrected by hand; shown instead of
//     meta.recipe,
//   photos (optional): ids of the user's own photos, the main one first.
//     The pictures are <person>/przepisy-zdjecia/<id>.jpg in the repository
//     (js/sync.js) and in IndexedDB on each device (js/photos.js). Copies
//     merge as a union; a deleted photo leaves a tombstone under its id,
//     like a deleted recipe. On a recipe without a page, a pasted text or a
//     recipe typed in, the Action reads the recipe from them (readsPhotos).
//   meta (optional, filled in by the GitHub Action in the data repository,
//   .github/scripts/przepisy_recipes.py in gchrupala/app-data):
//     { fetchedAt, title, description, site, author, image, lang, via,
//       error, attempts, finalUrl, recipe, photos (the ids read),
//       pages (of those, the ones that show the recipe, not the dish),
//       turns ({ id: 90 | 180 | 270 }: how far to turn a photo clockwise for
//       its text to stand upright) }
// Recipe: { yields: '4 porcje' (as the page says it), time (minutes),
//           ingredients: [Section], steps: [Section] }
// Section: { name ('' = no heading), items: [string] }

export const DOC_VERSION = 1;
export const STORAGE_KEY = 'przepisy:v1';

export const STATUSES = ['todo', 'done'];

const MAX_TAGS = 20;
const MAX_TEXT = 2000;
const MAX_SOURCE = 20000;
const MAX_LINES = 120;
export const MAX_PHOTOS = 30;
// The Action reads the first photos only (MAX_PHOTOS in przepisy_recipes.py).
export const MAX_PHOTOS_READ = 8;

export const emptyDoc = () => ({ przepisy: DOC_VERSION, items: [], tombstones: {} });

// ---------- addresses ----------

// Query parameters that only track where a click came from.
const TRACKING = /^(utm_\w+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|mc_cid|mc_eid|igshid|igsh|fqnt|si|ref_src|ref_url|_hsenc|_hsmi|mkt_tok|oly_\w+|vero_\w+|spm|share_id|smid|cmpid|ito|sh|s)$/i;
// "si", "s" and "sh" are tracking only on these hosts; elsewhere they may matter.
const SHORT_TRACKING_HOSTS = /(^|\.)(youtube\.com|youtu\.be|twitter\.com|x\.com|open\.spotify\.com|instagram\.com|threads\.net|tiktok\.com)$/i;

// A web address with tracking parameters and text fragments removed, or
// null when the input is not an http(s) address.
export function cleanUrl(input) {
  let u;
  try {
    u = new URL(String(input ?? '').trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (!u.hostname.includes('.') && u.hostname !== 'localhost') return null;
  const shortOk = SHORT_TRACKING_HOSTS.test(u.hostname);
  for (const key of [...u.searchParams.keys()]) {
    if (TRACKING.test(key) && (key.length > 2 || shortOk)) u.searchParams.delete(key);
  }
  if (u.hash.startsWith('#:~:')) u.hash = '';
  let s = u.toString();
  if (!u.search && s.endsWith('?')) s = s.slice(0, -1);
  return s;
}

// The key under which two addresses count as the same recipe: no scheme, no
// "www.", no fragment, no trailing slash, sorted parameters.
export function urlKey(input) {
  const clean = cleanUrl(input);
  if (!clean) return null;
  const u = new URL(clean);
  u.searchParams.sort();
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '');
  const path = u.pathname.replace(/\/+$/, '');
  const search = u.searchParams.toString();
  return `${host}${u.port ? `:${u.port}` : ''}${path}${search ? `?${search}` : ''}`;
}

export function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

const URL_IN_TEXT = /https?:\/\/[^\s<>"'«»“”]+/i;

// What another app shared (Web Share Target: title, text, url) -> { url,
// title } or null when there is no address. Android apps often put the
// address in the text, sometimes after the title.
export function extractShared({ url, title, text } = {}) {
  const fromUrl = cleanUrl(url);
  const found = String(text ?? '').match(URL_IN_TEXT);
  const fromText = found ? cleanUrl(found[0].replace(/[.,;:!?)\]]+$/, '')) : null;
  const link = fromUrl || fromText;
  if (!link) return null;
  let rest = String(text ?? '');
  if (found) rest = rest.replace(found[0], '');
  rest = rest.replace(/\s+/g, ' ').trim().replace(/[\s:–—-]+$/, '');
  const name = String(title ?? '').trim() || rest;
  return { url: link, title: name === link ? '' : name.slice(0, 300) };
}

// ---------- tags ----------

// "Ciasta, #Wege  obiad" -> ["ciasta", "wege", "obiad"] when split on
// commas; a list without commas is split on spaces.
export function parseTags(input) {
  const raw = Array.isArray(input) ? input : String(input ?? '').split(/[,;\n]/);
  const parts = !Array.isArray(input) && !/[,;\n]/.test(String(input ?? '')) ? String(input ?? '').split(/\s+/) : raw;
  const tags = [];
  for (const p of parts) {
    const t = String(p ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().replace(/^#+\s*/, '').toLowerCase().slice(0, 40);
    if (t && !tags.includes(t)) tags.push(t);
  }
  return tags.slice(0, MAX_TAGS);
}

// ---------- recipes ----------

const line = (s, n = MAX_TEXT) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// Sections from JSON, without empty lines and empty sections.
function parseSections(x) {
  if (!Array.isArray(x)) return [];
  const out = [];
  let left = MAX_LINES;
  for (const s of x) {
    if (!isObj(s) || !Array.isArray(s.items)) continue;
    const items = s.items.map((i) => line(i)).filter(Boolean).slice(0, left);
    left -= items.length;
    if (items.length) out.push({ name: line(s.name, 200), items });
  }
  return out;
}

// A recipe from JSON, or null when it has nothing in it.
export function parseRecipe(x) {
  if (!isObj(x)) return null;
  const r = {};
  const yields = line(x.yields, 100);
  if (yields) r.yields = yields;
  if (Number.isFinite(x.time) && x.time > 0) r.time = Math.round(x.time);
  r.ingredients = parseSections(x.ingredients);
  r.steps = parseSections(x.steps);
  return r.yields || r.ingredients.length || r.steps.length ? r : null;
}

// The recipe to show: corrected by hand, else the one from the page.
export const recipeOf = (item) => item.recipe ?? item.meta?.recipe ?? null;

// Where the recipe shown comes from: 'hand' | 'schema' | 'claude' |
// 'mistral' | null.
export function recipeSource(item) {
  if (item.recipe) return 'hand';
  if (!item.meta?.recipe) return null;
  return ['claude', 'mistral'].includes(item.meta.via) ? item.meta.via : 'schema';
}

// "4", "4 porcje", "dla 4 osób", "4-6 servings", "serves 4", "per 4 persone"
// -> { min, max };
// null when the yield is not a number of people ("około 60 pierogów").
export function servingsOf(yields) {
  const s = String(yields ?? '').trim().replace(/\s+/g, ' ');
  const m = s.match(
    /^(?:(?:dla|serves|for|per|porcje:?|liczba porcji:?|ilość porcji:?)\s+)?(\d{1,3})(?:\s*(?:-|–|do|to)\s*(\d{1,3}))?(?:\s+(?:porcj\p{L}*|os[oó]b\p{L}*|servings?|people|persons?|portions?|person[ae]|porzion[ei]))?\.?$/iu,
  );
  if (!m) return null;
  const min = Number(m[1]);
  const max = m[2] ? Number(m[2]) : min;
  return min > 0 && max >= min ? { min, max } : null;
}

// The few words that labels and the shared text of a recipe use, in the
// languages of the interface (js/i18n.js). Anything else falls back to 'pl'.
const WORDS = {
  pl: {
    serves: (n, max) => `Dla ${n} ${max === 1 ? 'osoby' : 'osób'}`,
    makes: (y) => `Ilość: ${y}`,
    hours: (h) => `${h} godz.`,
    untitled: 'Bez tytułu',
    ingredients: 'Składniki',
    method: 'Przygotowanie',
  },
  en: {
    serves: (n) => `Serves ${n}`,
    makes: (y) => `Makes: ${y}`,
    hours: (h) => `${h} h`,
    untitled: 'Untitled',
    ingredients: 'Ingredients',
    method: 'Method',
  },
};
const words = (lang) => WORDS[lang] ?? WORDS.pl;

// "Dla 4 osób", "Dla 1 osoby", "Dla 4–6 osób", "Ilość: około 60 pierogów", or '';
// in English "Serves 4", "Makes: about 60 pierogi".
export function yieldsLabel(yields, lang = 'pl') {
  const n = servingsOf(yields);
  if (n) return words(lang).serves(n.min === n.max ? n.min : `${n.min}–${n.max}`, n.max);
  return yields ? words(lang).makes(yields) : '';
}

// Some sites write Markdown in their recipe data. A line -> spans to show:
// "**bold**" becomes { text, strong: true }, "[text](address)" just its text.
export function textSpans(line) {
  const s = String(line ?? '').replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)\s]*\)/g, '$1');
  const out = [];
  let last = 0;
  for (const m of s.matchAll(/\*\*(?=\S)(.+?)\*\*/g)) {
    if (m.index > last) out.push({ text: s.slice(last, m.index), strong: false });
    out.push({ text: m[1], strong: true });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last), strong: false });
  return out;
}

// ---------- scaling ingredients ----------

const GLYPHS = { '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const NICE = [
  [0, ''],
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [3 / 8, '⅜'],
  [1 / 2, '½'],
  [5 / 8, '⅝'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [7 / 8, '⅞'],
  [1, ''],
];

// An amount in a line: "1 1/2", "1½", "½", "3/4", "1,5", "250", "pół",
// "półtora". Not a match inside words or codes ("E120").
const AMOUNT =
  /(?<![\p{L}\d.,/])(?:(\d+)\s+(\d+)\/(\d+)|(\d+)?\s?([½⅓⅔¼¾⅛⅜⅝⅞])|(\d+)\/(\d+)|(\d+(?:[.,]\d+)?)|(półtora|pół)(?!\p{L}))/gu;
// Numbers that are not amounts: sizes, temperatures, times, flour types.
const NOT_AMOUNT_AFTER = /^\s*(?:cm\b|mm\b|°|%|stopni|st\.|minut|min\b|godz|h\b|sek|s\b|[x×]\s*[\d½⅓⅔¼¾⅛⅜⅝⅞]|cali|inch|in\b|degrees|minutes?|hours?|grad|gradi|minuti|minutos|horas?|ore\b)/iu;
const NOT_AMOUNT_BEFORE = /(?:\btyp|\btype|\bnr|#|\bx|×)\s*$/iu;

function amountValue(m) {
  if (m[1]) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  if (m[5]) return (m[4] ? Number(m[4]) : 0) + GLYPHS[m[5]];
  if (m[6]) return Number(m[6]) / Number(m[7]);
  if (m[8]) return Number(m[8].replace(',', '.'));
  return m[9] === 'pół' ? 0.5 : 1.5;
}

// 0.5 -> "½", 1.5 -> "1½", 2.4 -> "2,4", 333 -> "335": fractions a cook
// can measure, fewer digits for bigger amounts.
export function formatAmount(x, decimal = ',', fractions = true) {
  if (x >= 100) return String(Math.round(x / 5) * 5);
  if (x >= 10) return String(Math.round(x));
  const whole = Math.floor(x);
  for (const [f, glyph] of fractions ? NICE : []) {
    if (Math.abs(x - whole - f) < 0.02) {
      const w = whole + (f === 1 ? 1 : 0);
      return glyph ? `${w || ''}${glyph}` : String(w);
    }
  }
  return String(Math.round(x * 10) / 10).replace('.', decimal);
}

// Measures written as words. Polish ones have four forms: 1, 2–4, 5 and
// more, a fraction ("1½ szklanki", "½ ząbka"); the others have two: up to 1,
// more than 1.
const UNITS_PL = [
  ['szklanka', 'szklanki', 'szklanek', 'szklanki'],
  ['łyżka', 'łyżki', 'łyżek', 'łyżki'],
  ['łyżeczka', 'łyżeczki', 'łyżeczek', 'łyżeczki'],
  ['filiżanka', 'filiżanki', 'filiżanek', 'filiżanki'],
  ['garść', 'garście', 'garści', 'garści'],
  ['szczypta', 'szczypty', 'szczypt', 'szczypty'],
  ['puszka', 'puszki', 'puszek', 'puszki'],
  ['kostka', 'kostki', 'kostek', 'kostki'],
  ['opakowanie', 'opakowania', 'opakowań', 'opakowania'],
  ['słoik', 'słoiki', 'słoików', 'słoika'],
  ['ząbek', 'ząbki', 'ząbków', 'ząbka'],
  ['główka', 'główki', 'główek', 'główki'],
  ['pęczek', 'pęczki', 'pęczków', 'pęczka'],
  ['plaster', 'plastry', 'plastrów', 'plastra'],
  ['plasterek', 'plasterki', 'plasterków', 'plasterka'],
  ['jajko', 'jajka', 'jajek', 'jajka'],
  ['żółtko', 'żółtka', 'żółtek', 'żółtka'],
  ['białko', 'białka', 'białek', 'białka'],
];
const UNITS_OTHER = [
  ['cup', 'cups'],
  ['tablespoon', 'tablespoons'],
  ['teaspoon', 'teaspoons'],
  ['pinch', 'pinches'],
  ['handful', 'handfuls'],
  ['clove', 'cloves'],
  ['can', 'cans'],
  ['stick', 'sticks'],
  ['slice', 'slices'],
  ['egg', 'eggs'],
  ['taza', 'tazas'],
  ['cucharada', 'cucharadas'],
  ['cucharadita', 'cucharaditas'],
  ['vaso', 'vasos'],
  ['pizca', 'pizcas'],
  ['diente', 'dientes'],
  ['huevo', 'huevos'],
  ['tazza', 'tazze'],
  ['cucchiaio', 'cucchiai'],
  ['cucchiaino', 'cucchiaini'],
  ['bicchiere', 'bicchieri'],
  ['pizzico', 'pizzichi'],
  ['spicchio', 'spicchi'],
  ['uovo', 'uova'],
];
const UNIT_BY_FORM = new Map();
for (const forms of UNITS_PL) for (const f of forms) if (!UNIT_BY_FORM.has(f)) UNIT_BY_FORM.set(f, { pl: true, forms });
for (const forms of UNITS_OTHER) for (const f of forms) UNIT_BY_FORM.set(f, { pl: false, forms });
const WORD = /^(\s*)(\p{L}+)(?![\p{L}(])/u;
// "szklanka mąki", "a cup of flour", "una taza de arroz": one measure
// without a number, at the start of the line.
const IMPLICIT = /^(\s*(?:[-–•*·]\s*)?)(?:(?:a|an|one|un|una|uno)\s+)?(\p{L}+)(?!\p{L})/iu;

function unitForm(unit, value) {
  const [one, few, many, part] = unit.forms;
  if (!unit.pl) return value <= 1 ? one : few;
  if (!Number.isInteger(value)) return part;
  if (value === 1) return one;
  const n10 = value % 10;
  const n100 = value % 100;
  return n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14) ? few : many;
}

const sameCase = (word, like) => (like[0] === like[0].toUpperCase() && like[0] !== like[0].toLowerCase() ? word[0].toUpperCase() + word.slice(1) : word);

// The value an amount is shown as, after formatAmount (so the form of the
// word that follows agrees with what is shown).
function shownValue(text) {
  const m = [...text.matchAll(AMOUNT)][0];
  return m ? amountValue(m) : NaN;
}

// An ingredient line with its amounts multiplied by factor. Sizes,
// temperatures and times stay. A measure written as a word ("szklanka",
// "cup") counts as one and takes the right form ("2 szklanki"); other
// words keep their ending ("1 cebula" -> "2 cebula").
export function scaleLine(line, factor, decimal = ',') {
  const s = String(line ?? '');
  if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return s;
  const lead = s.match(IMPLICIT);
  const leadUnit = lead && UNIT_BY_FORM.get(lead[2].toLowerCase());
  let out = '';
  let last = 0;
  // "Spicchio di aglio 1" (the amount at the end) is not an implicit one.
  if (leadUnit && leadUnit.forms[0] === lead[2].toLowerCase() && !/[\d½⅓⅔¼¾⅛⅜⅝⅞]\s*$/.test(s)) {
    const amount = formatAmount(factor, decimal);
    const form = unitForm(leadUnit, shownValue(amount));
    out = lead[1] + sameCase(`${amount} ${form}`, lead[0].trim().replace(/^[-–•*·]\s*/, ''));
    last = lead[0].length;
  }
  for (const m of s.matchAll(AMOUNT)) {
    const at = m.index;
    if (at < last) continue;
    const end = at + m[0].length;
    if (NOT_AMOUNT_BEFORE.test(s.slice(0, at)) || NOT_AMOUNT_AFTER.test(s.slice(end))) continue;
    const v = amountValue(m);
    if (!(v > 0)) continue;
    // An amount written as a decimal ("1,5", "0.5") stays a decimal, with
    // the same separator.
    const written = m[8]?.match(/[.,]/)?.[0];
    const amount = formatAmount(v * factor, written ?? decimal, !written);
    out += s.slice(last, at) + amount;
    last = end;
    // The measure right after the amount agrees with the new number.
    const next = s.slice(end).match(WORD);
    const unit = next && UNIT_BY_FORM.get(next[2].toLowerCase());
    if (unit) {
      const shown = written ? Number(amount.replace(',', '.')) : shownValue(amount);
      out += next[1] + sameCase(unitForm(unit, shown), next[2]);
      last = end + next[0].length;
    }
  }
  return out + s.slice(last);
}

// The multipliers offered when the number of people is not known.
export const FACTORS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6];

// 45 -> "45 min", 90 -> "1 godz. 30 min" ("1 h 30 min"), 180 -> "3 godz."
export function timeLabel(minutes, lang = 'pl') {
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return [h ? words(lang).hours(h) : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
}

// Sections as text to edit: one item per line, "# Name" before a named part.
export function sectionsToText(sections) {
  return (sections ?? [])
    .map((s) => [s.name ? `# ${s.name}` : '', ...s.items].filter(Boolean).join('\n'))
    .join('\n\n');
}

// The other way: lines become items, "# Name" starts a part. Bullets and
// step numbers at the start of a line go.
export function textToSections(text) {
  const out = [{ name: '', items: [] }];
  for (const raw of String(text ?? '').split('\n')) {
    const head = raw.match(/^\s*#+\s*(.*)$/);
    if (head) {
      out.push({ name: line(head[1], 200), items: [] });
      continue;
    }
    const item = line(raw.replace(/^\s*(?:[-–•*·]\s+|\d{1,2}[.)]\s+)/, ''));
    if (item) out.at(-1).items.push(item);
  }
  return parseSections(out);
}

// The text of the edit form for a recipe (or for none).
export function recipeToForm(recipe) {
  return {
    yields: recipe?.yields ?? '',
    ingredients: sectionsToText(recipe?.ingredients),
    steps: sectionsToText(recipe?.steps),
  };
}

// Saves what was typed in the recipe form. When it is the same as the
// recipe from the page, the correction goes, so a better extraction later
// shows up. Returns the item or null.
export function editRecipe(doc, id, form, now) {
  const item = doc.items.find((i) => i.id === id);
  if (!item) return null;
  const page = item.meta?.recipe ?? null;
  const typed = parseRecipe({
    yields: form.yields,
    time: (item.recipe ?? page)?.time,
    ingredients: textToSections(form.ingredients),
    steps: textToSections(form.steps),
  });
  const same = stableJson(typed) === stableJson(parseRecipe(page));
  return updateItem(doc, id, { recipe: same ? null : (typed ?? { ingredients: [], steps: [] }) }, now);
}

// ---------- own photos ----------

const PHOTO_ID = /^[a-z0-9]{1,12}-[a-z0-9]{1,12}$/;

// Photo ids from JSON: valid and without repeats, in order.
export function parsePhotos(x) {
  if (!Array.isArray(x)) return [];
  return [...new Set(x.filter((p) => typeof p === 'string' && PHOTO_ID.test(p)))].slice(0, MAX_PHOTOS);
}

// Whether the Action reads the recipe from the photos: a recipe without a
// page, a pasted text or a recipe typed in (then photos show the dish).
export const readsPhotos = (item) => !item.url && !item.sourceText && !item.recipe && Boolean(item.photos?.length);

// Whether the photos wait to be read: added, or changed since the last
// reading. The order does not count (another main photo is no new page),
// as in photos_read in przepisy_recipes.py.
export function photosToRead(item) {
  if (!readsPhotos(item)) return false;
  const read = item.meta?.photos;
  if (!read) return true;
  const now = item.photos.slice(0, MAX_PHOTOS_READ);
  return read.length !== now.length || now.some((p) => !read.includes(p));
}

// The photos that show the recipe itself (cookbook pages, a card): shown
// apart, not as a picture of the dish. Those the Action read and found the
// recipe on (meta.pages; all it read, when it read them before it told them
// apart); photos not read yet, while the recipe is to be read from them. A
// recipe with a page or a pasted text, or typed in, has pictures only.
export function pagePhotos(item) {
  if (item.url || item.sourceText) return [];
  const m = item.meta;
  const read = m?.photos ?? [];
  const waiting = readsPhotos(item);
  return (item.photos ?? []).filter((p) => (read.includes(p) ? !m.pages || m.pages.includes(p) : waiting));
}

// The other photos: pictures of the dish; the first is the main one.
export function dishPhotos(item) {
  const pages = pagePhotos(item);
  return (item.photos ?? []).filter((p) => !pages.includes(p));
}

// How far to turn a photo clockwise to show it upright (0, 90, 180, 270).
export const photoTurn = (item, photoId) => item.meta?.turns?.[photoId] ?? 0;

// The photos of both copies: the order of the first, then the others.
const unionPhotos = (first, second) => parsePhotos([...(first ?? []), ...(second ?? [])]);

// Adds a photo (a new id from newId) at the end. Returns the item, or null
// when there is no such recipe or it has as many photos as it may.
export function addPhoto(doc, id, photoId, now) {
  const item = doc.items.find((i) => i.id === id);
  const photos = item?.photos ?? [];
  if (!item || photos.length >= MAX_PHOTOS || !PHOTO_ID.test(photoId)) return null;
  return updateItem(doc, id, { photos: [...photos, photoId] }, now);
}

// Deletes a photo of a recipe and leaves a tombstone, so it goes from the
// other devices and the repository too.
export function removePhoto(doc, id, photoId, now) {
  const item = doc.items.find((i) => i.id === id);
  if (!item?.photos?.includes(photoId)) return null;
  doc.tombstones[photoId] = now;
  return updateItem(doc, id, { photos: item.photos.filter((p) => p !== photoId) }, now);
}

// Makes a photo the main one: first, shown in the list.
export function setMainPhoto(doc, id, photoId, now) {
  const item = doc.items.find((i) => i.id === id);
  if (!item?.photos?.includes(photoId)) return null;
  return updateItem(doc, id, { photos: [photoId, ...item.photos.filter((p) => p !== photoId)] }, now);
}

// The ids of all photos in the recipes.
export const photoIds = (doc) => new Set(doc.items.flatMap((i) => i.photos ?? []));

// A deleted photo is kept for a minute, so that "Cofnij" can bring it back.
export const PHOTO_GRACE = 60000;

// Whether a photo can go for good: in no recipe, and deleted (by itself or
// with its recipe, itemId) more than PHOTO_GRACE ago. A photo that is merely
// missing from the recipes stays: a device may not have sent its data yet.
export function photoGone(doc, photoId, itemId, now, referenced = photoIds(doc)) {
  if (referenced.has(photoId)) return false;
  const at = doc.tombstones[photoId] ?? (itemId ? doc.tombstones[itemId] : undefined);
  return at !== undefined && at <= now - PHOTO_GRACE;
}

// The number of deletions older than PHOTO_GRACE. While it stays the same,
// there is nothing new to delete in the repository.
export const settledDeletions = (doc, now) => Object.values(doc.tombstones).filter((at) => at <= now - PHOTO_GRACE).length;

// ---------- titles for display ----------

// Page titles often end with the name of the site ("Kapusta z grzybami |
// AniaGotuje.pl") or with a separator left over; both go. The name goes
// only when it matches the address or the site name of the recipe.
const squash = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, '');
function trimTitle(title, item) {
  let t = String(title ?? '').replace(/[\s|–—:·•/-]+$/u, '');
  const m = t.match(/^(.+?)\s+[|–—-]\s+([^|–—]+)$/u);
  if (m) {
    const tail = squash(m[2]).replace(/(pl|com|es|it|net|org)$/, '');
    const where = [squash(domainOf(item.url)), squash(item.meta?.site)];
    if (tail.length >= 3 && where.some((w) => w && w.includes(tail))) t = m[1];
  }
  return t;
}

// A title typed in by hand, else the name of the recipe from the page, else
// the title that came with the shared address.
export const titleOf = (item, lang = 'pl') =>
  trimTitle(item.title, item) ||
  trimTitle(item.meta?.title, item) ||
  trimTitle(item.sharedTitle, item) ||
  (item.url ? prettyUrl(item.url) : words(lang).untitled);
export const siteOf = (item) => item.meta?.site || domainOf(item.url);

export function prettyUrl(url) {
  try {
    const u = new URL(url);
    const path = decodeURIComponent(u.pathname).replace(/\/+$/, '');
    return `${u.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return String(url);
  }
}

// ---------- sharing ----------

// A recipe as plain text, to send to someone: title, servings and time,
// ingredients, numbered steps and the address of the page. The note and
// tags are one's own and stay out; Markdown from the page goes.
export function recipeText(item, lang = 'pl') {
  const recipe = recipeOf(item);
  const plain = (s) => textSpans(s).map((p) => p.text).join('');
  const w = words(lang);
  const out = [titleOf(item, lang)];
  const facts = [yieldsLabel(recipe?.yields, lang), timeLabel(recipe?.time, lang)].filter(Boolean).join(' · ');
  if (facts) out.push(facts);
  const part = (head, sections, bullet) => {
    if (!sections?.length) return;
    let n = 0;
    const lines = [head];
    for (const s of sections) {
      if (s.name) lines.push('', `${plain(s.name)}:`);
      for (const text of s.items) lines.push(bullet ? `- ${plain(text)}` : `${(n += 1)}. ${plain(text)}`);
    }
    out.push('', ...lines);
  };
  part(w.ingredients, recipe?.ingredients, true);
  part(w.method, recipe?.steps, false);
  if (item.url) out.push('', item.url);
  return out.join('\n');
}

// ---------- changes ----------

export function newId(now, random = Math.random) {
  return `${now.toString(36)}-${Math.floor(random() * 36 ** 6).toString(36).padStart(6, '0')}`;
}

export const findByUrl = (doc, url) => {
  const key = urlKey(url);
  return key ? doc.items.find((i) => urlKey(i.url) === key) ?? null : null;
};

// Adds a recipe. When the same address is already saved, it returns that
// one (with the new title and tags added) instead.
// Returns { item, existed } or null when the address is not valid.
export function addItem(doc, { url, title = '', note = '', tags = [] }, now, random) {
  const clean = cleanUrl(url);
  if (!clean) return null;
  const existing = findByUrl(doc, clean);
  if (existing) {
    const patch = {};
    if (title && !existing.sharedTitle) patch.sharedTitle = title;
    const more = parseTags(tags);
    if (more.length) patch.tags = parseTags([...existing.tags, ...more]);
    updateItem(doc, existing.id, patch, now);
    return { item: existing, existed: true };
  }
  const item = {
    id: newId(now, random),
    url: clean,
    title: '',
    sharedTitle: String(title ?? '').trim().slice(0, 300),
    note: String(note ?? '').slice(0, MAX_TEXT),
    tags: parseTags(tags),
    status: 'todo',
    addedAt: now,
    updatedAt: now,
    doneAt: null,
  };
  doc.items.push(item);
  return { item, existed: false };
}

// Adds a recipe without a page, typed in by hand. Returns the item.
export function addManual(doc, { title = '', note = '', tags = [], recipe = null } = {}, now, random) {
  const item = {
    id: newId(now, random),
    url: '',
    title: String(title ?? '').trim().slice(0, 300),
    sharedTitle: '',
    note: String(note ?? '').slice(0, MAX_TEXT),
    tags: parseTags(tags),
    status: 'todo',
    addedAt: now,
    updatedAt: now,
    doneAt: null,
  };
  const r = parseRecipe(recipe);
  if (r) item.recipe = r;
  doc.items.push(item);
  return item;
}

// Whether a text without a link is worth saving as a recipe: a few lines at
// least (a title, ingredients, steps), not a word typed into the search.
export function isRecipeText(text) {
  return String(text ?? '').split('\n').filter((l) => l.trim()).length >= 3;
}

// Adds a recipe pasted as text. The first line stands for the title until
// the Action reads the recipe out of the text. The same text pasted again
// gives the recipe saved before. Returns { item, existed }.
export function addText(doc, text, now, random) {
  const source = String(text ?? '').replace(/\r\n?/g, '\n').trim().slice(0, MAX_SOURCE);
  const existing = doc.items.find((i) => i.sourceText === source);
  if (existing) return { item: existing, existed: true };
  const first = source.split('\n').find((l) => l.trim()) ?? '';
  const item = {
    id: newId(now, random),
    url: '',
    title: '',
    sharedTitle: first.trim().replace(/:$/, '').slice(0, 300),
    note: '',
    tags: [],
    status: 'todo',
    addedAt: now,
    updatedAt: now,
    doneAt: null,
    sourceText: source,
  };
  doc.items.push(item);
  return { item, existed: false };
}

// A recipe without a page and with nothing typed in yet (a new one that
// was closed at once).
export const isBlank = (item) =>
  !item.url && !item.sourceText && !item.title && !item.note && !item.tags.length && !item.photos?.length && !(item.recipe && parseRecipe(item.recipe));

// Changes the fields in patch that differ; stamps updatedAt when anything
// changed. patch.recipe = null removes the correction. Returns the item or
// null.
export function updateItem(doc, id, patch, now) {
  const item = doc.items.find((i) => i.id === id);
  if (!item) return null;
  const next = { ...item };
  if ('title' in patch) next.title = String(patch.title ?? '').trim().slice(0, 300);
  if ('sharedTitle' in patch) next.sharedTitle = String(patch.sharedTitle ?? '').trim().slice(0, 300);
  if ('note' in patch) next.note = String(patch.note ?? '').slice(0, MAX_TEXT);
  if ('tags' in patch) next.tags = parseTags(patch.tags);
  // An empty address makes it a recipe without a page; a wrong one is ignored.
  if ('url' in patch) next.url = String(patch.url ?? '').trim() ? (cleanUrl(patch.url) ?? item.url) : '';
  if ('status' in patch && STATUSES.includes(patch.status)) {
    next.status = patch.status;
    next.doneAt = patch.status === 'done' ? (item.status === 'done' ? item.doneAt : now) : null;
  }
  if ('recipe' in patch) {
    // An empty correction is kept: it hides a wrong recipe from the page.
    const r = patch.recipe ? (parseRecipe(patch.recipe) ?? { ingredients: [], steps: [] }) : null;
    if (r) next.recipe = r;
    else delete next.recipe;
  }
  if ('photos' in patch) {
    const photos = parsePhotos(patch.photos);
    if (photos.length) next.photos = photos;
    else delete next.photos;
  }
  if (stableJson(next) === stableJson(item)) return item;
  if (next.url !== item.url) delete next.meta; // the Action fetches the new page
  next.updatedAt = Math.max(now, item.updatedAt + 1);
  Object.keys(item).forEach((k) => delete item[k]);
  Object.assign(item, next);
  return item;
}

export const toggleDone = (doc, id, now) => {
  const item = doc.items.find((i) => i.id === id);
  return item ? updateItem(doc, id, { status: item.status === 'done' ? 'todo' : 'done' }, now) : null;
};

// Deletes a recipe and leaves a tombstone, so other devices delete it too.
// Its photos get tombstones as well.
export function deleteItem(doc, id, now) {
  const i = doc.items.findIndex((x) => x.id === id);
  if (i < 0) return null;
  const [item] = doc.items.splice(i, 1);
  doc.tombstones[id] = now;
  for (const p of item.photos ?? []) doc.tombstones[p] = now;
  return item;
}

// Undoes deleteItem (right after it, on the same device).
export function restoreItem(doc, item) {
  delete doc.tombstones[item.id];
  for (const p of item.photos ?? []) delete doc.tombstones[p];
  if (!doc.items.some((i) => i.id === item.id)) doc.items.push(item);
}

// Renames a tag on every recipe, or removes it when the new name is empty.
export function renameTag(doc, from, to, now) {
  const [target] = parseTags([to]);
  let n = 0;
  for (const item of doc.items) {
    if (!item.tags.includes(from)) continue;
    const tags = item.tags.map((t) => (t === from ? target : t)).filter(Boolean);
    updateItem(doc, item.id, { tags }, now);
    n++;
  }
  return n;
}

// ---------- reading and lists ----------

// Tags with the number of recipes, most used first.
export function tagCounts(items) {
  const counts = new Map();
  for (const i of items) for (const t of i.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pl'));
}

// Lower case without accents, for search: "Łódź" -> "lodz".
export function fold(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'l')
    .toLowerCase();
}

function haystack(item) {
  const m = item.meta ?? {};
  const r = recipeOf(item);
  const lines = (sections) => (sections ?? []).flatMap((s) => [s.name, ...s.items]);
  return fold(
    [item.title, item.sharedTitle, item.url, item.sourceText, domainOf(item.url), item.note, item.tags.join(' '), m.title, m.description, m.site, m.author, r?.yields, ...lines(r?.ingredients)]
      .filter(Boolean)
      .join(' \n '),
  );
}

// A search word without its last letter when it is long enough, so that
// "pomidory" finds "pomidorów" and "cukinia" finds "cukinie".
const stem = (w) => (w.length >= 5 ? w.slice(0, -1) : w);

// The recipes that match the filters. query: words that must all occur,
// in any field including the ingredients; "#tag" requires the tag.
// status: 'todo' | 'done' | 'all'. sort: 'added' (newest first; tried ones
// by the time they were tried) or 'opened' (by openedAt, { id: ms }, most
// recent first; recipes never opened after them, newest first).
export function filterItems(items, { query = '', status = 'all', tag = '', sort = 'added', openedAt = {} } = {}) {
  const words = [];
  const tags = tag ? [tag] : [];
  for (const w of String(query).trim().split(/\s+/).filter(Boolean)) {
    if (w.startsWith('#') && w.length > 1) tags.push(...parseTags([w]));
    else words.push(stem(fold(w)));
  }
  const out = items.filter(
    (i) =>
      (status === 'all' || i.status === status) &&
      tags.every((t) => i.tags.includes(t)) &&
      (!words.length || ((h) => words.every((w) => h.includes(w)))(haystack(i))),
  );
  const when = (i) => (status === 'done' ? (i.doneAt ?? i.addedAt) : i.addedAt);
  const opened = (i) => (sort === 'opened' && Number.isFinite(openedAt[i.id]) ? openedAt[i.id] : -Infinity);
  return out.sort((a, b) => opened(b) - opened(a) || when(b) - when(a) || (a.id < b.id ? 1 : -1));
}

// ---------- reading, checking and saving the document ----------

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const num = (x) => (Number.isFinite(x) ? x : null);

// "1 kg of kapusta kiszona", "2 szt. of cebula": some sites build the
// ingredients in their page data from an English template.
const STRAY_OF = /^(\s*[\d½⅓⅔¼¾⅛⅜⅝⅞][\d\s.,/½⅓⅔¼¾⅛⅜⅝⅞–-]*(?:\p{L}+\.?\s+){0,2})of\s+(?=\S)/u;
const POLISH_LETTERS = /[ąćęłńóśźż]/i;

// The recipe of a page without the stray English "of" in its ingredients,
// unless the page is in English ("2 cups of flour").
export function dropStrayOf(recipe, lang = '') {
  if (!recipe || /^en\b/i.test(lang)) return recipe;
  const text = recipe.ingredients.flatMap((s) => s.items).join('\n');
  if (!lang && !POLISH_LETTERS.test(text)) return recipe;
  const ingredients = recipe.ingredients.map((s) => ({ ...s, items: s.items.map((i) => i.replace(STRAY_OF, '$1')) }));
  return { ...recipe, ingredients };
}

function parseMeta(m) {
  if (!isObj(m) || !Number.isFinite(m.fetchedAt)) return undefined;
  const out = { fetchedAt: m.fetchedAt };
  for (const k of ['title', 'description', 'site', 'author', 'lang', 'error', 'finalUrl', 'via']) {
    if (typeof m[k] === 'string' && m[k]) out[k] = m[k].slice(0, 1000);
  }
  if (typeof m.image === 'string' && /^https?:\/\//i.test(m.image)) out.image = m.image.slice(0, 2000);
  if (Number.isFinite(m.attempts)) out.attempts = m.attempts;
  if (Array.isArray(m.photos)) out.photos = parsePhotos(m.photos);
  if (Array.isArray(m.pages)) out.pages = parsePhotos(m.pages);
  if (isObj(m.turns)) {
    const turns = Object.entries(m.turns).filter(([id, deg]) => PHOTO_ID.test(id) && [90, 180, 270].includes(deg));
    if (turns.length) out.turns = Object.fromEntries(turns);
  }
  const recipe = dropStrayOf(parseRecipe(m.recipe), out.lang);
  if (recipe) out.recipe = recipe;
  return out;
}

// Whether a title names the site, as titles of pages do
// ("Kapusta z grzybami | AniaGotuje.pl").
function namesSite(title, url, site) {
  const host = domainOf(url).split('.');
  const names = [site, host.length > 1 ? host.at(-2) : ''].map(squash).filter((n) => n.length >= 4);
  const t = squash(title);
  return names.some((n) => t.includes(n));
}

function parseItem(x) {
  if (!isObj(x) || typeof x.id !== 'string' || !x.id) return null;
  const url = x.url === '' ? '' : cleanUrl(x.url);
  if (url === null) return null;
  const addedAt = num(x.addedAt) ?? num(x.updatedAt) ?? 0;
  const meta = parseMeta(x.meta);
  let title = typeof x.title === 'string' ? x.title.slice(0, 300) : '';
  let sharedTitle = typeof x.sharedTitle === 'string' ? x.sharedTitle.slice(0, 300) : '';
  // Items saved before sharedTitle existed kept the shared title in title.
  // A title that names the site is the title of the page, so it moves.
  if (!('sharedTitle' in x) && url && title && namesSite(title, url, meta?.site)) {
    sharedTitle = title;
    title = '';
  }
  const item = {
    id: x.id,
    url,
    title,
    sharedTitle,
    note: typeof x.note === 'string' ? x.note.slice(0, MAX_TEXT) : '',
    tags: parseTags(Array.isArray(x.tags) ? x.tags : []),
    status: STATUSES.includes(x.status) ? x.status : 'todo',
    addedAt,
    updatedAt: num(x.updatedAt) ?? addedAt,
    doneAt: x.status === 'done' ? num(x.doneAt) : null,
  };
  // An empty correction (no lines at all) is kept: it hides the page recipe.
  if (typeof x.sourceText === 'string' && x.sourceText.trim()) item.sourceText = x.sourceText.slice(0, MAX_SOURCE);
  if (isObj(x.recipe)) item.recipe = parseRecipe(x.recipe) ?? { ingredients: [], steps: [] };
  const photos = parsePhotos(x.photos);
  if (photos.length) item.photos = photos;
  if (meta) item.meta = meta;
  return item;
}

// A document from JSON (storage, the repository or a backup file), checked
// and completed; null when it is not a Przepisy document.
export function parseDoc(raw) {
  if (!isObj(raw) || !Array.isArray(raw.items)) return null;
  const tombstones = {};
  if (isObj(raw.tombstones)) {
    for (const [id, at] of Object.entries(raw.tombstones)) if (Number.isFinite(at)) tombstones[id] = at;
  }
  const seen = new Set();
  const items = [];
  for (const x of raw.items) {
    const item = parseItem(x);
    if (item && !seen.has(item.id) && !(item.id in tombstones)) {
      seen.add(item.id);
      items.push(withoutDeletedPhotos(item, tombstones));
    }
  }
  return { przepisy: DOC_VERSION, items, tombstones };
}

// The item without the photos that have tombstones.
function withoutDeletedPhotos(item, tombstones) {
  if (!item.photos?.some((p) => p in tombstones)) return item;
  const out = { ...item, photos: item.photos.filter((p) => !(p in tombstones)) };
  if (!out.photos.length) delete out.photos;
  return out;
}

export function loadDoc(storage) {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    return (text && parseDoc(JSON.parse(text))) || emptyDoc();
  } catch {
    return emptyDoc();
  }
}

export function saveDoc(storage, doc) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(doc));
    return true;
  } catch {
    return false;
  }
}

// ---------- merging copies from two devices ----------

// The newer of two versions of a recipe. Fields (the correction included)
// go by updatedAt; the page data (meta) go by fetchedAt, because the
// Action changes them without touching updatedAt. Photos are those of both,
// in the order of the newer: a photo added on one device is not lost to an
// edit on another, and deleted ones go by their tombstones (mergeDocs).
function mergeItem(a, b) {
  let base;
  if (a.updatedAt !== b.updatedAt) base = a.updatedAt > b.updatedAt ? a : b;
  else base = stableJson({ ...a, meta: undefined }) >= stableJson({ ...b, meta: undefined }) ? a : b;
  const ma = a.meta?.fetchedAt ?? -1;
  const mb = b.meta?.fetchedAt ?? -1;
  let meta = ma >= mb ? a.meta : b.meta;
  // A changed address means the page data of the old one no longer apply.
  if (meta && meta !== base.meta && (ma >= mb ? a : b).url !== base.url) meta = base.meta;
  const out = { ...base, addedAt: Math.min(a.addedAt, b.addedAt) };
  if (meta) out.meta = meta;
  else delete out.meta;
  const photos = unionPhotos(base.photos, (base === a ? b : a).photos);
  if (photos.length) out.photos = photos;
  return out;
}

// Two recipes with the same address saved on different devices become one:
// the id of the earlier one, the newer fields, the tags of both. The other
// id gets a tombstone, so both devices arrive at the same result.
function dedupe(items, tombstones) {
  const byKey = new Map();
  for (const item of [...items].sort((a, b) => a.addedAt - b.addedAt || (a.id < b.id ? -1 : 1))) {
    const key = urlKey(item.url) ?? item.id;
    const first = byKey.get(key);
    if (!first) {
      byKey.set(key, item);
      continue;
    }
    const newer = item.updatedAt > first.updatedAt ? item : first;
    const merged = {
      ...newer,
      id: first.id,
      addedAt: first.addedAt,
      sharedTitle: newer.sharedTitle || (newer === first ? item : first).sharedTitle,
      tags: parseTags([...first.tags, ...item.tags]),
      note: [first.note, item.note].filter(Boolean).filter((n, i, all) => all.indexOf(n) === i).join('\n\n').slice(0, MAX_TEXT),
      updatedAt: Math.max(first.updatedAt, item.updatedAt),
    };
    const meta = (first.meta?.fetchedAt ?? -1) >= (item.meta?.fetchedAt ?? -1) ? first.meta : item.meta;
    if (meta) merged.meta = meta;
    else delete merged.meta;
    const photos = unionPhotos(newer.photos, (newer === item ? first : item).photos);
    if (photos.length) merged.photos = photos;
    else delete merged.photos;
    byKey.set(key, merged);
    tombstones[item.id] = Math.max(tombstones[item.id] ?? 0, item.updatedAt);
  }
  return [...byKey.values()];
}

// Merges the local document with the one from the repository (or null).
// The result does not depend on which side is which.
export function mergeDocs(local, remote) {
  const a = parseDoc(local) ?? emptyDoc();
  const b = remote ? (parseDoc(remote) ?? emptyDoc()) : emptyDoc();
  const tombstones = { ...a.tombstones };
  for (const [id, at] of Object.entries(b.tombstones)) tombstones[id] = Math.max(tombstones[id] ?? 0, at);
  const byId = new Map();
  for (const item of [...a.items, ...b.items]) {
    if (item.id in tombstones) continue;
    const other = byId.get(item.id);
    byId.set(item.id, other ? mergeItem(other, item) : item);
  }
  const items = dedupe([...byId.values()], tombstones)
    .map((i) => withoutDeletedPhotos(i, tombstones))
    .sort((x, y) => x.addedAt - y.addedAt || (x.id < y.id ? -1 : 1));
  return { przepisy: DOC_VERSION, items, tombstones };
}

// JSON with sorted keys, to compare documents.
export function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .filter((k) => value[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

// Recipes still waiting for the Action.
export const waitingForMeta = (doc) => doc.items.some((i) => ((i.url || i.sourceText) && !i.meta) || photosToRead(i));
