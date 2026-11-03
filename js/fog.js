// fog.js — главный экран: кучки бродят во весь экран в светлом тумане.
// Время — это глубина. Клик — провалиться внутрь, там вещи плавают и проявляются у курсора.
// Добавлять можно без интерфейса: перетащить файл или просто начать печатать.

let state;                                   // общий с utils.js / sample.js / store.js
function syncNote(){}                        // store.js зовёт её, если сохранение недоступно
const W = () => innerWidth, H = () => innerHeight;
const F = 900;                               // «фокусное расстояние» камеры
const ORB = 400;                             // размер элемента сферы до масштаба
const current = () => state.periods[state.periods.length - 1];

/* ---------- сцена ---------- */
const cam = {x:0, y:0, z:-F}, goal = {x:0, y:0, z:-F};
let nodes = [], hovered = null, inside = null, mouse = {x:W()/2, y:H()/2}, lastOutside = null;

function build(){
  const ps = state.periods, n = ps.length;
  $('#scene').innerHTML = '';
  // время — это глубина: свежие ближе, давние уходят в туман; по x/y — свободно
  nodes = ps.map((p, i) => {
    const age = n - 1 - i, h1 = hash(p.id + 'x'), h2 = hash(p.id + 'y'), h3 = hash(p.id + 'z');
    const el = document.createElement('div');
    el.className = 'orb'; el.style.background = sphereOf(p).g;
    const lb = document.createElement('div');
    lb.className = 'label';
    $('#scene').append(el, lb);
    const fill = Math.min(1, p.items.length/6);
    // раскладка «на глаз»: спираль вокруг центра экрана, чтобы с порога были видны все
    const ang = i*2.39996 + h1*.8, rad = .1 + .3*Math.sqrt((n - i - .5)/n);
    const z = age*420 + h3*140, depth = (z + F)/F;
    // всё в долях экрана — реальные пиксели считаются в каждом кадре (окно может менять размер)
    const nd = {p, el, lb, h1, h2, h3, pulse:0, z,
      fx: Math.cos(ang)*rad*1.1*depth,
      fy: Math.sin(ang)*rad*.85*depth,
      fs: (.34 - .045*Math.min(age, 4))*(.75 + .25*fill)*depth,
      glow: i === n - 1 ? 1 : .45 + .55*fill};
    sizeNode(nd);
    labelOf(nd);
    return nd;
  });
  // туман окрашен цветами самих кучек
  const cols = ['rgba(255,190,200,.55)','rgba(170,230,255,.55)','rgba(200,185,255,.55)','rgba(210,255,190,.45)','rgba(255,225,170,.5)'];
  $('#fog').innerHTML = cols.map((c, i) => `<div class="cloud" style="left:${[-20,55,10,60,-10][i]}vw;top:${[-30,-20,40,50,70][i]}vh;background:radial-gradient(closest-side,${c},transparent);--dur:${24+i*7}s;--dl:${-i*5}s;--dx:${[15,-20,10,-12,18][i]}vw;--dy:${[10,15,-12,-10,-15][i]}vh"></div>`).join('');
}
function sizeNode(nd){ nd.x = nd.fx*W(); nd.y = nd.fy*H(); nd.size = nd.fs*Math.min(W(), H()); }
const labelOf = nd => { nd.lb.innerHTML = `<b>${esc(nd.p.name)}</b><i>${esc(monthLabel(nd.p))}</i>`; };
const nodeOf = p => nodes.find(n => n.p === p);

// где сфера сейчас: своя неспешная траектория
function place(nd, t){
  const s1 = t*.00018*(1 + nd.h1*.6), s2 = t*.00014*(1 + nd.h2*.6), s3 = t*.0001*(1 + nd.h3);
  return {
    x: nd.x + Math.sin(s1 + nd.h1*6.3)*90 + Math.sin(s2*1.7 + nd.h3*4)*40,
    y: nd.y + Math.cos(s2 + nd.h2*6.3)*60 + Math.sin(s1*1.3 + nd.h1*3)*30,
    z: nd.z + Math.sin(s3 + nd.h3*6.3)*70
  };
}

function frame(t){
  // камера плавно догоняет цель; курсор даёт лёгкий параллакс
  const px = (mouse.x - W()/2)/W(), py = (mouse.y - H()/2)/H();
  const k = inside ? .06 : .08;
  cam.x += (goal.x + (inside ? 0 : px*60) - cam.x)*k;
  cam.y += (goal.y + (inside ? 0 : py*40) - cam.y)*k;
  cam.z += (goal.z - cam.z)*k;
  for (const a of ['x','y','z']) if (!Number.isFinite(cam[a])) cam[a] = Number.isFinite(goal[a]) ? goal[a] : 0;

  let best = null, bestD = Infinity;
  for (const nd of nodes){
    sizeNode(nd);
    const q = place(nd, t), dz = q.z - cam.z;
    if (dz < 40){ nd.el.style.opacity = 0; nd.lb.style.opacity = 0; nd.vis = false; continue; }
    nd.pulse *= .94;
    const s = F/dz, sx = W()/2 + (q.x - cam.x)*s, sy = H()/2 + (q.y - cam.y)*s;
    const hov = (nd === hovered || nd === dropOver) && !inside;
    const dpx = nd.size*s*(hov ? 1.07 : 1)*(1 + .18*nd.pulse), sc = dpx/ORB;
    // резко там, где «взгляд» (на расстоянии F), дальше и ближе — размыто
    const blur = Math.min(26, Math.abs(dz - F)*.016 + (dz > 3200 ? 10 : 0));
    const fade = Math.max(.12, Math.min(1, 1.35 - dz/5200))*nd.glow;
    nd.el.style.transform = `translate(${sx - dpx/2}px,${sy - dpx/2}px) scale(${sc})`;
    nd.el.style.filter = `blur(${(blur/sc).toFixed(2)}px)`;
    nd.el.style.opacity = inside ? (nd === inside ? 1 : 0) : fade.toFixed(3);
    nd.el.style.zIndex = String(100000 - Math.round(dz));
    nd.lb.style.transform = `translate(${sx}px,${sy + dpx/2 + 10}px) translateX(-50%)`;
    nd.lb.style.zIndex = nd.el.style.zIndex;
    nd.lb.style.opacity = !inside && (hov || dz < F*1.25) ? Math.min(1, fade + .2) : 0;
    nd.vis = true; nd.sx = sx; nd.sy = sy; nd.r = dpx/2;
    const dd = Math.hypot(mouse.x - sx, mouse.y - sy);
    if (!inside && dd < dpx*.42 && dz < bestD){ best = nd; bestD = dz; }
  }
  if (!inside) hovered = best;
  if (inside) moveBubbles(t);
  requestAnimationFrame(frame);
}

/* ---------- бродить снаружи ---------- */
let drag = null;
// the nearest sphere whose circle contains the point
function hit(x, y){
  let best = null;
  for (const nd of nodes) if (nd.vis && Math.hypot(x - nd.sx, y - nd.sy) < nd.r*.8 && (!best || nd.z < best.z)) best = nd;
  return best;
}
const editing = e => !!e.target.closest?.('[contenteditable], input, textarea');
addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  if (!$('#ghost').hidden && !e.target.closest('#ghost')) commitGhost();
  if (inside) return;
  mouse = {x:e.clientX, y:e.clientY};
  drag = {x:e.clientX, y:e.clientY, gx:goal.x, gy:goal.y, moved:false, over:hit(e.clientX, e.clientY)};
});
addEventListener('pointermove', e => {
  if (Number.isFinite(e.clientX)) mouse = {x:e.clientX, y:e.clientY};
  if (held) return moveHeld(e);
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) > 4){ drag.moved = true; document.body.classList.add('dragging'); }
  if (drag.moved){ goal.x = drag.gx - dx*1.4; goal.y = drag.gy - dy*1.4; }
});
addEventListener('pointerup', () => {
  if (held) return dropHeld();
  if (drag && !drag.moved && drag.over) dive(drag.over);
  drag = null; document.body.classList.remove('dragging');
});
addEventListener('wheel', e => {
  if (editing(e)) return;
  e.preventDefault();
  if (inside){ if (e.deltaY < -30) surface(); return; }
  const far = Math.max(...nodes.map(n => n.z)) + 400;
  goal.z = Math.max(-F*1.6, Math.min(far - 200, goal.z + (e.ctrlKey ? -e.deltaY*6 : -e.deltaY*2.2)));
  if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) goal.x += (e.deltaX || e.deltaY)*1.5;
}, {passive:false});

/* ---------- провалиться внутрь и вынырнуть ---------- */
function dive(nd){
  lastOutside = {...goal};
  Object.assign(goal, {x:nd.x, y:nd.y, z:nd.z - 140});   // подлетаем вплотную — сфера заливает экран
  inside = nd; hovered = null;
  const p = nd.p;
  $('.in-bg').style.background = sphereOf(p).g;
  $('#inTitle').textContent = p.name;
  $('#inNote').textContent = p.formula || '';
  $('#inMonth').textContent = monthLabel(p);
  makeBubbles(p);
  setTimeout(() => { if (inside === nd) $('#inside').classList.add('on'); }, 550);
  fadeHint();
}
function surface(){
  if (!inside) return;
  document.activeElement?.blur?.();
  $('#inside').classList.remove('on');
  labelOf(inside);
  inside = null;
  Object.assign(goal, lastOutside || {x:0, y:0, z:-F});
}
$('#outBtn').onclick = surface;

/* ---------- заголовки правятся прямо на месте ---------- */
for (const el of [$('#inTitle'), $('#inNote')]){
  el.contentEditable = 'plaintext-only';
  if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === 'Escape'){ e.preventDefault(); el.blur(); }
    e.stopPropagation();
  });
  el.addEventListener('paste', e => {   // только текст, без чужого оформления
    e.preventDefault(); e.stopPropagation();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' '));
  });
}
$('#inTitle').addEventListener('input', () => {
  if (!inside) return;
  inside.p.name = $('#inTitle').textContent.trim() || 'Без названия'; save();
});
$('#inTitle').addEventListener('blur', () => { if (!$('#inTitle').textContent.trim()) $('#inTitle').textContent = ''; });
$('#inNote').addEventListener('input', () => {
  if (!inside) return;
  inside.p.formula = $('#inNote').textContent.trim(); save();
});

/* ---------- вещи внутри: плавают, размыты, проявляются у курсора ---------- */
let bubs = [];
function bubHTML(it){
  if (it.type === 'photo' && it.src)
    return `<img src="${esc(it.src)}" alt="${esc(it.caption || '')}" draggable="false">${it.caption ? `<div class="cap">${esc(it.caption)}</div>` : ''}`;
  if (it.type === 'song'){
    const icon = playing && playing.id === it.id && !player.paused ? ICON_PAUSE : ICON_PLAY;
    const sub = it.local ? (it.src ? '' : '<small>файл не найден</small>') : `<small>${esc(it.platform || '')} ↗</small>`;
    return it.local
      ? `<div class="song" data-play>${icon}<span>${esc(it.title)}${sub}</span></div>`
      : `<a class="song" href="${esc(it.url)}" target="_blank" rel="noopener" draggable="false">${icon}<span>${esc(it.title)}${sub}</span></a>`;
  }
  if (it.type === 'goal') return `<div class="q">◎ ${esc(it.text)}</div>`;
  if (it.type === 'link') return `<a class="q" href="${esc(it.url)}" target="_blank" rel="noopener" draggable="false">↗ ${esc(it.title)}</a>`;
  return `<div class="q${it.sticker ? ' sticker' : ''}">${esc(it.text || '')}</div>`;
}
function makeBubbles(p){
  const box = $('#bubbles'); box.innerHTML = '';
  const n = p.items.length;
  bubs = p.items.map((it, i) => {
    const el = document.createElement('div'); el.className = 'bub'; el.dataset.id = it.id;
    el.innerHTML = bubHTML(it);
    box.append(el);
    // без своего места — раскладываем по кругу с разбросом
    const a = i/n*Math.PI*2 + hash(it.id)*1.2, r = .22 + .2*hash(it.id + 'r');
    return {el, it, a, r, h:hash(it.id + 'h'), sc:it.type === 'photo' ? Math.min(1.25, (it.size || 1)) : 1, t:0, f:0};
  });
}
let lastT = 0;
function moveBubbles(t){
  // центр раскладки чуть ниже середины — сверху остаётся место заголовку
  const cx = W()/2, cy = H()*.56, R = Math.min(W(), H()), dt = Math.min(50, t - (lastT || t)); lastT = t;
  for (const b of bubs){
    // своё время у каждой вещи: у курсора оно почти останавливается, чтобы можно было рассмотреть
    b.t += dt*(1 - .9*b.f);
    const w = b.t*.00012*(1 + b.h);
    let x, y;
    if (held && held.b === b){ x = mouse.x - held.ox; y = mouse.y - held.oy; }
    else if (b.it.fx != null){        // своё место (куда бросили или перетащили) — и лёгкое покачивание
      x = b.it.fx*W() + Math.sin(w*1.7 + b.h*6)*18;
      y = b.it.fy*H() + Math.cos(w*1.3 + b.h*4)*14;
    } else {
      x = cx + Math.cos(b.a + Math.sin(w)*.25)*R*b.r*1.35 + Math.sin(w*1.7 + b.h*6)*25;
      y = cy + Math.sin(b.a + Math.cos(w)*.25)*R*b.r*.82 + Math.cos(w*1.3 + b.h*4)*20;
    }
    b.x = x; b.y = y;
    const dist = Math.hypot(mouse.x - x, mouse.y - y);
    const target = held && held.b === b ? 1 : Math.max(0, Math.min(1, 1 - (dist - 90)/220));   // 1 — в фокусе
    b.f += (target - b.f)*.12;
    b.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${(b.sc*(1 + .06*b.f)).toFixed(3)})`;
    b.el.style.filter = `blur(${(8*(1 - b.f)).toFixed(2)}px)`;
    b.el.style.opacity = (.75 + .25*b.f).toFixed(3);
    b.el.style.zIndex = String(Math.round(b.f*100));
  }
}

/* ---------- вещи можно брать и переносить ---------- */
let held = null, justMoved = false;
$('#bubbles').addEventListener('pointerdown', e => {
  const el = e.target.closest('.bub'); if (!el || e.button > 0) return;
  const b = bubs.find(x => x.el === el); if (!b) return;
  held = {b, ox:e.clientX - b.x, oy:e.clientY - b.y, x0:e.clientX, y0:e.clientY, moved:false};
});
function moveHeld(e){
  if (!held.moved && Math.hypot(e.clientX - held.x0, e.clientY - held.y0) > 4){ held.moved = true; held.b.el.classList.add('held'); }
}
function dropHeld(){
  const h = held; held = null;
  h.b.el.classList.remove('held');
  if (!h.moved) return;
  h.b.it.fx = +(h.b.x/W()).toFixed(4); h.b.it.fy = +(h.b.y/H()).toFixed(4);
  justMoved = true; setTimeout(() => justMoved = false, 0);
  save();
}
$('#bubbles').addEventListener('click', e => {
  if (justMoved){ e.preventDefault(); e.stopPropagation(); return; }
  const pl = e.target.closest('[data-play]'); if (!pl) return;
  const b = bubs.find(x => x.el.contains(pl)); if (b) togglePlay(b.it);
}, true);

/* ---------- добавить: перетащить файл, вставить или просто печатать ---------- */
// куда ляжет: внутри — в эту кучку туда, где курсор; снаружи — в сферу под курсором или в текущую
function destination(x, y){
  if (inside) return {p:inside.p, fx:x/W(), fy:y/H()};
  const nd = hit(x, y) || nodeOf(current());
  return {p:nd.p, nd};
}
function addTo(dest, item){
  const {p} = dest;
  Object.assign(item, {id:uid(), ts:new Date().toISOString(), size:item.size || 1, r:0});
  // место для тумана (доли экрана) и для классической версии (пиксели от центра)
  const fx = dest.fx ?? (.3 + Math.random()*.4), fy = dest.fy ?? (.3 + Math.random()*.4);
  Object.assign(item, {fx:+fx.toFixed(4), fy:+fy.toFixed(4), x:Math.round((fx - .5)*1200), y:Math.round((fy - .5)*700)});
  p.items.push(item);
  save();
  if (inside && inside.p === p) makeBubbles(p);
  else {
    const nd = nodeOf(p); if (nd){ nd.pulse = 1; nd.glow = Math.max(nd.glow, .45 + .55*Math.min(1, p.items.length/6)); }
    whisper(`+ в «${p.name}»`);
  }
  return item;
}
function addText(text, dest){
  const t = text.trim(); if (!t) return;
  const m = t.match(/https?:\/\/\S+/);
  if (m){
    const url = m[0], plat = platform(url);
    const rest = t.replace(url, '').replace(/\s+/g, ' ').replace(/^[\s\-–—:|·]+|[\s\-–—:|·]+$/g, '').trim();
    return addTo(dest, plat ? {type:'song', url, platform:plat, title:rest || `трек на ${plat}`} : {type:'link', url, title:rest || hostOf(url)});
  }
  const g = t.match(/^(цель|goal)\s*[:—-]\s*(.+)$/i) || t.match(/^◎\s*(.+)$/);
  if (g) return addTo(dest, {type:'goal', text:(g[2] || g[1]).trim(), done:false});
  addTo(dest, {type:'quote', text:t});
}

const isAudio = f => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|oga|flac|opus)$/i.test(f.name);
function readImage(file, max = 1100){
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); rej(); };
    img.onload = () => {
      const s = Math.min(1, max/Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width*s); c.height = Math.round(img.height*s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', .86));
    };
    img.src = url;
  });
}
async function addFiles(files, x, y){
  const list = [...files].filter(f => f.type.startsWith('image/') || isAudio(f));
  if (!list.length){ whisper('пока умею картинки и музыку'); return; }
  const base = destination(x, y);
  for (let i = 0; i < list.length; i++){
    const f = list[i], dest = {...base};
    if (dest.fx != null){ dest.fx += i*.03; dest.fy += i*.03; }
    if (isAudio(f)){
      let tags = {}; try { tags = await readTags(f); } catch {}
      const name = f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^\s*\d{1,3}\s*[-.)]\s*/, '').trim();
      const title = tags.title ? (tags.artist ? `${tags.artist} — ${tags.title}` : tags.title) : name;
      let cover = null; if (tags.picture){ try { cover = await readImage(tags.picture, 420); } catch {} }
      const ext = (f.name.match(/\.([^.]+)$/) || [, 'audio'])[1].toLowerCase();
      const it = addTo(dest, {type:'song', title, platform:ext, local:true, src:URL.createObjectURL(f), cover});
      Store.putTrack(it.id, f);
    } else {
      try { addTo(dest, {type:'photo', src:await readImage(f), caption:'', size:.85}); }
      catch { whisper('не получилось открыть картинку'); }
    }
  }
}

// перетаскивание файлов: снаружи подсвечивается сфера, в которую упадёт
let dropOver = null, dragDepth = 0;
addEventListener('dragenter', e => { e.preventDefault(); dragDepth++; });
addEventListener('dragover', e => {
  e.preventDefault();
  mouse = {x:e.clientX, y:e.clientY};
  const dest = destination(e.clientX, e.clientY);
  dropOver = inside ? null : dest.nd;
  whisper(`отпусти — ляжет в «${dest.p.name}»`, true);
});
addEventListener('dragleave', () => { if (--dragDepth <= 0){ dragDepth = 0; dropOver = null; whisper(''); } });
addEventListener('drop', e => {
  e.preventDefault(); dragDepth = 0; dropOver = null; whisper('');
  if (e.dataTransfer.files.length) return addFiles(e.dataTransfer.files, e.clientX, e.clientY);
  const txt = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
  if (txt) addText(txt.split('\n')[0], destination(e.clientX, e.clientY));
});
addEventListener('paste', e => {
  if (editing(e)) return;
  const files = [...(e.clipboardData?.files || [])];
  if (files.length){ e.preventDefault(); return addFiles(files, mouse.x, mouse.y); }
  const t = e.clipboardData?.getData('text/plain');
  if (t){ e.preventDefault(); openGhost(t); }
});

// печатать: строка появляется там, где курсор; Enter — оставить, Esc — передумать
const ghost = $('#ghost');
ghost.contentEditable = 'plaintext-only';
if (ghost.contentEditable !== 'plaintext-only') ghost.contentEditable = 'true';
let ghostDest = null;
function openGhost(text){
  ghostDest = destination(mouse.x, mouse.y);
  ghost.hidden = false;
  ghost.textContent = text;
  ghost.dataset.to = inside ? 'enter — оставить · esc — передумать' : `в «${ghostDest.p.name}» · enter — оставить`;
  ghost.style.transform = `translate(${Math.min(mouse.x, W() - 330)}px,${Math.min(mouse.y - 12, H() - 80)}px)`;
  ghost.focus();
  const r = document.createRange(); r.selectNodeContents(ghost); r.collapse(false);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  fadeHint();
}
function commitGhost(){
  if (ghost.hidden) return;
  const t = ghost.textContent; ghost.hidden = true; ghost.textContent = '';
  if (t.trim()) addText(t, ghostDest);
}
ghost.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); commitGhost(); }
  if (e.key === 'Escape'){ e.preventDefault(); ghost.hidden = true; ghost.textContent = ''; }
});
ghost.addEventListener('paste', e => { e.preventDefault(); e.stopPropagation(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });

/* ---------- убрать вещь и вернуть ---------- */
let removed = null;
addEventListener('keydown', e => {
  if (editing(e)) return;
  if (e.key === 'Escape'){ surface(); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && removed){
    e.preventDefault();
    removed.p.items.splice(removed.i, 0, removed.it); save();
    if (inside && inside.p === removed.p) makeBubbles(removed.p);
    whisper('вернула'); removed = null; return;
  }
  // Backspace / Delete у курсора — убрать ту вещь, что сейчас в фокусе
  if (inside && (e.key === 'Backspace' || e.key === 'Delete')){
    const b = bubs.reduce((m, x) => x.f > (m?.f ?? .6) ? x : m, null); if (!b) return;
    e.preventDefault();
    const p = inside.p, i = p.items.indexOf(b.it);
    if (playing && playing.id === b.it.id) stopPlay();
    p.items.splice(i, 1); save(); makeBubbles(p);
    removed = {p, i, it:b.it};
    whisper('убрано · ⌘Z — вернуть');
    return;
  }
  // любая буква — начать писать
  if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey){ e.preventDefault(); openGhost(e.key); }
});

/* ---------- свои mp3: треугольник меняется на паузу ---------- */
const player = $('#player');
let playing = null;
function togglePlay(it){
  if (!it.src){ whisper('файл трека не найден — перетащи его ещё раз'); return; }
  if (playing && playing.id === it.id){ player.paused ? player.play().catch(() => {}) : player.pause(); return; }
  playing = {id:it.id, title:it.title};
  player.src = it.src; player.play().catch(() => {});
}
function stopPlay(){ player.pause(); player.removeAttribute('src'); player.load(); playing = null; syncIcons(); }
function syncIcons(){
  for (const b of bubs){
    if (b.it.type !== 'song' || !b.it.local) continue;
    const svg = b.el.querySelector('[data-play] svg'); if (!svg) continue;
    const on = playing && playing.id === b.it.id && !player.paused;
    svg.outerHTML = on ? ICON_PAUSE : ICON_PLAY;
  }
}
['play', 'pause', 'ended'].forEach(ev => player.addEventListener(ev, () => {
  syncIcons();
  if (ev === 'play' && playing) whisper(`♪ ${playing.title}`);
}));

/* ---------- тихие подсказки ---------- */
let hintT = setTimeout(fadeHint, 8000), whT = 0;
function fadeHint(){ clearTimeout(hintT); $('#hint').style.opacity = 0; }
function whisper(text, stay){
  const w = $('#whisper'); clearTimeout(whT);
  if (!text){ w.classList.remove('on'); return; }
  fadeHint(); w.textContent = text; w.classList.add('on');
  if (!stay) whT = setTimeout(() => w.classList.remove('on'), 2200);
}

/* ---------- старт: те же данные, что у классической версии ---------- */
(async () => {
  const saved = await Store.load();
  if (saved && !(saved.state.examples && saved.state.v !== SAMPLE_VERSION)){
    state = saved.state;
    state.periods.forEach(p => p.items.forEach(it => {
      if (!it.local) return;
      const blob = saved.tracks.get(it.id);
      if (blob) it.src = URL.createObjectURL(blob);
    }));
  } else state = sample();
  build();
  requestAnimationFrame(frame);
})();
