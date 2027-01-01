// Filtr efektów relikwii: wszystkie możliwe efekty z danych gry, pogrupowane w kategorie i rodziny.
// Zaznaczać można całą kategorię, całą rodzinę (wszystkie poziomy) albo pojedyncze poziomy (+1, +2…).
// Każde zaznaczenie to „grupa”; tryb „którykolwiek” = relikwia trafia w co najmniej jedną grupę,
// tryb „wszystkie” = relikwia trafia w każdą grupę. Używane w kolekcji i w oknie wyboru w kreatorze.
const EF = (() => {
  let D = null;
  const famIds = new Map();   // rodzina → [id efektów]
  const famLv = new Map();    // rodzina → [[poziom, [id…]]] posortowane
  const catFams = new Map();  // kategoria → [rodzina…]
  let famCount = new Map(), catCount = new Map();
  const S = {groups:new Map(), mode:'any', q:'', attr:{kolor:new Set(), typ:new Set(), rozmiar:new Set()}}; // groups: klucz → {label, ids:Set}
  // cechy samej relikwii: w obrębie sekcji „lub”, między sekcjami „i” (niezależnie od trybu efektów)
  const CECHY = [
    ['kolor', 'Kolor', [['0', 'czerwona', 'c-red'], ['1', 'niebieska', 'c-blue'], ['2', 'żółta', 'c-yellow'], ['3', 'zielona', 'c-green']]],
    ['typ', 'Typ', [['0', 'zwykła'], ['1', 'Deep of Night']]],
    ['rozmiar', 'Rozmiar', [['Grand', 'Grand'], ['Polished', 'Polished'], ['Delicate', 'Delicate'], ['Unique', 'Unique']]],
  ];
  const cechaLabel = (k, v) => CECHY.find(c => c[0] === k)[2].find(x => x[0] === v)[1];

  function init(dane){
    D = dane;
    [famIds, famLv, catFams].forEach(m => m.clear()); // zmiana wersji gry
    for (const [id, v] of Object.entries(D.effects)) {
      if (v.length < 4) continue;
      const f = v[3];
      if (!famIds.has(f)) famIds.set(f, []);
      famIds.get(f).push(+id);
    }
    for (const [f, ids] of famIds) {
      const lv = new Map();
      ids.forEach(id => { const p = D.effects[id][4] || ''; if (!lv.has(p)) lv.set(p, []); lv.get(p).push(id); });
      const sorted = [...lv].sort((a, b) => (parseFloat(a[0]) || 0) - (parseFloat(b[0]) || 0));
      famLv.set(f, sorted);
    }
    D.cats.forEach(c => catFams.set(c, []));
    D.fams.forEach(([name, cat], f) => { if (famIds.has(f)) catFams.get(cat)?.push(f); });
    catFams.forEach(list => list.sort((a, b) => D.fams[a][0].localeCompare(D.fams[b][0])));
  }

  // ile relikwii z kolekcji ma daną rodzinę / kategorię (do liczników przy efektach)
  function policz(relics){
    famCount = new Map(); catCount = new Map();
    for (const r of relics) {
      const fs = new Set([...r.eff, ...r.curses].map(e => D.effects[e]?.[3]).filter(f => f != null));
      fs.forEach(f => famCount.set(f, (famCount.get(f) || 0) + 1));
      new Set([...fs].map(f => D.fams[f][1])).forEach(c => catCount.set(c, (catCount.get(c) || 0) + 1));
    }
  }

  const ids = r => new Set([...r.eff, ...r.curses]);
  /** liczba trafionych grup, albo -1 gdy relikwia nie przechodzi filtra */
  function trafia(r){
    if (!S.groups.size) return 0;
    const mine = ids(r);
    let hit = 0;
    for (const g of S.groups.values()) if ([...g.ids].some(e => mine.has(e))) hit++;
    if (S.mode === 'all' ? hit === S.groups.size : hit > 0) return hit;
    return -1;
  }

  // ---------- zaznaczanie ----------
  function toggleCat(c){
    const k = 'c:' + c;
    if (S.groups.has(k)) S.groups.delete(k);
    else S.groups.set(k, {label:c, cat:true, ids:new Set(catFams.get(c).flatMap(f => famIds.get(f)))});
  }
  function toggleFam(f){
    const k = 'f:' + f;
    if (S.groups.has(k)) S.groups.delete(k);
    else S.groups.set(k, {label:D.fams[f][0], ids:new Set(famIds.get(f))});
  }
  // pojedynczy poziom: zmienia zestaw poziomów w grupie rodziny
  function toggleLv(f, lvl){
    const k = 'f:' + f, lvIds = famLv.get(f).find(([p]) => p === lvl)[1];
    let g = S.groups.get(k);
    const wszystkie = g && g.ids.size === famIds.get(f).length;
    if (!g || wszystkie) { g = {label:D.fams[f][0], ids:new Set()}; S.groups.set(k, g); }
    const on = lvIds.every(e => g.ids.has(e));
    lvIds.forEach(e => on ? g.ids.delete(e) : g.ids.add(e));
    if (!g.ids.size) S.groups.delete(k);
    else {
      const wybrane = famLv.get(f).filter(([, l]) => l.every(e => g.ids.has(e))).map(([p]) => p);
      g.label = D.fams[f][0] + (g.ids.size === famIds.get(f).length ? '' : ' ' + wybrane.join('/'));
    }
  }

  // ---------- panel ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function render(el){
    const q = S.q.trim().toLowerCase();
    const cechy = CECHY.map(([k, nazwa, opcje]) => `<section class="fx-cat fx-attr">
        <div class="fx-cat-h"><b>${nazwa}</b></div>
        <ul>${opcje.map(([v, l, cls]) => `<li><label class="${cls || ''}"><input type="checkbox" data-attr="${k}" value="${v}" ${S.attr[k].has(v) ? 'checked' : ''}>
          ${cls ? '<i class="gem-mini"></i>' : ''}${l}</label></li>`).join('')}</ul></section>`).join('');
    el.innerHTML = cechy + D.cats.map(c => {
      const fams = catFams.get(c).filter(f => !q || D.fams[f][0].toLowerCase().includes(q) || c.toLowerCase().includes(q));
      if (!fams.length) return '';
      const catOn = S.groups.has('c:' + c);
      return `<section class="fx-cat${catOn ? ' on' : ''}">
        <label class="fx-cat-h"><input type="checkbox" data-cat="${esc(c)}" ${catOn ? 'checked' : ''}>
          <b>${esc(c)}</b> <small>${catCount.get(c) || 0} relikwii · ${catFams.get(c).length} efektów</small></label>
        <ul>${fams.map(f => {
          const g = S.groups.get('f:' + f), n = famCount.get(f) || 0;
          const lv = famLv.get(f);
          return `<li class="${n ? '' : 'brak'}"><label title="${esc(opisFam(f))}"><input type="checkbox" data-fam="${f}" ${g || catOn ? 'checked' : ''} ${catOn ? 'disabled' : ''}>
            ${esc(D.fams[f][0])} <small>${n}</small></label>
            ${lv.length > 1 ? `<span class="lv">${lv.map(([p, l]) => `<button type="button" data-fam="${f}" data-lv="${esc(p)}" aria-pressed="${!!g && g.ids.size < famIds.get(f).length && l.every(e => g.ids.has(e))}">${esc(p || 'bazowy')}</button>`).join('')}</span>` : ''}
          </li>`;
        }).join('')}</ul></section>`;
    }).join('');
  }

  function chips(el){
    const attr = Object.entries(S.attr).flatMap(([k, set]) => [...set].map(v =>
      `<button type="button" class="fx-chip attr" data-del="a:${k}:${esc(v)}">${esc(cechaLabel(k, v))} ✕</button>`));
    el.innerHTML = attr.join('') + [...S.groups].map(([k, g]) => `<button type="button" class="fx-chip${g.cat ? ' cat' : ''}" data-del="${esc(k)}">${esc(g.label)} ✕</button>`).join('');
    el.hidden = !attr.length && !S.groups.size;
  }
  const ileFiltrow = () => S.groups.size + Object.values(S.attr).reduce((n, s) => n + s.size, 0);

  // podpina zdarzenia panelu; onChange wywoływane po każdej zmianie zaznaczenia
  function bind(panel, onChange){
    panel.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.attr) { const set = S.attr[t.dataset.attr]; t.checked ? set.add(t.value) : set.delete(t.value); }
      else if (t.dataset.cat) toggleCat(t.dataset.cat);
      else if (t.dataset.fam != null && t.type === 'checkbox') toggleFam(+t.dataset.fam);
      else return;
      onChange();
    });
    panel.addEventListener('click', e => {
      const b = e.target.closest('button[data-lv]');
      if (!b) return;
      toggleLv(+b.dataset.fam, b.dataset.lv);
      onChange();
    });
  }

  return {init, policz, trafia, render, chips, bind, S, ileFiltrow,
          remove:k => { if (k.startsWith('a:')) { const [, a, v] = k.split(':'); S.attr[a].delete(v); } else S.groups.delete(k); },
          clear:() => { S.groups.clear(); Object.values(S.attr).forEach(x => x.clear()); }};
})();
