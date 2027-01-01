// Automatyczne buildy: wybór postaci i życzeń (rodzin efektów) + wyniki dla każdego naczynia.
// Samo szukanie robi uklad.js w Web Workerze. Korzysta z globalnych D, K, byH i funkcji z relikwie.js (ładowanego później).
const AUTO = (() => {
  const LS = () => klucz('nr-zyczenia'), MAX = 12; // każda wersja gry ma własne życzenia
  const el = id => document.getElementById(id);
  // zycz: postać → [[rodzina, ile sztuk (0 = max), kategoria 0-2]…], tor: kategoria dla nowych życzeń; każda postać ma własną listę
  const PUSTE = () => ({hero:0, tor:0, zycz:{}, deep:true, bezKlatw:false, wszystkie:false});
  const S = {...PUSTE(), q:''};
  const wyniki = new Map(); // id naczynia → [{slots, p}]
  const otwarte = new Map(); // id naczynia → czy rozwinięte (gdy użytkownik sam kliknął)
  let ocenione = new Map(); // handle → relikwia przygotowana dla uklad.js (potrzebna też przy kostce)
  let worker = null, timer = null, liczy = false;

  const lista = () => S.zycz[S.hero] || (S.zycz[S.hero] = []);
  const fam = e => D.effects[e]?.[3];
  const poziom = e => parseInt(D.effects[e]?.[4]) || 0;
  const powtarzalny = f => WAGI.sumuje(...D.fams[f]); // czy kolejne sztuki też coś dają
  const klatwa = f => D.fams[f]?.[1] === 'Klątwy';   // klątwę też można sobie życzyć
  const domyslnie = f => powtarzalny(f) && !klatwa(f) ? 0 : 1;     // 0 = max, 1 = jedna wystarczy
  const wartosc = e => WAGI.efekt(...D.fams[fam(e)], D.heroes[S.hero]) * WAGI.poziom(D.fams[fam(e)][0], poziom(e));
  const zapisz = () => { 
    // zapisujemy nazwy rodzin, a nie numery, bo numery zmieniają się po aktualizacji danych
    try {
      const {q, ...x} = S;
      x.ver = 3; x.zycz = Object.fromEntries(Object.entries(S.zycz).map(([h, l]) => [h, l.map(([f, n, t]) => [D.fams[f].join('|'), n, t])]));
      localStorage.setItem(LS(), JSON.stringify(x));
    } catch { /* działa bez pamiętania */ } };
  const ma = v => K.vessels.includes(v.g) || v.start === 1;
  const naczynia = () => D.vessels.filter(v => (v.h === S.hero + 1 || v.h === 11) && (S.wszystkie || ma(v)));
  // relikwie, które w ogóle wolno brać przy obecnych opcjach
  const dozwolone = () => {
    const moje = new Set(lista().map(x => x[0]));
    return K.relics.filter(r => (S.deep || !relInfo(r)[2]) && !(S.bezKlatw && r.curses.some(e => !moje.has(fam(e)))));
  };
  // efekty i klątwy relikwii, które działają na wybraną postać
  const dzialajace = r => [...r.eff, ...r.curses].filter(e => fam(e) != null && dlaPostaci(e, S.hero));
  const celZyczen = () => { const l = lista(); return [l.map(x => x[1]), l.map(x => x[2]), l.map(([f]) => klatwa(f) ? WAGI.klatwa(D.fams[f][0], D.heroes[S.hero]) : 0)]; };

  // rodziny efektów, które działają na wybraną postać (z klątwami)
  function rodziny(){
    const out = new Set();
    for (const [id, v] of Object.entries(D.effects)) if (v.length > 3 && dlaPostaci(id, S.hero)) out.add(v[3]);
    return out;
  }

  // ---------- wybór życzeń ----------
  function rysujWybor(){
    el('a-postacie').innerHTML = D.heroes.map((h, k) => `<button data-k="${k}" aria-pressed="${S.hero === k}">${h}</button>`).join('');
    el('a-deep').checked = S.deep; el('a-bezklatw').checked = S.bezKlatw; el('a-wszystkie').checked = S.wszystkie;
    rysujZyczenia();
    rysujEfekty();
  }

  // trzy kategorie; nowe życzenia trafiają do tej, która jest aktywna (klik w nagłówek)
  const KATEGORIE = [
    ['obowiązkowe', 'najważniejsze z ważnych', 'obow.'],
    ['preferowane', 'ważne, ale ustępują obowiązkowym', 'pref.'],
    ['pozostałe', 'miło mieć, jeśli zostanie miejsce', 'poz.'],
  ];
  function rysujZyczenia(){
    const l = lista();
    el('a-zyczenia').innerHTML = KATEGORIE.map(([nazwa, opis], t) => {
      const w = l.filter(x => x[2] === t), on = S.tor === t;
      return `<div class="a-tor t${t}${on ? ' on' : ''}" data-t="${t}">
        <button type="button" class="a-tor-h" data-tor="${t}" aria-pressed="${on}" title="Kliknij, żeby nowe życzenia trafiały tutaj"><b>${nazwa}</b> <small>${opis}</small></button>
        <div class="a-tor-l">${w.map(([f, n]) => `<span class="a-zycz" draggable="true" data-f="${f}">
          <span>${klatwa(f) ? '<span title="Klątwa">☠</span> ' : ''}${esc(D.fams[f][0])}</span>
          ${t > 0 ? `<button type="button" data-kat="${f}" data-do="${t - 1}" title="Przenieś do: ${KATEGORIE[t - 1][0]}" aria-label="Przenieś do: ${KATEGORIE[t - 1][0]}">▲</button>` : ''}
          ${t < 2 ? `<button type="button" data-kat="${f}" data-do="${t + 1}" title="Przenieś do: ${KATEGORIE[t + 1][0]}" aria-label="Przenieś do: ${KATEGORIE[t + 1][0]}">▼</button>` : ''}
          ${WAGI.nieSumuje(...D.fams[f]) ? '<em title="Druga sztuka tego efektu nic nie daje, więc liczy się jedna">nie sumuje się</em>' : `<select data-ile="${f}" aria-label="Ile sztuk" title="${powtarzalny(f) ? 'Ten efekt się sumuje' : WAGI.arkusz(...D.fams[f]) === 'poziomy' ? 'Sumują się tylko różne poziomy tego efektu' : 'Nie ma pewnych danych, czy ten efekt się sumuje'}">${
            [1, 2, 3, 4, 5, 6, 0].map(x => `<option value="${x}" ${x === n ? 'selected' : ''}>${x === 1 ? '1 wystarczy' : x ? '×' + x : 'max'}</option>`).join('')}</select>`}
          <button type="button" data-usun="${f}" title="Usuń życzenie" aria-label="Usuń życzenie">✕</button></span>`).join('') || `<span class="pusto-a">${l.length ? 'pusto' : t ? '' : 'Zaznacz poniżej efekty, które chcesz mieć.'}</span>`}</div></div>`;
    }).join('');
    el('a-ile').textContent = `${l.length} z ${MAX}`;
    el('a-wyczysc').hidden = !l.length;
  }
  function przenies(f, t){
    const x = lista().find(y => y[0] === f);
    if (!x || x[2] === t) return;
    x[2] = t;
    rysujZyczenia(); zmiana();
  }

  // opis z arkusza autorów moda (tylko Daybreak)
  const SUM = {tak:'sumuje się', nie:'nie sumuje się', poziomy:'sumują się tylko różne poziomy'};
  const opis = f => (D.opisy?.[f] || []).map(([s, t, u]) => `<span class="a-opis">${esc(t)}${u ? `<br>${esc(u).replace(/\n/g, '<br>')}` : ''}${s ? ` <i>${SUM[s]}</i>` : ''}</span>`).join('');
  function rysujEfekty(){
    const q = S.q.trim().toLowerCase(), dobre = rodziny(), wybrane = new Set(lista().map(x => x[0]));
    const licz = new Map();
    const dodaj = (r, kl) => new Set(dzialajace(r).map(fam)).forEach(f => { if (klatwa(f) === kl) licz.set(f, (licz.get(f) || 0) + 1); });
    dozwolone().forEach(r => dodaj(r, false));
    K.relics.forEach(r => { if (S.deep || !relInfo(r)[2]) dodaj(r, true); }); // klątwy widać też przy „bez innych klątw”
    const moja = D.heroes[S.hero], pelno = wybrane.size >= MAX;
    const kat = [moja, 'Klątwy', ...D.cats.filter(c => c !== moja && c !== 'Klątwy')];
    el('a-efekty').innerHTML = kat.map(c => {
      const fs = [...dobre].filter(f => D.fams[f][1] === c && (!q || D.fams[f][0].toLowerCase().includes(q) || opisFam(f).toLowerCase().includes(q) || c.toLowerCase().includes(q)))
        .sort((a, b) => D.fams[a][0].localeCompare(D.fams[b][0]));
      if (!fs.length) return '';
      return `<section class="fx-cat${c === 'Klątwy' ? ' kl' : ''}"><div class="fx-cat-h"><b>${c === 'Klątwy' ? '☠ ' : ''}${esc(c)}</b></div><ul>${fs.map(f => {
        const n = licz.get(f) || 0, on = wybrane.has(f);
        return `<li class="${n || on ? '' : 'brak'}"><label><input type="checkbox" data-f="${f}" ${on ? 'checked' : ''} ${pelno && !on ? 'disabled' : ''}>
          ${esc(D.fams[f][0])} <small>${n}</small>${opis(f)}</label></li>`;
      }).join('')}</ul></section>`;
    }).join('') || '<p class="pusto-a">Nie ma takiego efektu dla tej postaci.</p>';
  }

  // ---------- szukanie ----------
  function zmiana(){
    zapisz();
    wyniki.clear();
    worker?.terminate(); worker = null;
    clearTimeout(timer);
    liczy = lista().length > 0;
    rysujWyniki();
    if (liczy) timer = setTimeout(szukaj, 200);
  }

  function szukaj(){
    const l = lista(), nr = new Map(l.map(([f], i) => [f, i])), podpisy = new Map();
    const relics = dozwolone().map(r => {
      const [, k, g] = relInfo(r), w = [], l2 = [], o = [];
      let a = 0;
      for (const e of r.eff) {
        if (!dlaPostaci(e, S.hero)) continue;
        const f = fam(e), i = nr.get(f);
        if (f == null) continue;
        if (i != null) { w.push(i); l2.push(WAGI.poziom(D.fams[f][0], poziom(e))); }
        else if (powtarzalny(f)) a += wartosc(e);
        else { const x = wartosc(e); if (x > 0) o.push([f, x]); else a += x; }
      }
      let c = 0; // klątwy spoza życzeń
      for (const e of r.curses) {
        const i = dlaPostaci(e, S.hero) ? nr.get(fam(e)) : null;
        if (i != null) { w.push(i); l2.push(1); }
        else { c++; a -= WAGI.klatwa(effText(e), D.heroes[S.hero]); }
      }
      const s = [...r.eff].sort().join() + '/' + [...r.curses].sort().join();
      if (!podpisy.has(s)) podpisy.set(s, podpisy.size);
      return {h:r.h, k, g, s:podpisy.get(s), w, l:l2, c, a, o};
    });
    ocenione = new Map(relics.map(r => [r.h, r]));
    // ten sam plik (z tym samym ?v=), który wczytała strona
    worker = new Worker(document.querySelector('script[src*="/uklad.js"]').src);
    worker.onmessage = e => {
      if (e.data.koniec) { liczy = false; worker.terminate(); worker = null; }
      else wyniki.set(e.data.id, e.data.buildy);
      rysujWyniki();
    };
    worker.onerror = () => { liczy = false; worker = null; el('a-stan').textContent = 'Nie udało się policzyć buildów. Odśwież stronę.'; };
    const [ile, kat, kl] = celZyczen();
    worker.postMessage({relics, ile, kat, kl, vessels:naczynia().map(v => ({id:v.id, s:v.s, d:v.d})), deep:S.deep});
  }

  // ---------- wyniki ----------
  // ile sztuk każdego życzenia daje build
  function spelnione(slots){
    const n = new Map();
    for (const h of slots) if (h != null) for (const e of dzialajace(byH.get(h))) n.set(fam(e), (n.get(fam(e)) || 0) + 1);
    return [...lista()].sort((a, b) => a[2] - b[2]).map(([f, n0, t]) => ({f, ile:n0 || 1, gora:n0 || Infinity, t, jest:Math.min(n0 || 1, n.get(f) || 0), razem:n.get(f) || 0}));
  }

  // ---------- kostka: podmiana jednej relikwii na podobną ----------
  // Podobna = pasuje do tego samego gniazda i ma te same życzenia co relikwia, którą ułożył algorytm.
  // Lista zaczyna się od oryginału, dalej od najlepszej oceny całego buildu; kolejne kliknięcia idą po niej w kółko.
  function podobne(v, b, j){
    b.kostka ??= {};
    if (b.kostka[j]) return b.kostka[j];
    const org = ocenione.get(b.slots[j]), k = j < 3 ? v.s[j] : v.d[j - 3], cel = Uklad.cel(...celZyczen());
    const zyczenia = new Set(org.w), widziane = new Set([org.k + '.' + org.s]), inne = [];
    for (const r of ocenione.values()) {
      if (r.g !== (j >= 3 ? 1 : 0) || (k !== GNIAZDO_DOWOLNE && r.k !== k) || b.slots.includes(r.h)) continue;
      if (![...zyczenia].every(i => r.w.includes(i))) continue;
      const id = r.k + '.' + r.s;
      if (widziane.has(id)) continue; // taka sama relikwia w drugiej sztuce
      widziane.add(id);
      inne.push({h:r.h, p:Uklad.ocena(b.slots.map((h, i) => i === j ? r : h != null ? ocenione.get(h) : null), cel)});
    }
    inne.sort((x, y) => y.p - x.p);
    return b.kostka[j] = {l:[org.h, ...inne.map(x => x.h)], i:0};
  }
  function rzuc(v, b, j, krok){
    const q = podobne(v, b, j), n = q.l.length;
    for (let i = (q.i + krok + n) % n; i !== q.i; i = (i + krok + n) % n) {
      if (b.slots.includes(q.l[i])) continue; // zajęta w innym gnieździe
      q.i = i; b.slots[j] = q.l[i];
      return;
    }
  }
  const KOSTKA = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><g fill="currentColor"><circle cx="8" cy="8" r="1.7"/><circle cx="16" cy="8" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="8" cy="16" r="1.7"/><circle cx="16" cy="16" r="1.7"/></g></svg>';
  function przyciskiKostki(v, b, j){
    const q = podobne(v, b, j), n = q.l.length, d = `data-v="${v.id}" data-j="${j}"`;
    if (n < 2) return '<span class="a-kostka"><button type="button" disabled title="Nie masz podobnej relikwii do tego gniazda" aria-label="Brak podobnych relikwii">' + KOSTKA + '</button></span>';
    return `<span class="a-kostka">${q.i ? `<button type="button" ${d} data-krok="-1" title="Poprzednia" aria-label="Poprzednia relikwia">↶</button><small>${q.i + 1}/${n}</small>` : ''}
      <button type="button" ${d} data-krok="1" title="Podmień na podobną (te same życzenia, ten sam kolor gniazda). Do wyboru: ${n - 1}" aria-label="Podmień na podobną relikwię">${KOSTKA}</button></span>`;
  }

  // „obow. 4/4 · pref. 2/3”; przy jednej używanej kategorii po prostu „6/6 życzeń”
  function skrot(zy){
    const kat = [0, 1, 2].map(t => zy.filter(x => x.t === t)), uz = kat.filter(x => x.length).length;
    const licz = k => k.filter(x => x.jest).length + '/' + k.length;
    if (uz < 2) return licz(zy) + ' życzeń';
    return kat.map((k, t) => k.length ? `<span class="${t === 0 && k.some(x => !x.jest) ? 'kl' : ''}">${KATEGORIE[t][2]} ${licz(k)}</span>` : '').filter(Boolean).join(' · ');
  }

  // ---------- podsumowanie buildu ----------
  // zwykła suma plusów, np. +4 i +4 → „+8”; bez plusów tylko liczba sztuk
  function suma(lv){
    const plus = lv.reduce((a, x) => a + x, 0);
    return plus ? ` <b>+${plus}</b>` : lv.length > 1 ? ` <b>×${lv.length}</b>` : '';
  }
  function podsumowanie(b, zy){
    const dziala = new Map(), nie = new Map(), kl = new Map(), dodaj = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    const moje = new Set(zy.map(x => x.f)), dodajEfekt = e => { const f = fam(e); if (!dziala.has(f)) dziala.set(f, []); dziala.get(f).push(poziom(e)); };
    for (const h of b.slots) {
      if (h == null) continue;
      const r = byH.get(h);
      for (const e of r.eff) {
        if (!dlaPostaci(e, S.hero) || fam(e) == null) dodaj(nie, effText(e));
        else dodajEfekt(e);
      }
      r.curses.forEach(e => moje.has(fam(e)) ? dodajEfekt(e) : dodaj(kl, effText(e)));
    }
    const razy = n => n > 1 ? ` <b>×${n}</b>` : '';
    const wiele = new Set(zy.map(x => x.t)).size > 1;
    return `<ul class="a-lista">${zy.map((x, i) => `${wiele && zy[i - 1]?.t !== x.t ? `<li class="a-kat">${KATEGORIE[x.t][0]}</li>` : ''}<li class="${x.jest === x.ile ? 'jest' : x.jest ? 'czesc' : 'brak'}">
        <span class="sr">${x.jest === x.ile ? 'spełnione:' : x.jest ? 'częściowo:' : 'brakuje:'}</span> ${klatwa(x.f) ? '☠ ' : ''}${esc(D.fams[x.f][0])}${x.ile > 1 && x.jest < x.ile ? ` <b>${x.jest}/${x.ile}</b>` : ''}${x.razem ? suma(dziala.get(x.f)) : ''}</li>`).join('')}
      ${wiele ? '<li class="a-kat">reszta efektów</li>' : ''}${[...dziala].filter(([f]) => !moje.has(f)).map(([f, lv]) => `<li class="inny">${esc(D.fams[f][0])}${suma(lv)}</li>`).join('')}
      ${[...nie].map(([t, n]) => `<li class="inny"><s>${esc(t)}</s>${razy(n)} <small>(nie działa)</small></li>`).join('')}
      ${[...kl].map(([t, n]) => `<li class="klatwa"><span class="sr">klątwa:</span> ${esc(t)}${razy(n)}</li>`).join('')}</ul>`;
  }

  // miejsce w trójce najlepszych ze wszystkich posiadanych naczyń: „naczynie:nr” → 1-3
  const miejsca = new Map();
  function policzNajlepsze(){
    miejsca.clear();
    if (liczy) return [];
    const widziane = new Set(), out = [];
    const wszystkie = naczynia().filter(ma).flatMap(v => (wyniki.get(v.id) || []).map((b, i) => ({v, b, i})));
    for (const x of wszystkie.sort((a, b) => b.b.p - a.b.p)) {
      x.b.id ??= x.b.slots.filter(h => h != null).sort().join(); // ten sam zestaw relikwii może pasować do kilku naczyń
      if (widziane.has(x.b.id)) continue;
      widziane.add(x.b.id);
      out.push(x);
      miejsca.set(x.v.id + ':' + x.i, out.length);
      if (out.length === 3) break;
    }
    return out;
  }
  const zmieniony = b => Object.values(b.kostka || {}).some(q => q.i);

  function kartaBuildu(v, b, i, ogolny){
    const zy = spelnione(b.slots), moje = new Set(zy.map(x => x.f));
    // klątwy, których nie ma w życzeniach, i sztuki ponad życzenie
    const klatwy = b.slots.reduce((s, h) => s + (h != null ? byH.get(h).curses.length : 0), 0) - zy.reduce((s, x) => s + (klatwa(x.f) ? Math.min(x.razem, x.gora) : 0), 0);
    const gn = (S.deep ? [0, 1, 2, 3, 4, 5] : [0, 1, 2]).map(j => {
      const h = b.slots[j], k = j < 3 ? v.s[j] : v.d[j - 3], dot = `<i class="dot s${k}${j >= 3 ? ' deep' : ''}"></i>`;
      const linia = j === 3 ? '<li class="row-label">Deep of Night</li>' : '';
      if (h == null) return `${linia}<li class="a-rel wolne">${dot}<span>wolne gniazdo</span></li>`;
      const r = byH.get(h);
      return `${linia}<li class="a-rel c-${KOLORY[relInfo(r)[1]].c}">${dot}<div><span class="a-rel-h"><b>${esc(relInfo(r)[0])}</b>${przyciskiKostki(v, b, j)}</span>
        <ul class="effs">${r.eff.map(e => `<li class="${!dlaPostaci(e, S.hero) ? 'nie-dziala' : moje.has(fam(e)) ? 'traf' : ''}">${esc(effText(e))}</li>`).join('')}
        ${r.curses.map(e => `<li class="curse${moje.has(fam(e)) ? ' traf' : ''}">${esc(effText(e))}</li>`).join('')}</ul></div></li>`;
    }).join('');
    const m = miejsca.get(v.id + ':' + i);
    return `<article class="a-build${m ? ' naj' : ''}" data-v="${v.id}" data-b="${i}">
      ${m ? `<div class="a-naj">★ najlepszy ogólnie: nr ${m}${zmieniony(b) ? ' <small>(zmieniony kostką)</small>' : ''}</div>` : ''}
      <header><b>${ogolny ? esc(v.n) : `${i + 1}. build`}</b><span class="a-wynik">${skrot(zy)}${klatwy ? ` · <span class="kl" title="Niechciane klątwy">☠ ${klatwy}</span>` : ''}</span></header>
      ${podsumowanie(b, zy)}
      <ul class="a-rels">${gn}</ul>
      <button type="button" class="btn ghost" data-v="${v.id}" data-i="${i}">otwórz w kreatorze</button>
    </article>`;
  }

  function rysujWyniki(){
    const l = lista(), vs = naczynia();
    el('a-stan').textContent = !l.length ? '' : liczy ? `Szukam buildów… ${wyniki.size} z ${vs.length} naczyń` : '';
    // najpierw posiadane, w nich od najlepszego wyniku
    const gotowe = vs.filter(v => wyniki.has(v.id)).sort((a, b) => (ma(b) - ma(a)) || ((wyniki.get(b.id)[0]?.p || 0) - (wyniki.get(a.id)[0]?.p || 0)) || a.n.localeCompare(b.n));
    const telefon = matchMedia('(max-width:820px)').matches;
    const naj = policzNajlepsze();
    el('a-wyniki').innerHTML = (naj.length ? `<section class="a-top"><h3>★ 3 najlepsze ogólnie <small>ze wszystkich naczyń, które masz</small></h3>
        <div class="a-buildy">${naj.map(x => kartaBuildu(x.v, x.b, x.i, true)).join('')}</div></section>` : '') + gotowe.map((v, i) => {
      const b = wyniki.get(v.id), m = ma(v);
      const gw = b.map((_, j) => miejsca.get(v.id + ':' + j)).filter(Boolean).sort();
      const open = otwarte.get(v.id) ?? (!telefon || i === 0);
      return `<details class="a-naczynie${m ? '' : ' nie-mam'}" data-v="${v.id}" ${open ? 'open' : ''}>
        <summary><span class="dots">${v.s.map(s => `<i class="dot s${s}"></i>`).join('')}${S.deep ? `<span class="sep"></span>${v.d.map(s => `<i class="dot s${s} deep"></i>`).join('')}` : ''}</span>
          <b>${esc(v.n)}</b>${m ? '' : '<span class="tag nie">nie masz</span>'}<small>${b.length ? `najlepszy: ${skrot(spelnione(b[0].slots))}` : 'brak buildów'}</small>${gw.length ? `<span class="a-gw">★ nr ${gw.join(', ')} ogólnie</span>` : ''}</summary>
        ${b.length ? `<div class="a-buildy">${b.map((x, j) => kartaBuildu(v, x, j)).join('')}</div>`
                   : '<p class="pusto-a">Żadna Twoja relikwia pasująca do tego naczynia nie ma wybranych efektów.</p>'}
      </details>`;
    }).join('');
  }

  // ---------- zdarzenia ----------
  function bind(){
    el('a-postacie').addEventListener('click', e => {
      const b = e.target.closest('button[data-k]');
      if (!b) return;
      S.hero = +b.dataset.k; otwarte.clear();
      rysujWybor(); zmiana();
    });
    el('a-efekty').addEventListener('change', e => {
      if (e.target.dataset.f == null) return;
      const f = +e.target.dataset.f, l = lista(), i = l.findIndex(x => x[0] === f), bylo = l.length;
      if (i >= 0) l.splice(i, 1); else if (l.length < MAX) l.push([f, domyslnie(f), S.tor]);
      rysujZyczenia();
      if (bylo >= MAX || l.length >= MAX || (S.bezKlatw && klatwa(f))) { // blokada przy limicie, inne liczby przy „bez innych klątw”
        rysujEfekty();
        el('a-efekty').querySelector(`[data-f="${f}"]`)?.focus({preventScroll:true});
      }
      zmiana();
    });
    el('a-zyczenia').addEventListener('click', e => {
      const tor = e.target.closest('[data-tor]'), kat = e.target.closest('[data-kat]');
      if (tor) { S.tor = +tor.dataset.tor; zapisz(); rysujZyczenia(); return; }
      if (kat) { przenies(+kat.dataset.kat, +kat.dataset.do); return; }
      const u = e.target.closest('[data-usun]'), l = lista();
      if (u) { S.zycz[S.hero] = l.filter(y => y[0] !== +u.dataset.usun); rysujZyczenia(); rysujEfekty(); }
      else return;
      zmiana();
    });
    el('a-zyczenia').addEventListener('change', e => {
      const x = lista().find(y => y[0] === +e.target.dataset.ile);
      if (x) { x[1] = +e.target.value; zmiana(); }
    });
    // przeciąganie między kategoriami (myszą; na telefonie są strzałki)
    const zy = el('a-zyczenia');
    let ciagniete = null;
    const podswietl = t => zy.querySelectorAll('.a-tor').forEach(x => x.classList.toggle('cel', x === t));
    zy.addEventListener('dragstart', e => {
      const z = e.target.closest?.('.a-zycz');
      if (!z) return;
      ciagniete = +z.dataset.f;
      e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', z.dataset.f);
    });
    zy.addEventListener('dragover', e => { const t = e.target.closest('.a-tor'); if (ciagniete != null && t) { e.preventDefault(); podswietl(t); } });
    zy.addEventListener('drop', e => { const t = e.target.closest('.a-tor'); if (ciagniete != null && t) { e.preventDefault(); przenies(ciagniete, +t.dataset.t); } });
    zy.addEventListener('dragend', () => { ciagniete = null; podswietl(null); });
    el('a-wyczysc').addEventListener('click', () => { S.zycz[S.hero] = []; rysujZyczenia(); rysujEfekty(); zmiana(); });
    el('a-szukaj').addEventListener('input', e => { S.q = e.target.value; rysujEfekty(); });
    for (const [id, k] of [['a-deep', 'deep'], ['a-bezklatw', 'bezKlatw'], ['a-wszystkie', 'wszystkie']])
      el(id).addEventListener('change', e => { S[k] = e.target.checked; rysujEfekty(); zmiana(); });
    el('a-wyniki').addEventListener('click', e => {
      const s = e.target.closest('summary');
      if (s) { const d = s.parentElement; otwarte.set(+d.dataset.v, !d.open); return; }
      const k = e.target.closest('button[data-krok]');
      if (k) {
        const karta = k.closest('.a-build'), i = +karta.dataset.b, v = D.vessels.find(x => x.id === +k.dataset.v), bu = wyniki.get(v.id)[i];
        rzuc(v, bu, +k.dataset.j, +k.dataset.krok);
        // ta sama karta może być też w sekcji „najlepsze ogólnie”: odśwież obie
        const wTop = !!karta.closest('.a-top'), sel = `.a-build[data-v="${v.id}"][data-b="${i}"]`;
        el('a-wyniki').querySelectorAll(sel).forEach(x => { x.outerHTML = kartaBuildu(v, bu, i, !!x.closest('.a-top')); });
        // fokus wraca na tę samą kostkę
        const nowa = el('a-wyniki').querySelector((wTop ? '.a-top ' : '.a-naczynie ') + sel);
        (nowa.querySelector(`[data-j="${k.dataset.j}"][data-krok="${k.dataset.krok}"]`) || nowa.querySelector(`[data-j="${k.dataset.j}"]`))?.focus({preventScroll:true});
        return;
      }
      const b = e.target.closest('button[data-i]');
      if (b) zaladuj(S.hero, +b.dataset.v, wyniki.get(+b.dataset.v)[+b.dataset.i].slots);
    });
  }

  let podpiete = false, wczytana = null; // wczytana: wersja gry, której życzenia są w S
  function start(){
    if (wczytana !== W) {
      wczytana = W;
      Object.assign(S, PUSTE()); otwarte.clear();
      try {
        const z = JSON.parse(localStorage.getItem(LS()) || '{}');
        for (const k of ['hero', 'tor', 'zycz', 'deep', 'bezKlatw', 'wszystkie']) if (z[k] != null) S[k] = z[k];
        const nr = new Map(D.fams.map((x, f) => [x.join('|'), f]));
        for (const k in S.zycz) S.zycz[k] = S.zycz[k].map(([f, ...x]) => [z.ver === 3 ? nr.get(f) : f, ...x]).filter(([f]) => D.fams[f]).map(([f, n, t]) =>
          [f, WAGI.nieSumuje(...D.fams[f]) ? 1 : (z.ver || 1) < 2 && n === 1 ? domyslnie(f) : n, t ?? 0]); // dane gry mogły się zmienić; starsze zapisy nie mają kategorii ani „max”
      } catch { /* uszkodzony zapis: zaczynamy od zera */ }
    }
    if (!podpiete) { podpiete = true; bind(); }
    rysujWybor();
    zmiana();
  }
  function stop(){ clearTimeout(timer); worker?.terminate(); worker = null; liczy = false; wyniki.clear(); }
  function zapomnij(){
    stop();
    S.zycz = {};
    localStorage.removeItem(LS());
  }
  return {start, stop, zapomnij};
})();
