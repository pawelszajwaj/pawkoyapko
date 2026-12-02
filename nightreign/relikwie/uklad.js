// Układanie buildów: dla każdego naczynia szuka najlepszych zestawów relikwii pod listę życzeń.
// Działa w Web Workerze (żeby nie blokować strony); auto.js tylko przygotowuje dane i rysuje wyniki.
//
// Wejście:
//   relics:  [{h: handle, k: kolor, g: 1 = Deep of Night, s: podpis (te same efekty = ten sam), w: [nr życzenia…],
//              l: [siła każdego życzenia z w (np. Physical Attack Up +4 = 3)…], c: liczba klątw,
//              a: wartość pozostałych sumujących się efektów minus ciężar klątw, o: [[rodzina, wartość]…] efekty liczone tylko raz}]
//   ile:     ile sztuk każdego życzenia chcemy (np. [1, 1, 2]); 0 = max: jedna sztuka obowiązuje, a każda następna jest mile widziana
//   kat:     kategoria każdego życzenia: 0 = obowiązkowe, 1 = preferowane, 2 = pozostałe
//   kl:      życzenie może być klątwą: wtedy kl = jej ciężar (zwykły efekt = 0). Chciana klątwa nie jest wliczona w c i a relikwii,
//            dopiero sztuki ponad życzenie kosztują tyle, co każda inna klątwa
//   vessel:  {s: [3 kolory zwykłych gniazd], d: [3 kolory głębokich]}; kolor 4 = dowolny
// Kolejność ważności: 1. ile różnych życzeń obowiązkowych, potem ile ich sztuk (przy ×2, ×3…), 2. tak samo preferowane i pozostałe, 3. siła życzeń (liczona z tylu najmocniejszych sztuk, ile ktoś chce; wyższa kategoria waży więcej), 4. mniej klątw,
// 5. wartość pozostałych efektów (i lżejsze klątwy).
// Dwa kroki: szukanie zestawów spełniających życzenia, potem wypełnianie wolnych gniazd i podmiany na lepsze.
const Uklad = (() => {
  const DOWOLNE = 4, ILE_WYNIKOW = 3;
  const NA_STAN = 12;      // ile częściowych zestawów pamiętamy dla jednego stanu życzeń
  const MAX_STANOW = 2500; // przy bardzo długiej liście życzeń zostają najlepsze stany
  const STARTY = 60;       // ile zestawów z kroku 1 ulepszamy w kroku 2

  const pasuje = (r, gn) => r.g === gn.g && (gn.k === DOWOLNE || r.k === gn.k);
  const MOC = 1e5, KLATWA = 400; // wagi kolejnych kryteriów (reszta mieści się poniżej 400)
  const WAGA_KAT = [4, 2, 1];      // przy wypełnianiu wolnych gniazd dodatkowa sztuka obowiązkowego życzenia jest warta najwięcej
  const MAX_EFEKTOW = 18, MAX_KLATW = 9; // 6 relikwii po 3 efekty, 3 głębokie po 3 klątwy

  /** cel = ile sztuk + punkty za pierwszą (R) i każdą (C) sztukę życzenia, tak żeby żadna suma z niższej kategorii nie przebiła wyższej */
  function cel(chce, kat, kl = chce.map(() => 0)){
    const ile = chce.map(n => n || 1), gora = chce.map(n => n || MAX_EFEKTOW), nadmiar = kl.map(x => x ? x + KLATWA : 0), M = kat.map(k => WAGA_KAT[k] * MOC);
    const R = [], C = [];
    let waga = 1e8; // ponad wszystkim, co daje moc, klątwy i reszta efektów
    for (const k of [2, 1, 0]) {
      const nr = ile.map((_, i) => i).filter(i => kat[i] === k);
      const razem = klatwa => nr.reduce((n, i) => n + (!!kl[i] === klatwa ? ile[i] : 0), 0);
      const sztuk = Math.min(MAX_EFEKTOW, razem(false)) + Math.min(MAX_KLATW, razem(true));
      for (const i of nr) { C[i] = waga; R[i] = waga * (sztuk + 1); }
      waga *= (sztuk + 1) * (nr.length + 1);
    }
    return {ile, gora, nadmiar, M, R, C};
  }
  const baza = r => r.a - r.c * KLATWA;
  // samodzielna wartość relikwii (bez patrzenia na resztę buildu)
  const wartRel = (r, M) => r.w.reduce((n, i, j) => n + r.l[j] * M[i], baza(r)) + r.o.reduce((n, x) => n + x[1], 0);

  /** pełna ocena zestawu relikwii (null = puste gniazdo) */
  function ocena(rel, {ile, gora, nadmiar, M, R, C}){
    const n = ile.map(() => 0), sily = ile.map(() => null), raz = new Map();
    let w = 0;
    for (const r of rel) {
      if (!r) continue;
      w += baza(r);
      for (let j = 0; j < r.w.length; j++) { const i = r.w[j]; n[i]++; (sily[i] ??= []).push(r.l[j]); }
      for (const [f, x] of r.o) {
        const y = raz.get(f) || 0;
        if (x > y) { raz.set(f, x); w += x - y; }
      }
    }
    for (let i = 0; i < n.length; i++) {
      if (!n[i]) continue;
      w += R[i] + C[i] * Math.min(n[i], ile[i]);
      const s = sily[i];
      if (s.length > gora[i]) { w -= (s.length - gora[i]) * nadmiar[i]; s.sort((a, b) => b - a); s.length = gora[i]; }
      for (const x of s) w += x * M[i];
    }
    return w;
  }

  const nowyStan = (st, w, ile) => {
    let out = st;
    for (const i of w) if (out[i] < ile[i]) { if (out === st) out = st.slice(); out[i]++; }
    return out;
  };

  /** krok 1: zestawy relikwii spełniające jak najwięcej życzeń (gniazda mogą zostać puste) */
  function zestawy(relics, {ile, M, R, C}, gniazda){
    const grupy = new Map();
    for (const r of relics) {
      if (!r.w.length) continue;
      const key = r.g + '|' + r.k + '|' + [...r.w].sort((a, b) => a - b).join();
      if (!grupy.has(key)) grupy.set(key, []);
      grupy.get(key).push({r, p:wartRel(r, M)});
    }
    const kand = [];
    for (const g of grupy.values()) kand.push(...g.sort((a, b) => b.p - a.p).slice(0, 6));
    const pusty = ile.map(() => 0), punkty = st => st.reduce((n, x, i) => n + (x ? R[i] + x * C[i] : 0), 0);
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

  function szukaj(relics, c, vessel, deep){
    const gniazda = [...vessel.s.map(k => ({k, g:0})), ...(deep ? vessel.d.map(k => ({k, g:1})) : [])];
    const opcje = gniazda.map(gn => [null, ...relics.filter(r => pasuje(r, gn) && (r.w.length || wartRel(r, c.M) > 0))]);
    const top = []; // najlepsze różne zestawy spośród wszystkich ocenionych
    const zglos = (rel, p) => {
      if (top.length >= ILE_WYNIKOW && p <= top[top.length - 1].p) return;
      const id = rel.filter(Boolean).map(r => r.k + '.' + r.s).sort().join();
      if (top.some(x => x.id === id)) return;
      top.push({rel:rel.slice(), p, id});
      top.sort((a, b) => b.p - a.p);
      if (top.length > ILE_WYNIKOW) top.pop();
    };
    for (const start of zestawy(relics, c, gniazda)) {
      const rel = start.slice();
      let p = ocena(rel, c);
      zglos(rel, p);
      // podmieniaj po jednym gnieździe (puste też), dopóki coś się poprawia
      for (let zmiana = true; zmiana;) {
        zmiana = false;
        let best = p + .03, bi = -1, br = null;
        for (let i = 0; i < rel.length; i++) {
          const stara = rel[i];
          for (const r of opcje[i]) {
            if (r && rel.includes(r)) continue;
            rel[i] = r;
            const x = ocena(rel, c);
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

  return {szukaj, ocena, cel};
})();

if (typeof module !== 'undefined') module.exports = Uklad;
else if (typeof document === 'undefined') {
  // worker: odsyła wynik po każdym naczyniu, żeby strona mogła je pokazywać na bieżąco
  onmessage = e => {
    const {relics, ile, kat, kl, vessels, deep} = e.data, c = Uklad.cel(ile, kat, kl);
    for (const v of vessels) postMessage({id:v.id, buildy:Uklad.szukaj(relics, c, v, deep)});
    postMessage({koniec:true});
  };
}
