"""Pobiera dane ze Spotify dla kilku osób i zapisuje je do music/people.json.

Uruchamiane przez GitHub Actions (.github/workflows/spotify.yml).
Sekrety repozytorium (zmienne środowiskowe):
    SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET
    SPOTIFY_REFRESH_TOKEN   — mój token; jestem zawsze pierwszy, z nazwą ze Spotify (display name).
    SPOTIFY_REFRESH_TOKENS  — znajomi, opcjonalnie; jedna osoba na linijkę, w kolejności wyświetlania:
                                  kumpel=AQC...
                                  ziomek=AQB...
                              Imię przed "=" pokazuje się na stronie. Linijki z # są pomijane.

Dane osoby zmieniają się w pliku tylko wtedy, gdy naprawdę się zmieniły, żeby workflow
nie robił pustych commitów. Jeśli dla kogoś pobranie się nie uda, zostają jego poprzednie dane.
"""
import base64
import datetime
import re
import unicodedata
import json
import os
import pathlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # polskie znaki także w konsoli Windows

MUSIC = pathlib.Path(__file__).resolve().parent.parent / "music"
OUT = MUSIC / "people.json"
OLD_OUT = MUSIC / "me.json"  # poprzedni format (jedna osoba), usuwany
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


class SpotifyError(Exception):
    """Spotify odrzucił zapytanie (4xx), np. zły lub cofnięty token."""


def request(req, what):
    """Wysyła zapytanie; przy 429 i 5xx ponawia z rosnącymi odstępami."""
    req.add_header("User-Agent", USER_AGENT)
    for attempt in range(len(WAITS) + 1):
        try:
            return json.load(urllib.request.urlopen(req, timeout=30))
        except urllib.error.HTTPError as e:
            body = e.read().decode(errors="replace")[:300]
            if e.code != 429 and e.code < 500:
                raise SpotifyError(f"{what} → {e.code}: {body}")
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


def access_token(refresh_token):
    basic = base64.b64encode(f"{env('SPOTIFY_CLIENT_ID')}:{env('SPOTIFY_CLIENT_SECRET')}".encode()).decode()
    req = urllib.request.Request(
        "https://accounts.spotify.com/api/token",
        data=urllib.parse.urlencode({"grant_type": "refresh_token", "refresh_token": refresh_token}).encode(),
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


def slug(name):
    ascii_name = unicodedata.normalize("NFKD", name.replace("ł", "l").replace("Ł", "L")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-") or "osoba"


def people_from_env():
    """Lista (imię, refresh token): najpierw ja (imię None = weź nazwę ze Spotify), potem znajomi."""
    people = []
    if os.environ.get("SPOTIFY_REFRESH_TOKEN", "").strip():
        people.append((None, env("SPOTIFY_REFRESH_TOKEN")))
    raw = os.environ.get("SPOTIFY_REFRESH_TOKENS", "").strip()
    for n, line in enumerate(raw.splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        name, sep, token = line.partition("=")
        if not sep or not name.strip() or not token.strip():
            raise SystemExit(f"SPOTIFY_REFRESH_TOKENS, linijka {n}: oczekiwano imię=token.")
        people.append((name.strip(), token.strip()))
    if not people:
        raise SystemExit("Brak tokenów: ustaw SPOTIFY_REFRESH_TOKEN (i opcjonalnie SPOTIFY_REFRESH_TOKENS).")
    return people


def fetch_person(refresh_token):
    token = access_token(refresh_token)
    me = api(token, "/me")
    return me.get("display_name") or me["id"], {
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


def main():
    env("SPOTIFY_CLIENT_ID"), env("SPOTIFY_CLIENT_SECRET")  # sprawdź od razu, zanim cokolwiek pobierzemy
    old = {p["id"]: p for p in json.loads(OUT.read_text(encoding="utf-8"))["people"]} if OUT.exists() else {}
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")

    people = people_from_env()
    result, failed, hard_fail = [], [], 0
    for name, refresh_token in people:
        label = name or "ja (SPOTIFY_REFRESH_TOKEN)"
        try:
            spotify_name, data = fetch_person(refresh_token)
        except (SpotifyDown, SpotifyError) as e:
            failed.append(label)
            hard_fail += isinstance(e, SpotifyError)
            print(f"::warning::{label}: nie udało się pobrać danych, zostają poprzednie. {e}")
            prev = old.get(slug(name)) if name else next((p for p in old.values() if p.get("owner")), None)
            if prev:
                result.append(prev)
            continue
        person = {"id": slug(name or spotify_name), "name": name or spotify_name, **({} if name else {"owner": True}), **data}
        prev = old.get(person["id"])
        unchanged = prev and {k: v for k, v in prev.items() if k != "updated_at"} == person
        person["updated_at"] = prev["updated_at"] if unchanged else now
        result.append(person)
        print(f"{person['name']}: {'bez zmian' if unchanged else 'nowe dane'}.")

    content = json.dumps({"people": result}, ensure_ascii=False, indent=1) + "\n"
    if not result:
        print("Nikogo nie udało się pobrać, zostawiam plik bez zmian.")
    elif not OUT.exists() or OUT.read_text(encoding="utf-8") != content:
        OUT.write_text(content, encoding="utf-8")
        print(f"Zapisano {OUT.name}: {len(result)} os.")
    else:
        print("Plik bez zmian.")
    if result and OLD_OUT.exists():
        OLD_OUT.unlink()
        print(f"Usunięto stary {OLD_OUT.name}.")

    if hard_fail == len(people):
        # Wszystkim odmówiono: to raczej zły Client ID / Secret niż czyjś token, więc niech workflow będzie czerwony.
        raise SystemExit("Spotify odrzucił wszystkie osoby. Sprawdź SPOTIFY_CLIENT_ID i SPOTIFY_CLIENT_SECRET.")


# Błędy pojedynczych osób kończą się ostrzeżeniem (::warning::), a nie błędem, żeby chwilowa
# awaria Spotify nie wysyłała maili co pół godziny. Czerwony workflow tylko wtedy, gdy odrzucono wszystkich.
if __name__ == "__main__":
    main()
