// Strona /rckik: mapa lokali z kuponu „Oddaj krew! Odwiedź gastro”.
// Dane: lokale.json (z tools/rckik_lokale.py) i odebrane.json (zmienia workflow „RCKiK – odebrane”).
// Godziny otwarcia: rckik/godziny.js (Godziny.parse / status / rows), liczone wg zegara przeglądarki.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gmaps = adres => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(adres + ', Kraków');

let lokale = [], odebrane = {}, filter = 'todo', map, pins = new Map(); // klucz "lat,lon" → {latlng, items:[{l, a}], marker}
const isDone = nr => Object.hasOwn(odebrane, String(nr));

// ---------- godziny ----------
const weekOf = a => (a._week ??= Godziny.parse(a.godziny));
const statusOf = a => Godziny.status(weekOf(a)); // null = brak danych
const isOpenNow = l => l.adresy.some(a => statusOf(a)?.open);

function badge(a){
  const s = statusOf(a);
  if (!s) return '<span class="badge unknown">brak godzin</span>';
  return `<span class="badge ${s.open ? (s.soon ? 'soon' : 'open') : 'closed'}">${esc(s.label)}</span>`;
}

function weekTable(a){
  const w = weekOf(a);
  if (!w) return '';
  return `<table class="week">${Godziny.rows(w).map(r =>
    `<tr class="${r.today ? 'today' : ''}"><th>${r.name}</th><td>${r.text}</td></tr>`).join('')}</table>`;
}

async function getJSON(url){
  const r = await fetch(url, {cache:'no-cache'});
  if (!r.ok) throw new Error(url + ': ' + r.status);
  return r.json();
}

// ---------- mapa ----------
function popupHTML(items){
  return items.map(({l, a}) => {
    const d = isDone(l.nr);
    return `<div class="pop"><b>${l.nr}. ${esc(l.nazwa)}</b><span class="tag ${d ? 'done' : ''}">${d ? 'odebrane' : 'do odebrania'}</span>
      <div>${esc(l.oferta)}</div>
      ${l.uwaga ? `<div class="warn">⚠ ${esc(l.uwaga)}</div>` : ''}
      <div class="pop-hours">${badge(a)}</div>
      ${weekTable(a)}
      <div><a href="${gmaps(a.adres)}" target="_blank" rel="noopener">${esc(a.adres)} · Google Maps</a></div></div>`;
  }).join('');
}

function pinIcon(items){
  const nrs = [...new Set(items.map(i => i.l.nr))];
  const allDone = nrs.every(isDone);
  const closed = !allDone && !items.some(({l, a}) => !isDone(l.nr) && statusOf(a)?.open);
  const label = nrs.map(nr => isDone(nr) && !allDone ? `<s>${nr}</s>` : nr).join('·');
  return L.divIcon({className:'', iconSize:[0, 0],
    html:`<div class="pin ${allDone ? 'done' : closed ? 'closed' : ''}">${allDone ? '✓ ' : ''}${label}</div>`});
}

function drawMap(){
  map = L.map('map', {scrollWheelZoom:false}).setView([50.055, 19.94], 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution:'© OpenStreetMap contributors', maxZoom:19}).addTo(map);
  map.on('focus', () => map.scrollWheelZoom.enable()); // kółko myszy zoomuje dopiero po kliknięciu w mapę
  map.on('blur', () => map.scrollWheelZoom.disable());

  for (const l of lokale) for (const a of l.adresy) {
    if (a.lat == null) continue;
    const key = a.lat + ',' + a.lon;
    if (!pins.has(key)) pins.set(key, {latlng:[a.lat, a.lon], items:[]});
    pins.get(key).items.push({l, a});
  }
  for (const p of pins.values()) {
    p.marker = L.marker(p.latlng, {icon:pinIcon(p.items)}).bindPopup(() => popupHTML(p.items), {maxWidth:280}).addTo(map);
  }
  refreshPins();
  map.fitBounds([...pins.values()].map(p => p.latlng), {padding:[30, 30], maxZoom:14});
}

function refreshPins(){
  for (const p of pins.values()) {
    p.marker.setIcon(pinIcon(p.items));
    const allDone = p.items.every(i => isDone(i.l.nr));
    p.marker.setZIndexOffset(allDone ? -200 : p.items.some(i => statusOf(i.a)?.open) ? 100 : 0);
  }
}

function focusLokal(nr){
  const p = [...pins.values()].find(p => p.items.some(i => i.l.nr === nr));
  if (!p) return;
  $('map').scrollIntoView({behavior:'smooth', block:'center'});
  map.flyTo(p.latlng, 16, {duration:.8});
  map.once('moveend', () => p.marker.openPopup());
}

// ---------- lista ----------
function matches(l){
  if (filter === 'all') return true;
  if (filter === 'done') return isDone(l.nr);
  if (filter === 'open') return !isDone(l.nr) && isOpenNow(l);
  return !isDone(l.nr);
}

function drawList(){
  const items = lokale.filter(matches);
  const empty = {done:'Jeszcze nic.', open:'Teraz nic z nieodebranych nie jest otwarte.', todo:'Wszystko odebrane. Brawo!', all:''}[filter];
  $('list').innerHTML = items.length ? items.map(l => {
    const d = isDone(l.nr), when = odebrane[String(l.nr)];
    return `<li class="card ${d ? 'done' : ''}" tabindex="0" data-nr="${l.nr}">
      <span class="nr">${l.nr}</span>
      <span class="name">${esc(l.nazwa)}${d ? `<span class="when">odebrane${when ? ' ' + new Date(when).toLocaleDateString('pl-PL') : ''}</span>` : ''}</span>
      <span class="offer">${esc(l.oferta)}</span>
      ${l.uwaga ? `<span class="warn">⚠ ${esc(l.uwaga)}</span>` : ''}
      <span class="addrs">${l.adresy.map(a => `
        <span class="addr"><a href="${gmaps(a.adres)}" target="_blank" rel="noopener">${esc(a.adres)}</a> ${badge(a)}</span>`).join('')}
      </span>
      ${l.adresy.some(a => a.godziny) ? `<details class="hours"><summary>godziny otwarcia</summary>
        ${l.adresy.map(a => a.godziny ? `${l.adresy.length > 1 ? `<div class="hours-addr">${esc(a.adres)}</div>` : ''}${weekTable(a)}` : '').join('')}
      </details>` : ''}
    </li>`;
  }).join('') : `<li class="empty">${empty}</li>`;
  $('open-count').textContent = lokale.filter(l => !isDone(l.nr) && isOpenNow(l)).length;
}

function drawScore(){
  const done = lokale.filter(l => isDone(l.nr)).length;
  $('done').textContent = done;
  $('total').textContent = lokale.length;
  requestAnimationFrame(() => $('progress').style.width = (done / lokale.length * 100) + '%');
}

// ---------- start ----------
document.querySelector('.filters').addEventListener('click', e => {
  const b = e.target.closest('button[data-f]');
  if (!b) return;
  filter = b.dataset.f;
  document.querySelectorAll('.filters button').forEach(x => x.setAttribute('aria-selected', x === b));
  drawList();
});
$('list').addEventListener('click', e => {
  if (e.target.closest('a, details')) return; // linki i rozwijane godziny działają normalnie
  const c = e.target.closest('.card');
  if (c) focusLokal(Number(c.dataset.nr));
});
$('list').addEventListener('keydown', e => {
  if (e.target.closest('details')) return;
  const c = e.target.closest('.card');
  if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); focusLokal(Number(c.dataset.nr)); }
});

(async () => {
  try {
    [lokale, odebrane] = await Promise.all([getJSON('/rckik/lokale.json'), getJSON('/rckik/odebrane.json').catch(() => ({}))]);
  } catch (err) {
    $('status').hidden = false;
    $('status').textContent = 'Nie udało się wczytać listy lokali: ' + err.message;
    return;
  }
  drawScore();
  drawList();
  if (window.L) drawMap();
  else { $('status').hidden = false; $('status').textContent = 'Mapa się nie wczytała (brak internetu?). Lista poniżej działa.'; }

  // co minutę odśwież „otwarte / zamknięte” (bez ruszania rozwiniętych godzin)
  setInterval(() => {
    const opened = [...document.querySelectorAll('#list details[open]')].map(d => d.closest('.card').dataset.nr);
    drawList();
    opened.forEach(nr => document.querySelector(`.card[data-nr="${nr}"] details`)?.setAttribute('open', ''));
    if (map) refreshPins();
  }, 60_000);
})();
