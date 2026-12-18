const staticCanvas = document.getElementById('tv-static');
const sCtx = staticCanvas.getContext('2d');
staticCanvas.width = 240;
staticCanvas.height = 180;

let staticAnimActive = true;

function drawStatic() {
  if (!staticAnimActive) {
    requestAnimationFrame(drawStatic);
    return;
  }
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

function triggerZap() {
  staticAnimActive = true;
  staticCanvas.classList.add('zap-snow');
  if (staticSoundEnabled) {
    initStaticAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    staticGain.gain.setTargetAtTime(0.09, audioCtx.currentTime, 0.01);
  }
  setTimeout(() => {
    if (document.getElementById('surf-stage').style.display !== 'flex') {
      staticCanvas.classList.remove('zap-snow');
      if (staticGain && audioCtx) staticGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
    }
  }, 340);
}
const TV_CHANNELS = [
  { num: '01', name: 'TOONAMI', cat: 'ACTION', query: 'title:(Toonami) AND (Midnight Run OR Moltar OR Tom OR commercials)' },
  { num: '02', name: 'CARTOON NETWORK', cat: 'TOONS', query: 'title:("Cartoon Network") AND (commercials OR bumpers) AND (1998 OR 1999 OR 2000 OR 2001)' },
  { num: '03', name: 'ADULT SWIM', cat: 'ACTION', query: 'title:("Adult Swim") AND (bumps OR commercials OR 2001 OR 2002 OR 2003)' },
  { num: '04', name: 'THE WEATHER CHANNEL', cat: 'ADS', query: 'title:("Weather Channel") AND (1998 OR 1999 OR 2000 OR 2001) NOT Australia' },
  { num: '05', name: 'NICKELODEON', cat: 'TOONS', query: 'title:(Nickelodeon) AND (commercials OR bumpers OR SNICK) AND (1997 OR 1998 OR 1999)' },
  { num: '06', name: 'MTV 90S/2000S', cat: 'MUSIC', query: 'title:(MTV) AND (TRL OR commercials OR broadcast) AND (1998 OR 1999 OR 2000)' },
  { num: '07', name: 'FOX KIDS', cat: 'TOONS', query: 'title:("Fox Kids") AND (commercials OR promos) AND (1997 OR 1998 OR 1999)' },
  { num: '08', name: 'KIDS WB', cat: 'TOONS', query: 'title:("Kids WB") AND (commercials OR bumpers) AND (1999 OR 2000 OR 2001)' },
  { num: '09', name: 'DISNEY CHANNEL', cat: 'TOONS', query: 'title:("Disney Channel") AND (Zoog OR bumpers OR commercials) AND (1999 OR 2000)' },
  { num: '10', name: 'G4 / TECHTV', cat: 'ADS', query: 'title:(TechTV OR G4TV) AND (X-Play OR Screensavers OR broadcast)' },
  { num: '11', name: 'COMEDY CENTRAL', cat: 'ADS', query: 'title:("Comedy Central") AND (commercials OR promos) AND (1998 OR 1999 OR 2000)' },
  { num: '12', name: 'SCI-FI CHANNEL', cat: 'ACTION', query: 'title:("Sci-Fi Channel") AND (bumpers OR promos) AND (1998 OR 1999 OR 2000)' },
  { num: '13', name: 'VH1', cat: 'MUSIC', query: 'title:(VH1) AND ("Pop Up Video" OR commercials) AND (1999 OR 2000)' },
  { num: '14', name: 'ESPN SPORTSCENTER', cat: 'ADS', query: '(ESPN OR SportsCenter) AND (1998 OR 1999 OR 2000 OR highlights OR commercials)' },
  { num: '15', name: '90S GAME PROMOS', cat: 'ADS', query: '(Nintendo OR PlayStation OR Sega OR E3) AND (commercials OR VHS OR promo) AND (1998 OR 1999 OR 2000)' },
  { num: '16', name: '90S/00S TV ADS', cat: 'ADS', query: 'title:(commercials) AND (1998 OR 1999 OR 2000) AND VHS' },
  { num: '17', name: '4KIDS TV', cat: '4KIDS', query: '("4Kids TV" OR "Fox Box") AND (promos OR bumpers OR commercials) AND (2002 OR 2003 OR 2004 OR 2005 OR 2006)' }


let biosFile = null;
let activeGame = null;
let currentMode = 'GAME';
let currentCat = 'ALL';
let tvIndex = 0;
let surfIndex = 0;
let editingGame = null;
let activeTVVideo = null;
let tuneTicket = 0;
const liveArchiveCache = {};
const playedClips = new Set();
let gameIndex = 0;
const BLOCK_FILTER = /latino|español|australia|ytp|poop|goanimate|vyond|caillou|parody|200[7-9]|201\d|202\d/i;
const getDaypart = () => { const h = new Date().getHours(); return h >= 6 && h < 12 ? ['MORNING', 'morning'] : h >= 12 && h < 20 ? ['AFTERNOON', 'afternoon'] : ['LATE NIGHT', 'midnight']; };
const tickClock = () => { const el = document.getElementById('osd-clock'); if (el) el.textContent = `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • ${getDaypart()[0]}`; };
setInterval(tickClock, 1000); tickClock();

function getFilteredTVChannels() {
  if (currentCat === 'ALL') return TV_CHANNELS;
  return TV_CHANNELS.filter(c => c.cat === currentCat);
}

function renderKeypad() {
  const pad = document.getElementById('tv-keypad');
  pad.innerHTML = '';
  const list = getFilteredTVChannels();
  list.forEach((ch, idx) => {
    const btn = document.createElement('button');
    btn.className = 'key-btn' + (currentMode === 'TV' && idx === tvIndex ? ' active' : '');
    btn.textContent = ch.num;
    btn.title = ch.name;
    btn.onclick = () => {
      switchMode('TV');
      tuneTV(idx);
    };
    pad.appendChild(btn);
  });
}
function stopActiveTV() {
  if (activeTVVideo) {
    try {
      activeTVVideo.pause();
      activeTVVideo.muted = true;
      activeTVVideo.removeAttribute('src');
      activeTVVideo.load();
      activeTVVideo.remove();
    } catch (e) {}
    activeTVVideo = null;
  }
}

async function resolveChannelStream(ch) {
  if (liveArchiveCache[ch.num] && liveArchiveCache[ch.num].length > 0) {
    return liveArchiveCache[ch.num];
  }
  const archiveHost = 'archive.' + 'org';
  const q = `(${ch.query}) AND year:[1995 TO 2006] AND (${getDaypart()[1]} OR commercials) AND mediatype:movies AND (language:eng OR language:English) NOT language:spa NOT language:Spanish`;


  try {
    const res = await fetch(searchUrl);
    const data = await res.json();
    const docs = (data.response && data.response.docs) || [];
    const validStreams = [];

    for (const doc of docs.slice(0, 4)) {
         if (BLOCK_FILTER.test(doc.title || '')) continue;
      const metaRes = await fetch('https://' + archiveHost + '/metadata/' + doc.identifier + '/files');
      const meta = await metaRes.json();
      const mp4s = (meta.result || []).filter(f => f.name && f.name.endsWith('.mp4') && !f.name.includes('_512kb'));
      mp4s.sort((a, b) => (Number(a.size) || 0) - (Number(b.size) || 0));
      const pickedFile = mp4s.find(f => Number(f.size) > 2000000) || mp4s.at(0);
      if (pickedFile) {
        validStreams.push({
          title: doc.title || ch.name,
          url: 'https://' + archiveHost + '/download/' + doc.identifier + '/' + encodeURIComponent(pickedFile.name)
        });
      }
      if (validStreams.length >= 2) break;
    }

    if (validStreams.length > 0) {
      liveArchiveCache[ch.num] = validStreams;
      return validStreams;
    }
  } catch (e) {}

  return [];
}

async function tuneTV(index) {
  const list = getFilteredTVChannels();
  if (!list.length) return;
  tvIndex = (index + list.length) % list.length;
  const ch = list.at(tvIndex);
  const myTicket = ++tuneTicket;

  hideStages();
  triggerZap();
  renderKeypad();

  const stage = document.getElementById('tv-stage');
  stage.style.display = 'block';

  document.getElementById('osd-ch').textContent = `CH ${ch.num}`;
  document.getElementById('osd-sub').textContent = ch.name;
  document.getElementById('status-bar').textContent = `TUNING ► CH ${ch.num} ${ch.name}...`;

  const streams = await resolveChannelStream(ch);
  if (myTicket !== tuneTicket || currentMode !== 'TV') return;

  if (!streams.length) {
    document.getElementById('status-bar').textContent = `WEAK SIGNAL ON CH ${ch.num}`;
    return;
  }

    let unplayed = streams.filter(s => !playedClips.has(s.url));
  if (!unplayed.length) { streams.forEach(s => playedClips.delete(s.url)); unplayed = streams; }
  const slot = unplayed[Math.floor(Math.random() * unplayed.length)];
  playedClips.add(slot.url);
  document.getElementById('status-bar').textContent = `ON AIR ► CH ${ch.num} ${ch.name}`;

  stopActiveTV();
  const video = document.createElement('video');
  activeTVVideo = video;
  video.src = slot.url;
  video.autoplay = true;
  video.loop = false;
  video.playsInline = true;
  video.preload = 'auto';
  video.style.cssText = 'width:100%;height:100%;object-fit:cover;background:#000;pointer-events:none;';

  video.addEventListener('loadedmetadata', () => {
    if (myTicket !== tuneTicket) return;
    if (video.duration && isFinite(video.duration) && video.duration > 30) {
            video.currentTime = Math.random() * (video.duration * 0.75);
    }
    video.play().catch(() => {
      video.muted = true;
      video.play();
    });
    staticAnimActive = false;
  });

     video.addEventListener('ended', () => {
      if (myTicket === tuneTicket && currentMode === 'TV') tuneTV(tvIndex);
    });


  stage.appendChild(video);

  const nextCh = list.at((tvIndex + 1) % list.length);
  if (nextCh && !liveArchiveCache[nextCh.num]) {
    resolveChannelStream(nextCh);
  }
}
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
return 'snes';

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
    const req = indexedDB.open('Trinitronix_KV90', 1);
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
  editingGame.boxArt = document.getElementById('modal-art-url').value.trim() || null;
  editingGame.cheats = document.getElementById('modal-cheats').value;
  await saveGame(editingGame);
  document.getElementById('game-modal').style.display = 'none';
  renderGuide();
  launchGame(editingGame);
};

async function renderGuide() {
  const grid = document.getElementById('channel-grid');
  const count = document.getElementById('guide-count');
  grid.innerHTML = '';

  const games = await getAllGames();
  count.textContent = `${games.length} TUNED`;

  games.forEach((game, idx) => {
    const chNum = String(idx + 1).padStart(2, '0');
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
      art.innerHTML = `<div class="no-art">[${game.core.toUpperCase()}]</div>`;
    }

    const title = document.createElement('div');
    title.className = 'ch-title';
    title.textContent = cleanTitle(game.name);

    const sys = document.createElement('div');
    sys.className = 'ch-sys';
    sys.textContent = `[${(game.customCore && game.customCore !== 'auto' ? game.customCore : game.core).toUpperCase()}]`;

    card.append(btns, num, art, title, sys);
    card.onclick = () => launchGame(game, chNum);
    grid.appendChild(card);
  });
}

function hideStages() {
  stopActiveTV();
  staticAnimActive = true;
  document.getElementById('guide-stage').style.display = 'none';
  document.getElementById('surf-stage').style.display = 'none';
  document.getElementById('game-stage').style.display = 'none';
  document.getElementById('game-stage').innerHTML = '';
  document.getElementById('tv-stage').style.display = 'none';
  document.getElementById('tv-stage').innerHTML = '';
  staticCanvas.classList.remove('zap-snow');
  setStaticSound(false);
}

function switchMode(mode) {
  currentMode = mode;
  document.getElementById('btn-mode-game').classList.toggle('active', mode === 'GAME');
  document.getElementById('btn-mode-tv').classList.toggle('active', mode === 'TV');
  renderKeypad();
  if (mode === 'TV') {
    tuneTV(tvIndex);
  } else {
    showGuide();
  }
}

function showGuide() {
  hideStages();
  document.getElementById('guide-stage').style.display = 'flex';
  document.getElementById('osd-ch').textContent = 'VIDEO-1';
  document.getElementById('osd-sub').textContent = 'CARTRIDGE DECK';
  document.getElementById('status-bar').textContent = 'GAME DECK ► SELECT CARTRIDGE';
  renderGuide();
}

async function showSurf() {
  hideStages();
  staticCanvas.classList.add('zap-snow');
  setStaticSound(true);
  document.getElementById('surf-stage').style.display = 'flex';
  await updateSurf(0);
}

async function updateSurf(delta) {
  const list = currentMode === 'TV' ? getFilteredTVChannels() : await getAllGames();
  if (!list.length) {
    document.getElementById('surf-num').textContent = 'CH --';
    document.getElementById('surf-name').textContent = 'NO CHANNELS TUNED';
    return;
  }
  surfIndex = (surfIndex + delta + list.length) % list.length;
  const item = list.at(surfIndex);
  if (currentMode === 'TV') {
    document.getElementById('osd-ch').textContent = `CH ${item.num}`;
    document.getElementById('surf-num').textContent = `CH ${item.num}`;
    document.getElementById('surf-name').textContent = item.name;
  } else {
    const chNum = String(surfIndex + 1).padStart(2, '0');
    document.getElementById('osd-ch').textContent = `CH ${chNum}`;
    document.getElementById('surf-num').textContent = `CH ${chNum}`;
    document.getElementById('surf-name').textContent = cleanTitle(item.name);
  }
}

function launchGame(gameObj, chNum = '01') {
  activeGame = gameObj;
  hideStages();
  triggerZap();

  setTimeout(() => {
    if (document.getElementById('game-stage').style.display === 'block') {
      staticAnimActive = false;
    }
  }, 360);

  const globalCore = document.getElementById('core-select').value;
  let core = gameObj.core === 'gbc' ? 'gb' : gameObj.core;
  if (gameObj.customCore && gameObj.customCore !== 'auto') core = gameObj.customCore;
  if (globalCore !== 'auto') core = globalCore;

  const shader = document.getElementById('shader-select').value;
  const cheats = (gameObj.cheats || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const p = l.split(':');
    return p.length > 1 ? { desc: p.at(0).trim(), code: p.at(1).trim(), checked: true } : { desc: 'Cheat', code: p.at(0).trim(), checked: true };
  });

  const romUrl = URL.createObjectURL(new Blob([gameObj.data]));
  const biosUrl = biosFile ? URL.createObjectURL(biosFile) : '';
  const cdnBase = 'https://' + 'cdn.' + 'emulatorjs.org/stable/data/';

  const stage = document.getElementById('game-stage');
  stage.style.display = 'block';
  document.getElementById('osd-ch').textContent = `CH ${chNum}`;
  document.getElementById('osd-sub').textContent = cleanTitle(gameObj.name);
  document.getElementById('status-bar').textContent = `PLAYING ► ${cleanTitle(gameObj.name)}`;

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
document.getElementById('btn-mode-game').onclick = () => switchMode('GAME');
document.getElementById('btn-mode-tv').onclick = () => switchMode('TV');

async function stepChannel(dir) {
  if (currentMode === 'TV') return tuneTV(tvIndex + dir);
  if (document.getElementById('surf-stage').style.display === 'flex') return updateSurf(dir);
  const games = await getAllGames();
  if (!games.length) return;
  gameIndex = (gameIndex + dir + games.length) % games.length;
  launchGame(games[gameIndex], String(gameIndex + 1).padStart(2, '0'));
}
document.getElementById('btn-ch-up').onclick = () => stepChannel(1);
document.getElementById('btn-ch-down').onclick = () => stepChannel(-1);


document.querySelectorAll('.pill-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentCat = btn.dataset.cat;
    tvIndex = 0;
    renderKeypad();
    if (currentMode === 'TV') tuneTV(0);
  };
});

document.getElementById('btn-guide').onclick = () => switchMode('GAME');
document.getElementById('btn-surf').onclick = showSurf;

document.getElementById('btn-sfx').onclick = () => {
  staticSoundEnabled = !staticSoundEnabled;
  document.getElementById('btn-sfx').textContent = `STATIC: ${staticSoundEnabled ? 'ON' : 'OFF'}`;
  if (document.getElementById('surf-stage').style.display === 'flex') setStaticSound(staticSoundEnabled);
};

document.getElementById('btn-load').onclick = () => document.getElementById('rom-input').click();
document.getElementById('btn-bios').onclick = () => document.getElementById('bios-input').click();

document.getElementById('rom-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files);
  if (!files.length) return;
  for (const file of files) {
    const core = detectCore(file.name);
    document.getElementById('status-bar').textContent = `LOADING: ${file.name}...`;
    const data = await file.arrayBuffer();
    const boxArt = await fetchBoxArt(file.name, core);
    await saveGame({ name: file.name, core: core, data: data, boxArt: boxArt });
  }
  switchMode('GAME');
  e.target.value = '';
});

document.getElementById('bios-input').addEventListener('change', (e) => {
  biosFile = e.target.files.at(0) || null;
  if (biosFile) document.getElementById('status-bar').textContent = `BIOS: ${biosFile.name}`;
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
  if (e.key === 'Escape') switchMode('GAME');
  if (document.getElementById('surf-stage').style.display === 'flex') {
    if (e.key === 'ArrowUp') updateSurf(1);
    if (e.key === 'ArrowDown') updateSurf(-1);
    if (e.key === 'Enter') {
      if (currentMode === 'TV') tuneTV(surfIndex);
      else {
        const list = await getAllGames();
        if (list.at(surfIndex)) launchGame(list.at(surfIndex), String(surfIndex + 1).padStart(2, '0'));
      }
    }
    return;
  }
  if (currentMode === 'TV') {
    if (e.key === 'ArrowUp') tuneTV(tvIndex + 1);
    if (e.key === 'ArrowDown') tuneTV(tvIndex - 1);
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
        if (up) { updateSurf(1); lastPad = now; }
        if (down) { updateSurf(-1); lastPad = now; }
        if (ok) {
          lastPad = now;
          if (isTV) tuneTV(surfIndex);
          else getAllGames().then(l => { if (l.at(surfIndex)) launchGame(l.at(surfIndex), String(surfIndex + 1).padStart(2, '0')); });
        }
      } else if (isTV) {
        if (up) { tuneTV(tvIndex + 1); lastPad = now; }
        if (down) { tuneTV(tvIndex - 1); lastPad = now; }
      }
    }
  }
  requestAnimationFrame(pollGamepad);
}
pollGamepad();

renderKeypad();
showGuide();
