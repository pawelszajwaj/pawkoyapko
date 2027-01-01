// /nightreign/ (relikwie i buildy): kolekcja relikwii z zapisu gry + kreator buildów.
// Zapis czyta sl2.js (tylko odczyt, w przeglądarce). Kolekcja i buildy są pamiętane w localStorage tej przeglądarki.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KOLORY = [{n:'czerwona', c:'red'}, {n:'niebieska', c:'blue'}, {n:'żółta', c:'yellow'}, {n:'zielona', c:'green'}];
const GNIAZDO_DOWOLNE = 4;
// Wersje gry: mod Daybreak ma własne relikwie i efekty (część pod starymi ID), więc ma osobne dane, kolekcję, buildy i życzenia.
const WERSJE = {
  gra:{n:'oryginalna gra', plik:'dane.json', ls:''},
  daybreak:{n:'mod Daybreak', plik:'dane-daybreak.json', ls:'-daybreak'},
};
let W = localStorage.getItem('nr-wersja') in WERSJE ? localStorage.getItem('nr-wersja') : 'gra';
const klucz = k => k + WERSJE[W].ls; // klucz localStorage dla wybranej wersji

let D = null;        // dane wybranej wersji: heroes, relics, effects, vessels (Daybreak ma też opisy efektów)
let K = null;        // kolekcja: {name, relics:[{h,id,eff,curses}], vessels:[goodsId]}
let byH = new Map(); // handle → relikwia
const F = {klatwy:'', sort:'', szukaj:''}; // kolor, typ i rozmiar są w panelu filtrów (EF.S.attr)
const ROZMIARY = ['Grand', 'Polished', 'Delicate', 'Unique'];
let pokazane = 120;
const B = {hero:0, g:null, slots:Array(6).fill(null), aktywne:null}; // build: postać (0-9), naczynie (ID z AntiqueStandParam), 3 zwykłe + 3 głębokie

// ---------- pomocnicze ----------
const relInfo = r => D.relics[r.id];                 // [nazwa, kolor, głęboka]
const effText = e => D.effects[e]?.[0] ?? `#${e}`;
const rozmiar = n => ['Grand', 'Polished', 'Delicate'].find(s => n.includes(s)) || 'Unique';
const opisEf = e => opisFam(D.effects[e]?.[3]);
const opisFam = f => (D.opisy?.[f] || []).map(o => o[1] + (o[2] ? '\n' + o[2] : '')).join('\n');
const tekstRel = r => (relInfo(r)[0] + ' ' + r.eff.map(effText).join(' ') + ' ' + r.curses.map(effText).join(' ')).toLowerCase();
// efekt dotyczy postaci k, jeśli ma ją w masce; maska 0 traktujemy jak „każda”
const dlaPostaci = (e, k) => { const m = D.effects[e]?.[1] ?? 0; return !m || m === 1023 || (m >> k & 1); };
const tylkoDla = e => { const m = D.effects[e]?.[1] ?? 0; if (!m || m === 1023) return null; return D.heroes.filter((_, k) => m >> k & 1); };

function kartaRel(r, opts = {}){
  const [nazwa, kolor, gleboka] = relInfo(r);
  const hero = opts.hero;
  return `<li class="relic c-${KOLORY[kolor].c}${opts.cls ? ' ' + opts.cls : ''}" data-h="${r.h}">
    <span class="gem" aria-hidden="true"></span>
    <div class="r-head"><b>${esc(nazwa)}</b>
      <span class="tags">${opts.wBuildzie ? '<span class="tag w-b">w buildzie</span>' : ''}<span class="tag">${rozmiar(nazwa)}</span>${gleboka ? '<span class="tag deep" title="Deep of Night">Deep</span>' : ''}</span></div>
    <ul class="effs">${r.eff.map(e => `<li class="${hero != null && !dlaPostaci(e, hero) ? 'nie-dziala' : ''}" title="${esc(opisEf(e))}">${esc(effText(e))}</li>`).join('')}
      ${r.curses.map(e => `<li class="curse" title="${esc(opisEf(e))}">${esc(effText(e))}</li>`).join('')}</ul>
  </li>`;
}

// ---------- wersja gry ----------
const pobrane = {};
const dane = w => pobrane[w] ??= fetch('/nightreign/relikwie/' + WERSJE[w].plik, {cache:'no-cache'}).then(r => { if (!r.ok) throw new Error('brak danych gry'); return r.json(); })
  .catch(e => { delete pobrane[w]; throw e; });

function rysujWersje(){
  $('wersja').innerHTML = Object.entries(WERSJE).map(([w, x]) => `<button data-w="${w}" aria-pressed="${w === W}">${x.n}</button>`).join('');
  $('wersja-opis').textContent = D.mod ? `Dane: ${D.mod}. Opisy efektów pochodzą z arkusza autorów moda.` : '';
  $('plik-nazwa').textContent = W === 'daybreak' ? 'NR0000.db2' : 'NR0000.sl2';
  $('plik-sciezka').textContent = `%APPDATA%\\Nightreign\\<numer Steam>\\${W === 'daybreak' ? 'NR0000.db2' : 'NR0000.sl2'}`;
}
// przełącza dane i pokazuje kolekcję tej wersji (podaną albo zapamiętaną), a gdy jej nie ma, pole na plik
async function ustawWersje(w, kolekcja = null){
  const nowe = await dane(w);
  if (w !== W || !D) { B.g = null; B.slots.fill(null); B.aktywne = null; EF.clear(); }
  AUTO.stop();
  W = w; D = nowe;
  try { localStorage.setItem('nr-wersja', w); } catch { /* działa bez pamiętania */ }
  EF.init(D); WAGI.ustaw(D);
  rysujWersje();
  K = kolekcja;
  if (!K) { try { K = JSON.parse(localStorage.getItem(klucz('nr-kolekcja'))); } catch { localStorage.removeItem(klucz('nr-kolekcja')); } }
  $('err').hidden = true;
  if (K) start(); else { $('app').hidden = true; $('drop').hidden = false; }
}
// Zapis z Daybreaka poznajemy po rozszerzeniu .db2 albo po relikwiach i efektach, których nie ma w oryginalnej grze
const zDaybreaka = (k, nazwa, gra) => /\.db2(\.|$)/i.test(nazwa) || k.relics.some(r => !(r.id in gra.relics) || [...r.eff, ...r.curses].some(e => !(e in gra.effects)));

// ---------- wczytywanie ----------
async function wczytaj(file){
  $('err').hidden = true;
  try {
    // dane Daybreaka zawierają wszystkie relikwie i naczynia z oryginalnej gry, więc odczytają każdy zapis
    const [gra, mod] = await Promise.all([dane('gra'), dane('daybreak')]);
    const k = await NRSave.read(await file.arrayBuffer(), mod), w = zDaybreaka(k, file.name, gra) ? 'daybreak' : 'gra';
    if (!k.relics.length) throw new Error('W zapisie nie ma żadnych relikwii.');
    try { localStorage.setItem('nr-kolekcja' + WERSJE[w].ls, JSON.stringify({...k, at:new Date().toISOString()})); } catch { /* za mało miejsca: trudno, działa bez pamiętania */ }
    await ustawWersje(w, k);
  } catch (e) {
    $('err').hidden = false;
    $('err').textContent = 'Nie udało się odczytać pliku: ' + e.message;
  }
}

function start(){
  byH = new Map(K.relics.map(r => [r.h, r]));
  $('drop').hidden = true;
  $('app').hidden = false;
  rysujBuild(); EF.chips($('fx-aktywne'));
  $('profil').innerHTML = `<b>${esc(K.name)}</b> · ${K.relics.length} relikwii · ${K.vessels.length} naczyń`;
  EF.policz(K.relics);
  EF.render($('fx-lista'));
  rysujKolekcje();
  rysujPostacie();
  rysujNaczynia();
  rysujZapisane();
  rysujZGry();
  AUTO.start();
}

// ---------- kolekcja ----------
// zwraca relikwie po filtrach, posortowane; hits = ile zaznaczonych grup efektów trafia relikwia
function filtruj(){
  const q = F.szukaj.trim().toLowerCase();
  const out = [];
  const g = wybraneGniazdo(), zajete = new Set(B.slots.filter((h, j) => h != null && (!g || j !== g.i)));
  for (const r of K.relics) {
    const [nazwa, kolor, gl] = relInfo(r);
    if (g && (gl !== g.gleboka || !(g.kolor === GNIAZDO_DOWOLNE || kolor === g.kolor) || zajete.has(r.h))) continue;
    const A = EF.S.attr;
    if (A.kolor.size && !A.kolor.has(String(kolor))) continue;
    if (A.typ.size && !A.typ.has(String(gl))) continue;
    if (A.rozmiar.size && !A.rozmiar.has(rozmiar(nazwa))) continue;
    if (F.klatwy === 'bez' && r.curses.length) continue;
    if (F.klatwy === 'z' && !r.curses.length) continue;
    if (q && !tekstRel(r).includes(q)) continue;
    const hits = EF.trafia(r);
    if (hits < 0) continue;
    out.push({r, hits});
  }
  const ROZ = n => ROZMIARY.indexOf(rozmiar(n));
  const cmp = {
    hit:(a, b) => b.hits - a.hits,
    kolor:(a, b) => relInfo(a.r)[1] - relInfo(b.r)[1],
    rozmiar:(a, b) => ROZ(relInfo(a.r)[0]) - ROZ(relInfo(b.r)[0]),
    nazwa:(a, b) => relInfo(a.r)[0].localeCompare(relInfo(b.r)[0]),
  }[F.sort];
  if (cmp) out.sort(cmp);
  else if (g) { // przy wybranym gnieździe najpierw relikwie z efektami dla tej postaci
    const dla = r => r.eff.filter(e => tylkoDla(e)?.includes(D.heroes[B.hero])).length;
    out.sort((a, b) => dla(b.r) - dla(a.r));
  }
  return out.map(x => x.r);
}

function poZmianieEfektow(){
  EF.render($('fx-lista'));
  EF.chips($('fx-aktywne'));
  const n = EF.ileFiltrow();
  $('fx-otworz').textContent = `filtry${n ? ` (${n})` : ''} ${$('fx').hidden ? '▾' : '▴'}`;
  pokazane = 120; rysujKolekcje();
}

function rysujKolekcje(){
  const lista = filtruj();
  $('count').textContent = `${lista.length} z ${K.relics.length}`;
  const wB = new Set(B.slots.filter(h => h != null));
  $('lista').innerHTML = lista.slice(0, pokazane).map(r => kartaRel(r, wB.has(r.h) ? {cls:'w-buildzie', wBuildzie:true} : {})).join('');
  $('wiecej').hidden = lista.length <= pokazane;
}

// ---------- kreator ----------
function rysujPostacie(){
  $('postacie').innerHTML = D.heroes.map((h, k) => `<button data-k="${k}" aria-pressed="${B.hero === k}">${h}</button>`).join('');
}

function rysujNaczynia(){
  const mamG = new Set(K.vessels), ma = v => mamG.has(v.g) || v.start === 1; // podstawowe urny ma każdy
  const list = D.vessels.filter(v => v.h === B.hero + 1 || v.h === 11)
    .sort((a, b) => (ma(b) - ma(a)) || a.n.localeCompare(b.n));
  $('naczynia').innerHTML = list.map(v => `
    <button class="vessel-btn ${ma(v) ? '' : 'nie-mam'}" data-g="${v.id}" aria-pressed="${B.g === v.id}" title="${ma(v) ? '' : 'Nie masz tego naczynia'}">
      <span class="dots">${v.s.map(s => `<i class="dot s${s}"></i>`).join('')}<span class="sep"></span>${v.d.map(s => `<i class="dot s${s} deep"></i>`).join('')}</span>
      <span>${esc(v.n)}</span>${ma(v) ? '' : '<small>nie masz</small>'}
    </button>`).join('');
}

const naczynie = () => D.vessels.find(v => v.id === B.g);

function rysujBuild(){
  if (!$('kol-hint').classList.contains('zle')) domyslnaPodpowiedz();
  const v = naczynie();
  $('build').hidden = !v;
  if (!v) return;
  $('v-nazwa').textContent = v.n;
  const gniazdo = (kolor, i) => {
    const h = B.slots[i], r = h != null ? byH.get(h) : null;
    const label = kolor === GNIAZDO_DOWOLNE ? 'dowolny kolor' : ['czerwone', 'niebieskie', 'żółte', 'zielone'][kolor];
    return `<button class="socket s${kolor}${i >= 3 ? ' deep' : ''}${r ? ' full' : ''}${B.aktywne === i ? ' active' : ''}" data-i="${i}"
      title="${r ? 'Kliknij, żeby podmienić relikwię na inną z kolekcji' : 'Kliknij, a potem wybierz relikwię z kolekcji poniżej'}">
      ${r ? '<span class="wyjmij" data-wyjmij="' + i + '" title="Wyjmij relikwię">✕ wyjmij</span>' : ''}
      ${r ? `<b>${esc(relInfo(r)[0])}</b><ul class="effs">${r.eff.map(e => `<li class="${dlaPostaci(e, B.hero) ? '' : 'nie-dziala'}">${esc(effText(e))}</li>`).join('')}${r.curses.map(e => `<li class="curse">${esc(effText(e))}</li>`).join('')}</ul>`
          : `<span class="empty">+ ${label}${i >= 3 ? ', głęboka' : ''}</span>`}
    </button>`;
  };
  $('g-zwykle').innerHTML = v.s.map((k, i) => gniazdo(k, i)).join('');
  $('g-glebokie').innerHTML = v.d.map((k, i) => gniazdo(k, i + 3)).join('');
  rysujPodsumowanie();
  odswiezWBuildzie();
}

// zaznacza w kolekcji relikwie, które są teraz w buildzie (bez przerysowywania całej listy)
function odswiezWBuildzie(){
  const wB = new Set(B.slots.filter(h => h != null));
  document.querySelectorAll('#lista .relic').forEach(li => {
    const on = wB.has(+li.dataset.h);
    if (on === li.classList.contains('w-buildzie')) return;
    li.classList.toggle('w-buildzie', on);
    const tags = li.querySelector('.tags');
    if (on) tags.insertAdjacentHTML('afterbegin', '<span class="tag w-b">w buildzie</span>');
    else tags.querySelector('.w-b')?.remove();
  });
}

function rysujPodsumowanie(){
  const efekty = new Map(), klatwy = new Map();
  for (const h of B.slots) {
    const r = h != null ? byH.get(h) : null;
    if (!r) continue;
    r.eff.forEach(e => efekty.set(e, (efekty.get(e) || 0) + 1));
    r.curses.forEach(e => klatwy.set(e, (klatwy.get(e) || 0) + 1));
  }
  const li = (m, cls) => [...m].map(([e, n]) => {
    const zla = !dlaPostaci(e, B.hero);
    return `<li class="${cls}${zla ? ' nie-dziala' : ''}">${esc(effText(e))}${n > 1 ? ` <b class="x">×${n}</b>` : ''}${zla ? ' <small>(nie działa na ' + esc(D.heroes[B.hero]) + ')</small>' : ''}</li>`;
  }).join('');
  $('s-efekty').innerHTML = li(efekty, '') || '<li class="pusto">Włóż relikwie do gniazd.</li>';
  $('s-klatwy').innerHTML = li(klatwy, 'curse');
  $('s-klatwy-h').hidden = !klatwy.size;
}

// wybrane (podświetlone) gniazdo: {i, kolor, gleboka} albo null
function wybraneGniazdo(){
  const v = naczynie(), i = B.aktywne;
  if (!v || i == null) return null;
  return {i, kolor:i < 3 ? v.s[i] : v.d[i - 3], gleboka:i >= 3 ? 1 : 0};
}
function wybierzGniazdo(i){
  B.aktywne = i;
  rysujBuild(); pokazane = 120; rysujKolekcje();
  if (i != null) $('kolekcja').scrollIntoView({behavior:'smooth', block:'start'});
}

// ---------- zapisane buildy ----------
const buildy = () => JSON.parse(localStorage.getItem(klucz('nr-buildy')) || '[]');
function rysujZapisane(){
  const lista = buildy().filter(b => b.profil === K.name);
  $('ile-buildy').textContent = lista.length ? `(${lista.length})` : '';
  $('zapisane').innerHTML = lista.map((b, i) => {
    const v = D.vessels.find(x => x.id === b.g);
    return `<li><button class="link" data-wczytaj="${b.id}"><b>${esc(b.nazwa)}</b> · ${esc(D.heroes[b.hero])} · ${esc(v?.n || '?')}</button>
      <button class="link del" data-usun="${b.id}" title="Usuń build">✕</button></li>`;
  }).join('') || '<li class="pusto">Jeszcze nic. Ułóż build i kliknij „zapisz build”.</li>';
}

// ---------- zdarzenia ----------
$('wersja').addEventListener('click', e => {
  const b = e.target.closest('button[data-w]');
  if (b && b.dataset.w !== W) ustawWersje(b.dataset.w).catch(() => podpowiedz('Nie udało się pobrać danych tej wersji gry. Spróbuj jeszcze raz.', true));
});
$('plik').addEventListener('change', e => e.target.files[0] && wczytaj(e.target.files[0]));
$('plik2').addEventListener('change', e => { if (e.target.files[0]) { $('app').hidden = true; $('drop').hidden = false; wczytaj(e.target.files[0]); } e.target.value = ''; });
['dragover', 'dragenter'].forEach(t => $('drop').addEventListener(t, e => { e.preventDefault(); $('drop').classList.add('over'); }));
['dragleave', 'drop'].forEach(t => $('drop').addEventListener(t, () => $('drop').classList.remove('over')));
$('drop').addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) wczytaj(f); });

$('zapomnij').addEventListener('click', () => {
  if (!confirm(`Usunąć wczytaną kolekcję, zapisane buildy i życzenia (${WERSJE[W].n}) z tej przeglądarki? Plik gry pozostaje nietknięty.`)) return;
  localStorage.removeItem(klucz('nr-kolekcja')); localStorage.removeItem(klucz('nr-buildy')); AUTO.zapomnij();
  K = null; $('app').hidden = true; $('drop').hidden = false;
});

// klik w relikwię w kolekcji: trafia do wybranego gniazda (najpierw kliknij gniazdo w kreatorze)
$('lista').addEventListener('click', e => {
  const li = e.target.closest('.relic');
  if (!li) return;
  const g = wybraneGniazdo();
  if (!g) return podpowiedz(naczynie() ? 'Najpierw kliknij gniazdo w kreatorze.' : 'Najpierw wybierz postać, naczynie i kliknij gniazdo.', true);
  const r = byH.get(+li.dataset.h);
  B.slots[g.i] = r.h;
  B.aktywne = null;
  rysujBuild(); pokazane = 120; rysujKolekcje();
  podpowiedz(`Włożono „${relInfo(r)[0]}” do gniazda ${g.gleboka ? 'głębokiego' : 'zwykłego'} nr ${g.i % 3 + 1}.`);
  $('kreator').scrollIntoView({behavior:'smooth', block:'start'});
});
addEventListener('keydown', e => { if (e.key === 'Escape' && B.aktywne != null) wybierzGniazdo(null); });

let podpTimer = null;
function podpowiedz(t, zle){
  const el = $('kol-hint');
  el.textContent = t; el.classList.toggle('zle', !!zle);
  clearTimeout(podpTimer);
  podpTimer = setTimeout(domyslnaPodpowiedz, 3500);
}
function domyslnaPodpowiedz(){
  const g = wybraneGniazdo(), el = $('kol-hint');
  el.classList.remove('zle');
  el.textContent = g ? (B.slots[g.i] != null
      ? `podmień relikwię w ${g.gleboka ? 'głębokim' : 'zwykłym'} gnieździe nr ${g.i % 3 + 1} (Esc = anuluj)`
      : `wybierz relikwię do ${g.gleboka ? 'głębokiego' : 'zwykłego'} gniazda nr ${g.i % 3 + 1} (Esc = anuluj)`)
    : naczynie() ? 'kliknij gniazdo w kreatorze, a potem relikwię tutaj' : '';
}

$('f-klatwy').addEventListener('change', e => { F.klatwy = e.target.value; pokazane = 120; rysujKolekcje(); });
$('f-sort').addEventListener('change', e => { F.sort = e.target.value; pokazane = 120; rysujKolekcje(); });

// panel efektów
$('fx-otworz').addEventListener('click', () => {
  $('fx').hidden = !$('fx').hidden;
  $('fx-otworz').setAttribute('aria-expanded', String(!$('fx').hidden));
  poZmianieEfektow();
});
EF.bind($('fx-lista'), poZmianieEfektow);
$('fx-szukaj').addEventListener('input', e => { EF.S.q = e.target.value; EF.render($('fx-lista')); });
$('fx-tryb').addEventListener('click', e => {
  const b = e.target.closest('button[data-m]');
  if (!b) return;
  EF.S.mode = b.dataset.m;
  $('fx-tryb').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  poZmianieEfektow();
});
$('fx-wyczysc').addEventListener('click', () => { EF.clear(); poZmianieEfektow(); });
$('fx-aktywne').addEventListener('click', e => {
  const b = e.target.closest('[data-del]');
  if (b) { EF.remove(b.dataset.del); poZmianieEfektow(); }
});
$('f-szukaj').addEventListener('input', e => { F.szukaj = e.target.value; pokazane = 120; rysujKolekcje(); });
$('wiecej').addEventListener('click', () => { pokazane += 240; rysujKolekcje(); });

// kreator
$('postacie').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]');
  if (!b) return;
  B.hero = +b.dataset.k; B.g = null; B.slots.fill(null); B.aktywne = null;
  rysujPostacie(); rysujNaczynia(); rysujBuild();
});
$('naczynia').addEventListener('click', e => {
  const b = e.target.closest('button[data-g]');
  if (!b) return;
  const nowe = D.vessels.find(v => v.id === +b.dataset.g);
  // relikwie, które pasują też do nowego naczynia, zostają na swoich miejscach
  B.slots = B.slots.map((h, i) => {
    if (h == null) return null;
    const k = i < 3 ? nowe.s[i] : nowe.d[i - 3];
    return k === GNIAZDO_DOWOLNE || relInfo(byH.get(h))[1] === k ? h : null;
  });
  B.g = nowe.id; B.aktywne = null;
  $('kol-hint').classList.remove('zle'); // stary komunikat „wybierz naczynie” przestaje być aktualny
  rysujNaczynia(); rysujBuild();
});
document.querySelector('.vessel').addEventListener('click', e => {
  const w = e.target.closest('[data-wyjmij]');
  if (w) { B.slots[+w.dataset.wyjmij] = null; B.aktywne = null; rysujBuild(); rysujKolekcje(); return; } // tylko „✕ wyjmij” wyjmuje
  const s = e.target.closest('.socket');
  if (!s) return;
  const i = +s.dataset.i;
  wybierzGniazdo(B.aktywne === i ? null : i); // puste: wybór, pełne: podmiana; drugi klik = anuluj
});
$('b-wyczysc').addEventListener('click', () => { B.slots.fill(null); B.aktywne = null; rysujBuild(); rysujKolekcje(); });
$('b-zapisz').addEventListener('click', () => {
  if (!B.slots.some(h => h != null)) return alert('Build jest pusty.');
  const nazwa = $('b-nazwa').value.trim() || `${D.heroes[B.hero]} · ${naczynie().n}`;
  const lista = buildy();
  lista.push({id:Date.now(), profil:K.name, nazwa, hero:B.hero, g:B.g, slots:[...B.slots]});
  localStorage.setItem(klucz('nr-buildy'), JSON.stringify(lista));
  $('b-nazwa').value = '';
  rysujZapisane();
});
$('zapisane').addEventListener('click', e => {
  const w = e.target.closest('[data-wczytaj]'), u = e.target.closest('[data-usun]');
  if (u) { localStorage.setItem(klucz('nr-buildy'), JSON.stringify(buildy().filter(b => b.id !== +u.dataset.usun))); rysujZapisane(); return; }
  if (!w) return;
  const b = buildy().find(x => x.id === +w.dataset.wczytaj);
  if (b) zaladuj(b.hero, b.g, b.slots);
});

function zaladuj(hero, stand, slots){
  B.hero = hero; B.g = stand; B.aktywne = null;
  B.slots = slots.map(h => (h != null && byH.has(h)) ? h : null); // relikwia mogła zostać sprzedana
  rysujPostacie(); rysujNaczynia(); rysujBuild();
  $('build').scrollIntoView({behavior:'smooth', block:'start'});
}

// ---------- z gry: presety i zestawy zapamiętane w naczyniach ----------
function rysujZGry(){
  const vn = id => D.vessels.find(v => v.id === id)?.n || '?';
  const ile = sl => sl.filter(h => h != null).length;
  const pr = K.presets || [], lo = K.loadouts || [];
  $('box-presety').hidden = !pr.length; $('ile-presety').textContent = `(${pr.length})`;
  $('box-naczynia').hidden = !lo.length; $('ile-naczynia').textContent = `(${lo.length})`;
  $('z-presety').innerHTML = pr.map((p, i) => `<li><button class="link" data-preset="${i}"><b>${esc(p.name)}</b> · ${esc(D.heroes[p.hero - 1] || 'każda postać')} · ${esc(vn(p.stand))}</button>
    <small>${new Date(p.at).toLocaleDateString('pl-PL')} · ${ile(p.slots)}/6</small></li>`).join('') || '<li class="pusto">Brak presetów w zapisie.</li>';
  $('z-naczynia').innerHTML = lo.map((l, i) => `<li><button class="link" data-loadout="${i}">${esc(D.heroes[l.hero - 1])} · ${esc(vn(l.stand))}</button>
    <small>${ile(l.slots)}/6</small></li>`).join('') || '<li class="pusto">Brak.</li>';
}
$('listy').addEventListener('click', e => {
  const p = e.target.closest('[data-preset]'), l = e.target.closest('[data-loadout]');
  const x = p ? K.presets[+p.dataset.preset] : l ? K.loadouts[+l.dataset.loadout] : null;
  if (!x) return;
  // preset zapisany na graalu dla „każdej postaci” wczytujemy dla aktualnie wybranej postaci
  zaladuj(x.hero >= 1 && x.hero <= 10 ? x.hero - 1 : B.hero, x.stand, x.slots);
});

// ---------- start ----------
ustawWersje(W);
