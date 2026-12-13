// Interface texts in Polish and English. A value is a string or a function
// of its parameters. Values may hold HTML, so anything from the data must be
// escaped by the caller before it goes in. A link inside a sentence comes as
// a function (link) that turns the link text into the element.
//
// Every key must be in both languages (test/i18n.test.js checks it).

export const LANGS = ['pl', 'en'];

// The language to use: the one chosen in settings ('pl' | 'en'), else the
// first of the browser's languages that the app has, else English.
export function pickLang(choice, languages = []) {
  if (LANGS.includes(choice)) return choice;
  for (const l of languages ?? []) {
    const base = String(l ?? '').toLowerCase().split('-')[0];
    if (LANGS.includes(base)) return base;
  }
  return 'en';
}

const pl = {
  // common
  settings: 'Ustawienia',
  back: 'Wróć',
  close: 'Zamknij',
  done: 'Gotowe',
  delete: 'Usuń',
  confirmDelete: 'Na pewno usunąć?',
  tried: 'Wypróbowany',
  share: 'Udostępnij',

  // tabs
  tabAll: 'Wszystkie',
  tabTodo: 'Do wypróbowania',
  tabDone: 'Wypróbowane',

  // times
  justNow: 'przed chwilą',
  todayAt: (time) => `dziś, ${time}`,

  // sync button and notices
  syncing: 'Synchronizuję…',
  syncNotWorking: 'Synchronizacja nie działa',
  syncedAgo: (ago) => `Zsynchronizowano ${ago}. Synchronizuj teraz`,
  syncNow: 'Synchronizuj teraz',
  noStorage: 'Przeglądarka nie zapisuje danych na tym urządzeniu (np. tryb prywatny). Po zamknięciu strony zmiany przepadną.',
  syncBroken: 'Synchronizacja z GitHubem nie działa. Szczegóły w ustawieniach.',

  // sync errors
  syncErr_repoFormat: 'Wpisz repozytorium jako właściciel/nazwa, np. gchrupala/app-data.',
  syncErr_person: 'Wpisz imię. Od niego zależy folder z danymi w repozytorium.',
  syncErr_token: 'Wklej token.',
  syncErr_auth: 'GitHub nie przyjął tokena. Mógł wygasnąć; utwórz nowy i połącz ponownie.',
  syncErr_forbidden: 'Token nie ma prawa zapisu w tym repozytorium (Contents: Read and write).',
  syncErr_notFound: 'Nie ma takiego repozytorium albo token nie ma do niego dostępu.',
  syncErr_public: 'To repozytorium jest publiczne. Użyj prywatnego.',
  syncErr_conflict: 'Plik w repozytorium zmieniał się w trakcie. Spróbuj jeszcze raz.',
  syncErr_bad: 'Synchronizacja się nie udała. Plik w repozytorium może być uszkodzony.',

  // list
  newRecipe: 'Nowy przepis: wpisz go albo dodaj zdjęcie',
  search: 'Szukaj albo wklej link',
  clear: 'Wyczyść',
  add: 'Dodaj',
  paste: 'Wklej',
  filters: 'Filtry',
  sortLabel: 'Kolejność',
  sortAdded: 'ostatnio dodane',
  sortOpened: 'ostatnio otwierane',
  nothingMatches: 'Nic tu nie pasuje',
  showAll: 'Pokaż wszystko',
  hintKnown: 'Ten przepis już jest zapisany. „Dodaj” go otworzy.',
  hintLink: 'To jest link. Naciśnij „Dodaj”, żeby zapisać przepis.',
  stateBlank: 'bez treści',
  stateWaiting: 'czeka na przepis',
  stateFailed: 'nie udało się pobrać',
  stateNone: 'bez przepisu',
  ownRecipeShort: 'własny przepis',
  textRecipeShort: 'z tekstu',
  triedShort: 'wypróbowany',
  emptyTitle: 'Nie ma jeszcze przepisów.',
  emptyBody: (link) =>
    `Udostępnij stronę z przepisem z innej aplikacji albo wklej link w pole powyżej. Aplikacja zapisze adres, a GitHub wyciągnie ze strony porcje, składniki i kroki. Tak samo możesz wkleić albo udostępnić sam tekst przepisu, np. z wiadomości. Przepis bez strony, np. z książki, wpiszesz albo sfotografujesz przyciskiem +. Sposoby dodawania i połączenie z GitHubem są w ${link('ustawieniach')}.`,

  // one recipe
  pageRecipeHidden: 'Przepis ze strony jest ukryty.',
  readRecipeHidden: 'Odczytany przepis jest ukryty.',
  showAgain: 'Pokaż go znowu',
  recipeBlank: 'Ten przepis jest jeszcze pusty.',
  recipeSoon: 'Przepis pojawi się za minutę lub dwie, gdy GitHub pobierze stronę.',
  textSoon: 'Składniki i kroki pojawią się za minutę lub dwie, gdy GitHub odczyta tekst.',
  textNeedsSync: (link) =>
    `Przepis z tekstu odczytuje GitHub. Połącz aplikację z GitHubem w ${link('ustawieniach')} albo wpisz przepis sam.`,
  textFailed: (error, again) =>
    `Nie udało się odczytać tekstu (${error}).${again ? ' GitHub spróbuje jeszcze raz za dzień.' : ''} Możesz wpisać przepis sam.`,
  noRecipeInText: (noModel) =>
    noModel
      ? 'Tekst czeka na odczyt: model językowy jest wyłączony (brak klucza w repozytorium). Możesz wpisać przepis sam.'
      : 'W tekście nie znaleziono przepisu. Możesz wpisać go sam.',
  recipeNeedsSync: (link) =>
    `Przepis ze strony pobiera GitHub. Połącz aplikację z GitHubem w ${link('ustawieniach')} albo wpisz przepis sam.`,
  fetchFailed: (error, again) =>
    `Nie udało się pobrać strony (${error}).${again ? ' GitHub spróbuje jeszcze raz za dzień.' : ''} Możesz wpisać przepis sam.`,
  noRecipeFound: (noModel) =>
    `Na stronie nie znaleziono przepisu.${noModel ? ' Strona nie ma danych przepisu w kodzie, a odczyt tekstu przez model językowy jest wyłączony (brak klucza w repozytorium).' : ''} Możesz wpisać go sam.`,
  source_schema: 'Przepis z danych na stronie.',
  source_claude: 'Przepis odczytany z tekstu strony przez model Claude; może mieć błędy.',
  source_mistral: 'Przepis odczytany z tekstu strony przez model Mistral; może mieć błędy.',
  source_hand: 'Przepis poprawiony ręcznie.',
  source_own: 'Przepis wpisany ręcznie.',
  source_text_claude: 'Przepis odczytany z wklejonego tekstu przez model Claude; może mieć błędy.',
  source_text_mistral: 'Przepis odczytany z wklejonego tekstu przez model Mistral; może mieć błędy.',
  source_photos_claude: 'Przepis odczytany ze zdjęć przez model Claude; może mieć błędy.',
  source_photos_mistral: 'Przepis odczytany ze zdjęć przez model Mistral; może mieć błędy.',
  photosSoon: 'Składniki i kroki pojawią się za minutę lub dwie, gdy GitHub odczyta zdjęcia.',
  photosNeedSync: (settings, fill) =>
    `Przepis ze zdjęć odczytuje GitHub. Połącz aplikację z GitHubem w ${settings('ustawieniach')} albo ${fill('wpisz przepis sam')}.`,
  photosReread: 'Zdjęcia się zmieniły: po synchronizacji GitHub odczyta przepis jeszcze raz.',
  photosFailed: (error, again, fill) =>
    `Nie udało się odczytać zdjęć (${error}).${again ? ' GitHub spróbuje jeszcze raz za dzień.' : ''} Możesz ${fill('wpisać przepis sam')}.`,
  noRecipeInPhotos: (noModel, fill) =>
    noModel
      ? `Zdjęcia czekają na odczyt: model językowy jest wyłączony (brak klucza w repozytorium). Możesz ${fill('wpisać przepis sam')}.`
      : `Na zdjęciach nie znaleziono przepisu. Możesz ${fill('wpisać go sam')}.`,
  pastedText: 'Wklejony tekst',
  ingredients: 'Składniki',
  method: 'Przygotowanie',
  keepAwake: 'Nie wygaszaj ekranu',
  wakeOn: 'Ekran nie gaśnie. Wyłącz',
  amounts: 'Ilość składników',
  scaledServings: (n) => `Dla <strong>${n}</strong> ${n === 1 ? 'osoby' : 'osób'}`,
  scaledFactor: (f) => `Ilość <strong>×${f}</strong>`,
  fewerPeople: 'Mniej osób',
  morePeople: 'Więcej osób',
  less: 'Mniej',
  more: 'Więcej',
  ownRecipe: 'Własny przepis',
  addNote: 'Dodaj notatkę',
  editNote: 'Zmień notatkę',
  textRecipe: 'Przepis z wklejonego tekstu',
  titleTagsNote: 'Tytuł, tagi i notatka',
  correctRecipe: 'Popraw przepis',
  enterRecipe: 'Wpisz przepis',
  wakeRefused: 'Przeglądarka nie pozwoliła wyłączyć wygaszania ekranu.',
  copied: 'Skopiowano przepis. Wklej go, gdzie chcesz.',
  shareFailed: 'Przeglądarka nie pozwoliła udostępnić ani skopiować przepisu.',

  // edit sheet
  edit: 'Edycja',
  editRecipe: 'Edycja przepisu',
  yourTags: 'Twoje tagi',
  pageTitle: (title) => `Tytuł na stronie: „${title}”.`,
  afterSync: 'Porcje, składniki i kroki pojawią się po synchronizacji, gdy GitHub pobierze stronę.',
  withoutSync: 'Bez połączenia z GitHubem przepis trzeba wpisać samemu.',
  title: 'Tytuł',
  tags: 'Tagi',
  tagsHint: '(oddzielone przecinkami)',
  note: 'Notatka',
  address: 'Adres',
  addressHint: '(strona z przepisem, jeśli jest)',
  saved: 'Zapisano',
  alreadySaved: 'Już był zapisany',
  recipe: 'Przepis',
  restorePage: 'Przywróć przepis ze strony',
  restoreRead: 'Przywróć odczytany przepis',
  formHelp: 'Jeden składnik albo krok w wierszu. Wiersz zaczynający się od # to nagłówek części, np. „# Ciasto”.',
  servings: 'Dla ilu osób',
  servingsExample: 'np. 4 albo „około 20 pierogów”',
  steps: 'Kroki',

  // settings
  language: 'Język',
  langAuto: 'Auto',
  textSize: 'Wielkość tekstu',
  textNormal: 'Zwykła',
  textLarge: 'Duża',
  textLarger: 'Bardzo duża',
  android:
    'Zainstaluj aplikację: w Chrome menu ⋮ → „Zainstaluj aplikację” (albo „Dodaj do ekranu głównego”). Potem w dowolnej aplikacji wybierz „Udostępnij” → <strong>Przepisy</strong>.',
  iosIntro: 'Safari nie pozwala aplikacjom z sieci odbierać udostępnień. Można zrobić skrót w aplikacji Skróty:',
  iosStep1: 'Nowy skrót → w ustawieniach skrótu włącz „Pokaż w arkuszu udostępniania”, typ: adresy URL.',
  iosStep2: (code) => `Dodaj czynność „Tekst” z treścią ${code} i zaraz po niej zmienną „Dane wejściowe skrótu”.`,
  iosStep3: 'Dodaj czynność „Otwórz adresy URL”.',
  iosNote:
    'Skrót otwiera Przepisy w Safari. Dane w Safari i w aplikacji dodanej do ekranu początkowego są na iPhonie osobne; połącz obie z GitHubem, a będą takie same.',
  bookmarklet: (button) =>
    `Przeciągnij ten przycisk na pasek zakładek: ${button}. Kliknięty na stronie z przepisem zapisuje ją tutaj. Można też wkleić link w pole wyszukiwania.`,
  dragBookmarklet: 'Przeciągnij ten przycisk na pasek zakładek.',
  help: 'Pomoc',
  helpAndroid: 'Dodawanie na Androidzie',
  helpIos: 'Dodawanie na iPhonie i iPadzie',
  helpComputer: 'Dodawanie na komputerze',
  whereFrom: 'Skąd się bierze przepis',
  whereFromBody:
    'Przeglądarka nie może pobierać cudzych stron, więc robi to GitHub Action w repozytorium z danymi, po każdej synchronizacji. Większość stron z przepisami ma w kodzie dane przepisu (schema.org); wtedy porcje, składniki i kroki są takie jak na stronie. Inne strony czyta model językowy: Claude, jeśli w repozytorium jest sekret <code>ANTHROPIC_API_KEY</code>, a bez niego Mistral, jeśli jest sekret <code>MISTRAL_API_KEY</code>. Ten sam model odczytuje przepisy wklejone jako tekst i przepisy ze zdjęć (np. stron z książki; najwyżej 8 pierwszych zdjęć).',
  whereFromNote:
    'Strony za logowaniem (Instagram, TikTok, część serwisów) zwykle się nie pobiorą. Taki przepis można wpisać samemu: „Wpisz przepis” w widoku przepisu.',
  rename: 'Zmień nazwę',
  renameTag: (tag) => `Nowa nazwa tagu #${tag}:`,
  removeTag: (tag) => `Usunąć tag #${tag} ze wszystkich przepisów?`,
  backup: 'Kopia danych',
  download: 'Pobierz kopię',
  load: 'Wczytaj kopię',
  imported: (n) => `Wczytano. Nowych przepisów: ${n}.`,
  notBackup: 'To nie jest plik z kopią Przepisów.',
  version: (v, code) => `Przepisy · wersja ${v} · ${code('kod')}`,

  // sync settings
  syncHead: 'Synchronizacja z GitHubem',
  syncShort: 'Te same przepisy na wszystkich urządzeniach i przepisy pobierane ze stron.',
  syncHow: 'Jak połączyć',
  lastSync: (ago) => `Ostatnio: ${ago}.`,
  neverSynced: 'Jeszcze nie zsynchronizowano.',
  connectedTo: (repo, path) => `Połączono z <strong>${repo}</strong>, plik <code>${path}</code>.`,
  disconnect: 'Odłącz',
  confirmDisconnect: 'Na pewno odłączyć?',
  disconnectNote: 'Odłączenie usuwa token z tego urządzenia. Przepisy zostają tu i w repozytorium.',
  filledFrom: (app) =>
    `Formularz wypełniono danymi połączenia z ${{ doczytania: 'Doczytaniami', myo: 'Myo' }[app] ?? app} na tym urządzeniu.`,
  syncIntro:
    'Przepisy trafiają do pliku <code>&lt;imię&gt;/przepisy.json</code> w prywatnym repozytorium, tak jak w Doczytaniach i Myo, a własne zdjęcia do folderu <code>&lt;imię&gt;/przepisy-zdjecia</code>. Każde urządzenie połączone z tym samym repozytorium i imieniem ma te same przepisy. Bez połączenia aplikacja działa, ale nie wyciąga przepisów ze stron.',
  syncStep1: (link) => `Prywatne repozytorium, np. <code>app-data</code>: ${link} (albo istniejące).`,
  syncStep2: (link) => `Token z uprawnieniem „Contents: Read and write” do tego repozytorium: ${link}. Może być ten sam co w Doczytaniach.`,
  syncStep3: 'Wpisz poniżej repozytorium, imię i token.',
  repo: 'Repozytorium',
  repoPlaceholder: 'właściciel/nazwa',
  person: 'Imię',
  personPlaceholder: 'np. Grzegorz',
  token: 'Token',
  connecting: 'Łączę…',
  connect: 'Połącz',

  // own photos
  addPhoto: 'Dodaj zdjęcie',
  recipePhotos: 'Zdjęcia przepisu',
  fillInOrPhoto: (fill, photo) => `${fill('Wpisz go')} albo ${photo('dodaj zdjęcie')}.`,
  photoOfRecipe: 'Dodaj zdjęcie przepisu',
  photoInsteadOfTyping: 'Np. strony z książki albo kartki. GitHub odczyta z nich składniki i kroki, nie trzeba przepisywać.',
  addingPhotos: (n) => (n > 1 ? `Dodaję zdjęcia (${n})…` : 'Dodaję zdjęcie…'),
  photosAdded: (n) => (n > 1 ? `Dodano zdjęcia: ${n}.` : 'Dodano zdjęcie.'),
  photosUnread: (n, some) =>
    n > 1 ? `Nie udało się odczytać plików: ${n}.` : some ? 'Jednego pliku nie udało się odczytać.' : 'Nie udało się odczytać zdjęcia.',
  photoStorageFailed: 'Przeglądarka nie pozwala zapisać zdjęć na tym urządzeniu.',
  photoLimit: (n) => `Przepis może mieć najwyżej ${n} zdjęć.`,
  photo: 'Zdjęcie',
  photoOf: (i, n) => `Zdjęcie ${i} z ${n}`,
  previous: 'Poprzednie',
  next: 'Następne',
  makeMainPhoto: 'Ustaw jako główne',
  mainPhotoSet: 'To zdjęcie jest teraz główne.',
  photoDeleted: 'Usunięto zdjęcie.',
  photoMissingSync: 'Tego zdjęcia nie ma jeszcze na tym urządzeniu. Pojawi się po synchronizacji urządzenia, na którym je dodano.',
  photoMissingLocal: 'Tego zdjęcia nie ma na tym urządzeniu. Inne urządzenia przekazują zdjęcia przez synchronizację z GitHubem.',
  backupPhotos:
    'Własnych zdjęć w kopii nie ma. Są na urządzeniu, na którym je dodano, a po połączeniu z GitHubem także w repozytorium, w folderze <code>&lt;imię&gt;/przepisy-zdjecia</code>.',

  // adding
  notALink: 'To nie jest link, który da się zapisać.',
  wasSaved: 'Ten przepis już był zapisany.',
  savedToast: 'Zapisano.',
  open: 'Otwórz',
  noLinkShared: 'W udostępnionym tekście nie było linku ani przepisu.',
  noLinkClipboard: 'W schowku nie ma linku ani przepisu.',
  noClipboard: 'Przeglądarka nie dała dostępu do schowka. Wklej link albo przepis w pole.',
  deleted: 'Usunięto.',
  undo: 'Cofnij',
};

const en = {
  // common
  settings: 'Settings',
  back: 'Back',
  close: 'Close',
  done: 'Done',
  delete: 'Delete',
  confirmDelete: 'Really delete?',
  tried: 'Tried',
  share: 'Share',

  // tabs
  tabAll: 'All',
  tabTodo: 'To try',
  tabDone: 'Tried',

  // times
  justNow: 'just now',
  todayAt: (time) => `today, ${time}`,

  // sync button and notices
  syncing: 'Syncing…',
  syncNotWorking: 'Sync is not working',
  syncedAgo: (ago) => `Synced ${ago}. Sync now`,
  syncNow: 'Sync now',
  noStorage: 'The browser does not save data on this device (private mode, for example). Changes will be lost when the page closes.',
  syncBroken: 'Sync with GitHub is not working. Details in settings.',

  // sync errors
  syncErr_repoFormat: 'Enter the repository as owner/name, e.g. gchrupala/app-data.',
  syncErr_person: 'Enter a name. It sets the folder for the data in the repository.',
  syncErr_token: 'Paste the token.',
  syncErr_auth: 'GitHub did not accept the token. It may have expired; create a new one and connect again.',
  syncErr_forbidden: 'The token cannot write to this repository (Contents: Read and write).',
  syncErr_notFound: 'There is no such repository, or the token has no access to it.',
  syncErr_public: 'This repository is public. Use a private one.',
  syncErr_conflict: 'The file in the repository changed in the meantime. Try again.',
  syncErr_bad: 'Sync failed. The file in the repository may be damaged.',

  // list
  newRecipe: 'New recipe: type it in or add a photo',
  search: 'Search or paste a link',
  clear: 'Clear',
  add: 'Add',
  paste: 'Paste',
  filters: 'Filters',
  sortLabel: 'Order',
  sortAdded: 'recently added',
  sortOpened: 'recently opened',
  nothingMatches: 'Nothing matches',
  showAll: 'Show all',
  hintKnown: 'This recipe is already saved. “Add” will open it.',
  hintLink: 'This is a link. Press “Add” to save the recipe.',
  stateBlank: 'empty',
  stateWaiting: 'waiting for the recipe',
  stateFailed: 'could not be fetched',
  stateNone: 'no recipe',
  ownRecipeShort: 'own recipe',
  textRecipeShort: 'from text',
  triedShort: 'tried',
  emptyTitle: 'No recipes yet.',
  emptyBody: (link) =>
    `Share a recipe page from another app or paste a link into the field above. The app saves the address, and GitHub extracts the servings, ingredients and steps from the page. You can paste or share the text of a recipe in the same way, e.g. from a message. A recipe without a page, e.g. from a cookbook, can be typed in or photographed with the + button. Ways of adding recipes and the connection to GitHub are in ${link('settings')}.`,

  // one recipe
  pageRecipeHidden: 'The recipe from the page is hidden.',
  readRecipeHidden: 'The recipe as read is hidden.',
  showAgain: 'Show it again',
  recipeBlank: 'This recipe is still empty.',
  recipeSoon: 'The recipe will appear in a minute or two, once GitHub fetches the page.',
  textSoon: 'The ingredients and steps will appear in a minute or two, once GitHub reads the text.',
  textNeedsSync: (link) =>
    `GitHub reads the recipe from the text. Connect the app to GitHub in ${link('settings')}, or enter the recipe yourself.`,
  textFailed: (error, again) =>
    `The text could not be read (${error}).${again ? ' GitHub will try again in a day.' : ''} You can enter the recipe yourself.`,
  noRecipeInText: (noModel) =>
    noModel
      ? 'The text is waiting to be read: the language model is off (no key in the repository). You can enter the recipe yourself.'
      : 'No recipe was found in the text. You can enter it yourself.',
  recipeNeedsSync: (link) =>
    `GitHub fetches the recipe from the page. Connect the app to GitHub in ${link('settings')}, or enter the recipe yourself.`,
  fetchFailed: (error, again) =>
    `The page could not be fetched (${error}).${again ? ' GitHub will try again in a day.' : ''} You can enter the recipe yourself.`,
  noRecipeFound: (noModel) =>
    `No recipe was found on the page.${noModel ? ' The page has no recipe data in its code, and reading the text with a language model is off (no key in the repository).' : ''} You can enter it yourself.`,
  source_schema: 'Recipe from the data on the page.',
  source_claude: 'Recipe read from the text of the page by the Claude model; it may contain mistakes.',
  source_mistral: 'Recipe read from the text of the page by the Mistral model; it may contain mistakes.',
  source_hand: 'Recipe corrected by hand.',
  source_own: 'Recipe written by hand.',
  source_text_claude: 'Recipe read from the pasted text by the Claude model; it may contain mistakes.',
  source_text_mistral: 'Recipe read from the pasted text by the Mistral model; it may contain mistakes.',
  source_photos_claude: 'Recipe read from the photos by the Claude model; it may contain mistakes.',
  source_photos_mistral: 'Recipe read from the photos by the Mistral model; it may contain mistakes.',
  photosSoon: 'The ingredients and steps will appear in a minute or two, once GitHub reads the photos.',
  photosNeedSync: (settings, fill) =>
    `GitHub reads the recipe from the photos. Connect the app to GitHub in ${settings('settings')}, or ${fill('enter the recipe yourself')}.`,
  photosReread: 'The photos changed: GitHub will read the recipe again after syncing.',
  photosFailed: (error, again, fill) =>
    `The photos could not be read (${error}).${again ? ' GitHub will try again in a day.' : ''} You can ${fill('enter the recipe yourself')}.`,
  noRecipeInPhotos: (noModel, fill) =>
    noModel
      ? `The photos are waiting to be read: the language model is off (no key in the repository). You can ${fill('enter the recipe yourself')}.`
      : `No recipe was found in the photos. You can ${fill('enter it yourself')}.`,
  pastedText: 'Pasted text',
  ingredients: 'Ingredients',
  method: 'Method',
  keepAwake: 'Keep screen on',
  wakeOn: 'Screen stays on. Turn off',
  amounts: 'Ingredient amounts',
  scaledServings: (n) => `Serves <strong>${n}</strong>`,
  scaledFactor: (f) => `Amounts <strong>×${f}</strong>`,
  fewerPeople: 'Fewer people',
  morePeople: 'More people',
  less: 'Less',
  more: 'More',
  ownRecipe: 'Own recipe',
  addNote: 'Add a note',
  editNote: 'Edit the note',
  textRecipe: 'Recipe from pasted text',
  titleTagsNote: 'Title, tags and note',
  correctRecipe: 'Edit recipe',
  enterRecipe: 'Enter recipe',
  wakeRefused: 'The browser did not allow keeping the screen on.',
  copied: 'Recipe copied. Paste it wherever you like.',
  shareFailed: 'The browser did not allow sharing or copying the recipe.',

  // edit sheet
  edit: 'Edit',
  editRecipe: 'Edit recipe',
  yourTags: 'Your tags',
  pageTitle: (title) => `Title on the page: “${title}”.`,
  afterSync: 'Servings, ingredients and steps will appear after syncing, once GitHub fetches the page.',
  withoutSync: 'Without a connection to GitHub, the recipe has to be entered by hand.',
  title: 'Title',
  tags: 'Tags',
  tagsHint: '(separated by commas)',
  note: 'Note',
  address: 'Address',
  addressHint: '(the recipe page, if there is one)',
  saved: 'Saved',
  alreadySaved: 'Already saved',
  recipe: 'Recipe',
  restorePage: 'Restore the recipe from the page',
  restoreRead: 'Restore the recipe as read',
  formHelp: 'One ingredient or step per line. A line starting with # is the heading of a part, e.g. “# Dough”.',
  servings: 'Servings',
  servingsExample: 'e.g. 4 or “about 20 dumplings”',
  steps: 'Steps',

  // settings
  language: 'Language',
  langAuto: 'Auto',
  textSize: 'Text size',
  textNormal: 'Normal',
  textLarge: 'Large',
  textLarger: 'Very large',
  android:
    'Install the app: in Chrome, menu ⋮ → “Install app” (or “Add to Home screen”). Then, in any app, choose “Share” → <strong>Przepisy</strong>.',
  iosIntro: 'Safari does not let web apps receive shares. You can make a shortcut in the Shortcuts app:',
  iosStep1: 'New shortcut → in the shortcut details turn on “Show in Share Sheet”, type: URLs.',
  iosStep2: (code) => `Add a “Text” action containing ${code} followed directly by the “Shortcut Input” variable.`,
  iosStep3: 'Add an “Open URLs” action.',
  iosNote:
    'The shortcut opens Przepisy in Safari. On an iPhone, Safari and the app added to the Home Screen keep separate data; connect both to GitHub and they will be the same.',
  bookmarklet: (button) =>
    `Drag this button to the bookmarks bar: ${button}. Clicked on a recipe page, it saves the page here. You can also paste a link into the search field.`,
  dragBookmarklet: 'Drag this button to the bookmarks bar.',
  help: 'Help',
  helpAndroid: 'Adding on Android',
  helpIos: 'Adding on iPhone and iPad',
  helpComputer: 'Adding on a computer',
  whereFrom: 'Where the recipe comes from',
  whereFromBody:
    'The browser cannot fetch other sites’ pages, so a GitHub Action in the data repository does it after each sync. Most recipe sites have the recipe data in their code (schema.org); then the servings, ingredients and steps are as on the page. Other pages are read by a language model: Claude if the repository has the secret <code>ANTHROPIC_API_KEY</code>, otherwise Mistral if it has the secret <code>MISTRAL_API_KEY</code>. The same model reads recipes pasted as text and recipes from photos (e.g. cookbook pages; the first 8 photos at most).',
  whereFromNote:
    'Pages behind a login (Instagram, TikTok, some other sites) usually cannot be fetched. You can enter such a recipe yourself: “Enter recipe” in the recipe view.',
  rename: 'Rename',
  renameTag: (tag) => `New name for the tag #${tag}:`,
  removeTag: (tag) => `Remove the tag #${tag} from all recipes?`,
  backup: 'Backup',
  download: 'Download backup',
  load: 'Load backup',
  imported: (n) => `Loaded. New recipes: ${n}.`,
  notBackup: 'This is not a Przepisy backup file.',
  version: (v, code) => `Przepisy · version ${v} · ${code('code')}`,

  // sync settings
  syncHead: 'Sync with GitHub',
  syncShort: 'The same recipes on all your devices, and recipes fetched from pages.',
  syncHow: 'How to connect',
  lastSync: (ago) => `Last synced: ${ago}.`,
  neverSynced: 'Not synced yet.',
  connectedTo: (repo, path) => `Connected to <strong>${repo}</strong>, file <code>${path}</code>.`,
  disconnect: 'Disconnect',
  confirmDisconnect: 'Really disconnect?',
  disconnectNote: 'Disconnecting removes the token from this device. The recipes stay here and in the repository.',
  filledFrom: (app) =>
    `The form was filled in from the connection of ${{ doczytania: 'Doczytania', myo: 'Myo' }[app] ?? app} on this device.`,
  syncIntro:
    'Recipes go to the file <code>&lt;name&gt;/przepisy.json</code> in a private repository, as in Doczytania and Myo, and your own photos to the folder <code>&lt;name&gt;/przepisy-zdjecia</code>. Every device connected to the same repository and name has the same recipes. Without a connection the app works, but does not extract recipes from pages.',
  syncStep1: (link) => `A private repository, e.g. <code>app-data</code>: ${link} (or an existing one).`,
  syncStep2: (link) => `A token with the “Contents: Read and write” permission for this repository: ${link}. It can be the same as in Doczytania.`,
  syncStep3: 'Enter the repository, name and token below.',
  repo: 'Repository',
  repoPlaceholder: 'owner/name',
  person: 'Name',
  personPlaceholder: 'e.g. Grzegorz',
  token: 'Token',
  connecting: 'Connecting…',
  connect: 'Connect',

  // own photos
  addPhoto: 'Add photo',
  recipePhotos: 'Photos of the recipe',
  fillInOrPhoto: (fill, photo) => `${fill('Enter it')} or ${photo('add a photo')}.`,
  photoOfRecipe: 'Add a photo of the recipe',
  photoInsteadOfTyping: 'E.g. a cookbook page or a recipe card. GitHub reads the ingredients and steps from it, no need to type them in.',
  addingPhotos: (n) => (n > 1 ? `Adding ${n} photos…` : 'Adding the photo…'),
  photosAdded: (n) => (n > 1 ? `${n} photos added.` : 'Photo added.'),
  photosUnread: (n, some) => (n > 1 ? `${n} files could not be read.` : some ? 'One file could not be read.' : 'The photo could not be read.'),
  photoStorageFailed: 'The browser does not allow saving photos on this device.',
  photoLimit: (n) => `A recipe can have at most ${n} photos.`,
  photo: 'Photo',
  photoOf: (i, n) => `Photo ${i} of ${n}`,
  previous: 'Previous',
  next: 'Next',
  makeMainPhoto: 'Make main photo',
  mainPhotoSet: 'This is now the main photo.',
  photoDeleted: 'Photo deleted.',
  photoMissingSync: 'This photo is not on this device yet. It will arrive once the device it was added on syncs.',
  photoMissingLocal: 'This photo is not on this device. Devices pass photos on through sync with GitHub.',
  backupPhotos:
    'Your own photos are not in the backup. They are on the device they were added on and, with a GitHub connection, also in the repository, in the folder <code>&lt;name&gt;/przepisy-zdjecia</code>.',

  // adding
  notALink: 'This is not a link that can be saved.',
  wasSaved: 'This recipe was already saved.',
  savedToast: 'Saved.',
  open: 'Open',
  noLinkShared: 'There was no link or recipe in the shared text.',
  noLinkClipboard: 'There is no link or recipe on the clipboard.',
  noClipboard: 'The browser did not allow access to the clipboard. Paste the link or recipe into the field.',
  deleted: 'Deleted.',
  undo: 'Undo',
};

export const STRINGS = { pl, en };

let current = 'pl';

export const setLang = (lang) => {
  current = LANGS.includes(lang) ? lang : 'pl';
};

export const getLang = () => current;

export const has = (key) => key in STRINGS[current];

// The text for key in the current language, with its parameters filled in.
export function t(key, ...args) {
  const value = STRINGS[current][key] ?? STRINGS.pl[key] ?? key;
  return typeof value === 'function' ? value(...args) : value;
}
