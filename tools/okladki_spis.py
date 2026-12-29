"""Spis okładek z zaplecza: które filmy i seriale z Filmwebu mają już swoją okładkę, a których brakuje.

Uruchom:  python tools/okladki_spis.py
(robi to też codzienny workflow filmweb.yml, zaraz po pobraniu danych z Filmwebu)

Okładka = plik filmy/okladki/<typ>-<id>.svg, np. film-825.svg (sam obrazek 200×200, bez tekstu;
tytuł, obsadę i naklejki dokłada strona). Zasady rysowania: filmy/okladki/INSTRUKCJA.md.

Wynik:
  filmy/okladki/spis.json      — lista gotowych okładek; strona czyta ją, żeby wiedzieć, gdzie wstawić plik
  filmy/okladki/BRAKUJACE.md   — kolejka dla okładkarza: czego brakuje (w kolejności robienia),
                                 co jest gotowe i które pliki nie pasują do żadnego filmu
Sprawdza też każdy plik (poprawny SVG, viewBox 0 0 200 200, bez tekstu i linków na zewnątrz, rozmiar).
"""
import json
import pathlib
import re
import sys
import xml.etree.ElementTree as ET

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = pathlib.Path(__file__).resolve().parent.parent
DANE = ROOT / "filmy" / "filmweb" / "dane.json"
DIR = ROOT / "filmy" / "okladki"
MAX_KB = 16
DZIAL = {"chce": "do obejrzenia", "obejrzane": "obejrzane"}


def sprawdz(plik):
    """Lista problemów z plikiem okładki (pusta = w porządku)."""
    bledy = []
    tekst = plik.read_text(encoding="utf-8")
    if len(tekst.encode("utf-8")) > MAX_KB * 1024:
        bledy.append(f"za duży ({len(tekst.encode('utf-8')) // 1024} KB, limit {MAX_KB} KB)")
    try:
        svg = ET.fromstring(tekst)
    except ET.ParseError as e:
        return [f"niepoprawny SVG: {e}"]
    if not svg.tag.endswith("svg"):
        bledy.append("główny element to nie <svg>")
    if re.sub(r"\s+", " ", svg.get("viewBox", "")).strip() != "0 0 200 200":
        bledy.append('viewBox musi być "0 0 200 200"')
    for el in svg.iter():
        nazwa = el.tag.split("}")[-1]
        if nazwa in ("text", "tspan", "textPath", "foreignObject", "script", "image"):
            bledy.append(f"niedozwolony element <{nazwa}>")
        for k, v in el.attrib.items():
            if k.endswith("href") and not v.startswith("#"):
                bledy.append(f"link na zewnątrz ({v[:40]})")
    return sorted(set(bledy))


def main():
    d = json.loads(DANE.read_text(encoding="utf-8"))
    tytuly = d["tytuly"]
    DIR.mkdir(parents=True, exist_ok=True)

    # kolejność robienia: najpierw to, co widać na wejściu (do obejrzenia), potem obejrzane od najnowszych, seriale na końcu
    kolejka, widziane = [], set()
    for dzial, lista in (("chce", d["chce"]), ("obejrzane", d["obejrzane"])):
        for x in sorted(lista, key=lambda x: x["typ"] == "serial"):
            klucz = f'{x["typ"]}-{x["id"]}'
            if klucz in widziane:
                continue
            widziane.add(klucz)
            kolejka.append((klucz, dzial, x, tytuly.get(str(x["id"]), {})))
    kolejka.sort(key=lambda k: (k[2]["typ"] == "serial", k[1] != "chce"))  # stabilnie: filmy przed serialami

    pliki = {p.stem: p for p in DIR.glob("*.svg")}
    gotowe, brakujace, problemy = [], [], {}
    for klucz, dzial, x, t in kolejka:
        if klucz in pliki:
            bledy = sprawdz(pliki[klucz])
            if bledy:
                problemy[klucz] = bledy
            else:
                gotowe.append(klucz)
        else:
            brakujace.append((klucz, dzial, x, t))
    nieuzywane = sorted(set(pliki) - widziane)

    spis = {"gotowe": sorted(gotowe)}
    stary = json.loads((DIR / "spis.json").read_text(encoding="utf-8")) if (DIR / "spis.json").exists() else None
    if spis != stary:
        (DIR / "spis.json").write_text(json.dumps(spis, ensure_ascii=False, indent=0) + "\n", encoding="utf-8", newline="\n")

    def wiersz(klucz, dzial, x, t):
        oryg = f' ({t["oryginalny"]})' if t.get("oryginalny") else ""
        gat = ", ".join(t.get("gatunki", [])) or "—"
        ocena = f' · ★{x["ocena"]}' if x.get("ocena") else ""
        return f'| `{klucz}.svg` | {t.get("tytul", "?")}{oryg} | {t.get("rok", "")} | {gat} | {DZIAL[dzial]}{ocena} |'

    md = ["# Okładki zaplecza", "",
          "Plik generuje `python tools/okladki_spis.py` (także codzienny workflow). Nie edytuj ręcznie.",
          "Jak rysować: [INSTRUKCJA.md](INSTRUKCJA.md). Podgląd wszystkich okładek: `/filmy/okladki/podglad.html`.", "",
          f"**Gotowe: {len(gotowe)} · brakuje: {len(brakujace)}"
          + (f" · do poprawy: {len(problemy)}" if problemy else "")
          + (f" · nieużywane pliki: {len(nieuzywane)}" if nieuzywane else "") + "**", ""]
    if problemy:
        md += ["## Do poprawy", "", *[f"- `{k}.svg`: {'; '.join(b)}" for k, b in problemy.items()], ""]
    md += ["## Brakuje (w kolejności robienia)", "",
           "| plik | tytuł | rok | gatunki | dział |", "|---|---|---|---|---|",
           *[wiersz(*b) for b in brakujace], ""]
    if nieuzywane:
        md += ["## Nieużywane pliki", "", "Okładki, których filmu nie ma już w danych z Filmwebu (np. usunięta ocena).", "",
               *[f"- `{k}.svg`" for k in nieuzywane], ""]
    md += ["## Gotowe", "", *[f"- `{k}.svg` — {tytuly.get(k.split('-', 1)[1], {}).get('tytul', '?')}" for k in sorted(gotowe)], ""]
    nowy_md = "\n".join(md)
    plik_md = DIR / "BRAKUJACE.md"
    if not plik_md.exists() or plik_md.read_text(encoding="utf-8") != nowy_md:
        plik_md.write_text(nowy_md, encoding="utf-8", newline="\n")

    print(f"Okładki: gotowe {len(gotowe)}, brakuje {len(brakujace)}, do poprawy {len(problemy)}, nieużywane {len(nieuzywane)}.")
    for k, b in problemy.items():
        print(f"  {k}.svg: {'; '.join(b)}")


if __name__ == "__main__":
    main()
