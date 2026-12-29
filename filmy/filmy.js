// Strona /filmy: regał z filmami do obejrzenia w środku wypożyczalni.
// Oficjalne filmy: /filmy/filmy.json (dopisywane w repo).
// W przeglądarce (localStorage): kolejność pudełek i filmy dodane ze strony (puste pudełka z naklejką).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = n => String(n).padStart(2, '0');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const KLUCZ_KOLEJNOSC = 'filmy-kolejnosc';
const KLUCZ_MOJE = 'filmy-moje';
const wczytaj = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const zapisz = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let oficjalne = [];       // z filmy.json
let moje = wczytaj(KLUCZ_MOJE, []);   // dodane ze strony
let kolejnosc = [];       // id w kolejności na regałach
let filmy = new Map();    // id → film
let strona = 0;
let uklad = {cols: 4, rows: 2, cap: 8};

// ---------- tło: wnętrze wypożyczalni (SVG, potem rozmyte w CSS) ----------
function scena(){
  let s = 12345;
  const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const kol = ['#c4161c','#1d4fa0','#e8b21c','#2c8a4b','#e2e2e2','#7a2a8c','#e0661c','#101010','#3aa0c8','#b8862a'];
  let o = `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1719"/><stop offset="1" stop-color="#0f0c0d"/></linearGradient>
    <linearGradient id="pd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3234"/><stop offset="1" stop-color="#161214"/></linearGradient>
    <radialGradient id="sw"><stop offset="0" stop-color="#fff4d8" stop-opacity=".45"/><stop offset="1" stop-color="#fff4d8" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1600" height="660" fill="url(#sc)"/>
  <rect width="1600" height="110" fill="#0a0809"/>`;
  // regały pod ścianą, pełne pudełek
  for (let x = 10; x < 1600; x += 250){
    o += `<rect x="${x}" y="215" width="236" height="420" fill="#0b0b0c"/>`;
    for (let row = 0; row < 5; row++){
      const y = 228 + row * 80;
      for (let cx = x + 8; cx < x + 222; cx += 25){
        if (r() < .08) continue;
        o += `<rect x="${cx}" y="${y}" width="21" height="62" fill="${kol[Math.floor(r() * kol.length)]}" opacity="${(.55 + r() * .4).toFixed(2)}"/>`;
      }
      o += `<rect x="${x}" y="${y + 64}" width="236" height="7" fill="#2b2b2e"/>`;
    }
  }
  // czerwony pas z działami na ścianie
  o += `<rect y="148" width="1600" height="50" fill="#c4161c"/>
  <text x="800" y="183" fill="#fff" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="26" letter-spacing="8" text-anchor="middle">NOWOŚCI • AKCJA • SCI-FI • KOMEDIE • HORRORY • DVD • BLU-RAY • HITY</text>`;
  // świetlówki
  for (const x of [200, 600, 1000, 1400]){
    o += `<ellipse cx="${x}" cy="90" rx="320" ry="170" fill="url(#sw)"/><rect x="${x - 120}" y="52" width="240" height="14" rx="3" fill="#fffaf0"/>`;
  }
  // podłoga z odbiciami świateł
  o += `<rect y="635" width="1600" height="265" fill="url(#pd)"/>`;
  for (const x of [200, 600, 1000, 1400]) o += `<ellipse cx="${x}" cy="760" rx="150" ry="18" fill="#fff4d8" opacity=".08"/>`;
  // wyspa na środku sklepu
  o += `<rect x="420" y="560" width="520" height="170" fill="#0d0c0d"/><rect x="420" y="552" width="520" height="10" fill="#c4161c"/>`;
  for (let cx = 432; cx < 925; cx += 31) o += `<rect x="${cx}" y="574" width="26" height="40" fill="${kol[Math.floor(r() * kol.length)]}" opacity=".75"/>`;
  // lada z kasą
  o += `<rect x="1240" y="600" width="380" height="170" fill="#8e1015"/><rect x="1230" y="588" width="400" height="16" fill="#222"/>
  <rect x="1300" y="520" width="80" height="60" rx="4" fill="#1a1a1c"/><rect x="1306" y="526" width="68" height="46" fill="#3c6b8a" opacity=".7"/>`;
  // ludzie
  const czlowiek = (x, base, k, kolor) => {
    const t = base - 240 * k;
    return `<g fill="${kolor}"><circle cx="${x}" cy="${t + 22*k}" r="${20*k}"/>
      <path d="M${x - 38*k} ${t + 64*k} Q${x} ${t + 44*k} ${x + 38*k} ${t + 64*k} L${x + 32*k} ${base - 110*k} L${x + 24*k} ${base} H${x + 5*k} L${x} ${base - 100*k} L${x - 5*k} ${base} H${x - 24*k} L${x - 32*k} ${base - 110*k}Z"/></g>`;
  };
  o += czlowiek(1470, 640, .95, '#2a2023');            // za ladą
  o += czlowiek(250, 760, 1.05, '#3b2f45');
  o += czlowiek(330, 770, .82, '#4a2a2c');             // dziecko obok
  o += czlowiek(1080, 750, 1.0, '#26313d');
  o += czlowiek(780, 700, .72, '#3a3a2c');             // dalej, przy wyspie
  return o + '</svg>';
}

// ---------- obrazki na okładkach ----------
const gwiazdy = (n, h, ziarno) => {
  let s = ziarno, out = '';
  const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < n; i++) out += `<circle cx="${(r()*200).toFixed(1)}" cy="${(r()*h).toFixed(1)}" r="${(r()*.9+.2).toFixed(2)}" fill="#fff" opacity="${(r()*.6+.3).toFixed(2)}"/>`;
  return out;
};
let nrSvg = 0; // unikalne id gradientów, bo ta sama okładka bywa na stronie dwa razy
const MOTYWY = {
  mars: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14030a"/><stop offset=".55" stop-color="#6b0f12"/><stop offset="1" stop-color="#f06a1d"/></linearGradient>
      <radialGradient id="${p}P" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#ffb070"/><stop offset=".55" stop-color="#d9431a"/><stop offset="1" stop-color="#5a0d0a"/></radialGradient>
      <linearGradient id="${p}G" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f1d0f"/><stop offset="1" stop-color="#2a0505"/></linearGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>${gwiazdy(40, 90, 7)}
    <circle cx="140" cy="70" r="46" fill="url(#${p}P)"/>
    <path d="M118 52q14 4 30 0M112 74q20 6 46 2M122 96q12 3 30-2" stroke="#7a1a0c" stroke-width="2.5" fill="none" opacity=".55"/>
    <path d="M0 150 L30 128 L48 140 L76 112 L96 136 L120 120 L150 142 L178 118 L200 134 V200 H0Z" fill="#5e1209"/>
    <path d="M70 160 L100 108 L130 160Z" fill="#2b0606"/><path d="M100 108 L130 160 H112Z" fill="#7d1b0d"/>
    <path d="M0 162 Q100 148 200 164 V200 H0Z" fill="url(#${p}G)"/>`,
  wyspa: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#020611"/><stop offset=".7" stop-color="#0c2140"/><stop offset="1" stop-color="#16395c"/></linearGradient>
      <radialGradient id="${p}Z" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#5dff9a" stop-opacity=".75"/><stop offset="1" stop-color="#5dff9a" stop-opacity="0"/></radialGradient>
      <linearGradient id="${p}M" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9c8de" stop-opacity="0"/><stop offset=".5" stop-color="#b9c8de" stop-opacity=".35"/><stop offset="1" stop-color="#b9c8de" stop-opacity="0"/></linearGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>${gwiazdy(30, 110, 3)}
    <circle cx="40" cy="38" r="13" fill="#f1ecd6"/><circle cx="45" cy="34" r="12" fill="#081429"/>
    <path d="M128 92 L200 60 V88Z" fill="#fff6c8" opacity=".22"/>
    <ellipse cx="96" cy="128" rx="70" ry="26" fill="url(#${p}Z)"/>
    <path d="M14 150 Q30 132 52 130 L60 118 H76 V108 H130 V118 L140 116 Q170 126 188 150Z" fill="#050a12"/>
    <rect x="80" y="100" width="44" height="10" fill="#050a12"/>
    ${[84,92,100,108,116].map(x => `<rect x="${x}" y="112" width="3" height="4" fill="#ffd77a" opacity=".8"/>`).join('')}
    <rect x="124" y="80" width="5" height="38" fill="#050a12"/><rect x="122" y="78" width="9" height="5" fill="#050a12"/>
    <circle cx="126.5" cy="86" r="2.5" fill="#fff6c8"/>
    <path d="M0 150 H200 V200 H0Z" fill="#06101e"/>
    <path d="M0 154 H200 M10 162 H160 M40 172 H200 M0 184 H120" stroke="#2c5a86" stroke-width="1" opacity=".6"/>
    <rect y="132" width="200" height="34" fill="url(#${p}M)"/>`,
  inny: (p, k) => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0418"/><stop offset=".6" stop-color="#3a0b4a"/><stop offset="1" stop-color="${k}"/></linearGradient>
      <linearGradient id="${p}S" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe066"/><stop offset="1" stop-color="${k}"/></linearGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>${gwiazdy(30, 100, 11)}
    <circle cx="100" cy="120" r="54" fill="url(#${p}S)"/>
    ${[96,106,116,126,136,146].map((y, i) => `<rect x="40" y="${y}" width="120" height="${2 + i}" fill="#1a0726"/>`).join('')}
    <path d="M0 140 H200 V200 H0Z" fill="#12041c"/>
    ${[-120,-80,-40,0,40,80,120].map(d => `<path d="M100 140 L${100 + d*2.2} 200" stroke="${k}" stroke-width=".8" opacity=".7"/>`).join('')}`,
};
const obrazek = f => `<svg class="art" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${(MOTYWY[f.motyw] || MOTYWY.inny)('g' + (nrSvg++), f.kolor || '#ff3e8a')}</svg>`;
const nowy = f => f.dodano && (Date.now() - new Date(f.dodano)) < 14 * 864e5;

// ---------- pudełka ----------
function pudelko(f){
  if (f.wlasny) return `<button class="pudelko wlasny" data-id="${esc(f.id)}" aria-label="${esc(f.tytul)} – puste pudełko, kaseta wypożyczona">
      <span class="plastik"><span class="piasta"></span>
        <span class="naklejka-reczna">${esc(f.tytul)}${f.rok ? `<small>${esc(f.rok)}</small>` : ''}</span>
        <span class="wypozyczony">WYPOŻYCZONY</span></span></button>`;
  const obejrzany = f.status === 'obejrzane';
  return `<button class="pudelko${obejrzany ? ' obejrzany' : ''}" data-id="${esc(f.id)}" style="--k:${esc(f.kolor || '#ff3e8a')}" aria-label="${esc(f.tytul)} (${f.rok}) – pokaż tył okładki">
    <span class="okladka">
      <span class="obsada">${(f.obsada || []).slice(0, 2).map(esc).join('<br>')}</span>
      ${obrazek(f)}
      <span class="dol">
        <span class="tytul">${esc(f.tytul)}</span>
        ${f.pl ? `<span class="pl">${esc(f.pl)}</span>` : ''}
      </span>
      ${f.kategoria ? `<span class="wiek">${esc(f.kategoria)}</span>` : ''}
      ${obejrzany ? `<span class="obejrzany-tag">OBEJRZANY${f.ocena ? ` ${esc(f.ocena)}/10` : ''}</span>`
        : nowy(f) ? '<span class="nowosc">NOWOŚĆ</span>' : ''}
      <span class="blysk"></span>
    </span></button>`;
}

// ---------- ile mieści się na regale ----------
function policzUklad(){
  // miejsce na regał minus jego ramy i listwy z przyciskami; regał potem obejmuje tylko półki,
  // a wokół widać sklep
  const m = $('miejsce'), reg = document.querySelector('.regal');
  const rama = reg.offsetWidth - reg.clientWidth;                      // obie ramy
  const gora = document.querySelector('.regal-gora').offsetHeight + document.querySelector('.regal-dol').offsetHeight;
  const waski = innerWidth < 560;
  const W = Math.min(m.clientWidth - rama - 16 - (waski ? 0 : 48), 1180);
  const H = m.clientHeight - rama - gora - 8 - (waski ? 0 : 16);
  const gap = waski ? 10 : 22, minW = waski ? 96 : 132, maxW = waski ? 150 : 172;
  const cols = Math.max(2, Math.floor((W + gap) / (minW + gap)));
  const cw = Math.floor(Math.min(maxW, (W - (cols - 1) * gap) / cols));
  const rowH = Math.ceil(cw / .7) + 14 + 22;   // pudełko + odstęp nad nim + listwa z cenówką
  const rows = Math.max(1, Math.floor(H / rowH));
  return {cols, rows, cap: cols * rows, cw, gap, w: cols * cw + (cols - 1) * gap, h: rows * rowH};
}

function ileStron(){
  const n = kolejnosc.length;
  // pełny ostatni regał → doklej pusty, żeby było gdzie postawić kolejne
  return Math.max(1, Math.ceil(n / uklad.cap) + (n > 0 && n % uklad.cap === 0 ? 1 : 0));
}

function rysuj(){
  uklad = policzUklad();
  const strony = ileStron();
  strona = Math.min(Math.max(0, strona), strony - 1);
  const el = $('polki');
  el.style.setProperty('--cols', uklad.cols);
  el.style.setProperty('--cw', uklad.cw + 'px');
  el.style.setProperty('--gap', uklad.gap + 'px');
  el.style.setProperty('--w', uklad.w + 'px');
  el.style.setProperty('--h', uklad.h + 'px');
  nrSvg = 0;
  let html = '';
  for (let r = 0; r < uklad.rows; r++){
    html += '<div class="rzad">';
    for (let c = 0; c < uklad.cols; c++){
      const i = strona * uklad.cap + r * uklad.cols + c;
      const f = filmy.get(kolejnosc[i]);
      html += f
        ? `<div class="slot" data-i="${i}">${pudelko(f)}<span class="cenowka">${esc(f.tytul)}${f.rok ? ` · ${esc(f.rok)}` : ''}</span></div>`
        : `<div class="slot pusty" data-i="${i}"><button class="wolne" aria-label="Wolne miejsce – dodaj film"><span>+</span></button><span class="cenowka"></span></div>`;
    }
    html += '</div>';
  }
  el.innerHTML = html;
  $('strona').textContent = `regał ${strona + 1} z ${strony}`;
  $('wstecz').disabled = strona === 0;
  $('dalej').disabled = strona >= strony - 1;
  const doObejrzenia = [...filmy.values()].filter(f => f.status !== 'obejrzane').length;
  $('ile').textContent = `${doObejrzenia} do obejrzenia`;
  $('losuj').disabled = doObejrzenia === 0;
}
const naStrone = s => { strona = s; rysuj(); };

// ---------- dane ----------
function zbuduj(){
  // pudełko ze strony znika, gdy ten sam tytuł pojawi się w filmy.json (i oddaje mu swoje miejsce)
  const tytuly = new Map();
  for (const f of oficjalne){ tytuly.set(norm(f.tytul), f.id); if (f.pl) tytuly.set(norm(f.pl), f.id); }
  const zamiana = new Map();
  const zostaja = [];
  for (const m of moje){
    const off = tytuly.get(norm(m.tytul));
    if (off) zamiana.set(m.id, off); else zostaja.push(m);
  }
  if (zostaja.length !== moje.length){ moje = zostaja; zapisz(KLUCZ_MOJE, moje); }

  filmy = new Map([...oficjalne, ...moje.map(m => ({...m, wlasny: true}))].map(f => [f.id, f]));
  const zapisana = wczytaj(KLUCZ_KOLEJNOSC, []).map(id => zamiana.get(id) || id);
  const widziane = new Set();
  kolejnosc = [];
  for (const id of [...zapisana, ...filmy.keys()]){
    if (filmy.has(id) && !widziane.has(id)){ widziane.add(id); kolejnosc.push(id); }
  }
}
const zapiszKolejnosc = () => zapisz(KLUCZ_KOLEJNOSC, kolejnosc);

// ---------- okna ----------
function pokazFilm(f){
  if (f.wlasny) return pokazWlasny(f);
  const czas = f.minuty ? `${Math.floor(f.minuty / 60)}:${pad(f.minuty % 60)}` : '';
  $('oknoTresc').innerHTML = `
    <div class="okno-gora" style="--k:${esc(f.kolor || '#ff3e8a')}">${obrazek(f)}
      <h2>${esc(f.tytul)}</h2>${f.pl ? `<p class="okno-pl">${esc(f.pl)}</p>` : ''}</div>
    <div class="okno-tresc">
      <p class="opis">${esc(f.opis || '')}</p>
      <dl class="dane">
        ${f.rezyser ? `<dt>reżyseria</dt><dd>${esc(f.rezyser)}</dd>` : ''}
        ${f.obsada?.length ? `<dt>obsada</dt><dd>${f.obsada.map(esc).join(', ')}</dd>` : ''}
        <dt>rok</dt><dd>${f.rok}</dd>
        ${czas ? `<dt>czas</dt><dd>${czas} (${f.minuty} min)</dd>` : ''}
        ${f.gatunek ? `<dt>gatunek</dt><dd>${esc(f.gatunek)}</dd>` : ''}
        <dt>status</dt><dd>${f.status === 'obejrzane'
          ? `obejrzany${f.obejrzano ? ` ${esc(f.obejrzano)}` : ''}${f.ocena ? ` · ocena ${esc(f.ocena)}/10` : ''}`
          : `czeka na półce${f.dodano ? ` od ${esc(f.dodano)}` : ''}`}</dd>
        ${f.notatka ? `<dt>notatka</dt><dd>${esc(f.notatka)}</dd>` : ''}
      </dl>
    </div>`;
  $('okno').showModal();
}

function jsonDoRepo(f){
  const id = norm(f.tytul).replace(/ /g, '-') || 'film';
  const o = {id, tytul: f.tytul, pl: '', rok: f.rok || 0, rezyser: '', obsada: [], minuty: 0, gatunek: '', opis: f.notatka || '', kolor: '#ff3e8a', status: 'do-obejrzenia', dodano: f.dodano};
  return JSON.stringify(o, null, 1).replace(/\n/g, '\n  ');
}

function pokazWlasny(f){
  $('oknoTresc').innerHTML = `
    <div class="okno-tresc wlasny-okno">
      <div class="naklejka-reczna duza">${esc(f.tytul)}${f.rok ? `<small>${esc(f.rok)}</small>` : ''}</div>
      <p class="pomoc">Puste pudełko: kaseta wypożyczona. Ten film jest zapisany tylko w tej przeglądarce. Dopisz go do <code>filmy/filmy.json</code> w repo, a w tym miejscu stanie prawdziwa okładka (a to pudełko samo zniknie).</p>
      ${f.notatka ? `<p class="opis">${esc(f.notatka)}</p>` : ''}
      <dl class="dane"><dt>dodano</dt><dd>${esc(f.dodano)}</dd></dl>
      <div class="formularz-dol">
        <button class="btn" id="usun">zdejmij z półki</button>
        <button class="btn czerwony" id="kopiuj">skopiuj wpis do filmy.json</button>
      </div>
    </div>`;
  $('kopiuj').onclick = async () => {
    try { await navigator.clipboard.writeText(jsonDoRepo(f)); $('kopiuj').textContent = 'skopiowane ✓'; }
    catch { prompt('Skopiuj ręcznie:', jsonDoRepo(f).replace(/\s*\n\s*/g, ' ')); }
  };
  $('usun').onclick = () => {
    if (!confirm(`Zdjąć „${f.tytul}” z półki?`)) return;
    moje = moje.filter(m => m.id !== f.id); zapisz(KLUCZ_MOJE, moje);
    kolejnosc = kolejnosc.filter(id => id !== f.id); zapiszKolejnosc();
    zbuduj(); rysuj(); $('okno').close();
  };
  $('okno').showModal();
}

let wstawNa = null; // gdzie postawić nowe pudełko (indeks), null = na końcu
function otworzDodawanie(i = null){
  wstawNa = i;
  $('nowyForm').reset();
  $('nowy').returnValue = '';
  $('nowy').showModal();
}
$('anuluj').addEventListener('click', () => $('nowy').close('anuluj'));
$('nowy').addEventListener('close', () => {
  if ($('nowy').returnValue !== 'ok') return;
  const d = new FormData($('nowyForm'));
  const tytul = String(d.get('tytul') || '').trim();
  if (!tytul) return;
  const f = {id: 'moj-' + Date.now().toString(36), tytul, dodano: new Date().toISOString().slice(0, 10)};
  const rok = parseInt(d.get('rok'), 10); if (rok) f.rok = rok;
  const notatka = String(d.get('notatka') || '').trim(); if (notatka) f.notatka = notatka;
  moje.push(f); zapisz(KLUCZ_MOJE, moje);
  const gdzie = Math.min(wstawNa ?? kolejnosc.length, kolejnosc.length);
  kolejnosc.splice(gdzie, 0, f.id); zapiszKolejnosc();
  zbuduj();
  strona = Math.floor(kolejnosc.indexOf(f.id) / uklad.cap);
  rysuj();
  const el = document.querySelector(`.pudelko[data-id="${f.id}"]`);
  el?.classList.add('blyska'); setTimeout(() => el?.classList.remove('blyska'), 1600);
});
for (const d of [$('okno'), $('nowy')]) d.addEventListener('click', e => { if (e.target === d) d.close(); }); // klik w tło zamyka

// ---------- przestawianie (przeciągnij pudełko) i przewijanie regałów (przesuń palcem) ----------
let gest = null, bezKliku = false;
function startPrzeciagania(){
  const g = gest; g.tryb = 'drag';
  clearTimeout(g.timer);
  const r = g.el.getBoundingClientRect();
  g.dx = g.x - r.left; g.dy = g.y - r.top;
  g.duch = g.el.cloneNode(true);
  g.duch.classList.add('duch');
  Object.assign(g.duch.style, {width: r.width + 'px', height: r.height + 'px'});
  document.body.appendChild(g.duch);
  g.el.closest('.slot').classList.add('zrodlo');
  document.body.classList.add('przeciaganie');
  navigator.vibrate?.(15);
  ruszDucha(g.x, g.y);
}
function ruszDucha(x, y){
  const g = gest;
  g.duch.style.transform = `translate(${x - g.dx}px,${y - g.dy}px) rotate(-4deg) scale(1.06)`;
  const cel = document.elementFromPoint(x, y);
  document.querySelectorAll('.slot.cel').forEach(s => s.classList.remove('cel'));
  cel?.closest('.slot:not(.zrodlo)')?.classList.add('cel');
  // przytrzymanie nad strzałką przerzuca na sąsiedni regał
  const strz = cel?.closest('.strzalka:not(:disabled)');
  if (strz !== g.strz){
    clearTimeout(g.timerStrz); g.strz = strz;
    if (strz) g.timerStrz = setTimeout(() => { g.strz = null; strz.click(); }, 550);
  }
}
function koniecPrzeciagania(x, y){
  const g = gest;
  clearTimeout(g.timerStrz);
  g.duch.remove();
  document.body.classList.remove('przeciaganie');
  const slot = document.elementFromPoint(x, y)?.closest('.slot');
  const skad = kolejnosc.indexOf(g.id);
  if (slot && skad >= 0){
    let dokad = Math.min(+slot.dataset.i, kolejnosc.length - 1);
    if (dokad !== skad){
      kolejnosc.splice(skad, 1);
      kolejnosc.splice(dokad, 0, g.id);
      zapiszKolejnosc();
    }
  }
  rysuj();
}

const polki = $('polki');
polki.addEventListener('pointerdown', e => {
  if (e.button !== 0 || gest) return;
  const el = e.target.closest('.pudelko');
  gest = {el, id: el?.dataset.id, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, tryb: 'czeka', mysz: e.pointerType === 'mouse', pid: e.pointerId};
  if (el && !gest.mysz) gest.timer = setTimeout(() => gest?.tryb === 'czeka' && startPrzeciagania(), 380);
});
addEventListener('pointermove', e => {
  if (!gest || e.pointerId !== gest.pid) return;
  gest.x = e.clientX; gest.y = e.clientY;
  const dx = gest.x - gest.x0, dy = gest.y - gest.y0, d = Math.hypot(dx, dy);
  if (gest.tryb === 'czeka'){
    if (gest.el && gest.mysz && d > 6) startPrzeciagania();
    else if (!gest.mysz && d > 10){ clearTimeout(gest.timer); gest.tryb = Math.abs(dx) > Math.abs(dy) ? 'swipe' : 'nic'; }
  } else if (gest.tryb === 'drag') ruszDucha(gest.x, gest.y);
});
const puszczone = e => {
  if (!gest || e.pointerId !== gest.pid) return;
  clearTimeout(gest.timer);
  const dx = gest.x - gest.x0;
  if (gest.tryb === 'drag'){ bezKliku = true; setTimeout(() => bezKliku = false, 0); koniecPrzeciagania(gest.x, gest.y); }
  else if (gest.tryb === 'swipe' && Math.abs(dx) > 50 && e.type === 'pointerup'){ bezKliku = true; setTimeout(() => bezKliku = false, 0); (dx < 0 ? $('dalej') : $('wstecz')).click(); }
  gest = null;
};
addEventListener('pointerup', puszczone);
addEventListener('pointercancel', e => { if (gest?.tryb === 'drag') return; puszczone(e); });
// w trakcie przeciągania palcem strona nie może się przewijać
addEventListener('touchmove', e => { if (gest?.tryb === 'drag') e.preventDefault(); }, {passive: false});
polki.addEventListener('contextmenu', e => { if (e.target.closest('.pudelko')) e.preventDefault(); });

polki.addEventListener('click', e => {
  if (bezKliku) return;
  const p = e.target.closest('.pudelko');
  if (p) return pokazFilm(filmy.get(p.dataset.id));
  const w = e.target.closest('.wolne');
  if (w) otworzDodawanie(+w.closest('.slot').dataset.i);
});

$('wstecz').addEventListener('click', () => naStrone(strona - 1));
$('dalej').addEventListener('click', () => naStrone(strona + 1));
$('dodaj').addEventListener('click', () => otworzDodawanie());
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.target.closest('input,textarea')) return;
  if (e.key === 'ArrowRight' && !$('dalej').disabled) naStrone(strona + 1);
  if (e.key === 'ArrowLeft' && !$('wstecz').disabled) naStrone(strona - 1);
});

// ---------- losowanie: szukanie po półce, potem tył wylosowanego ----------
$('losuj').addEventListener('click', async () => {
  const kandydaci = kolejnosc.filter(id => filmy.get(id).status !== 'obejrzane');
  if (!kandydaci.length) return;
  const wynik = kandydaci[Math.floor(Math.random() * kandydaci.length)];
  $('losuj').disabled = true;
  naStrone(Math.floor(kolejnosc.indexOf(wynik) / uklad.cap));
  const naRegale = [...polki.querySelectorAll('.pudelko')].filter(p => kandydaci.includes(p.dataset.id));
  if (!reduce && naRegale.length > 1){
    const kroki = 12 + naRegale.length + naRegale.findIndex(p => p.dataset.id === wynik);
    for (let i = 0; i <= kroki; i++){
      naRegale.forEach((p, j) => p.classList.toggle('szukam', j === i % naRegale.length));
      await sleep(60 + i * i * 1.1);
    }
  }
  const el = polki.querySelector(`.pudelko[data-id="${wynik}"]`);
  naRegale.forEach(p => p.classList.remove('szukam'));
  el.classList.add('blyska');
  await sleep(reduce ? 0 : 700);
  el.classList.remove('blyska');
  $('losuj').disabled = false;
  pokazFilm(filmy.get(wynik));
});

// ---------- start ----------
$('tlo').innerHTML = scena();
let poprzedniCap = 0;
new ResizeObserver(() => {
  // po zmianie rozmiaru zostań przy filmie, który był pierwszy na regale
  const pierwszy = strona * uklad.cap;
  const u = policzUklad();
  if (u.cap !== poprzedniCap){ strona = Math.floor(pierwszy / u.cap); poprzedniCap = u.cap; }
  rysuj();
}).observe($('miejsce'));

(async () => {
  try {
    const d = await (await fetch('/filmy/filmy.json', {cache: 'no-cache'})).json();
    oficjalne = d.filmy || [];
  } catch {
    $('ile').textContent = 'nie udało się wczytać filmy.json';
  }
  zbuduj();
  rysuj();
})();
