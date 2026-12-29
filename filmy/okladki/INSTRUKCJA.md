# Okładki zaplecza: instrukcja dla okładkarza

Każdy film i serial z zaplecza (`/filmy/filmweb/`) dostaje własny, ręcznie narysowany obrazek okładki.
Kolejka jest w [BRAKUJACE.md](BRAKUJACE.md), a podgląd w `/filmy/okladki/podglad.html`.

## Plik

- Jeden plik na tytuł: `filmy/okladki/<typ>-<id>.svg`, np. `film-825.svg` albo `serial-10066117.svg`.
  Nazwę bierzesz z pierwszej kolumny BRAKUJACE.md.
- `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">`: zawsze ten viewBox, bez `width` i `height`.
- **Nie wolno:** `<text>`, `<image>`, `<script>`, `<foreignObject>` ani linków poza plik. Tytuł, obsadę i naklejki dokłada strona.
- Do 16 KB. Celuj w 3–8 KB: kształty, ścieżki i gradienty, bez tysięcy punktów.
- Id gradientów dowolne, bo każdy plik jest osobnym obrazkiem.

## Kadr: co widać na pudełku

Okładka stoi pionowo, a obrazek 200×200 jest przycięty do kształtu pudełka:

- **Widać mniej więcej x 32–168.** Boki odpadają, więc ważne rzeczy trzymaj w środkowych 130 px.
- **Góra (y 0–28) jest zakryta** czarnym paskiem z nazwiskami aktorów.
- **Dół (y ~120–200) zakrywa tytuł** na ciemnym gradiencie. Tu dawaj ciemny pierwszy plan, ziemię albo wodę.
- **Najważniejsza scena idzie w pas y 30–120.** Po lewej, na wysokości ok. y 60, może się pojawić mała naklejka z oceną.

## Styl

Wzorem jest sześć okładek z sali w `filmy/filmy.js` (obiekt `MOTYWY`: `mars`, `wyspa`, `las`, `dzungla`,
`chinatown`, `turniej`). To jest ten klimat, który się podoba:

- Malowane okładki z wypożyczalni z lat 80. i 90.: mocne niebo w gradiencie, duże sylwetki, warstwy od jasnego tła do prawie czarnego pierwszego planu.
- 3–5 kolorów plus jeden akcent, który świeci: słońce, neon, ogień, błyskawica, światło reflektora.
- Faktura z prostych środków: gwiazdy, deszcz, mgła (pas gradientu z przezroczystością), poświata (radialGradient).
- **Każda okładka inna.** Nie powtarzaj kompozycji „słońce na środku” film po filmie. Zmieniaj porę dnia, plan i kolory.
  Kolor może podpowiadać gatunek: horror zimny i ciemny, komedia ciepła i jasna, sci-fi cyjan i fiolet.

## Treść

- Film pokazuj przez **miejsce, przedmiot albo sytuację**, które go wyróżniają, np. wyspę-więzienie, dżunglę z helikopterem albo uliczkę z lampionami.
- **Bez twarzy i podobizn prawdziwych aktorów.** Postacie tylko jako sylwetki.
- **Bez logo, znaków towarowych i kopiowania oficjalnych plakatów.** To ma być własny obrazek o filmie, a nie przerysowany plakat.
- **Bez spoilerów.** Nie zdradzaj zakończenia ani zwrotów akcji, czyli rysuj premisę, nie finał.
- Jeśli nie znasz filmu, sprawdź, o czym jest: Filmweb (`https://www.filmweb.pl/film/x-ROK-ID`, ID z nazwy pliku) albo Wikipedia. Bierz tylko premisę i miejsce akcji, nic nie przepisuj.

## Praca partiami

1. Weź kolejne ~10 pozycji z góry listy „Brakuje” w [BRAKUJACE.md](BRAKUJACE.md).
2. Narysuj pliki.
3. `python tools/okladki_spis.py` sprawdza pliki i dopisuje je do `spis.json`. Popraw wszystko z sekcji „Do poprawy”.
4. Obejrzyj je na `http://localhost:8080/filmy/okladki/podglad.html?id=film-1,film-2,…` (serwer: `python -m http.server 8080` w katalogu repo).
   Sprawdź rozmiar mały i duży: czy scena jest czytelna, czy tytuł jej nie zasłania, czy nic ważnego nie ucieka za krawędź.
5. Commit tylko plików z `filmy/okladki/`: `okładki: <tytuły albo liczba> (N)`.

Ruszasz tylko `filmy/okladki/`. `filmy/filmweb/dane.json` zmienia automat, nie Ty.
