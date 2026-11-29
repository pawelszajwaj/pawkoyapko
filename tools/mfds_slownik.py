"""Przenosi mój słownik z „The Message from Deep Space” na stronę (mfds/slownik.json).

Uruchom:  python tools/mfds_slownik.py

Bezpieczeństwo zapisu gry: skrypt NIGDY nie czyta oryginału na miejscu. Najpierw kopiuje
DICTIONARY-1.save do folderu tymczasowego, czyta wyłącznie kopię, a potem ją usuwa.

Do strony trafiają tylko moje nazwy słów (i moje notatki, jeśli je dopisałem).
Nic z głównego zapisu gry (zagadki, dialogi) nie jest czytane, więc nie ma tu spoilerów.
"""
import datetime
import json
import os
import pathlib
import shutil
import sys
import tempfile

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

SAVE = pathlib.Path(os.environ.get("USERPROFILE", "~")).expanduser() / \
    "AppData/LocalLow/Applesinmypants/The Message From Deep Space/DICTIONARY-1.save"
OUT = pathlib.Path(__file__).resolve().parent.parent / "mfds" / "slownik.json"
DOMYSLNA_NOTATKA = "??? ADD NOTES HERE ???"


def main():
    src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else SAVE
    if not src.exists():
        raise SystemExit(f"Nie ma pliku: {src}")
    with tempfile.TemporaryDirectory() as tmp:
        kopia = pathlib.Path(tmp) / "DICTIONARY-1.kopia.save"
        shutil.copy2(src, kopia)  # od tej chwili pracujemy tylko na kopii
        d = json.loads(kopia.read_text(encoding="utf-8-sig"))
        zmieniony = datetime.datetime.fromtimestamp(kopia.stat().st_mtime).isoformat(timespec="minutes")

    opisy = dict(zip(d["descDict"]["keys"], d["descDict"]["values"]))
    slowa = []
    for sid, nazwa in sorted(zip(d["wordDict"]["keys"], d["wordDict"]["values"]), key=lambda kv: -kv[0]):
        wpis = {"id": sid, "nazwa": nazwa}
        notatka = (opisy.get(sid) or {}).get("desc", "").strip()
        if notatka and notatka != DOMYSLNA_NOTATKA:
            wpis["notatka"] = notatka
        slowa.append(wpis)

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps({"zapis_z": zmieniony, "slowa": slowa}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Zapisano {OUT.relative_to(OUT.parent.parent)}: {len(slowa)} słów (zapis gry z {zmieniony}).")


if __name__ == "__main__":
    main()
