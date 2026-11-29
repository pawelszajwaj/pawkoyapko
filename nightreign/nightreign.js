// Strona /nightreign: jedna tier lista bossów, przełączana między wersją zwykłą i czerwoną.
// Karty tworzymy raz; przy zmianie trybu przenosimy je do innych rzędów i animujemy przelot (FLIP).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let data, mode = 'zwykly';
const cards = new Map(); // id → element karty
const rows = new Map();  // tier → element rzędu

const HINTS = {
  zwykly: 'Zwykła wersja bossów.',
  czerwony: 'Czerwona, mocniejsza wersja: większość bossów przesuwa się w dół listy.',
  porownanie: 'Bossowie w zwykłych rzędach; plakietka mówi, w którym rzędzie jest ich czerwona wersja.',
};

function build(){
  $('tiers').innerHTML = data.tiery.map((t, i) => `
    <section class="tier" data-i="${i}">
      <div class="label"><small>poziom</small>${esc(t)}<span class="count"></span></div>
      <div class="row" data-tier="${esc(t)}"></div>
    </section>`).join('');
  document.querySelectorAll('.row').forEach(r => rows.set(r.dataset.tier, r));

  const order = t => data.tiery.indexOf(t);
  for (const b of data.bossowie) {
    const el = document.createElement('div');
    el.className = 'card';
    el.dataset.id = b.id;
    const diff = order(b.czerwony) - order(b.zwykly);
    el.title = `${b.nazwa}: zwykły ${b.zwykly}, czerwony ${b.czerwony}`;
    el.innerHTML = `<img src="/nightreign/img/${esc(b.id)}.webp" alt="" loading="lazy" width="300" height="168">
      <span class="name">${esc(b.nazwa)}</span>
      <span class="delta ${diff ? '' : 'same'}">${diff ? '↓ ' + esc(b.czerwony) : '= ' + esc(b.czerwony)}</span>`;
    cards.set(b.id, el);
  }
}

// Ustaw karty w rzędach dla trybu; animate = przelot z poprzednich miejsc
function place(animate){
  const tierKey = mode === 'czerwony' ? 'czerwony' : 'zwykly';
  const before = new Map();
  if (animate) cards.forEach((el, id) => before.set(id, el.getBoundingClientRect()));

  // kolejność w rzędzie = kolejność z danych (jak na oryginalnych listach)
  for (const b of data.bossowie) rows.get(b[tierKey]).appendChild(cards.get(b.id));
  rows.forEach(r => { r.parentElement.querySelector('.count').textContent = r.children.length || ''; });
  document.body.className = 'mode-' + mode;
  $('hint').textContent = HINTS[mode];

  if (!animate || reduce) return;
  cards.forEach((el, id) => {
    const a = before.get(id), b = el.getBoundingClientRect();
    const dx = a.left - b.left, dy = a.top - b.top;
    if (!dx && !dy) return;
    const far = Math.abs(dy) > 40; // zmiana rzędu: większy łuk
    el.animate([
      {transform:`translate(${dx}px, ${dy}px)`, zIndex:5},
      ...(far ? [{transform:`translate(${dx / 2}px, ${dy / 2 - 30}px) scale(1.08)`, zIndex:5, offset:.5}] : []),
      {transform:'none', zIndex:5},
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

function search(){
  const q = $('q').value.trim().toLowerCase();
  let hits = 0;
  for (const b of data.bossowie) {
    const el = cards.get(b.id), hit = q && b.nazwa.toLowerCase().includes(q);
    el.classList.toggle('dim', !!q && !hit);
    el.classList.toggle('hit', !!hit);
    hits += hit ? 1 : 0;
  }
  if (q) $('hint').textContent = hits ? `Znaleziono: ${hits}` : 'Nikogo takiego nie ma na liście.';
  else $('hint').textContent = HINTS[mode];
  if (q && hits === 1) document.querySelector('.card.hit').scrollIntoView({behavior:reduce ? 'auto' : 'smooth', block:'center'});
}

document.querySelector('.seg').addEventListener('click', e => {
  const b = e.target.closest('button[data-mode]');
  if (b) setMode(b.dataset.mode);
});
$('q').addEventListener('input', search);

(async () => {
  data = await (await fetch('/nightreign/bossowie.json', {cache:'no-cache'})).json();
  build();
  const fromHash = location.hash.slice(1);
  if (HINTS[fromHash]) {
    mode = fromHash;
    document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === mode));
  }
  place(false);
})();
