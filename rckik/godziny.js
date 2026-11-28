// Godziny otwarcia w formacie OpenStreetMap (opening_hours), wersja uproszczona:
//   "24/7"   "Mo-Fr 08:00-18:00; Sa 10:00-15:00; Su off"   "Mo,We 12:00-15:00,17:00-22:00"   "10:00-02:00"
// Obsługuje dni, zakresy dni, kilka przedziałów, "off"/"closed", godziny po północy.
// Święta (PH), miesiące i inne rzadkie zapisy są pomijane; gdy zapisu nie da się zrozumieć → null.
const Godziny = (() => {
  const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const NAMES = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'];
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const fmt = min => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

  function parseDays(s){
    const out = new Set();
    for (const part of s.split(',')) {
      const [a, b] = part.split('-');
      const i = DAYS.indexOf(a), j = b ? DAYS.indexOf(b) : i;
      if (i < 0 || j < 0) return null;
      for (let k = i; ; k = (k + 1) % 7) { out.add(k); if (k === j) break; }
    }
    return [...out];
  }

  function parseTimes(s){
    if (/^(off|closed)$/i.test(s)) return [];
    const out = [];
    for (const part of s.split(',')) {
      const m = part.trim().match(/^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})\+?$/);
      if (!m) return null;
      let from = toMin(m[1]), to = toMin(m[2]);
      if (to <= from) to += 24 * 60; // np. 18:00-02:00
      out.push([from, to]);
    }
    return out;
  }

  // → tablica 7 dni (pon..nd), każdy dzień: lista przedziałów [od, do] w minutach od północy
  function parse(text){
    if (!text) return null;
    text = text.trim();
    if (text === '24/7') return DAYS.map(() => [[0, 24 * 60]]);
    const week = DAYS.map(() => null);
    // reguły rozdziela ";", a czasem też ", " przed kolejnymi dniami
    const rules = text.split(/;\s*|,\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/).map(r => r.trim()).filter(Boolean);
    for (const rule of rules) {
      if (/^PH\b/.test(rule)) continue; // święta pomijamy
      const m = rule.match(/^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:[-,](?:Mo|Tu|We|Th|Fr|Sa|Su))*)(?:,PH)?\s+(.+)$/);
      const days = m ? parseDays(m[1]) : [0, 1, 2, 3, 4, 5, 6];
      const times = parseTimes(m ? m[2] : rule);
      if (!days || !times) return null;
      for (const d of days) week[d] = times; // późniejsza reguła nadpisuje wcześniejszą (jak w OSM)
    }
    return week.map(d => d || []); // dni bez reguły = zamknięte
  }

  // Stan na teraz: {open, label}. Dzień tygodnia i godzina z zegara przeglądarki.
  function status(week, now = new Date()){
    if (!week) return null;
    const day = (now.getDay() + 6) % 7; // JS: 0 = niedziela → nasze 0 = poniedziałek
    const min = now.getHours() * 60 + now.getMinutes();
    const prev = week[(day + 6) % 7].find(([, to]) => to > 24 * 60 && min < to - 24 * 60); // wczorajsze po północy
    if (prev) return {open: true, label: `otwarte do ${fmt(prev[1])}`};
    const cur = week[day].find(([from, to]) => min >= from && min < to);
    if (cur) {
      const soon = cur[1] - min <= 45;
      return {open: true, soon, label: cur[1] - cur[0] >= 24 * 60 ? 'otwarte całą dobę' : `otwarte do ${fmt(cur[1])}`};
    }
    const later = week[day].find(([from]) => from > min);
    if (later) return {open: false, label: `zamknięte · otwiera o ${fmt(later[0])}`};
    for (let k = 1; k <= 7; k++) {
      const d = (day + k) % 7, first = week[d][0];
      if (first) return {open: false, label: `zamknięte · otwiera ${k === 1 ? 'jutro' : NAMES[d]} o ${fmt(first[0])}`};
    }
    return {open: false, label: 'zamknięte'};
  }

  // Wiersze do tabelki tygodnia: [{name, text, today}]
  function rows(week, now = new Date()){
    const today = (now.getDay() + 6) % 7;
    return week.map((iv, d) => ({
      name: NAMES[d], today: d === today,
      text: iv.length ? iv.map(([a, b]) => b - a >= 24 * 60 ? 'całą dobę' : `${fmt(a)}–${fmt(b)}`).join(', ') : 'zamknięte',
    }));
  }

  return {parse, status, rows};
})();
