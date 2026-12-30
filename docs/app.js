import { fetchCenters, groupCenters, openCodes, saturdays } from './seats.js';

const $ = (id) => document.getElementById(id);
const EVERY_MIN = 5; // College Board caches its answers for about 5 minutes, so faster finds nothing sooner
const MONTHS = 9; // same reach as sat_seats.py

function el(tag, text, props = {}) {
  return Object.assign(document.createElement(tag), { textContent: text ?? '' }, props);
}
const nice = (date) => new Date(date + 'T00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const url = new URLSearchParams(location.search);
let country = (url.get('country') || 'MN').toUpperCase();
let date = url.get('date');
let found = new Map(); // date -> centers
let run = 0; // goes up on every country change, so late replies for the old one are dropped
let lastCheck = 0;
let searching = false; // true once the first scan is over
let hall = null;

// ---------- 3D (the list works without it)
try {
  const { createScene } = await import('./scene.js');
  hall = createScene(document.querySelector('canvas'), {
    onPick: (c) => select(c.code, true),
    onHover: (c, e) => {
      $('tip').hidden = !c;
      document.querySelector('canvas').style.cursor = c ? 'pointer' : '';
      if (!c) return;
      $('tip').replaceChildren(el('b', c.name), c.seatAvailability ? 'Seats open' : 'Full');
      const box = $('hall').getBoundingClientRect();
      const x = Math.min(e.clientX - box.left + 14, box.width - 270), y = Math.max(8, e.clientY - box.top - 60);
      $('tip').style.transform = `translate(${x}px,${y}px)`;
    },
  });
} catch (e) {
  console.error(e);
  $('legend').textContent = 'The 3D view could not start in this browser. The list still works.';
}

function select(code, fromScene) {
  for (const b of $('list').querySelectorAll('button')) {
    const on = b.dataset.code === code;
    b.setAttribute('aria-current', on);
    if (on && fromScene) b.scrollIntoView({ block: 'nearest' });
  }
  hall?.focus(code);
  $('overview').hidden = !hall;
}
$('overview').onclick = () => {
  $('overview').hidden = true;
  hall.overview();
};

// ---------- drawing
function drawDates() {
  $('dates').replaceChildren(
    ...[...found.keys()].sort().map((d) => {
      const n = openCodes(found.get(d)).size;
      const b = el('button', nice(d), { onclick: () => pick(d) });
      b.append(el('small', n ? `${n} of ${found.get(d).length} open` : 'All full'));
      b.setAttribute('aria-pressed', d === date);
      return b;
    }),
  );
}

function drawHint() {
  const next = [...found.keys()].sort().find((d) => openCodes(found.get(d)).size);
  $('hint').hidden = !next || !found.get(date) || openCodes(found.get(date)).size > 0;
  if (next) {
    $('hint').textContent = `Seats are open on ${nice(next)}`;
    $('hint').onclick = () => pick(next);
  }
}

function drawChecked() {
  $('checked').textContent = `${nice(date)}, checked at ${clock(lastCheck)}. ` + (searching ? `Searching every date again every ${EVERY_MIN} minutes while this tab is open.` : '');
}

function draw(keepView) {
  const centers = found.get(date) || [];
  const open = openCodes(centers).size;
  const groups = groupCenters(centers);
  $('result').hidden = !centers.length;
  $('headline').textContent = open ? `${open} of ${centers.length} centers have seats` : `All ${centers.length} centers are full`;
  drawChecked();
  if ($('news').hidden) document.title = centers.length ? `${open} open, SAT ${nice(date)}` : 'SAT Seat Tracker';
  const scroll = $('list').scrollTop;
  $('list').replaceChildren(
    ...groups.flatMap((g) => {
      const h = el('h2', g.name);
      h.append(el('span', `${openCodes(g.centers).size} of ${g.centers.length} open`));
      return [h, ...g.centers.map(row)];
    }),
  );
  $('list').scrollTop = keepView ? scroll : 0;
  if (!keepView) $('overview').hidden = true;
  $('tip').hidden = true;
  hall?.show(groups, { country, keepView });
  drawDates();
  drawHint();
}

function row(c) {
  const b = el('button', '', { className: c.seatAvailability ? 'open' : '', onclick: () => select(c.code) });
  b.dataset.code = c.code;
  const text = el('span');
  text.append(el('b', c.name), el('small', [c.address1, c.address2, c.address3, c.city].filter(Boolean).join(', ')), el('small', `Center code ${c.code}`));
  b.append(el('i'), text, el('em', c.seatAvailability ? 'Open' : 'Full'));
  b.onpointerenter = () => hall?.mark(c.code);
  return b;
}

// ---------- choosing
function pick(d) {
  date = d;
  history.replaceState(null, '', '?' + new URLSearchParams({ country, date }));
  draw();
}

async function load(wanted) {
  const mine = ++run;
  searching = false;
  $('news').hidden = true;
  const known = new Set(found.keys()); // the SAT runs on the same days in most countries: ask for those first
  found = new Map();
  date = null;
  $('result').hidden = true;
  $('list').replaceChildren();
  $('dates').replaceChildren();
  $('overview').hidden = true;
  hall?.show([], { country });
  history.replaceState(null, '', '?' + new URLSearchParams({ country, ...(wanted && { date: wanted }) }));

  const all = saturdays(new Date(), MONTHS);
  if (wanted && !all.includes(wanted) && /^\d{4}-\d\d-\d\d$/.test(wanted)) all.push(wanted);
  const first = (d) => d === wanted || known.has(d);
  const queue = [...all.filter(first), ...all.filter((d) => !first(d))];
  const done = new Set();
  let failed = 0;
  $('scan').textContent = 'Looking for test dates…';

  await Promise.all(Array.from({ length: 6 }, async () => {
    while (queue.length && mine === run) {
      const d = queue.shift();
      let centers = [];
      try {
        centers = await fetchCenters(d, country);
      } catch {
        failed++;
      }
      if (mine !== run) return;
      done.add(d);
      lastCheck = Date.now();
      if (centers.length) found.set(d, centers);
      $('scan').textContent = `Looking for test dates… ${done.size} of ${all.length} Saturdays checked`;
      if (!date) {
        // Open the wanted date, or the nearest one once every Saturday before it has answered.
        const next = wanted && !done.has(wanted) ? null : found.has(wanted) ? wanted : all.find((x) => !done.has(x) || found.has(x));
        if (next && found.has(next)) pick(next);
      }
      drawDates();
      drawHint();
    }
  }));
  if (mine !== run) return;
  if (!date && found.size) pick([...found.keys()].sort()[0]);
  const name = $('country').selectedOptions[0].textContent;
  if (failed) $('scan').textContent = `${failed} of ${all.length} checks failed, so a date may be missing. Reload to try again.`;
  else if (!found.size) $('scan').textContent = `No SAT centers listed in ${name} for the next ${MONTHS} months.`;
  else $('scan').textContent = '';
  searching = found.size > 0;
  if (date) drawChecked();
  if ([...found.values()].some((c) => openCodes(c).size)) ring(1);
}

// ---------- sound
// Browsers block sound until the first click or key press, so an early ring waits for it.
let audio = null, muted = false, waiting = 0;

function ring(rounds) {
  if (muted) return;
  if (audio?.state !== 'running') {
    waiting = Math.max(waiting, rounds);
    return;
  }
  for (let i = 0; i < rounds * 3; i++) {
    const t = audio.currentTime + Math.floor(i / 3) * 0.9 + (i % 3) * 0.18;
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = [880, 1175, 1568][i % 3];
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.3);
  }
}

function drawSound() {
  const on = audio?.state === 'running' && !muted;
  $('sound').setAttribute('aria-pressed', on);
  $('sound').textContent = on ? 'Sound is on' : 'Turn on sound';
}

async function unlock() {
  audio ||= new AudioContext();
  await audio.resume();
  drawSound();
  if (waiting) ring(waiting);
  waiting = 0;
}
for (const type of ['click', 'keydown']) {
  addEventListener(type, (e) => { if (!e.target.closest?.('#sound')) unlock(); }, { once: true });
}

$('sound').onclick = async () => {
  muted = audio?.state === 'running' && !muted;
  if (!muted) {
    waiting = Math.max(waiting, 1); // ring once, so you hear that it works
    if (window.Notification?.permission === 'default') Notification.requestPermission();
    await unlock();
  }
  drawSound();
};

// ---------- searching, all the time
async function recheck() {
  if (!searching) return;
  const mine = run;
  lastTry = Date.now();
  const news = [];
  let failed = 0;
  // shortcut: only dates found by the first scan; reload to pick up newly published ones
  await Promise.all([...found.keys()].map(async (d) => {
    try {
      const centers = await fetchCenters(d, country);
      if (mine !== run) return;
      if (!centers.length) throw new Error('empty reply'); // this date had centers a moment ago
      const before = openCodes(found.get(d));
      const fresh = centers.filter((c) => c.seatAvailability && !before.has(c.code));
      if (fresh.length) news.push({ d, names: fresh.map((c) => c.name).join(', ') });
      found.set(d, centers);
    } catch {
      failed++;
    }
  }));
  if (mine !== run) return;
  if (!failed) lastCheck = Date.now();
  if (news.length) {
    const text = news.map((n) => `${n.names} (${nice(n.d)})`).join('; ');
    $('news').textContent = `New seats at ${clock(Date.now())}: ${text}`;
    $('news').hidden = false;
    $('news').onclick = () => {
      $('news').hidden = true;
      pick(news[0].d);
    };
    document.title = 'NEW SEATS! SAT Seat Tracker';
    ring(8);
    // Chrome on Android throws on new Notification(); the alarm and banner still work there.
    try { new Notification('SAT seats just opened', { body: text }); } catch {}
  }
  draw(true);
  if (failed) $('checked').textContent = `The ${clock(Date.now())} check failed for ${failed} of ${found.size} dates. Still searching.`;
}
let lastTry = Date.now();
setInterval(recheck, EVERY_MIN * 60000);
// Sleeping tabs and laptops pause timers: catch up as soon as the page is seen again.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - lastTry > EVERY_MIN * 60000) recheck();
});

// ---------- start
const names = await (await fetch('countries.json')).json();
if (!names[country]) names[country] = country;
$('country').append(
  new Option('Mongolia', 'MN'),
  ...Object.entries(names).filter(([c]) => c !== 'MN').map(([c, n]) => new Option(n, c)),
);
$('country').value = country;
$('country').onchange = (e) => {
  country = e.target.value;
  load(date);
};
load(date);
