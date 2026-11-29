// Strona /music: logowanie Spotify bez serwera (Authorization Code + PKCE).
//
// CLIENT_ID jest publiczny i może być w kodzie strony.
// Client SECRET NIGDY tu nie trafia: PKCE go nie potrzebuje, a wszystko na GitHub Pages jest publiczne.
//
// W Spotify Developer Dashboard → Twoja aplikacja → Settings → Redirect URIs dodaj DOKŁADNIE:
//   https://pawkoyapko.com/music/
//   http://127.0.0.1:8080/music/     (do testów lokalnych; Spotify nie przyjmuje "localhost")
const CLIENT_ID = '1f2803f21e7e4aafa0ffb6c4b7b99bd2';
const SCOPES = 'user-top-read user-read-currently-playing';

const REDIRECT_URI = location.origin + '/music/';
const API = 'https://api.spotify.com/v1';
const store = sessionStorage; // znika po zamknięciu karty

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function showMsg(text){ $('msg').textContent = text; $('msg').hidden = false; }

// ---------- PKCE ----------
function randomString(len){
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(len)), b => chars[b % chars.length]).join('');
}
async function challengeFor(verifier){
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function login(){
  if (!CLIENT_ID) { showMsg('Brakuje CLIENT_ID: wpisz go na górze pliku music/music.js.'); return; }
  const verifier = randomString(64), state = randomString(16);
  store.setItem('pkce_verifier', verifier);
  store.setItem('pkce_state', state);
  const q = new URLSearchParams({
    response_type:'code', client_id:CLIENT_ID, scope:SCOPES, redirect_uri:REDIRECT_URI,
    code_challenge_method:'S256', code_challenge:await challengeFor(verifier), state,
  });
  location.href = 'https://accounts.spotify.com/authorize?' + q;
}

async function tokenRequest(params){
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({client_id:CLIENT_ID, ...params}),
  });
  if (!res.ok) throw new Error('token ' + res.status);
  const t = await res.json();
  store.setItem('access_token', t.access_token);
  if (t.refresh_token) store.setItem('refresh_token', t.refresh_token);
  store.setItem('expires_at', Date.now() + (t.expires_in - 60) * 1000);
}

// Powrót ze Spotify: ?code=... albo ?error=...
async function handleRedirect(){
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return;
  history.replaceState(null, '', location.pathname); // usuń kod z paska adresu
  if (q.get('error')) { showMsg(q.get('error') === 'access_denied' ? 'Logowanie anulowane.' : 'Spotify zwrócił błąd: ' + q.get('error')); return; }
  if (q.get('state') !== store.getItem('pkce_state')) { showMsg('Coś się nie zgadza z logowaniem, spróbuj jeszcze raz.'); return; }
  await tokenRequest({grant_type:'authorization_code', code:q.get('code'), redirect_uri:REDIRECT_URI, code_verifier:store.getItem('pkce_verifier')});
  store.removeItem('pkce_verifier'); store.removeItem('pkce_state');
}

async function token(){
  if (Date.now() > Number(store.getItem('expires_at')) && store.getItem('refresh_token')) {
    await tokenRequest({grant_type:'refresh_token', refresh_token:store.getItem('refresh_token')});
  }
  return store.getItem('access_token');
}

async function api(path){
  const res = await fetch(API + path, {headers:{Authorization:'Bearer ' + await token()}});
  if (res.status === 204) return null; // nic nie gra
  if (res.status === 401) { logout(); throw new Error('Sesja wygasła, zaloguj się ponownie.'); }
  if (res.status === 403) throw new Error('Spotify nie wpuszcza tego konta. Aplikacja jest w trybie deweloperskim: dodaj to konto w Dashboard → User Management.');
  if (!res.ok) throw new Error('Spotify API: ' + res.status);
  return res.json();
}

function logout(){
  ['access_token', 'refresh_token', 'expires_at'].forEach(k => store.removeItem(k));
  showPeople();
}

// ---------- widok ----------
// Dwa tryby: 'people' = nasze dane z /music/people.json (aktualizuje je GitHub Action),
//            'me'     = dane zalogowanego gościa, prosto z API Spotify.
let mode = null, people = [], person = null, range = 'short_term';

const smallest = (imgs, min = 64) => (imgs || []).slice().reverse().find(i => (i.width || 0) >= min)?.url || imgs?.[0]?.url;
// Ten sam kształt, który zapisuje tools/spotify_fetch.py
const normTrack = t => ({name:t.name, artists:t.artists.map(a => a.name).join(', '), image:smallest(t.album?.images), url:t.external_urls.spotify});
const normArtist = a => ({name:a.name, image:smallest(a.images, 160), url:a.external_urls.spotify});

function renderLists(tracks, artists){
  $('tracks').innerHTML = tracks.length ? tracks.map(t => `
    <li><img src="${esc(t.image || '/img/jablko-180.png')}" alt="" loading="lazy">
      <a href="${esc(t.url)}" target="_blank" rel="noopener">
        <span class="title">${esc(t.name)}</span>
        <span class="sub">${esc(t.artists)}</span>
      </a></li>`).join('') : '<li class="empty">Za mało słuchania w tym okresie.</li>';
  $('artists').innerHTML = artists.length ? artists.map(a => `
    <li><a href="${esc(a.url)}" target="_blank" rel="noopener">
      <img src="${esc(a.image || '/img/jablko-180.png')}" alt="" loading="lazy">
      <span class="name">${esc(a.name)}</span></a></li>`).join('') : '<li class="empty">Brak danych.</li>';
}

async function selectRange(r){
  range = r;
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.range === r));
  if (mode === 'me') {
    const [t, a] = await Promise.all([
      api(`/me/top/tracks?limit=10&time_range=${r}`),
      api(`/me/top/artists?limit=9&time_range=${r}`),
    ]);
    renderLists(t.items.map(normTrack), a.items.map(normArtist));
  } else {
    const top = person.top[r] || {tracks:[], artists:[]};
    renderLists(top.tracks, top.artists);
  }
}

function nowLine(t, label, live){
  $('now').hidden = !t;
  if (t) $('now').innerHTML = `${live ? '<span class="eq"><i></i><i></i><i></i></span>' : ''}
    <img src="${esc(t.image || '/img/jablko-180.png')}" alt="">
    <span>${label}: <b>${esc(t.name)}</b> — ${esc(t.artists)}</span>`;
}

const ago = iso => {
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return 'przed chwilą';
  if (min < 60) return `${min} min temu`;
  if (min < 48 * 60) return `${Math.round(min / 60)} godz. temu`;
  return new Date(iso).toLocaleDateString('pl-PL');
};

async function getJSON(url){
  try {
    const r = await fetch(url, {cache:'no-cache'});
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

async function loadPeople(){
  const data = await getJSON('/music/people.json');
  if (data?.people?.length) return data.people;
  const me = await getJSON('/music/me.json'); // stary format, zanim workflow zapisze people.json
  return me ? [{id:'me', ...me}] : [];
}

function selectPerson(id){
  person = people.find(p => p.id === id) || people[0];
  document.querySelectorAll('#people button').forEach(b => b.setAttribute('aria-selected', b.dataset.id === person.id));
  nowLine(person.recent?.[0], 'ostatnio grało', false);
  $('updated').textContent = 'aktualizacja: ' + ago(person.updated_at);
  selectRange(range);
}

function showPeople(){
  mode = 'people';
  $('hero').hidden = false;
  $('logout').hidden = true;
  $('intro-owner').hidden = !people.length;
  $('intro-guest').hidden = !!people.length;
  if (!people.length) { $('me').hidden = true; return; }
  $('me').hidden = false;
  $('hello').textContent = people.length > 1 ? 'czego słuchamy.' : 'czego słucham.';
  $('updated').hidden = false;
  $('people').hidden = people.length < 2;
  $('people').innerHTML = people.map(p =>
    `<button role="tab" data-id="${esc(p.id)}" aria-selected="false">${esc(p.name)}</button>`).join('');
  selectPerson(decodeURIComponent(location.hash.slice(1)));
}

async function showMe(){
  const me = await api('/me');
  mode = 'me';
  $('hello').textContent = `cześć, ${me.display_name || me.id}.`;
  $('hero').hidden = true; $('me').hidden = false; $('logout').hidden = false; $('updated').hidden = true; $('people').hidden = true;
  const [, now] = await Promise.all([selectRange('short_term'), api('/me/player/currently-playing').catch(() => null)]);
  nowLine(now?.is_playing && now.item ? normTrack(now.item) : null, 'teraz', true);
  scrollTo(0, 0);
}

// ---------- start ----------
$('login').addEventListener('click', login);
$('logout').addEventListener('click', logout);
$('people').addEventListener('click', e => {
  const b = e.target.closest('button[data-id]');
  if (!b) return;
  history.replaceState(null, '', '#' + b.dataset.id); // link do konkretnej osoby: /music/#imie
  selectPerson(b.dataset.id);
});
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-range]');
  if (b) selectRange(b.dataset.range).catch(err => showMsg(err.message));
});

(async () => {
  people = await loadPeople();
  try {
    await handleRedirect();
    if (store.getItem('access_token')) { await showMe(); return; }
  } catch (err) {
    ['access_token', 'refresh_token', 'expires_at'].forEach(k => store.removeItem(k));
    showMsg(err.message);
  }
  showPeople();
})();
