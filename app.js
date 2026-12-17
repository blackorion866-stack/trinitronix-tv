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

function playChannelFlipStatic() {
  if (!staticSoundEnabled) return;
  initStaticAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  staticGain.gain.setTargetAtTime(0.08, audioCtx.currentTime, 0.01);
  setTimeout(() => {
    if (document.getElementById('surf-view').style.display !== 'flex') {
      staticGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
    }
  }, 180);
}
let biosFile = null;
let activeGame = null;
let currentMode = 'GAME';
let surfIndex = 0;
let tvChannelIndex = 0;
let editingGame = null;

const RETRO_TV_CHANNELS = [
  { name: 'TOONAMI MIDNIGHT RUN (99-03)', tag: 'CH 02 • TOONAMI', query: 'toonami broadcast' },
  { name: 'CARTOON NETWORK (1998-2004)', tag: 'CH 03 • CN', query: '"cartoon network" broadcast 1999 OR 2001 OR 2003' },
  { name: 'ADULT SWIM ACTION / COMEDY (01-06)', tag: 'CH 04 • [AS]', query: '"adult swim" 2001 OR 2003 OR 2005 broadcast' },
  { name: 'THE WEATHER CHANNEL (98-04)', tag: 'CH 05 • TWC', query: '"weather channel" 1998 OR 2000 OR 2003' },
  { name: 'NICKELODEON & SNICK (97-04)', tag: 'CH 06 • NICK', query: 'nickelodeon 1998 OR 2001 OR 2003 broadcast' },
  { name: 'MTV TRL & LATE NIGHT (98-05)', tag: 'CH 07 • MTV', query: 'mtv 1999 OR 2001 OR 2004 broadcast' },
  { name: 'FOX KIDS SATURDAY MORNING (97-02)', tag: 'CH 08 • FOX KIDS', query: '"fox kids" 1998 OR 2000 OR 2001' },
  { name: 'KIDS WB AFTERNOON BLOCK (99-05)', tag: 'CH 09 • KIDS WB', query: '"kids wb" 2000 OR 2002 OR 2004' },
  { name: 'DISNEY CHANNEL ZOOG ERA (98-04)', tag: 'CH 10 • DISNEY', query: '"disney channel" 1999 OR 2001 OR 2003 broadcast' },
  { name: 'TECHTV / G4 X-PLAY & SCREENSAVERS', tag: 'CH 11 • G4/TECHTV', query: 'techtv OR "g4tv" 2002 OR 2004 OR 2005' },
  { name: 'COMEDY CENTRAL (99-05)', tag: 'CH 12 • COMEDY', query: '"comedy central" 1999 OR 2002 OR 2004 broadcast' },
  { name: 'SCI-FI CHANNEL (98-05)', tag: 'CH 13 • SCI-FI', query: '"sci-fi channel" OR "scifi channel" 1999 OR 2003' },
  { name: 'VH1 I LOVE THE 80S / MUSIC (00-05)', tag: 'CH 14 • VH1', query: 'vh1 2000 OR 2002 OR 2004 broadcast' },
  { name: 'ESPN SPORTSCENTER (98-05)', tag: 'CH 15 • ESPN', query: 'espn sportscenter 1999 OR 2002 OR 2004' },
  { name: 'JETIX / TOON DISNEY (02-06)', tag: 'CH 16 • JETIX', query: '"toon disney" OR jetix 2003 OR 2004 OR 2005' },
  { name: 'UPN / WB PRIME TIME (98-05)', tag: 'CH 17 • THE WB', query: '"the wb" OR upn 1999 OR 2001 OR 2003 broadcast' },
  { name: 'PBS KIDS / AFTERSCHOOL (97-04)', tag: 'CH 18 • PBS', query: '"pbs kids" 1998 OR 2000 OR 2003 broadcast' },
  { name: 'SPIKE TV / TNN (00-06)', tag: 'CH 19 • SPIKE', query: '"spike tv" OR tnn 2001 OR 2003 OR 2005' },
  { name: 'E3 & VIDEO GAME PROMOS (98-05)', tag: 'CH 20 • GAME TV', query: 'e3 OR nintendo OR playstation 1999 OR 2002 OR 2004 vhs' },
  { name: 'LATE NIGHT COMMERCIALS (97-05)', tag: 'CH 21 • RETRO ADS', query: 'commercials 1998 OR 2001 OR 2004 vhs compilation' }
];

const LIBRETRO_SYSTEMS = {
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
  const repo = LIBRETRO_SYSTEMS[core] || LIBRETRO_SYSTEMS.snes;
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
    const validUrl = await testImageUrl(url);
    if (validUrl) return validUrl;
  }
  return null;
}
function openLibraryDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('CRT_TV_Library', 1);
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
  document.getElementById('modal-cheats').value = game.cheats || '';
  document.getElementById('game-modal').style.display = 'flex';
}

document.getElementById('btn-close-modal').onclick = () => {
  document.getElementById('game-modal').style.display = 'none';
};

document.getElementById('btn-save-modal').onclick = async () => {
  if (!editingGame) return;
  editingGame.customCore = document.getElementById('modal-core').value;
  editingGame.customShader = document.getElementById('modal-shader').value;
  editingGame.cheats = document.getElementById('modal-cheats').value;
  await saveGame(editingGame);
  document.getElementById('game-modal').style.display = 'none';
  renderChannels();
  launchChannel(editingGame);
};

const refetchBtn = document.getElementById('btn-refetch-art');
if (refetchBtn) {
  refetchBtn.onclick = async () => {
    if (!editingGame) return;
    const coreToFetch = editingGame.customCore && editingGame.customCore !== 'auto'
      ? editingGame.customCore
      : editingGame.core;
    document.getElementById('status-left').textContent = 'SEARCHING BOX ART...';
    editingGame.boxArt = await fetchBoxArt(editingGame.name, coreToFetch);
    await saveGame(editingGame);
    renderChannels();
    document.getElementById('status-left').textContent = editingGame.boxArt ? 'BOX ART UPDATED!' : 'NO BOX ART FOUND';
  };
}
async function renderChannels() {
  const grid = document.getElementById('channel-grid');
  const prompt = document.getElementById('osd-prompt');
  grid.innerHTML = '';

  const games = await getAllGames();
  if (games.length === 0) {
    prompt.textContent = '> NO SIGNAL — PRESS [+ LOAD ROMS] TO ADD GAMES';
    return;
  }

  prompt.textContent = `> SELECT GAME CHANNEL (${games.length} TUNED):`;

  games.forEach((game, index) => {
    const chNum = String(index + 1).padStart(2, '0');
    const card = document.createElement('div');
    card.className = 'channel-card';

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const optBtn = document.createElement('button');
    optBtn.className = 'card-mini-btn';
    optBtn.textContent = '⋮';
    optBtn.title = 'Cheats & Settings';
    optBtn.onclick = (e) => {
      e.stopPropagation();
      openGameModal(game);
    };

    const delBtn = document.createElement('button');
    delBtn.className = 'card-mini-btn del';
    delBtn.textContent = 'DEL';
    delBtn.onclick = async (e) => {
      e.stopPropagation();
      await deleteGame(game.name);
      renderChannels();
    };

    actions.append(optBtn, delBtn);

    const chLabel = document.createElement('div');
    chLabel.className = 'ch-number';
    chLabel.textContent = `CH ${chNum}`;

    const artBox = document.createElement('div');
    artBox.className = 'art-box';
    if (game.boxArt) {
      const img = document.createElement('img');
      img.src = game.boxArt;
      artBox.appendChild(img);
    } else {
      artBox.innerHTML = `<div class="no-signal">NO ART<br>[${game.core.toUpperCase()}]</div>`;
    }

    const title = document.createElement('div');
    title.className = 'ch-title';
    title.textContent = cleanTitle(game.name);

    const sys = document.createElement('div');
    sys.className = 'ch-sys';
    sys.textContent = `[${(game.customCore && game.customCore !== 'auto' ? game.customCore : game.core).toUpperCase()}]`;

    card.append(actions, chLabel, artBox, title, sys);
    card.onclick = () => launchChannel(game, chNum);
    grid.appendChild(card);
  });
}

function hideAllViews() {
  document.getElementById('library-view').style.display = 'none';
  document.getElementById('surf-view').style.display = 'none';
  document.getElementById('player-view').style.display = 'none';
  document.getElementById('player-frame').innerHTML = '';
  staticCanvas.classList.remove('bright-static');
  setStaticSound(false);
}

function showChannelMenu() {
  if (currentMode === 'TV') {
    tuneLiveTV(tvChannelIndex);
    return;
  }
  hideAllViews();
  document.getElementById('library-view').style.display = 'block';
  document.getElementById('osd-channel').textContent = 'VIDEO-1';
  document.getElementById('status-left').textContent = 'GUIDE ► SELECT A CHANNEL';
  document.getElementById('status-right').textContent = '[ESC] GUIDE • [UP/DOWN] SURF CHANNELS';
  renderChannels();
}

async function showStaticSurf() {
  hideAllViews();
  staticCanvas.classList.add('bright-static');
  setStaticSound(true);
  document.getElementById('surf-view').style.display = 'flex';
  await updateSurfChannel(0);
}

async function updateSurfChannel(delta) {
  const list = currentMode === 'TV' ? RETRO_TV_CHANNELS : await getAllGames();
  if (list.length === 0) {
    document.getElementById('surf-ch-num').textContent = 'CH --';
    document.getElementById('surf-sys').textContent = '[NO SIGNAL]';
    document.getElementById('surf-title').textContent = 'NO CHANNELS TUNED';
    if (document.getElementById('surf-art')) document.getElementById('surf-art').innerHTML = '';
    return;
  }

  surfIndex = (surfIndex + delta + list.length) % list.length;
  const item = list.at(surfIndex);

  if (currentMode === 'TV') {
    document.getElementById('osd-channel').textContent = item.tag;
    document.getElementById('surf-ch-num').textContent = item.tag;
    document.getElementById('surf-sys').textContent = '[LIVE BROADCAST]';
    document.getElementById('surf-title').textContent = item.name;
    if (document.getElementById('surf-art')) {
      document.getElementById('surf-art').innerHTML = `<div class="no-signal">ON AIR<br>${item.tag}</div>`;
    }
    return;
  }

  const chNum = String(surfIndex + 1).padStart(2, '0');
  document.getElementById('osd-channel').textContent = `CH ${chNum}`;
  document.getElementById('surf-ch-num').textContent = `CH ${chNum}`;
  document.getElementById('surf-sys').textContent = `[${item.core.toUpperCase()}]`;
  document.getElementById('surf-title').textContent = cleanTitle(item.name);
  if (document.getElementById('surf-art')) {
    document.getElementById('surf-art').innerHTML = item.boxArt
      ? `<img src="${item.boxArt}">`
      : `<div class="no-signal">[${item.core.toUpperCase()}]</div>`;
  }
}
const tvCache = {};
let bannerTimeout = null;

function showTVBanner(chTag, chName, showTitle) {
  let banner = document.getElementById('tv-osd-banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'tv-osd-banner';
    banner.style.cssText = 'position:absolute;bottom:24px;left:24px;right:24px;background:rgba(8,22,74,0.92);border:2px solid #39ff14;padding:12px 18px;z-index:40;box-shadow:5px 5px 0 #000;pointer-events:none;transition:opacity 0.3s;';
    document.getElementById('player-frame').appendChild(banner);
  }
  banner.innerHTML = `
    <div style="font-size:28px;color:#ffe600;">${chTag} — ${chName}</div>
    <div style="font-size:21px;color:#00f0ff;margin-top:2px;">NOW AIRING: ${showTitle}</div>
  `;
  banner.style.opacity = '1';
  clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => {
    if (banner) banner.style.opacity = '0';
  }, 4000);
}

async function tuneLiveTV(index) {
  tvChannelIndex = (index + RETRO_TV_CHANNELS.length) % RETRO_TV_CHANNELS.length;
  const ch = RETRO_TV_CHANNELS.at(tvChannelIndex);

  hideAllViews();
  playChannelFlipStatic();

  document.getElementById('player-view').style.display = 'flex';
  document.getElementById('osd-channel').textContent = ch.tag;
  document.getElementById('status-left').textContent = `TUNING ► ${ch.name}...`;
  document.getElementById('status-right').textContent = '[UP/DOWN] SCROLL CHANNELS • [ESC] GAME MODE';

  const frame = document.getElementById('player-frame');
  frame.style.position = 'relative';
  frame.style.overflow = 'hidden';
  showTVBanner(ch.tag, ch.name, 'TUNING SIGNAL...');

  const archiveHost = 'archive.' + 'org';

  if (!tvCache[ch.tag]) {
    try {
      const fullQuery = `(${ch.query}) AND mediatype:movies AND (language:eng OR language:English) NOT language:spa NOT language:Spanish`;
      const apiUrl = 'https://' + archiveHost + '/advancedsearch.php?q=' +
        encodeURIComponent(fullQuery) +
        '&fl[]=identifier&fl[]=title&rows=25&output=json';
      const res = await fetch(apiUrl);
      const data = await res.json();
      if (data.response && data.response.docs && data.response.docs.length > 0) {
        tvCache[ch.tag] = data.response.docs.filter(d => !/latino|español|castellano|subtitulado/i.test(d.title || ''));
      }
    } catch (e) {}
  }

  const docs = tvCache[ch.tag];
  if (!docs || docs.length === 0) {
    showTVBanner(ch.tag, ch.name, 'NO SIGNAL ON THIS FREQUENCY');
    document.getElementById('status-left').textContent = 'NO SIGNAL ON THIS FREQUENCY';
    return;
  }

  const hourIndex = Math.floor(Date.now() / 3600000) % docs.length;
  const picked = docs.at(hourIndex);
  const liveOffset = Math.floor(Date.now() / 1000) % 1800;
  const titleText = picked.title || ch.name;

  document.getElementById('status-left').textContent = `ON AIR ► ${ch.name}`;
  showTVBanner(ch.tag, ch.name, titleText);

  const embedUrl = 'https://' + archiveHost + '/embed/' + picked.identifier + '?autoplay=1&playlist=1&start=' + liveOffset;
  const iframe = document.createElement('iframe');
  iframe.src = embedUrl;
  iframe.allow = 'autoplay *; fullscreen *';
  iframe.style.cssText = 'width:100%;height:calc(100% + 90px);margin-top:-45px;border:none;';
  iframe.onload = () => {
    window.focus();
    setTimeout(() => {
      try { iframe.contentWindow.postMessage('{"method":"play"}', '*'); } catch (e) {}
    }, 600);
  };
  frame.prepend(iframe);
}

function launchChannel(gameObj, chNum = '01') {
  activeGame = gameObj;
  hideAllViews();

  const globalCore = document.getElementById('core-select').value;
  let coreToUse = gameObj.core === 'gbc' ? 'gb' : gameObj.core;
  if (gameObj.customCore && gameObj.customCore !== 'auto') coreToUse = gameObj.customCore;
  if (globalCore !== 'auto') coreToUse = globalCore;

  const globalShader = document.getElementById('shader-select').value;
  const shaderToUse = (gameObj.customShader && gameObj.customShader !== 'global')
    ? gameObj.customShader
    : globalShader;

  const formattedCheats = (gameObj.cheats || '')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const parts = line.split(':');
      return parts.length > 1
        ? { desc: parts.at(0).trim(), code: parts.at(1).trim(), checked: true }
        : { desc: 'Cheat', code: parts.at(0).trim(), checked: true };
    });

  const romBlob = new Blob([gameObj.data]);
  const romUrl = URL.createObjectURL(romBlob);
  const biosUrl = biosFile ? URL.createObjectURL(biosFile) : '';
  const cdnHost = 'cdn.' + 'emulatorjs.org';
  const cdnBase = 'https://' + cdnHost + '/stable/data/';

  document.getElementById('player-view').style.display = 'flex';
  document.getElementById('osd-channel').textContent = `CH ${chNum} • ${coreToUse.toUpperCase()}`;
  document.getElementById('status-left').textContent = `PLAY ► ${cleanTitle(gameObj.name)}`;

  const iframe = document.createElement('iframe');
  document.getElementById('player-frame').appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <style>body, html { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }</style>
    </head>
    <body>
      <div id="game"></div>
      <script>
        window.EJS_player = '#game';
        window.EJS_core = '${coreToUse}';
        window.EJS_gameName = ${JSON.stringify(gameObj.name)};
        window.EJS_gameUrl = '${romUrl}';
        ${biosUrl ? `window.EJS_biosUrl = '${biosUrl}';` : ''}
        ${formattedCheats.length ? `window.EJS_cheats = ${JSON.stringify(formattedCheats)};` : ''}
        window.EJS_pathtodata = '${cdnBase}';
        window.EJS_defaultOptions = {
          'shader': '${shaderToUse}'
        };
      <\/script>
      <script src="${cdnBase}loader.js"><\/script>
    </body>
    </html>
  `);
  doc.close();
}
document.getElementById('btn-mode-toggle').onclick = () => {
  currentMode = currentMode === 'GAME' ? 'TV' : 'GAME';
  const btn = document.getElementById('btn-mode-toggle');
  btn.textContent = `MODE: ${currentMode}`;
  btn.classList.toggle('tv-active', currentMode === 'TV');

  if (currentMode === 'TV') {
    tuneLiveTV(tvChannelIndex);
  } else {
    showChannelMenu();
  }
};

document.getElementById('btn-static-sfx').onclick = () => {
  staticSoundEnabled = !staticSoundEnabled;
  const btn = document.getElementById('btn-static-sfx');
  btn.textContent = `STATIC SFX: ${staticSoundEnabled ? 'ON' : 'OFF'}`;
  if (document.getElementById('surf-view').style.display === 'flex') {
    setStaticSound(staticSoundEnabled);
  }
};

document.getElementById('btn-surf').onclick = () => {
  showStaticSurf();
};

document.getElementById('btn-channels').onclick = () => {
  currentMode = 'GAME';
  document.getElementById('btn-mode-toggle').textContent = 'MODE: GAME';
  document.getElementById('btn-mode-toggle').classList.remove('tv-active');
  showChannelMenu();
};

document.getElementById('btn-add-roms').onclick = () => document.getElementById('rom-input').click();
document.getElementById('btn-bios').onclick = () => document.getElementById('bios-input').click();

document.getElementById('rom-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files);
  if (!files.length) return;
  currentMode = 'GAME';
  document.getElementById('btn-mode-toggle').textContent = 'MODE: GAME';
  document.getElementById('btn-mode-toggle').classList.remove('tv-active');

  for (let i = 0; i < files.length; i++) {
    const file = files.at(i);
    const core = detectCore(file.name);
    document.getElementById('status-left').textContent = `TUNING (${i + 1}/${files.length}): ${file.name}...`;
    const arrayBuffer = await file.arrayBuffer();
    const boxArt = await fetchBoxArt(file.name, core);
    await saveGame({ name: file.name, core: core, data: arrayBuffer, boxArt: boxArt });
  }

  document.getElementById('status-left').textContent = `ADDED ${files.length} CHANNEL(S)`;
  showChannelMenu();
  e.target.value = '';
});

document.getElementById('bios-input').addEventListener('change', (e) => {
  biosFile = e.target.files.at(0) || null;
  if (biosFile) document.getElementById('status-left').textContent = `BIOS LOADED: ${biosFile.name}`;
});

document.getElementById('btn-backup').onclick = () => {
  if (!activeGame) {
    document.getElementById('status-left').textContent = 'START A GAME FIRST TO BACKUP .SAV';
    return;
  }
  const req = indexedDB.open('EmulatorJS-saves');
  req.onsuccess = (event) => {
    const db = event.target.result;
    if (!db.objectStoreNames.contains('saves')) return;
    const tx = db.transaction('saves', 'readonly');
    const store = tx.objectStore('saves');
    const getAll = store.getAll();
    const getKeys = store.getAllKeys();
    getAll.onsuccess = () => {
      getKeys.onsuccess = () => {
        const idx = getKeys.result.findIndex(k => k.includes(activeGame.name));
        if (idx === -1 || !getAll.result.at(idx)) return;
        const blob = new Blob([getAll.result.at(idx)], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = cleanTitle(activeGame.name) + '.sav';
        a.click();
        URL.revokeObjectURL(url);
        document.getElementById('status-left').textContent = `BACKUP SAVED: ${a.download}`;
      };
    };
  };
};

window.addEventListener('keydown', async (e) => {
  if (e.key === 'Escape') {
    currentMode = 'GAME';
    document.getElementById('btn-mode-toggle').textContent = 'MODE: GAME';
    document.getElementById('btn-mode-toggle').classList.remove('tv-active');
    showChannelMenu();
  }

  if (document.getElementById('surf-view').style.display === 'flex') {
    if (e.key === 'ArrowUp') updateSurfChannel(-1);
    if (e.key === 'ArrowDown') updateSurfChannel(1);
    if (e.key === 'Enter') {
      if (currentMode === 'TV') {
        tuneLiveTV(surfIndex);
      } else {
        const list = await getAllGames();
        if (list.at(surfIndex)) {
          const chNum = String(surfIndex + 1).padStart(2, '0');
          launchChannel(list.at(surfIndex), chNum);
        }
      }
    }
    return;
  }

  if (currentMode === 'TV') {
    if (e.key === 'ArrowUp') tuneLiveTV(tvChannelIndex - 1);
    if (e.key === 'ArrowDown') tuneLiveTV(tvChannelIndex + 1);
  }
});

let lastPadMove = 0;
function pollGamepad() {
  const isSurfing = document.getElementById('surf-view').style.display === 'flex';
  const isTV = currentMode === 'TV';

  if (isSurfing || isTV) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads.at(0);
    const now = Date.now();
    if (pad && now - lastPadMove > 240) {
      const b = pad.buttons;
      const a = pad.axes;
      const up = (b.at(12) && b.at(12).pressed) || (a.at(1) !== undefined && a.at(1) < -0.5);
      const down = (b.at(13) && b.at(13).pressed) || (a.at(1) !== undefined && a.at(1) > 0.5);
      const launch = (b.at(0) && b.at(0).pressed) || (b.at(9) && b.at(9).pressed);

      if (isSurfing) {
        if (up) { updateSurfChannel(-1); lastPadMove = now; }
        if (down) { updateSurfChannel(1); lastPadMove = now; }
        if (launch) {
          lastPadMove = now;
          if (currentMode === 'TV') {
            tuneLiveTV(surfIndex);
          } else {
            (async () => {
              const list = await getAllGames();
              if (list.at(surfIndex)) {
                const chNum = String(surfIndex + 1).padStart(2, '0');
                launchChannel(list.at(surfIndex), chNum);
              }
            })();
          }
        }
      } else if (isTV) {
        if (up) { tuneLiveTV(tvChannelIndex - 1); lastPadMove = now; }
        if (down) { tuneLiveTV(tvChannelIndex + 1); lastPadMove = now; }
      }
    }
  }
  requestAnimationFrame(pollGamepad);
}
pollGamepad();

showChannelMenu();
