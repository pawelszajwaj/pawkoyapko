// Strona /nightreign: jedna tier lista bossów w trzech trybach: zwykli, czerwoni, oba.
// Każdy boss ma dwie karty (zwykłą i czerwoną), tworzone raz. Przy zmianie trybu
// karty trafiają do swoich rzędów, a przelot animujemy (FLIP): karta, która się
// pojawia, wylatuje z miejsca swojej drugiej wersji.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MODES = ['zwykly', 'czerwony', 'oba'];

let data, mode = 'zwykly';
const cards = {zwykly:new Map(), czerwony:new Map()}; // wersja → (id → element)
const rows = new Map();                               // tier → element rzędu

function makeCard(b, wersja){
  const el = document.createElement('div');
  el.className = 'card' + (wersja === 'czerwony' ? ' red' : '');
  el.dataset.id = b.id;
  el.dataset.w = wersja;
  el.innerHTML = `<img src="/nightreign/img/${esc(b.id)}.webp" alt="" loading="lazy" width="300" height="168" draggable="false">
    ${wersja === 'czerwony' ? '<span class="tag">czerwony</span>' : ''}
    <span class="name">${esc(b.nazwa)}</span>`;
  return el;
}

function build(){
  $('tiers').innerHTML = data.tiery.map((t, i) => `
    <section class="tier" data-i="${i}">
      <div class="label"><small>poziom</small>${esc(t)}</div>
      <div class="row" data-tier="${esc(t)}"></div>
    </section>`).join('');
  document.querySelectorAll('.row').forEach(r => rows.set(r.dataset.tier, r));
  for (const b of data.bossowie) for (const w of ['zwykly', 'czerwony']) cards[w].set(b.id, makeCard(b, w));
}

const visible = m => m === 'oba' ? ['zwykly', 'czerwony'] : [m];
const other = w => w === 'zwykly' ? 'czerwony' : 'zwykly';

function place(animate){
  // gdzie stały karty przed zmianą (tylko te, które były na stronie)
  const before = {zwykly:new Map(), czerwony:new Map()};
  if (animate) for (const w of ['zwykly', 'czerwony'])
    cards[w].forEach((el, id) => { if (el.isConnected) before[w].set(id, el.getBoundingClientRect()); });

  rows.forEach(r => r.replaceChildren());
  // w każdym rzędzie najpierw zwykłe, potem czerwone; w kolejności z oryginalnych list
  for (const w of visible(mode)) for (const b of data.bossowie) {
    const el = cards[w].get(b.id);
    el.title = `${b.nazwa}${w === 'czerwony' ? ' (czerwony)' : ''}: poziom ${b[w]}. Przeciągnij, żeby przenieść.`;
    rows.get(b[w]).appendChild(el);
  }
  document.body.dataset.mode = mode;

  if (!animate || reduce) return;
  for (const w of visible(mode)) cards[w].forEach((el, id) => {
    const from = before[w].get(id) || before[other(w)].get(id); // własne miejsce albo miejsce drugiej wersji
    const to = el.getBoundingClientRect();
    if (!from) { el.animate([{opacity:0, transform:'scale(.8)'}, {opacity:1, transform:'none'}], {duration:400, easing:'ease-out'}); return; }
    const dx = from.left - to.left, dy = from.top - to.top;
    if (!dx && !dy) return;
    const far = Math.abs(dy) > 40; // zmiana rzędu: lot łukiem
    el.animate([
      {transform:`translate(${dx}px, ${dy}px)`},
      ...(far ? [{transform:`translate(${dx / 2}px, ${dy / 2 - 30}px) scale(1.08)`, offset:.5}] : []),
      {transform:'none'},
    ], {duration:far ? 750 : 450, easing:'cubic-bezier(.65,0,.25,1)', delay:Math.random() * 120});
  });
}

function setMode(m){
  if (m === mode) return;
  mode = m;
  document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === m));
  history.replaceState(null, '', m === 'zwykly' ? location.pathname : '#' + m);
  place(true);
}

document.querySelector('.seg').addEventListener('click', e => {
  const b = e.target.closest('button[data-mode]');
  if (b) setMode(b.dataset.mode);
});

// ---------- przeciąganie (tylko na tę wizytę, nic nie jest zapisywane) ----------
// Mysz: złap i przeciągnij. Dotyk: przytrzymaj chwilę, potem przeciągnij (zwykły ruch palcem przewija stronę).
let original = null;
let drag = null; // {el, ghost, dx, dy, w, id}
let press = null; // oczekujące przytrzymanie dla dotyku / próg ruchu dla myszy

function startDrag(el, x, y){
  const r = el.getBoundingClientRect();
  const ghost = el.cloneNode(true);
  ghost.classList.add('ghost');
  Object.assign(ghost.style, {width:r.width + 'px', height:r.height + 'px', left:r.left + 'px', top:r.top + 'px'});
  document.body.appendChild(ghost);
  el.classList.add('placeholder');
  document.body.classList.add('dragging');
  drag = {el, ghost, dx:x - r.left, dy:y - r.top, w:el.dataset.w, id:el.dataset.id};
}

function moveDrag(x, y){
  drag.ghost.style.left = (x - drag.dx) + 'px';
  drag.ghost.style.top = (y - drag.dy) + 'px';
  const row = document.elementFromPoint(x, y)?.closest('.tier')?.querySelector('.row');
  if (!row) return;
  // wstaw przed pierwszą kartą, której środek jest dalej (w tej linii albo niżej)
  const others = [...row.querySelectorAll('.card:not(.placeholder)')];
  const before = others.find(c => {
    const r = c.getBoundingClientRect();
    return y < r.top || (y <= r.bottom && x < r.left + r.width / 2);
  });
  if (before) { if (drag.el.nextSibling !== before) row.insertBefore(drag.el, before); }
  else if (row.lastElementChild !== drag.el) row.appendChild(drag.el);
  // przewijaj stronę, gdy karta jest przy krawędzi ekranu
  if (y < 60) scrollBy(0, -12); else if (y > innerHeight - 40) scrollBy(0, 12);
}

function endDrag(){
  const {el, ghost, w, id} = drag;
  const tier = el.closest('.row').dataset.tier;
  const list = data.bossowie, boss = list.find(b => b.id === id);
  boss[w] = tier;
  // kolejność: postaw bossa przed bossem następnej karty tej samej wersji w rzędzie
  let next = el.nextElementSibling;
  while (next && next.dataset.w !== w) next = next.nextElementSibling;
  list.splice(list.indexOf(boss), 1);
  const at = next ? list.findIndex(b => b.id === next.dataset.id) : -1;
  if (at >= 0) list.splice(at, 0, boss);
  else {
    // ostatni w rzędzie: za ostatnim bossem tej wersji z tego rzędu (albo na koniec)
    let last = -1;
    list.forEach((b, i) => { if (b[w] === tier) last = i; });
    list.splice(last + 1, 0, boss);
  }
  ghost.remove();
  el.classList.remove('placeholder');
  document.body.classList.remove('dragging');
  drag = null;
  place(false);
  $('reset').hidden = JSON.stringify(data) === JSON.stringify(original);
}

$('tiers').addEventListener('pointerdown', e => {
  const el = e.target.closest('.card');
  if (!el || e.button !== 0 || drag) return;
  press = {el, x:e.clientX, y:e.clientY, id:e.pointerId, touch:e.pointerType !== 'mouse'};
  if (press.touch) press.timer = setTimeout(() => { if (press) { navigator.vibrate?.(15); startDrag(el, press.x, press.y); } }, 300);
});
addEventListener('pointermove', e => {
  if (drag) { e.preventDefault(); moveDrag(e.clientX, e.clientY); return; }
  if (!press || e.pointerId !== press.id) return;
  const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  if (press.touch) { if (moved > 8) { clearTimeout(press.timer); press = null; } } // to przewijanie, nie przeciąganie
  else if (moved > 5) { startDrag(press.el, press.x, press.y); moveDrag(e.clientX, e.clientY); }
}, {passive:false});
const finish = () => { if (press) { clearTimeout(press.timer); press = null; } if (drag) endDrag(); };
addEventListener('pointerup', finish);
addEventListener('pointercancel', finish);
// w trakcie przeciągania palcem strona nie może się przewijać
addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, {passive:false});
// przytrzymanie palcem nie otwiera menu kontekstowego
$('tiers').addEventListener('contextmenu', e => { if (e.target.closest('.card')) e.preventDefault(); });

$('reset').addEventListener('click', () => {
  data = structuredClone(original);
  $('reset').hidden = true;
  place(true);
});

(async () => {
  data = await (await fetch('/nightreign/bossowie.json', {cache:'no-cache'})).json();
  original = structuredClone(data);
  build();
  const fromHash = location.hash.slice(1);
  if (MODES.includes(fromHash)) {
    mode = fromHash;
    document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === mode));
  }
  place(false);
})();
