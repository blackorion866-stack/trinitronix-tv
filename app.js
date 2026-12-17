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

let biosFile = null;
let activeGame = null;
let currentMode = 'GAME';
let surfIndex = 0;
let editingGame = null;

const RETRO_TV_CHANNELS = [
  {
    name: 'Toonami Midnight Run Special (2001)',
    tag: 'TOONAMI',
    embedId: 'tr3midnightrunspecial',
    thumb: 'https://' + 'archive.org/services/img/tr3midnightrunspecial'
  },
  {
    name: 'The Weather Channel Overnight (2000)',
    tag: 'WEATHER 00',
    embedId: 'the-weather-channel-archives-may-1-2000-overnight',
    thumb: 'https://' + 'archive.org/services/img/the-weather-channel-archives-may-1-2000-overnight'
  },
  {
    name: 'The Weather Channel w/ Ads (1995)',
    tag: 'WEATHER 95',
    embedId: 'weather-channel-july-11-1995-with-commercials',
    thumb: 'https://' + 'archive.org/services/img/weather-channel-july-11-1995-with-commercials'
  },
  {
    name: 'Cartoon Network 90s/2000s Intros & Ads',
    tag: 'CN 90S',
    embedId: 'Cartoon_Network_1990s_and_2000s_Intros_Promos_Commercials_and_Music_Videos-GIrvU',
    thumb: 'https://' + 'archive.org/services/img/Cartoon_Network_1990s_and_2000s_Intros_Promos_Commercials_and_Music_Videos-GIrvU'
  },
  {
    name: 'Cartoon Network Promos (1999-2002)',
    tag: 'CN PROMOS',
    embedId: 'Cartoon_Network_Summer_1999_Oct._2002_Promos_Bumpers-eJwo7eF_tFI',
    thumb: 'https://' + 'archive.org/services/img/Cartoon_Network_Summer_1999_Oct._2002_Promos_Bumpers-eJwo7eF_tFI'
  },
  {
    name: 'Adult Swim Action Block w/ Ads (2002)',
    tag: 'AS 2002',
    embedId: 'adult-swim-2002_202110',
    thumb: 'https://' + 'archive.org/services/img/adult-swim-2002_202110'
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

document.getElementById('btn-refetch-art').onclick = async () => {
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

async function renderChannels() {
  const grid = document.getElementById('channel-grid');
  const prompt = document.getElementById('osd-prompt');
  grid.innerHTML = '';

  if (currentMode === 'TV') {
    prompt.textContent = `> 90S / 2000S RETRO TV BROADCASTS (${RETRO_TV_CHANNELS.length} CHANNELS):`;
    RETRO_TV_CHANNELS.forEach((ch, idx) => {
      const chNum = String(idx + 1).padStart(2, '0');
      const card = document.createElement('div');
      card.className = 'channel-card';
      card.innerHTML = `
        <div class="ch-number">CH ${chNum}</div>
        <div class="art-box"><img src="${ch.thumb}" onerror="this.style.display='none'"></div>
        <div class="ch-title">${ch.name}</div>
        <div class="ch-sys">[${ch.tag}]</div>
      `;
      card.onclick = () => launchTVStream(ch, chNum);
      grid.appendChild(card);
    });
    return;
  }

  const games = await getAllGames();
  if (games.length === 0) {
    prompt.textContent = '> NO SIGNAL — PRESS [+ LOAD ROMS] TO ADD GAMES';
    return;
  }

  prompt.textContent = `> SELECT CHANNEL (${games.length} TUNED):`;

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
}

function showChannelMenu() {
  hideAllViews();
  document.getElementById('library-view').style.display = 'block';
  document.getElementById('osd-channel').textContent = currentMode === 'TV' ? 'ANTENNA-TV' : 'VIDEO-1';
  document.getElementById('status-left').textContent = 'GUIDE ► SELECT A CHANNEL';
  renderChannels();
}

async function showStaticSurf() {
  hideAllViews();
  staticCanvas.classList.add('bright-static');
  document.getElementById('surf-view').style.display = 'flex';
  await updateSurfChannel(0);
}

async function updateSurfChannel(delta) {
  const list = currentMode === 'TV' ? RETRO_TV_CHANNELS : await getAllGames();
  if (list.length === 0) {
    document.getElementById('surf-ch-num').textContent = 'CH --';
    document.getElementById('surf-title').textContent = 'NO CHANNELS TUNED';
    document.getElementById('surf-art').innerHTML = '';
    return;
  }

  surfIndex = (surfIndex + delta + list.length) % list.length;
  const item = list[surfIndex];
  const chNum = String(surfIndex + 1).padStart(2, '0');

  document.getElementById('osd-channel').textContent = `CH ${chNum}`;
  document.getElementById('surf-ch-num').textContent = `CH ${chNum}`;

  if (currentMode === 'TV') {
    document.getElementById('surf-title').textContent = item.name;
    document.getElementById('surf-art').innerHTML = `<img src="${item.thumb}" onerror="this.style.display='none'">`;
  } else {
    document.getElementById('surf-title').textContent = cleanTitle(item.name);
    document.getElementById('surf-art').innerHTML = item.boxArt
      ? `<img src="${item.boxArt}">`
      : `<div class="no-signal">[${item.core.toUpperCase()}]</div>`;
  }
}

function launchTVStream(ch, chNum = '01') {
  hideAllViews();
  document.getElementById('player-view').style.display = 'flex';
  document.getElementById('osd-channel').textContent = `CH ${chNum} • ${ch.tag}`;
  document.getElementById('status-left').textContent = `ON AIR ► ${ch.name}`;

  const embedUrl = 'https://' + 'archive.org/embed/' + ch.embedId + '?autoplay=1';
  document.getElementById('player-frame').innerHTML = `
    <iframe src="${embedUrl}" allowfullscreen></iframe>
  `;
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
  surfIndex = 0;
  showChannelMenu();
};

document.getElementById('btn-surf').onclick = showStaticSurf;
document.getElementById('btn-channels').onclick = showChannelMenu;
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
  if (e.key === 'Escape') showChannelMenu();
  if (document.getElementById('surf-view').style.display === 'flex') {
    if (e.key === 'ArrowUp') updateSurfChannel(-1);
    if (e.key === 'ArrowDown') updateSurfChannel(1);
    if (e.key === 'Enter') {
      const list = currentMode === 'TV' ? RETRO_TV_CHANNELS : await getAllGames();
      if (list[surfIndex]) {
        const chNum = String(surfIndex + 1).padStart(2, '0');
        currentMode === 'TV' ? launchTVStream(list[surfIndex], chNum) : launchChannel(list[surfIndex], chNum);
      }
    }
  }
});

let lastPadMove = 0;
function pollGamepad() {
  if (document.getElementById('surf-view').style.display === 'flex') {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    const now = Date.now();
    if (pad && now - lastPadMove > 220) {
      const up = (pad.buttons[12] && pad.buttons[12].pressed) || pad.axes[1] < -0.5;
      const down = (pad.buttons[13] && pad.buttons[13].pressed) || pad.axes[1] > 0.5;
      const launch = (pad.buttons[0] && pad.buttons[0].pressed) || (pad.buttons[9] && pad.buttons[9].pressed);
      if (up) { updateSurfChannel(-1); lastPadMove = now; }
      if (down) { updateSurfChannel(1); lastPadMove = now; }
      if (launch) {
        lastPadMove = now;
        (async () => {
          const list = currentMode === 'TV' ? RETRO_TV_CHANNELS : await getAllGames();
          if (list[surfIndex]) {
            const chNum = String(surfIndex + 1).padStart(2, '0');
            currentMode === 'TV' ? launchTVStream(list[surfIndex], chNum) : launchChannel(list[surfIndex], chNum);
          }
        })();
      }
    }
  }
  requestAnimationFrame(pollGamepad);
}
pollGamepad();

showChannelMenu();
