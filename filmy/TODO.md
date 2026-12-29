# Filmy: na później

## Seriale na zapleczu

Wyłączone 29.12.2026: na razie zaplecze pokazuje same filmy.
Seriale wracają jako osobna zakładka, zarówno obejrzane, jak i „Chce zobaczyć”.

Co trzeba zrobić:
- `tools/filmweb_fetch.py`: `TYPY = ("film", "serial")`. Pobieranie ocen i „Chce zobaczyć” dla seriali już działa.
- `filmy/filmy.js`: wrócić z działem `seriale: 'SERIALE'` w `DZIALY` i z filtrem `f.typ === 'serial'` w `wDziale`.
  Działy `chce` i `obejrzane` filtrują już po `typ === 'film'`. Pudełko serialu (`box`) i link do Filmwebu dalej obsługują seriale.
- Przemyśleć, czy „Chce zobaczyć” seriali ma iść do zakładki SERIALE, czy do osobnej.
- Pełna historia ocen seriali: tak samo jak filmów, przez import z zalogowanego Filmwebu (`--import`).
- Okładki: `tools/okladki_spis.py` sam wstawi seriale do kolejki (pliki `serial-<id>.svg`).
