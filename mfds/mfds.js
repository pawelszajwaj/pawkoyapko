// Strona /mfds: mój słownik z „The Message from Deep Space” + porównanie z plikiem kumpla.
// Plik kumpla (DICTIONARY-1.save) jest czytany wyłącznie w przeglądarce, nigdzie nie wysyłany.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => (s || '').trim().toUpperCase().replace(/\s+/g, ' ');

let moje = new Map();   // id → {nazwa, notatka}
let kumpel = null;      // id → nazwa (po wczytaniu pliku)
let filtr = 'all';

function stan(id){
  const a = moje.get(id)?.nazwa, b = kumpel?.get(id);
  if (!kumpel) return '';
  if (a != null && b != null) return norm(a) === norm(b) ? 'same' : 'diff';
  return a != null ? 'mine' : 'his';
}

function rysuj(){
  const ids = [...new Set([...moje.keys(), ...(kumpel ? kumpel.keys() : [])])].sort((x, y) => y - x); // -1, -2, …
  const widoczne = ids.filter(id => filtr === 'all' || stan(id) === filtr);
  $('lista').innerHTML = widoczne.map(id => {
    const m = moje.get(id), k = kumpel?.get(id), s = stan(id);
    return `<li class="slowo ${s}">
      <span class="nr">#${-id}</span>
      <span class="ja">${m ? esc(m.nazwa) : '<span class="brak">— brak u mnie —</span>'}</span>
      ${kumpel ? `<span class="on">${k != null ? esc(k) : '<span class="brak">brak</span>'}</span>` : ''}
      ${m?.notatka ? `<span class="notka">${esc(m.notatka)}</span>` : ''}
    </li>`;
  }).join('') || '<li class="slowo"><span class="nr">—</span><span class="ja">nic tu nie ma</span></li>';

  if (kumpel) {
    const wsp = ids.filter(id => moje.has(id) && kumpel.has(id));
    const same = wsp.filter(id => stan(id) === 'same').length;
    $('score').hidden = false;
    $('score').textContent = `Zgodnych nazw: ${same} z ${wsp.length} wspólnych sygnałów` +
      (wsp.length ? ` (${Math.round(same / wsp.length * 100)}%)` : '') + '.';
  }
}

// --- wczytywanie pliku kumpla (format zapisu gry: wordDict.keys / wordDict.values) ---
$('plik').addEventListener('change', async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const d = JSON.parse((await f.text()).replace(/^﻿/, ''));
    const keys = d?.wordDict?.keys, vals = d?.wordDict?.values;
    if (!Array.isArray(keys) || !Array.isArray(vals)) throw new Error('to nie wygląda na DICTIONARY-1.save');
    kumpel = new Map(keys.map((k, i) => [k, vals[i]]));
    $('filtry').hidden = false;
    $('note').textContent = `Wczytano słownik kumpla: ${kumpel.size} słów (plik „${f.name}”, tylko w tej przeglądarce).`;
    rysuj();
  } catch (err) {
    $('note').textContent = 'Nie udało się wczytać pliku: ' + err.message;
  }
  e.target.value = '';
});

$('filtry').addEventListener('click', e => {
  const b = e.target.closest('button[data-f]');
  if (!b) return;
  filtr = b.dataset.f;
  document.querySelectorAll('#filtry button').forEach(x => x.setAttribute('aria-selected', x === b));
  rysuj();
});

$('pokaz').addEventListener('click', () => {
  const ukryte = document.body.classList.toggle('ukryte');
  $('pokaz').textContent = ukryte ? 'pokaż słowa' : 'ukryj słowa';
  $('pokaz').setAttribute('aria-pressed', String(!ukryte));
});

(async () => {
  const d = await (await fetch('/mfds/slownik.json', {cache:'no-cache'})).json();
  moje = new Map(d.slowa.map(s => [s.id, s]));
  $('meta').textContent = `${d.slowa.length} słów, stan zapisu z ${new Date(d.zapis_z).toLocaleDateString('pl-PL')}.`;
  rysuj();
})();
