// Strona /filmy: regał z filmami do obejrzenia w środku wypożyczalni.
// Oficjalne filmy: /filmy/filmy.json (dopisywane w repo).
// W przeglądarce (localStorage): kolejność pudełek i filmy dodane ze strony (puste pudełka z naklejką).
// Ten sam plik obsługuje /filmy/filmweb/ („zaplecze”: moje oceny i „Chce zobaczyć” z Filmwebu,
// dane z /filmy/filmweb/dane.json, który codziennie odświeża tools/filmweb_fetch.py).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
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
let dzial = 'chce';       // chce | obejrzane (seriale na później, zob. filmy/TODO.md)
const DZIALY = {chce: 'DO OBEJRZENIA', obejrzane: 'OBEJRZANE'};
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
  // The Kick: nocna kuchnia, facet z odchyloną głową zieje ogniem po gazie z kuchenki
  ogien: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0d08"/><stop offset="1" stop-color="#4a1f0e"/></linearGradient>
      <radialGradient id="${p}B" cx=".72" cy=".32" r=".6"><stop offset="0" stop-color="#ffcf6a" stop-opacity=".75"/><stop offset="1" stop-color="#ff6a1a" stop-opacity="0"/></radialGradient>
      <linearGradient id="${p}F" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#fff6c8"/><stop offset=".3" stop-color="#ffd23f"/><stop offset=".7" stop-color="#ff6a1a"/><stop offset="1" stop-color="#c2201a" stop-opacity=".2"/></linearGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    ${[...Array(9)].map((_, i) => `<path d="M${i * 24} 0 V140 M0 ${i * 18} H200" stroke="#6b3418" stroke-width="1" opacity=".5"/>`).join('')}
    <rect width="200" height="200" fill="url(#${p}B)"/>
    <path d="M150 14 H190 V44 H150Z" fill="#2a120a"/><path d="M154 18 H186 V40 H154Z" fill="#3a1a0d"/>
    <g transform="translate(32 30) scale(.8)">
    <path d="M84 84 C108 66 122 52 132 30 C140 44 152 36 158 22 C160 40 176 40 186 30 C178 52 186 62 196 66 C176 70 168 84 150 80 C138 92 120 90 96 92 Z" fill="url(#${p}F)"/>
    <path d="M86 86 C110 72 128 62 146 52 C140 66 126 78 98 90Z" fill="#fff6c8" opacity=".85"/>
    <g fill="#0b0503">
      <path d="M58 70 C58 58 70 52 80 58 C86 62 88 70 86 80 L92 84 L86 90 C82 96 74 98 70 96 L66 104 L50 104 L52 90 C50 82 54 74 58 70Z"/>
      <path d="M38 108 C42 102 56 98 66 100 C78 100 90 106 96 116 L100 140 H30 Z"/>
      <path d="M90 112 C100 104 110 100 120 96 L124 102 C112 108 104 114 98 120Z"/>
    </g>
    </g>
    <path d="M100 140 C120 130 128 150 150 142" stroke="#2a2a30" stroke-width="3" fill="none"/>
    <rect x="0" y="140" width="200" height="60" fill="#120806"/>
    <rect x="96" y="136" width="104" height="10" fill="#2b2b30"/>
    ${[124, 168].map(x => `<ellipse cx="${x}" cy="136" rx="14" ry="3" fill="none" stroke="#5ab8ff" stroke-width="2"/><ellipse cx="${x}" cy="135" rx="9" ry="2" fill="#9fe0ff" opacity=".7"/>`).join('')}`,

  // Evil Dead II: chata w lesie nocą, wir na niebie, powykrzywiane drzewa, piła łańcuchowa oparta o werandę
  chata: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05060a"/><stop offset=".6" stop-color="#16201a"/><stop offset="1" stop-color="#2a3a22"/></linearGradient>
      <radialGradient id="${p}W" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#d8ffb0" stop-opacity=".9"/><stop offset=".35" stop-color="#7dff6a" stop-opacity=".5"/><stop offset="1" stop-color="#2a6a1a" stop-opacity="0"/></radialGradient>
      <linearGradient id="${p}M" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8c8a0" stop-opacity="0"/><stop offset=".5" stop-color="#a8c8a0" stop-opacity=".35"/><stop offset="1" stop-color="#a8c8a0" stop-opacity="0"/></linearGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <circle cx="104" cy="56" r="44" fill="url(#${p}W)"/>
    ${[14, 24, 34].map((r, i) => `<path d="M${104 - r} 56 A${r} ${r * .7} 0 1 1 ${104 + r * .8} ${62 + i * 2}" fill="none" stroke="#b8ff8a" stroke-width="1.2" opacity="${.7 - i * .15}"/>`).join('')}
    <path d="M18 140 C22 110 14 92 26 70 M26 70 C18 60 10 58 4 50 M26 70 C34 58 30 46 40 38 M22 96 C30 90 40 92 46 84" stroke="#050605" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M182 140 C178 112 190 96 176 74 M176 74 C186 62 194 60 200 54 M176 74 C168 60 172 48 160 40 M180 100 C170 96 162 98 156 90" stroke="#050605" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M62 132 V102 L100 80 L138 102 V132Z" fill="#0a0c08"/>
    <path d="M56 104 L100 76 L144 104" stroke="#1a1a12" stroke-width="4" fill="none"/>
    <rect x="76" y="106" width="16" height="12" fill="#ffd27a"/><rect x="83" y="106" width="2" height="12" fill="#0a0c08"/><rect x="76" y="111" width="16" height="2" fill="#0a0c08"/>
    <rect x="104" y="108" width="14" height="24" fill="#2a1a0a"/>
    <rect y="112" width="200" height="30" fill="url(#${p}M)"/>
    <g fill="#0a0c08" transform="translate(130 122) rotate(-60)"><rect x="0" y="-5" width="16" height="10" rx="2"/><rect x="15" y="-2.5" width="20" height="5" rx="2.5"/><path d="M-4 -4 Q-10 0 -4 4" stroke="#0a0c08" stroke-width="2" fill="none"/></g>
    <rect y="132" width="200" height="68" fill="#060805"/>`,

  // Clerks: czarno-biały dzień, dwa sklepiki obok siebie, opuszczone rolety, kij hokejowy i krążek na chodniku
  sklep: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f2f2"/><stop offset="1" stop-color="#9a9a9a"/></linearGradient>
      <linearGradient id="${p}R" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a8a8a"/><stop offset="1" stop-color="#5a5a5a"/></linearGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <circle cx="160" cy="34" r="14" fill="#ffffff"/>
    <rect x="18" y="40" width="164" height="100" fill="#3a3a3a"/>
    <rect x="18" y="36" width="164" height="8" fill="#1a1a1a"/>
    <rect x="26" y="52" width="70" height="16" fill="#e8e8e8"/><rect x="104" y="52" width="70" height="16" fill="#cfcfcf"/>
    <rect x="30" y="56" width="62" height="2" fill="#5a5a5a"/><rect x="30" y="61" width="40" height="2" fill="#5a5a5a"/>
    <rect x="108" y="56" width="62" height="2" fill="#4a4a4a"/><rect x="108" y="61" width="30" height="2" fill="#4a4a4a"/>
    <rect x="26" y="74" width="70" height="66" fill="url(#${p}R)"/>
    ${[...Array(13)].map((_, i) => `<path d="M26 ${77 + i * 5} H96" stroke="#3a3a3a" stroke-width=".8"/>`).join('')}
    <rect x="50" y="90" width="22" height="12" fill="#f4f4f4" transform="rotate(-4 61 96)"/>
    <rect x="104" y="74" width="70" height="66" fill="#1e1e1e"/>
    <rect x="108" y="78" width="62" height="40" fill="#5a5a5a" opacity=".6"/>
    ${[0, 1, 2, 3, 4].map(i => `<rect x="${112 + i * 11}" y="${86 + (i % 2) * 2}" width="8" height="12" fill="#d0d0d0" opacity=".8"/>`).join('')}
    <rect y="140" width="200" height="60" fill="#6a6a6a"/>
    <path d="M0 142 H200" stroke="#2a2a2a" stroke-width="2"/>
    <path d="M60 150 L98 132 L104 134 L70 152 L58 156Z" fill="#1a1a1a"/>
    <ellipse cx="116" cy="146" rx="6" ry="2.2" fill="#0a0a0a"/>
    <circle cx="146" cy="128" r="2" fill="#c2201a"/>`,

  // Hard Boiled: noc, eksplozja w tle, białe gołębie w locie, sylwetka z wyciągniętą bronią, łuski w powietrzu
  golebie: p => {
    const golab = (x, y, k, r) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})" fill="#f4f4f0">
      <path d="M0 0 C-6 -10 -16 -14 -22 -12 C-14 -8 -8 -2 -4 2Z"/><path d="M0 0 C4 -12 12 -18 20 -18 C14 -10 8 -2 4 2Z"/>
      <ellipse cx="0" cy="2" rx="7" ry="3.2"/><path d="M6 1 L11 0 L7 3Z"/><path d="M-6 2 L-12 0 L-11 5Z"/></g>`;
    return `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#061018"/><stop offset=".7" stop-color="#12303a"/><stop offset="1" stop-color="#1c2a2a"/></linearGradient>
      <radialGradient id="${p}E" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2c0"/><stop offset=".35" stop-color="#ffa23a"/><stop offset=".7" stop-color="#ff4a3a" stop-opacity=".6"/><stop offset="1" stop-color="#ff4a3a" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <circle cx="128" cy="112" r="70" fill="url(#${p}E)"/>
    ${[[0,30],[40,46],[160,40],[176,92],[20,100]].map(([x, y]) => `<rect x="${x}" y="${y}" width="${14 + (x % 3) * 4}" height="${30 + (y % 4) * 6}" fill="#0b1a22" opacity=".7"/>`).join('')}
    <g fill="#05080a">
      <circle cx="72" cy="66" r="7"/>
      <path d="M64 74 C70 72 78 72 82 76 L86 104 L94 140 H82 L76 112 L70 140 H58 L62 104 C58 96 58 84 64 74Z"/>
      <path d="M80 78 L118 70 L119 75 L82 84Z"/><path d="M114 66 H128 V71 H114Z"/>
      <path d="M66 80 L42 92 L44 97 L68 88Z"/><path d="M34 90 H46 V95 H34Z"/>
    </g>
    <circle cx="132" cy="68" r="5" fill="#fff6c8"/><path d="M128 68 L144 63 L140 68 L146 72Z" fill="#ffd23f"/>
    <circle cx="30" cy="92" r="4" fill="#fff6c8"/>
    ${[[110,50,-30],[140,44,20],[150,58,70],[96,40,-60]].map(([x, y, r]) => `<rect x="${x}" y="${y}" width="2.4" height="5" rx="1" fill="#e8c060" transform="rotate(${r} ${x} ${y})"/>`).join('')}
    ${golab(150, 36, 1, -12)}${golab(48, 44, .8, 14)}${golab(116, 92, .9, -4)}${golab(168, 76, .6, 20)}${golab(26, 64, .55, -18)}
    <rect y="140" width="200" height="60" fill="#05080a"/>`;
  },
  // Armia ciemności: burzowe niebo, zamek na wzgórzu, bohater ze strzelbą w górze i piłą zamiast dłoni, szeregi czaszek
  szkielety: p => {
    const czaszka = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-6 0 C-6 -8 6 -8 6 0 L4 4 H-4Z" fill="#e9e2c8"/><circle cx="-2.3" cy="-1" r="1.6" fill="#120a06"/><circle cx="2.3" cy="-1" r="1.6" fill="#120a06"/><path d="M-3 4 V7 M0 4 V7 M3 4 V7" stroke="#e9e2c8" stroke-width="1.4"/></g>`;
    return `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0b22"/><stop offset=".55" stop-color="#6a2a2a"/><stop offset="1" stop-color="#ffb23a"/></linearGradient>
      <radialGradient id="${p}K" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2c0" stop-opacity=".9"/><stop offset="1" stop-color="#ffb23a" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <circle cx="100" cy="98" r="40" fill="url(#${p}K)"/>
    <path d="M30 30 L52 54 L44 56 L66 82" stroke="#e8d8ff" stroke-width="1.6" fill="none" opacity=".8"/>
    <path d="M118 96 V74 H124 V68 H130 V74 H136 V60 L141 52 L146 60 V74 H152 V68 H158 V74 H164 V96Z" fill="#2a1420"/>
    <rect x="143" y="64" width="3" height="5" fill="#ffd27a"/>
    <path d="M0 112 C40 100 80 104 120 96 C150 92 180 98 200 96 V200 H0Z" fill="#1a0e10"/>
    <g fill="#0b0506">
      <circle cx="84" cy="60" r="7"/>
      <path d="M76 68 C80 66 90 66 94 70 L96 102 L102 132 H90 L86 108 L80 132 H68 L72 102 C70 90 72 76 76 68Z"/>
      <path d="M78 72 L66 52 L62 30 L67 29 L72 50 L84 70Z"/><path d="M60 22 L66 20 L70 34 L64 36Z"/>
      <path d="M92 74 L112 86 L110 90 L90 80Z"/>
    </g>
    <g transform="translate(110 88) rotate(24)"><rect x="0" y="-5" width="12" height="10" rx="2" fill="#2a2a2a"/><rect x="11" y="-3" width="22" height="6" rx="3" fill="#8a8a90"/>
      ${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${12 + i * 3.6}" y="-4.2" width="1.6" height="1.4" fill="#d0d0d4"/>`).join('')}</g>
    <path d="M58 22 L72 18" stroke="#ffd23f" stroke-width="1.4" opacity=".9"/>
    ${[[20,122,1],[40,118,.9],[120,124,1],[140,118,.9],[160,122,1],[180,118,.85],[30,136,1.2],[150,136,1.2],[176,140,1.1],[12,140,1.1]].map(([x, y, k]) => czaszka(x, y, k)).join('')}
    <rect y="146" width="200" height="54" fill="#0b0506"/>`;
  },

  // Rambo III: afgańskie góry o zmierzchu, forteca na grani, jeździec w galopie, helikopter ciągnący dym
  pustynia: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1630"/><stop offset=".5" stop-color="#b8502a"/><stop offset="1" stop-color="#ffcf7a"/></linearGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <circle cx="70" cy="92" r="20" fill="#ffe2a0" opacity=".9"/>
    <path d="M0 100 L30 70 L52 88 L84 56 L112 84 L140 62 L170 86 L200 70 V200 H0Z" fill="#8a4028" opacity=".75"/>
    <path d="M118 70 H158 V62 H164 V70 H170 V78 H118Z" fill="#4a2018"/><rect x="134" y="58" width="6" height="12" fill="#4a2018"/>
    <path d="M0 118 L40 96 L74 112 L110 92 L150 110 L200 96 V200 H0Z" fill="#5a2616"/>
    <g fill="#1a0a06" transform="translate(140 44) rotate(6)">
      <path d="M-14 -2 C-14 -8 -4 -10 6 -8 L30 -6 L34 -12 L37 -12 L35 0 L6 3 C-4 4 -14 4 -14 -2Z"/>
      <path d="M-30 -12 H30" stroke="#1a0a06" stroke-width="1.6"/><rect x="-1" y="-12" width="2.4" height="4"/>
      <path d="M-6 4 L-8 8 H10" stroke="#1a0a06" stroke-width="1.2" fill="none"/>
    </g>
    <path d="M176 40 C186 34 196 40 200 34" stroke="#2a1a14" stroke-width="5" fill="none" opacity=".5"/>
    <g fill="#0d0503">
      <path d="M50 132 C56 122 70 118 84 120 C90 116 96 112 100 104 L104 106 C102 114 98 120 92 124 C96 130 96 138 92 146 L88 146 L90 136 L84 132 L74 134 L66 146 L62 146 L66 132 C60 134 56 140 50 146 L46 144 C48 138 50 136 50 132Z"/>
      <path d="M100 104 L108 100 L110 106 L102 108Z"/>
      <path d="M70 120 C70 112 76 106 80 104 C84 106 84 112 82 118Z"/><circle cx="80" cy="99" r="4"/>
      <path d="M82 104 L98 92" stroke="#0d0503" stroke-width="2.4"/>
    </g>
    <path d="M40 146 C60 140 80 150 110 142" stroke="#ffcf7a" stroke-width="1" opacity=".4" fill="none"/>
    <rect y="146" width="200" height="54" fill="#1a0a06"/>`,

  // Coś: polarna noc, baza badawcza w śniegu, pies idący przez zamieć, czerwona flara
  antarktyda: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#030812"/><stop offset=".7" stop-color="#0e2a44"/><stop offset="1" stop-color="#3a6a8a"/></linearGradient>
      <linearGradient id="${p}Z" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7fd4ff" stop-opacity="0"/><stop offset=".5" stop-color="#7fd4ff" stop-opacity=".35"/><stop offset="1" stop-color="#7fd4ff" stop-opacity="0"/></linearGradient>
      <radialGradient id="${p}F" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd0c0"/><stop offset=".4" stop-color="#ff3a2a" stop-opacity=".7"/><stop offset="1" stop-color="#ff3a2a" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <path d="M20 40 C60 24 110 52 180 30" stroke="url(#${p}Z)" stroke-width="10" fill="none"/>
    ${[[30,22],[60,14],[150,18],[176,46],[100,30],[124,10]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" fill="#dff4ff"/>`).join('')}
    <path d="M0 106 C50 96 120 102 200 94 V200 H0Z" fill="#c8e4f4"/>
    <path d="M56 100 V86 H96 V100Z M100 98 V80 H140 V98Z" fill="#1a2a38"/>
    <path d="M54 86 H98 L94 82 H58Z M98 80 H142 L138 76 H102Z" fill="#e8f4fc"/>
    ${[64, 76, 108, 120, 130].map((x, i) => `<rect x="${x}" y="${i < 2 ? 90 : 84}" width="6" height="5" fill="#ffd27a"/>`).join('')}
    <path d="M150 96 V64 M146 66 H154 M144 72 H156" stroke="#1a2a38" stroke-width="1.6"/>
    <circle cx="38" cy="72" r="16" fill="url(#${p}F)"/><circle cx="38" cy="72" r="2.4" fill="#fff"/>
    <path d="M38 74 C40 86 36 96 38 104" stroke="#ff6a5a" stroke-width="1" opacity=".5" fill="none"/>
    <g fill="#0a1018">
      <path d="M80 124 C84 118 98 116 112 118 L118 112 L124 110 L128 114 L124 118 L120 124 L118 134 H114 L114 126 C106 128 96 128 90 126 L88 134 H84 L84 126 C80 128 76 126 74 122 L70 118 L74 116 Z"/>
      <path d="M118 112 L120 106 L122 112Z"/>
    </g>
    ${[...Array(26)].map((_, i) => `<path d="M${(i * 37) % 200} ${(i * 53) % 140} l6 3" stroke="#e8f6ff" stroke-width="1" opacity=".55"/>`).join('')}
    <rect y="134" width="200" height="66" fill="#9cc4dc"/>
    <rect y="140" width="200" height="60" fill="#0e2232" opacity=".75"/>`,

  // W paszczy szaleństwa: czerwone niebo, otwarta książka, z której wypełzają czarne macki, w oddali wieża kościoła
  ksiazka: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14040a"/><stop offset=".6" stop-color="#6a0e16"/><stop offset="1" stop-color="#c43a3a"/></linearGradient>
      <radialGradient id="${p}S" cx=".5" cy=".6" r=".5"><stop offset="0" stop-color="#fff2d0"/><stop offset=".5" stop-color="#ffcf8a" stop-opacity=".6"/><stop offset="1" stop-color="#c43a3a" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <path d="M0 104 H40 V96 H52 V104 H70 V98 H80 V104 H122 V90 L127 70 L132 90 V104 H156 V96 H170 V104 H200 V200 H0Z" fill="#20060a"/>
    <path d="M127 64 V60 M125 62 H129" stroke="#20060a" stroke-width="1.4"/>
    <circle cx="100" cy="100" r="46" fill="url(#${p}S)"/>
    <path d="M48 122 C70 112 90 114 100 120 C110 114 130 112 152 122 L148 132 C128 124 110 126 100 132 C90 126 72 124 52 132Z" fill="#3a0e10"/>
    <path d="M52 118 C72 108 90 110 100 116 V128 C90 122 72 120 54 128Z" fill="#f4ead2"/>
    <path d="M148 118 C128 108 110 110 100 116 V128 C110 122 128 120 146 128Z" fill="#e8dcbe"/>
    ${[0, 1, 2, 3].map(i => `<path d="M${60 + i} ${118 - i * 2 + 4} C74 ${110 - i * 2 + 4} 88 ${112 - i * 2 + 4} 96 ${116 - i + 4}" stroke="#8a7a60" stroke-width=".6" fill="none"/><path d="M${140 - i} ${118 - i * 2 + 4} C126 ${110 - i * 2 + 4} 112 ${112 - i * 2 + 4} 104 ${116 - i + 4}" stroke="#8a7a60" stroke-width=".6" fill="none"/>`).join('')}
    <g fill="none" stroke="#0a0204" stroke-linecap="round">
      <path d="M96 118 C90 100 70 92 66 70 C64 58 72 50 80 54" stroke-width="5"/>
      <path d="M102 118 C108 96 130 88 132 64 C133 52 124 46 118 52" stroke-width="5"/>
      <path d="M100 116 C98 96 104 76 96 56 C92 46 98 38 104 42" stroke-width="4"/>
      <path d="M94 120 C80 110 58 112 46 96" stroke-width="3.4"/>
      <path d="M106 120 C122 112 144 114 156 98" stroke-width="3.4"/>
    </g>
    ${[[80,54],[118,52],[104,42]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#ff5a4a"/>`).join('')}
    <rect y="138" width="200" height="62" fill="#0a0204"/>`,

  // Teksańska masakra: rozgrzane niebo, biały dom na wzgórzu, wiatrak, furgonetka, piła wbita w pień
  farma: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf5a"/><stop offset=".6" stop-color="#ff8a2a"/><stop offset="1" stop-color="#c2301a"/></linearGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <circle cx="140" cy="54" r="22" fill="#fff4c0"/>
    <path d="M0 108 C40 96 90 100 130 94 C160 90 180 96 200 92 V200 H0Z" fill="#a8501e"/>
    <path d="M70 100 V78 L96 60 L122 78 V100Z" fill="#f2ead6"/>
    <path d="M66 80 L96 58 L126 80" stroke="#3a1a10" stroke-width="3" fill="none"/>
    <path d="M70 88 H122" stroke="#d8ccb0" stroke-width="1"/>
    <rect x="80" y="82" width="8" height="9" fill="#2a1208"/><rect x="104" y="82" width="8" height="9" fill="#2a1208"/><rect x="92" y="88" width="8" height="12" fill="#2a1208"/>
    <path d="M42 102 V60" stroke="#3a1a10" stroke-width="2"/>
    ${[0, 60, 120, 180, 240, 300].map(a => `<path d="M42 60 L${42 + 14 * Math.cos(a * Math.PI / 180)} ${60 + 14 * Math.sin(a * Math.PI / 180)}" stroke="#3a1a10" stroke-width="2"/>`).join('')}
    <path d="M150 104 V96 C150 92 152 90 156 90 H176 C180 90 182 94 182 98 V104Z" fill="#3a2a20"/><rect x="154" y="93" width="10" height="5" fill="#ffcf8a" opacity=".6"/>
    <circle cx="158" cy="105" r="3" fill="#1a0a06"/><circle cx="176" cy="105" r="3" fill="#1a0a06"/>
    <path d="M24 130 V112 C24 106 34 104 44 106 C50 104 56 108 56 112 V130Z" fill="#3a1a0e"/>
    <path d="M40 106 C36 96 30 92 22 90" stroke="#2a1208" stroke-width="3" fill="none"/>
    <g transform="translate(40 104) rotate(-118)"><rect x="-4" y="-5" width="13" height="10" rx="2" fill="#2a2a2a"/><rect x="8" y="-3" width="24" height="6" rx="3" fill="#9a9aa0"/>
      ${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${9 + i * 3.8}" y="-4.2" width="1.6" height="1.4" fill="#e0e0e4"/>`).join('')}</g>
    ${[...Array(14)].map((_, i) => `<path d="M${8 + i * 14} 140 l${(i % 3) - 1} -${6 + (i % 4) * 3}" stroke="#5a2a10" stroke-width="1.2"/>`).join('')}
    <rect y="140" width="200" height="60" fill="#2a0e06"/>`,
  // Na wschód od Edenu: złota godzina nad doliną Salinas, rzędy pola fasoli, pociąg towarowy z chłopakiem na dachu wagonu, diabelski młyn w oddali
  eden: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a6a9a"/><stop offset=".55" stop-color="#f2a65a"/><stop offset="1" stop-color="#ffe0a0"/></linearGradient>
      <radialGradient id="${p}S" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6d8"/><stop offset=".4" stop-color="#ffe0a0" stop-opacity=".8"/><stop offset="1" stop-color="#ffcf5a" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <circle cx="62" cy="78" r="34" fill="url(#${p}S)"/>
    <path d="M0 84 C30 74 60 80 90 72 C120 66 160 74 200 66 V200 H0Z" fill="#7a8a5a" opacity=".7"/>
    <g fill="none" stroke="#4a3a2a" stroke-width="1.2" opacity=".85">
      <circle cx="164" cy="60" r="14"/>${[0, 30, 60, 90, 120, 150].map(a => `<path d="M${164 - 14 * Math.cos(a * Math.PI / 180)} ${60 - 14 * Math.sin(a * Math.PI / 180)} L${164 + 14 * Math.cos(a * Math.PI / 180)} ${60 + 14 * Math.sin(a * Math.PI / 180)}"/>`).join('')}
      <path d="M156 84 L164 60 L172 84"/>
    </g>
    <path d="M0 92 H200" stroke="#3a2a1a" stroke-width="1.4"/>
    <g fill="#2a1a10">
      <path d="M8 90 V80 H18 V74 H24 V80 H30 V90Z"/><circle cx="14" cy="91" r="2.4"/><circle cx="26" cy="91" r="2.4"/>
      ${[36, 66, 96, 126].map(x => `<rect x="${x}" y="76" width="27" height="14"/><circle cx="${x + 6}" cy="91" r="2.4"/><circle cx="${x + 21}" cy="91" r="2.4"/>`).join('')}
    </g>
    <path d="M22 72 C16 64 10 60 4 54" stroke="#e8dcc8" stroke-width="4" fill="none" opacity=".45" stroke-linecap="round"/>
    <g fill="#140a06" transform="translate(104 76)">
      <circle cx="0" cy="-14" r="3"/><path d="M-3 -11 C-4 -6 -4 -3 -2 0 H6 L10 4 L12 3 L8 -2 H2 L1 -10Z"/>
    </g>
    <path d="M0 96 H200 V200 H0Z" fill="#6a8a3a"/>
    ${[...Array(15)].map((_, i) => { const x = -140 + i * 34; return `<path d="M100 96 L${x} 200" stroke="#3e5a22" stroke-width="${2 + i % 2}"/>`; }).join('')}
    <path d="M0 96 H200 V104 H0Z" fill="#c8a85a" opacity=".35"/>
    <rect y="140" width="200" height="60" fill="#2a3a16" opacity=".65"/>`,
  // Bez twarzy: obraz przecięty na pół, ciepła i zimna strona, dwie sylwetki z bronią wymierzoną w siebie przez pęknięte lustro
  lustro: p => `
    <defs>
      <linearGradient id="${p}L" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a0a06"/><stop offset="1" stop-color="#ff6a2a"/></linearGradient>
      <linearGradient id="${p}P" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04101e"/><stop offset="1" stop-color="#4ab8ff"/></linearGradient>
      <linearGradient id="${p}S" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    </defs>
    <rect width="100" height="200" fill="url(#${p}L)"/>
    <rect x="100" width="100" height="200" fill="url(#${p}P)"/>
    <rect x="94" y="0" width="12" height="200" fill="url(#${p}S)" opacity=".5"/>
    <path d="M100 0 V200" stroke="#fff" stroke-width="1.4"/>
    <path d="M100 80 L92 88 L98 94 L90 106 M100 80 L108 86 L104 94 L112 100 M98 94 L104 94" stroke="#fff" stroke-width=".9" fill="none" opacity=".9"/>
    <g transform="translate(0 14)">
    <g fill="#0a0404">
      <circle cx="58" cy="58" r="8"/>
      <path d="M48 68 C52 66 64 66 68 70 L70 104 L76 140 H64 L60 110 L54 140 H42 L46 104 C44 92 44 78 48 68Z"/>
      <path d="M66 72 L92 76 L92 81 L66 80Z"/><path d="M86 72 H96 V78 H86Z"/>
    </g>
    <g fill="#020a12">
      <circle cx="142" cy="58" r="8"/>
      <path d="M152 68 C148 66 136 66 132 70 L130 104 L124 140 H136 L140 110 L146 140 H158 L154 104 C156 92 156 78 152 68Z"/>
      <path d="M134 72 L108 76 L108 81 L134 80Z"/><path d="M104 72 H114 V78 H104Z"/>
    </g>
    <circle cx="96" cy="75" r="2.4" fill="#ffd23f"/><circle cx="104" cy="75" r="2.4" fill="#bfe8ff"/>
    </g>
    ${[[30,30],[18,90],[76,24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#ffcf8a" opacity=".7"/>`).join('')}
    ${[[170,30],[182,90],[124,24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#dff4ff" opacity=".7"/>`).join('')}
    <rect y="140" width="200" height="60" fill="#040406"/>`,
  // Barry Lyndon: pejzaż jak obraz z XVIII wieku, mgliste wzgórza, wielki dąb, dwór w oddali, jeździec w trójgraniastym kapeluszu
  pejzaz: p => `
    <defs>
      <linearGradient id="${p}N" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a7a8a"/><stop offset=".5" stop-color="#d8c8a0"/><stop offset="1" stop-color="#f0dca8"/></linearGradient>
      <linearGradient id="${p}M" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4ead0" stop-opacity="0"/><stop offset=".5" stop-color="#f4ead0" stop-opacity=".55"/><stop offset="1" stop-color="#f4ead0" stop-opacity="0"/></linearGradient>
      <radialGradient id="${p}W" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1a1006" stop-opacity=".75"/></radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#${p}N)"/>
    <path d="M0 70 C20 62 40 66 60 58 C80 52 100 60 124 56 C150 52 176 60 200 54" stroke="#f4ead0" stroke-width="8" fill="none" opacity=".35"/>
    <path d="M0 96 C30 84 60 90 90 82 C120 76 160 86 200 78 V200 H0Z" fill="#8a9a78" opacity=".75"/>
    <path d="M122 84 V72 H128 V66 L134 60 L140 66 V72 H162 V84Z" fill="#a8a090"/>
    <path d="M128 72 H162 M134 76 H136 M144 76 H146 M154 76 H156" stroke="#7a7262" stroke-width="1"/>
    <rect y="80" width="200" height="22" fill="url(#${p}M)"/>
    <path d="M0 112 C40 100 90 108 130 100 C160 94 180 100 200 98 V200 H0Z" fill="#5a6a3a"/>
    <path d="M58 116 C56 98 60 86 54 72" stroke="#2a2014" stroke-width="5" fill="none"/>
    <path d="M56 84 C46 78 40 80 32 74 M56 92 C66 86 74 88 80 82" stroke="#2a2014" stroke-width="2.4" fill="none"/>
    <g fill="#3a4a26">
      <circle cx="54" cy="60" r="18"/><circle cx="36" cy="70" r="14"/><circle cx="74" cy="68" r="15"/><circle cx="46" cy="48" r="12"/><circle cx="66" cy="50" r="11"/>
    </g>
    <g fill="#4a5a30" opacity=".8"><circle cx="58" cy="54" r="9"/><circle cx="42" cy="64" r="7"/></g>
    <g fill="#1e1a12" transform="translate(110 106)">
      <path d="M-14 0 C-12 -6 -2 -8 8 -7 C11 -10 13 -13 15 -16 L18 -15 C17 -11 15 -7 12 -4 C14 0 14 6 12 12 L10 12 L11 4 L6 2 L-2 3 L-6 12 H-8 L-6 2 C-10 4 -12 8 -14 12 H-16 C-15 6 -15 3 -14 0Z"/>
      <path d="M-4 -7 C-4 -14 0 -18 3 -20 C6 -18 6 -12 4 -7Z"/><circle cx="3" cy="-23" r="2.6"/>
      <path d="M-2 -25 L3 -28 L8 -25 L3 -24Z"/>
    </g>
    <path d="M104 99 V103" stroke="#b81e1e" stroke-width="3"/>
    <rect width="200" height="200" fill="url(#${p}W)"/>
    <rect y="140" width="200" height="60" fill="#1a1608" opacity=".7"/>`,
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
      ${f.zaplecze && f.notatka ? '<span class="komentarz-tag" title="mój komentarz">✎</span>' : ''}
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
  const W = m.clientWidth - rama - 16 - (waski ? 0 : 48);   // bez górnej granicy: szerszy ekran = więcej pudełek w rzędzie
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
    $('ile').textContent = !szukane ? opisZaplecza : kolejnosc.length ? `znaleziono: ${kolejnosc.length}` : 'nic tu nie ma';
    $('losuj').disabled = !kolejnosc.length;
    return;
  }
  const doObejrzenia = [...filmy.values()].filter(f => f.status !== 'obejrzane').length;
  $('ile').textContent = `${doObejrzenia} do obejrzenia`;
  $('losuj').disabled = doObejrzenia === 0;
}
const naStrone = s => { strona = s; rysuj(); };

// ---------- dane ----------
let szukane = '', opisZaplecza = '';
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
  };
  if (szukane){
    // wszystkie słowa muszą pasować: tytuł (polski i oryginalny), rok, reżyser, obsada, gatunek, mój komentarz
    const slowa = norm(szukane).split(' ').filter(Boolean);
    const pasuje = f => { const t = ' ' + norm([f.tytul, f.pl, f.rok, f.rezyser, ...(f.obsada || []), f.gatunek, f.notatka].join(' ')); return slowa.every(w => t.includes(w)); };
    for (const k in wDziale) wDziale[k] = wDziale[k].filter(pasuje);
  }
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
      ${f.zaplecze && f.notatka ? `<figure class="od-wlasciciela"><figcaption>mój komentarz</figcaption><blockquote>${esc(f.notatka)}</blockquote></figure>` : ''}
      <dl class="dane">
        ${f.rezyser ? `<dt>reżyseria</dt><dd>${esc(f.rezyser)}</dd>` : ''}
        ${f.obsada?.length ? `<dt>obsada</dt><dd>${f.obsada.map(esc).join(', ')}</dd>` : ''}
        <dt>rok</dt><dd>${f.rok}</dd>
        ${czas ? `<dt>czas</dt><dd>${czas} (${f.minuty} min)</dd>` : ''}
        ${f.gatunek ? `<dt>gatunek</dt><dd>${esc(f.gatunek)}</dd>` : ''}
        ${f.status === 'obejrzane' ? `<dt>obejrzany</dt><dd>${f.obejrzano ? esc(f.obejrzano) : 'tak'}${f.ocena ? ` · ocena ${esc(f.ocena)}/10` : ''}</dd>` : ''}
        ${f.zaplecze && f.status !== 'obejrzane' && f.dodano ? `<dt>chcę zobaczyć</dt><dd>od ${esc(f.dodano)}</dd>` : ''}
        ${f.kraje?.length ? `<dt>kraj</dt><dd>${f.kraje.map(esc).join(', ')}</dd>` : ''}
        ${f.notatka && !f.zaplecze ? `<dt>notatka</dt><dd>${esc(f.notatka)}</dd>` : ''}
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
$('szukaj')?.addEventListener('input', e => {
  szukane = e.target.value.trim(); strona = 0;
  zbuduj();
  // nic w tym dziale, a w drugim coś jest → przejdź tam
  const inny = Object.keys(DZIALY).find(k => liczby[k]);
  if (!kolejnosc.length && inny){ dzial = inny; zbuduj(); }
  rysuj();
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
      if (zaplecze.zaktualizowano) opisZaplecza = `z Filmwebu · ${new Date(zaplecze.zaktualizowano).toLocaleDateString('pl-PL')}`;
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
