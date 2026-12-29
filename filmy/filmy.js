// Strona /filmy: regał z filmami do obejrzenia w środku wypożyczalni.
// Oficjalne filmy: /filmy/filmy.json (dopisywane w repo).
// W przeglądarce (localStorage): kolejność pudełek i filmy dodane ze strony (puste pudełka z naklejką).
// Ten sam plik obsługuje /filmy/filmweb/ („zaplecze”: moje oceny i „Chce zobaczyć” z Filmwebu,
// dane z /filmy/filmweb/dane.json, który codziennie odświeża tools/filmweb_fetch.py).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = n => String(n).padStart(2, '0');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const KLUCZ_KOLEJNOSC = 'filmy-kolejnosc';
const KLUCZ_MOJE = 'filmy-moje';
const KLUCZ_OBEJRZANE = 'filmy-obejrzane';   // id → data, zaznaczone w tej przeglądarce
const wczytaj = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const zapisz = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let oficjalne = [];       // z filmy.json
let komentarzeFw = new Map();  // „tytuł|rok” → mój komentarz z Filmwebu (tylko tekst, status filmu się nie zmienia)
const kluczFilmu = (t, rok) => norm(t) + '|' + (rok || '');
let moje = wczytaj(KLUCZ_MOJE, []);   // dodane ze strony
let obejrzaneTu = wczytaj(KLUCZ_OBEJRZANE, {});
let kolejnosc = [];       // id w kolejności na regałach
let filmy = new Map();    // id → film
let strona = 0;
let uklad = {cols: 4, rows: 2, cap: 8};

const ZAPLECZE = document.body.dataset.tryb === 'zaplecze';
let zaplecze = null;      // dane.json z Filmwebu
let okladki = new Set();  // gotowe okładki z filmy/okladki/spis.json
let okladkiWersja = '';
let dzial = 'chce';       // chce | obejrzane | seriale
const DZIALY = {chce: 'DO OBEJRZENIA', obejrzane: 'OBEJRZANE', seriale: 'SERIALE'};
// kolor okładki z pierwszego gatunku (dopóki nie ma okładek robionych ręcznie)
const KOLOR_GATUNKU = {
  'Akcja': '#ff5a1f', 'Sci-Fi': '#36c6ff', 'Horror': '#b3131b', 'Thriller': '#7f8cff', 'Komedia': '#ffd23f',
  'Dramat': '#d98b5f', 'Kryminał': '#e8e8e8', 'Fantasy': '#a46bff', 'Przygodowy': '#3fbf6a', 'Animacja': '#ff7ab8',
  'Familijny': '#ffb36b', 'Wojenny': '#9fae6a', 'Western': '#e0a45a', 'Romans': '#ff5f8f', 'Dokumentalny': '#9ac8c8',
  'Biograficzny': '#c9a46a', 'Psychologiczny': '#8f9bb3', 'Sensacyjny': '#ff8a1e', 'Komedia kryminalna': '#ffcf5a',
  'Dramat obyczajowy': '#d0a080', 'Mystery': '#6b7dff', 'Muzyczny': '#ff6ad5', 'Sportowy': '#5ad1a0',
};
const kolorZ = t => { let h = 0; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 80% 60%)`; };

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
  // Rambo I: mokry, mglisty las w górach, deszcz, pod spodem łuna ognia
  las: p => {
    const sosny = (y, h, kol, krok, ziarno) => {
      let s = ziarno, o = '';
      const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
      for (let x = -10; x < 210; x += krok * (.7 + r() * .6)){
        const hh = h * (.75 + r() * .5), w = hh * .32;
        o += `<path d="M${x} ${y - hh} L${x + w} ${y} H${x - w}Z" fill="${kol}"/>`;
      }
      return o + `<rect x="0" y="${y - 1}" width="200" height="${200 - y}" fill="${kol}"/>`;
    };
    return `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2629"/><stop offset=".6" stop-color="#5d6f6b"/><stop offset="1" stop-color="#8b9a90"/></linearGradient>
      <linearGradient id="${p}M" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9d3cc" stop-opacity="0"/><stop offset=".5" stop-color="#c9d3cc" stop-opacity=".45"/><stop offset="1" stop-color="#c9d3cc" stop-opacity="0"/></linearGradient>
      <radialGradient id="${p}O" cx=".5" cy="1" r=".6"><stop offset="0" stop-color="#ff7a1a" stop-opacity=".9"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <path d="M0 110 L40 70 L70 92 L110 52 L150 88 L180 66 L200 80 V200 H0Z" fill="#3d4b49"/>
    ${sosny(128, 46, '#2c3a36', 14, 5)}
    <rect y="104" width="200" height="40" fill="url(#${p}M)"/>
    ${sosny(160, 64, '#18231f', 20, 9)}
    <rect y="138" width="200" height="34" fill="url(#${p}M)" opacity=".7"/>
    <ellipse cx="60" cy="200" rx="90" ry="46" fill="url(#${p}O)"/>
    ${sosny(200, 90, '#070c0a', 34, 2)}
    <path d="${Array.from({length: 40}, (_, i) => `M${(i * 37) % 210} ${(i * 53) % 190} l-6 16`).join('')}" stroke="#d9e4dd" stroke-width=".7" opacity=".45"/>`;
  },

  // Rambo II: dżungla o zachodzie słońca, palmy, helikopter na tle słońca, rzeka
  dzungla: p => {
    const palma = (x, y, k) => `<g fill="#120806" stroke="#120806">
      <path d="M${x} ${y} Q${x + 4*k} ${y - 40*k} ${x - 2*k} ${y - 78*k}" fill="none" stroke-width="${3*k}"/>
      ${[[-34,-6],[-26,10],[30,-4],[26,12],[-6,-22],[12,-20]].map(([dx, dy]) =>
        `<path d="M${x - 2*k} ${y - 78*k} q${dx*.5*k} ${(dy - 14)*k} ${dx*k} ${(dy + 10)*k} q${-dx*.35*k} ${-6*k} ${-dx*k} ${-(dy + 10)*k}Z" stroke-width=".5"/>`).join('')}</g>`;
    return `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a0a12"/><stop offset=".45" stop-color="#c2381a"/><stop offset=".75" stop-color="#ffa23a"/><stop offset="1" stop-color="#ffd27a"/></linearGradient>
      <radialGradient id="${p}S" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff3c4"/><stop offset=".6" stop-color="#ffcf5a"/><stop offset="1" stop-color="#ff8a1e"/></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <circle cx="110" cy="96" r="44" fill="url(#${p}S)"/>
    <g fill="#1a0a08" transform="translate(96 66)">
      <ellipse cx="0" cy="0" rx="14" ry="6"/><path d="M10 -2 L36 -4 L38 -9 L41 -9 L40 0 L12 3Z"/>
      <rect x="-1" y="-9" width="2" height="4"/><path d="M-30 -10 H30" stroke="#1a0a08" stroke-width="1.6"/>
      <path d="M-8 6 L-12 10 H10 M6 6 L4 10" stroke="#1a0a08" stroke-width="1.2" fill="none"/>
    </g>
    <path d="M0 138 Q30 120 60 132 Q90 116 120 130 Q160 112 200 128 V200 H0Z" fill="#2a0f0a"/>
    <path d="M0 160 Q100 150 200 162 V176 Q100 168 0 178Z" fill="#ffb24a" opacity=".55"/>
    <path d="M0 176 Q100 168 200 176 V200 H0Z" fill="#160705"/>
    ${palma(28, 176, 1.15)}${palma(172, 172, 1)}${palma(150, 182, .7)}`;
  },

  // Wielka draka: nocna uliczka chińskiej dzielnicy, lampiony, neony i błyskawica
  chinatown: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05030d"/><stop offset=".7" stop-color="#2a0a3a"/><stop offset="1" stop-color="#5a0f2e"/></linearGradient>
      <radialGradient id="${p}L" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd27a"/><stop offset=".55" stop-color="#e2241c"/><stop offset="1" stop-color="#e2241c" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <path d="M118 0 L104 34 L116 36 L96 78 L110 80 L86 128" fill="none" stroke="#bff4ff" stroke-width="2.2"/>
    <path d="M118 0 L104 34 L116 36 L96 78 L110 80 L86 128" fill="none" stroke="#36e0ff" stroke-width="7" opacity=".35"/>
    <path d="M0 70 H44 V60 L22 50 L0 60Z M156 60 L178 48 L200 58 V70 H156Z" fill="#12060f"/>
    <rect x="0" y="70" width="52" height="130" fill="#0f0610"/><rect x="150" y="70" width="50" height="130" fill="#0f0610"/>
    <path d="M-4 72 H56 M146 72 H204" stroke="#e2241c" stroke-width="3"/>
    <rect x="10" y="84" width="9" height="40" fill="#ff2e63" opacity=".85"/><rect x="164" y="92" width="9" height="34" fill="#2ee6a0" opacity=".85"/>
    ${[[40,98],[70,108],[100,104],[130,110],[160,100]].map(([x, y]) =>
      `<path d="M${x - 30} ${y - 12} Q${x} ${y + 4} ${x + 30} ${y - 12}" stroke="#2a0a1a" fill="none"/><circle cx="${x}" cy="${y}" r="16" fill="url(#${p}L)"/><ellipse cx="${x}" cy="${y}" rx="6" ry="7" fill="#e2241c"/>`).join('')}
    <path d="M52 200 L84 140 H116 L150 200Z" fill="#1a0c18"/>
    <path d="M84 140 H116" stroke="#ff2e63" stroke-width="1" opacity=".6"/>
    <g fill="#05030a"><circle cx="100" cy="150" r="5"/><path d="M92 158 Q100 152 108 158 L106 186 H94Z"/></g>`,
  // Mortal Kombat: turniej na wyspie, burzowe niebo, świątynia na skale, pochodnie i dwóch wojowników naprzeciw siebie
  turniej: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07040c"/><stop offset=".55" stop-color="#3b1030"/><stop offset="1" stop-color="#b8361a"/></linearGradient>
      <radialGradient id="${p}K" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".5" stop-color="#ffb21e"/><stop offset="1" stop-color="#ffb21e" stop-opacity="0"/></radialGradient>
      <radialGradient id="${p}P" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd27a" stop-opacity=".9"/><stop offset="1" stop-color="#ff6a1a" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <circle cx="100" cy="62" r="40" fill="url(#${p}K)"/>
    <circle cx="100" cy="62" r="24" fill="none" stroke="#ffcf5a" stroke-width="2" opacity=".9"/>
    <path d="M32 14 L44 36 L38 38 L52 62" fill="none" stroke="#e3c8ff" stroke-width="1.6" opacity=".8"/>
    <path d="M60 118 L100 92 L140 118Z M70 118 H130 V128 H70Z M64 106 L100 84 L136 106" fill="#12060c"/>
    <path d="M78 128 H122 V146 H78Z" fill="#12060c"/>
    <path d="M0 150 L30 136 L60 146 L80 140 H120 L140 146 L170 134 L200 148 V200 H0Z" fill="#1a0810"/>
    ${[[82,130],[118,130]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="url(#${p}P)"/><rect x="${x - 1}" y="${y}" width="2" height="16" fill="#12060c"/>`).join('')}
    <g fill="#05020a" transform="translate(-14 -40) scale(1.15)">
      <circle cx="62" cy="150" r="5.5"/><path d="M56 158 L68 158 L74 170 L82 162 L84 165 L72 178 L70 196 H64 L62 182 L58 196 H52 L56 176 L50 168Z"/>
      <circle cx="140" cy="150" r="5.5"/><path d="M134 158 H146 L150 176 L154 196 H148 L142 180 L138 196 H132 L134 174 L124 166 L126 163 L134 168Z"/>
      <path d="M40 196 H170" stroke="#05020a" stroke-width="3"/>
    </g>
    <path d="M0 196 H200 V200 H0Z" fill="#05020a"/>`,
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
// okładka narysowana przez okładkarza (filmy/okladki/<typ>-<id>.svg) albo motyw rysowany tutaj
const obrazek = f => f.okladka ? `<img class="art" src="/filmy/okladki/${esc(f.id)}.svg?v=${okladkiWersja}" alt="" loading="lazy" decoding="async">` : `<svg class="art" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${(MOTYWY[f.motyw] || MOTYWY.inny)('g' + (nrSvg++), f.kolor || '#ff3e8a')}</svg>`;
const nowy = f => f.dodano && (Date.now() - new Date(f.dodano)) < 14 * 864e5;

// ---------- pudełka ----------
// długi tytuł mniejszą czcionką, żeby nie zasłaniał obrazka; najdłuższe słowo musi się zmieścić w linijce
const rozmiarTytulu = t => {
  const slowo = Math.max(...t.split(/\s+/).map(w => w.length));
  return Math.max(10.5, Math.min(19, 150 / slowo, 19 * Math.sqrt(12 / t.length))).toFixed(1);
};
function pudelko(f){
  if (f.wlasny) return `<button class="pudelko wlasny" data-id="${esc(f.id)}" aria-label="${esc(f.tytul)} – puste pudełko, kaseta wypożyczona">
      <span class="plastik"><span class="piasta"></span>
        <span class="naklejka-reczna">${esc(f.tytul)}${f.rok ? `<small>${esc(f.rok)}</small>` : ''}</span>
        <span class="wypozyczony${f.status === 'obejrzane' ? ' widziany' : ''}">${f.status === 'obejrzane' ? 'OBEJRZANY' : 'WYPOŻYCZONY'}</span></span></button>`;
  const obejrzany = f.status === 'obejrzane' && !f.zaplecze;
  return `<button class="pudelko${obejrzany ? ' obejrzany' : ''}${f.box ? ' box' : ''}" data-id="${esc(f.id)}" style="--k:${esc(f.kolor || '#ff3e8a')}" aria-label="${esc(f.tytul)} (${f.rok}) – pokaż tył okładki">
    <span class="okladka">
      <span class="obsada">${(f.obsada || []).slice(0, 2).map(esc).join('<br>')}</span>
      ${obrazek(f)}
      <span class="dol">
        <span class="tytul" style="font-size:${rozmiarTytulu(f.tytul)}cqi">${esc(f.tytul)}</span>
        ${f.pl ? `<span class="pl">${esc(f.pl)}</span>` : ''}
      </span>
      ${f.kategoria ? `<span class="wiek">${esc(f.kategoria)}</span>` : ''}
      ${f.zaplecze && f.ocena ? `<span class="ocena-tag${f.ocena >= 9 ? ' hit' : ''}">★ ${esc(f.ocena)}</span>`
        : obejrzany ? `<span class="obejrzany-tag">OBEJRZANY${f.ocena ? ` ${esc(f.ocena)}/10` : ''}</span>`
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
  return Math.max(1, Math.ceil(n / uklad.cap) + (!ZAPLECZE && n > 0 && n % uklad.cap === 0 ? 1 : 0));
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
        : ZAPLECZE ? `<div class="slot pusty" data-i="${i}"><span class="wolne"></span><span class="cenowka"></span></div>`
        : `<div class="slot pusty" data-i="${i}"><button class="wolne" aria-label="Wolne miejsce – dodaj film"><span>+</span></button><span class="cenowka"></span></div>`;
    }
    html += '</div>';
  }
  el.innerHTML = html;
  $('strona').textContent = `regał ${strona + 1} z ${strony}`;
  $('wstecz').disabled = strona === 0;
  $('dalej').disabled = strona >= strony - 1;
  if (ZAPLECZE){
    rysujDzialy();
    $('losuj').hidden = dzial !== 'chce';
    $('losuj').disabled = !kolejnosc.length;
    return;
  }
  const doObejrzenia = [...filmy.values()].filter(f => f.status !== 'obejrzane').length;
  $('ile').textContent = `${doObejrzenia} do obejrzenia`;
  $('losuj').disabled = doObejrzenia === 0;
}
const naStrone = s => { strona = s; rysuj(); };

// ---------- dane ----------
function zbudujZaplecze(){
  const d = zaplecze || {obejrzane: [], chce: [], tytuly: {}};
  const film = (x, chce) => {
    const t = d.tytuly[x.id] || {tytul: '#' + x.id};
    return {
      id: `${x.typ}-${x.id}`, fw: x.id, typ: x.typ, zaplecze: true, box: x.typ === 'serial', okladka: okladki.has(`${x.typ}-${x.id}`),
      tytul: t.tytul, pl: t.oryginalny, rok: t.rok,
      rezyser: (t.rezyser || []).join(', '), obsada: t.obsada || [], minuty: t.minuty,
      gatunek: (t.gatunki || []).join(' · '), kraje: t.kraje,
      kolor: KOLOR_GATUNKU[(t.gatunki || [])[0]] || kolorZ(t.tytul),
      status: chce ? 'do-obejrzenia' : 'obejrzane', ocena: x.ocena, obejrzano: x.obejrzano, notatka: x.komentarz,
      dodano: chce && x.ts ? new Date(x.ts).toISOString().slice(0, 10) : undefined,
    };
  };
  const wszystkie = [...d.chce.map(x => film(x, true)), ...d.obejrzane.map(x => film(x, false))];
  filmy = new Map(wszystkie.map(f => [f.id, f]));
  const wDziale = {
    chce: wszystkie.filter(f => f.typ === 'film' && f.status !== 'obejrzane'),
    obejrzane: wszystkie.filter(f => f.typ === 'film' && f.status === 'obejrzane'),
    seriale: wszystkie.filter(f => f.typ === 'serial'),
  };
  liczby = Object.fromEntries(Object.entries(wDziale).map(([k, v]) => [k, v.length]));
  kolejnosc = wDziale[dzial].map(f => f.id);
}
let liczby = {};
function rysujDzialy(){
  $('dzialy').innerHTML = Object.entries(DZIALY).map(([k, n]) =>
    `<button class="dzial${k === dzial ? '' : ' inny-dzial'}" data-dzial="${k}" aria-pressed="${k === dzial}">${n} <small>${liczby[k] ?? 0}</small></button>`).join('');
}

function zbuduj(){
  if (ZAPLECZE) return zbudujZaplecze();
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

  filmy = new Map([...oficjalne, ...moje.map(m => ({...m, wlasny: true}))].map(f => {
    if (obejrzaneTu[f.id] && f.status !== 'obejrzane') f = {...f, status: 'obejrzane', obejrzano: obejrzaneTu[f.id], lokalnie: true};
    const odWlasciciela = f.komentarz || [f.tytul, f.pl].map(t => t && komentarzeFw.get(kluczFilmu(t, f.rok))).find(Boolean);
    if (odWlasciciela) f = {...f, odWlasciciela};
    return [f.id, f];
  }));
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
      ${f.opis ? `<p class="opis">${esc(f.opis)}</p>` : ''}
      ${f.odWlasciciela ? `<figure class="od-wlasciciela"><figcaption>od właściciela wypożyczalni</figcaption><blockquote>${esc(f.odWlasciciela)}</blockquote></figure>` : ''}
      <dl class="dane">
        ${f.rezyser ? `<dt>reżyseria</dt><dd>${esc(f.rezyser)}</dd>` : ''}
        ${f.obsada?.length ? `<dt>obsada</dt><dd>${f.obsada.map(esc).join(', ')}</dd>` : ''}
        <dt>rok</dt><dd>${f.rok}</dd>
        ${czas ? `<dt>czas</dt><dd>${czas} (${f.minuty} min)</dd>` : ''}
        ${f.gatunek ? `<dt>gatunek</dt><dd>${esc(f.gatunek)}</dd>` : ''}
        ${f.status === 'obejrzane' ? `<dt>obejrzany</dt><dd>${f.obejrzano ? esc(f.obejrzano) : 'tak'}${f.ocena ? ` · ocena ${esc(f.ocena)}/10` : ''}</dd>` : ''}
        ${f.zaplecze && f.status !== 'obejrzane' && f.dodano ? `<dt>chcę zobaczyć</dt><dd>od ${esc(f.dodano)}</dd>` : ''}
        ${f.kraje?.length ? `<dt>kraj</dt><dd>${f.kraje.map(esc).join(', ')}</dd>` : ''}
        ${f.notatka ? `<dt>${f.zaplecze ? 'mój komentarz' : 'notatka'}</dt><dd>${esc(f.notatka)}</dd>` : ''}
      </dl>
      ${f.zaplecze ? `<p class="okno-link"><a href="https://www.filmweb.pl/${f.typ === 'serial' ? 'serial' : 'film'}/x-${f.rok || 0}-${f.fw}" target="_blank" rel="noopener">zobacz na Filmwebie ›</a></p>` : przyciskObejrzany(f)}
    </div>`;
  podepnijObejrzany(f);
  if (!$('okno').open) $('okno').showModal();
}

// „obejrzany” zaznaczony tutaj zapisuje się tylko w tej przeglądarce;
// filmy oznaczone jako obejrzane w filmy.json zostają obejrzane wszędzie
function przyciskObejrzany(f){
  if (f.status === 'obejrzane' && !f.lokalnie) return '';
  return `<div class="obejrzany-pasek">
    <button class="btn${f.lokalnie ? '' : ' czerwony'}" id="obejrzany">${f.lokalnie ? 'cofnij: jeszcze nie obejrzany' : '✓ obejrzany'}</button>
    <span class="pomoc">zapisuje się tylko w tej przeglądarce</span></div>`;
}
function podepnijObejrzany(f){
  const b = $('obejrzany'); if (!b) return;
  b.onclick = () => {
    if (f.lokalnie) delete obejrzaneTu[f.id];
    else obejrzaneTu[f.id] = new Date().toISOString().slice(0, 10);
    zapisz(KLUCZ_OBEJRZANE, obejrzaneTu);
    zbuduj(); rysuj();
    pokazFilm(filmy.get(f.id));   // odśwież okno z nowym statusem
  };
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
      <p class="pomoc">Puste pudełko: kaseta wypożyczona. Ten film widać tylko w tej przeglądarce.<br>Chcesz, żeby twój film stał tu naprawdę? Skontaktuj się z właścicielem wypożyczalni.</p>
      ${f.notatka ? `<p class="opis">${esc(f.notatka)}</p>` : ''}
      ${f.odWlasciciela ? `<figure class="od-wlasciciela"><figcaption>od właściciela wypożyczalni</figcaption><blockquote>${esc(f.odWlasciciela)}</blockquote></figure>` : ''}
      <dl class="dane"><dt>dodano</dt><dd>${esc(f.dodano)}</dd>${f.obejrzano ? `<dt>obejrzany</dt><dd>${esc(f.obejrzano)}</dd>` : ''}</dl>
      ${przyciskObejrzany(f)}
      <div class="formularz-dol">
        <button class="btn" id="usun">zdejmij z półki</button>
        <button class="btn" id="kopiuj">skopiuj wpis dla właściciela</button>
      </div>
    </div>`;
  podepnijObejrzany(f);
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
  if (!$('okno').open) $('okno').showModal();
}

let wstawNa = null; // gdzie postawić nowe pudełko (indeks), null = na końcu
function otworzDodawanie(i = null){
  wstawNa = i;
  $('nowyForm').reset();
  $('nowy').returnValue = '';
  $('nowy').showModal();
}
$('anuluj')?.addEventListener('click', () => $('nowy').close('anuluj'));
$('nowy')?.addEventListener('close', () => {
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
for (const d of [$('okno'), $('nowy')].filter(Boolean)) d.addEventListener('click', e => { if (e.target === d) d.close(); }); // klik w tło zamyka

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
  if (ZAPLECZE) gest.el = null;   // na zapleczu kolejność ustala Filmweb
  if (gest.el && !gest.mysz) gest.timer = setTimeout(() => gest?.tryb === 'czeka' && startPrzeciagania(), 380);
});
addEventListener('pointermove', e => {
  if (!gest || e.pointerId !== gest.pid) return;
  gest.x = e.clientX; gest.y = e.clientY;
  const dx = gest.x - gest.x0, dy = gest.y - gest.y0, d = Math.hypot(dx, dy);
  if (gest.tryb === 'czeka'){
    if (gest.el && gest.mysz && d > 6) startPrzeciagania();
    else if (!gest.el && gest.mysz && d > 6) gest.tryb = 'nic';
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
  if (ZAPLECZE) return;
  const w = e.target.closest('.wolne');
  if (w) otworzDodawanie(+w.closest('.slot').dataset.i);
});

$('wstecz').addEventListener('click', () => naStrone(strona - 1));
$('dalej').addEventListener('click', () => naStrone(strona + 1));
$('dodaj')?.addEventListener('click', () => otworzDodawanie());
$('dzialy')?.addEventListener('click', e => {
  const b = e.target.closest('[data-dzial]'); if (!b || b.dataset.dzial === dzial) return;
  dzial = b.dataset.dzial; strona = 0;
  zbuduj(); rysuj();
});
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
    if (ZAPLECZE){
      const [dane, spis] = await Promise.all([
        fetch('/filmy/filmweb/dane.json', {cache: 'no-cache'}).then(r => r.json()),
        fetch('/filmy/okladki/spis.json', {cache: 'no-cache'}).then(r => r.json()).catch(() => ({gotowe: []})),
      ]);
      zaplecze = dane;
      okladki = new Set(spis.gotowe || []);
      okladkiWersja = String(okladki.size);  // nowa okładka w spisie → przeglądarka pobierze pliki od nowa
      if (zaplecze.zaktualizowano) $('ile').textContent = `z Filmwebu · ${new Date(zaplecze.zaktualizowano).toLocaleDateString('pl-PL')}`;
    } else {
      const [d, fw] = await Promise.all([
        fetch('/filmy/filmy.json', {cache: 'no-cache'}).then(r => r.json()),
        fetch('/filmy/filmweb/dane.json', {cache: 'no-cache'}).then(r => r.json()).catch(() => null),
      ]);
      oficjalne = d.filmy || [];
      for (const o of fw?.obejrzane || []){
        const t = o.komentarz && fw.tytuly[o.id];
        if (!t) continue;
        for (const tytul of [t.tytul, t.oryginalny]) if (tytul) komentarzeFw.set(kluczFilmu(tytul, t.rok), o.komentarz);
      }
    }
  } catch {
    $('ile').textContent = ZAPLECZE ? 'nie udało się wczytać danych z Filmwebu' : 'nie udało się wczytać filmy.json';
  }
  zbuduj();
  rysuj();
})();
