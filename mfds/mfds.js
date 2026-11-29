// Strona /mfds: mój słownik z „The Message from Deep Space” w klimacie gry (terminal, kineskop).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function rysuj(slowa){
  $('lista').innerHTML = slowa.map(s => `
    <li class="slowo">
      <span class="wiersz"><span class="nr">SIGNAL ${s.id}</span><span class="kropki"></span><span class="ja">${esc(s.nazwa)}</span></span>
      ${s.notatka ? `<span class="notka">${esc(s.notatka)}</span>` : ''}
    </li>`).join('');
}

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
  $('meta').textContent = `· ${d.slowa.length} SŁÓW · ZAPIS Z ${new Date(d.zapis_z).toLocaleDateString('pl-PL')}`;
  rysuj(d.slowa);
  licznik(d.slowa.length);
})();
