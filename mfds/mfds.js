// Strona /mfds: mój słownik z „The Message from Deep Space” w klimacie gry (terminal, kineskop)
// + porównanie ze słownikiem innego gracza (plik DICTIONARY-1.save czytany tylko w przeglądarce).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => (s || '').trim().toUpperCase().replace(/\s+/g, ' ');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DOMYSLNA_NOTATKA = '??? ADD NOTES HERE ???';

let moje = new Map();  // id → {nazwa, notatka}
let inny = null;       // id → {nazwa, notatka} z wczytanego pliku
let filtr = 'all';

function stan(id){
  if (!inny) return '';
  const a = moje.get(id), b = inny.get(id);
  if (a && b) return norm(a.nazwa) === norm(b.nazwa) ? 'same' : 'diff';
  return a ? 'mine' : 'his';
}
const ZNAK = {same:'=', diff:'≠', mine:'+', his:'?', '':''};

function rysuj(){
  const ids = [...new Set([...moje.keys(), ...(inny ? inny.keys() : [])])].sort((x, y) => y - x); // -1, -2, …
  const widoczne = ids.filter(id => filtr === 'all' || stan(id) === filtr);
  $('lista').innerHTML = widoczne.map(id => {
    const m = moje.get(id), o = inny?.get(id), s = stan(id);
    return `<li class="slowo ${s}">
      <span class="wiersz"><span class="nr">${inny ? `<b class="znak">${ZNAK[s]}</b>` : ''}SIGNAL ${id}</span><span class="kropki"></span>
        <span class="ja">${m ? esc(m.nazwa) : '<i class="brak">— BRAK —</i>'}</span></span>
      ${m?.notatka ? `<span class="notka">${esc(m.notatka)}</span>` : ''}
      ${inny ? `<span class="on">INNY: ${o ? esc(o.nazwa) : '<i class="brak">— BRAK —</i>'}</span>` : ''}
      ${o?.notatka ? `<span class="notka on-notka">${esc(o.notatka)}</span>` : ''}
    </li>`;
  }).join('') || '<li class="slowo"><span class="wiersz">&gt; BRAK WPISÓW<span class="cursor">█</span></span></li>';

  if (inny) {
    const wsp = ids.filter(id => moje.has(id) && inny.has(id));
    const same = wsp.filter(id => stan(id) === 'same').length;
    $('info').innerHTML = `&gt; WCZYTANO ${inny.size} SŁÓW INNEGO GRACZA · ZGODNOŚĆ: ${same}/${wsp.length}` +
      (wsp.length ? ` (${Math.round(same / wsp.length * 100)}%)` : '') + ' · = ZGODNE · ≠ RÓŻNE · + TYLKO U MNIE · ? TYLKO W WCZYTANYM';
  }
}

// --- słownik innego gracza (format zapisu gry: wordDict / descDict) ---
$('plik').addEventListener('change', async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const d = JSON.parse((await f.text()).replace(/^﻿/, ''));
    const keys = d?.wordDict?.keys, vals = d?.wordDict?.values;
    if (!Array.isArray(keys) || !Array.isArray(vals)) throw new Error('TO NIE WYGLĄDA NA DICTIONARY-1.SAVE');
    const opisy = new Map((d.descDict?.keys || []).map((k, i) => [k, (d.descDict.values[i]?.desc || '').trim()]));
    inny = new Map(keys.map((k, i) => {
      const n = opisy.get(k);
      return [k, {nazwa:vals[i], notatka:n && n !== DOMYSLNA_NOTATKA ? n : ''}];
    }));
    filtr = 'all';
    document.querySelectorAll('#filtry button').forEach(x => x.setAttribute('aria-selected', x.dataset.f === 'all'));
    $('filtry').hidden = $('info').hidden = $('zamknij').hidden = false;
    rysuj();
  } catch (err) {
    $('info').hidden = false;
    $('info').textContent = '> BŁĄD ODCZYTU: ' + err.message;
  }
  e.target.value = '';
});

$('zamknij').addEventListener('click', () => {
  inny = null; filtr = 'all';
  $('filtry').hidden = $('info').hidden = $('zamknij').hidden = true;
  rysuj();
});

$('filtry').addEventListener('click', e => {
  const b = e.target.closest('button[data-f]');
  if (!b) return;
  filtr = b.dataset.f;
  document.querySelectorAll('#filtry button').forEach(x => x.setAttribute('aria-selected', x === b));
  rysuj();
});

// licznik słów: przewija cyfry do docelowej liczby, jak licznik mechaniczny
function licznik(n){
  const el = $('licznik'), pad = v => String(v).padStart(4, '0');
  if (reduce) { el.textContent = pad(n); return; }
  let v = 0;
  const krok = () => { v = Math.min(n, v + Math.ceil(n / 40)); el.textContent = pad(v); if (v < n) requestAnimationFrame(krok); };
  krok();
}

// oscyloskop: fala, która lekko faluje (zatrzymana przy ograniczonym ruchu)
function oscyloskop(){
  const path = $('fala');
  const draw = t => {
    let d = '';
    for (let x = 0; x <= 400; x += 4) {
      const y = 30 + Math.sin(x / 14 + t / 300) * 16 * (0.6 + 0.4 * Math.sin(x / 90 + t / 1700)) + Math.sin(x / 3 + t / 90) * 1.2;
      d += (x ? 'L' : 'M') + x + ' ' + y.toFixed(1);
    }
    path.setAttribute('d', d);
    if (!reduce) requestAnimationFrame(draw);
  };
  draw(0);
}

$('pokaz').addEventListener('click', () => {
  const ukryte = document.body.classList.toggle('ukryte');
  $('pokaz').textContent = ukryte ? '[ ODSZYFRUJ ]' : '[ ZASZYFRUJ ]';
  $('pokaz').setAttribute('aria-pressed', String(!ukryte));
});

// zielony albo niebieski fosfor, jak monitory w grze; zapamiętany w tej przeglądarce
if (localStorage.getItem('mfds-fosfor') === 'niebieski') document.body.classList.add('niebieski');
$('fosfor').addEventListener('click', () => {
  const nieb = document.body.classList.toggle('niebieski');
  localStorage.setItem('mfds-fosfor', nieb ? 'niebieski' : 'zielony');
});

(async () => {
  oscyloskop();
  const d = await (await fetch('/mfds/slownik.json', {cache:'no-cache'})).json();
  moje = new Map(d.slowa.map(s => [s.id, s]));
  $('meta').textContent = `· ${d.slowa.length} SŁÓW · ZAPIS Z ${new Date(d.zapis_z).toLocaleDateString('pl-PL')}`;
  rysuj();
  licznik(d.slowa.length);
})();
