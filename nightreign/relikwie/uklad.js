// Układanie buildów: dla każdego naczynia szuka najlepszych zestawów relikwii pod listę życzeń.
// Działa w Web Workerze (żeby nie blokować strony); auto.js tylko przygotowuje dane i rysuje wyniki.
//
// Wejście:
//   relics:  [{h: handle, k: kolor, g: 1 = Deep of Night, s: podpis (te same efekty = ten sam), w: [nr życzenia…],
//              m: moc życzeń, które się sumują (np. Physical Attack Up z poziomem), c: liczba klątw,
//              a: wartość pozostałych sumujących się efektów minus ciężar klątw, o: [[rodzina, wartość]…] efekty liczone tylko raz}]
//   ile:     ile sztuk każdego życzenia chcemy (np. [1, 1, 2])
//   vessel:  {s: [3 kolory zwykłych gniazd], d: [3 kolory głębokich]}; kolor 4 = dowolny
// Kolejność ważności: 1. ile różnych życzeń, 2. ile sztuk łącznie (przy ×2, ×3…), 3. moc sumujących się życzeń, 4. mniej klątw,
// 5. wartość pozostałych efektów (i lżejsze klątwy).
// Dwa kroki: szukanie zestawów spełniających życzenia, potem wypełnianie wolnych gniazd i podmiany na lepsze.
const Uklad = (() => {
  const DOWOLNE = 4, ILE_WYNIKOW = 3;
  const NA_STAN = 12;      // ile częściowych zestawów pamiętamy dla jednego stanu życzeń
  const MAX_STANOW = 2500; // przy bardzo długiej liście życzeń zostają najlepsze stany
  const STARTY = 60;       // ile zestawów z kroku 1 ulepszamy w kroku 2

  const pasuje = (r, gn) => r.g === gn.g && (gn.k === DOWOLNE || r.k === gn.k);
  const ROZNE = 1e12, SZTUKA = 1e10, MOC = 1e6, KLATWA = 1e3; // wagi kolejnych kryteriów (reszta mieści się poniżej 1000)
  const baza = r => r.m * MOC - r.c * KLATWA + r.a;
  const wartRel = r => baza(r) + r.o.reduce((n, x) => n + x[1], 0);

  /** pełna ocena zestawu relikwii (null = puste gniazdo) */
  function ocena(rel, ile){
    const n = ile.map(() => 0), raz = new Map();
    let w = 0;
    for (const r of rel) {
      if (!r) continue;
      w += baza(r);
      for (const i of r.w) n[i]++;
      for (const [f, x] of r.o) {
        const y = raz.get(f) || 0;
        if (x > y) { raz.set(f, x); w += x - y; }
      }
    }
    let rozne = 0, sztuk = 0;
    for (let i = 0; i < n.length; i++) if (n[i]) { rozne++; sztuk += Math.min(n[i], ile[i]); }
    return rozne * ROZNE + sztuk * SZTUKA + w;
  }

  const nowyStan = (st, w, ile) => {
    let out = st;
    for (const i of w) if (out[i] < ile[i]) { if (out === st) out = st.slice(); out[i]++; }
    return out;
  };

  /** krok 1: zestawy relikwii spełniające jak najwięcej życzeń (gniazda mogą zostać puste) */
  function zestawy(relics, ile, gniazda){
    const grupy = new Map();
    for (const r of relics) {
      if (!r.w.length) continue;
      const key = r.g + '|' + r.k + '|' + [...r.w].sort((a, b) => a - b).join();
      if (!grupy.has(key)) grupy.set(key, []);
      grupy.get(key).push({r, p:wartRel(r)});
    }
    const kand = [];
    for (const g of grupy.values()) kand.push(...g.sort((a, b) => b.p - a.p).slice(0, 6));
    const pusty = ile.map(() => 0), punkty = st => st.reduce((n, x) => n + (x ? ROZNE + x * SZTUKA : 0), 0);
    let stany = new Map([[pusty.join(), {st:pusty, p:0, z:[{rel:gniazda.map(() => null), p:0}]}]]);
    gniazda.forEach((gn, nr) => {
      const dobre = kand.filter(x => pasuje(x.r, gn));
      const nowe = new Map([...stany].map(([k, v]) => [k, {...v, z:[...v.z]}])); // gniazdo może też zostać puste
      for (const s of stany.values()) for (const {r, p:pr} of dobre) {
        const st = nowyStan(s.st, r.w, ile);
        if (st === s.st) continue; // nic nie wnosi
        const key = st.join();
        let cel = nowe.get(key);
        if (!cel) nowe.set(key, cel = {st, p:punkty(st), z:[]});
        for (const z of s.z) {
          const p = z.p + pr;
          if (cel.z.length >= NA_STAN && p <= cel.z[cel.z.length - 1].p) continue;
          if (z.rel.includes(r)) continue;
          const rel = z.rel.slice();
          rel[nr] = r;
          let i = cel.z.length;
          while (i && cel.z[i - 1].p < p) i--;
          cel.z.splice(i, 0, {rel, p});
          if (cel.z.length > NA_STAN) cel.z.pop();
        }
      }
      stany = nowe.size <= MAX_STANOW ? nowe : new Map([...nowe].sort((a, b) => b[1].p - a[1].p).slice(0, MAX_STANOW));
    });
    const out = [];
    for (const s of stany.values()) if (s.p) for (const z of s.z) out.push({rel:z.rel, p:s.p + z.p});
    return out.sort((a, b) => b.p - a.p).slice(0, STARTY).map(x => x.rel);
  }

  function szukaj(relics, ile, vessel, deep){
    const gniazda = [...vessel.s.map(k => ({k, g:0})), ...(deep ? vessel.d.map(k => ({k, g:1})) : [])];
    const opcje = gniazda.map(gn => [null, ...relics.filter(r => pasuje(r, gn) && (r.w.length || wartRel(r) > 0))]);
    const top = []; // najlepsze różne zestawy spośród wszystkich ocenionych
    const zglos = (rel, p) => {
      if (top.length >= ILE_WYNIKOW && p <= top[top.length - 1].p) return;
      const id = rel.filter(Boolean).map(r => r.k + '.' + r.s).sort().join();
      if (top.some(x => x.id === id)) return;
      top.push({rel:rel.slice(), p, id});
      top.sort((a, b) => b.p - a.p);
      if (top.length > ILE_WYNIKOW) top.pop();
    };
    for (const start of zestawy(relics, ile, gniazda)) {
      const rel = start.slice();
      let p = ocena(rel, ile);
      zglos(rel, p);
      // podmieniaj po jednym gnieździe (puste też), dopóki coś się poprawia
      for (let zmiana = true; zmiana;) {
        zmiana = false;
        let best = p + .005, bi = -1, br = null;
        for (let i = 0; i < rel.length; i++) {
          const stara = rel[i];
          for (const r of opcje[i]) {
            if (r && rel.includes(r)) continue;
            rel[i] = r;
            const x = ocena(rel, ile);
            if (x > best) { best = x; bi = i; br = r; }
            zglos(rel, x);
          }
          rel[i] = stara;
        }
        if (bi >= 0) { rel[bi] = br; p = best; zmiana = true; }
      }
    }
    return top.map(x => ({p:x.p, slots:[0, 1, 2, 3, 4, 5].map(i => x.rel[i]?.h ?? null)}));
  }

  return {szukaj, ocena};
})();

if (typeof module !== 'undefined') module.exports = Uklad;
else if (typeof document === 'undefined') {
  // worker: odsyła wynik po każdym naczyniu, żeby strona mogła je pokazywać na bieżąco
  onmessage = e => {
    const {relics, ile, vessels, deep} = e.data;
    for (const v of vessels) postMessage({id:v.id, buildy:Uklad.szukaj(relics, ile, v, deep)});
    postMessage({koniec:true});
  };
}
