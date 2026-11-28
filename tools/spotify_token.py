"""Jednorazowo: zdobądź refresh token Spotify dla GitHub Actions.

Uruchom u siebie:  python tools/spotify_token.py

Wcześniej dodaj w Spotify Dashboard → Settings → Redirect URIs:
    http://127.0.0.1:8888/callback

Skrypt otworzy logowanie Spotify w przeglądarce, odbierze kod na 127.0.0.1:8888
i wypisze refresh token. Wklej go do GitHub → Settings → Secrets and variables →
Actions jako SPOTIFY_REFRESH_TOKEN. Nic nie jest zapisywane na dysku.
"""
import base64
import getpass
import http.server
import json
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request
import webbrowser

sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # polskie znaki w konsoli Windows

REDIRECT_URI = "http://127.0.0.1:8888/callback"
SCOPES = "user-top-read user-read-recently-played user-read-currently-playing"
DEFAULT_CLIENT_ID = "1f2803f21e7e4aafa0ffb6c4b7b99bd2"

client_id = input(f"Client ID [{DEFAULT_CLIENT_ID}]: ").strip() or DEFAULT_CLIENT_ID
client_secret = getpass.getpass("Client Secret (nie będzie widoczny): ").strip()
state = secrets.token_urlsafe(16)
result = {}


class Callback(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        if "code" in q or "error" in q:
            result.update({k: v[0] for k, v in q.items()})
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write("<h1>Gotowe, wróć do terminala.</h1>".encode())

    def log_message(self, *args):
        pass


url = "https://accounts.spotify.com/authorize?" + urllib.parse.urlencode({
    "response_type": "code", "client_id": client_id, "scope": SCOPES,
    "redirect_uri": REDIRECT_URI, "state": state, "show_dialog": "true",
})
server = http.server.HTTPServer(("127.0.0.1", 8888), Callback)
print("\nOtwieram logowanie Spotify. Jeśli przeglądarka się nie otworzy, wejdź tu:\n" + url + "\n")
webbrowser.open(url)
while not result:
    server.handle_request()
server.server_close()

if "error" in result:
    raise SystemExit("Spotify zwrócił błąd: " + result["error"])
if result.get("state") != state:
    raise SystemExit("Nie zgadza się state, spróbuj jeszcze raz.")

req = urllib.request.Request(
    "https://accounts.spotify.com/api/token",
    data=urllib.parse.urlencode({
        "grant_type": "authorization_code", "code": result["code"], "redirect_uri": REDIRECT_URI,
    }).encode(),
    headers={"Authorization": "Basic " + base64.b64encode(f"{client_id}:{client_secret}".encode()).decode()},
)
try:
    tokens = json.load(urllib.request.urlopen(req))
except urllib.error.HTTPError as e:
    raise SystemExit(f"Wymiana kodu nie udała się ({e.code}): {e.read().decode()}\nSprawdź Client Secret.")

print("SPOTIFY_REFRESH_TOKEN (skopiuj całą linię poniżej):\n")
print(tokens["refresh_token"])
print("\nNie wklejaj go nigdzie poza sekretami GitHuba.")
