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
const F = {kolor:'', typ:'', postac:'', szukaj:''};
let pokazane = 120;
const B = {hero:0, g:null, slots:Array(6).fill(null)}; // build: postać (0-9), naczynie (goods id), 3 zwykłe + 3 głębokie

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
  rysujKolekcje();
  rysujPostacie();
  rysujNaczynia();
  rysujZapisane();
}

// ---------- kolekcja ----------
function filtruj(){
  const q = F.szukaj.trim().toLowerCase(), k = F.postac === '' ? null : +F.postac;
  return K.relics.filter(r => {
    const [, kolor, gl] = relInfo(r);
    if (F.kolor !== '' && kolor !== +F.kolor) return false;
    if (F.typ !== '' && gl !== +F.typ) return false;
    if (k != null && !r.eff.some(e => { const t = tylkoDla(e); return t && t.includes(D.heroes[k]); })) return false;
    return !q || tekstRel(r).includes(q);
  });
}

function rysujKolekcje(){
  const lista = filtruj();
  $('count').textContent = `${lista.length} z ${K.relics.length}`;
  $('lista').innerHTML = lista.slice(0, pokazane).map(r => kartaRel(r)).join('');
  $('wiecej').hidden = lista.length <= pokazane;
}

function chipy(id, items, key){
  $(id).innerHTML = items.map(([v, label, cls]) => `<button data-v="${v}" aria-pressed="${F[key] === v}" class="${cls || ''}">${label}</button>`).join('');
}

// ---------- kreator ----------
function rysujPostacie(){
  $('postacie').innerHTML = D.heroes.map((h, k) => `<button data-k="${k}" aria-pressed="${B.hero === k}">${h}</button>`).join('');
}

function rysujNaczynia(){
  const mam = new Set(K.vessels);
  const list = D.vessels.filter(v => v.h === B.hero + 1 || v.h === 11)
    .sort((a, b) => (mam.has(b.g) - mam.has(a.g)) || a.n.localeCompare(b.n));
  $('naczynia').innerHTML = list.map(v => `
    <button class="vessel-btn ${mam.has(v.g) ? '' : 'nie-mam'}" data-g="${v.g}" aria-pressed="${B.g === v.g}" title="${mam.has(v.g) ? '' : 'Nie masz tego naczynia'}">
      <span class="dots">${v.s.map(s => `<i class="dot s${s}"></i>`).join('')}<span class="sep"></span>${v.d.map(s => `<i class="dot s${s} deep"></i>`).join('')}</span>
      <span>${esc(v.n)}</span>${mam.has(v.g) ? '' : '<small>nie masz</small>'}
    </button>`).join('');
}

const naczynie = () => D.vessels.find(v => v.g === B.g);

function rysujBuild(){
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
  const pasuje = K.relics.filter(r => {
    const [, k, gl] = relInfo(r);
    return gl === gleboka && (kolor === GNIAZDO_DOWOLNE || k === kolor) && !zajete.has(r.h) && (!q || tekstRel(r).includes(q));
  });
  // najpierw relikwie z efektami dla wybranej postaci, potem reszta
  const wynik = (r) => r.eff.filter(e => tylkoDla(e)?.includes(D.heroes[B.hero])).length;
  pasuje.sort((a, b) => wynik(b) - wynik(a));
  $('p-lista').innerHTML = pasuje.slice(0, 150).map(r => kartaRel(r, {hero:B.hero, cls:B.slots[i] === r.h ? 'chosen' : ''})).join('')
    + (pasuje.length > 150 ? `<li class="more-info">…i ${pasuje.length - 150} więcej, zawęź wyszukiwanie</li>` : '')
    + (pasuje.length ? '' : '<li class="more-info">Brak pasujących relikwii.</li>');
}

// ---------- zapisane buildy ----------
const buildy = () => JSON.parse(localStorage.getItem(LS_BUILDY) || '[]');
function rysujZapisane(){
  const lista = buildy().filter(b => b.profil === K.name);
  $('zapisane').innerHTML = lista.map((b, i) => {
    const v = D.vessels.find(x => x.g === b.g);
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

document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  $('kolekcja').hidden = b.dataset.tab !== 'kolekcja';
  $('kreator').hidden = b.dataset.tab !== 'kreator';
});

// filtry kolekcji
const filtrChip = (id, key) => $(id).addEventListener('click', e => {
  const b = e.target.closest('button[data-v]');
  if (!b) return;
  F[key] = b.dataset.v;
  $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  pokazane = 120; rysujKolekcje();
});
filtrChip('f-kolor', 'kolor'); filtrChip('f-typ', 'typ');
$('f-postac').addEventListener('change', e => { F.postac = e.target.value; pokazane = 120; rysujKolekcje(); });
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
  const nowe = D.vessels.find(v => v.g === +b.dataset.g);
  // relikwie, które pasują też do nowego naczynia, zostają na swoich miejscach
  B.slots = B.slots.map((h, i) => {
    if (h == null) return null;
    const k = i < 3 ? nowe.s[i] : nowe.d[i - 3];
    return k === GNIAZDO_DOWOLNE || relInfo(byH.get(h))[1] === k ? h : null;
  });
  B.g = nowe.g;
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
  if (!b) return;
  B.hero = b.hero; B.g = b.g; B.slots = b.slots.map(h => (h != null && byH.has(h)) ? h : null); // relikwia mogła zostać sprzedana
  rysujPostacie(); rysujNaczynia(); rysujBuild();
  $('build').scrollIntoView({behavior:'smooth', block:'start'});
});

// ---------- start ----------
(async () => {
  D = await (await fetch('/nightreign/relikwie/dane.json')).json();
  chipy('f-kolor', [['', 'każdy kolor'], ...KOLORY.map((k, i) => [String(i), k.n, 'c-' + k.c])], 'kolor');
  $('f-postac').insertAdjacentHTML('beforeend', D.heroes.map((h, k) => `<option value="${k}">efekty dla: ${h}</option>`).join(''));
  const zapisana = localStorage.getItem(LS_KOLEKCJA);
  if (zapisana) { try { K = JSON.parse(zapisana); start(); } catch { localStorage.removeItem(LS_KOLEKCJA); } }
})();
