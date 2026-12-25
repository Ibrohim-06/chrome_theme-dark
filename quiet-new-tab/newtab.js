const $ = (s) => document.querySelector(s);
const query = $('#query'), results = $('#results'), picture = $('#picture');
const backgrounds = { ridge: 'Moonlit ridge', sea: 'Night sea', dunes: 'Silent dunes' };
let current = backgrounds[localStorage.background] ? localStorage.background : 'ridge';
let sites = [], items = [], selected = 0;

// ---------- Background ----------
async function show(id) {
  current = localStorage.background = id;
  const img = new Image();
  img.src = `${id}.jpg`;
  await img.decode();
  if (id !== current) return; // another one was picked while this loaded
  const old = [...picture.children];
  picture.append(img);
  img.offsetWidth; // start the fade from transparent
  img.classList.add('shown');
  setTimeout(() => old.forEach((o) => o.remove()), 750);
}

// ---------- Snow ----------
const snow = $('#snow'), flakes = snow.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// One switch for snow and frost.
let snowing = localStorage.snow !== 'off', falling = 0, lastFrame = 0;
// depth 0 is far away: small, slow and faint. Positions are fractions of the window.
const flurry = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random(), depth: Math.random() ** 2, sway: Math.random() * 6.28 }));

// Snow lying on the search bar: one height for every 4 px of its width.
const PILE_STEP = 4;
let pile = [], ledge = null;
// Full snow lies in uneven drifts, up to about 16 px, and rounds off at the ends.
const pileLimit = (i) => (10 + Math.sin(i / 13) * 3.5 + Math.sin(i / 5.3 + 1) * 2) *
  Math.sqrt(Math.min(1, i / 14, (pile.length - 1 - i) / 14));

function settle(x, amount) {
  const middle = Math.round((x - ledge.left) / PILE_STEP);
  for (let i = middle - 3; i <= middle + 3; i++)
    if (i >= 0 && i < pile.length) pile[i] = Math.min(pileLimit(i), pile[i] + amount * (1 - Math.abs(i - middle) / 4));
}
function drawPile() {
  flakes.fillStyle = '#e6eefa';
  flakes.beginPath();
  flakes.moveTo(ledge.left, ledge.top + 1);
  pile.forEach((_, i) => {
    // Averaging neighbours keeps the drift soft.
    const height = ((pile[i - 1] ?? 0) + pile[i] * 2 + (pile[i + 1] ?? 0)) / 4;
    flakes.lineTo(ledge.left + i * PILE_STEP, ledge.top + 1 - height);
  });
  flakes.lineTo(ledge.right, ledge.top + 1);
  flakes.fill();
}
// Typing knocks some snow off the bar.
function shake() {
  if (!snowing || calm.matches) return;
  pile = pile.map((height) => height * 0.88);
  for (let n = 0; n < 5; n++) {
    const f = flurry[Math.floor(Math.random() * flurry.length)];
    f.x = (ledge.left + Math.random() * (ledge.right - ledge.left)) / innerWidth;
    f.y = (ledge.bottom + 2) / innerHeight;
  }
}

function sizeSnow() {
  const box = $('#bar').getBoundingClientRect();
  ledge = { left: box.left + 10, right: box.right - 10, top: box.top, bottom: query.getBoundingClientRect().bottom };
  pile = Array(Math.floor((ledge.right - ledge.left) / PILE_STEP) + 1).fill(0);
  pile = pile.map((_, i) => Math.min(pileLimit(i), 3 + Math.sin(i / 9) + Math.sin(i / 3.7) * 0.6)); // a light dusting to begin with
  const scale = Math.min(devicePixelRatio, 2);
  snow.width = innerWidth * scale;
  snow.height = innerHeight * scale;
  flakes.scale(scale, scale);
}
function fall(now) {
  const seconds = Math.min((now - lastFrame) / 1000, 0.05); // no jump after the tab was hidden
  lastFrame = now;
  flakes.clearRect(0, 0, innerWidth, innerHeight);
  drawPile();
  for (const f of flurry) {
    const before = f.y * innerHeight;
    f.y += ((22 + f.depth * 60) * seconds) / innerHeight;
    f.x += ((6 + Math.sin(now / 1800 + f.sway) * 14) * (0.4 + f.depth) * seconds) / innerWidth;
    const px = f.x * innerWidth, py = f.y * innerHeight;
    if (before <= ledge.top && py >= ledge.top - 2 && px > ledge.left && px < ledge.right) {
      settle(px, 0.5 + f.depth * 1.5);
      f.y = 2; // back to the top
    }
    if (f.y > 1.01) { f.y = -0.01; f.x = Math.random(); }
    f.x = (f.x + 1) % 1;
    flakes.fillStyle = `rgba(235,240,250,${0.3 + f.depth * 0.5})`;
    flakes.beginPath();
    flakes.arc(f.x * innerWidth, f.y * innerHeight, 0.8 + f.depth * 2.2, 0, 6.29);
    flakes.fill();
  }
  falling = requestAnimationFrame(fall);
}
function setSnow(on) {
  snowing = on;
  localStorage.snow = on ? 'on' : 'off';
  cancelAnimationFrame(falling);
  flakes.clearRect(0, 0, innerWidth, innerHeight);
  if (on && !calm.matches) falling = requestAnimationFrame(fall);
  if (frozen) drawFrost();
}

// ---------- Frost ----------
// Ice on the window edges and under the bar. The pointer melts it, then it freezes again.
const frost = $('#frost'), ice = frost.getContext('2d');
const REFREEZE = 7000;
let frozen = null, warm = [], melting = false;

function fern(c, x, y, angle, length, level) {
  const steps = Math.max(3, Math.round(length / 7)), stride = length / steps;
  const bend = (Math.random() - 0.5) * 0.05;
  for (let i = 0; i < steps; i++) {
    c.moveTo(x, y);
    x += Math.cos(angle) * stride;
    y += Math.sin(angle) * stride;
    c.lineTo(x, y);
    angle += bend;
    const branch = length * 0.42 * (1 - i / steps) * (0.6 + Math.random() * 0.5);
    if (level && branch > 4) for (const side of [-1, 1]) fern(c, x, y, angle + side * 1.05, branch, level - 1);
  }
}
function freeze() {
  const w = innerWidth, h = innerHeight, scale = Math.min(devicePixelRatio, 2);
  for (const canvas of [frost, frozen = document.createElement('canvas')]) {
    canvas.width = w * scale;
    canvas.height = h * scale;
    canvas.getContext('2d').scale(scale, scale);
  }
  const c = frozen.getContext('2d'), reach = Math.min(w, h) * 0.2;
  // Milky haze, thickest in the corners.
  for (const [x, y] of [[0, 0], [w, 0], [w, h]]) { // not behind the clock
    const g = c.createRadialGradient(x, y, 0, x, y, reach * 2.6);
    g.addColorStop(0, 'rgba(190,212,240,.34)');
    g.addColorStop(1, 'rgba(190,212,240,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
  const edges = [[w, (t) => [t, 0], 1.57], [w, (t) => [t, h], -1.57], [h, (t) => [0, t], 0], [h, (t) => [w, t], 3.14]];
  for (const [size, at, inward] of edges) {
    for (let t = 0; t < size; t += 9 + Math.random() * 16) {
      const corner = Math.abs((t / size) * 2 - 1) ** 2.5; // 0 mid-edge, 1 in a corner
      c.beginPath();
      fern(c, ...at(t), inward + (Math.random() - 0.5) * 1.3, reach * (0.12 + corner * 0.75) * (0.5 + Math.random() * 0.8), 2);
      c.strokeStyle = `rgba(222,235,252,${0.16 + Math.random() * 0.26})`;
      c.lineWidth = 0.5 + Math.random() * 0.5;
      c.stroke();
    }
  }
  const bar = $('#bar').getBoundingClientRect(), under = query.getBoundingClientRect().bottom;
  for (let x = bar.left + 18; x < bar.right - 18; x += 5 + Math.random() * 15) {
    const wide = 1.5 + Math.random() * 2.2, long = 5 + Math.random() ** 2.5 * 30;
    const g = c.createLinearGradient(0, under, 0, under + long);
    g.addColorStop(0, 'rgba(205,224,247,.75)');
    g.addColorStop(1, 'rgba(240,247,255,.95)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x - wide, under);
    c.quadraticCurveTo(x - wide * 0.3, under + long * 0.5, x, under + long);
    c.quadraticCurveTo(x + wide * 0.3, under + long * 0.5, x + wide, under);
    c.fill();
  }
  drawFrost();
}
function drawFrost(now = performance.now()) {
  warm = warm.filter((s) => now - s.at < REFREEZE);
  ice.clearRect(0, 0, innerWidth, innerHeight);
  if (!snowing) { warm = []; melting = false; return; }
  ice.drawImage(frozen, 0, 0, innerWidth, innerHeight);
  ice.globalCompositeOperation = 'destination-out';
  for (const { x, y, at } of warm) {
    const g = ice.createRadialGradient(x, y, 0, x, y, 80);
    g.addColorStop(0, `rgba(0,0,0,${0.75 * (1 - (now - at) / REFREEZE)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ice.fillStyle = g;
    ice.fillRect(x - 80, y - 80, 160, 160);
  }
  ice.globalCompositeOperation = 'source-over';
  melting = warm.length > 0;
  if (melting) requestAnimationFrame(drawFrost);
}
addEventListener('pointermove', ({ clientX: x, clientY: y }) => {
  const last = warm.at(-1);
  if (!snowing || calm.matches || (last && Math.hypot(x - last.x, y - last.y) < 26)) return;
  warm.push({ x, y, at: performance.now() });
  if (warm.length > 120) warm.shift();
  if (!melting) { melting = true; requestAnimationFrame(drawFrost); }
});
let resizing;
addEventListener('resize', () => { sizeSnow(); clearTimeout(resizing); resizing = setTimeout(freeze, 150); });
calm.addEventListener('change', () => setSnow(snowing));
sizeSnow();
setSnow(snowing);
freeze();

// ---------- My apps ----------
const editor = $('#editor'), form = editor.querySelector('form');
let apps = JSON.parse(localStorage.apps || '[]'), editing = -1;

// Websites, plus links that open Mac apps, such as obsidian://
function appAddress(text) {
  if (/^(javascript|data|file|blob):/i.test(text)) return null;
  return address(text) || (/^[a-z][\w+.-]*:\/\/\S*$/i.test(text) && !/^https?:/i.test(text) ? text : null);
}
// Chrome's saved icon as text we can compare, or null if there is none.
const savedIcon = async (page) => {
  try {
    const reply = await fetch(`/_favicon/?pageUrl=${encodeURIComponent(page)}&size=64`);
    if (!reply.ok) return null;
    return `data:image/png;base64,${btoa(String.fromCharCode(...new Uint8Array(await reply.arrayBuffer())))}`;
  } catch { return null; }
};
const globe = savedIcon('https://no-such-site.invalid/'); // what Chrome returns for sites it doesn't know

// Chrome's saved icon, else the site's own favicon, else the first letter that is already there.
async function loadIcon(box, url) {
  const saved = await savedIcon(url);
  const img = Object.assign(new Image(), { alt: '', referrerPolicy: 'no-referrer' });
  img.src = saved && saved !== await globe ? saved : new URL('/favicon.ico', url).href;
  try {
    await img.decode();
    box.replaceChildren(img);
  } catch { /* keep the letter */ }
}
function drawApps() {
  const add = document.createElement('button');
  add.append(Object.assign(document.createElement('i'), { textContent: '+' }), Object.assign(document.createElement('b'), { textContent: 'Add app' }));
  add.addEventListener('click', () => edit(-1));
  $('#apps').replaceChildren(...apps.map(({ name, url }, i) => {
    const a = Object.assign(document.createElement('a'), { href: url, title: `${name} (right-click to edit)` });
    const icon = document.createElement('i');
    icon.textContent = name[0].toUpperCase();
    if (/^https?:/.test(url)) loadIcon(icon, url);
    a.append(icon, Object.assign(document.createElement('b'), { textContent: name }));
    a.addEventListener('contextmenu', (e) => { e.preventDefault(); edit(i); });
    return a;
  }), add);
}
function saveApps() {
  localStorage.apps = JSON.stringify(apps);
  drawApps();
}
function edit(i) {
  editing = i;
  form.reset();
  form.elements.url.setCustomValidity('');
  if (i >= 0) { form.elements.name.value = apps[i].name; form.elements.url.value = apps[i].url; }
  $('#editor-title').textContent = i >= 0 ? 'Edit app' : 'Add app';
  $('#remove').hidden = i < 0;
  editor.showModal();
}
form.elements.url.addEventListener('input', (e) => {
  e.target.setCustomValidity(appAddress(e.target.value.trim()) ? '' : 'Enter an address such as github.com or obsidian://');
});
form.addEventListener('submit', (e) => {
  const name = form.elements.name.value.trim(), url = appAddress(form.elements.url.value.trim());
  if (!name || !url) return e.preventDefault();
  apps.splice(editing < 0 ? apps.length : editing, 1, { name, url });
  saveApps();
});
$('#remove').addEventListener('click', () => { apps.splice(editing, 1); saveApps(); editor.close(); });
$('#cancel').addEventListener('click', () => editor.close());
// Keep other open tabs in step, so none of them saves an old list.
addEventListener('storage', (e) => {
  if (e.key !== 'apps') return;
  editor.close();
  apps = JSON.parse(e.newValue || '[]');
  drawApps();
});
drawApps();

// ---------- Command bar ----------
// Returns a full address if the text looks like one, else null.
function address(text) {
  const m = text.match(/^(https?:\/\/)?(localhost|\d{1,3}(?:\.\d{1,3}){3}|(?:[\w-]+\.)+[a-z]{2,})(:\d+)?([/?#]\S*)?$/i);
  if (!m) return null;
  const local = /^(localhost|[\d.]+)$/i.test(m[2]);
  const url = m[1] ? text : `${local ? 'http' : 'https'}://${text}`;
  return URL.canParse(url) ? url : null;
}
function find(text) {
  const has = (s) => s.toLowerCase().includes(text.toLowerCase());
  const url = address(text);
  return [
    ...(url ? [{ label: text, kind: 'Open', run: () => { location.href = url; } }] : []),
    ...(text ? [{ label: text, kind: 'Search', run: () => chrome.search.query({ text, disposition: 'CURRENT_TAB' }) }] : []),
    ...apps.filter((a) => has(a.name) || (text && has(a.url)))
      .map((a) => ({ label: a.name, kind: 'App', run: () => { location.href = a.url; } })),
    ...(/^edit\b/i.test(text) ? apps.map((a, i) => ({ label: `Edit ${a.name}`, kind: 'My apps', run: () => { close(); edit(i); } })).filter((a) => has(a.label)) : []),
    // Your own apps replace Chrome's guesses until you type something.
    ...(text || !apps.length ? sites : []).filter((s) => has(s.host) || has(s.title)).slice(0, 5)
      .map((s) => ({ label: s.host, kind: 'Site', run: () => { location.href = s.url; } })),
    ...Object.entries(backgrounds).filter(([id, name]) => id !== current && (has(name) || has('background')))
      .map(([id, name]) => ({ label: name, kind: 'Background', run: () => { show(id); close(); } })),
    ...[snowing ? 'Turn snow and frost off' : 'Turn snow and frost on'].filter(has)
      .map((label) => ({ label, kind: 'Background', run: () => { setSnow(!snowing); close(); } })),
  ];
}
function render() {
  items = find(query.value.trim());
  selected = 0;
  results.replaceChildren(...items.map(({ label, kind }, i) => {
    const li = document.createElement('li');
    li.id = `item${i}`;
    li.setAttribute('role', 'option');
    for (const text of [label, kind]) li.append(Object.assign(document.createElement('span'), { textContent: text }));
    li.addEventListener('pointermove', () => select(i));
    li.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the bar
    li.addEventListener('click', () => items[i].run());
    return li;
  }));
  query.setAttribute('aria-expanded', items.length > 0);
  select(0);
}
function select(i) {
  if (!items.length) return query.removeAttribute('aria-activedescendant');
  selected = (i + items.length) % items.length;
  [...results.children].forEach((li, n) => li.setAttribute('aria-selected', n === selected));
  results.children[selected].scrollIntoView({ block: 'nearest' });
  query.setAttribute('aria-activedescendant', `item${selected}`);
}
function close() {
  query.value = '';
  query.blur();
}
query.addEventListener('focus', render);
query.addEventListener('input', render);
query.addEventListener('input', shake);
query.addEventListener('blur', () => {
  items = [];
  results.replaceChildren();
  query.setAttribute('aria-expanded', false);
  query.removeAttribute('aria-activedescendant');
});
addEventListener('keydown', (e) => {
  if (e.isComposing || editor.open) return;
  if (document.activeElement !== query) {
    // Just start typing, or press Command/Ctrl K.
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); query.focus(); }
    else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey) query.focus();
    return;
  }
  if (e.key === 'ArrowDown') { e.preventDefault(); select(selected + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); select(selected - 1); }
  else if (e.key === 'Enter') items[selected]?.run();
  else if (e.key === 'Escape') close();
});
chrome.topSites.get().then((all) => {
  sites = all.filter((s) => /^https?:/.test(s.url))
    .map((s) => ({ url: s.url, title: s.title || '', host: new URL(s.url).hostname.replace(/^www\./, '') }));
  if (document.activeElement === query) render();
});

// ---------- Clock ----------
function tick() {
  const now = new Date();
  $('#clock').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  $('#date').textContent = now.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' });
}
tick();
setInterval(tick, 1000);
show(current);
