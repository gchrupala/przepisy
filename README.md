# Przepisy

Zbiór przepisów z sieci. Stronę z przepisem udostępnia się do aplikacji (albo wkleja link); aplikacja zapisuje adres, a GitHub Action wyciąga ze strony przepis: dla ilu osób, składniki i kroki. Działa w przeglądarce telefonu i komputera, da się ją zainstalować (PWA) i działa bez internetu. Zbudowana tak jak [Doczytania](https://github.com/gchrupala/doczytania).

Adres: `https://gchrupala.github.io/przepisy/` (po włączeniu GitHub Pages: Settings → Pages → „Deploy from a branch”, katalog `/ (root)`).

## Co robi

- **Dodawanie.** Android: po instalacji Przepisy są na liście „Udostępnij”. Komputer: przycisk „+ Przepisy” na pasku zakładek albo wklejenie linku w pole wyszukiwania. iPhone: skrót w aplikacji Skróty (instrukcje w ustawieniach). Tak samo można wkleić albo udostępnić sam tekst przepisu, bez linku (np. z wiadomości): GitHub Action czyta z niego przepis modelem językowym, jak ze strony bez danych schema.org.
- **Własne przepisy.** Przycisk „+” na liście tworzy przepis bez strony: tytuł, porcje, składniki i kroki wpisuje się ręcznie. Adres można dopisać później.
- **Własne zdjęcia.** „Dodaj zdjęcie” w widoku przepisu (aparat albo galeria): zdjęcie gotowego dania albo strony z książki. Przepis wpisany przez „+” może być samym zdjęciem (np. stron z książki albo kartki): GitHub Action odczyta z niego składniki i kroki. Zdjęcia przegląda się na całym ekranie (stuknięcie powiększa); pierwsze zdjęcie dania jest główne i widać je na liście zamiast zdjęcia ze strony. Zdjęcia samego przepisu (strony, kartki) są osobno, pod przepisem, obrócone tekstem do góry; GitHub Action rozpoznaje je i ich obrót przy odczycie. Aplikacja zmniejsza je do 1600 px i usuwa z nich dane aparatu, np. miejsce zrobienia. Zdjęcia HEIC (domyślny format aparatu w wielu telefonach) czyta dekoderem libheif, bo poza Safari przeglądarki ich nie odczytują.
- **Przepis.** Widok przepisu pokazuje zdjęcie, liczbę osób, czas, składniki i kroki. Składniki i kroki można odhaczać w trakcie gotowania; przycisk ze słońcem na górnym pasku trzyma ekran włączony. Przyciski − i + przy składnikach przeliczają ilości: na inną liczbę osób, gdy przepis ją podaje, a w przeciwnym razie mnożnikiem (×½, ×2…). Miary zapisane słowem („szklanka mąki”, „a cup of flour”) liczą się jako jedna i dostają właściwą formę („2 szklanki”, „5 szklanek”). Wymiary, temperatury i czasy zostają; nazwy składników nie zmieniają końcówek. Przepis da się poprawić albo wpisać ręcznie („Popraw przepis”); poprawka ma pierwszeństwo przed wyciągiem ze strony i można do niego wrócić.
- **Udostępnianie.** Przycisk „Udostępnij” w widoku przepisu wysyła przepis jako tekst (tytuł, porcje, składniki, kroki i adres strony, bez notatki i tagów) przez systemowe menu udostępniania; gdzie go nie ma, kopiuje tekst do schowka. Odbiorca z Przepisami może udostępnić tę wiadomość dalej do aplikacji: adres w tekście wystarczy, żeby zapisać przepis, a przepis bez strony zapisze się z tekstu.
- **Język.** Interfejs po polsku albo po angielsku; domyślnie według języka przeglądarki. Przełącznik PL | EN jest na liście przepisów; w ustawieniach można wrócić do języka przeglądarki.
- **Porządkowanie i szukanie.** Zakładki „Wszystkie”, „Do wypróbowania”, „Wypróbowane”, tagi, notatka. Kolejność: ostatnio dodane albo ostatnio otwierane (czas otwarcia zapisuje się tylko na danym urządzeniu). Szukanie po tytule, serwisie, tagach, notatce i składnikach, bez polskich znaków i z grubsza bez końcówek („pomidory” znajdzie „pomidorów”).

## Skąd się bierze przepis

Przeglądarka nie może pobierać cudzych stron (CORS), więc robi to workflow `.github/workflows/przepisy-recipes.yml` w repozytorium z danymi (`gchrupala/app-data`), po każdej synchronizacji i raz dziennie:

1. Dane schema.org na stronie, przez bibliotekę [recipe-scrapers](https://github.com/hhursev/recipe-scrapers). Ma je większość serwisów z przepisami.
2. Gdy ich brak lub są niepełne: tekst strony czyta model językowy. Claude, gdy w repozytorium jest sekret `ANTHROPIC_API_KEY` (domyślnie `claude-opus-5-5`, zmienna `PRZEPISY_MODEL`); bez niego Mistral, gdy jest sekret `MISTRAL_API_KEY` (domyślnie `mistral-small-latest`, zmienna `PRZEPISY_MISTRAL_MODEL`). Bez żadnego klucza zostają tylko strony z danymi schema.org.

Ten sam model czyta przepis wklejony jako tekst i przepis, który jest tylko zdjęciami (bez strony, tekstu i bez przepisu wpisanego ręcznie): najwyżej 8 pierwszych zdjęć, w kolejności. Gdy dojdzie albo zniknie zdjęcie, czyta je jeszcze raz (`meta.photos` mówi, które przeczytał). Zdjęcie zrobione bokiem akcja najpierw obraca tekstem do góry (Tesseract), bo Mistral źle czyta tekst bokiem. Zdjęcia idą wtedy do API Anthropic albo Mistral.

Wynik trafia do pola `meta` przepisu; aplikacja ma go po następnej synchronizacji (sama sprawdza kilka razy przez kilka minut po dodaniu). Strony za logowaniem (Instagram, TikTok) zwykle się nie pobiorą.

## Synchronizacja

Jak w Doczytaniach i Myo: plik `<imię>/przepisy.json` w prywatnym repozytorium, token fine-grained z uprawnieniem „Contents: Read and write”. Na tym samym urządzeniu formularz podpowiada połączenie z Doczytań albo Myo.

Własne zdjęcia są osobnymi plikami, `<imię>/przepisy-zdjecia/<id>.jpg`; w danych przepis ma tylko ich identyfikatory (`photos`). Na urządzeniu leżą w IndexedDB, a inne urządzenia pobierają je, gdy są potrzebne. Bez połączenia z GitHubem zdjęcia zostają tylko na urządzeniu, na którym je dodano, i nie ma ich w kopii danych.

## Praca nad kodem

```sh
npm start   # serwer lokalny na http://localhost:8080
npm test    # testy logiki (Node 18+)
```

| Plik | Co zawiera |
| --- | --- |
| `index.html`, `styles.css` | strona i wygląd (jasny i ciemny motyw) |
| `manifest.webmanifest` | instalacja i `share_target` |
| `js/store.js` | model danych: adresy, przepisy, poprawki, tagi, wyszukiwanie, łączenie kopii |
| `js/sync.js` | synchronizacja z plikiem w repozytorium GitHub i pliki zdjęć |
| `js/photos.js` | zdjęcia na urządzeniu (IndexedDB) i ich zmniejszanie |
| `vendor/libheif/` | dekoder zdjęć HEIC (libheif w WebAssembly, LGPL), ładowany dopiero z pierwszym takim zdjęciem |
| `js/app.js` | widoki i obsługa zdarzeń |
| `js/i18n.js` | teksty interfejsu po polsku i angielsku |
| `sw.js` | praca bez internetu |
| `test/` | testy `node --test` |
