// Strona /rckik: mapa lokali z kuponu „Oddaj krew! Odwiedź gastro”.
// Dane: lokale.json (z tools/rckik_lokale.py) i odebrane.json (zmienia workflow „RCKiK – odebrane”).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gmaps = adres => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(adres + ', Kraków');

let lokale = [], odebrane = {}, filter = 'todo', map, pins = new Map(); // klucz "lat,lon" → {marker, nrs}
const isDone = nr => Object.hasOwn(odebrane, String(nr));

async function getJSON(url){
  const r = await fetch(url, {cache:'no-cache'});
  if (!r.ok) throw new Error(url + ': ' + r.status);
  return r.json();
}

function popupHTML(nrs){
  return nrs.map(nr => {
    const l = lokale.find(x => x.nr === nr), d = isDone(nr);
    return `<div class="pop"><b>${nr}. ${esc(l.nazwa)}</b><span class="tag ${d ? 'done' : ''}">${d ? 'odebrane' : 'do odebrania'}</span>
      <div>${esc(l.oferta)}</div>
      <div><a href="${gmaps(l.adresy[0].adres)}" target="_blank" rel="noopener">Google Maps</a></div></div>`;
  }).join('');
}

function pinIcon(nrs){
  const allDone = nrs.every(isDone);
  const label = nrs.map(nr => isDone(nr) && !allDone ? `<s>${nr}</s>` : nr).join('·');
  return L.divIcon({className:'', html:`<div class="pin ${allDone ? 'done' : ''}">${allDone ? '✓ ' : ''}${label}</div>`, iconSize:[0, 0]});
}

function drawMap(){
  map = L.map('map', {scrollWheelZoom:false}).setView([50.055, 19.94], 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution:'© OpenStreetMap contributors', maxZoom:19}).addTo(map);
  map.on('focus', () => map.scrollWheelZoom.enable()); // kółko myszy zoomuje dopiero po kliknięciu w mapę
  map.on('blur', () => map.scrollWheelZoom.disable());

  for (const l of lokale) for (const a of l.adresy) {
    if (a.lat == null) continue;
    const key = a.lat + ',' + a.lon;
    if (!pins.has(key)) pins.set(key, {nrs:[], latlng:[a.lat, a.lon]});
    const p = pins.get(key);
    if (!p.nrs.includes(l.nr)) p.nrs.push(l.nr);
  }
  const bounds = [];
  for (const p of pins.values()) {
    p.marker = L.marker(p.latlng, {icon:pinIcon(p.nrs), zIndexOffset:p.nrs.every(isDone) ? -100 : 0})
      .bindPopup(() => popupHTML(p.nrs)).addTo(map);
    bounds.push(p.latlng);
  }
  map.fitBounds(bounds, {padding:[30, 30], maxZoom:14});
}

function focusLokal(nr){
  const p = [...pins.values()].find(p => p.nrs.includes(nr));
  if (!p) return;
  $('map').scrollIntoView({behavior:'smooth', block:'center'});
  map.flyTo(p.latlng, 16, {duration:.8});
  map.once('moveend', () => p.marker.openPopup());
}

function drawList(){
  const items = lokale.filter(l => filter === 'all' || (filter === 'done') === isDone(l.nr));
  $('list').innerHTML = items.length ? items.map(l => {
    const d = isDone(l.nr), when = odebrane[String(l.nr)];
    return `<li class="card ${d ? 'done' : ''}" tabindex="0" data-nr="${l.nr}">
      <span class="nr">${l.nr}</span>
      <span class="name">${esc(l.nazwa)}</span>
      <span class="offer">${esc(l.oferta)}</span>
      <span class="addr">${l.adresy.map(a => `<a href="${gmaps(a.adres)}" target="_blank" rel="noopener">${esc(a.adres)}</a>`).join(' · ')}
        ${d ? `<span class="when">· odebrane${when ? ' ' + new Date(when).toLocaleDateString('pl-PL') : ''}</span>` : ''}</span>
    </li>`;
  }).join('') : `<li class="empty">${filter === 'done' ? 'Jeszcze nic.' : 'Wszystko odebrane. Brawo!'}</li>`;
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
  if (e.target.closest('a')) return; // link do Google Maps działa normalnie
  const c = e.target.closest('.card');
  if (c) focusLokal(Number(c.dataset.nr));
});
$('list').addEventListener('keydown', e => {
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
})();
