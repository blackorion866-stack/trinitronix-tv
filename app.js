/* =========================================================
   TRINITRONIX KV-90XBR // Core TV Tuner & Emulator Engine
   ========================================================= */

let currentMode = 'GAME';
let currentCat = 'ALL';
let tvIndex = 0;
let gameIndex = 0;
let staticEnabled = true;
let isStaticSurfing = false;
let tuneTicket = 0;
let activeGame = null;
let biosMap = {};

const LIBRETRO_REPOS = {
  gb: 'Nintendo_-_Game_Boy',
  gbc: 'Nintendo_-_Game_Boy_Color',
  gba: 'Nintendo_-_Game_Boy_Advance',
  nes: 'Nintendo_-_Nintendo_Entertainment_System',
  snes: 'Nintendo_-_Super_Nintendo_Entertainment_System',
  n64: 'Nintendo_-_Nintendo_64',
  nds: 'Nintendo_-_Nintendo_DS',
  segaGG: 'Sega_-_Game_Gear',
  segaMD: 'Sega_-_Mega_Drive_-_Genesis',
  sega32x: 'Sega_-_32X',
  psx: 'Sony_-_PlayStation',
  segaSaturn: 'Sega_-_Saturn'
};

const CORE_LABELS = {
  gb: 'GB',
  gbc: 'GBC',
  gba: 'GBA',
  nes: 'NES',
  snes: 'SNES',
  n64: 'N64',
  nds: 'NDS',
  segaGG: 'SEGAGG',
  segaMD: 'GENESIS',
  sega32x: '32X',
  psx: 'PS1',
  segaSaturn: 'SATURN'
};

const TV_CHANNELS = [
  { num: '01', name: 'TOONAMI', cat: 'TOONAMI', query: 'Toonami AND (bumpers OR promos OR commercials OR TOM OR Moltar) AND (1997 OR 1998 OR 1999 OR 2000 OR 2001 OR 2002)' },
  { num: '02', name: 'CARTOON NETWORK', cat: 'TOONS', query: '"Cartoon Network" AND (bumpers OR promos OR commercials OR Cartoon Cartoons) AND (1996 OR 1997 OR 1998 OR 1999 OR 2000 OR 2001)' },
  { num: '03', name: 'ADULT SWIM', cat: 'TOONS', query: '"Adult Swim" AND (bumpers OR promos OR commercials) AND (2001 OR 2002 OR 2003 OR 2004 OR 2005 OR 2006)' },
  { num: '04', name: 'NICKELODEON', cat: 'TOONS', query: 'Nickelodeon AND (bumpers OR promos OR commercials OR SNICK) AND (1995 OR 1996 OR 1997 OR 1998 OR 1999 OR 2000)' },
  { num: '05', name: 'DISNEY CHANNEL', cat: 'TOONS', query: '"Disney Channel" AND (bumpers OR promos OR commercials OR Zoog) AND (1997 OR 1998 OR 1999 OR 2000 OR 2001 OR 2002)' },
  { num: '06', name: 'KIDS WB', cat: 'TOONS', query: '"Kids WB" AND (bumpers OR promos OR commercials) AND (1996 OR 1997 OR 1998 OR 1999 OR 2000 OR 2001)' },
  { num: '07', name: 'FOX KIDS', cat: 'TOONS', query: '"Fox Kids" AND (bumpers OR promos OR commercials) AND (1995 OR 1996 OR 1997 OR 1998 OR 1999 OR 2000)' },
  { num: '08', name: 'MTV 90S', cat: 'MTV', query: 'MTV AND (commercials OR bumpers OR TRL OR "120 Minutes") AND (1995 OR 1996 OR 1997 OR 1998 OR 1999 OR 2000)' },
  { num: '09', name: 'VH1 RETRO', cat: 'MTV', query: 'VH1 AND (commercials OR bumpers OR "Pop Up Video") AND (1996 OR 1997 OR 1998 OR 1999 OR 2000)' },
  { num: '10', name: 'COMEDY CENTRAL', cat: 'MTV', query: '"Comedy Central" AND (bumpers OR promos OR commercials) AND (1996 OR 1997 OR 1998 OR 1999 OR 2000 OR 2001)' },
  { num: '11', name: 'SCI-FI CHANNEL', cat: 'MTV', query: '("Sci-Fi Channel" OR "Sci Fi Channel") AND (bumpers OR promos OR commercials) AND (1995 OR 1996 OR 1997 OR 1998 OR 1999 OR 2000)' },
  { num: '12', name: 'WEATHER CHANNEL', cat: 'ADS', query: '("Weather Channel" OR "Local on the 8s") AND (1995 OR 1996 OR 1997 OR 1998 OR 1999 OR 2000)' },
  { num: '13', name: 'TECHTV / G4', cat: 'ADS', query: '(TechTV OR ZDTV OR G4TV) AND (bumpers OR promos OR commercials) AND (1998 OR 1999 OR 2000 OR 2001 OR 2002 OR 2003)' },
  { num: '14', name: 'ESPN SPORTSCENTER', cat: 'ADS', query: '(ESPN OR "SportsCenter" OR "This is SportsCenter") AND (commercial OR promo OR broadcast OR 1998 OR 1999 OR 2000)' },
  { num: '15', name: '90S GAME PROMOS', cat: 'ADS', query: '(Nintendo OR PlayStation OR Sega OR E3) AND (commercials OR VHS OR promo) AND (1998 OR 1999 OR 2000)' },
  { num: '16', name: '90S/00S TV ADS', cat: 'ADS', query: 'title:(commercials) AND (1998 OR 1999 OR 2000) AND VHS' },
  { num: '17', name: '4KIDS TV', cat: '4KIDS', query: '("4Kids TV" OR "Fox Box") AND (promos OR bumpers OR commercials) AND (2002 OR 2003 OR 2004 OR 2005 OR 2006)' }
];

const liveArchiveCache = {};
const BLOCK_FILTER = /latino|español|castellano|australia|ytp|poop|goanimate|vyond|caillou|parody|200[7-9]|201\d|202\d/i;

function getDaypart() {
  const h = new Date().getHours();
  const day = new Date().getDay();
  if (h >= 6 && h < 12) {
    return day === 6
      ? { label: 'SATURDAY MORNING', tag: 'Saturday OR morning' }
      : { label: 'MORNING', tag: 'morning OR breakfast' };
  }
  if (h >= 12 && h < 20) {
    return { label: 'AFTERNOON', tag: 'afternoon OR bumpers' };
  }
  return { label: 'LATE NIGHT', tag: 'midnight OR late night' };
}

function tickClock() {
  const el = document.getElementById('osd-clock');
  if (!el) return;
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  el.textContent = `${timeStr} • ${getDaypart().label}`;
}

setInterval(tickClock, 1000);
tickClock();

setInterval(() => {
  const c = document.getElementById('static-canvas');
  if (!c || (!isStaticSurfing && !c.classList.contains('active'))) return;
  const ctx = c.getContext('2d');
  c.width = 160;
  c.height = 120;
  const img = ctx.createImageData(160, 120);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}, 55);
/* =========================================================
   Fast Parallel Broadcast Resolver & Live Cable Tuner
   ========================================================= */

function setStatus(msg) {
  const el = document.getElementById('status-bar');
  if (el) el.textContent = msg;
}

function setOSD(ch, sub) {
  const chEl = document.getElementById('osd-ch');
  const subEl = document.getElementById('osd-sub');
  if (chEl) chEl.textContent = ch;
  if (subEl) subEl.textContent = sub;
}

function flashStatic(ms = 320) {
  const c = document.getElementById('static-canvas');
  if (!c || !staticEnabled) return;
  c.classList.add('active');
  setTimeout(() => {
    if (!isStaticSurfing) c.classList.remove('active');
  }, ms);
}

function stopStaticSurf() {
  isStaticSurfing = false;
  const btn = document.getElementById('btn-static-surf');
  if (btn) btn.classList.remove('active');
  const c = document.getElementById('static-canvas');
  if (c) c.classList.remove('active');
}

function getFilteredChannels() {
  if (currentCat === 'ALL') return TV_CHANNELS;
  return TV_CHANNELS.filter(ch => ch.cat === currentCat);
}

async function fetchArchiveList(queryStr, archiveHost) {
  const url = `https://${archiveHost}/advancedsearch.php?q=${encodeURIComponent(queryStr)}&fl[]=identifier,title,year&sort[]=downloads+desc&rows=20&output=json`;
  const res = await fetch(url);
  const data = await res.json();
  return (data.response && data.response.docs) || [];
}

async function resolveChannelStream(ch) {
  if (liveArchiveCache[ch.num] && liveArchiveCache[ch.num].length > 0) {
    return liveArchiveCache[ch.num];
  }

  const archiveHost = 'archive.' + 'org';
  const dayTag = getDaypart().tag;
  const baseFilter = `year:[1995 TO 2006] AND mediatype:movies AND (language:eng OR language:English) NOT language:spa NOT language:Spanish`;

  try {
    let docs = await fetchArchiveList(`(${ch.query}) AND (${dayTag} OR commercials) AND ${baseFilter}`, archiveHost);
    if (docs.length < 3) {
      docs = await fetchArchiveList(`(${ch.query}) AND ${baseFilter}`, archiveHost);
    }

    const validDocs = docs.filter(d => !BLOCK_FILTER.test(d.title || d.identifier)).slice(0, 10);

    const results = await Promise.all(
      validDocs.map(async doc => {
        try {
          const metaRes = await fetch(`https://${archiveHost}/metadata/${doc.identifier}`);
          const meta = await metaRes.json();
          const files = meta.files || [];
          const mp4 =
            files.find(f => f.name && f.name.toLowerCase().endsWith('.mp4') && !f.name.toLowerCase().includes('_512kb') && Number(f.size || 0) > 1500000) ||
            files.find(f => f.name && f.name.toLowerCase().endsWith('.mp4'));
          if (!mp4) return null;
          return {
            title: doc.title || doc.identifier,
            url: `https://${archiveHost}/download/${doc.identifier}/${encodeURIComponent(mp4.name)}`
          };
        } catch {
          return null;
        }
      })
    );

    const streams = results.filter(Boolean);
    if (streams.length > 0) {
      liveArchiveCache[ch.num] = streams;
    }
    return streams;
  } catch (err) {
    console.warn('Archive lookup failed:', err);
    return [];
  }
}

async function tuneTV(index, stepOffset = 0) {
  const list = getFilteredChannels();
  if (!list.length) return;

  stopStaticSurf();
  tvIndex = ((index % list.length) + list.length) % list.length;
  const ch = list[tvIndex];
  const myTicket = ++tuneTicket;

  renderKeypad();
  flashStatic(380);
  setOSD(`CH ${ch.num}`, `${ch.name} • TUNING...`);
  setStatus(`TUNING CH ${ch.num} ► ${ch.name}`);

  const stage = document.getElementById('tv-stage');
  stage.innerHTML = `<div style="font-size:28px;color:#39ff14;text-align:center;letter-spacing:2px;">LOCKING SIGNAL: CH ${ch.num} ${ch.name}...</div>`;

  const streams = await resolveChannelStream(ch);
  if (myTicket !== tuneTicket || currentMode !== 'TV') return;

  if (!streams.length) {
    stage.innerHTML = `<div style="font-size:28px;color:#39ff14;text-align:center;letter-spacing:2px;">WEAK SIGNAL ON CH ${ch.num} (${ch.name})<br/>PRESS CH ▲ OR ▼ TO SURF</div>`;
    setOSD(`CH ${ch.num}`, `${ch.name} • NO SIGNAL`);
    setStatus(`NO SIGNAL ► CH ${ch.num} ${ch.name}`);
    return;
  }

  /* Synchronized global live broadcast schedule across all devices */
  const epochSec = Math.floor(Date.now() / 1000);
  const blockNumber = Math.floor(epochSec / 900) + stepOffset;
  const chSeed = parseInt(ch.num, 10) * 7;
  const slotIndex = (((blockNumber + chSeed) % streams.length) + streams.length) % streams.length;
  const slot = streams[slotIndex];

  stage.innerHTML = '';
  const video = document.createElement('video');
  video.src = slot.url;
  video.autoplay = true;
  video.playsInline = true;
  video.loop = false;
  video.controls = false;
  video.className = 'tv-video';

  video.addEventListener('loadedmetadata', () => {
    if (myTicket !== tuneTicket) return;
    if (video.duration && isFinite(video.duration) && video.duration > 15) {
      const liveElapsed = epochSec % 900;
      video.currentTime = liveElapsed % Math.floor(video.duration);
    }
    video.play().catch(() => {});
  });

  video.addEventListener('ended', () => {
    if (myTicket === tuneTicket && currentMode === 'TV') {
      tuneTV(tvIndex, stepOffset + 1);
    }
  });

  video.addEventListener('error', () => {
    if (myTicket === tuneTicket && currentMode === 'TV') {
      tuneTV(tvIndex, stepOffset + 1);
    }
  });

  stage.appendChild(video);
  setOSD(`CH ${ch.num}`, ch.name);
  setStatus(`ON AIR ► CH ${ch.num} ${ch.name}`);
}

function detectCore(fileName) {
  const forced = document.getElementById('select-system').value;
  if (forced && forced !== 'AUTO') return forced;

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
/* =========================================================
   Libretro Box Art Fetcher, IndexedDB & Keypad / Grid UI
   ========================================================= */

function cleanTitle(fileName) {
  return fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/\[.*?\]/g, '')
    .replace(/\s*\(\d+\)\s*$/g, '')
    .trim();
}

function testImageUrl(url) {
  return new Promise(resolve => {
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
  const safeBase = baseName.replace(/[&*/:'<>?\\|]/g, '_');
  const safeNoRegion = noRegion.replace(/[&*/:'<>?\\|]/g, '_');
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
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('games')) {
        db.createObjectStore('games', { keyPath: 'name' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveGameToDB(record) {
  const db = await openLibraryDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('games', 'readwrite');
    tx.objectStore('games').put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllGames() {
  const db = await openLibraryDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('games', 'readonly');
    const req = tx.objectStore('games').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function deleteGameFromDB(name) {
  const db = await openLibraryDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('games', 'readwrite');
    tx.objectStore('games').delete(name);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function renderKeypad() {
  const grid = document.getElementById('keypad-grid');
  if (!grid) return;
  grid.innerHTML = '';

  if (currentMode === 'TV') {
    const list = getFilteredChannels();
    list.forEach((ch, idx) => {
      const btn = document.createElement('button');
      btn.className = 'key-btn' + (idx === tvIndex ? ' active' : '');
      btn.textContent = ch.num;
      btn.title = ch.name;
      btn.onclick = () => tuneTV(idx);
      grid.appendChild(btn);
    });
  } else {
    const games = await getAllGames();
    games.forEach((game, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      const btn = document.createElement('button');
      btn.className = 'key-btn' + (activeGame && activeGame.name === game.name ? ' active' : '');
      btn.textContent = num;
      btn.title = cleanTitle(game.name);
      btn.onclick = () => {
        gameIndex = idx;
        launchGame(game, num);
      };
      grid.appendChild(btn);
    });
  }
}

async function renderGameDeck() {
  const games = await getAllGames();
  const grid = document.getElementById('cart-grid');
  const countEl = document.getElementById('deck-count');
  if (!grid) return;

  if (countEl) countEl.textContent = `${games.length} TUNED`;
  grid.innerHTML = '';

  if (!games.length) {
    grid.innerHTML = `
      <div class="empty-deck" style="grid-column:1/-1;text-align:center;margin-top:18vh;font-size:26px;color:#52b788;">
        <div>NO CARTRIDGES INSERTED</div>
        <div style="font-size:18px;color:#40916c;margin-top:6px;">CLICK [+ LOAD ROMS] OR SWITCH TO [CABLE TV]</div>
      </div>`;
    renderKeypad();
    return;
  }

  games.forEach((game, idx) => {
    const chNum = String(idx + 1).padStart(2, '0');
    const card = document.createElement('div');
    card.className = 'cart-card';
    card.innerHTML = `
      <div class="cart-ch">CH ${chNum}</div>
      <div class="cart-art">
        ${game.boxArt
          ? `<img src="${game.boxArt}" alt="${cleanTitle(game.name)}" />`
          : `<div style="font-size:22px;color:#40916c;">${CORE_LABELS[game.core] || 'ROM'}</div>`}
      </div>
      <div class="cart-name">${cleanTitle(game.name)}</div>
      <div class="cart-core">[${CORE_LABELS[game.core] || game.core.toUpperCase()}]</div>
      <button class="cart-eject" title="Eject Cartridge">EJECT</button>
    `;

    card.querySelector('.cart-eject').onclick = async e => {
      e.stopPropagation();
      await deleteGameFromDB(game.name);
      renderGameDeck();
    };

    card.onclick = () => {
      gameIndex = idx;
      launchGame(game, chNum);
    };

    grid.appendChild(card);
  });

  renderKeypad();
}

async function switchMode(mode) {
  currentMode = mode;
  tuneTicket++;
  stopStaticSurf();
  flashStatic(260);

  document.getElementById('btn-mode-game').classList.toggle('active', mode === 'GAME');
  document.getElementById('btn-mode-tv').classList.toggle('active', mode === 'TV');
  document.getElementById('surf-stage').style.display = 'none';

  const deckHeader = document.getElementById('deck-header');
  const cartGrid = document.getElementById('cart-grid');
  const emuStage = document.getElementById('emu-stage');
  const tvStage = document.getElementById('tv-stage');

  if (mode === 'TV') {
    activeGame = null;
    emuStage.innerHTML = '';
    emuStage.style.display = 'none';
    deckHeader.style.display = 'none';
    cartGrid.style.display = 'none';
    tvStage.style.display = 'flex';
    tuneTV(tvIndex);
  } else {
    tvStage.innerHTML = '';
    tvStage.style.display = 'none';
    emuStage.innerHTML = '';
    emuStage.style.display = 'none';
    deckHeader.style.display = 'flex';
    cartGrid.style.display = 'grid';
    setOSD('VIDEO-1', 'CARTRIDGE DECK');
    setStatus('GAME DECK ► SELECT CARTRIDGE');
    renderGameDeck();
  }
}
/* =========================================================
   EmulatorJS Launcher, Controls, Guide Modal & Initialization
   ========================================================= */

function launchGame(game, chNum) {
  stopStaticSurf();
  activeGame = game;
  currentMode = 'GAME';
  renderKeypad();
  flashStatic(320);

  document.getElementById('deck-header').style.display = 'none';
  document.getElementById('cart-grid').style.display = 'none';
  document.getElementById('tv-stage').style.display = 'none';
  document.getElementById('surf-stage').style.display = 'none';

  const emuStage = document.getElementById('emu-stage');
  emuStage.style.display = 'flex';
  emuStage.innerHTML = '';

  const iframe = document.createElement('iframe');
  iframe.className = 'emu-frame';
  iframe.allow = 'autoplay; gamepad; fullscreen';
  emuStage.appendChild(iframe);

  const romUrl = URL.createObjectURL(game.blob);
  const biosUrl = biosMap[game.core] ? URL.createObjectURL(biosMap[game.core]) : null;
  const cdnHost = 'cdn.' + 'jsdelivr.net';
  const cdnBase = 'https://' + cdnHost + '/gh/EmulatorJS/EmulatorJS@latest/data/';
  const crtVal = document.getElementById('select-crt').value;
  const shader = crtVal === 'SMOOTH' ? '2xbrz.glslp' : crtVal === 'SCANLINES' ? 'crt-geom.glslp' : crtVal === 'APERTURE' ? 'crt-aperture.glslp' : '';

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write('<!DOCTYPE html><html><body style="margin:0;background:#000;overflow:hidden;"><div id="game" style="width:100vw;height:100vh;"></div></body></html>');
  doc.close();

  const win = iframe.contentWindow;
  win.EJS_player = '#game';
  win.EJS_core = game.core;
  win.EJS_gameName = cleanTitle(game.name);
  win.EJS_gameUrl = romUrl;
  if (biosUrl) win.EJS_biosUrl = biosUrl;
  win.EJS_pathtodata = cdnBase;
  win.EJS_defaultOptions = { shader };

  const loader = doc.createElement('script');
  loader.src = cdnBase + 'loader.js';
  doc.body.appendChild(loader);

  setOSD(`CH ${chNum}`, `${CORE_LABELS[game.core] || 'ROM'} • ${cleanTitle(game.name)}`);
  setStatus(`PLAYING ► CH ${chNum} ${cleanTitle(game.name)}`);
}

async function stepChannel(dir) {
  if (isStaticSurfing) {
    stopStaticSurf();
    return switchMode(currentMode);
  }
  if (currentMode === 'TV') {
    return tuneTV(tvIndex + dir);
  }
  const games = await getAllGames();
  if (!games.length) return;
  gameIndex = (gameIndex + dir + games.length) % games.length;
  launchGame(games[gameIndex], String(gameIndex + 1).padStart(2, '0'));
}

function openGuide() {
  const modal = document.getElementById('guide-modal');
  const body = document.getElementById('guide-body');
  if (!modal || !body) return;

  const rows = TV_CHANNELS.map(ch =>
    `<div class="guide-row" data-num="${ch.num}" style="display:flex;justify-content:space-between;padding:6px 10px;background:#161c1a;border:1px solid #24332d;margin-bottom:5px;cursor:pointer;font-size:18px;">
      <span style="color:#39ff14;">CH ${ch.num}</span>
      <span style="color:#e0fbfc;">${ch.name}</span>
      <span style="color:#74c69d;">[${ch.cat}]</span>
    </div>`
  ).join('');

  body.innerHTML = `<div style="max-height:55vh;overflow-y:auto;">${rows}</div>`;
  body.querySelectorAll('.guide-row').forEach(row => {
    row.onclick = () => {
      const num = row.dataset.num;
      modal.style.display = 'none';
      currentCat = 'ALL';
      document.querySelectorAll('.pill-btn').forEach(b => b.classList.toggle('active', b.dataset.cat === 'ALL'));
      const idx = TV_CHANNELS.findIndex(c => c.num === num);
      if (idx >= 0) {
        tvIndex = idx;
        switchMode('TV');
      }
    };
  });

  modal.style.display = 'flex';
}

/* =========================================================
   Event Listeners & Boot Sequence
   ========================================================= */

document.getElementById('btn-mode-game').onclick = () => switchMode('GAME');
document.getElementById('btn-mode-tv').onclick = () => switchMode('TV');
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

document.getElementById('btn-load-roms').onclick = () => {
  document.getElementById('rom-input').click();
};

document.getElementById('rom-input').onchange = async e => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  setStatus(`LOADING ${files.length} CARTRIDGE(S)...`);

  for (const file of files) {
    const core = detectCore(file.name);
    const boxArt = await fetchBoxArt(file.name, core);
    await saveGameToDB({
      name: file.name,
      core,
      boxArt,
      blob: file
    });
  }

  e.target.value = '';
  switchMode('GAME');
};

document.getElementById('btn-load-bios').onclick = () => {
  document.getElementById('bios-input').click();
};

document.getElementById('bios-input').onchange = e => {
  const file = (e.target.files || [])[0];
  if (!file) return;
  const sys = document.getElementById('select-system').value;
  const core = sys !== 'AUTO' ? sys : 'psx';
  biosMap[core] = file;
  setStatus(`BIOS LOADED ► ${file.name} (${core.toUpperCase()})`);
  e.target.value = '';
};

document.getElementById('btn-static-surf').onclick = () => {
  isStaticSurfing = !isStaticSurfing;
  const c = document.getElementById('static-canvas');
  document.getElementById('btn-static-surf').classList.toggle('active', isStaticSurfing);

  if (isStaticSurfing) {
    tuneTicket++;
    document.getElementById('tv-stage').innerHTML = '';
    document.getElementById('tv-stage').style.display = 'flex';
    document.getElementById('deck-header').style.display = 'none';
    document.getElementById('cart-grid').style.display = 'none';
    document.getElementById('emu-stage').style.display = 'none';
    document.getElementById('surf-stage').style.display = 'none';
    if (c) c.classList.add('active');
    setOSD('CH 00', 'STATIC • NO SIGNAL');
    setStatus('STATIC SURF ► SNOW ONLY');
  } else {
    if (c) c.classList.remove('active');
    switchMode(currentMode);
  }
};

document.getElementById('btn-toggle-static').onclick = e => {
  staticEnabled = !staticEnabled;
  e.target.textContent = staticEnabled ? 'STATIC: ON' : 'STATIC: OFF';
  const c = document.getElementById('static-canvas');
  if (c && !staticEnabled && !isStaticSurfing) c.classList.remove('active');
};

document.getElementById('btn-save-ram').onclick = () => {
  const iframe = document.querySelector('#emu-stage iframe');
  if (!iframe || !activeGame) {
    setStatus('NO ACTIVE GAME TO SAVE');
    return;
  }
  try {
    const emu = iframe.contentWindow.EJS_emulator;
    if (emu && emu.gameManager && typeof emu.gameManager.saveSaveFiles === 'function') {
      emu.gameManager.saveSaveFiles();
    }
    setStatus(`SAVED .SAV ► ${cleanTitle(activeGame.name)}`);
  } catch {
    setStatus(`SAVE .SAV ► USE IN-GAME MENU [F1]`);
  }
};

document.getElementById('select-crt').onchange = e => {
  const glass = document.getElementById('crt-glass');
  if (!glass) return;
  glass.dataset.crt = e.target.value;
  if (activeGame) {
    const chNum = String(gameIndex + 1).padStart(2, '0');
    launchGame(activeGame, chNum);
  }
};

document.getElementById('btn-guide').onclick = openGuide;
document.getElementById('btn-guide-close').onclick = () => {
  document.getElementById('guide-modal').style.display = 'none';
};

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const modal = document.getElementById('guide-modal');
    if (modal && modal.style.display === 'flex') {
      modal.style.display = 'none';
    } else {
      openGuide();
    }
  }
});

/* Boot into Game Deck mode on load */
switchMode('GAME');
window.addEventListener('keydown', ev => { if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') { ev.preventDefault(); stepChannel(ev.key === 'ArrowUp' ? 1 : -1); } });
const _origLaunch = launchGame;
launchGame = function(romItem, slotCode) {
  _origLaunch(romItem, slotCode);
  const f = document.querySelector('#emu-stage iframe'), p = 'https://cdn.' + 'emulatorjs.org' + '/stable/data/', sh = { CURVE: 'crt-lottes.glslp', DOT: 'crt-easymode.glslp', APERTURE: 'crt-aperture.glslp', SMOOTH: '2xbrz.glslp' }[document.getElementById('select-crt').value] || '';
  if (f) { const doc = f.contentWindow.document; doc.open(); doc.write(`<!DOCTYPE html><html><body style="margin:0;background:#000"><div id="game" style="width:100vw;height:100vh"></div><script>window.EJS_player='#game';window.EJS_core='${romItem.core}';window.EJS_gameUrl='${URL.createObjectURL(romItem.blob)}';window.EJS_pathtodata='${p}';window.EJS_startOnLoaded=false;window.EJS_defaultOptions={shader:'${sh}'};<\/script><script src="${p}loader.js"><\/script></body></html>`); doc.close(); }
};
TV_CHANNELS[0].query = 'Toonami AND (TOM OR Moltar OR bumpers OR promos) NOT "Adult Swim"';
TV_CHANNELS[1].query = '"Cartoon Network" AND ("Cartoon Cartoons" OR Dexter OR Powerpuff OR Johnny Bravo OR bumpers) NOT Toonami NOT "Adult Swim"';
TV_CHANNELS[2].query = '"Adult Swim" AND (bumpers OR promos OR commercials) NOT "Cartoon Cartoons" NOT Kids';
TV_CHANNELS[5].query = '"Kids WB" AND (Pokemon OR Batman OR Animaniacs OR Yu-Gi-Oh OR bumpers) NOT Doug NOT Nickelodeon NOT Disney';
window.addEventListener('keydown', ev => { if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') { ev.preventDefault(); stepChannel(ev.key === 'ArrowUp' ? 1 : -1); } });
launchGame = function(romItem, slotCode) { stopStaticSurf(); activeGame = romItem; currentMode = 'GAME'; renderKeypad(); const stage = document.getElementById('emu-stage'), base = 'https://cdn.' + 'jsdelivr.net' + '/gh/EmulatorJS/EmulatorJS@4.2.1/data/'; document.getElementById('deck-header').style.display = document.getElementById('cart-grid').style.display = document.getElementById('tv-stage').style.display = 'none'; stage.style.display = 'flex'; stage.innerHTML = `<iframe class="emu-frame" allow="autoplay;gamepad;fullscreen" srcdoc="<!DOCTYPE html><html><body style='margin:0;background:#000'><div id='game' style='width:100vw;height:100vh'></div><script>EJS_player='#game';EJS_core='${romItem.core}';EJS_gameUrl='${URL.createObjectURL(romItem.blob)}';EJS_pathtodata='${base}';EJS_startOnLoaded=false;<\/script><script src='${base}loader.js'><\/script></body></html>"></iframe>`; setOSD('CH ' + slotCode, cleanTitle(romItem.name)); setStatus('PLAYING ► CH ' + slotCode); };


