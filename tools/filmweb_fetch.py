"""Pobiera moje oceny i listę „Chce zobaczyć” z Filmwebu do filmy/filmweb/dane.json.

Uruchamiane codziennie przez GitHub Actions (.github/workflows/filmweb.yml), ręcznie:
    python tools/filmweb_fetch.py
Bez logowania i bez tokena: korzysta z tego samego API, z którego czyta strona Filmwebu.

Ograniczenie Filmwebu: niezalogowany widzi tylko 100 najnowszych ocen. Dlatego plik działa
jak archiwum: każde uruchomienie dopisuje nowe oceny, a starszych nie kasuje. Całą historię
można wczytać raz z pliku zrobionego na zalogowanym Filmwebie:
    python tools/filmweb_fetch.py --import oceny.json
(oceny.json: lista {"id": 825, "typ": "film", "timestamp": ...} albo surowe odpowiedzi API z "votes").

Dane filmów (tytuł, rok, reżyser, obsada, gatunki) są pobierane tylko raz na film i trzymane w pliku.
Plik zmienia się tylko wtedy, gdy coś się naprawdę zmieniło, żeby workflow nie robił pustych commitów.
"""
import datetime
import json
import pathlib
import sys
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

UID = 3710102          # mój numer użytkownika na Filmwebie (profil PaFt)
API = "https://www.filmweb.pl/api/v1"
OUT = pathlib.Path(__file__).resolve().parent.parent / "filmy" / "filmweb" / "dane.json"
TYPY = ("film",)       # na razie same filmy; seriale: zob. filmy/TODO.md
PRZERWA = 0.25         # sekundy między zapytaniami, żeby nie zasypać Filmwebu


def get(path, proby=3):
    req = urllib.request.Request(API + path, headers={"User-Agent": "Mozilla/5.0 (pawkoyapko filmy)", "x-locale": "pl_PL"})
    for i in range(proby):
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                time.sleep(PRZERWA)
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                return None
            if i == proby - 1:
                raise
        except (urllib.error.URLError, TimeoutError):
            if i == proby - 1:
                raise
        time.sleep(2 * (i + 1))


def data(view):
    """20261223 → "2026-12-23"."""
    s = str(view or "")
    return f"{s[:4]}-{s[4:6]}-{s[6:8]}" if len(s) == 8 else None


def szczegoly(fid):
    """Tytuł i podstawowe dane jednego filmu albo serialu (same fakty, bez opisu fabuły)."""
    info = get(f"/title/{fid}/info") or {}
    pre = get(f"/film/{fid}/preview") or {}
    tytul = info.get("title") or (pre.get("title") or {}).get("title")
    oryg = info.get("originalTitle") or (pre.get("originalTitle") or {}).get("title")
    d = {
        "tytul": tytul or oryg or f"#{fid}",
        "rok": info.get("year") or pre.get("year"),
        "typ": info.get("type") or pre.get("entityName"),
        "rezyser": [p["name"] for p in pre.get("directors") or []][:2],
        "obsada": [p["name"] for p in pre.get("mainCast") or []][:4],
        "gatunki": [g["name"]["text"] for g in pre.get("genres") or [] if g.get("name")],
        "kraje": [c["name"]["text"] for c in pre.get("countries") or [] if isinstance(c.get("name"), dict)],
        "minuty": pre.get("duration"),
    }
    if oryg and oryg != tytul:
        d["oryginalny"] = oryg
    return {k: v for k, v in d.items() if v not in (None, "", [])}


def wczytaj_import(sciezka):
    surowe = json.loads(pathlib.Path(sciezka).read_text(encoding="utf-8"))
    if isinstance(surowe, dict):
        surowe = [surowe]
    wynik = []
    for x in surowe:
        if isinstance(x, dict) and "votes" in x:
            wynik += [{"id": v["id"]["id"], "typ": v["id"]["name"], "timestamp": v.get("timestamp")} for v in x["votes"]]
        elif isinstance(x, dict) and "id" in x:
            wynik.append(x)
    return wynik


def main():
    stare = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    # opisy fabuły to tekst Filmwebu, więc nie trzymamy ich u siebie (strona linkuje do Filmwebu)
    tytuly = {k: {p: x for p, x in v.items() if p != "opis"} for k, v in stare.get("tytuly", {}).items()}
    oceny = {f'{o["typ"]}-{o["id"]}': o for o in stare.get("obejrzane", []) if o["typ"] in TYPY}

    # lista ocen: 100 najnowszych z Filmwebu (+ ewentualnie import całej historii)
    lista = []
    for typ in TYPY:
        odp = get(f"/users/{UID}/votes/{typ}") or {}
        lista += [{"id": v["id"]["id"], "typ": typ, "timestamp": v.get("timestamp")} for v in odp.get("votes", [])]
    if "--import" in sys.argv:
        lista += [v for v in wczytaj_import(sys.argv[sys.argv.index("--import") + 1]) if v["typ"] in TYPY]

    nowe = 0
    for v in lista:
        klucz = f'{v["typ"]}-{v["id"]}'
        stara = oceny.get(klucz)
        if stara and stara.get("ts") == v.get("timestamp"):
            continue  # ta sama ocena co ostatnio
        g = get(f'/users/{UID}/votes/{v["typ"]}/{v["id"]}')
        if not g or not g.get("rate"):
            continue
        o = {"id": v["id"], "typ": v["typ"], "ocena": g["rate"], "obejrzano": data(g.get("viewDate")), "ts": g.get("timestamp") or v.get("timestamp")}
        if g.get("comment"):
            o["komentarz"] = g["comment"].strip()
        if g.get("favorite"):
            o["ulubiony"] = True
        oceny[klucz] = {k: x for k, x in o.items() if x is not None}
        nowe += 1

    # „Chce zobaczyć”: pełna lista za każdym razem (tu Filmweb daje do 50 pozycji)
    chce = []
    for typ in TYPY:
        odp = get(f"/users/{UID}/want2see/{typ}?countryCode=PL") or {}
        chce += [{"id": w["id"]["id"], "typ": typ, "ts": w.get("timestamp")} for w in odp.get("want2Sees", [])]
        ile = (get(f"/users/{UID}/want2see/{typ}/count") or {}).get("count", 0)
        if ile > len([c for c in chce if c["typ"] == typ]):
            print(f"Uwaga: „Chce zobaczyć” ({typ}) ma {ile} pozycji, a Filmweb oddał tylko część.")
    # obejrzany film znika z listy do obejrzenia
    chce = [c for c in chce if f'{c["typ"]}-{c["id"]}' not in oceny]

    # dane tytułów: tylko brakujące
    for x in list(oceny.values()) + chce:
        if str(x["id"]) not in tytuly:
            tytuly[str(x["id"])] = szczegoly(x["id"])

    obejrzane = sorted(oceny.values(), key=lambda o: (o.get("obejrzano") or "", o.get("ts") or 0), reverse=True)
    chce.sort(key=lambda c: c.get("ts") or 0, reverse=True)
    potrzebne = {str(x["id"]) for x in obejrzane + chce}
    tytuly = {k: v for k, v in sorted(tytuly.items(), key=lambda kv: int(kv[0])) if k in potrzebne}

    nowy = {"profil": "https://www.filmweb.pl/user/PaFt", "obejrzane": obejrzane, "chce": chce, "tytuly": tytuly}
    bez_daty = {k: v for k, v in stare.items() if k != "zaktualizowano"}
    if nowy == bez_daty:
        print("Bez zmian.")
        return
    nowy = {"zaktualizowano": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), **nowy}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(nowy, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    filmy = sum(o["typ"] == "film" for o in obejrzane)
    print(f"Zapisano {OUT.name}: {filmy} filmów i {len(obejrzane) - filmy} seriali obejrzanych "
          f"({nowe} nowych lub zmienionych ocen), {len(chce)} do obejrzenia.")


if __name__ == "__main__":
    main()
