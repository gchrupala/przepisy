# libheif

Dekoder zdjęć HEIC/HEIF (domyślny format aparatu w wielu telefonach), którego Chrome i Firefox nie mają. `js/photos.js` ładuje go dopiero wtedy, gdy przeglądarka nie odczyta wybranego zdjęcia, a plik jest w formacie HEIF.

- Źródło: pakiet npm [`libheif-js`](https://github.com/catdad-experiments/libheif-js) 1.23.7, katalog `libheif-wasm/` (`libheif.js`, `libheif.wasm`), bez zmian. To kompilacja [libheif](https://github.com/strukturag/libheif) do WebAssembly.
- Licencja: LGPL-3.0 (biblioteka libheif), zob. `LICENSE`. Kod źródłowy jest pod linkami powyżej; pliki można podmienić na inną wersję tego samego pakietu.
- Aktualizacja: `npm pack libheif-js@<wersja>`, skopiować `libheif-wasm/libheif.js`, `libheif-wasm/libheif.wasm` i `LICENSE`, zmienić wersję tutaj i podbić `VERSION` w `sw.js`.
