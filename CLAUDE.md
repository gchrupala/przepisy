# Przepisy

Aplikacja webowa (PWA) do zbierania przepisów z sieci. Statyczne pliki w katalogu głównym, bez zależności i bez budowania. Jedyny wyjątek: `vendor/libheif/` (dekoder HEIC w WebAssembly, LGPL, opis w `vendor/libheif/README.md`), ładowany dopiero z pierwszym zdjęciem HEIC. Wzorowana na Doczytaniach (gchrupala/doczytania): ta sama synchronizacja i ten sam układ plików.

- `js/store.js`: model danych i logika (adresy, przepisy, `editRecipe`, tagi, wyszukiwanie, `mergeDocs`). Czysta logika bez DOM, czas jako argument. Logikę dodawaj tu, z testami.
- `js/sync.js`: synchronizacja z `<osoba>/przepisy.json` w prywatnym repozytorium. `parsePerson` musi dawać ten sam folder co w Myo, MaxApkach i Doczytaniach.
- `js/photos.js`: własne zdjęcia na urządzeniu (IndexedDB `przepisy-zdjecia`) i ich zmniejszanie. HEIC (aparaty wielu telefonów) czyta tylko Safari; gdzie przeglądarka go nie odczyta, `decodeHeif` ładuje `vendor/libheif`.
- `js/app.js`: widoki i zdarzenia.
- `js/i18n.js`: teksty interfejsu po polsku i angielsku (`t(klucz, …)`). Nowy tekst dopisz do obu słowników; test sprawdza, że mają te same klucze. Język wybiera się przełącznikiem PL | EN na liście albo w ustawieniach (`prefs.lang`: `auto`, `pl`, `en`); `auto` bierze język przeglądarki.
- Wielkość tekstu (`prefs.text`: `normal`, `large`, `larger`) to `data-text` na `<html>`, które zmienia bazowy rozmiar czcionki (125%, 150%). Rozmiary tekstu w `styles.css` podawaj w `rem` albo `em`, nie w `px`, żeby rosły razem z nim.
- `sw.js`: nowe pliki dopisz do `APP_FILES`; przy każdej zmianie plików aplikacji podbij `VERSION`. Usuwa tylko własne stare cache (prefiks `przepisy-app-`), bo inne aplikacje na gchrupala.github.io dzielą cache.
- Przepis ze strony (`meta`, z `meta.recipe`) dopisuje skrypt `.github/scripts/przepisy_recipes.py` w gchrupala/app-data. Nie zmienia `updatedAt`; `meta` łączy się według `meta.fetchedAt`. Zmiana formatu `meta` wymaga zmian po obu stronach (`parseMeta`).
- Przepis bez strony ma `url: ''`. Wpisany ręcznie ma tylko pole `recipe`; akcja go pomija (`needs_work`). Wklejony albo udostępniony jako tekst bez linku (`addText`, `isRecipeText`) ma pole `sourceText`; akcja czyta go modelem (`from_text`) i zapisuje wynik w `meta`, jak przy stronie.
- Poprawka ręczna to pole `recipe` przepisu; łączy się według `updatedAt` i ma pierwszeństwo przed `meta.recipe`.
- Tytuł: `title` to tytuł wpisany ręcznie, `sharedTitle` to tytuł, który przyszedł z udostępnionym adresem (zwykle tytuł strony). Wyświetlany jest `title`, potem `meta.title`, potem `sharedTitle` (`titleOf`).
- Własne zdjęcia: w danych tylko `photos: [id]` (pierwsze główne), pliki `<osoba>/przepisy-zdjecia/<id>.jpg`. `photos` łączy się jako suma obu kopii, a usunięte zdjęcie (także z usuniętym przepisem) dostaje tombstone pod swoim id. Plik znika z repozytorium dopiero minutę po usunięciu (`PHOTO_GRACE`, na „Cofnij”). Zdjęcia idą do repozytorium przed danymi. Akcja ich nie zmienia (uruchamia się tylko na `*/przepisy.json`), ale czyta: przepis bez strony, bez `sourceText` i bez `recipe`, który ma zdjęcia (`readsPhotos`), model odczytuje ze zdjęć (najwyżej 8 pierwszych, `MAX_PHOTOS_READ`), a `meta.photos` zapisuje, które przeczytał. Inny zbiór zdjęć (nie kolejność) to ponowny odczyt (`photosToRead`, `photos_read` w skrypcie). `meta.pages` to zdjęcia, na których jest przepis (strony), a `meta.turns` mówi, o ile obrócić zdjęcie, żeby tekst stał prosto (Tesseract w akcji). Strony (`pagePhotos`) aplikacja pokazuje pod przepisem, obrócone; na górze i na liście tylko zdjęcia dania (`dishPhotos`). Plików zdjęć nikt nie obraca.

## Zasady

- Interfejs po polsku i po angielsku: żadnych tekstów na sztywno w `app.js`. Słowa w `store.js` (etykiety porcji i czasu, tekst do udostępnienia) biorą argument `lang`. Komentarze w kodzie po angielsku.
- Dane w `localStorage` pod `przepisy:v1`; zmiany modelu muszą wczytywać stare dane (`parseDoc`).
- Token GitHuba pod osobnym kluczem `przepisy:sync`; nie może trafić do danych ani kopii.
- Każde usunięcie dopisuje tombstone, inaczej przepis wróci z innego urządzenia.
- Przed wypchnięciem: `npm test`.
