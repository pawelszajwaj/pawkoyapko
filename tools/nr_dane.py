"""Tabele dla /nightreign/ (relikwie i buildy): nazwy relikwii, efektów i naczyń (z gniazdami).

Źródło: pliki wyciągnięte z relic editora przez narzędzie save_tools:
    python fromsoft_save_reader.py extract-data "<Nightreign_Relic_Editor_WIN64.exe>" editor_data
Potem:
    python tools/nr_dane.py <editor_data>

Wynik: nightreign/relikwie/dane.json (tylko teksty i parametry gry, żadnych danych z save'a).

Mod Daybreak ma własne tabele, więc ma też własny plik (po aktualizacji moda wystarczy powtórzyć te dwa kroki):
    python tools/nr_mod.py <folder „mod” z Daybreaka> <folder Game gry> <editor_data> <tabele>
    python tools/nr_dane.py <tabele> dane-daybreak.json <arkusz.xlsx, patrz nr_arkusz.py> "Daybreak 2.1.9.1"
"""
import csv
import html
import json
import pathlib
import re
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
OUT = pathlib.Path(__file__).resolve().parent.parent / "nightreign" / "relikwie" / "dane.json"
HEROES = ["Wylder", "Guardian", "Ironeye", "Duchess", "Raider", "Revenant", "Recluse", "Executor", "Scholar", "Undertaker"]


def main():
    src = pathlib.Path(sys.argv[1])
    out = OUT.with_name(sys.argv[2]) if len(sys.argv) > 2 else OUT

    def fmg(*names):
        m = {}
        for n in names:
            p = src / n
            if p.exists():
                for i, t in re.findall(r'<text id="(\d+)">(.*?)</text>', p.read_text(encoding="utf-8-sig"), re.S):
                    if t not in ("%null%", ""):
                        # mod wstawia w nazwy znaczniki (rozmiar czcionki, ikona Deep of Night): zostaje sam tekst
                        m[int(i)] = re.sub(r" {2,}", " ", re.sub(r"</?(?:p|font|img|br)\b[^>]*>", " ", html.unescape(t).replace("\n", " "))).strip()
        return m

    def rows(n):
        return list(csv.DictReader(open(src / n, encoding="utf-8-sig")))

    relic_names = fmg("AntiqueName.fmg.xml", "AntiqueName_dlc01.fmg.xml")
    effect_texts = fmg("AttachEffectName.fmg.xml", "AttachEffectName_dlc01.fmg.xml")
    goods = fmg("GoodsName.fmg.xml", "GoodsName_dlc01.fmg.xml")

    # relikwia: [nazwa, kolor 0-3 (czerwony, niebieski, żółty, zielony), głęboka 0/1]
    # Wszystkie wiersze, także bez nazwy: czytnik save'a uznaje rekord za relikwię, gdy ID jest w tabeli
    # (tak samo jak nr_relics w fromsoft_save_reader.py).
    relics = {}
    for r in rows("EquipParamAntique.csv"):
        rid = int(r["ID"])
        relics[rid] = [relic_names.get(rid, f"#{rid}"), int(r["relicColor"] or 0), int(r["isDeepRelic"] == "1")]

    # efekt: [tekst, maska postaci (bit k = HEROES[k]), czy to klątwa/osłabienie]
    effects = {}
    for r in rows("AttachEffectParam.csv"):
        t = effect_texts.get(int(r["attachTextId"] or -1))
        if not t:
            continue
        mask = sum(1 << k for k, h in enumerate(HEROES) if r.get("allow" + h) == "1")
        effects[int(r["ID"])] = [t, mask, int(r["isDebuff"] == "1")]

    # naczynie: id (AntiqueStandParam, tego używają presety w save'ie), goods id, nazwa,
    # postać (1-10, 11 = każda), 3 gniazda + 3 głębokie (0 czerwony, 1 niebieski, 2 żółty, 3 zielony, 4 dowolny),
    # start = 1 dla naczyń bez warunku odblokowania (podstawowe urny; nie ma ich w ekwipunku, a każdy je ma).
    # Uwaga: podstawowe urny mają w tabeli disableParam_NT = 1, ale są w grze używane, więc ich nie pomijamy.
    # Kolory gniazd potwierdzone na presetach z save'a PaFt (np. Wylder's Urn: czerwony, czerwony, niebieski).
    vessels = []
    for r in rows("AntiqueStandParam.csv"):
        g = int(r["goodsId"])
        if g not in goods:
            continue
        vessels.append({"id": int(r["ID"]), "g": g, "n": goods[g], "h": int(r["heroType"]),
                        "s": [int(r[f"relicSlot{i}"]) for i in (1, 2, 3)],
                        "d": [int(r[f"deepRelicSlot{i}"]) for i in (1, 2, 3)],
                        "start": int(r["unlockFlag"] in ("0", ""))})

    # --- efekty, które naprawdę mogą wypaść na relikwiach (pule z AttachEffectTableParam) ---
    pools = {}
    for r in rows("AttachEffectTableParam.csv"):
        e = int(r["attachEffectId"] or -1)
        if e in effects and (r["chanceWeight"] not in ("0", "") or r["chanceWeight_dlc"] not in ("0", "-1", "")):
            pools.setdefault(int(r["ID"]), set()).add(e)
    ant = rows("EquipParamAntique.csv")
    ids = lambda cols: {int(a[c]) for a in ant for c in cols} - {-1, 0}
    possible = set().union(*(pools.get(p, set()) for p in ids([f"attachEffectTableId_{k}" for k in (1, 2, 3)])))
    curses = set().union(*(pools.get(p, set()) for p in ids([f"attachEffectTableId_curse{k}" for k in (1, 2, 3)])))

    # --- rodziny (ten sam efekt na różnych poziomach: „Vigor +1”, „Vigor +2”…) i kategorie ---
    def podziel(t):
        m = re.match(r"^(.*?)\s*([+-]\d+(?:\.\d+)?%?)$", t)
        return (m.group(1), m.group(2)) if m else (t, "")
    fams, fam_idx = [], {}
    for e in sorted(possible | curses):
        baza, poziom = podziel(effects[e][0])
        klucz = (baza, e in curses)
        if klucz not in fam_idx:
            fam_idx[klucz] = len(fams)
            fams.append([baza, "Klątwy" if e in curses else kategoria(baza)])
        effects[e].extend([fam_idx[klucz], poziom])  # efekt: [tekst, maska, klątwa, rodzina, poziom]
    # efekty spoza pul (np. stałe efekty relikwii unikatowych) o tym samym tekście trafiają do tej samej rodziny
    for e, v in effects.items():
        if len(v) == 3:
            baza, poziom = podziel(v[0])
            if (baza, False) in fam_idx:
                v.extend([fam_idx[(baza, False)], poziom])

    dodatki = {}
    if len(sys.argv) > 3:
        import nr_arkusz
        dodatki = {"mod": sys.argv[4], "opisy": nr_arkusz.opisy(sys.argv[3], effects, fams)}
        print(f"  opisy z arkusza: {len(dodatki['opisy'])} rodzin")

    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"heroes": HEROES, "relics": relics, "effects": effects, "vessels": vessels,
                               "fams": fams, "cats": KATEGORIE, **dodatki},
                              ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{out.name}: {len(relics)} relikwii, {len(effects)} efektów ({len(possible)} możliwych, {len(curses)} klątw), "
          f"{len(fams)} rodzin, {len(vessels)} naczyń, {out.stat().st_size // 1024} KB")
    import collections
    print("  kategorie:", dict(collections.Counter(f[1] for f in fams)))


# Kategorie efektów (gra ma własne, ale ich tabeli nie ma w danych z edytora). Reguły po słowach
# z treści efektu; kolejność ma znaczenie: pierwsza pasująca wygrywa. Każda postać ma swoją kategorię (nazwa = imię).
KATEGORIE = ["Statystyki", "Atak", "Obrona", "Odporności", "Statusy", "Umiejętności i Arty",
             "HP, FP i leczenie", "Przedmioty na start", "Zmiana skilla i zaklęcia broni", "Odkrywanie broni",
             "Runy i łupy", "Inne", "Klątwy"] + HEROES
REGULY = [
    # Daybreak
    ("Statystyki", r"increased for each (great enemy defeated at a great (church or|encampment or)|sorcerer's rise and|great enemy defeated at a fort or)"),
    ("Atak", r"^melee attack power.*grease items|duration of grease items|thrown consumables|randomly increased|objectives felled"),
    ("Odkrywanie broni", r"likely to discover"),
    ("Odkrywanie broni", r"dormant power helps discover"),
    ("Zmiana skilla i zaklęcia broni", r"changes compatible armament"),
    ("Przedmioty na start", r"start of expedition|in possession|at start"),
    ("Odporności", r"resistance"),
    ("Statystyki", r"^(vigor|mind|endurance|strength|dexterity|intelligence|faith|arcane|poise)\b"),
    ("Umiejętności i Arty", r"\bskill|\bart\b|\barts?\b|ultimate|art gauge|character skill"),
    ("Statusy", r"poison|rot\b|blood loss|frostbite|sleep|madness|death blight|hemorrhage"),
    ("HP, FP i leczenie", r"\bhp\b|\bfp\b|flask|heal|restor|recover|stamina"),
    ("Obrona", r"negation|guard|damage taken|defen|block|parry|dodge|evasion|invulnera"),
    ("Runy i łupy", r"rune|murk|discovery|item|loot|merchant|shop"),
    ("Atak", r"attack|damage|critical|stance|stagger|charged|power|projectile|spell|sorcer|incant|weapon|armament"),
]


def kategoria(t):
    m = re.match(r"^\[(\w+)\]", t)
    if m and m.group(1) in HEROES:
        return m.group(1)
    low = t.lower()
    return next((k for k, wz in REGULY if re.search(wz, low)), "Inne")


if __name__ == "__main__":
    main()
