"""Dopisuje ?v=<hash pliku> do lokalnych <link rel=stylesheet> i <script src> we wszystkich stronach.

Po zmianie CSS/JS przeglądarka pobierze nowy plik od razu, a nie po 10 minutach
(tyle GitHub Pages każe trzymać pliki w pamięci podręcznej).
Uruchom przed commitem:  python tools/wersja.py
"""
import hashlib
import pathlib
import re
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAT = re.compile(r'(<(?:link[^>]+href|script[^>]+src)=")(/?)([\w/.-]+\.(?:css|js))(?:\?v=\w+)?(")')

for html in sorted(ROOT.glob("**/index.html")):
    if ".git" in html.parts:
        continue
    text = html.read_text(encoding="utf-8")
    def repl(m):
        rel = m.group(3)
        f = (ROOT / rel) if m.group(2) else (html.parent / rel)
        if not f.exists():
            return m.group(0)  # zewnętrzne albo nieistniejące: bez zmian
        v = hashlib.sha1(f.read_bytes()).hexdigest()[:8]
        return f"{m.group(1)}{m.group(2)}{rel}?v={v}{m.group(4)}"
    new = PAT.sub(repl, text)
    if new != text:
        html.write_text(new, encoding="utf-8", newline="\n")
        print("zaktualizowano", html.relative_to(ROOT))
