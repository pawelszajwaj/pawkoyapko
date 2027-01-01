"""Wyciąga z moda (np. Daybreak) tabele potrzebne przez nr_dane.py: relikwie, efekty, pule i naczynia.

    python tools/nr_mod.py <folder moda z regulation.bin i msg/engus> <folder gry z oo2core_9_win64.dll> <editor_data> <wynik>

Tylko odczyt plików moda. <editor_data> (patrz nr_dane.py) uzupełnia teksty, których mod nie ma.
Wynik ma te same pliki i kolumny co editor_data, więc dalej:
    python tools/nr_dane.py <wynik> dane-daybreak.json
Wymaga Pythona 3.14+ (zstd) i openssl (jest w Git for Windows).
Klucz i układ plików: SoulsFormatsNEXT (RegulationDecryptor, BND4, PARAM, FMG) i definicje NR ze Smithboxa.
"""
import csv
import ctypes
import html
import pathlib

import shutil
import struct
import subprocess
import sys

KLUCZ = "9A8EE90C4C01A43168A17D9D75E4A7D02107EBCF43D5ACB0554F941601B57918"
oodle = None


def dcx(b):
    """rozpakowuje DCX (Kraken albo zstd)"""
    if b[:4] != b"DCX\0":
        return b
    n, z = struct.unpack(">II", b[0x1C:0x24])
    rodzaj, dane = b[0x28:0x2C], b[0x4C:0x4C + z]
    if rodzaj == b"ZSTD":
        from compression import zstd
        return zstd.decompress(dane)
    if rodzaj != b"KRAK":
        raise SystemExit(f"nieznana kompresja {rodzaj}")
    out = ctypes.create_string_buffer(n)
    f = oodle.OodleLZ_Decompress
    f.restype = ctypes.c_int64
    f.argtypes = [ctypes.c_char_p, ctypes.c_int64, ctypes.c_void_p, ctypes.c_int64] + [ctypes.c_int] * 3 + \
                 [ctypes.c_void_p, ctypes.c_int64] + [ctypes.c_void_p] * 3 + [ctypes.c_int64, ctypes.c_int]
    if f(dane, z, out, n, 1, 0, 0, None, 0, None, None, None, 0, 3) != n:
        raise SystemExit("błąd rozpakowania Kraken")
    return out.raw


def bnd4(b):
    """{nazwa pliku bez ścieżki: bajty}"""
    assert b[:4] == b"BND4", b[:8]
    ile, rozm = struct.unpack_from("<I", b, 0x0C)[0], struct.unpack_from("<Q", b, 0x20)[0]
    assert rozm == 0x24, hex(rozm)
    out = {}
    for i in range(ile):
        _, _, z, _, off, _, nazwa = struct.unpack_from("<IiqqIiI", b, 0x40 + i * rozm)
        k = nazwa
        while b[k:k + 2] != b"\0\0":
            k += 2
        out[b[nazwa:k].decode("utf-16le").replace("\\", "/").split("/")[-1]] = b[off:off + z]
    return out


def regulacja(plik):
    b = pathlib.Path(plik).read_bytes()
    p = subprocess.run(["openssl", "enc", "-d", "-aes-256-cbc", "-K", KLUCZ, "-iv", b[:16].hex(), "-nopad"],
                       input=b[16:], capture_output=True, check=True)
    return bnd4(dcx(p.stdout))


def param(b):
    """[(ID, bajty wiersza)]"""
    assert b[0x2D] & 4, "nieobsługiwany format PARAM"
    ile = struct.unpack_from("<H", b, 0x0A)[0]
    w = [struct.unpack_from("<iiqq", b, 0x40 + i * 24) for i in range(ile)]
    off = [x[2] for x in w]
    rozm = off[1] - off[0]
    return [(x[0], b[x[2]:x[2] + rozm]) for x in w]


def fmg(b):
    grup, off = struct.unpack_from("<i", b, 0x0C)[0], struct.unpack_from("<q", b, 0x18)[0]
    out = {}
    for g in range(grup):
        idx, a, z = struct.unpack_from("<iii", b, 0x28 + g * 16)
        for i in range(a, z + 1):
            s = struct.unpack_from("<q", b, off + (idx + i - a) * 8)[0]
            if s:
                k = s
                while b[k:k + 2] != b"\0\0":
                    k += 2
                out[i] = b[s:k].decode("utf-16le")
    return out


s8, s16, u16, s32 = (lambda f: lambda o: lambda r: struct.unpack_from(f, r, o)[0])("<b"), \
    (lambda f: lambda o: lambda r: struct.unpack_from(f, r, o)[0])("<h"), \
    (lambda f: lambda o: lambda r: struct.unpack_from(f, r, o)[0])("<H"), \
    (lambda f: lambda o: lambda r: struct.unpack_from(f, r, o)[0])("<i")
bit = lambda o, n: lambda r: r[o] >> n & 1
HEROES = ["Wylder", "Guardian", "Ironeye", "Duchess", "Raider", "Revenant", "Recluse", "Executor", "Scholar", "Undertaker"]
KOLUMNY = {
    "EquipParamAntique": {"relicColor": s8(4), "isDeepRelic": bit(7, 0),
                          **{f"attachEffectTableId_{k}": s32(12 + 4 * k) for k in (1, 2, 3)},
                          **{f"attachEffectTableId_curse{k}": s32(28 + 4 * k) for k in (1, 2, 3)}},
    "AttachEffectParam": {"passiveSpEffectId_1": s32(12), "compatibilityId": s32(24), "attachTextId": s32(28), "isNumericEffect": bit(32, 1),
                          "isStrongestEffect": bit(32, 2), "isDebuff": s8(33),
                          **{"allow" + h: bit(37 + k // 8, k % 8) for k, h in enumerate(HEROES)},
                          "overrideBaseEffectId": s32(44), "displayedModifierValue": s32(48), "exclusivityId": s32(60)},
    "AttachEffectTableParam": {"attachEffectId": s32(4), "chanceWeight": u16(8), "chanceWeight_dlc": s16(10)},
    "AntiqueStandParam": {"heroType": s8(8), **{f"relicSlot{k}": s8(8 + k) for k in (1, 2, 3)}, "unlockFlag": s32(12),
                          "goodsId": s32(16), **{f"deepRelicSlot{k}": s8(19 + k) for k in (1, 2, 3)}},
}
TEKSTY = ["AntiqueName", "AttachEffectName", "GoodsName"]


def main():
    global oodle
    mod, gra, ed, out = map(pathlib.Path, sys.argv[1:5])
    oodle = ctypes.WinDLL(str(gra / "oo2core_9_win64.dll"))
    out.mkdir(parents=True, exist_ok=True)
    reg = regulacja(mod / "regulation.bin")
    for n, kol in KOLUMNY.items():
        w = param(reg[n + ".param"])
        with open(out / (n + ".csv"), "w", encoding="utf-8", newline="") as f:
            c = csv.writer(f)
            c.writerow(["ID", *kol])
            c.writerows([i, *(g(r) for g in kol.values())] for i, r in w)
        print(f"{n}: {len(w)} wierszy")
    pliki = {}
    for p in sorted((mod / "msg" / "engus").glob("item*.msgbnd.dcx")):
        pliki.update(bnd4(dcx(p.read_bytes())))
    for n in TEKSTY:
        for k in (n, n + "_dlc01"):
            if k + ".fmg" in pliki:
                t = fmg(pliki[k + ".fmg"])
                (out / (k + ".fmg.xml")).write_text("\n".join(f'<text id="{i}">{html.escape(x, quote=False)}</text>' for i, x in t.items()), encoding="utf-8")
                print(f"{k}: {len(t)} tekstów z moda")
            elif (ed / (k + ".fmg.xml")).exists():
                shutil.copy(ed / (k + ".fmg.xml"), out)
                print(f"{k}: z oryginalnej gry")


if __name__ == "__main__":
    main()
