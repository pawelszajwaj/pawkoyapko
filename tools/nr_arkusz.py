"""Opisy efektów Daybreaka z arkusza autorów moda (link w changelogu 2.1.9 na Nexusie, mod 578).

Pobranie: https://docs.google.com/spreadsheets/d/15KKCLn1qKdZ1i8PU-1hfGMk_plVk3TvKBN63ebLjWZ8/export?format=xlsx
Używane przez nr_dane.py. Nie wymaga openpyxl.
"""
import re
import xml.etree.ElementTree as ET
import zipfile

N = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
SUMUJE = {"yes": "tak", "no": "nie", "different tiers only": "poziomy"}


def arkusze(plik):
    """{nazwa arkusza: [{kolumna: tekst}]}"""
    z = zipfile.ZipFile(plik)
    tekst = lambda el: "".join(t.text or "" for t in el.iter(N + "t"))
    ss = [tekst(s) for s in ET.fromstring(z.read("xl/sharedStrings.xml"))]
    cel = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    out = {}
    for s in ET.fromstring(z.read("xl/workbook.xml")).iter(N + "sheet"):
        wiersze = []
        for r in ET.fromstring(z.read("xl/" + cel[s.get(R)].lstrip("/").removeprefix("xl/"))).iter(N + "row"):
            d = {}
            for c in r.iter(N + "c"):
                v = c.find(N + "v")
                x = tekst(c) if v is None else ss[int(v.text)] if c.get("t") == "s" else v.text
                if x:
                    d[re.match("[A-Z]+", c.get("r"))[0]] = " ".join(x.split(" ")).strip()
            if d:
                wiersze.append(d)
        out[s.get("name")] = wiersze
    return out


def numery(t):
    """„7001003/4” → 7001003, 7001004; kilka wierszy w komórce = kilka ID"""
    for l in t.split("\n"):
        p = l.strip().split("/")
        yield from (int(p[0][:len(p[0]) - len(x)] + x) for x in p)


def opisy(plik, effects, fams):
    """{rodzina: [[sumuje, opis, uwagi]…]} dla efektów relikwii (pasywki broni są pomijane)"""
    a = arkusze(plik)
    out = {}
    norm = lambda s: re.sub(r"\s+", " ", s).strip().lower()
    po_nazwie = {}
    for i, (n, _) in enumerate(fams):
        po_nazwie.setdefault(norm(n), i)

    def dodaj(f, wiersz):
        if wiersz not in out.setdefault(f, []):
            out[f].append(wiersz)

    def zrob(nazwa, opis, sumuje, uwagi):
        # poziomy z nazwy („+4/+5”) trafiają do opisu, bo opis jest wspólny dla całej rodziny
        m = re.search(r"\s(\+\d\S*)$", nazwa)
        return [SUMUJE.get((sumuje or "").lower(), ""), (m[1] + ": " if m else "") + opis, uwagi or ""]

    for r in a["Copy of Sheet1"]:
        if not re.match(r"\d", r.get("A", "")):
            continue
        w = zrob(norm(r["C"]), r["D"], r.get("E"), r.get("H"))
        for f in {effects[e][3] for e in numery(r["A"]) if len(effects.get(e, ())) > 3}:
            dodaj(f, w)
    for r in a["Sheet1"]:
        if r.get("A") == "WEAPON PASSIVES":
            break
        if "C" not in r or r["A"] == "Type":
            continue
        n, w = norm(r["B"]), zrob(norm(r["B"]), r["C"], r.get("D"), r.get("G"))
        if n == "improved [spell school]":
            for i, (x, _) in enumerate(fams):
                if re.match(r"Improved (?!Sorceries|Charged).+ ([Ss]orcery|Incantations)$", x):
                    dodaj(i, w)
            continue
        f = po_nazwie.get(re.sub(r"\s\+\d\S*$", "", n))
        if f is None:
            print("  arkusz: brak efektu", r["B"])
        elif f not in out or w[1] not in {x[1] for x in out[f]}:
            dodaj(f, w)
    return out
