// /nightreign/relikwie: kolekcja relikwii z zapisu gry + kreator buildów.
// Zapis czyta sl2.js (tylko odczyt, w przeglądarce). Kolekcja i buildy są pamiętane w localStorage tej przeglądarki.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KOLORY = [{n:'czerwona', c:'red'}, {n:'niebieska', c:'blue'}, {n:'żółta', c:'yellow'}, {n:'zielona', c:'green'}];
const GNIAZDO_DOWOLNE = 4;
const LS_KOLEKCJA = 'nr-kolekcja', LS_BUILDY = 'nr-buildy';

let D = null;        // dane.json: heroes, relics, effects, vessels
let K = null;        // kolekcja: {name, relics:[{h,id,eff,curses}], vessels:[goodsId]}
let byH = new Map(); // handle → relikwia
const F = {klatwy:'', sort:'', szukaj:''}; // kolor, typ i rozmiar są w panelu filtrów (EF.S.attr)
const ROZMIARY = ['Grand', 'Polished', 'Delicate', 'Unique'];
let pokazane = 120;
const B = {hero:0, g:null, slots:Array(6).fill(null)}; // build: postać (0-9), naczynie (ID z AntiqueStandParam), 3 zwykłe + 3 głębokie

// ---------- pomocnicze ----------
const relInfo = r => D.relics[r.id];                 // [nazwa, kolor, głęboka]
const effText = e => D.effects[e]?.[0] ?? `#${e}`;
const rozmiar = n => ['Grand', 'Polished', 'Delicate'].find(s => n.includes(s)) || 'Unique';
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
      <span class="tags"><span class="tag">${rozmiar(nazwa)}</span>${gleboka ? '<span class="tag deep">głęboka</span>' : ''}</span></div>
    <ul class="effs">${r.eff.map(e => `<li class="${hero != null && !dlaPostaci(e, hero) ? 'nie-dziala' : ''}">${esc(effText(e))}</li>`).join('')}
      ${r.curses.map(e => `<li class="curse">${esc(effText(e))}</li>`).join('')}</ul>
  </li>`;
}

// ---------- wczytywanie ----------
async function wczytaj(file){
  $('err').hidden = true;
  try {
    const k = await NRSave.read(await file.arrayBuffer(), D);
    if (!k.relics.length) throw new Error('W zapisie nie ma żadnych relikwii.');
    K = k;
    try { localStorage.setItem(LS_KOLEKCJA, JSON.stringify({...K, at:new Date().toISOString()})); } catch { /* za mało miejsca: trudno, działa bez pamiętania */ }
    start();
  } catch (e) {
    $('err').hidden = false;
    $('err').textContent = 'Nie udało się odczytać pliku: ' + e.message;
  }
}

function start(){
  byH = new Map(K.relics.map(r => [r.h, r]));
  $('drop').hidden = true;
  $('app').hidden = false;
  $('profil').innerHTML = `<b>${esc(K.name)}</b> · ${K.relics.length} relikwii · ${K.vessels.length} naczyń`;
  EF.policz(K.relics);
  EF.render($('fx-lista'));
  rysujKolekcje();
  rysujPostacie();
  rysujNaczynia();
  rysujZapisane();
  rysujZGry();
}

// ---------- kolekcja ----------
// zwraca relikwie po filtrach, posortowane; hits = ile zaznaczonych grup efektów trafia relikwia
function filtruj(){
  const q = F.szukaj.trim().toLowerCase();
  const out = [];
  for (const r of K.relics) {
    const [nazwa, kolor, gl] = relInfo(r);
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
  $('lista').innerHTML = lista.slice(0, pokazane).map(r => kartaRel(r)).join('');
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
    return `<button class="socket s${kolor}${i >= 3 ? ' deep' : ''}${r ? ' full' : ''}" data-i="${i}">
      ${r ? `<b>${esc(relInfo(r)[0])}</b><ul class="effs">${r.eff.map(e => `<li class="${dlaPostaci(e, B.hero) ? '' : 'nie-dziala'}">${esc(effText(e))}</li>`).join('')}${r.curses.map(e => `<li class="curse">${esc(effText(e))}</li>`).join('')}</ul>`
          : `<span class="empty">+ ${label}${i >= 3 ? ', głęboka' : ''}</span>`}
    </button>`;
  };
  $('g-zwykle').innerHTML = v.s.map((k, i) => gniazdo(k, i)).join('');
  $('g-glebokie').innerHTML = v.d.map((k, i) => gniazdo(k, i + 3)).join('');
  rysujPodsumowanie();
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

// wybór relikwii do gniazda i
let gniazdoI = null;
function otworzPicker(i){
  const v = naczynie(), kolor = i < 3 ? v.s[i] : v.d[i - 3], gleboka = i >= 3 ? 1 : 0;
  gniazdoI = i;
  $('p-tytul').textContent = `${kolor === GNIAZDO_DOWOLNE ? 'dowolny kolor' : KOLORY[kolor].n}, ${gleboka ? 'głęboka' : 'zwykła'}`;
  $('p-szukaj').value = '';
  $('p-usun').hidden = B.slots[i] == null;
  rysujPicker();
  $('picker').showModal();
  $('p-szukaj').focus();
}
function rysujPicker(){
  const i = gniazdoI, v = naczynie(), kolor = i < 3 ? v.s[i] : v.d[i - 3], gleboka = i >= 3 ? 1 : 0;
  const zajete = new Set(B.slots.filter((h, j) => h != null && j !== i));
  const q = $('p-szukaj').value.trim().toLowerCase();
  const fx = $('p-fx').checked && EF.S.groups.size > 0;
  $('p-fx-ile').textContent = EF.S.groups.size ? `(${EF.S.groups.size})` : '(brak zaznaczonych)';
  const hits = new Map();
  const pasuje = K.relics.filter(r => {
    const [, k, gl] = relInfo(r);
    if (gl !== gleboka || !(kolor === GNIAZDO_DOWOLNE || k === kolor) || zajete.has(r.h) || (q && !tekstRel(r).includes(q))) return false;
    if (!fx) return true;
    const h = EF.trafia(r);
    hits.set(r.h, h);
    return h >= 0;
  });
  // najpierw najwięcej trafionych efektów, potem relikwie z efektami dla wybranej postaci
  const wynik = r => r.eff.filter(e => tylkoDla(e)?.includes(D.heroes[B.hero])).length;
  pasuje.sort((a, b) => ((hits.get(b.h) || 0) - (hits.get(a.h) || 0)) || (wynik(b) - wynik(a)));
  $('p-lista').innerHTML = pasuje.slice(0, 150).map(r => kartaRel(r, {hero:B.hero, cls:B.slots[i] === r.h ? 'chosen' : ''})).join('')
    + (pasuje.length > 150 ? `<li class="more-info">…i ${pasuje.length - 150} więcej, zawęź wyszukiwanie</li>` : '')
    + (pasuje.length ? '' : '<li class="more-info">Brak pasujących relikwii.</li>');
}

// ---------- zapisane buildy ----------
const buildy = () => JSON.parse(localStorage.getItem(LS_BUILDY) || '[]');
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
$('plik').addEventListener('change', e => e.target.files[0] && wczytaj(e.target.files[0]));
$('plik2').addEventListener('change', e => { if (e.target.files[0]) { $('app').hidden = true; $('drop').hidden = false; wczytaj(e.target.files[0]); } e.target.value = ''; });
['dragover', 'dragenter'].forEach(t => $('drop').addEventListener(t, e => { e.preventDefault(); $('drop').classList.add('over'); }));
['dragleave', 'drop'].forEach(t => $('drop').addEventListener(t, () => $('drop').classList.remove('over')));
$('drop').addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) wczytaj(f); });

$('zapomnij').addEventListener('click', () => {
  if (!confirm('Usunąć wczytaną kolekcję i zapisane buildy z tej przeglądarki? Plik gry pozostaje nietknięty.')) return;
  localStorage.removeItem(LS_KOLEKCJA); localStorage.removeItem(LS_BUILDY);
  K = null; $('app').hidden = true; $('drop').hidden = false;
});

// klik w relikwię w kolekcji: włóż ją do pierwszego wolnego gniazda, które pasuje kolorem i typem
$('lista').addEventListener('click', e => {
  const li = e.target.closest('.relic');
  if (!li) return;
  const v = naczynie();
  if (!v) return podpowiedz('Najpierw wybierz postać i naczynie w kreatorze.', true);
  const h = +li.dataset.h, r = byH.get(h), [, kolor, gl] = relInfo(r);
  if (B.slots.includes(h)) return podpowiedz('Ta relikwia już jest w buildzie.', true);
  const kolory = gl ? v.d : v.s, offset = gl ? 3 : 0;
  const i = kolory.findIndex((k, j) => B.slots[offset + j] == null && (k === GNIAZDO_DOWOLNE || k === kolor));
  if (i < 0) return podpowiedz(`Brak wolnego ${gl ? 'głębokiego' : 'zwykłego'} gniazda w kolorze tej relikwii.`, true);
  B.slots[offset + i] = h;
  rysujBuild();
  podpowiedz(`Włożono „${relInfo(r)[0]}” do gniazda ${gl ? 'głębokiego' : 'zwykłego'} nr ${i + 1}.`);
});

let podpTimer = null;
function podpowiedz(t, zle){
  const el = $('kol-hint');
  el.textContent = t; el.classList.toggle('zle', !!zle);
  clearTimeout(podpTimer);
  podpTimer = setTimeout(domyslnaPodpowiedz, 3500);
}
function domyslnaPodpowiedz(){
  $('kol-hint').classList.remove('zle');
  $('kol-hint').textContent = naczynie() ? 'kliknij relikwię, żeby włożyć ją do buildu' : 'wybierz naczynie w kreatorze, a klik w relikwię włoży ją do buildu';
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
$('p-fx').addEventListener('change', rysujPicker);
$('f-szukaj').addEventListener('input', e => { F.szukaj = e.target.value; pokazane = 120; rysujKolekcje(); });
$('wiecej').addEventListener('click', () => { pokazane += 240; rysujKolekcje(); });

// kreator
$('postacie').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]');
  if (!b) return;
  B.hero = +b.dataset.k; B.g = null; B.slots.fill(null);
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
  B.g = nowe.id;
  $('kol-hint').classList.remove('zle'); // stary komunikat „wybierz naczynie” przestaje być aktualny
  rysujNaczynia(); rysujBuild();
});
document.querySelector('.vessel').addEventListener('click', e => {
  const s = e.target.closest('.socket');
  if (s) otworzPicker(+s.dataset.i);
});
$('p-szukaj').addEventListener('input', rysujPicker);
$('p-lista').addEventListener('click', e => {
  const li = e.target.closest('.relic');
  if (!li) return;
  B.slots[gniazdoI] = +li.dataset.h;
  $('picker').close(); rysujBuild();
});
$('p-usun').addEventListener('click', () => { B.slots[gniazdoI] = null; $('picker').close(); rysujBuild(); });
$('b-wyczysc').addEventListener('click', () => { B.slots.fill(null); rysujBuild(); });
$('b-zapisz').addEventListener('click', () => {
  if (!B.slots.some(h => h != null)) return alert('Build jest pusty.');
  const nazwa = $('b-nazwa').value.trim() || `${D.heroes[B.hero]} · ${naczynie().n}`;
  const lista = buildy();
  lista.push({id:Date.now(), profil:K.name, nazwa, hero:B.hero, g:B.g, slots:[...B.slots]});
  localStorage.setItem(LS_BUILDY, JSON.stringify(lista));
  $('b-nazwa').value = '';
  rysujZapisane();
});
$('zapisane').addEventListener('click', e => {
  const w = e.target.closest('[data-wczytaj]'), u = e.target.closest('[data-usun]');
  if (u) { localStorage.setItem(LS_BUILDY, JSON.stringify(buildy().filter(b => b.id !== +u.dataset.usun))); rysujZapisane(); return; }
  if (!w) return;
  const b = buildy().find(x => x.id === +w.dataset.wczytaj);
  if (b) zaladuj(b.hero, b.g, b.slots);
});

function zaladuj(hero, stand, slots){
  B.hero = hero; B.g = stand;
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
(async () => {
  D = await (await fetch('/nightreign/relikwie/dane.json', {cache:'no-cache'})).json();
  EF.init(D);
  const zapisana = localStorage.getItem(LS_KOLEKCJA);
  if (zapisana) { try { K = JSON.parse(zapisana); start(); } catch { localStorage.removeItem(LS_KOLEKCJA); } }
})();
