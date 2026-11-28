"""Lista lokali z ulotki „Oddaj krew! Odwiedź gastro” (RCKiK Kraków, edycja 2026).

Źródło prawdy dla rckik/lokale.json. Po zmianie listy uruchom:
    python tools/rckik_lokale.py
Skrypt dociąga współrzędne (Photon / OpenStreetMap) tylko dla adresów, których jeszcze
nie ma w rckik/lokale.json, a dla nieznalezionych wypisuje ostrzeżenie: wtedy wpisz
współrzędne ręcznie w RECZNE poniżej.
"""
import json
import pathlib
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

OUT = pathlib.Path(__file__).resolve().parent.parent / "rckik" / "lokale.json"

# (nr, nazwa, co można odebrać, [adresy])
LOKALE = [
    (1, "Nalej Se", "taco / piwo 0% / kawa", ["Podgórska 34"]),
    (2, "Poranki", "kawa / lemoniada / gofr z cukrem pudrem", ["plac Bawół 4", "Legionów Piłsudskiego 17"]),
    (3, "Vilu Patisserie", "croissant / kawa", ["Królowej Jadwigi 219"]),
    (4, "T.E.A. TIME Brewpub", "piwo / piwo 0% / napój bezalkoholowy", ["Dietla 1"]),
    (5, "Cybermachina Kraków", "piwo / piwo 0% / taca shotów + przekąska", ["Stolarska 13"]),
    (6, "Pistachio Box", "baklava", ["Stary Kleparz"]),
    (7, "BaWietka", "combo 1: bawietka + napój 0% / combo 2: małe pho + napój 0%", ["Mostowa 6"]),
    (8, "Smakołyki", "dowolne pierogi z menu", ["Straszewskiego 28"]),
    (9, "Ciao Bella", "małe piwo / małe piwo 0%", ["Dąbrowskiego 5"]),
    (10, "Mezzalians", "lemoniada sezonowa / cold brew / napój sezonowy", ["Kalwaryjska 66"]),
    (11, "Miyama Sushi", "hosomaki z kampyo lub z ogórkiem", ["Zarzecze 2"]),
    (12, "Bistro Praska", "lemoniada / kawa / herbata + 10% zniżki", ["Jana Pietrusińskiego 2"]),
    (13, "Konfederacka Resto Bar", "lemoniada / kawa / herbata + 10% zniżki", ["Konfederacka 4"]),
    (14, "Cielo Resto", "espresso + 10% zniżki", ["Podgórska 34"]),
    (15, "Bistro Rajski Ogród", "zupa + kompot", ["Rajska 8"]),
    (16, "Dzikie Wino", "kieliszek wina / lemoniada", ["Rynek Główny 27", "Rynek Kleparski 20"]),
    (17, "Coffee Rain", "dowolna kawa", ["Orzechowa 4B"]),
    (18, "Yana Sushi", "hosomaki z łososiem / hosomaki oshinko", ["Lwowska 1", "Zwierzyniecka 12", "Chmieleniec 2B", "Galicyjska 1"]),
    (19, "Forum Fun and Food", "voucher na 1 grę w kręgle", ["Marii Konopnickiej 28"]),
    (20, "Zielna Bar Kawowy", "kawa + ciasto", ["Monte Cassino 18"]),
    (21, "Cafe Zakrzówek", "kawa + wypiek", ["Wyłom 22"]),
    (22, "Boogie Bistro", "lemoniada sezonowa", ["Focha 27"]),
    (23, "Urban Ceramics", "dowolny deser", ["Dolnych Młynów 5", "Kalwaryjska 96"]),
    (24, "Urban Coffee", "dowolny deser", ["Kalwaryjska 96", "plac Wolnica 12A", "Łobzowska 52"]),
    (25, "HAUST", "kopytka z makiem, serem, żurawiną i pomarańczą", ["Berka Joselewicza 18"]),
    (26, "Wesoła coffee & co.", "dowolna kawa", ["Rakowicka 17"]),
    (27, "Kawa Romanowicza", "dowolna kawa", ["Romanowicza 4"]),
    (28, "Yamato Sushi & Ramen", "pierożki gyoza 6 szt. (kurczak / wege / jabłko)", ["Radzikowskiego 3"]),
    (29, "Fidygałki", "kawa + ciasteczko", ["Urzędnicza 47"]),
    (30, "Ayko Matcha Bar", "dowolny napój", ["Węgierska 12"]),
    (31, "Boby Specialty Coffee", "dowolna kawa", ["Konfederacka 27"]),
    (32, "Frostini", "porcja lodów / soft serve / granita", ["Słowiańska 2"]),
    (33, "Tartelette", "kawa / lemoniada + mini babeczka", ["Stradomska 15"]),
    (34, "Dolce Far Niente", "lemoniada / kawa", ["Czysta 8"]),
    (35, "Piekarnia Poranna", "rurki z kremem", ["Ojcowska 27"]),
    (36, "Nakielny Kawa i Wypieki", "kawa klasyczna / herbata / czekolada / lemoniada", ["Podgórska 34"]),
    (37, "Luktung", "deser", ["Rynek Podgórski 11"]),
    (38, "Taj Kraków Kazimierz", "deser / kieliszek wina 125 ml", ["Miodowa 19"]),
    (39, "Taj Kraków Stare Miasto", "deser / kieliszek wina 125 ml", ["Szpitalna 9"]),
    (40, "Dajwór Kawy", "napój / deser", ["Dajwór 3"]),
    (41, "Miski", "smoothie / lemoniada", ["Juliusza Lea 17B"]),
    (42, "Wesoła Immersive", "mały przelew", ["Mikołaja Kopernika 17A"]),
    (43, "Oklahoma Burgers", "frytki", ["Nowy Kleparz"]),
]

# Ręczne współrzędne dla adresów, których geokoder nie znajduje: "adres": [lat, lon]
RECZNE = {
    "Jana Pietrusińskiego 2": [50.0453, 19.9108],  # przybliżone: początek ulicy, OSM nie ma numeru
    "Orzechowa 4B": [50.011799, 19.925127],        # wg budynku Orzechowa 4
    "Nowy Kleparz": [50.074894, 19.936286],        # targowisko; lokal przy ul. Długiej
}

# Godziny otwarcia w formacie OpenStreetMap (czyta je rckik/godziny.js).
# Źródło: Google (panel firmy), stan na 2026-11-28. Klucz: (nr, adres). Brak wpisu = brak danych.
GODZINY = {
    (1, "Podgórska 34"): "Mo-We 12:00-24:00; Th 12:00-01:00; Fr-Sa 12:00-02:00; Su 12:00-22:00",
    (2, "plac Bawół 4"): "Mo-Fr 07:30-16:30; Sa-Su 08:00-16:30",
    (2, "Legionów Piłsudskiego 17"): "Mo-Fr 07:30-16:30; Sa-Su 08:00-16:30",  # wg Instagrama Poranków
    (3, "Królowej Jadwigi 219"): "Mo-Fr 08:00-19:00; Sa-Su 09:00-19:00",
    (4, "Dietla 1"): "Mo-Th 16:00-24:00; Fr 16:00-02:00; Sa 12:00-02:00; Su 12:00-24:00",
    (5, "Stolarska 13"): "Mo-Tu 17:00-24:00; We-Th 17:00-01:00; Fr-Sa 15:00-03:00; Su 15:00-24:00",
    (6, "Stary Kleparz"): "Mo 09:00-18:00; Tu 08:00-16:00; We 09:00-18:00; Th 08:00-18:00; Fr 09:00-18:00; Sa 08:30-18:00; Su 10:00-18:00",  # sobota: Google podaje 00:30, pewnie literówka
    (7, "Mostowa 6"): "Mo-Su 13:00-22:00",
    (8, "Straszewskiego 28"): "Mo-Su 08:00-21:45",
    (9, "Dąbrowskiego 5"): "Mo-Sa 12:00-22:00; Su 12:00-21:00",
    (10, "Kalwaryjska 66"): "Mo-Tu 14:00-21:00; We-Th 12:00-21:00; Fr-Sa 12:00-22:00; Su 12:00-21:00",
    (11, "Zarzecze 2"): "Mo-Th 12:00-21:30; Fr 12:00-22:00; Sa 13:00-22:00; Su 13:00-21:00",
    (12, "Jana Pietrusińskiego 2"): "Mo-Su 12:00-20:00",
    (13, "Konfederacka 4"): "Mo-We 12:00-20:00; Th-Sa 12:00-21:00; Su 12:00-20:00",
    (14, "Podgórska 34"): "Mo off; Tu-Th 11:00-20:00; Fr 11:00-22:00; Sa 12:00-22:00; Su 12:00-20:00",
    (15, "Rajska 8"): "Mo-Th 12:00-21:00; Fr-Sa 12:00-22:00; Su 12:00-21:00",
    (16, "Rynek Główny 27"): "Mo-Th 12:00-24:00; Fr-Sa 12:00-01:00; Su 12:00-24:00",
    (16, "Rynek Kleparski 20"): "Mo-Fr 10:00-17:00; Sa 09:00-17:00; Su off",
    (17, "Orzechowa 4B"): "Mo-Tu off; We-Fr 08:00-17:00; Sa 08:00-16:00; Su 10:00-16:00",
    (18, "Lwowska 1"): "Mo-Su 11:00-22:00",
    (18, "Zwierzyniecka 12"): "Mo-Su 11:00-22:00",
    (18, "Chmieleniec 2B"): "Mo-Su 11:00-22:00",
    (18, "Galicyjska 1"): "Mo-Su 11:00-22:00",
    (19, "Marii Konopnickiej 28"): "Mo-Th 10:00-24:00; Fr-Sa 10:00-02:00; Su 10:00-24:00",
    (20, "Monte Cassino 18"): "Mo-Fr 08:00-18:00; Sa-Su 09:00-18:00",
    (21, "Wyłom 22"): "Mo-Su 09:00-18:00",
    (22, "Focha 27"): "Mo off; Tu-Th 09:00-21:30; Fr-Sa 09:00-22:00; Su 09:00-21:30",  # godziny TAO Garden
    (23, "Dolnych Młynów 5"): "Mo-Su 10:00-21:00",
    (23, "Kalwaryjska 96"): "Mo-Fr 12:00-21:00; Sa-Su 10:00-21:00",
    (24, "Kalwaryjska 96"): "Mo-Fr 07:30-19:00; Sa-Su 09:00-19:00",
    (24, "plac Wolnica 12A"): "Mo-Su 08:00-19:00",
    (24, "Łobzowska 52"): "Mo-Sa 08:00-20:00; Su 09:00-20:00",
    (25, "Berka Joselewicza 18"): "Mo 17:00-22:00; Tu off; We-Fr 17:00-22:00; Sa 13:00-22:00; Su 13:00-21:00",
    (26, "Rakowicka 17"): "Mo-Su 07:00-18:30",
    (27, "Romanowicza 4"): "Mo-Su 07:00-19:00",
    (28, "Radzikowskiego 3"): "Mo-Sa 12:00-22:00; Su 12:00-21:00",
    (29, "Urzędnicza 47"): "Mo-Fr 09:00-19:00; Sa-Su 10:00-19:00",
    (30, "Węgierska 12"): "Mo off; Tu 14:00-19:00; We-Su 11:00-18:00",
    (31, "Konfederacka 27"): "Mo-Fr 08:00-17:00; Sa-Su 09:00-17:00",
    (33, "Stradomska 15"): "Mo-Th 09:00-19:00; Fr-Sa 09:00-21:00; Su 09:00-19:00",
    (34, "Czysta 8"): "Mo-Fr 11:00-20:00; Sa-Su 10:00-20:00",
    (35, "Ojcowska 27"): "Mo off; Tu-Fr 07:00-17:00; Sa 07:00-12:00; Su off",
    (36, "Podgórska 34"): "Mo-Sa 10:00-21:00; Su off",
    (37, "Rynek Podgórski 11"): "Mo-Th 16:00-22:00; Fr 16:00-23:00; Sa 13:00-23:00; Su 13:00-21:00",
    (38, "Miodowa 19"): "Mo-Tu 12:00-22:00; We-Sa 12:00-23:00; Su 12:00-22:00",
    (39, "Szpitalna 9"): "Mo-Th 12:00-22:00; Fr-Sa 12:00-24:00; Su 12:00-22:00",
    (40, "Dajwór 3"): "Mo 08:00-16:00; Tu-We 08:00-14:00; Th 08:00-16:00; Fr-Su 08:00-17:00",
    (41, "Juliusza Lea 17B"): "Mo-Th 11:00-20:00; Fr-Sa 11:00-21:00; Su 11:00-20:00",
    (42, "Mikołaja Kopernika 17A"): "Mo off; Tu-We 10:00-22:00; Th 10:00-24:00; Fr-Sa 10:00-01:00; Su 10:00-22:00",
    (43, "Nowy Kleparz"): "Mo-Fr 12:00-18:00; Sa-Su off",
}

# Ostrzeżenia pokazywane przy lokalu
UWAGI = {
    22: "Boogie Bistro zostało zamknięte (sierpień 2026); pod adresem działa teraz TAO Garden. Kupon może nie obowiązywać.",
    32: "Brak godzin w Google: lodziarnia może być zamknięta poza sezonem.",
}


def norm(s):
    return unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().lower().strip()


def geocode(adres):
    """Nominatim (OpenStreetMap). Zasady serwisu: max 1 zapytanie/s i własny User-Agent."""
    q = urllib.parse.urlencode({
        "street": adres, "city": "Kraków", "country": "Polska", "format": "jsonv2", "limit": 5,
        "addressdetails": 1, "viewbox": "19.73,50.15,20.15,49.94", "bounded": 1,
    })
    req = urllib.request.Request("https://nominatim.openstreetmap.org/search?" + q,
                                 headers={"User-Agent": "pawkoyapko-rckik/1.0 (+https://pawkoyapko.com/rckik/)"})
    try:
        results = json.load(urllib.request.urlopen(req, timeout=20))
    except OSError as e:
        print(f"  {adres}: błąd geokodera ({e})")
        return None
    numer = adres.rsplit(" ", 1)[-1] if any(c.isdigit() for c in adres.rsplit(" ", 1)[-1]) else None
    for r in results:
        if numer and norm(r.get("address", {}).get("house_number")) != norm(numer):
            continue
        return [round(float(r["lat"]), 6), round(float(r["lon"]), 6)]
    return None


def main():
    znane = {}
    if OUT.exists():
        for l in json.loads(OUT.read_text(encoding="utf-8")):
            for a in l["adresy"]:
                if a.get("lat") is not None:
                    znane[a["adres"]] = [a["lat"], a["lon"]]
    znane.update(RECZNE)

    wynik, brak = [], []
    for nr, nazwa, oferta, adresy in LOKALE:
        lista = []
        for adres in adresy:
            if adres not in znane:
                znane[adres] = geocode(adres)
                time.sleep(1.1)  # Nominatim: max 1 zapytanie na sekundę
            ll = znane[adres]
            if ll is None:
                brak.append(f"{nr}. {nazwa} – {adres}")
            lista.append({"adres": adres, "lat": ll[0] if ll else None, "lon": ll[1] if ll else None,
                          "godziny": GODZINY.get((nr, adres))})
        wpis = {"nr": nr, "nazwa": nazwa, "oferta": oferta, "adresy": lista}
        if nr in UWAGI:
            wpis["uwaga"] = UWAGI[nr]
        wynik.append(wpis)

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(wynik, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Zapisano {OUT.name}: {len(wynik)} lokali.")
    if brak:
        print("Bez współrzędnych (dopisz w RECZNE):\n  " + "\n  ".join(brak))


if __name__ == "__main__":
    main()
