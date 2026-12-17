const staticCanvas = document.getElementById('tv-static');
const sCtx = staticCanvas.getContext('2d');

function resizeStatic() {
  staticCanvas.width = 320;
  staticCanvas.height = 240;
}
resizeStatic();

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
    .trim();
}

async function fetchBoxArt(fileName, core) {
  const repo = LIBRETRO_SYSTEMS[core] || LIBRETRO_SYSTEMS.snes;
  const baseName = cleanTitle(fileName);
  const safeName = baseName.replace(/[&*/:`<>?\\|]/g, '_');
  const thumbHost = 'thumbnails.' + 'libretro.com';
  const thumbBase = 'https://' + thumbHost + '/' + repo + '/Named_Boxarts/';

  const candidates = [
    thumbBase + encodeURIComponent(safeName) + '.png',
    thumbBase + encodeURIComponent(safeName + ' (USA)') + '.png',
    thumbBase + encodeURIComponent(safeName + ' (World)') + '.png'
  ];

  for (const url of candidates) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        return await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.readAsDataURL(blob);
        });
      }
    } catch (e) {}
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

async function renderChannels() {
  const games = await getAllGames();
  const grid = document.getElementById('channel-grid');
  const prompt = document.getElementById('osd-prompt');
  grid.innerHTML = '';

  if (games.length === 0) {
    prompt.textContent = '> NO SIGNAL — PRESS [+ LOAD ROMS] TO ADD GAMES';
    return;
  }

  prompt.textContent = `> SELECT CHANNEL (${games.length} TUNED):`;

  games.forEach((game, index) => {
    const chNum = String(index + 1).padStart(2, '0');
    const card = document.createElement('div');
    card.className = 'channel-card';

    const delBtn = document.createElement('button');
    delBtn.className = 'del-ch';
    delBtn.textContent = 'DEL';
    delBtn.onclick = async (e) => {
      e.stopPropagation();
      await deleteGame(game.name);
      renderChannels();
    };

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
    sys.textContent = `[${game.core.toUpperCase()}]`;

    card.append(delBtn, chLabel, artBox, title, sys);
    card.onclick = () => launchChannel(game, chNum);
    grid.appendChild(card);
  });
}
function showChannelMenu() {
  const frame = document.getElementById('player-frame');
  frame.innerHTML = '';
  document.getElementById('player-view').style.display = 'none';
  document.getElementById('library-view').style.display = 'block';
  document.getElementById('osd-channel').textContent = 'VIDEO-1';
  document.getElementById('status-left').textContent = 'MENU ► SELECT A CHANNEL';
}

function launchChannel(gameObj, chNum = '01') {
  activeGame = gameObj;
  const forced = document.getElementById('core-select').value;
  const coreToUse = (forced !== 'auto') ? forced : (gameObj.core === 'gbc' ? 'gb' : gameObj.core);
  const selectedShader = document.getElementById('shader-select').value;

  const romBlob = new Blob([gameObj.data]);
  const romUrl = URL.createObjectURL(romBlob);
  const biosUrl = biosFile ? URL.createObjectURL(biosFile) : '';
  const cdnHost = 'cdn.' + 'emulatorjs.org';
  const cdnBase = 'https://' + cdnHost + '/stable/data/';

  document.getElementById('library-view').style.display = 'none';
  document.getElementById('player-view').style.display = 'flex';
  document.getElementById('osd-channel').textContent = `CH ${chNum} • ${coreToUse.toUpperCase()}`;
  document.getElementById('status-left').textContent = `PLAY ► ${cleanTitle(gameObj.name)}`;

  const frame = document.getElementById('player-frame');
  frame.innerHTML = '';

  const iframe = document.createElement('iframe');
  frame.appendChild(iframe);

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
        window.EJS_pathtodata = '${cdnBase}';
        window.EJS_defaultOptions = {
          'shader': '${selectedShader}'
        };
      <\/script>
      <script src="${cdnBase}loader.js"><\/script>
    </body>
    </html>
  `);
  doc.close();
}

document.getElementById('btn-add-roms').onclick = () => document.getElementById('rom-input').click();
document.getElementById('btn-bios').onclick = () => document.getElementById('bios-input').click();
document.getElementById('btn-channels').onclick = showChannelMenu;

document.getElementById('rom-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files);
  if (!files.length) return;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const core = detectCore(file.name);
    document.getElementById('status-left').textContent = `TUNING (${i + 1}/${files.length}): ${file.name}...`;

    const arrayBuffer = await file.arrayBuffer();
    const boxArt = await fetchBoxArt(file.name, core);

    await saveGame({
      name: file.name,
      core: core,
      data: arrayBuffer,
      boxArt: boxArt
    });
  }

  document.getElementById('status-left').textContent = `ADDED ${files.length} CHANNEL(S)`;
  showChannelMenu();
  renderChannels();
  e.target.value = '';
});

document.getElementById('bios-input').addEventListener('change', (e) => {
  biosFile = e.target.files[0] || null;
  if (biosFile) {
    document.getElementById('status-left').textContent = `BIOS LOADED: ${biosFile.name}`;
  }
});

document.getElementById('shader-select').addEventListener('change', () => {
  if (activeGame && document.getElementById('player-view').style.display === 'flex') {
    launchChannel(activeGame);
  }
});

document.getElementById('btn-backup').onclick = () => {
  if (!activeGame) {
    document.getElementById('status-left').textContent = 'START A GAME FIRST TO BACKUP .SAV';
    return;
  }
  const req = indexedDB.open('EmulatorJS-saves');
  req.onsuccess = (event) => {
    const db = event.target.result;
    if (!db.objectStoreNames.contains('saves')) {
      document.getElementById('status-left').textContent = 'NO IN-GAME SAVE FOUND YET';
      return;
    }
    const tx = db.transaction('saves', 'readonly');
    const store = tx.objectStore('saves');
    const getAll = store.getAll();
    const getKeys = store.getAllKeys();

    getAll.onsuccess = () => {
      getKeys.onsuccess = () => {
        const idx = getKeys.result.findIndex(k => k.includes(activeGame.name));
        if (idx === -1 || !getAll.result[idx]) {
          document.getElementById('status-left').textContent = 'SAVE INSIDE THE GAME FIRST';
          return;
        }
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

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') showChannelMenu();
});

renderChannels();

