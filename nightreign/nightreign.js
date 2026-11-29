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
  el.title = `${b.nazwa}${wersja === 'czerwony' ? ' (czerwony)' : ''}: poziom ${b[wersja]}`;
  el.innerHTML = `<img src="/nightreign/img/${esc(b.id)}.webp" alt="" loading="lazy" width="300" height="168">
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
  for (const w of visible(mode)) for (const b of data.bossowie) rows.get(b[w]).appendChild(cards[w].get(b.id));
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

(async () => {
  data = await (await fetch('/nightreign/bossowie.json', {cache:'no-cache'})).json();
  build();
  const fromHash = location.hash.slice(1);
  if (MODES.includes(fromHash)) {
    mode = fromHash;
    document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === mode));
  }
  place(false);
})();
