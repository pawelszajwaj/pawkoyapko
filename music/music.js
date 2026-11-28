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
  $('me').hidden = true; $('hero').hidden = false;
}

// ---------- widok ----------
const smallest = (imgs, min = 64) => (imgs || []).slice().reverse().find(i => (i.width || 0) >= min)?.url || imgs?.[0]?.url || '/img/jablko.jpg';

async function loadTop(range){
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.range === range));
  const [tracks, artists] = await Promise.all([
    api(`/me/top/tracks?limit=10&time_range=${range}`),
    api(`/me/top/artists?limit=9&time_range=${range}`),
  ]);
  $('tracks').innerHTML = tracks.items.length ? tracks.items.map(t => `
    <li><img src="${esc(smallest(t.album.images))}" alt="" loading="lazy">
      <a href="${esc(t.external_urls.spotify)}" target="_blank" rel="noopener">
        <span class="title">${esc(t.name)}</span>
        <span class="sub">${esc(t.artists.map(a => a.name).join(', '))}</span>
      </a></li>`).join('') : '<li class="empty">Za mało słuchania w tym okresie.</li>';
  $('artists').innerHTML = artists.items.length ? artists.items.map(a => `
    <li><a href="${esc(a.external_urls.spotify)}" target="_blank" rel="noopener">
      <img src="${esc(smallest(a.images, 160))}" alt="" loading="lazy">
      <span class="name">${esc(a.name)}</span></a></li>`).join('') : '<li class="empty">Brak danych.</li>';
}

async function loadNow(){
  const now = await api('/me/player/currently-playing').catch(() => null);
  const item = now?.is_playing && now.item;
  $('now').hidden = !item;
  if (item) $('now').innerHTML = `<span class="eq"><i></i><i></i><i></i></span>
    <img src="${esc(smallest(item.album?.images))}" alt="">
    <span>teraz: <b>${esc(item.name)}</b> — ${esc((item.artists || []).map(a => a.name).join(', '))}</span>`;
}

async function showMe(){
  const me = await api('/me');
  $('hello').textContent = `cześć, ${me.display_name || me.id}.`;
  $('hero').hidden = true; $('me').hidden = false;
  await Promise.all([loadTop('short_term'), loadNow()]);
}

// ---------- start ----------
$('login').addEventListener('click', login);
$('logout').addEventListener('click', logout);
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-range]');
  if (b) loadTop(b.dataset.range).catch(err => showMsg(err.message));
});

(async () => {
  try {
    await handleRedirect();
    if (store.getItem('access_token')) await showMe();
  } catch (err) {
    logout();
    showMsg(err.message);
  }
})();
