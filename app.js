const staticCanvas = document.getElementById('tv-static');
const sCtx = staticCanvas.getContext('2d');
staticCanvas.width = 320;
staticCanvas.height = 240;

function drawStatic() {
  const imgData = sCtx.createImageData(staticCanvas.width, staticCanvas.height);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const val = Math.random() * 255;
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
    data[i + 3] = 255;
  }
  sCtx.putImageData(imgData, 0, 0);
  requestAnimationFrame(drawStatic);
}
drawStatic();

let audioCtx = null;
let staticGain = null;
let staticSoundEnabled = true;

function initStaticAudio() {
  if (audioCtx) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AudioContext();
  const bufferSize = audioCtx.sampleRate * 2;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    output[i] = Math.random() * 2 - 1;
  }

  const whiteNoise = audioCtx.createBufferSource();
  whiteNoise.buffer = noiseBuffer;
  whiteNoise.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1100;

  staticGain = audioCtx.createGain();
  staticGain.gain.value = 0;

  whiteNoise.connect(filter);
  filter.connect(staticGain);
  staticGain.connect(audioCtx.destination);
  whiteNoise.start(0);
}

function setStaticSound(active) {
  if (!staticSoundEnabled) {
    if (staticGain && audioCtx) staticGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.02);
    return;
  }
  initStaticAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  staticGain.gain.setTargetAtTime(active ? 0.06 : 0, audioCtx.currentTime, 0.02);
}

function triggerChannelZap() {
  staticCanvas.classList.add('full-snow');
  if (staticSoundEnabled) {
    initStaticAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    staticGain.gain.setTargetAtTime(0.09, audioCtx.currentTime, 0.01);
  }
  setTimeout(() => {
    if (document.getElementById('surf-stage').style.display !== 'flex') {
      staticCanvas.classList.remove('full-snow');
      if (staticGain && audioCtx) staticGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
    }
  }, 320);
}

let dockTimer = null;
const dock = document.getElementById('osd-dock');
window.addEventListener('mousemove', () => {
  dock.classList.remove('faded');
  clearTimeout(dockTimer);
  if (document.getElementById('player-stage').style.display === 'block') {
    dockTimer = setTimeout(() => dock.classList.add('faded'), 3000);
  }
});
let biosFile = null;
let activeGame = null;
let currentMode = 'GAME';
let surfIndex = 0;
let tvChannelIndex = 0;
let editingGame = null;

const RETRO_TV_CHANNELS = [
  { name: 'TOONAMI MIDNIGHT RUN', tag: 'CH 02 • TOONAMI', query: 'toonami broadcast' },
  { name: 'CARTOON NETWORK (98-04)', tag: 'CH 03 • CN', query: '"cartoon network" broadcast 1999 OR 2001 OR 2003' },
  { name: 'ADULT SWIM BLOCK (01-06)', tag: 'CH 04 • [AS]', query: '"adult swim" 2001 OR 2003 OR 2005 broadcast' },
  { name: 'THE WEATHER CHANNEL', tag: 'CH 05 • TWC', query: '"weather channel" 1998 OR 2000 OR 2003' },
  { name: 'NICKELODEON & SNICK', tag: 'CH 06 • NICK', query: 'nickelodeon 1998 OR 2001 OR 2003 broadcast' },
  { name: 'MTV TRL & LATE NIGHT', tag: 'CH 07 • MTV', query: 'mtv 1999 OR 2001 OR 2004 broadcast' },
  { name: 'FOX KIDS SATURDAY', tag: 'CH 08 • FOX KIDS', query: '"fox kids" 1998 OR 2000 OR 2001' },
  { name: 'KIDS WB AFTERNOON', tag: 'CH 09 • KIDS WB', query: '"kids wb" 2000 OR 2002 OR 2004' },
  { name: 'DISNEY CHANNEL ZOOG', tag: 'CH 10 • DISNEY', query: '"disney channel" 1999 OR 2001 OR 2003 broadcast' },
  { name: 'TECHTV / G4 X-PLAY', tag: 'CH 11 • G4/TECHTV', query: 'techtv OR "g4tv" 2002 OR 2004 OR 2005' },
  { name: 'COMEDY CENTRAL (99-05)', tag: 'CH 12 • COMEDY', query: '"comedy central" 1999 OR 2002 OR 2004 broadcast' },
  { name: 'SCI-FI CHANNEL (98-05)', tag: 'CH 13 • SCI-FI', query: '"sci-fi channel" OR "scifi channel" 1999 OR 2003' },
  { name: 'VH1 MUSIC & RETRO', tag: 'CH 14 • VH1', query: 'vh1 2000 OR 2002 OR 2004 broadcast' },
  { name: 'ESPN SPORTSCENTER', tag: 'CH 15 • ESPN', query: 'espn sportscenter 1999 OR 2002 OR 2004' },
  { name: 'JETIX / TOON DISNEY', tag: 'CH 16 • JETIX', query: '"toon disney" OR jetix 2003 OR 2004 OR 2005' },
  { name: 'THE WB / UPN PRIME', tag: 'CH 17 • THE WB', query: '"the wb" OR upn 1999 OR 2001 OR 2003 broadcast' },
  { name: 'PBS KIDS AFTERSCHOOL', tag: 'CH 18 • PBS', query: '"pbs kids" 1998 OR 2000 OR 2003 broadcast' },
  { name: 'SPIKE TV / TNN', tag: 'CH 19 • SPIKE', query: '"spike tv" OR tnn 2001 OR 2003 OR 2005' },
  { name: 'E3 & GAMING PROMOS', tag: 'CH 20 • GAME TV', query: 'e3 OR nintendo OR playstation 1999 OR 2002 OR 2004 vhs' },
  { name: '90S/00S COMMERCIALS', tag: 'CH 21 • RETRO ADS', query: 'commercials 1998 OR 2001 OR 2004 vhs compilation' }
];

const LIBRETRO_REPOS = {
  gb: 'Nintendo_-_Game_Boy',
  gbc: 'Nintendo_-_Game_Boy_Color',
  gba: 'Nintendo_-_Game_Boy_Advance',
  nes: 'Nintendo_-_Nintendo_Entertainment_System',
  snes: 'Nintendo_-_Super_Nintendo_Entertainment_System',
  n64: 'Nintendo_-_Nintendo_64',
  nds: 'Nintendo_-_Nintendo_DS',
  psx: 'Sony_-_PlayStation',
  segaGG: 'Sega_-_Game_Gear',
  segaMD: 'Sega_-_Mega_Drive_-_Genesis',
  sega32x: 'Sega_-_32X',
  segaCD: 'Sega_-_Mega-CD_-_Sega_CD',
  segaSaturn: 'Sega_-_Saturn'
};

function detectCore(fileName) {
  const forced = document.getElementById('core-select').value;
  if (forced !== 'auto') return forced;
  const ext = fileName.split('.').pop().toLowerCase();
  if (ext === 'gb') return 'gb';
  if (ext === 'gbc') return 'gbc';
  if (ext === 'gba') return 'gba';
  if (ext === 'nes') return 'nes';
  if (ext === 'sfc' || ext === 'smc') return 'snes';
  if (ext === 'z64' || ext === 'n64' || ext === 'v64') return 'n64';
  if (ext === 'nds') return 'nds';
  if (ext === 'gg') return 'segaGG';
  if (ext === 'md' || ext === 'gen' || ext === 'bin') return 'segaMD';
  if (ext === '32x') return 'sega32x';
  if (ext === 'chd' || ext === 'iso' || ext === 'pbp' || ext === 'cue') return 'psx';
  return 'gb';
}

function cleanTitle(fileName) {
  return fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/\[.*?\]/g, '')
    .replace(/\s*\(\d+\)\s*$/g, '')
    .trim();
}

function testImageUrl(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(url);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function fetchBoxArt(fileName, core) {
  const repo = LIBRETRO_REPOS[core] || LIBRETRO_REPOS.snes;
  const baseName = cleanTitle(fileName);
  const noRegion = baseName.replace(/\(.*?\)/g, '').trim();
  const safeBase = baseName.replace(/[&*/:`<>?\\|]/g, '_');
  const safeNoRegion = noRegion.replace(/[&*/:`<>?\\|]/g, '_');
  const rawHost = 'raw.github' + 'usercontent.com';
  const base = 'https://' + rawHost + '/libretro-thumbnails/' + repo + '/master/Named_Boxarts/';

  const candidates = [
    base + encodeURIComponent(safeBase) + '.png',
    base + encodeURIComponent(safeNoRegion + ' (USA)') + '.png',
    base + encodeURIComponent(safeNoRegion + ' (World)') + '.png',
    base + encodeURIComponent(safeNoRegion + ' (Europe)') + '.png',
    base + encodeURIComponent(safeNoRegion + ' (Japan)') + '.png'
  ];

  for (const url of candidates) {
    const ok = await testImageUrl(url);
    if (ok) return ok;
  }
  return null;
}
function openLibraryDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('Trinitronix_DB', 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('games')) {
        db.createObjectStore('games', { keyPath: 'name' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveGame(gameObj) {
  const db = await openLibraryDB();
  return new Promise((resolve) => {
    const tx = db.transaction('games', 'readwrite');
    tx.objectStore('games').put(gameObj);
    tx.oncomplete = () => resolve();
  });
}

async function getAllGames() {
  const db = await openLibraryDB();
  return new Promise((resolve) => {
    const tx = db.transaction('games', 'readonly');
    const req = tx.objectStore('games').getAll();
    req.onsuccess = () => resolve(req.result || []);
  });
}

async function deleteGame(name) {
  const db = await openLibraryDB();
  return new Promise((resolve) => {
    const tx = db.transaction('games', 'readwrite');
    tx.objectStore('games').delete(name);
    tx.oncomplete = () => resolve();
  });
}

function openGameModal(game) {
  editingGame = game;
  document.getElementById('modal-game-title').textContent = cleanTitle(game.name);
  document.getElementById('modal-core').value = game.customCore || 'auto';
  document.getElementById('modal-shader').value = game.customShader || 'global';
  document.getElementById('modal-art-url').value = game.boxArt || '';
  document.getElementById('modal-cheats').value = game.cheats || '';
  document.getElementById('game-modal').style.display = 'flex';
}

document.getElementById('btn-close-modal').onclick = () => {
  document.getElementById('game-modal').style.display = 'none';
};

document.getElementById('btn-refetch-art').onclick = async () => {
  if (!editingGame) return;
  const c = editingGame.customCore && editingGame.customCore !== 'auto' ? editingGame.customCore : editingGame.core;
  document.getElementById('modal-art-url').value = 'SEARCHING...';
  const art = await fetchBoxArt(editingGame.name, c);
  document.getElementById('modal-art-url').value = art || '';
  editingGame.boxArt = art;
  await saveGame(editingGame);
  renderGuide();
};

document.getElementById('btn-save-modal').onclick = async () => {
  if (!editingGame) return;
  editingGame.customCore = document.getElementById('modal-core').value;
  editingGame.customShader = document.getElementById('modal-shader').value;
  editingGame.boxArt = document.getElementById('modal-art-url').value.trim() || null;
  editingGame.cheats = document.getElementById('modal-cheats').value;
  await saveGame(editingGame);
  document.getElementById('game-modal').style.display = 'none';
  renderGuide();
  launchGameChannel(editingGame);
};
async function renderGuide() {
  const grid = document.getElementById('channel-grid');
  const sub = document.getElementById('guide-subtitle');
  grid.innerHTML = '';

  const games = await getAllGames();
  if (games.length === 0) {
    sub.textContent = 'NO CARTRIDGES LOADED — CLICK [+ LOAD ROMS] ON DOCK';
    return;
  }

  sub.textContent = `${games.length} CHANNELS TUNED — CLICK COVER TO PLAY`;

  games.forEach((game, index) => {
    const chNum = String(index + 1).padStart(2, '0');
    const card = document.createElement('div');
    card.className = 'channel-card';

    const btns = document.createElement('div');
    btns.className = 'card-btns';

    const opt = document.createElement('button');
    opt.className = 'mini-btn';
    opt.textContent = '⋮';
    opt.onclick = (e) => { e.stopPropagation(); openGameModal(game); };

    const del = document.createElement('button');
    del.className = 'mini-btn del';
    del.textContent = 'DEL';
    del.onclick = async (e) => { e.stopPropagation(); await deleteGame(game.name); renderGuide(); };

    btns.append(opt, del);

    const num = document.createElement('div');
    num.className = 'ch-num';
    num.textContent = `CH ${chNum}`;

    const art = document.createElement('div');
    art.className = 'art-box';
    if (game.boxArt) {
      const img = document.createElement('img');
      img.src = game.boxArt;
      art.appendChild(img);
    } else {
      art.innerHTML = `<div class="no-art">NO ART<br>[${game.core.toUpperCase()}]</div>`;
    }

    const title = document.createElement('div');
    title.className = 'ch-title';
    title.textContent = cleanTitle(game.name);

    const sys = document.createElement('div');
    sys.className = 'ch-sys';
    sys.textContent = `[${(game.customCore && game.customCore !== 'auto' ? game.customCore : game.core).toUpperCase()}]`;

    card.append(btns, num, art, title, sys);
    card.onclick = () => launchGameChannel(game, chNum);
    grid.appendChild(card);
  });
}

function clearStages() {
  document.getElementById('guide-stage').style.display = 'none';
  document.getElementById('surf-stage').style.display = 'none';
  document.getElementById('player-stage').style.display = 'none';
  document.getElementById('player-stage').innerHTML = '';
  staticCanvas.classList.remove('full-snow');
  setStaticSound(false);
}

function showGuide() {
  currentMode = 'GAME';
  const mBtn = document.getElementById('btn-mode');
  mBtn.textContent = 'MODE: GAME';
  mBtn.classList.remove('tv-on');
  clearStages();
  document.getElementById('guide-stage').style.display = 'flex';
  document.getElementById('osd-ch').textContent = 'VIDEO-1';
  document.getElementById('osd-mode').textContent = 'GAME DECK';
  dock.classList.remove('faded');
  renderGuide();
}

async function showStaticSurf() {
  clearStages();
  staticCanvas.classList.add('full-snow');
  setStaticSound(true);
  document.getElementById('surf-stage').style.display = 'flex';
  await updateSurf(0);
}

async function updateSurf(delta) {
  const list = currentMode === 'TV' ? RETRO_TV_CHANNELS : await getAllGames();
  if (!list.length) {
    document.getElementById('surf-ch').textContent = 'CH --';
    document.getElementById('surf-title').textContent = 'NO CHANNELS TUNED';
    document.getElementById('surf-art').innerHTML = '';
    return;
  }
  surfIndex = (surfIndex + delta + list.length) % list.length;
  const item = list.at(surfIndex);
  if (currentMode === 'TV') {
    document.getElementById('osd-ch').textContent = item.tag;
    document.getElementById('surf-ch').textContent = item.tag;
    document.getElementById('surf-title').textContent = item.name;
    document.getElementById('surf-art').innerHTML = `<div class="no-art">LIVE SIGNAL<br>${item.tag}</div>`;
  } else {
    const chNum = String(surfIndex + 1).padStart(2, '0');
    document.getElementById('osd-ch').textContent = `CH ${chNum}`;
    document.getElementById('surf-ch').textContent = `CH ${chNum}`;
    document.getElementById('surf-title').textContent = cleanTitle(item.name);
    document.getElementById('surf-art').innerHTML = item.boxArt
      ? `<img src="${item.boxArt}">`
      : `<div class="no-art">[${item.core.toUpperCase()}]</div>`;
  }
}
const tvCache = {};
let bannerTimer = null;

function showShowBanner(tag, name, showTitle) {
  let b = document.getElementById('tv-banner');
  if (!b) {
    b = document.createElement('div');
    b.id = 'tv-banner';
    document.getElementById('player-stage').appendChild(b);
  }
  b.innerHTML = `<div style="font-size:28px;color:#ffe600;">${tag} — ${name}</div><div style="font-size:21px;color:#00f0ff;">ON AIR: ${showTitle}</div>`;
  b.style.opacity = '1';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { if (b) b.style.opacity = '0'; }, 4200);
}

async function tuneLiveTV(index) {
  tvChannelIndex = (index + RETRO_TV_CHANNELS.length) % RETRO_TV_CHANNELS.length;
  const ch = RETRO_TV_CHANNELS.at(tvChannelIndex);

  clearStages();
  triggerChannelZap();

  const stage = document.getElementById('player-stage');
  stage.style.display = 'block';
  document.getElementById('osd-ch').textContent = ch.tag.split('•').at(0).trim();
  document.getElementById('osd-mode').textContent = ch.name;
  showShowBanner(ch.tag, ch.name, 'TUNING BROADCAST...');

  const archiveHost = 'archive.' + 'org';

  if (!tvCache[ch.tag]) {
    try {
      const q = `(${ch.query}) AND mediatype:movies AND (language:eng OR language:English) NOT language:spa NOT language:Spanish`;
      const api = 'https://' + archiveHost + '/advancedsearch.php?q=' + encodeURIComponent(q) + '&fl[]=identifier&fl[]=title&rows=25&output=json';
      const res = await fetch(api);
      const data = await res.json();
      if (data.response && data.response.docs) {
        tvCache[ch.tag] = data.response.docs.filter(d => !/latino|español|castellano|subtitulado/i.test(d.title || ''));
      }
    } catch (e) {}
  }

  const docs = tvCache[ch.tag];
  if (!docs || !docs.length) {
    showShowBanner(ch.tag, ch.name, 'WEAK SIGNAL — TRYING NEXT...');
    return;
  }

  const pick = docs.at(Math.floor(Date.now() / 3600000) % docs.length);
  const offset = Math.floor(Date.now() / 1000) % 1800;
  showShowBanner(ch.tag, ch.name, pick.title || ch.name);

  const url = 'https://' + archiveHost + '/embed/' + pick.identifier + '?autoplay=1&playlist=1&start=' + offset;
  const iframe = document.createElement('iframe');
  iframe.src = url;
  iframe.allow = 'autoplay *; fullscreen *';
  iframe.style.cssText = 'width:100%;height:calc(100% + 90px);margin-top:-45px;border:none;';
  iframe.onload = () => {
    window.focus();
    setTimeout(() => {
      try { iframe.contentWindow.postMessage('{"method":"play"}', '*'); } catch (e) {}
    }, 600);
  };
  stage.prepend(iframe);
}

function launchGameChannel(gameObj, chNum = '01') {
  activeGame = gameObj;
  clearStages();
  triggerChannelZap();

  const globalCore = document.getElementById('core-select').value;
  let core = gameObj.core === 'gbc' ? 'gb' : gameObj.core;
  if (gameObj.customCore && gameObj.customCore !== 'auto') core = gameObj.customCore;
  if (globalCore !== 'auto') core = globalCore;

  const globalShader = document.getElementById('shader-select').value;
  const shader = (gameObj.customShader && gameObj.customShader !== 'global') ? gameObj.customShader : globalShader;

  const cheats = (gameObj.cheats || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const p = l.split(':');
    return p.length > 1 ? { desc: p.at(0).trim(), code: p.at(1).trim(), checked: true } : { desc: 'Cheat', code: p.at(0).trim(), checked: true };
  });

  const romUrl = URL.createObjectURL(new Blob([gameObj.data]));
  const biosUrl = biosFile ? URL.createObjectURL(biosFile) : '';
  const cdnBase = 'https://' + 'cdn.' + 'emulatorjs.org/stable/data/';

  const stage = document.getElementById('player-stage');
  stage.style.display = 'block';
  document.getElementById('osd-ch').textContent = `CH ${chNum}`;
  document.getElementById('osd-mode').textContent = `${core.toUpperCase()} • ${cleanTitle(gameObj.name)}`;

  const iframe = document.createElement('iframe');
  stage.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`<!DOCTYPE html><html><head><style>body,html{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}</style></head><body><div id="game"></div><script>
    window.EJS_player = '#game';
    window.EJS_core = '${core}';
    window.EJS_gameName = ${JSON.stringify(gameObj.name)};
    window.EJS_gameUrl = '${romUrl}';
    ${biosUrl ? `window.EJS_biosUrl = '${biosUrl}';` : ''}
    ${cheats.length ? `window.EJS_cheats = ${JSON.stringify(cheats)};` : ''}
    window.EJS_pathtodata = '${cdnBase}';
    window.EJS_defaultOptions = { 'shader': '${shader}' };
  <\/script><script src="${cdnBase}loader.js"><\/script></body></html>`);
  doc.close();
}
document.getElementById('btn-mode').onclick = () => {
  currentMode = currentMode === 'GAME' ? 'TV' : 'GAME';
  const btn = document.getElementById('btn-mode');
  btn.textContent = `MODE: ${currentMode}`;
  btn.classList.toggle('tv-on', currentMode === 'TV');
  if (currentMode === 'TV') tuneLiveTV(tvChannelIndex);
  else showGuide();
};

document.getElementById('btn-ch-up').onclick = () => {
  if (currentMode === 'TV') tuneLiveTV(tvChannelIndex - 1);
  else if (document.getElementById('surf-stage').style.display === 'flex') updateSurf(-1);
};

document.getElementById('btn-ch-down').onclick = () => {
  if (currentMode === 'TV') tuneLiveTV(tvChannelIndex + 1);
  else if (document.getElementById('surf-stage').style.display === 'flex') updateSurf(1);
};

document.getElementById('btn-guide').onclick = showGuide;
document.getElementById('btn-surf').onclick = showStaticSurf;

document.getElementById('btn-sfx').onclick = () => {
  staticSoundEnabled = !staticSoundEnabled;
  document.getElementById('btn-sfx').textContent = `STATIC SFX: ${staticSoundEnabled ? 'ON' : 'OFF'}`;
  if (document.getElementById('surf-stage').style.display === 'flex') setStaticSound(staticSoundEnabled);
};

document.getElementById('btn-load').onclick = () => document.getElementById('rom-input').click();
document.getElementById('btn-bios').onclick = () => document.getElementById('bios-input').click();

document.getElementById('rom-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files);
  if (!files.length) return;
  for (const file of files) {
    const core = detectCore(file.name);
    const data = await file.arrayBuffer();
    const boxArt = await fetchBoxArt(file.name, core);
    await saveGame({ name: file.name, core: core, data: data, boxArt: boxArt });
  }
  showGuide();
  e.target.value = '';
});

document.getElementById('bios-input').addEventListener('change', (e) => {
  biosFile = e.target.files.at(0) || null;
});

document.getElementById('btn-sav').onclick = () => {
  if (!activeGame) return;
  const req = indexedDB.open('EmulatorJS-saves');
  req.onsuccess = (e) => {
    const db = e.target.result;
    if (!db.objectStoreNames.contains('saves')) return;
    const tx = db.transaction('saves', 'readonly');
    const store = tx.objectStore('saves');
    const getAll = store.getAll();
    const getKeys = store.getAllKeys();
    getAll.onsuccess = () => {
      getKeys.onsuccess = () => {
        const idx = getKeys.result.findIndex(k => k.includes(activeGame.name));
        if (idx === -1 || !getAll.result.at(idx)) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([getAll.result.at(idx)]));
        a.download = cleanTitle(activeGame.name) + '.sav';
        a.click();
      };
    };
  };
};

window.addEventListener('keydown', async (e) => {
  if (e.key === 'Escape') showGuide();

  if (document.getElementById('surf-stage').style.display === 'flex') {
    if (e.key === 'ArrowUp') updateSurf(-1);
    if (e.key === 'ArrowDown') updateSurf(1);
    if (e.key === 'Enter') {
      if (currentMode === 'TV') tuneLiveTV(surfIndex);
      else {
        const list = await getAllGames();
        if (list.at(surfIndex)) launchGameChannel(list.at(surfIndex), String(surfIndex + 1).padStart(2, '0'));
      }
    }
    return;
  }

  if (currentMode === 'TV') {
    if (e.key === 'ArrowUp') tuneLiveTV(tvChannelIndex - 1);
    if (e.key === 'ArrowDown') tuneLiveTV(tvChannelIndex + 1);
  }
});

let lastPad = 0;
function pollGamepad() {
  const surfing = document.getElementById('surf-stage').style.display === 'flex';
  const isTV = currentMode === 'TV';
  if (surfing || isTV) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads.at(0);
    const now = Date.now();
    if (pad && now - lastPad > 240) {
      const b = pad.buttons;
      const a = pad.axes;
      const up = (b.at(12) && b.at(12).pressed) || (a.at(1) !== undefined && a.at(1) < -0.5);
      const down = (b.at(13) && b.at(13).pressed) || (a.at(1) !== undefined && a.at(1) > 0.5);
      const ok = (b.at(0) && b.at(0).pressed) || (b.at(9) && b.at(9).pressed);

      if (surfing) {
        if (up) { updateSurf(-1); lastPad = now; }
        if (down) { updateSurf(1); lastPad = now; }
        if (ok) {
          lastPad = now;
          if (isTV) tuneLiveTV(surfIndex);
          else getAllGames().then(l => { if (l.at(surfIndex)) launchGameChannel(l.at(surfIndex), String(surfIndex + 1).padStart(2, '0')); });
        }
      } else if (isTV) {
        if (up) { tuneLiveTV(tvChannelIndex - 1); lastPad = now; }
        if (down) { tuneLiveTV(tvChannelIndex + 1); lastPad = now; }
      }
    }
  }
  requestAnimationFrame(pollGamepad);
}
pollGamepad();

showGuide();
