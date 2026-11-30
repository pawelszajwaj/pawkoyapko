// Czytnik zapisu Elden Ring Nightreign (NR0000.sl2) w przeglądarce. TYLKO ODCZYT.
// Port części fromsoft_save_reader.py (save_tools). Format i offsety: README tego narzędzia.
// Plik jest czytany z pamięci przeglądarki; nic nie jest wysyłane ani zapisywane z powrotem.
const NRSave = (() => {
  const KEY = new Uint8Array('18F6326605BD178A5524523AC0A0C609'.match(/../g).map(h => parseInt(h, 16)));

  // BND4: liczba wpisów u32 @0x0C, tabela wpisów @0x40, 0x20 bajtów na wpis: +0x08 rozmiar, +0x10 offset danych
  function bnd4(buf){
    const v = new DataView(buf);
    if (new TextDecoder().decode(new Uint8Array(buf, 0, 4)) !== 'BND4') throw new Error('To nie jest plik zapisu Nightreign (brak nagłówka BND4).');
    const n = v.getUint32(0x0C, true), out = [];
    for (let i = 0; i < n; i++) {
      const b = 0x40 + i * 0x20 + 8;
      out.push({size:v.getUint32(b, true), off:v.getUint32(b + 8, true)});
    }
    return out;
  }

  // AES-128-CBC bez dopełnienia: pierwsze 16 bajtów wpisu to IV. Web Crypto wymaga dopełnienia PKCS#7,
  // więc doklejamy blok, który po odszyfrowaniu daje 16×0x10 (E(0x10… XOR ostatni blok)), i Web Crypto go zdejmuje.
  async function decrypt(key, bytes){
    const iv = bytes.slice(0, 16), ct = bytes.slice(16);
    const last = ct.slice(ct.length - 16);
    const pad = new Uint8Array(16).fill(16);
    const extra = new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC', iv:last}, key, pad)).slice(0, 16);
    const all = new Uint8Array(ct.length + 16);
    all.set(ct); all.set(extra, ct.length);
    return new Uint8Array(await crypto.subtle.decrypt({name:'AES-CBC', iv}, key, all));
  }

  const utf16 = (b, off, n = 0x22) => new TextDecoder('utf-16le').decode(b.slice(off, off + n)).split('\0')[0];

  function find(hay, needle, from = 0){
    outer: for (let i = from; i <= hay.length - needle.length; i++) {
      for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
      return i;
    }
    return -1;
  }

  /** @returns {{name, relics:[{h,id,eff:number[],curses:number[]}], vessels:number[], presets:null}} */
  async function read(buf, dane){
    const ents = bnd4(buf);
    if (ents.length < 11) throw new Error('Za mało wpisów w pliku: to raczej nie NR0000.sl2.');
    const key = await crypto.subtle.importKey('raw', KEY, 'AES-CBC', false, ['encrypt', 'decrypt']);
    const raw = i => new Uint8Array(buf, ents[i].off, ents[i].size).slice();
    const [p, e10] = await Promise.all([decrypt(key, raw(0)), decrypt(key, raw(10))]);
    const v = new DataView(p.buffer);

    // nazwa profilu: entry 10 @0x1962; wszystko w entry 0 liczymy względem jej położenia (N)
    const name = utf16(e10, 0x1962);
    if (!name) throw new Error('Nie znaleziono nazwy profilu w zapisie.');
    const nb = new Uint8Array(name.length * 2 + 2);
    for (let i = 0; i < name.length; i++) { nb[i * 2] = name.charCodeAt(i) & 255; nb[i * 2 + 1] = name.charCodeAt(i) >> 8; }
    const N = find(p, nb);
    if (N < 0) throw new Error('Nie znaleziono profilu „' + name + '” w danych.');

    // ekwipunek: rekordy 14 B (handle u32, ilość u32, indeks u32, 2 B) od N+0x5BC do N+0x6BB0
    const owned = new Set(), goods = [];
    for (let o = N + 0x5BC; o < N + 0x6BB0; o += 14) {
      const h = v.getUint32(o, true);
      if (h === 0 || h === 0xFFFFFFFF) continue;
      if (h >>> 24 === 0xC0) owned.add(h);
      else if (h >>> 28 === 0xB) goods.push(h & 0xFFFFFFF);
    }

    // tabela relikwii: rekordy 0x50 B: handle (0xC0…), 0x80000000|ID dwa razy, -1, efekty @+0x10..+0x18, klątwy @+0x30..+0x44.
    // Tabela trzyma też sprzedane relikwie, dlatego bierzemy tylko te, które są w ekwipunku.
    const relics = [], seen = new Set();
    const lim = Math.min(p.length, 0x100000) - 0x50;
    for (let o = 0; o < lim; o += 4) {
      const h = v.getUint32(o, true);
      if (h >>> 24 !== 0xC0) continue;
      const x = v.getUint32(o + 4, true), y = v.getUint32(o + 8, true);
      if (x !== y || x >>> 28 !== 8) continue;
      const id = x & 0xFFFFFFF;
      if (!(id in dane.relics) || !owned.has(h) || seen.has(h)) continue;
      seen.add(h);
      const i32 = k => v.getInt32(o + k * 4, true);
      relics.push({h, id, eff:[i32(4), i32(5), i32(6)].filter(e => e !== -1), curses:[12, 13, 14, 15, 16, 17].map(i32).filter(e => e !== -1)});
    }

    const vessels = goods.filter(g => g >= 9600 && g < 10000);
    return {name, relics, vessels, presets:null};
  }

  return {read};
})();
if (typeof module !== 'undefined') module.exports = NRSave;
