"""Oznacza lokale z /rckik jako odebrane (albo cofa oznaczenie) w rckik/odebrane.json.

Użycie (też z workflow „RCKiK – odebrane”):
    python tools/rckik_odbierz.py odebrane 7 12      # dzisiejsza data
    python tools/rckik_odbierz.py odebrane 7 --data 2026-11-30
    python tools/rckik_odbierz.py cofnij 7
"""
import argparse
import datetime
import json
import pathlib
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")

ROOT = pathlib.Path(__file__).resolve().parent.parent / "rckik"
LOKALE = {l["nr"]: l["nazwa"] for l in json.loads((ROOT / "lokale.json").read_text(encoding="utf-8"))}
OUT = ROOT / "odebrane.json"

p = argparse.ArgumentParser()
p.add_argument("akcja", choices=["odebrane", "cofnij"])
p.add_argument("numery", nargs="+", help="numery lokali z ulotki, np. 7 12 albo 7,12")
p.add_argument("--data", help="RRRR-MM-DD, domyślnie dziś (czas polski)")
args = p.parse_args()

numery = []
for chunk in args.numery:
    for part in chunk.replace(",", " ").split():
        if not part.isdigit() or int(part) not in LOKALE:
            raise SystemExit(f"Nie ma lokalu o numerze „{part}” (dostępne 1–{max(LOKALE)}).")
        numery.append(int(part))

if args.data:
    try:
        data = datetime.date.fromisoformat(args.data.strip()).isoformat()
    except ValueError:
        raise SystemExit(f"Zła data „{args.data}”: wpisz RRRR-MM-DD, np. 2026-11-30.")
else:
    data = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=1)).date().isoformat()

odebrane = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
for nr in numery:
    if args.akcja == "odebrane":
        odebrane[str(nr)] = data
        print(f"✓ {nr}. {LOKALE[nr]}: odebrane {data}")
    else:
        odebrane.pop(str(nr), None)
        print(f"↺ {nr}. {LOKALE[nr]}: cofnięte")

odebrane = dict(sorted(odebrane.items(), key=lambda kv: int(kv[0])))
OUT.write_text(json.dumps(odebrane, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"Odebrane: {len(odebrane)}/{len(LOKALE)}")
