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
  {
    name: 'TOONAMI MIDNIGHT RUN (2001)',
    tag: 'CH 02 • TOONAMI',
    streamUrl: 'https://' + 'archive.org/download/tr3midnightrunspecial/TR3%20Midnight%20Run%20Special.mp4'
  },
  {
    name: 'THE WEATHER CHANNEL (2000)',
    tag: 'CH 03 • TWC',
    streamUrl: 'https://' + 'archive.org/download/the-weather-channel-archives-may-1-2000-overnight/The%20Weather%20Channel%20Archives%20-%20May%201%2C%202000%20-%20Overnight.mp4'
  },
  {
    name: 'THE WEATHER CHANNEL (1995)',
    tag: 'CH 04 • TWC 95',
    streamUrl: 'https://' + 'archive.org/download/weather-channel-july-11-1995-with-commercials/Weather%20Channel%20-%20July%2011%2C%201995%20%28with%20commercials%29.mp4'
  },
  {
    name: 'CARTOON NETWORK 90S/2000S',
    tag: 'CH 05 • CN',
    streamUrl: 'https://' + 'archive.org/download/Cartoon_Network_1990s_and_2000s_Intros_Promos_Commercials_and_Music_Videos-GIrvU/Cartoon%20Network%201990s%20and%202000s%20Intros%2C%20Promos%2C%20Commercials%2C%20and%20Music%20Videos-GIrvU.mp4'
  },
  {
    name: 'ADULT SWIM ACTION (2002)',
    tag: 'CH 06 • [AS]',
    streamUrl: 'https://' + 'archive.org/download/adult-swim-2002_202110/adult%20swim%202002.mp4'
  }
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
  const thumbHost = 'thumbnails.' + 'libretro.com';
  const thumbBase = 'https://' + thumbHost + '/' + repo + '/Named_Boxarts/';

  const candidates = [
    thumbBase + encodeURIComponent(safeBase) + '.png',
    thumbBase + encodeURIComponent(safeNoRegion + ' (USA)') + '.png',
    thumbBase + encodeURIComponent(safeNoRegion + ' (World)') + '.png',
    thumbBase + encodeURIComponent(safeNoRegion + ' (Europe)') + '.png',
    thumbBase + encodeURIComponent(safeNoRegion + ' (Japan)') + '.png'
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
  const list = await getAllGames();
  if (list.length === 0) {
    document.getElementById('surf-ch-num').textContent = 'CH --';
    document.getElementById('surf-sys').textContent = '[NO SIGNAL]';
    document.getElementById('surf-title').textContent = 'NO GAMES TUNED';
    if (document.getElementById('surf-art')) document.getElementById('surf-art').innerHTML = '';
    return;
  }

  surfIndex = (surfIndex + delta + list.length) % list.length;
  const item = list[surfIndex];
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

function tuneLiveTV(index) {
  tvChannelIndex = (index + RETRO_TV_CHANNELS.length) % RETRO_TV_CHANNELS.length;
  const ch = RETRO_TV_CHANNELS[tvChannelIndex];

  hideAllViews();
  playChannelFlipStatic();

  document.getElementById('player-view').style.display = 'flex';
  document.getElementById('osd-channel').textContent = ch.tag;
  document.getElementById('status-left').textContent = `ON AIR ► ${ch.name}`;
  document.getElementById('status-right').textContent = '[UP/DOWN] CHANGE TV CHANNEL • [ESC] GAME MODE';

  const frame = document.getElementById('player-frame');
  const video = document.createElement('video');
  video.src = ch.streamUrl;
  video.autoplay = true;
  video.loop = true;
  video.playsInline = true;
  video.style.cssText = 'width:100%;height:100%;object-fit:cover;pointer-events:none;background:#000;';

  video.addEventListener('loadedmetadata', () => {
    if (video.duration && isFinite(video.duration)) {
      const nowSec = Math.floor(Date.now() / 1000);
      video.currentTime = nowSec % Math.floor(video.duration);
    }
    video.play().catch(() => {});
  });

  video.addEventListener('error', () => {
    document.getElementById('status-left').textContent = 'WEAK SIGNAL — TUNING NEXT CHANNEL...';
    setTimeout(() => {
      if (currentMode === 'TV') tuneLiveTV(tvChannelIndex + 1);
    }, 1200);
  });

  frame.appendChild(video);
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
        ? { desc: parts[0].trim(), code: parts[1].trim(), checked: true }
        : { desc: 'Cheat', code: parts[0].trim(), checked: true };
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
  if (currentMode === 'TV') {
    currentMode = 'GAME';
    document.getElementById('btn-mode-toggle').textContent = 'MODE: GAME';
    document.getElementById('btn-mode-toggle').classList.remove('tv-active');
  }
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
    const file = files[i];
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
  biosFile = e.target.files[0] || null;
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
        if (idx === -1 || !getAll.result[idx]) return;
        const blob = new Blob([getAll.result[idx]], { type: 'application/octet-stream' });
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

  if (currentMode === 'TV') {
    if (e.key === 'ArrowUp') tuneLiveTV(tvChannelIndex - 1);
    if (e.key === 'ArrowDown') tuneLiveTV(tvChannelIndex + 1);
    return;
  }

  if (document.getElementById('surf-view').style.display === 'flex') {
    if (e.key === 'ArrowUp') updateSurfChannel(-1);
    if (e.key === 'ArrowDown') updateSurfChannel(1);
    if (e.key === 'Enter') {
      const list = await getAllGames();
      if (list[surfIndex]) {
        const chNum = String(surfIndex + 1).padStart(2, '0');
        launchChannel(list[surfIndex], chNum);
      }
    }
  }
});

let lastPadMove = 0;
function pollGamepad() {
  const isSurfing = document.getElementById('surf-view').style.display === 'flex';
  const isTV = currentMode === 'TV';

  if (isSurfing || isTV) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    const now = Date.now();
    if (pad && now - lastPadMove > 240) {
      const up = (pad.buttons[12] && pad.buttons[12].pressed) || pad.axes[1] < -0.5;
      const down = (pad.buttons[13] && pad.buttons[13].pressed) || pad.axes[1] > 0.5;
      const launch = (pad.buttons[0] && pad.buttons[0].pressed) || (pad.buttons[9] && pad.buttons[9].pressed);

      if (isTV) {
        if (up) { tuneLiveTV(tvChannelIndex - 1); lastPadMove = now; }
        if (down) { tuneLiveTV(tvChannelIndex + 1); lastPadMove = now; }
      } else if (isSurfing) {
        if (up) { updateSurfChannel(-1); lastPadMove = now; }
        if (down) { updateSurfChannel(1); lastPadMove = now; }
        if (launch) {
          lastPadMove = now;
          (async () => {
            const list = await getAllGames();
            if (list[surfIndex]) {
              const chNum = String(surfIndex + 1).padStart(2, '0');
              launchChannel(list[surfIndex], chNum);
            }
          })();
        }
      }
    }
  }
  requestAnimationFrame(pollGamepad);
}
pollGamepad();

showChannelMenu();

