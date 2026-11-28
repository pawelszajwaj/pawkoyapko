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


def access_token():
    basic = base64.b64encode(f"{env('SPOTIFY_CLIENT_ID')}:{env('SPOTIFY_CLIENT_SECRET')}".encode()).decode()
    req = urllib.request.Request(
        "https://accounts.spotify.com/api/token",
        data=urllib.parse.urlencode({"grant_type": "refresh_token", "refresh_token": env("SPOTIFY_REFRESH_TOKEN")}).encode(),
        headers={"Authorization": "Basic " + basic},
    )
    try:
        return json.load(urllib.request.urlopen(req))["access_token"]
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Odświeżenie tokena nie udało się ({e.code}): {e.read().decode()}")


def api(token, path):
    req = urllib.request.Request("https://api.spotify.com/v1" + path, headers={"Authorization": "Bearer " + token})
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Spotify API {path} → {e.code}: {e.read().decode()}")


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
    main()
