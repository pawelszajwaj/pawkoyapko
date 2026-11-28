"""Pobiera moje dane ze Spotify i zapisuje je do music/me.json.

Uruchamiane przez GitHub Actions (.github/workflows/spotify.yml).
Potrzebuje zmiennych środowiskowych (sekrety repozytorium):
    SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN

Plik jest nadpisywany tylko wtedy, gdy dane się zmieniły (pole updated_at się nie liczy),
żeby workflow nie robił pustych commitów.
"""
import base64
import datetime
import json
import os
import pathlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # polskie znaki także w konsoli Windows

OUT = pathlib.Path(__file__).resolve().parent.parent / "music" / "me.json"
RANGES = ("short_term", "medium_term", "long_term")


def env(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise SystemExit(f"Brak zmiennej {name} (dodaj ją w sekretach repozytorium).")
    return value


USER_AGENT = "pawkoyapko-spotify-fetch/1.0 (+https://pawkoyapko.com/music/)"
WAITS = (10, 30, 60)  # sekundy między kolejnymi próbami


class SpotifyDown(Exception):
    """Spotify chwilowo nie odpowiada (429 / 5xx) mimo kilku prób."""


def request(req, what):
    """Wysyła zapytanie; przy 429 i 5xx ponawia z rosnącymi odstępami."""
    req.add_header("User-Agent", USER_AGENT)
    for attempt in range(len(WAITS) + 1):
        try:
            return json.load(urllib.request.urlopen(req, timeout=30))
        except urllib.error.HTTPError as e:
            body = e.read().decode(errors="replace")[:300]
            if e.code != 429 and e.code < 500:
                raise SystemExit(f"{what} → {e.code}: {body}")
            if attempt == len(WAITS):
                raise SpotifyDown(f"{what} → {e.code}: {body}")
            wait = int(e.headers.get("Retry-After") or 0) or WAITS[attempt]
            print(f"{what} → {e.code}, ponawiam za {wait} s…")
            time.sleep(min(wait, 120))
        except urllib.error.URLError as e:
            if attempt == len(WAITS):
                raise SpotifyDown(f"{what}: {e.reason}")
            print(f"{what}: {e.reason}, ponawiam za {WAITS[attempt]} s…")
            time.sleep(WAITS[attempt])


def access_token():
    basic = base64.b64encode(f"{env('SPOTIFY_CLIENT_ID')}:{env('SPOTIFY_CLIENT_SECRET')}".encode()).decode()
    req = urllib.request.Request(
        "https://accounts.spotify.com/api/token",
        data=urllib.parse.urlencode({"grant_type": "refresh_token", "refresh_token": env("SPOTIFY_REFRESH_TOKEN")}).encode(),
        headers={"Authorization": "Basic " + basic},
    )
    return request(req, "Odświeżenie tokena")["access_token"]


def api(token, path):
    req = urllib.request.Request("https://api.spotify.com/v1" + path, headers={"Authorization": "Bearer " + token})
    return request(req, "Spotify API " + path)


def image(images, min_width):
    images = images or []
    for img in reversed(images):  # Spotify podaje od największego
        if (img.get("width") or 0) >= min_width:
            return img["url"]
    return images[0]["url"] if images else None


def track(t):
    return {
        "name": t["name"],
        "artists": ", ".join(a["name"] for a in t["artists"]),
        "image": image(t.get("album", {}).get("images"), 64),
        "url": t["external_urls"].get("spotify"),
    }


def artist(a):
    return {"name": a["name"], "image": image(a.get("images"), 160), "url": a["external_urls"].get("spotify")}


def main():
    token = access_token()
    me = api(token, "/me")
    data = {
        "name": me.get("display_name") or me["id"],
        "recent": [
            {**track(item["track"]), "played_at": item["played_at"]}
            for item in api(token, "/me/player/recently-played?limit=10")["items"]
        ],
        "top": {
            r: {
                "tracks": [track(t) for t in api(token, f"/me/top/tracks?limit=10&time_range={r}")["items"]],
                "artists": [artist(a) for a in api(token, f"/me/top/artists?limit=9&time_range={r}")["items"]],
            }
            for r in RANGES
        },
    }

    if OUT.exists():
        old = json.loads(OUT.read_text(encoding="utf-8"))
        old.pop("updated_at", None)
        if old == data:
            print("Bez zmian.")
            return

    data = {"updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), **data}
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Zapisano {OUT.name}: {len(data['recent'])} ostatnich, top dla {len(RANGES)} okresów.")


if __name__ == "__main__":
    try:
        main()
    except SpotifyDown as e:
        # Chwilowa awaria po stronie Spotify: ostrzeżenie zamiast błędu, żeby nie było maili co pół godziny.
        # Następne uruchomienie po prostu spróbuje znowu.
        print(f"::warning::Spotify chwilowo niedostępny, pomijam to uruchomienie. {e}")
