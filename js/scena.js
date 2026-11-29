// Cztery sceny. side: gdzie stoi jabłko (tekst ląduje po drugiej stronie).
const S = [
  {h:'jabłko.',          p:'czerwone, trochę żółte, z listkiem.', side:'right', bg:'#ffe066'},
  {h:'wciąż jabłko.',    p:'przewiń dalej.',                      side:'right', bg:'#ffd23f'},
  {h:'jabłko po lewej.', p:'dla odmiany.',                        side:'left',  bg:'#ffbf1f'},
  {h:'to tyle.',         p:'jabłko się kończy.',                  side:'big',   bg:'#fff1a8'},
];

const scene = document.querySelector('.scene');
const pos = document.querySelector('.a-pos');
const spin = document.querySelector('.a-spin');
const img = spin.querySelector('img');
const main = document.querySelector('main');
const dots = document.querySelector('.dots');

const textSide = s => s.side === 'left' ? 'tr' : s.side === 'big' ? 'tb' : 'tl';
scene.insertAdjacentHTML('beforeend', S.map((s, i) => {
  const tag = i === 0 ? 'h1' : 'h2';
  return `<div class="tpos ${textSide(s)}"><div class="t"><${tag}>${s.h}</${tag}><p>${s.p}</p></div></div>`;
}).join(''));
const texts = [...scene.querySelectorAll('.t')];
main.innerHTML = S.map((_, i) => `<section class="stop" id="s${i + 1}"></section>`).join('');
dots.innerHTML = S.map((s, i) => `<a href="#s${i + 1}" aria-label="Scena ${i + 1}"></a>`).join('');
const dotEls = [...dots.children];

function pose(s){
  const narrow = innerWidth < 760;
  if (s.side === 'big')  return {x:'0vw', y: narrow ? '-14vh' : '-7vh', s:1.15};
  if (s.side === 'left') return {x: narrow ? '0vw' : '-22vw', y: narrow ? '-14vh' : '0vh', s:1};
  return {x: narrow ? '0vw' : '22vw', y: narrow ? '-14vh' : '0vh', s:1};
}

let cur = -1, turns = 0;
function go(i, animate = true){
  if (i === cur) return;
  const dir = cur < 0 ? 0 : Math.sign(i - cur);
  turns += dir * Math.abs(i - cur);   // pełny obrót na każdą przeskoczoną scenę, w kierunku przewijania
  cur = i;
  const s = S[i], p = pose(s);
  scene.style.setProperty('--bg', s.bg);
  pos.style.setProperty('--x', p.x);
  pos.style.setProperty('--y', p.y);
  pos.style.setProperty('--s', p.s);
  spin.style.setProperty('--r', (turns * 360 + (s.side === 'left' ? -10 : 0)) + 'deg');
  if (animate && dir) { img.classList.remove('hop'); void img.offsetWidth; img.classList.add('hop'); }
  texts.forEach((t, k) => {
    t.classList.toggle('in', k === i);
    t.classList.toggle('past', k < i);
  });
  dotEls.forEach((d, k) => d.classList.toggle('on', k === i));
}

// innerHeight bywa 0 (np. ukryta karta), wtedy dzielenie daje NaN, a NaN || 0 = pierwsza scena
const current = () => Math.max(0, Math.min(S.length - 1, Math.round(scrollY / innerHeight) || 0));
addEventListener('scroll', () => go(current()), {passive:true});
addEventListener('resize', () => { const i = cur; cur = -1; go(i, false); });
go(current(), false);
