"""Tabele dla /nightreign/relikwie: nazwy relikwii, efektów i naczyń (z gniazdami).

Źródło: pliki wyciągnięte z relic editora przez narzędzie save_tools:
    python fromsoft_save_reader.py extract-data "<Nightreign_Relic_Editor_WIN64.exe>" editor_data
Potem:
    python tools/nr_dane.py <editor_data>

Wynik: nightreign/relikwie/dane.json (tylko teksty i parametry gry, żadnych danych z save'a).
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

    def fmg(*names):
        m = {}
        for n in names:
            p = src / n
            if p.exists():
                for i, t in re.findall(r'<text id="(\d+)">(.*?)</text>', p.read_text(encoding="utf-8-sig"), re.S):
                    if t not in ("%null%", ""):
                        m[int(i)] = html.unescape(t).replace("\n", " ").strip()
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

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"heroes": HEROES, "relics": relics, "effects": effects, "vessels": vessels},
                              ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{OUT.name}: {len(relics)} relikwii, {len(effects)} efektów, {len(vessels)} naczyń, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
