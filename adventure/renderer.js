/* Ruin Runners rendering. The picture is the original code-drawn stone,
   lamps, props, gates, and figures. The 48×48 sheets stay in sprites.js for
   checks, but a still stamp cannot swing a knife or stand in for masonry.
   Traveler, Ahe, common enemies, and the pistol / scatter are drawn here. */
(() => {
  'use strict';
  const W = 960, H = 600, TILE = 32;
  const palette = { ink: '#142326', outline: '#0f2024', stone: '#4e6555', moss: '#6a8250', gold: '#e4b96b', mint: '#abc592' };
  const relicColors = { pierce: '#a0c8df', swift: '#b9d698', vigor: '#e3a38a', resonance: '#e5c88a', riposte: '#edb6a0', decoy: '#a8d6cc' };
  const styleColors = { echo: '#d5c4ec', pursuit: '#edcf91', phantom: '#b0dfd2' };
  const styleNames = { echo: '回响反击', pursuit: '闪身射击', phantom: '残影牵制' };
  const weaponLabels = {
    blade: '近战 · 旅人短刃', spear: '近战 · 旅人短刃', hook: '近战 · 旅人短刃',
    pistol: '远程 · 手枪', scatter: '远程 · 散射枪', echo: '远程 · 手枪', vent: '远程 · 手枪'
  };
  const weaponEffects = new Set(['echo-lamp', 'hook-latch', 'hook-drag', 'vent-shot', 'vent-break']);
  const floorCache = new Map();
  let readableScale = 1;
  const glowCache = new Map();
  const layerCache = new Map();
  const propCache = new Map();
  const vignetteCache = new Map();
  let dispatchFog;
  function scratchCanvas(width, height) {
    const surface = document.createElement('canvas');
    surface.width = Math.max(1, Math.ceil(width));
    surface.height = Math.max(1, Math.ceil(height));
    return surface;
  }
  function remember(cache, key, limit, build) {
    let sprite = cache.get(key);
    if (sprite) return sprite;
    if (cache.size >= limit) cache.clear();
    sprite = build();
    cache.set(key, sprite);
    return sprite;
  }
  // Per surface presentation history. It never belongs to the simulation or a
  // network snapshot, and advancing wall time alone cannot move an enemy.
  const enemyMotionCache = new WeakMap();
  const font = '"Microsoft YaHei", "Noto Sans SC", sans-serif';
  const num = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
  const values = (v) => Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : [];
  function playerInRoom(state, id) {
    return !state.playerRooms || state.playerRooms[id] === state.room?.index;
  }
  function roomPlayers(state) {
    return values(state.players).filter(player => playerInRoom(state, player.id));
  }
  function railAllyInRoom(state) {
    const ally = state.railAlly;
    return !!ally && (ally.roomIndex == null || ally.roomIndex === state.room?.index);
  }
  function teammateInRoom(state, index) {
    if (index === state.room?.index) return false;
    return (!!state.playerRooms && Object.entries(state.playerRooms).some(([id, room]) => state.players?.[id] && room === index)) ||
      (state.mode === 'chapter' && state.railAlly?.roomIndex === index);
  }
  const rect = (c, x, y, w, h, color) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  function seedRandom(seed) { return () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(value) { return String(value).split('').reduce((a, v) => (a * 31 + v.charCodeAt(0)) | 0, 227); }
  function alpha(c, a, fn) { c.save(); c.globalAlpha *= Math.max(0, Math.min(1, a)); fn(); c.restore(); }
  function ellipse(c, x, y, rx, ry, color) { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); c.fill(); }
  function glow(c, x, y, radius, color) {
    if (radius <= 0) return;
    const r = Math.max(1, Math.round(radius));
    const key = r + ':' + color;
    const sprite = remember(glowCache, key, 80, () => {
      const surface = scratchCanvas(r * 2, r * 2);
      const g = surface.getContext('2d');
      const shade = g.createRadialGradient(r, r, 0, r, r, r);
      shade.addColorStop(0, color);
      shade.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = shade;
      g.fillRect(0, 0, r * 2, r * 2);
      return surface;
    });
    c.drawImage(sprite, x - r, y - r);
  }
  function paintVignette(c, key, inner, mid, outer) {
    const sprite = remember(vignetteCache, key, 4, () => {
      const surface = scratchCanvas(W, H);
      const g = surface.getContext('2d');
      const shade = g.createRadialGradient(480, 300, 200, 480, 300, 590);
      shade.addColorStop(0, inner);
      shade.addColorStop(.75, mid);
      shade.addColorStop(1, outer);
      g.fillStyle = shade;
      g.fillRect(0, 0, W, H);
      return surface;
    });
    c.drawImage(sprite, 0, 0);
  }
  function label(c, text, x, y, color = '#d6dfbd', size = 11, align = 'center') { const px = Math.max(8, Math.round(size * readableScale)); c.font = `600 ${px}px ${font}`; c.textAlign = align; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = '#112225df'; c.strokeText(String(text), Math.round(x), Math.round(y)); c.fillStyle = color; c.fillText(String(text), Math.round(x), Math.round(y)); }
  function path(c, points, color, width = 1) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); points.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); }
  function grass(c, x, y, color = '#677e4f', scale = 1) { rect(c, x, y - 5 * scale, 2 * scale, 5 * scale, color); rect(c, x - 3 * scale, y - 3 * scale, 2 * scale, 3 * scale, color); rect(c, x + 3 * scale, y - 4 * scale, 2 * scale, 4 * scale, color); }
  function crystal(c, x, y, size = 1, color = '#a5cba0') { c.fillStyle = color; c.beginPath(); c.moveTo(x, y - 9 * size); c.lineTo(x + 5 * size, y - 2 * size); c.lineTo(x + 3 * size, y + 5 * size); c.lineTo(x - 3 * size, y + 5 * size); c.lineTo(x - 5 * size, y - 2 * size); c.closePath(); c.fill(); rect(c, x - size, y - 5 * size, 2 * size, 7 * size, '#e9edb4'); }

  function makeFloor(key, kind) {
    const surface = document.createElement('canvas'); surface.width = W; surface.height = H;
    const c = surface.getContext('2d'); const rand = seedRandom(hash(key));
    rect(c, 0, 0, W, H, '#25383e');
    // Broad staggered flagstones read as masonry instead of a bright square
    // grid. All grain is painted once into this room's seeded floor cache.
    const stones = ['#34474b', '#36494c', '#35484b', '#384b4d', '#33464b', '#37494b'];
    for (let y = 0, row = 0; y < H; y += TILE, row++) {
      for (let x = row % 2 ? -TILE : 0; x < W; x += TILE * 2) {
        const width = TILE * 2, shade = stones[Math.floor(rand() * stones.length)];
        rect(c, x + 1, y + 1, width - 2, TILE - 2, shade);
        rect(c, x + 2, y + 2, width - 5, 1, '#4a5b5c');
        rect(c, x + 2, y + 3, 1, TILE - 6, '#405357');
        rect(c, x + 2, y + TILE - 3, width - 4, 1, '#2c3e44');
        rect(c, x + width - 3, y + 4, 1, TILE - 7, '#2b3d42');
        const px = x + 9 + Math.floor(rand() * 38), py = y + 8 + Math.floor(rand() * 14);
        if (rand() < .35) {
          rect(c, px, py, 7 + Math.floor(rand() * 7), 1, '#405257');
          rect(c, px + 3, py + 2, 4, 1, '#2e4147');
        }
        if (rand() < .1) {
          path(c, [[px, y + 2], [px - 2, y + 7], [px + 2, y + 11]], '#263c43');
          rect(c, px + 1, y + 6, 2, 1, '#4d5b5a');
        }
      }
    }
    // Inlaid stone medallion: subtle enough to keep projectiles legible.
    c.save(); c.translate(W / 2, H / 2);
    c.strokeStyle = '#748b7a24'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, 114, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(0, 0, 102, 0, Math.PI * 2); c.stroke();
    for (let i = 0; i < 8; i++) { c.save(); c.rotate(i * Math.PI / 4); rect(c, -3, -112, 6, 8, '#9b977332'); rect(c, -2, -112, 4, 1, '#b6a67c20'); c.restore(); }
    path(c, [[0, -66], [48, 0], [0, 66], [-48, 0], [0, -66]], '#81908020', 2);
    path(c, [[0, -37], [25, 0], [0, 37], [-25, 0], [0, -37]], '#81908020', 2);
    c.restore();
    // Windblown grit and moss gather along the outer edges.
    for (let i = 0; i < 150; i++) {
      const edge = Math.floor(rand() * 4); let x = rand() * W, y = rand() * H;
      if (edge === 0) y = 15 + rand() * 45; if (edge === 1) y = H - 15 - rand() * 40;
      if (edge === 2) x = 15 + rand() * 45; if (edge === 3) x = W - 15 - rand() * 45;
      rect(c, x, y, 3 + rand() * 7, 2 + rand() * 3, rand() < .6 ? '#5c71504a' : '#18303855');
      if (rand() < .1) { grass(c, x, y, '#687b53'); rect(c, x - 2, y - 1, 5, 1, '#84906360'); }
    }
    if (kind === 'boss') { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; crystal(c, 480 + Math.cos(a) * 180, 300 + Math.sin(a) * 150, .5, '#727e63'); } }
    const edgeShade = c.createRadialGradient(480, 300, 170, 480, 300, 570); edgeShade.addColorStop(0, 'rgba(7,24,28,0)'); edgeShade.addColorStop(1, 'rgba(8,23,31,.32)'); c.fillStyle = edgeShade; c.fillRect(0, 0, W, H);
    return surface;
  }

  function floor(c, state) {
    const room = state.room || {}, key = `${room.id ?? room.index ?? 'room'}:${room.kind || ''}`;
    if (!floorCache.has(key)) { if (floorCache.size > 12) floorCache.clear(); floorCache.set(key, makeFloor(key, room.kind)); }
    c.drawImage(floorCache.get(key), 0, 0);
  }
  function railChapter(state) {
    return state?.mode === 'chapter' && state.chapter?.id === 'chapter1_3';
  }
  function routeChapter(state) {
    return state?.mode === 'chapter' && state.chapter?.id === 'chapter1_4';
  }
  function trainChapter(state) {
    return state?.mode === 'chapter' && state.chapter?.id === 'chapter1_5';
  }
  function storyChapter(state) {
    return state?.mode === 'chapter' && /^(chapter[2-5]|secret_)/.test(String(state.chapter?.id || ''));
  }
  function storyCartChapter(state) {
    return state?.mode === 'chapter' && ['chapter4_2', 'chapter4_4'].includes(state.chapter?.id);
  }
  function furnacePressureFloor(c, state, still) {
    const ending = state.chapter.ending, x = 660, y = 300, radius = 180;
    rect(c, 29, 29, 902, 542, '#2b3538');
    for (let row = 0; row < 11; row++) for (let col = 0; col < 15; col++) {
      const tx = 38 + col * 59, ty = 41 + row * 47;
      rect(c, tx, ty, 56, 43, (row + col) % 3 === 0 ? '#404c4b' : '#384548');
      rect(c, tx + 2, ty + 1, 51, 1, '#87978a25');
      rect(c, tx + 4, ty + 37, 5, 2, '#151f27');
      rect(c, tx + 48, ty + 5, 4, 2, '#73827a66');
    }
    for (const ty of [90, 500]) {
      rect(c, 52, ty, 855, 14, '#192932');
      rect(c, 55, ty + 2, 849, 8, '#435b60');
      rect(c, 56, ty + 2, 847, 2, '#728c844d');
      for (let tx = 78; tx < 900; tx += 58) {
        rect(c, tx, ty - 4, 7, 21, '#263d46');
        rect(c, tx + 1, ty - 3, 2, 17, '#829b9066');
      }
    }
    rect(c, 576, 53, 168, 89, '#1b282d');
    rect(c, 583, 55, 154, 10, '#827c64');
    rect(c, 583, 67, 154, 69, '#4f5654');
    rect(c, 601, 75, 118, 56, '#242c30');
    for (let tx = 606; tx < 714; tx += 17) {
      rect(c, tx, 77, 7, 52, '#68706a');
      rect(c, tx + 1, 77, 2, 48, '#a29374');
    }
    if (ending?.diverted) {
      const hot = !ending.stopped;
      glow(c, x, 108, 134, hot ? '#ea965b43' : '#9db69f18');
      rect(c, 608, 111, 105, 7, hot ? '#c89255' : '#596c61');
      rect(c, 617, 112, 87, 3, hot ? '#e6bb76' : '#7b8b74');
    }
    path(c, [[x, 137], [x, y], [445, y], [445, 405]], '#243840', 10);
    path(c, [[x, 137], [x, y], [445, y], [445, 405]], '#7f9c9174', 3);
    const vent = Math.max(0, num(ending?.ventLeft)), burst = Math.max(0, Math.min(1, (vent - 6.2) / .8));
    c.save();
    c.strokeStyle = burst ? '#c9eadbb3' : '#95bdb37a';
    c.lineWidth = burst ? 3 : 2; c.setLineDash([10, 8]);
    c.beginPath(); c.arc(x, y, radius, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, dx = Math.cos(a), dy = Math.sin(a);
      path(c, [[x + dx * (radius - 8), y + dy * (radius - 8)], [x + dx * (radius + 7), y + dy * (radius + 7)]], '#a4c4b3a0', 3);
    }
    if (burst > 0) alpha(c, (still ? .13 : burst * .28), () => {
      ellipse(c, x, y, radius, radius, '#bdddcf');
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, reach = still ? 111 : 52 + (1 - burst) * 105;
        const sx = x + Math.cos(a) * reach, sy = y + Math.sin(a) * reach;
        ellipse(c, sx, sy, 23 + 21 * (1 - burst), 11 + 15 * (1 - burst), '#e0f6e8');
      }
    });
    c.restore();
  }
  function garageDistantLight(c, ending, time, still, age) {
    c.save(); c.translate(605, 208); c.scale(1, .68);
    rect(c, 0, 0, 143, 87, '#1e3034');
    rect(c, 5, 4, 133, 78, '#76806b');
    rect(c, 10, 10, 123, 66, '#1a303d');
    path(c, [[11, 55], [37, 39], [61, 52], [87, 33], [131, 52]], '#314853', 3);
    path(c, [[11, 70], [42, 53], [70, 71], [109, 47], [131, 60]], '#263a44', 4);
    rect(c, 69, 9, 4, 68, '#59695e');
    rect(c, 7, 82, 130, 5, '#a19470');
    if (ending.lampLit && age >= 4) {
      const pulse = still ? 1 : .88 + Math.sin(time * .002) * .12;
      alpha(c, pulse * Math.min(1, (age - 4) / .75), () => {
        glow(c, 104, 35, 31, '#70bdda6a');
        rect(c, 102, 33, 4, 5, '#89d5ed');
        rect(c, 103, 33, 2, 2, '#e3f9f6');
      });
    }
    c.restore();
  }
  function trainGarageTao(age) {
    const path = [[0, 749, 311], [1.4, 739, 232], [5.3, 352, 216], [6.6, 286, 176]];
    for (let i = 1; i < path.length; i++) {
      const [end, x, y] = path[i];
      if (age < end) {
        const [start, fromX, fromY] = path[i - 1], t = (age - start) / (end - start);
        return { x: fromX + (x - fromX) * t, y: fromY + (y - fromY) * t, gait: Math.sin(age * 10) };
      }
    }
    return { x: 286, y: 176, gait: 0 };
  }
  function trainFloor(c, state, time, still, endingAge) {
    const index = state.room.index, run = state.chapter, cool = index === 0 || index === 4, safe = index === 7;
    if (index === 8) { furnacePressureFloor(c, state, still); return; }
    rect(c, 29, 29, 902, 542, safe ? '#3d4039' : cool ? '#293e45' : index === 5 ? '#3a3735' : '#303b3d');
    for (let y = 42; y < 570; y += 40) for (let x = 40 + (y % 80 ? 0 : 28); x < 922; x += 58) {
      rect(c, x, y, 55, 37, safe ? '#79705714' : '#7180790b');
      rect(c, x + 2, y + 35, 51, 1, '#142a3170');
      if ((x + y) % 3 === 0) rect(c, x + 8, y + 8, 9, 1, '#9c9b7624');
    }
    if (index !== 3) {
      rect(c, 55, 270, 850, 68, '#1c2d32');
      for (let x = 64; x < 903; x += 17) {
        rect(c, x, 271 + x % 5, 7, 3, '#7c80684d'); rect(c, x + 6, 332 - x % 5, 4, 2, '#8d8a6c51');
      }
      routeTrack(c, 55, 905, 310);
    }
    for (const y of [90, 505]) {
      rect(c, 80, y, 800, 5, '#182d32'); rect(c, 81, y, 798, 1, '#97a18b37');
      for (let x = 91; x < 872; x += 56) { rect(c, x, y - 2, 7, 9, '#59645c'); rect(c, x + 1, y - 1, 2, 2, '#b69d70'); }
    }
    if (index === 0 || index === 7) {
      for (const y of [188, 392]) {
        rect(c, 84, y, 786, 37, safe ? '#565344' : '#3d5456');
        rect(c, 84, y, 786, 4, safe ? '#8e825e' : '#77908a');
        for (let x = 101; x < 861; x += 28) { rect(c, x, y + 4, 2, 29, '#20343a71'); rect(c, x + 3, y + 7, 10, 1, '#b9ae7940'); }
      }
      for (const x of [140, 820]) {
        rect(c, x - 8, 108, 16, 58, '#21383c'); rect(c, x - 6, 108, 12, 4, '#8d997e');
        rect(c, x - 3, 112, 5, 45, '#a9b9a02c');
        glow(c, x, 121, 84, safe ? '#edb85c18' : '#7accc51a');
      }
      if (safe) {
        for (const [x, y] of [[170, 144], [270, 144]]) {
          rect(c, x - 31, y + 3, 64, 16, '#203235'); rect(c, x - 29, y, 60, 14, '#737965');
          rect(c, x - 26, y - 3, 15, 10, '#c0bd97'); rect(c, x - 8, y - 2, 36, 11, '#79826e');
          rect(c, x - 29, y + 14, 4, 7, '#9e8f6b'); rect(c, x + 25, y + 14, 4, 7, '#9e8f6b');
          if (run.unloaded) {
            rect(c, x - 23, y - 8, 13, 10, '#b99b77'); rect(c, x - 22, y - 8, 11, 4, '#d8b78b');
            rect(c, x - 22, y - 9, 9, 2, '#dedcc3'); rect(c, x - 12, y - 5, 37, 14, '#9caa8c');
            rect(c, x - 10, y - 5, 33, 3, '#bdc4a1'); rect(c, x - 8, y + 6, 33, 3, '#73846b');
          }
        }
        for (let x = 145; x < 821; x += 43) { rect(c, x, 446, 27, 3, '#8e7a4c42'); rect(c, x + 8, 450, 13, 1, '#bdac7961'); }
        if (run.arrived) glow(c, 425, 160, 160, '#e3b76f18');
        if (run.ending) garageDistantLight(c, run.ending, time, still, endingAge);
        if (run.ending?.lampLit) glow(c, 540, 328, 260, '#e8ca8327');
      }
    } else if (index === 1) {
      for (let x = 130; x < 860; x += 71) {
        path(c, [[x, 143], [x + 18, 150], [x + 32, 145]], '#92a89a38', 2);
        path(c, [[x + 12, 444], [x + 30, 452], [x + 41, 447]], '#82968c3c', 2);
      }
      for (let i = 0; i < 11; i++) { const x = 84 + i * 69, y = 171 + i % 3 * 28; rect(c, x, y, 5, 2, '#a3b3a13a'); }
    } else if (index === 2 || index === 3) {
      if (index === 2) {
        path(c, [[520, 298], [520, 231], [480, 177], [480, 80]], '#172b32', 13);
        for (const dx of [-10, 10]) path(c, [[520 + dx, 298], [520 + dx, 231], [480 + dx, 177], [480 + dx, 80]], '#92937b', 3);
      } else {
        for (const x of [383, 576]) {
          rect(c, x, 139, 7, 300, '#1c3037'); rect(c, x + 1, 139, 2, 300, '#8f9d8460');
          for (let y = 151; y < 433; y += 25) rect(c, x - 2, y, 11, 3, '#6f877462');
        }
        path(c, [[479, 527], [479, 419], [530, 367]], '#a7986970', 3);
      }
      const open = !!(run.gateOpened || run.switchSet);
      for (const x of [255, 705]) {
        rect(c, x - 4, 171, 8, 64, '#223a3e'); rect(c, x - 9, 162, 18, 26, '#4c615d');
        rect(c, x - 5, 167, 10, 7, open ? '#a3d4b0' : '#d59972');
        glow(c, x, 170, 42, open ? '#9de0b728' : '#d58e6530');
      }
    } else if (index === 4) {
      for (const y of [159, 439]) {
        rect(c, 91, y, 779, 12, '#182d36'); rect(c, 93, y, 775, 8, '#527c82'); rect(c, 95, y, 771, 2, '#aac2af5a');
        for (let x = 109; x < 859; x += 64) { rect(c, x, y - 3, 9, 17, '#35555d'); rect(c, x + 2, y - 2, 3, 2, '#c0b28a'); }
      }
      for (const x of [194, 798]) {
        rect(c, x, 108, 19, 369, '#1b333c'); rect(c, x + 2, 109, 13, 367, '#567f82'); rect(c, x + 4, 110, 3, 364, '#a3c4b15e');
        for (let y = 121; y < 470; y += 43) { rect(c, x - 3, y, 25, 8, '#435f63'); rect(c, x - 1, y, 21, 2, '#adac8e'); }
      }
      for (let i = 0; i < 5; i++) {
        const p = still ? .4 : (num(state.time) * .2 + i * .21) % 1;
        ellipse(c, 682 + Math.sin(i * 2) * 11, 197 - p * 36, 8 + p * 7, 3 + p * 4, '#9dbcb329');
      }
    } else if (index === 5) {
      for (const [x, y] of [[143, 151], [745, 164], [170, 432], [767, 435]]) for (let i = 0; i < 5; i++) {
        rect(c, x + i * 12, y + i % 2 * 9, 21, 5, '#25383b'); rect(c, x + i * 12, y + i % 2 * 9, 21, 1, '#aa8c5c71');
      }
      path(c, [[208, 455], [382, 461], [512, 454], [682, 463]], '#bb895e31', 5);
      path(c, [[211, 464], [386, 470], [514, 463], [686, 472]], '#4b28234a', 3);
      glow(c, 900, 182, 220, '#e78c6d0d');
    } else if (index === 6) {
      for (const x of [141, 819]) for (const y of [138, 405]) {
        rect(c, x - 17, y + 5, 34, 31, '#152c33'); rect(c, x - 14, y, 28, 30, '#5f6b61');
        rect(c, x - 12, y, 24, 4, '#acaa84'); rect(c, x - 10, y + 5, 4, 21, '#a4b09030');
      }
      for (let y = 141; y < 445; y += 32) {
        rect(c, 90, y, 5, 19, '#a39c7047'); rect(c, 865, y, 5, 19, '#a39c7047');
      }
      glow(c, 870, 236, 145, '#e6bf6c10');
    }
  }
  function trainCar(c, state, time, localId, still, viewTop) {
    const run = state.chapter, car = run.cart;
    if (!car || car.roomIndex !== state.room.index) return;
    const x = num(car.x), y = num(car.y, 300), ratio = Math.max(0, Math.min(1, num(car.hp) / Math.max(1, num(car.maxHp, 14))));
    const moving = car.moving === true && state.status === 'playing', wheelAngle = moving && !still ? x * .075 : 0;
    shadow(c, x, y + 19, 85, .4);
    for (const dx of [-55, -31, 31, 55]) {
      ellipse(c, x + dx, y + 23, 10, 9, '#14272e'); ellipse(c, x + dx, y + 23, 7, 6, '#737d73');
      for (const angle of [wheelAngle, wheelAngle + Math.PI / 2]) path(c,
        [[x + dx - Math.cos(angle) * 5, y + 23 - Math.sin(angle) * 5], [x + dx + Math.cos(angle) * 5, y + 23 + Math.sin(angle) * 5]], '#c0ac7d', 1.5);
      rect(c, x + dx - 1, y + 22, 3, 3, '#d1bf8b');
    }
    rect(c, x - 76, y + 1, 153, 20, '#172f36'); rect(c, x - 72, y + 2, 145, 14, '#6e654c');
    rect(c, x - 73, y + 1, 147, 3, '#c3a06a'); rect(c, x - 71, y + 13, 142, 3, '#a38b5d');
    rect(c, x - 67, y - 24, 94, 25, '#4e625b'); rect(c, x - 65, y - 24, 90, 5, '#8f9b7f');
    if (!run.unloaded) {
      chapterEndingCivilian(c, x - 44, y - 13, 'injured', 0, true, true);
      chapterEndingCivilian(c, x - 9, y - 13, 'injured', 0, false, true);
    }
    rect(c, x - 69, y - 1, 98, 7, '#a18258');
    rect(c, x + 29, y - 36, 29, 44, '#253b3f'); rect(c, x + 32, y - 35, 23, 37, '#9c784b');
    rect(c, x + 35, y - 31, 17, 25, '#394d49');
    if (!run.ending?.diverted) {
      glow(c, x + 43, y - 21, 59, '#efbf6b42'); crystal(c, x + 43, y - 21, 1.3, '#eac07c');
    } else {
      rect(c, x + 38, y - 25, 11, 8, '#202f32');
      rect(c, x + 39, y - 17, 9, 2, '#77826a');
    }
    path(c, [[x + 43, y - 8], [x + 43, y + 4], [x + 9, y + 4]], '#b99a62', 3);
    // A seated driver and a slatted front guard make the moving rescue car
    // recognizable without inventing a second collision footprint.
    if (!run.ending?.lampLit) {
      rect(c, x + 59, y - 7, 15, 15, '#705a41'); rect(c, x + 61, y - 17, 11, 13, '#bb9a6c');
      rect(c, x + 59, y - 19, 15, 5, '#626e61'); rect(c, x + 61, y - 21, 10, 3, '#b1ad84');
      rect(c, x + 69, y - 11, 3, 3, '#273737');
      path(c, [[x + 66, y - 1], [x + 73, y + 3], [x + 79, y]], '#c9ac7b', 3);
    }
    for (const dx of [-61, -41, -20, 2, 22, 65]) { rect(c, x + dx, y + 5, 4, 11, '#3e4e46'); rect(c, x + dx, y + 5, 3, 2, '#d2b77f'); }
    if (ratio < .55) for (const [dx, dy] of [[-48, 7], [-11, 10], [61, 10]]) path(c,
      [[x + dx - 6, y + dy - 4], [x + dx + 1, y + dy], [x + dx - 3, y + dy + 5]], '#233936', 2);
    const hit = num(car.hitCd) > .4;
    if (hit) alpha(c, still ? .17 : .15 + Math.sin(num(state.time) * 40) * .07, () => rect(c, x - 73, y - 25, 146, 42, '#e8a277'));
    if (moving && !still) for (let i = 0; i < 3; i++) {
      const p = (num(state.time) * .8 + i * .31) % 1;
      rect(c, x - 73 - p * 19, y + 25 + i % 2 * 4, 5 - p * 3, 2, '#b8b18942');
    }
    if (run.ending && run.unloaded) return;
    const top = Math.max(viewTop + 22, y - 76), color = ratio < .3 ? '#e3a17c' : ratio < .6 ? '#e4bd80' : '#bdd7b1';
    label(c, '救援车', x, top - 13, '#e3cca1', 10); bar(c, x, top + 1, 96, ratio, color, 5);
    label(c, Math.ceil(Math.max(0, num(car.hp))) + ' / ' + num(car.maxHp, 14), x + 58, top + 2, color, 9, 'left');
  }
  function trainInteractable(c, item, time, state, localId, still) {
    const x = num(item.x), y = num(item.y), kind = item.kind, run = state.chapter, p = state.players?.[localId];
    const nearby = p && !p.downed && Math.hypot(num(p.x) - x, num(p.y) - y) < 102;
    const active = item.active !== false && !item.used;
    const focused = p && values(state.interactables).filter(q => q.active !== false && !q.used && /^train-/.test(q.kind))
      .sort((a, b) => Math.hypot(num(p.x) - num(a.x), num(p.y) - num(a.y)) - Math.hypot(num(p.x) - num(b.x), num(p.y) - num(b.y)))[0]?.id === item.id;
    if (kind === 'train-divert') {
      shadow(c, x, y, 34, .39);
      rect(c, x - 33, y - 10, 66, 20, '#26373a'); rect(c, x - 30, y - 14, 60, 19, '#747864');
      rect(c, x - 29, y - 14, 56, 3, '#b1a47f');
      for (const side of [-1, 1]) {
        const sx = x + side * 19;
        rect(c, sx - 6, y + 6, 13, 7, '#172d33'); rect(c, sx - 4, y + 8, 9, 3, '#6c7772');
        rect(c, sx - 4, y - 21, 9, 18, '#40544e'); rect(c, sx - 2, y - 21, 3, 15, '#a2aa8b');
      }
      rect(c, x - 11, y - 11, 22, 10, '#2e4343');
      rect(c, x - 5, y - 8, 10, 4, item.used ? '#b6d6a2' : active ? '#dfab70' : '#778477');
      path(c, [[x - 34, y + 4], [x - 52, y + 4], [x - 66, y - 16]], '#212f36', 4);
    } else if (kind === 'train-lamp') {
      const lit = run.ending?.lampLit;
      shadow(c, x, y, 29, .33);
      rect(c, x - 24, y - 3, 48, 15, '#243638'); rect(c, x - 22, y - 5, 44, 8, '#9b926d');
      rect(c, x - 7, y - 63, 14, 60, '#314746'); rect(c, x - 5, y - 63, 4, 59, '#a99b71');
      rect(c, x - 17, y - 76, 34, 24, '#263c3b'); rect(c, x - 14, y - 74, 28, 20, '#62726b');
      rect(c, x - 9, y - 72, 18, 16, lit ? '#f4d887' : '#4a5852');
      rect(c, x - 3, y - 71, 6, 12, lit ? '#ffefb9' : '#6e7864');
      rect(c, x - 21, y - 79, 42, 4, '#b1a17b');
      if (lit || active) glow(c, x, y - 64, lit ? 136 : 47, lit ? '#efc77968' : '#d4b77937');
    } else if (kind === 'train-vent') {
      const vent = Math.max(0, num(run.ending?.ventLeft)), color = active ? '#b8dac0' : '#808e7e';
      shadow(c, x, y, 29, .36);
      rect(c, x - 30, y - 11, 60, 24, '#263a42'); rect(c, x - 27, y - 14, 54, 22, '#647d7a');
      rect(c, x - 25, y - 13, 50, 3, '#a1b29a');
      rect(c, x - 21, y - 5, 14, 7, '#283d43'); rect(c, x - 19, y - 4, 10, 3, color);
      rect(c, x + 6, y - 24, 7, 21, '#344d4e');
      c.strokeStyle = '#a89a70'; c.lineWidth = 3; c.beginPath(); c.arc(x + 9, y - 25, 10, 0, Math.PI * 2); c.stroke();
      path(c, [[x + 2, y - 25], [x + 16, y - 25]], '#d1c08c', 2);
      path(c, [[x + 9, y - 33], [x + 9, y - 17]], '#d1c08c', 2);
      if (active) glow(c, x - 15, y - 4, 39, '#bce6c042');
      if (nearby && vent > 0 && !run.ending?.stopped) label(c, '泄压冷却 ' + Math.ceil(vent) + 's', x, y + 31, '#a8c0b5', 10);
    } else if (/repair/.test(kind)) {
      if (!active) return;
      shadow(c, x, y, 15, .3); rect(c, x - 13, y - 8, 27, 18, '#35504b'); rect(c, x - 11, y - 9, 23, 4, '#a4b796');
      path(c, [[x - 7, y + 5], [x + 5, y - 7]], '#d3c89d', 4);
      path(c, [[x + 3, y - 7], [x + 8, y - 8], [x + 8, y - 3]], '#e2d8b5', 2);
    } else if (/switch|points|lever/.test(kind)) {
      const open = item.used || run.gateOpened || run.switchSet;
      shadow(c, x, y, 26, .35); rect(c, x - 28, y - 4, 56, 15, '#20373b'); rect(c, x - 26, y - 6, 52, 8, '#7a8272');
      rect(c, x - 20, y - 7, 40, 3, '#b4aa7e');
      path(c, [[x - 2, y - 7], [x + (open ? 13 : -16), y - 31]], '#273a3c', 7);
      path(c, [[x - 2, y - 7], [x + (open ? 13 : -16), y - 31]], '#c3a876', 3);
      rect(c, x + 13, y - 15, 8, 6, open ? '#b6e2bd' : '#dbb47a');
      glow(c, x + 17, y - 12, 26, open ? '#b1d99a28' : '#d9ba7f25');
    } else if (/cool|water|pump/.test(kind)) {
      shadow(c, x, y, 38, .4); rect(c, x - 34, y - 12, 68, 27, '#203740'); rect(c, x - 31, y - 15, 62, 24, '#5b8284');
      rect(c, x - 29, y - 14, 58, 4, '#b5bf9d'); rect(c, x - 24, y + 7, 47, 5, '#344e57');
      for (const dx of [-19, 17]) { rect(c, x + dx, y - 32, 8, 29, '#2d4b53'); rect(c, x + dx + 1, y - 32, 3, 23, '#a4c0ad'); }
      c.strokeStyle = '#c2b17f'; c.lineWidth = 3; c.beginPath(); c.arc(x, y - 13, 9, 0, Math.PI * 2); c.stroke();
      path(c, [[x - 8, y - 13], [x + 8, y - 13]], '#d3bf86', 2); path(c, [[x, y - 21], [x, y - 5]], '#d3bf86', 2);
      if (num(run.coolingLeft) > 0) label(c, '冷却中 ' + num(run.coolingLeft).toFixed(1) + 's', x, y + 29, '#bcdbcd', 10);
    } else if (/unload|shelter|arrival|finish/.test(kind)) {
      shadow(c, x, y, 27, .3); rect(c, x - 25, y - 9, 51, 19, '#3c5550'); rect(c, x - 23, y - 11, 47, 5, '#b4b99b');
      rect(c, x - 13, y - 13, 7, 20, '#d6d0a2'); rect(c, x - 19, y - 6, 19, 7, '#d6d0a2');
    }
    if (nearby && active && focused) label(c, 'E · ' + item.label, x, y + (/cart|car|depart|stop/.test(kind) ? 51 : 31), '#ead8ad', 10);
  }
  function storyMechanism(c, item, state, localId) {
    const x = num(item.x), y = num(item.y), kind = item.kind;
    const active = item.active !== false && !item.used, used = item.used === true;
    const p = state.players?.[localId];
    const nearby = p && !p.downed && Math.hypot(num(p.x) - x, num(p.y) - y) < 92;
    shadow(c, x, y, 27, .35);
    if (kind === 'chapter-intake') {
      rect(c, x - 38, y - 17, 76, 34, '#20363b');
      rect(c, x - 35, y - 14, 70, 28, used ? '#41656b' : '#354447');
      rect(c, x - 35, y - 14, 70, 3, '#9da391');
      for (let dx = -30; dx <= 25; dx += 11) {
        rect(c, x + dx, y - (used ? 15 : 11), 6, used ? 9 : 23, '#546b66');
        rect(c, x + dx, y - (used ? 15 : 11), 2, used ? 9 : 23, '#9aa896');
      }
      if (used) for (const [dx, dy] of [[-21, 4], [-4, 8], [13, 2]]) {
        rect(c, x + dx, y + dy, 11, 2, '#a7cbbb8c');
      } else for (const [dx, dy] of [[-17, -2], [-5, 2], [8, -4]]) {
        rect(c, x + dx, y + dy, 14, 5, '#7b7756'); rect(c, x + dx, y + dy, 13, 1, '#a49968');
      }
    } else if (kind === 'timber-brake') {
      rect(c, x - 25, y - 1, 50, 14, '#314039'); rect(c, x - 22, y - 6, 44, 12, '#766c4f');
      rect(c, x - 8, y - 30, 16, 31, '#52614d'); rect(c, x - 7, y - 30, 3, 29, '#a6aa80');
      const handleX = x + (used ? 16 : -17), handleY = y - (used ? 11 : 34);
      path(c, [[x, y - 16], [handleX, handleY]], '#283a36', 8);
      path(c, [[x, y - 16], [handleX, handleY]], '#c1a674', 3);
      rect(c, handleX - 6, handleY - 3, 12, 6, used ? '#9fc29c' : '#bd8e57');
      rect(c, x + 9, y + 1, 10, 4, used ? '#bad399' : '#a18662');
    } else if (kind === 'rail-route') {
      rect(c, x - 24, y - 24, 48, 31, '#273b45'); rect(c, x - 21, y - 24, 42, 24, '#52727a');
      rect(c, x - 20, y - 24, 40, 3, '#99aca1');
      path(c, [[x - 13, y - 10], [x - 2, y - 10], [x + 3, y - 14], [x + 13, y - 14]], used ? '#b6daca' : '#78948e', 2);
      path(c, [[x - 2, y - 10], [x + 4, y - 5], [x + 13, y - 5]], '#92aaa4', 2);
      rect(c, x - 18, y - 14, 5, 8, active ? '#c5e9ce' : '#7b9992');
      if (active) glow(c, x - 15, y - 11, 36, '#bae6d739');
    } else if (kind === 'route-pin') {
      rect(c, x - 25, y - 8, 50, 20, '#26383a'); rect(c, x - 23, y - 11, 46, 17, '#63736d');
      rect(c, x - 20, y - 9, 40, 12, '#394b4d');
      if (!used) {
        rect(c, x - 17, y - 6, 33, 6, '#ba9464'); rect(c, x - 16, y - 6, 31, 2, '#f0c889');
        rect(c, x - 14, y - 9, 6, 11, '#dfb780'); rect(c, x + 9, y - 6, 4, 6, '#9e815d');
        if (active) glow(c, x, y - 5, 31, '#ebc57c3f');
      }
    }
    if (nearby && active) label(c, 'E · ' + item.label, x, y + 28, '#e8d6a3', 10);
  }
  function routeTrack(c, start, end, y, broken = false) {
    for (let x = start + 6; x < end - 3; x += 24) {
      rect(c, x, y - 18, 9, 37, '#253238'); rect(c, x + 1, y - 17, 7, 33, '#675b48');
      rect(c, x + 2, y - 15, 2, 29, '#9b7f5670');
      for (const dy of [-11, 10]) rect(c, x + 2, y + dy, 4, 3, '#b2a074');
    }
    for (const dy of [-11, 10]) {
      rect(c, start, y + dy, end - start, 5, '#1d2e35');
      rect(c, start, y + dy, end - start, 2, '#9a987e');
      rect(c, start + 2, y + dy + 2, end - start - 2, 1, '#687b7a');
      if (broken) path(c, [[end - 2, y + dy + 1], [end + 8, y + dy - 2], [end + 16, y + dy + 5]], '#ab936a', 3);
    }
  }
  function routeBridge(c, x, y, width, height, raised) {
    rect(c, x, y, width, height, '#14262e');
    rect(c, x + 7, y + 5, width - 14, height - 5, '#0d2029');
    for (const side of [0, 1]) {
      const bx = x + side * (width - 9);
      rect(c, bx, y, 9, height, '#485657'); rect(c, bx + 1, y, 2, height, '#b2a17d');
      for (let at = y + 7; at < y + height; at += 20) rect(c, bx + 3, at, 3, 3, '#cdb78a');
    }
    if (raised) {
      for (let at = y + 3; at < y + height; at += 13) {
        rect(c, x + 10, at, width - 20, 11, '#716951');
        rect(c, x + 11, at, width - 22, 2, '#b5a17a');
        rect(c, x + 13, at + 7, width - 26, 2, '#4c5147');
        for (const bolt of [x + 16, x + width - 19]) rect(c, bolt, at + 3, 3, 3, '#c3bd93');
      }
      for (const bx of [x + 19, x + width - 22]) { rect(c, bx, y, 3, height, '#9b967b'); rect(c, bx, y, 1, height, '#d0c39a'); }
    } else {
      for (let i = 0; i < 5; i++) {
        const bx = x + 12 + i * 17, length = 8 + i % 3 * 7;
        rect(c, bx, y, 13, length, '#68624c'); rect(c, bx + 1, y, 2, length, '#b29a70');
        path(c, [[bx + 2, y + length], [bx + 7, y + length - 5], [bx + 12, y + length + 1]], '#182c31', 2);
      }
      path(c, [[x + 18, y + 13], [x + 30, y + 36], [x + 22, y + height]], '#6b7c79', 2);
      path(c, [[x + width - 19, y + 11], [x + width - 31, y + 41], [x + width - 21, y + height]], '#8d8d71', 2);
      rect(c, x + 12, y + height - 6, width - 24, 6, '#615d49');
    }
    for (const bx of [x - 5, x + width - 3]) { rect(c, bx, y - 4, 8, 13, '#263b40'); rect(c, bx + 1, y - 5, 6, 3, '#c5a56f'); }
  }
  function routeRubble(c, x, y) {
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
      const px = x + side * (43 + i * 4), py = y + 6 + (i % 3) * 9;
      rect(c, px - 6, py + 3, 13 - i % 3, 6, '#172b30');
      rect(c, px - 6, py, 10 + i % 3, 7, '#6d7060');
      rect(c, px - 5, py, 8, 2, '#b3a17e');
    }
    for (const [dx, dy] of [[-21, 11], [22, 32], [-13, 40], [15, 9]]) rect(c, x + dx, y + dy, 4, 2, '#a9966a78');
  }
  function routeFloor(c, state, time, still) {
    const index = state.room.index, run = state.chapter;
    const lower = index === 4 || index === 5;
    rect(c, 29, 29, 902, 542, lower ? '#3d403b' : index === 7 ? '#2b4249' : '#2c4046');
    for (let y = 40; y < 570; y += 44) for (let x = 40 + (y % 88 ? 0 : 30); x < 925; x += 60) {
      rect(c, x, y, 57, 41, lower ? '#4f4e4238' : '#60736e13');
      rect(c, x + 2, y + 39, 53, 1, '#142c3380'); rect(c, x + 56, y + 3, 1, 35, '#172f3459');
      if ((x + y) % 4 === 0) rect(c, x + 7, y + 5, 11, 1, lower ? '#9e875530' : '#a4aa8122');
    }
    for (const y of [70, 533]) {
      rect(c, 68, y, 824, 5, '#1c3138'); rect(c, 68, y, 824, 1, '#87937c55');
      for (let x = 87; x < 883; x += 58) { rect(c, x, y - 2, 6, 9, '#54605a'); rect(c, x + 1, y - 1, 2, 2, '#b89d6c'); }
    }
    if (index === 0) {
      routeTrack(c, 80, 887, 286);
      rect(c, 118, 88, 171, 75, '#424a40'); rect(c, 124, 94, 159, 63, '#75695035');
      for (let x = 132; x < 280; x += 19) rect(c, x, 96, 2, 58, '#a18c5a32');
      for (let i = 0; i < 3; i++) { ellipse(c, 186, 438, 29 - i * 6, 14 - i * 3, '#94836344'); }
      path(c, [[214, 438], [237, 454], [270, 454]], '#96856166', 3);
    } else if (index === 1) {
      routeTrack(c, 74, run.gateOpened ? 887 : 537, 301, !run.gateOpened);
      if (!run.gateOpened) {
        routeTrack(c, 665, 885, 301);
        path(c, [[550, 287], [572, 307], [611, 307]], '#8f82624a', 3);
        for (let i = 0; i < 6; i++) rect(c, 558 + i * 15, 297 + (i % 3) * 10, 9, 3, '#ad98794a');
      }
      for (const sign of [{ x: 382, y: 119, dy: -1 }, { x: 382, y: 457, dy: 1 }]) {
        path(c, [[sign.x - 9, sign.y + sign.dy * 8], [sign.x, sign.y], [sign.x + 9, sign.y + sign.dy * 8]], '#b3a27f70', 3);
      }
    } else if (index === 2 || index === 3) {
      for (const x of [119, 835]) {
        rect(c, x, 105, 7, 375, '#21343b'); rect(c, x + 1, 105, 2, 375, '#9c916c63');
        for (let y = 113; y < 470; y += 26) rect(c, x - 2, y, 11, 3, '#7a817166');
      }
      if (index === 3) {
        const machine = values(state.interactables).find(item => item.kind === 'route-winch');
        if (machine) for (const side of [-1, 1]) {
          const at = 480 + side * 53;
          path(c, [[machine.x + side * 20, machine.y + 8], [at, 444], [at, 501]], '#142d35', 5);
          path(c, [[machine.x + side * 20, machine.y + 8], [at, 444], [at, 501]], run.bridgeRaised ? '#b4ab84' : '#7a8675', 2);
        }
        if (run.bridgeRaised) routeBridge(c, 424, 496, 112, 76, true);
      } else {
        for (let i = 0; i < 4; i++) {
          c.strokeStyle = '#9b8b6455'; c.lineWidth = 2; c.beginPath(); c.ellipse(196, 178, 28 - i * 5, 14 - i * 2, .2, 0, Math.PI * 2); c.stroke();
        }
        path(c, [[216, 186], [244, 202], [262, 200]], '#92876966', 3);
      }
    } else if (lower) {
      for (let y = 105; y < 505; y += 26) {
        const dx = index === 4 ? (y - 105) * .13 : 0;
        path(c, [[217 + dx, y], [246 + dx, y + 11], [275 + dx, y]], '#9b8b6255', 2);
      }
      for (const [x, y] of [[126, 126], [777, 142], [154, 465], [808, 473]]) {
        for (let i = 0; i < 4; i++) {
          const dx = i * 14;
          rect(c, x + dx, y + i % 2 * 9, 24, 5, '#293b39'); rect(c, x + dx, y + i % 2 * 9, 24, 1, '#b0986560');
        }
      }
      if (index === 5 && run.wallBreached) routeRubble(c, 480, 151);
    } else if (index === 6) {
      routeTrack(c, 72, 889, 299);
      for (const y of [86, 498]) {
        rect(c, 286, y, 388, 17, '#1b3038'); rect(c, 289, y + 2, 382, 3, '#6f8074');
        for (let x = 306; x < 655; x += 27) { rect(c, x, y + 6, 17, 5, '#3c5758'); rect(c, x + 3, y + 7, 4, 2, run.gateOpened ? '#c3d1a0' : '#a58a63'); }
      }
      for (const x of [172, 784]) { rect(c, x, 148, 5, 103, '#23373c'); rect(c, x + 1, 149, 2, 100, '#948b663f'); }
    } else if (index === 7) {
      routeTrack(c, 76, 551, 301);
      for (const x of [147, 799]) {
        rect(c, x, 119, 16, 337, '#152f3a'); rect(c, x + 2, 119, 11, 337, '#557e85'); rect(c, x + 4, 119, 3, 337, '#9ab6aa60');
        for (let y = 130; y < 447; y += 31) { rect(c, x - 3, y, 22, 7, '#526b70'); rect(c, x - 2, y, 20, 2, '#b2ac88'); }
      }
      for (let i = 0; i < 7; i++) {
        const y = 113 + i * 54, offset = still ? 0 : Math.floor(time * .008) % 22;
        rect(c, 165, y, 625, 3, '#5c929341');
        for (let x = 180 + offset; x < 780; x += 59) rect(c, x, y, 13, 1, '#b5d1bd39');
      }
      glow(c, 666, 280, 191, run.signalLit ? '#a3ddbd16' : '#578d9c10');
    }
  }
  function railFloor(c, state, time, still) {
    const index = state.room.index;
    rect(c, 29, 29, 902, 542, '#33415545');
    for (const y of [93, 507]) {
      rect(c, 76, y, 808, 5, '#20313a86');
      for (let x = 94; x < 880; x += 48) rect(c, x, y + 1, 19, 2, '#a589633b');
    }
    if (index === 3 || index === 6) {
      const power = num(state.chapter.railPower), energized = power > 0;
      rect(c, 452, 92, 56, 416, energized ? '#70c3cd2e' : '#223840d0');
      for (let y = 96; y < 507; y += 24) {
        rect(c, 452, y, 56, 7, '#354a52');
        rect(c, 454, y + 1, 52, 2, energized ? '#679b9b' : '#697574');
        rect(c, 451, y + 3, 4, 2, '#b8a16c');
        rect(c, 505, y + 3, 4, 2, '#b8a16c');
      }
      for (const x of [462, 493]) {
        rect(c, x - 2, 92, 9, 416, '#20303a');
        rect(c, x, 92, 5, 416, energized ? '#a0e7de' : '#8d8c77');
        rect(c, x, 92, 1, 416, energized ? '#e0fff0' : '#c8b68b');
      }
      if (energized) {
        c.strokeStyle = '#9be4d7b8'; c.lineWidth = 1.5;
        c.strokeRect(452.5, 92.5, 55, 415);
        const offset = still ? 0 : Math.floor(time * .047) % 45;
        for (let y = 108 + offset; y < 492; y += 45) {
          path(c, [[467, y + 5], [480, y - 4], [478, y + 4], [494, y - 5]], '#b8f0dd', 1.5);
        }
        // Mark both approaches, including the side players can cross from.
        for (let y = 116; y < 496; y += 38) for (const x of [446, 511]) {
          path(c, [[x - 2, y + 4], [x + 4, y - 2]], '#e4b77dd0', 2);
        }
      }
      for (const y of [92, 508]) {
        rect(c, 449, y - 4, 62, 8, '#2a3d42');
        rect(c, 453, y - 3, 54, 2, '#b09a6a');
        rect(c, 477, y - 3, 6, 6, energized ? '#b7f0de' : '#886b43');
      }
      const railSwitch = values(state.interactables).find(item => item.kind === 'rail-switch');
      if (railSwitch) {
        const x = num(railSwitch.x), y = num(railSwitch.y);
        const cable = [[x, y + 4], [x, y + 30], [x < 480 ? 452 : 508, y + 30]];
        path(c, cable, '#253a40', 7);
        path(c, cable, energized ? '#8cd4ca' : '#9c7d50', 2);
      }
      if (index === 6) {
        for (const x of [315, 645]) {
          rect(c, x - 47, 71, 94, 12, '#263c44');
          rect(c, x - 43, 74, 86, 2, '#8a795c');
          for (let dx = -32; dx <= 32; dx += 16) rect(c, x + dx, 77, 6, 2, '#6a948e');
        }
      }
      return;
    }
    // These old ties frame the route without marking a live hazard.
    const trackY = index === 4 ? 329 : index === 5 ? 415 : 326;
    const end = index === 4 ? 784 : index === 5 ? 624 : 892;
    for (let x = 76; x < end; x += 22) {
      rect(c, x, trackY - 17, 7, 34, '#41474588');
      rect(c, x + 1, trackY - 16, 4, 32, '#88775b78');
    }
    for (const y of [trackY - 11, trackY + 8]) {
      rect(c, 69, y, end - 69, 4, '#283a3f');
      rect(c, 69, y, end - 69, 1, '#a0916e91');
      if (index === 4) {
        path(c, [[end - 3, y + 1], [end + 9, y + 4], [end + 17, y - 1]], '#a68d60', 3);
        path(c, [[end + 58, y + 4], [end + 68, y + 1], [886, y + 1]], '#827e65', 3);
      }
    }
  }
  function storyCanal(state) {
    return state.mode === 'chapter' && state.chapter?.id === 'chapter3' && state.room?.index === 1;
  }
  function storyFloatingBox(p, state) {
    return storyCanal(state) && /^story-float-[0-2]$/.test(p.id);
  }
  function storyFloat(c, p, state, time, still) {
    const x = num(p.x), y = num(p.y), afloat = num(state.chapter.water) >= 1;
    // The deck is the same size as the walkable bridge, drawn at the physics
    // position. The water ripples move; the collision surface never bobs away.
    const width = 62, height = 72;
    if (afloat) {
      const swell = still ? 0 : Math.sin(time * .002 + x) * 2;
      ellipse(c, x, y + 35, 35 + swell, 6, '#8bc8cd45');
      path(c, [[x - 31, y + 37], [x, y + 41 + swell], [x + 31, y + 37]], '#b9dfd15e', 1);
    }
    rect(c, x - width / 2 - 2, y - height / 2 + 3, width + 4, height, '#1b3034');
    rect(c, x - width / 2, y - height / 2, width, height, '#94754b');
    for (let i = 0; i < 6; i++) {
      const py = y - 35 + i * 12;
      rect(c, x - 30, py, 60, 10, i % 2 ? '#96764c' : '#a18458');
      rect(c, x - 29, py, 58, 1, '#cfb580');
      rect(c, x - 20 + i % 3 * 9, py + 6, 16, 1, '#6b543f');
    }
    for (const dx of [-24, 22]) {
      rect(c, x + dx, y - 34, 3, 68, '#4c6261');
      for (const dy of [-29, 27]) rect(c, x + dx, y + dy, 3, 3, '#b4c1a3');
    }
    for (const dy of [-27, 27]) {
      path(c, [[x - 31, y + dy], [x + 31, y + dy]], '#d4bd89', 2);
    }
    if (!afloat) {
      path(c, [[x - 24, y - 35], [x - 32, y - 54], [x - 32, y - 80]], '#b5a07877', 2);
    }
  }
  function storyRailFloor(c, state, high) {
    const index = state.room.index, run = state.chapter;
    const last = run.id === 'chapter4_2' ? 5 : 1;
    if (index > last) return;
    for (let x = 80; x < 895; x += 25) {
      rect(c, x, 283, 8, 35, '#262f30');
      rect(c, x + 1, 283, 6, 2, '#9b84565c');
    }
    for (const y of [288, 308]) {
      rect(c, 72, y, 818, 4, '#202f35');
      rect(c, 73, y, 816, 1, '#ada58288');
    }
    if (run.id === 'chapter4_2' && index === 4) {
      // This central furnace span is exactly where the car can take pulse
      // damage. The approach tracks remain visibly safe to stop on.
      rect(c, 360, 260, 300, 80, high ? '#b24b2848' : '#1b252c8c');
      for (const x of [360, 660]) {
        rect(c, x - 4, 249, 8, 102, '#313b3d');
        rect(c, x - 2, 251, 3, 98, high ? '#eac087' : '#917b58');
      }
      for (let x = 372; x < 650; x += 21) {
        rect(c, x, 263, 10, 3, high ? '#e89b69' : '#816949');
        rect(c, x, 334, 10, 3, high ? '#e89b69' : '#816949');
      }
    }
  }
  function storyCart(c, state, still, viewTop) {
    const run = state.chapter;
    if (!storyCartChapter(state) || run.cartRoom !== state.room.index) return;
    const x = num(run.cartX), y = 300, hp = Math.max(0, num(run.cartHp));
    const arrived = run.id === 'chapter4_2' ? run.cartRoom === 5 && x >= 680 : run.cartRoom === 1 && x >= 260;
    const running = state.status === 'playing' && hp > 0 && values(run.clues).includes('rolling') && !arrived;
    const waiting = running && run.id === 'chapter4_2' && run.cartRoom === 3 && x >= 740 &&
      (!values(run.clues).includes('code-set') || num(run.pulse) >= (values(state.runBuffs).includes('pulsering') ? 5.2 : 4));
    const moving = running && !waiting;
    const empty = run.id === 'chapter4_4' && values(run.clues).includes('core-taken');
    const hot = run.id === 'chapter4_2' && run.cartRoom === 4 && x >= 360 && x <= 660 &&
      num(run.pulse) >= (values(state.runBuffs).includes('pulsering') ? 5.2 : 4);
    const angle = moving && !still ? x * .09 : 0;
    shadow(c, x, y + 12, 64, .4);
    for (const dx of [-43, 42]) {
      ellipse(c, x + dx, y + 16, 11, 10, '#14282e');
      ellipse(c, x + dx, y + 16, 8, 7, '#738075');
      for (const a of [angle, angle + Math.PI / 2]) path(c,
        [[x + dx - Math.cos(a) * 6, y + 16 - Math.sin(a) * 6], [x + dx + Math.cos(a) * 6, y + 16 + Math.sin(a) * 6]], '#d0bc88', 1.5);
      rect(c, x + dx - 1, y + 15, 3, 3, '#e1cca0');
    }
    rect(c, x - 61, y - 7, 123, 22, '#1d3037');
    rect(c, x - 58, y - 8, 117, 17, '#74715a');
    rect(c, x - 59, y - 9, 119, 3, '#be9f6d');
    rect(c, x - 55, y + 4, 111, 4, '#8e7756');
    for (const dx of [-50, -23, 8, 48]) rect(c, x + dx, y - 4, 4, 10, '#c1ac7f');
    rect(c, x - 33, y - 34, 64, 28, '#304448');
    rect(c, x - 30, y - 34, 58, 5, '#8d9680');
    rect(c, x - 24, y - 29, 46, 20, '#1c343c');
    if (!empty) {
      glow(c, x - 1, y - 25, 61, hot ? '#f2a36652' : '#eac27530');
      crystal(c, x - 1, y - 25, 1.9, hot ? '#ffca83' : '#e6c27f');
      for (const dx of [-23, 17]) rect(c, x + dx, y - 35, 5, 27, '#b6a579');
      path(c, [[x - 21, y - 34], [x - 1, y - 43], [x + 20, y - 34]], '#718a80', 3);
    } else rect(c, x - 14, y - 20, 26, 4, '#75867c');
    // Tao's seat and cap distinguish the core carrier from the rescue wagon.
    rect(c, x + 34, y - 23, 17, 14, '#435a57');
    rect(c, x + 36, y - 35, 12, 14, '#d4b087');
    rect(c, x + 34, y - 38, 17, 5, '#697e77');
    rect(c, x + 37, y - 40, 11, 3, '#b5b392');
    path(c, [[x + 43, y - 18], [x + 53, y - 15], [x + 56, y - 20]], '#d4b087', 3);
    if (hp < 8) path(c, [[x - 43, y - 5], [x - 37, y], [x - 41, y + 5], [x - 33, y + 8]], '#283a37', 2);
    const color = hot || hp < 4.2 ? '#e9a17c' : '#bdd8ba';
    const top = Math.max(num(viewTop) + 24, y - 72);
    const status = hp <= 0 ? '损坏' : empty ? '已取芯' : hot ? '受热' : arrived ? '已停靠' : waiting ? '等放行' : moving ? '行驶中' : '停车';
    label(c, '运芯车 · ' + status, x, top - 9, color, 10);
    bar(c, x, top + 3, 84, hp / 14, color, 4);
  }
  function storyWash(c, state, time) {
    const run = state.chapter || {}, id = String(run.id || ''), room = state.room || {};
    const cool = id.startsWith('chapter2') || id === 'secret_unlisted' ? '#12324655' : id.startsWith('chapter3') ? '#12383a44' : id.startsWith('chapter4') ? '#3a241844' : '#24304444';
    rect(c, 0, 0, W, H, cool);
    if (storyCanal(state)) {
      rect(c, 390, 28, 180, 544, '#142d36');
      rect(c, 395, 29, 170, 542, run.water > 0 ? '#205364' : '#233c43');
      for (const x of [384, 570]) {
        rect(c, x, 28, 6, 544, '#798a7b');
        rect(c, x + 1, 28, 2, 544, '#b5b79769');
      }
      if (run.water > 0) {
        rect(c, 390, 28, 180, 544, run.water === 2 ? '#1c6e8a55' : '#1c6e8a33');
        const flow = Math.floor(time * .014) % 32;
        for (let y = 55; y < 545; y += 34) for (const x of [411, 469, 531]) {
          rect(c, x, y + flow, 18, 1, '#9bc5c046');
        }
        for (const x of [370, 570]) {
          rect(c, x, 264, 20, 72, '#657b70');
          for (let y = 266; y < 336; y += 12) rect(c, x, y, 20, 2, '#bdad81');
        }
      }
    } else if (room.deep && run.water > 0) {
      const depth = run.water === 1 ? 150 : 250;
      rect(c, 40, H - depth, W - 80, depth - 40, run.water === 2 ? '#1c6e8a55' : '#1c6e8a33');
    }
    const high = (num(run.pulse) % 7) >= (values(state.runBuffs).includes('pulsering') ? 5.2 : 4);
    if (room.hot && high && (id.startsWith('chapter4') || id === 'chapter5_2')) {
      alpha(c, .18 + Math.sin(time * .01) * .05, () => rect(c, 0, 0, W, H, '#ff6a3a'));
    }
    if (storyCartChapter(state)) storyRailFloor(c, state, high);
  }
  function darkExpedition(state, dispatch) {
    return state.mode === 'random' && (state.room?.mood === 'dark' || !!dispatch?.arena);
  }
  function storyDarkness(c, state, dispatch) {
    const room = state.room || {}, run = state.chapter || {};
    const expeditionDark = darkExpedition(state, dispatch);
    if (!room.dark && !expeditionDark) return;
    if (!expeditionDark && String(run.id) === 'chapter5_3') {
      const ending = run.ending || (state.unlocks && state.unlocks.dawnEnding) || '';
      if (ending === 'true') return;
      if (ending === 'normal' && num(room.index) <= 1) return;
    }
    const lights = [];
    if (expeditionDark) roomPlayers(state).forEach(p => lights.push([num(p.x), num(p.y), 120]));
    if (run.lit && run.oil > 0) {
      if (run.hung === room.index) {
        const stand = values(state.interactables).find(item => item.kind === 'story-lantern' || item.kind === 'story-flame');
        lights.push([stand ? num(stand.x) : 480, stand ? num(stand.y) : 180, 170]);
      } else values(state.players).forEach(p => {
        if (!run.bearer || p.id === run.bearer) lights.push([num(p.x), num(p.y), values(state.runBuffs).includes('bluehood') ? 210 : 158]);
      });
    }
    values(state.interactables).filter(item => item.lamp).forEach(item => lights.push([num(item.x), num(item.y), 46]));
    if (dispatch?.arena) {
      if (dispatch.phase === 'light') dispatch.lights.forEach(point => lights.push([point.x, point.y, point.r]));
      // Overlapping lamps and allied pools stay lit instead of cancelling.
      if (!dispatchFog) dispatchFog = scratchCanvas(W, H);
      const mask = dispatchFog.getContext('2d');
      mask.clearRect(0, 0, W, H);
      rect(mask, 0, 0, W, H, '#05080fe0');
      mask.save(); mask.globalCompositeOperation = 'destination-out';
      for (const [x, y, radius] of lights) {
        mask.beginPath(); mask.arc(x, y, radius, 0, Math.PI * 2); mask.fill();
      }
      mask.restore(); c.drawImage(dispatchFog, 0, 0);
      return;
    }
    c.save();
    c.beginPath(); c.rect(0, 0, W, H);
    for (const [x, y, radius] of lights) { c.moveTo(x + radius, y); c.arc(x, y, radius, 0, Math.PI * 2, true); }
    c.fillStyle = expeditionDark ? '#05080fe0' : '#04070eeb';
    c.fill('evenodd');
    c.restore();
  }
  function storyMap(c, state) {
    const rooms = values(state.rooms).filter(room => Number.isFinite(room.gx) && Number.isFinite(room.gy));
    if (!rooms.length || !state.chapter) return;
    const run = state.chapter, current = state.room && state.room.index;
    const visible = rooms.filter(room => room.visited || room.discovered || teammateInRoom(state, room.index));
    const left = 752, top = 18, width = 190, height = 162;
    const minX = Math.min(...rooms.map(room => room.gx)), maxX = Math.max(...rooms.map(room => room.gx));
    const minY = Math.min(...rooms.map(room => room.gy)), maxY = Math.max(...rooms.map(room => room.gy));
    const spacing = Math.min(34, 140 / Math.max(1, maxX - minX), 70 / Math.max(1, maxY - minY));
    const points = new Map(visible.map(room => [room.index, { room, x: left + width / 2 + (room.gx - (minX + maxX) / 2) * spacing, y: top + 78 + (room.gy - (minY + maxY) / 2) * spacing }]));
    c.save(); rect(c, left, top, width, height, '#102433ee'); c.strokeStyle = '#8eb4c880'; c.lineWidth = 1; c.strokeRect(left + .5, top + .5, width - 1, height - 1);
    label(c, String(state.mission && state.mission.name || '灯路').replace(/^第.章 · /, ''), left + 12, top + 15, '#d5ecff', 9, 'left');
    const markDispatch = values(state.preparations && state.preparations.p1 && state.preparations.p1.upgrades).includes('dispatch') || values(state.preparations && state.preparations.p2 && state.preparations.p2.upgrades).includes('dispatch');
    for (const room of visible) {
      if (!room.visited) continue;
      const point = points.get(room.index);
      for (const nextIndex of values(room.neighbors)) {
        const next = points.get(nextIndex); if (!next) continue;
        path(c, [[point.x, point.y], [next.x, next.y]], '#7f9aaa88', 2);
      }
    }
    for (const room of visible) {
      const point = points.get(room.index), active = room.index === current, size = active ? 14 : 10;
      rect(c, point.x - size / 2 - 2, point.y - size / 2 - 2, size + 4, size + 4, '#102433');
      rect(c, point.x - size / 2, point.y - size / 2, size, size, active ? '#d7ecff' : room.dark ? '#24506a' : '#6e8b86');
      if (markDispatch && room.terminal) {
        path(c, [[point.x, point.y - 8], [point.x + 5, point.y], [point.x, point.y + 8], [point.x - 5, point.y], [point.x, point.y - 8]], '#f2d48a', 1.5);
      }
    }
    mapTeammates(c, state, points);
    mapRailAlly(c, state, points);
    label(c, state.objective || '', left + 12, top + height - 28, '#c9d8c4', 8, 'left');
    label(c, run.lit ? `灯油 ${Math.ceil(num(run.oil))}` : run.alerted ? '已惊动' : `${rooms.filter(room => room.visited).length} / ${rooms.length}`, left + 12, top + height - 12, '#9eb0b8', 8, 'left');
    c.restore();
  }
  function rescueWater(state) {
    if (state.rescue?.phase !== 'escort' || state.status !== 'playing') return 'low';
    const pulse = num(state.rescue.water);
    return pulse >= 3.6 ? 'surge' : pulse >= 2.5 ? 'warning' : 'low';
  }
  function rescueTrack(c, gates) {
    const hub = [480, 300];
    for (const gate of gates) {
      const dx = Math.sign(gate.x - hub[0]), dy = Math.sign(gate.y - hub[1]);
      if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
      const length = Math.hypot(gate.x - hub[0], gate.y - hub[1]) + 16;
      for (let offset = 0; offset < length; offset += 24) {
        const x = hub[0] + dx * offset, y = hub[1] + dy * offset;
        rect(c, x - (dy ? 24 : 4), y - (dx ? 24 : 4), dy ? 48 : 8, dx ? 48 : 8, '#363f37');
        rect(c, x - (dy ? 23 : 3), y - (dx ? 23 : 3), dy ? 44 : 4, dx ? 44 : 4, '#736651');
      }
      for (const side of [-13, 13]) {
        const x = hub[0] - dy * side, y = hub[1] + dx * side;
        path(c, [[x, y], [x + dx * length, y + dy * length]], '#273634', 6);
        path(c, [[x, y], [x + dx * length, y + dy * length]], '#95866c', 2);
      }
    }
    rect(c, 453, 273, 54, 54, '#283b37'); rect(c, 457, 277, 46, 46, '#586c5e');
    rect(c, 463, 283, 34, 34, '#354b43'); rect(c, 468, 288, 24, 3, '#879788');
  }
  function rescueCanal(c, state, time, still, actor) {
    // Keep the wash exactly on the surge collision region.
    const left = 380, right = 580, top = 70, bottom = 530;
    const phase = rescueWater(state);
    const water = phase === 'surge' ? '#2f7587' : phase === 'warning' ? '#3f6267' : '#254650';
    const edge = phase === 'surge' ? '#c0edf0' : phase === 'warning' ? '#f0cc85' : '#748f89';
    rect(c, left - 13, top - 11, right - left + 26, bottom - top + 22, '#203736');
    rect(c, left, top, right - left, bottom - top, water);
    c.save();
    c.beginPath(); c.rect(left, top, right - left, bottom - top); c.clip();
    if (phase !== 'surge') {
      for (let y = 94; y < bottom; y += 40) {
        rect(c, left, y, right - left, 2, '#81a89b20');
        rect(c, 449, y + 2, 62, 15, '#182e3a32');
      }
    }
    const drift = still ? 0 : time * (phase === 'surge' ? .14 : .025);
    for (let i = 0; i < 30; i++) {
      const x = left + 12 + (i * 67) % 167, y = top + (i * 29 + drift) % (bottom - top);
      const tint = phase === 'surge' ? i % 3 ? '#bcf3ee89' : '#dff9eebd' : '#8dc8bf49';
      path(c, [[x, y], [x + 9, y + 3], [x + 20, y + 2]], tint, phase === 'surge' ? 2 : 1);
    }
    c.restore();
    for (const x of [left, right]) {
      rect(c, x === left ? x - 9 : x, top, 9, bottom - top, '#475f5c');
      for (let y = top + 7; y < bottom - 6; y += 28) rect(c, x === left ? x - 8 : x + 1, y, 7, 3, '#899483');
    }
    c.save();
    if (phase === 'warning') c.setLineDash([7, 5]);
    c.strokeStyle = edge; c.lineWidth = phase === 'low' ? 1 : 2;
    c.strokeRect(left + .5, top + .5, right - left - 1, bottom - top - 1);
    c.restore();
    if (actor && state.rescue.phase === 'escort') {
      const x = Math.max(334, Math.min(626, actor.x));
      const y = actor.y < 310 ? actor.y + 67 : actor.y - 78;
      const next = phase === 'surge' ? '泄洪中' : phase === 'warning' ? '即将泄洪' : '退潮';
      rect(c, x - 43, y - 10, 86, 20, '#112832eb');
      label(c, next, x, y, edge, 13);
    }
  }
  function rescueFloor(c, state, time, still, actor) {
    if (state.mode !== 'rescue' || !state.rescue) return;
    const index = state.room.index;
    const tint = ['#2c524442', '#183d5355', '#5e513937', '#5e4a3638', '#5e4a3638', '#5e4a3638', '#632e293d'][index];
    if (tint) rect(c, 28, 28, W - 56, H - 56, tint);
    if (index === 1) rescueCanal(c, state, time, still, actor);
    else if (index >= 3 && index <= 5) rescueTrack(c, values(state.portals));
  }
  function chapterFloor(c, state, time, still, endingAge) {
    if (state.mode !== 'chapter') return;
    if (state.chapter && /^(chapter[2-5]|secret_)/.test(String(state.chapter.id || ''))) { storyWash(c, state, time); return; }
    if (trainChapter(state)) { trainFloor(c, state, time, still, endingAge); return; }
    if (routeChapter(state)) { routeFloor(c, state, time, still); return; }
    if (railChapter(state)) { railFloor(c, state, time, still); return; }
    const index = num(state.room && state.room.index), run = state.chapter || {};
    // Recessed copper conduits and cooling channels belong to the floor; their
    // low contrast leaves the engine's actual cover and attack shapes readable.
    if (index > 0) {
      for (const y of [92, 508]) {
        rect(c, 82, y, 796, 10, '#263c36'); rect(c, 84, y + 2, 792, 3, '#806347');
        rect(c, 84, y + 5, 792, 2, '#433e31');
        for (let x = 96; x < 880; x += 64) { rect(c, x, y, 8, 10, '#a07b51'); rect(c, x + 2, y + 1, 2, 2, '#c9a36a'); }
      }
      for (const x of [115, 845]) {
        rect(c, x - 16, 265, 32, 70, '#23352f');
        for (let y = 269; y < 333; y += 8) rect(c, x - 13, y, 26, 3, '#536053');
      }
    }
    if (index === 2 || index === 3) {
      const flowing = !!run.sluiceOpen;
      for (const y of [172, 420]) {
        rect(c, 120, y, 720, 16, '#1c3532'); rect(c, 124, y + 3, 712, 9, flowing ? '#427c79' : '#2c4740');
        if (flowing) for (let x = 132; x < 833; x += 35) rect(c, x + (time * .012) % 22, y + 5, 12, 2, '#a8ccc078');
      }
    }
    if (index === 4) {
      c.strokeStyle = run.fireTaken ? '#746a4d55' : '#c297514d'; c.lineWidth = 3;
      c.beginPath(); c.ellipse(660, 300, 128, 83, 0, 0, Math.PI * 2); c.stroke();
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; rect(c, 657 + Math.cos(a) * 135, 298 + Math.sin(a) * 89, 6, 4, '#8d7752'); }
    }
  }
  function openingSignal(c, signal, still) {
    const { x, y, out, dimming } = signal;
    const lit = signal.lit || (still && !out);
    shadow(c, x, y, 17, .25);
    rect(c, x - 13, y - 4, 26, 9, '#34483c');
    rect(c, x - 6, y - 55, 12, 53, '#60533e');
    rect(c, x - 5, y - 53, 3, 50, '#a48758');
    rect(c, x - 14, y - 64, 28, 23, '#1c3334');
    rect(c, x - 11, y - 62, 22, 17, '#78684b');
    rect(c, x - 8, y - 59, 16, 12, lit ? '#e6b96c' : '#293d3a');
    rect(c, x - 5, y - 58, 4, 9, lit ? '#ffdf9a' : '#42564c');
    if (lit) {
      glow(c, x, y - 53, 58, '#ebbd793b');
      for (const side of [-1, 1]) path(c, [[x + side * 21, y - 48], [x + side * 27, y - 53], [x + side * 22, y - 59]], '#e0bd78', 2);
    }
    if (!out || dimming) label(c, out ? '信号熄灭' : '求援灯', x, y - 81, lit ? '#f4ce91' : '#aab9aa', 13);
  }
  function openingSignalCue(c, signal, view, still) {
    if (!signal || !view || view.w >= W || signal.out && !signal.dimming) return;
    const right = signal.x > view.x + view.w - 32, left = signal.x < view.x + 32;
    if (!right && !left) return;
    const x = right ? view.w - 50 : 50, y = Math.round(view.h * .49);
    const lit = signal.lit || (still && !signal.out);
    const color = lit ? '#f4ce91' : '#adbbac';
    rect(c, x - 43, y - 13, 86, 26, '#152c30eb');
    rect(c, x - 43, y + 11, 86, 2, lit ? '#a7845a' : '#4b6460');
    rect(c, x - 33, y - 4, 7, 8, color);
    label(c, signal.out ? '信号熄灭' : '求援灯', x + 3, y, color, 12);
    const edge = right ? x + 35 : x - 38, direction = right ? 1 : -1;
    path(c, [[edge - direction * 4, y - 4], [edge, y], [edge - direction * 4, y + 4]], color, 1.5);
  }
  function openingWash(c, wash, valve, time, still) {
    const { x, y, r, active } = wash;
    const nozzle = { x: x - r + 10, y };
    ellipse(c, x, y + 10, r * .86, r * .34, '#6f9eaa2e');
    ellipse(c, x - 18, y + 6, r * .36, 12, '#c5e7ea24');
    c.save(); c.setLineDash([8, 12]);
    path(c, [[valve.x + 8, valve.y + 14], [valve.x + 36, y + 12], [nozzle.x, y + 8], [x - 36, y + 8]], '#8fbfb888', 3);
    c.restore();
    label(c, '浅水 · 战斗用', x, y + r * .42, '#b7d4cf', 11);
    const pipe = [[valve.x, valve.y], [valve.x, y], [nozzle.x, y]];
    path(c, pipe, '#253f43', 8);
    path(c, pipe, active ? '#6ca8ae' : '#57706b', 2);
    rect(c, nozzle.x - 5, y - 14, 12, 28, '#365350');
    rect(c, nozzle.x + 2, y - 10, 4, 20, active ? '#99c9c6' : '#6a8177');
    c.save();
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    if (active) { c.fillStyle = '#73b5b72d'; c.fill(); }
    else c.setLineDash([5, 8]);
    c.strokeStyle = active ? '#9bd1ccba' : '#8ab3a16d'; c.lineWidth = active ? 2 : 1.5; c.stroke();
    c.restore();
    if (!active) return;
    const ripple = still ? 0 : time / 13 % 21;
    for (const [index, offset] of [-.48, -.25, 0, .25, .48].entries()) {
      const reach = r * (1.63 - Math.abs(offset) * .67);
      const endX = nozzle.x + reach, endY = y + r * offset;
      path(c, [[nozzle.x, y], [endX, endY]], '#88c4c33a', 4);
      for (let step = 0; step < 5; step++) {
        const t = (.15 + step * .15 + ((ripple + index * 3) % 21) / 135);
        rect(c, nozzle.x + reach * t, y + (endY - y) * t, 10, 2, '#b1ddddad');
      }
    }
  }
  function openingValve(c, valve, wash, local) {
    const { x, y } = valve;
    const near = local && !local.downed && !local.carry && Math.hypot(local.x - x, local.y - y) < 84;
    const color = wash.active ? '#a4d6d1' : wash.ready ? '#c6c887' : '#78918a';
    shadow(c, x, y, 22, .28);
    rect(c, x - 19, y - 11, 38, 18, '#243c3b');
    rect(c, x - 16, y - 10, 32, 4, '#718479');
    rect(c, x - 3, y - 22, 6, 17, '#999271');
    path(c, [[x, y - 18], [x + (wash.active ? 13 : -13), y - 32]], '#b99668', 4);
    rect(c, x - 15, y - 3, 6, 4, color);
    if (near) label(c, wash.active ? '冷水冲洗' : wash.ready ? 'E · 放冷水' : '阀门回水', x, y + 19, color, 12);
    else label(c, '冲洗阀', x, y + 18, '#aebba2', 10);
  }
  function inspectionPose(scene, time, reducedMotion) {
    const cargo = scene.phase === 'cargo';
    const age = cargo ? 0 : Number.isFinite(scene.releasedAt) && !reducedMotion ? Math.max(0, time - scene.releasedAt) : 10;
    const travel = cargo ? 0 : Math.min(1, Math.max(0, (age - .35) / 2.4));
    const x = scene.worker.x + (scene.shelter.x - scene.worker.x) * travel;
    const y = scene.worker.y + (scene.shelter.y - scene.worker.y) * travel;
    return { cargo, age, x, y, gait: travel > 0 && travel < 1 ? Math.sin(travel * Math.PI * 14) : 0 };
  }
  function inspectionFloor(c, scene, pose, boss) {
    const { worker, crate, shelter, phase } = scene;
    const color = pose.cargo ? '#a87460' : phase === 'recognized' ? '#8fb69f' : '#858c7d';
    rect(c, worker.x - 29, worker.y - 21, 58, 45, '#213b40');
    rect(c, worker.x - 24, worker.y + 18, 48, 3, color);
    for (const side of [-1, 1]) {
      const x = worker.x + side * 26;
      rect(c, x - 2, worker.y - 22, 4, 44, color);
      rect(c, x - 5, worker.y - 21, 10, 4, '#c1ac86');
    }
    rect(c, shelter.x - 23, shelter.y - 15, 46, 28, '#21393c');
    rect(c, shelter.x - 20, shelter.y + 10, 40, 3, '#718b75');
    for (const x of [shelter.x - 14, shelter.x + 4]) rect(c, x, shelter.y + 15, 10, 2, '#77938488');
    rect(c, crate.x - 26, crate.y - 13, 52, 34, '#233b3e');
    rect(c, crate.x - 22, crate.y - 20, 44, 36, '#5e6353');
    rect(c, crate.x - 20, crate.y - 17, 40, 28, '#8b8467');
    for (const x of [crate.x - 16, crate.x + 12]) rect(c, x, crate.y - 17, 4, 28, '#565c56');
    path(c, [[crate.x - 17, crate.y + 8], [crate.x + 17, crate.y - 16]], '#6e705e', 3);
    label(c, phase === 'recognized' && pose.age < 3.1 ? '识别 · 货箱' : '货箱', crate.x, crate.y + 30, phase === 'recognized' ? '#b8cc9d' : '#a7ac96', 11);
    if (!boss) return;
    const head = [boss.x, boss.y - 24];
    if (pose.cargo || pose.age < .36) {
      const pull = pose.cargo ? 0 : Math.min(1, pose.age / .36);
      const end = [worker.x + (head[0] - worker.x) * pull, worker.y - 12 + (head[1] - worker.y + 12) * pull];
      path(c, [head, end], '#24363c', 5);
      c.save(); c.setLineDash([5, 4]);
      path(c, [head, end], '#c0a082', 2);
      c.restore();
      path(c, [[end[0] - 7, end[1] - 3], [end[0], end[1] + 2], [end[0] + 4, end[1] - 3]], '#d5b08b', 2);
    } else if (phase === 'recognized' && pose.age < 3) {
      path(c, [head, [crate.x, crate.y - 12]], '#9bc5a678', 2);
      for (const side of [-1, 1]) path(c, [[crate.x + side * 22, crate.y - 22], [crate.x + side * 26, crate.y - 22], [crate.x + side * 26, crate.y - 12]], '#b5cc9c', 2);
    }
  }
  function revisionCues(c, state, time, still) {
    const chapter = state.chapter, room = state.room?.index, id = chapter?.id;
    if (id === 'chapter3_4' && room === 1 && chapter.link >= 1) {
      const x = 480, y = 168;
      const held = chapter.link >= 2;
      const mine = chapter.hung === 1;
      const steady = held || mine;
      rect(c, x - 8, y - 18, 16, 22, '#24383a');
      rect(c, x - 5, y - 15, 10, 12, steady ? (held ? '#d7e7b8' : '#e6c98a') : '#5c6a62');
      if (steady) glow(c, x, y - 8, 28, held ? '#d5e7a833' : '#e6c98a33');
      label(c, held ? '闸灯稳住' : mine ? '这一头合上了' : '这边还没合', x, y + 16, held ? '#d5e7b4' : mine ? '#e6d2a4' : '#c9b49a', 12);
    }
    const trial = values(state.interactables).find(item => item.kind === 'story-trial');
    if (trial && id === 'chapter5' && room === 0) {
      const live = Number.isFinite(trial.readyAt) && time / 1000 < trial.readyAt;
      rect(c, trial.x - 16, trial.y - 28, 32, 18, '#243236');
      rect(c, trial.x - 10, trial.y - 24, 8, 8, live ? '#f3d48a' : '#3d4c45');
      rect(c, 780, 150, 10, 16, '#2a3330');
      rect(c, 782, 152, 6, 8, '#241c18');
      label(c, live ? '中继回应' : '试灯待命', trial.x, trial.y + 22, live ? '#f0d7a4' : '#aeb8a4', 12);
      label(c, '下一站仍暗', 800, 132, '#8d968c', 11);
    }
    if (id === 'chapter2_3' && room === 0) {
      const x = 560, y = 250;
      rect(c, x - 8, y - 22, 16, 22, '#6d5a48');
      rect(c, x - 14, y - 8, 10, 8, '#c7a56a');
      rect(c, x - 12, y - 6, 6, 5, '#e6d2a4');
      rect(c, 700, 150, 14, 18, '#1d3338');
      rect(c, 703, 153, 8, 8, still || Math.floor(time / 400) % 2 === 0 ? '#8fd0ea' : '#245868');
      label(c, '两手抱着油壶', x, y + 18, '#e6d7b8', 11);
    }
    if (id === 'chapter5_3' && room === 3) {
      const travel = still ? 1 : Math.min(1, (time / 1000 % 7) / 4.5);
      const x = 300 + travel * 220, y = 360;
      rect(c, x - 5, y - 16, 10, 14, '#8d735c');
      rect(c, x - 4, y - 22, 8, 7, '#e4c7a4');
      rect(c, 560, 250, 12, 28, '#5c5344');
      rect(c, 562, 246, 8, 8, '#f0d48a');
      glow(c, 566, 250, 30, '#f0d48a33');
      label(c, travel > .92 ? '小林走到灯下' : '小林自己走', x, y + 16, '#f0e2c4', 11);
    }
  }
  function inspectionWorker(c, scene, pose) {
    chapterEndingCivilian(c, pose.x, pose.y, 'helper', pose.gait, true);
    if (pose.cargo) {
      path(c, [[pose.x - 11, pose.y - 14], [pose.x + 10, pose.y - 10]], '#c29b73', 4);
      rect(c, pose.x - 3, pose.y - 14, 7, 7, '#ead1a2');
      label(c, '扫描 · 货物', pose.x, pose.y - 49, '#f0b291', 13);
    } else {
      const recovered = pose.age >= 3;
      const text = recovered ? '巡线工 · 已脱险' : pose.age < 1.35 ? '松钩 · 靴子落地' : '自己走下秤台';
      label(c, text, pose.x, pose.y - 47, '#bcdaaf', 12);
      if (pose.age > .28 && pose.age < 1.9) {
        ellipse(c, pose.x - 7, pose.y + 16, 8, 3, '#e6d3ae');
        ellipse(c, pose.x + 8, pose.y + 16, 8, 3, '#e6d3ae');
      }
    }
  }
  function dispatchFloor(c, scene, state, time) {
    if (scene.station) {
      const hubX = W / 2, hubY = 368;
      ellipse(c, hubX, 329, 150, 58, '#2a423e56');
      for (const item of state.interactables) {
        if (item.kind !== 'dispatch-light' && item.kind !== 'dispatch-vent') continue;
        const light = item.kind === 'dispatch-light', on = scene.circuit === (light ? 'light' : 'vent');
        const cable = [[item.x, item.y + 12], [item.x, hubY], [hubX, hubY]];
        path(c, cable, '#132b2b', 8);
        path(c, cable, on ? (light ? '#cbab69' : '#76b2a7') : '#597169', 2);
      }
      rect(c, hubX - 14, hubY - 8, 28, 16, '#1b3636');
      rect(c, hubX - 11, hubY - 6, 22, 3, '#809183');
      rect(c, hubX - 3, hubY, 6, 4, scene.circuit === 'off' ? '#796f53' : '#a6bb91');
    }
    if (!scene.arena) return;
    for (const { x, y, r } of scene.lights) {
      if (scene.phase === 'light') {
        glow(c, x, y, r, '#e5b76527');
        lantern(c, x, y, time, .9);
      } else {
        rect(c, x - 7, y - 7, 14, 14, '#263c3b');
        rect(c, x - 5, y - 5, 10, 10, '#685c46');
      }
    }
    const { x, y } = scene.vent;
    rect(c, x - 28, y - 18, 56, 36, '#263d3e');
    rect(c, x - 25, y - 16, 50, 3, '#7b8f87');
    for (let i = -17; i < 20; i += 8) rect(c, x + i, y - 10, 3, 20, '#82938a');
  }
  function dispatchVentCue(c, scene, time, still) {
    if (!scene?.arena || (scene.phase !== 'warning' && scene.phase !== 'active')) return;
    const { x, y, r } = scene.vent, active = scene.phase === 'active';
    c.save();
    c.strokeStyle = active ? '#a6d0c8' : '#8eaa9d'; c.lineWidth = active ? 2 : 1.5;
    c.setLineDash(active ? [] : [5, 7]);
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
    c.restore();
    const tint = active ? '#b6d6ca' : '#789589';
    for (const offset of [-17, 0, 17]) {
      const lift = active ? 16 + (still ? 1 : Math.sin(time * .011 + offset) * 4) : 5;
      path(c, [[x + offset, y + 4], [x + offset - 3, y - lift / 2], [x + offset + 2, y - lift]], tint, 1.5);
    }
  }
  function expeditionFloor(c, state, time, still, dispatch) {
    if (state.mode !== 'random') return;
    if (dispatch) dispatchFloor(c, dispatch, state, still ? 0 : num(state.time) * 1000);
    const room = state.room || {};
    if (room.kind === 'refuge') {
      // Warm woven rugs and a sheltered light give the empty room its pause.
      // They are floor decoration, never new collision or danger geometry.
      glow(c, 480, 286, 245, '#e3b46a17');
      ellipse(c, 480, 305, 175, 91, '#8a785215');
      rect(c, 329, 273, 102, 68, '#4a4c393e'); rect(c, 333, 277, 94, 60, '#6e654836');
      for (const x of [336, 420]) for (let y = 279; y < 336; y += 9) rect(c, x, y, 4, 4, '#9c8c593a');
      for (const side of [-1, 1]) { rect(c, 480 + side * 143 - 18, 213, 36, 9, '#4b594536'); grass(c, 480 + side * 156, 226, '#61744d', 1.2); }
      lantern(c, 480, 245, still ? 0 : time, 1.15);
      return;
    }
    // Quiet edge markings identify the room's former use without announcing
    // an encounter type or drawing false cover on the traversable floor.
    if (room.encounter === 'crossfire') {
      for (const side of [-1, 1]) {
        const x = side < 0 ? 111 : 849;
        path(c, [[x - 12, 108], [x + 12, 131]], '#9276534a', 2);
        path(c, [[x + 12, 108], [x - 12, 131]], '#9276534a', 2);
      }
    } else if (room.encounter === 'bulwark') {
      for (const x of [104, 846]) {
        path(c, [[x, 104], [x, 121], [x + 10, 130], [x + 20, 121], [x + 20, 104], [x, 104]], '#8c8c6255', 2);
        rect(c, x + 9, 109, 2, 13, '#b7a16e3d');
      }
    } else if (room.encounter === 'patrol') {
      for (let i = 0; i < 4; i++) {
        const x = 102 + i * 13, y = 113 + i * 6;
        ellipse(c, x, y, 2, 4, '#ac9e6833'); ellipse(c, x + 5, y + 8, 2, 4, '#ac9e6826');
      }
    }
  }
  function wall(c, w, openingPillar = false) {
    const x = num(w.x), y = num(w.y), width = num(w.w ?? w.width, 32), height = num(w.h ?? w.height, 32);
    if (w.routeGap === true) { routeBridge(c, x, y, width, height, false); return; }
    // The parked rescue cart is painted with the actors; its collision body
    // must not acquire a second masonry sprite underneath it.
    if (w.routeCar === true) return;
    // Beveled cap, recessed masonry and contact shade share the exact existing
    // ground footprint. Surface wear never invents a new piece of cover.
    rect(c, x + 4, y + 7, width, height, '#0d2029a0');
    rect(c, x, y, width, height, '#485c60');
    rect(c, x, y, width, Math.min(height, 6), '#73817c');
    rect(c, x + 1, y + 1, Math.max(1, width - 2), Math.min(2, height), '#94a093');
    rect(c, x, y + Math.min(6, height - 1), width, Math.min(2, height), '#35494d');
    rect(c, x, y + height - Math.min(8, height / 2), width, Math.min(8, height / 2), '#293f47');
    rect(c, x, y, Math.min(3, width), height, '#637871'); rect(c, x + width - Math.min(3, width), y, Math.min(3, width), height, '#293e46');
    for (let ty = y + 9; ty < y + height - 2; ty += 23) {
      const row = Math.floor((ty - y) / 23);
      rect(c, x + 3, ty, Math.max(1, width - 6), 2, '#2e424a');
      rect(c, x + 4, ty + 2, Math.max(1, width - 8), 1, '#56696a');
      for (let tx = x + 18 + (row % 2) * 17; tx < x + width - 3; tx += 36) {
        rect(c, tx, Math.max(y + 8, ty - 18), 2, Math.min(18, ty - y - 7), '#30464d');
        rect(c, tx + 2, Math.max(y + 8, ty - 16), 1, Math.min(15, ty - y - 7), '#5b6d6b');
      }
    }
    if (width > 35 && height > 12) {
      const rand = seedRandom(hash(`${x},${y}`));
      for (let i = 0; i < Math.ceil(width / 46); i++) {
        const px = x + 7 + rand() * (width - 16), py = y + rand() * Math.min(11, height);
        rect(c, px, py, 8, 2, '#7b885e'); rect(c, px + 5, py + 2, 6, 3, '#5e7755');
        if (rand() > .6) rect(c, px + 7, py + 5, 3, 7, '#49674d');
      }
    }
    if (width > 96 && height > 18) for (let bx = x + 22; bx < x + width - 14; bx += 128) {
      rect(c, bx, y + 1, 8, Math.min(17, height - 2), '#3c4d4d'); rect(c, bx + 1, y + 1, 6, 3, '#a18b61');
      rect(c, bx + 2, y + 7, 2, 2, '#c1ac7a'); rect(c, bx + 2, y + 13, 2, 2, '#78817a');
    }
    if (w.corePillar === true) corePillarFace(c, x, y, width, height, openingPillar);
    if (w.routeWall === true) {
      const crack = [[x + width * .42, y + 3], [x + width * .53, y + 14], [x + width * .43, y + 23], [x + width * .57, y + 34], [x + width * .49, y + height - 2]];
      path(c, crack.map(([px, py]) => [px + 2, py]), '#d0aa72', 3);
      path(c, crack, '#132b32', 5);
      path(c, [[x + width * .53, y + 14], [x + width * .74, y + 17], [x + width * .85, y + 10]], '#172f34', 3);
      path(c, [[x + width * .43, y + 23], [x + width * .24, y + 29], [x + width * .15, y + 41]], '#172f34', 3);
      for (const side of [x + 5, x + width - 11]) for (let at = y + 4; at < y + height - 4; at += 13) {
        rect(c, side, at, 6, 8, '#b09b6b'); rect(c, side, at + 4, 6, 4, '#3d4744');
      }
    }
  }

  function corePillarFace(c, x, y, width, height, openingPillar) {
    const center = x + width / 2, base = y + height - 14;
    for (const brace of [y + 10, base]) {
      rect(c, x + 3, brace, width - 6, 7, '#685141');
      rect(c, x + 4, brace, width - 8, 2, '#c3a077');
      for (const rivet of [x + 9, x + width - 12]) rect(c, rivet, brace + 3, 3, 2, '#e0c28a');
    }
    const split = [[center - 7, y + 16], [center + 4, y + 28], [center - 6, y + 36], [center + 3, y + 44], [center - 1, base]];
    path(c, split.map(([px, py]) => [px + 2, py]), '#b08c62', 2);
    path(c, split, '#1b2e32', 4);
    path(c, [[center + 3, y + 27], [center + 15, y + 25], [center + 19, y + 20]], '#25383b', 2);
    path(c, [[center - 6, y + 36], [center - 15, y + 41], [center - 20, y + 39]], '#25383b', 2);
    if (openingPillar) {
      const fracture = [[center - 15, y + 8], [center - 6, y + 19], [center + 4, y + 28], [center - 6, y + 36], [center + 6, y + 46], [center + 1, y + height - 8]];
      path(c, fracture.map(([px, py]) => [px + 3, py]), '#d4a477', 3);
      path(c, fracture, '#1b2b2e', 7);
      path(c, [[center + 3, y + 28], [center + 15, y + 25], [x + width - 9, y + 14]], '#203137', 4);
      path(c, [[center - 6, y + 36], [center - 16, y + 44], [x + 6, y + 44]], '#203137', 4);
      for (const side of [-1, 1]) {
        const chipX = center + side * (width / 2 + 7);
        rect(c, chipX - 5, y + height - 9, 9, 5, '#25393d');
        rect(c, chipX - 4, y + height - 10, 7, 3, '#9c8e6f');
      }
    }
  }

  function chapterCoreRoom(state) {
    return state && state.mode === 'chapter' && state.chapter?.id === 'chapter1' && state.room?.index === 4;
  }

  function mechanicalReadout(y, viewTop) {
    // Handheld landscape can crop the north wall out of view.
    return y - viewTop < 166
      ? { name: y + 41, health: y + 53, posture: y + 60, cue: y + 85, stagger: y + 85, below: true }
      : { name: y - 100, health: y - 88, posture: y - 81, cue: y - 136, stagger: y - 119, below: false };
  }

  function lantern(c, x, y, time, scale = 1, blue = false) {
    const flicker = 1 + Math.sin(time * .005 + x) * .04 + Math.sin(time * .012) * .025;
    glow(c, x, y, 78 * scale * flicker, blue ? '#79b6e228' : '#e6a14c25');
    glow(c, x, y - 2, 24 * scale, blue ? '#8ec8ea2e' : '#f0ba5b2b');
    c.save(); c.translate(Math.round(x), Math.round(y)); c.scale(scale, scale);
    rect(c, -7, -11, 14, 20, '#14252c'); rect(c, -6, -10, 12, 18, blue ? '#3d5c6e' : '#654a32');
    rect(c, -4, -8, 8, 13, blue ? '#3f7ea8' : '#b4783d'); rect(c, -3, -7, 6, 10, blue ? '#9fd4ef' : '#e7b968');
    rect(c, -1, -6 + Math.round(Math.sin(time * .008 + x)), 3, 7, blue ? '#e7f6ff' : '#fff0bb');
    rect(c, -8, -12, 16, 3, '#8b805e'); rect(c, -6, -14, 12, 2, '#b8a575'); rect(c, -4, -14, 5, 1, '#e0c68e');
    rect(c, -8, 7, 16, 3, '#6b6652'); rect(c, -7, 7, 12, 1, '#b69c68'); rect(c, -4, 10, 8, 2, '#324449');
    rect(c, -2, -18, 4, 4, '#7e8068'); rect(c, -1, -18, 1, 3, '#c6b37e');
    rect(c, -6, -10, 2, 18, '#b39b69'); rect(c, 4, -10, 2, 18, '#675f48');
    rect(c, -3, -8, 1, 11, '#ffe5a580'); rect(c, -5, -9, 10, 1, '#e8c886');
    c.restore();
    if (Math.sin(time * .0015 + x) > .1) { const rise = (time * .018 + x * 3) % 23; alpha(c, 1 - rise / 23, () => rect(c, x + Math.sin(rise) * 5, y - 14 - rise, 2, 2, '#e6ba6d')); }
  }
  function door(c, d, time) {
    const x = num(d.x), y = num(d.y), w = num(d.w, 48), h = num(d.h, 28), vertical = h > w;
    const isLocked = !!d.locked, color = isLocked ? '#b79c64' : '#a4c29a';
    rect(c, x - 3, y - 3, w + 6, h + 6, '#10232b'); rect(c, x, y, w, h, '#253a41');
    if (vertical) {
      rect(c, x, y, 6, h, '#72817b'); rect(c, x + 1, y + 1, 2, h - 2, '#a5ac94'); rect(c, x + w - 6, y, 6, h, '#425b60');
      for (let gy = y + 8; gy < y + h - 5; gy += 12) { rect(c, x + 7, gy, w - 14, 3, isLocked ? '#94805a' : '#3c5658'); rect(c, x + 7, gy, w - 14, 1, isLocked ? '#c0a06c' : '#648077'); }
    } else {
      rect(c, x, y, w, 6, '#72817b'); rect(c, x + 1, y + 1, w - 2, 2, '#a5ac94'); rect(c, x, y + h - 5, w, 5, '#425b60');
      for (let gx = x + 8; gx < x + w - 5; gx += 12) { rect(c, gx, y + 5, 3, h - 10, isLocked ? '#94805a' : '#3c5658'); rect(c, gx, y + 5, 1, h - 10, isLocked ? '#c0a06c' : '#648077'); }
    }
    const cx = x + w / 2, cy = y + h / 2;
    if (isLocked) { rect(c, cx - 6, cy - 6, 12, 13, '#23383c'); rect(c, cx - 4, cy - 4, 8, 8, '#ae9260'); rect(c, cx - 4, cy - 4, 7, 1, '#e2c586'); rect(c, cx - 1, cy - 2, 2, 5, '#4e543b'); }
    else { glow(c, cx, cy, 44, '#b9d38b22'); crystal(c, cx, cy, .6, '#c2d6a3'); }
    if (d.label) label(c, d.label, cx, y + h + 12, color, 9);
  }
  function portal(c, p, time) {
    const x = num(p.x), y = num(p.y), r = num(p.r, 22), active = p.active !== false;
    if (p.direction) {
      const angle = { north: -Math.PI / 2, east: 0, south: Math.PI / 2, west: Math.PI }[p.direction];
      if (Number.isFinite(angle)) {
        c.save(); c.translate(x, y); c.rotate(angle);
        rect(c, -18, -19, 36, 38, '#132d2a80');
        if (active) {
          glow(c, 0, 0, 34, '#b9d38b20');
          path(c, [[-8,-8],[0,0],[-8,8]], '#c9d8a4', 3);
          path(c, [[1,-8],[9,0],[1,8]], '#9ab68a', 2);
        }
        c.restore(); return;
      }
    }
    c.save(); c.translate(x, y);
    ellipse(c, 0, 5, r + 8, (r + 8) * .48, '#0d252999');
    ellipse(c, 0, 1, r + 5, (r + 5) * .55, '#546b53'); ellipse(c, 0, -1, r + 1, (r + 1) * .55, '#263e38');
    c.strokeStyle = active ? '#acd3b0' : '#596e53'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, -2, r - 3, (r - 3) * .55, 0, 0, Math.PI * 2); c.stroke();
    if (active) {
      glow(c, 0, -5, 45, '#a5d4ad2b');
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + time * .0003; rect(c, Math.cos(a) * (r - 5), Math.sin(a) * (r - 5) * .55 - 3, 3, 2, '#c7e0b3'); }
      const float = Math.sin(time * .003 + x) * 3; crystal(c, 0, -16 + float, .85, '#b8d3ad');
      for (let i = 0; i < 4; i++) { const rise = (time * .025 + i * 13) % 48; alpha(c, (1 - rise / 48) * .7, () => rect(c, Math.sin(i * 7 + time * .0005) * 14, -rise, 2, 3, '#d2e2b8')); }
    } else { rect(c, -5, -9, 10, 12, '#65775a'); rect(c, -2, -5, 4, 4, '#2c4338'); }
    c.restore();
    if (p.label && active) label(c, p.label, x, y + r * .6 + 19, '#bdd1a7', 9);
  }
  function pressureSwitch(c, s, time) {
    const x = num(s.x), y = num(s.y), r = num(s.r, 16), pressed = !!s.pressed;
    ellipse(c, x, y + 4, r + 3, r * .62, '#112a28');
    ellipse(c, x, y, r, r * .6, pressed ? '#99b37b' : '#6c7d59');
    ellipse(c, x, y - 2, r - 4, (r - 4) * .6, pressed ? '#536d48' : '#374f3c');
    c.save(); c.translate(x, y - 2); c.rotate(Math.PI / 4); rect(c, -4, -4, 8, 8, pressed ? '#d3d69a' : '#8a9666'); c.restore();
    if (pressed) glow(c, x, y, 35, '#b6d28420');
  }
  function portalDestination(c, gate, state, localId) {
    if (!['random', 'rescue'].includes(state.mode) || gate.active === false || !gate.direction) return;
    const p = state.players && state.players[localId];
    if (!p || p.downed || Math.hypot(num(p.x) - num(gate.x), num(p.y) - num(gate.y)) >= 104) return;
    if (values(state.interactables).some(item => item.active !== false && !item.used && Math.hypot(num(p.x) - num(item.x), num(p.y) - num(item.y)) < 100)) return;
    const target = values(state.rooms).find(room => room.index === gate.target && (state.mode === 'rescue' || room.visited || room.discovered));
    if (!target) return;
    const rescueHint = state.mode === 'rescue' ?
      target.index === 1 ? ' · 近路' : target.index >= 3 && target.index <= 5 ? ' · 干路' : target.index === 6 ? ' · 可选' : '' : '';
    const caption = (target.kind === 'refuge' ? '灯室 · ' : '') + (target.name || '遗迹通道') + rescueHint;
    const x = Math.max(122, Math.min(W - 122, num(gate.x)));
    const y = gate.direction === 'south' ? num(gate.y) - 38 : gate.direction === 'north' ? num(gate.y) + 40 : num(gate.y) - 39;
    const width = Math.min(235, caption.length * 9 + 18);
    rect(c, x - width / 2, y - 10, width, 20, '#102823d9'); label(c, caption, x, y, target.kind === 'refuge' ? '#d8c99d' : '#bccbab', 9);
  }
  function fountain(c, f, time) {
    const x=num(f.x),y=num(f.y),r=num(f.r,24);
    ellipse(c,x,y+4,r+4,r*.62,'#122a2a');ellipse(c,x,y,r+2,r*.6,'#657c68');ellipse(c,x,y-2,r-3,(r-3)*.56,'#214c50');ellipse(c,x,y-3,r-6,(r-6)*.5,'#4f8582');
    c.strokeStyle='#b5d4bb77';c.lineWidth=1;c.beginPath();c.ellipse(x,y-3,r*.46+Math.sin(time*.003)*2,r*.23,0,0,Math.PI*2);c.stroke();
    rect(c,x-2,y-13,4,10,'#b7d8c0');rect(c,x-1,y-17+Math.sin(time*.004)*2,2,4,'#d2e4c9');
    for(let i=0;i<4;i++){const a=i*Math.PI/2+.5;rect(c,x+Math.cos(a)*r-3,y+Math.sin(a)*r*.5-4,6,4,'#8d9b7a');}
    label(c,'补水泉',x,y+r*.6+12,'#a6c5ad',8);
  }
  function eventMachine(c, item, time, state) {
    const current = state.roomEvent || {}, stage = current.kind === item.kind ? current.stage : item.used ? 'complete' : 'ready';
    const complete = stage === 'complete', running = stage === 'active', flowing = running || complete;
    if (item.kind === 'sluice') {
      // The dry channels become a visible water route after turning the wheel.
      for (let i = 0; i < 3; i++) {
        rect(c,-31+i*21,10,12,40,'#153738');rect(c,-29+i*21,12,8,36,flowing ? '#4d9290' : '#254e4a');
        if (flowing) for (let j = 0; j < 3; j++) rect(c,-28+i*21,14+(j*13+time*.017)%33,6,2,'#b4d6be');
      }
      rect(c,-29,-9,58,24,'#183631');rect(c,-25,-11,50,22,'#597568');rect(c,-25,-11,50,4,'#9ba88a');
      rect(c,-4,-45,8,39,'#284b43');rect(c,-2,-45,3,37,'#99a77b');
      c.save();c.translate(0,-31);c.rotate(flowing ? Math.PI/4 : 0);
      c.strokeStyle=complete?'#a9d2be':'#d5b479';c.lineWidth=4;c.beginPath();c.arc(0,0,16,0,Math.PI*2);c.stroke();
      for(let i=0;i<4;i++){const a=i*Math.PI/2;path(c,[[Math.cos(a)*4,Math.sin(a)*4],[Math.cos(a)*14,Math.sin(a)*14]],complete?'#a9d2be':'#d5b479',3);}
      rect(c,-4,-4,8,8,'#e7d7a1');c.restore();
      if (complete) { path(c,[[-9,-57],[-2,-50],[11,-64]],'#bfe3bb',3); }
    } else if (item.kind === 'lift') {
      ellipse(c,0,13,42,22,'#102c2b');ellipse(c,0,8,40,22,'#7d8265');ellipse(c,0,5,35,18,'#2b4740');
      for(let i=0;i<5;i++){rect(c,-29+i*13,-7,7,25,complete?'#9b9b75':'#697459');rect(c,-28+i*13,-6,2,23,'#a6aa81');}
      for(const side of [-1,1]){rect(c,side*39-4,-48,8,58,'#1d3b34');rect(c,side*39-3,-46,3,55,'#7c8d70');
        for(let j=0;j<4;j++){rect(c,side*39-2,-40+j*12,4,3,'#a2ab80');}}
      rect(c,-43,-51,86,7,'#7c8c69');rect(c,-40,-51,80,2,'#adb38b');
      if (running) { const offset=(time*.018)%20;path(c,[[-22,offset-38],[-15,offset-46],[-8,offset-38]],'#f0d293',3);path(c,[[8,offset-38],[15,offset-46],[22,offset-38]],'#f0d293',3); }
      else if (complete) { path(c,[[-9,-30],[-2,-23],[11,-37]],'#bfe3bb',3); }
      else crystal(c,0,-26,.7,'#ddc27d');
    }
  }
  function chapterInteractable(c, item, time, state, localId, still = false) {
    time = still ? 0 : time;
    const x = num(item.x), y = num(item.y), run = state.chapter || {}, kind = item.kind;
    const p = state.players && state.players[localId];
    const nearby = p && !p.downed && !(railChapter(state) && p.railStun > 0) &&
      Math.hypot(num(p.x) - x, num(p.y) - y) < 100;
    const active = item.active !== false && !item.used;
    shadow(c, x, y, kind === 'chapter-lamp' || kind === 'chapter-fire' ? 29 : 21, .3);
    c.save(); c.translate(Math.round(x), Math.round(y));
    if (kind === 'chapter-note') {
      rect(c, -18, -3, 36, 11, '#33473d'); rect(c, -15, -7, 30, 5, '#839078');
      c.save(); c.rotate(-.16); rect(c, -12, -25, 24, 20, '#695d41'); rect(c, -10, -26, 20, 18, item.used ? '#a39670' : '#d3bf8a');
      for (let i = 0; i < 3; i++) rect(c, -6, -22 + i * 5, i === 2 ? 9 : 13, 2, '#7f7757');
      rect(c, 7, -25, 3, 4, '#efe0a7'); c.restore();
      if (!item.used) crystal(c, 0, -39, .38, '#e9ce8c');
    } else if (kind === 'chapter-sluice') {
      eventMachine(c, { ...item, kind: 'sluice', used: !!run.sluiceOpen }, time,
        { roomEvent: { kind: 'sluice', stage: run.sluiceOpen ? 'complete' : 'ready' } });
      rect(c, -29, -15, 58, 4, '#a77b50');
    } else if (kind === 'chapter-fire') {
      const taken = !!run.fireTaken;
      ellipse(c, 0, 12, 38, 17, '#182d2a'); ellipse(c, 0, 7, 35, 16, '#6d7867'); ellipse(c, 0, 3, 28, 12, '#2b3a30');
      for (const side of [-1, 1]) { rect(c, side * 27 - 5, -37, 10, 43, '#8c6748'); rect(c, side * 27 - 3, -36, 3, 40, '#bc9660'); }
      rect(c, -32, -40, 64, 6, '#a77d4f'); rect(c, -30, -40, 60, 2, '#d1ad71');
      if (!taken) {
        glow(c, 0, -27, 77, '#f4b35438');
        for (const a of [-.7, .7]) { c.save(); c.rotate(a); rect(c, -3, -38, 6, 24, '#aa7849'); c.restore(); }
        crystal(c, 0, -25 + Math.sin(time * .004) * 2, 1.5, '#f4be6b'); crystal(c, 0, -25 + Math.sin(time * .004) * 2, .65, '#fff0bf');
      } else { ellipse(c, 0, 0, 17, 7, '#162b27'); rect(c, -9, -4, 18, 3, '#6c654b'); }
    } else if (kind === 'chapter-lamp') {
      const lit = !!run.lampLit;
      ellipse(c, 0, 12, 31, 14, '#182d2a'); rect(c, -24, 0, 48, 10, '#5e715d'); rect(c, -27, -5, 54, 7, '#849278');
      rect(c, -5, -44, 10, 40, '#766445'); rect(c, -3, -44, 4, 38, '#b68b55');
      if (lit) { lantern(c, 0, -52, time, 1.55); glow(c, 0, -49, 105, '#eeba5830'); }
      else { rect(c, -13, -68, 26, 29, '#26372d'); rect(c, -9, -64, 18, 21, '#4b5340'); rect(c, -6, -62, 12, 16, '#26382d'); rect(c, -16, -71, 32, 6, '#a08b5e'); rect(c, -16, -40, 32, 5, '#8a7b50'); }
    } else if (kind === 'chapter-supplies') {
      const taken = !!run.suppliesTaken;
      if (!taken) {
        // The cloth and soft pool identify medicine from the doorway, without
        // advertising a permanent interaction prompt across the room.
        glow(c, 0, -13, 63, '#b5d6ba22');
        ellipse(c, 0, 10, 33, 12, '#a8d6b113');
        rect(c, -31, -4, 61, 10, '#c8cfab'); rect(c, -28, -3, 55, 3, '#e5dfb5');
        const rise = (time * .008) % 20;
        alpha(c, .35 * (1 - rise / 20), () => {
          rect(c, 21, -38 - rise, 3, 9, '#c5e7c4'); rect(c, 18, -35 - rise, 9, 3, '#c5e7c4');
        });
      }
      for (let i = 0; i < 2; i++) { rect(c, -26 + i * 26, -14 + i * 5, 25, 29, '#364a3c'); rect(c, -24 + i * 26, -13 + i * 5, 21, 24, taken ? '#52614c' : '#8d7954'); rect(c, -18 + i * 26, -13 + i * 5, 5, 24, '#b49b66'); }
      if (!taken) { rect(c, -11, -27, 27, 20, '#566c56'); rect(c, -9, -28, 23, 4, '#aeb188'); rect(c, 0, -24, 5, 15, '#e2d99f'); rect(c, -5, -19, 15, 5, '#e2d99f'); }
      else path(c, [[-8, -24], [-2, -18], [10, -31]], '#b6d2a5', 3);
    } else if (kind === 'chapter-beacon') {
      const lit = !!run.beaconLit;
      rect(c, -21, 1, 42, 13, '#4b5e4c'); rect(c, -26, -4, 52, 8, '#839077');
      rect(c, -5, -67, 10, 65, '#766547'); rect(c, -3, -66, 3, 60, '#c0965c');
      rect(c, -20, -65, 40, 5, '#9e774e'); rect(c, -20, -63, 4, 20, '#9e774e'); rect(c, 16, -63, 4, 20, '#9e774e');
      if (lit) { lantern(c, 0, -48, time, 1.1); path(c, [[0, -65], [0, -118]], '#e9cd8d2a', 15); path(c, [[0, -65], [0, -118]], '#e9cd8d66', 2); }
      else {
        rect(c, -9, -61, 18, 28, '#26392f'); rect(c, -6, -57, 12, 19, '#677050'); rect(c, -3, -55, 6, 15, '#344536');
        // A failing pilot light is readable while distant. Activation replaces
        // this modest signal with the existing steady beam and warm lantern.
        const pulse = .5 + Math.cos(time * .0018) * .5;
        glow(c, 0, -48, 44, '#c7c78518');
        alpha(c, .28 + pulse * .25, () => {
          rect(c, -2, -52, 4, 9, '#e2c582');
          for (const side of [-1, 1]) path(c, [[side * 25, -54], [side * 30, -48], [side * 25, -42]], '#b7c393', 2);
        });
      }
      c.fillStyle = lit ? '#cfab67' : '#657753'; c.beginPath(); c.moveTo(6, -81); c.lineTo(34, -72); c.lineTo(6, -63); c.closePath(); c.fill();
    }
    c.restore();
    // Information is contextual. Neither a remote note nor an inactive story
    // prop becomes a permanent instruction label across the room.
    if (nearby && active) label(c, 'E · ' + (item.label || item.title || '查看'), x, y + (kind === 'chapter-sluice' ? 64 : 34), '#ead7a3', 10);
    else if (nearby && item.used && kind === 'chapter-note') label(c, item.title || '已读记录', x, y + 30, '#93aa92', 9);
  }
  function railInteractable(c, item, time, state, localId, still) {
    const { x, y, kind } = item, run = state.chapter;
    const active = item.active !== false && !item.used, p = state.players?.[localId];
    const nearby = p && !p.downed && !(p.railStun > 0) && Math.hypot(p.x - x, p.y - y) < 100;
    if (kind === 'rail-supplies') {
      chapterInteractable(c, { ...item, kind: 'chapter-supplies' }, time,
        { ...state, chapter: { suppliesTaken: !!item.used } }, localId, still);
      return;
    }
    if (kind === 'rail-repairer') {
      glow(c, x + 26, y - 8, 63, '#e4ad6332');
      rect(c, x + 14, y + 1, 41, 16, '#293a39');
      rect(c, x + 14, y, 41, 5, '#c09a63');
      rect(c, x + 18, y + 4, 34, 7, '#8c704d');
      path(c, [[x + 23, y - 2], [x + 30, y - 7], [x + 35, y - 7]], '#a9b1a5', 3);
      rect(c, x + 41, y - 6, 9, 6, '#bc6d51');
      chapterEndingCivilian(c, x, y, 'helper', 0, true);
      rect(c, x - 8, y - 26, 16, 2, '#cba768');
      rect(c, x + 1, y - 26, 6, 5, '#3b4641');
      rect(c, x + 2, y - 25, 4, 2, '#c6bd8b');
      rect(c, x - 6, y - 10, 11, 10, '#a47050');
      rect(c, x - 4, y - 5, 6, 4, '#cb9d65');
      label(c, '陶铆', x, y - 46, '#e4c998', 10);
    } else if (kind === 'rail-switch') {
      const power = num(run.railPower), cooldown = num(run.railCooldown);
      const lamp = power > 0 ? '#b7f3e0' : cooldown > 0 ? '#d6a26c' : '#dfc587';
      shadow(c, x, y, 22, .36);
      rect(c, x - 23, y - 4, 46, 14, '#23353b');
      rect(c, x - 21, y - 6, 42, 8, '#788180');
      rect(c, x - 19, y - 10, 39, 10, '#526469');
      rect(c, x - 16, y - 11, 33, 3, '#b3a482');
      path(c, [[x - 3, y - 8], [x + (power > 0 ? 10 : -14), y - 29]], '#26373a', 8);
      path(c, [[x - 3, y - 8], [x + (power > 0 ? 10 : -14), y - 29]], '#c8ad79', 4);
      ellipse(c, x + (power > 0 ? 10 : -14), y - 29, 5, 4, '#c38061');
      glow(c, x + 12, y - 11, 25, power > 0 ? '#85ead563' : '#e2ad4939');
      rect(c, x + 9, y - 13, 7, 4, lamp);
      if (power > 0 || cooldown > 0) bar(c, x, y - 39, 33, power > 0 ? power / 3 : 1 - cooldown / 5, lamp);
      if (nearby && power > 0) label(c, '轨道通电 · 当心触电', x, y + 26, '#f1d59c', 10);
      else if (nearby && cooldown > 0) label(c, '开关冷却中', x, y + 26, '#d0b58d', 10);
      else if (nearby && active) label(c, 'E · ' + item.label, x, y + 26, '#eed6a3', 10);
      return;
    } else if (kind === 'rail-car') {
      ellipse(c, x, y + 19, 83, 18, '#213237a8');
      for (const dx of [-53, -30, 30, 53]) {
        ellipse(c, x + dx, y + 23, 9, 8, '#1c2b31');
        ellipse(c, x + dx, y + 23, 5, 5, '#84837a');
        rect(c, x + dx - 2, y + 21, 4, 4, '#b69f73');
      }
      rect(c, x - 70, y + 5, 140, 16, '#263b41');
      rect(c, x - 65, y + 6, 130, 11, '#726348');
      rect(c, x - 69, y + 4, 137, 3, '#c39c61');
      rect(c, x - 63, y - 15, 90, 22, '#5b6256');
      rect(c, x - 61, y - 13, 87, 5, '#94917b');
      chapterEndingCivilian(c, x - 39, y - 6, 'injured', 0, true, true);
      chapterEndingCivilian(c, x - 6, y - 6, 'injured', 0, false, true);
      rect(c, x - 66, y + 2, 91, 5, '#a58356');
      rect(c, x + 30, y - 33, 27, 43, '#283a3c');
      rect(c, x + 33, y - 32, 21, 37, '#9a7449');
      rect(c, x + 36, y - 28, 15, 24, '#3e4844');
      glow(c, x + 43, y - 18, 57, '#ffd18358');
      crystal(c, x + 43, y - 18, 1.35, '#f0c27b');
      path(c, [[x + 43, y - 7], [x + 43, y + 4], [x + 3, y + 4]], '#c99e62', 3);
      rect(c, x + 61, y - 6, 9, 10, '#b18d58');
      rect(c, x + 64, y - 7, 5, 3, '#f1cc80');
      label(c, '救援车', x, y - 54, '#e3c995', 10);
    }
    if (nearby && active) label(c, 'E · ' + item.label, x, y + (kind === 'rail-car' ? 45 : 27), '#eed6a3', 10);
  }
  function routeInteractable(c, item, time, state, localId, still) {
    const x = num(item.x), y = num(item.y), run = state.chapter, kind = item.kind;
    const p = state.players?.[localId], nearby = p && playerInRoom(state, localId) && !p.downed &&
      Math.hypot(num(p.x) - x, num(p.y) - y) < 100;
    const finished = kind === 'route-winch' && run.bridgeRaised || kind === 'route-gate' && run.gateOpened || kind === 'route-signal' && run.signalLit;
    const active = item.active !== false && !item.used && !finished;
    if (kind === 'route-repairer') {
      railInteractable(c, { ...item, kind: 'rail-repairer' }, still ? 0 : time, state, localId, still);
      return;
    }
    if (kind === 'route-supplies') {
      chapterInteractable(c, { ...item, kind: 'chapter-supplies' }, time,
        { ...state, chapter: { suppliesTaken: !!item.used } }, localId, still);
      return;
    }
    time = still ? 0 : time;
    shadow(c, x, y, kind === 'route-winch' ? 49 : kind === 'route-gate' ? 37 : 28, .35);
    c.save(); c.translate(Math.round(x), Math.round(y));
    if (kind === 'route-winch') {
      const raised = !!run.bridgeRaised;
      rect(c, -47, 2, 94, 17, '#243940'); rect(c, -43, 0, 86, 6, '#9a906d');
      for (const dx of [-34, 29]) {
        rect(c, dx, -48, 7, 56, '#3e5356'); rect(c, dx + 1, -48, 2, 52, '#ac9e79');
        rect(c, dx - 3, -51, 13, 6, '#8b8d76');
      }
      rect(c, -29, -31, 58, 27, '#6f6f58');
      for (let dx = -26; dx < 28; dx += 5) { rect(c, dx, -31, 3, 27, '#b1a17b'); rect(c, dx, -26, 1, 17, '#d5c294'); }
      for (const dx of [-32, 27]) { rect(c, dx, -36, 5, 36, '#2d4348'); rect(c, dx + 1, -35, 2, 33, '#aaa684'); }
      rect(c, -8, -7, 16, 14, '#3a5052'); rect(c, -6, -8, 12, 3, '#b7a577');
      const wheelX = -38, wheelY = -20;
      c.save(); c.translate(wheelX, wheelY); c.rotate(raised ? Math.PI / 4 : -.18);
      c.strokeStyle = '#142d35'; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, 19, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = raised ? '#b7ccb0' : '#d2af77'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 19, 0, Math.PI * 2); c.stroke();
      for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; path(c, [[Math.cos(a) * 4, Math.sin(a) * 4], [Math.cos(a) * 17, Math.sin(a) * 17]], raised ? '#b7ccb0' : '#bf9c65', 3); }
      rect(c, -4, -4, 8, 8, '#e5cc95'); c.restore();
      path(c, [[27, -9], [42, -18], [49, -13]], '#9b8a69', 3);
      rect(c, 24, -50, 11, 7, raised ? '#c4ddba' : '#c3905e');
      if (raised) path(c, [[29, -58], [34, -53], [43, -65]], '#d0e0bd', 2);
    } else if (kind === 'route-gate') {
      const opened = !!run.gateOpened;
      rect(c, -30, 0, 60, 18, '#2b4147'); rect(c, -34, -4, 68, 8, '#9a987c');
      rect(c, -28, -56, 56, 52, '#253c43'); rect(c, -26, -56, 52, 4, '#a2a584');
      rect(c, -22, -49, 44, 27, '#657c73'); rect(c, -19, -46, 38, 21, '#1a333a');
      path(c, [[-15, -35], [-4, -35], [2, -41], [15, -41]], opened ? '#c2d8ac' : '#d3ad73', 2);
      path(c, [[-4, -35], [3, -29], [15, -29]], opened ? '#c2d8ac' : '#6d8173', 2);
      for (const dx of [-16, 0, 16]) rect(c, dx - 2, -17, 5, 3, opened ? '#b9dfb7' : dx ? '#827c5c' : '#d7aa6a');
      path(c, [[-6, -4], [opened ? 11 : -15, -21]], '#172e36', 7);
      path(c, [[-6, -4], [opened ? 11 : -15, -21]], '#be9d67', 3);
      ellipse(c, opened ? 11 : -15, -21, 5, 3, '#d3b583');
      for (const side of [-1, 1]) { rect(c, side * 24 - 2, -44, 4, 32, '#8a997f'); rect(c, side * 24 - 1, -43, 1, 28, '#c2c3a0'); }
      if (opened) glow(c, 2, -36, 50, '#b4d8aa20');
    } else if (kind === 'route-signal') {
      const lit = !!run.signalLit;
      ellipse(c, 0, 13, 31, 12, '#203740'); rect(c, -23, 0, 46, 11, '#566d6c');
      rect(c, -27, -4, 54, 6, '#a2ae94'); rect(c, -6, -75, 12, 73, '#3c535b'); rect(c, -4, -75, 3, 70, '#bbc3a0');
      rect(c, -19, -82, 38, 9, '#88977e'); rect(c, -17, -75, 34, 35, '#243b44');
      rect(c, -13, -72, 26, 28, '#536d71'); rect(c, -10, -69, 20, 22, '#19383f');
      rect(c, -6, -65, 12, 14, lit ? '#e7f4ca' : '#b3996b'); rect(c, -4, -64, 4, 12, lit ? '#fff8d1' : '#debd7b');
      rect(c, -21, -85, 42, 4, '#c0b58a');
      path(c, [[-18, -80], [-34, -91], [-34, -106]], '#9bad99', 2);
      path(c, [[18, -80], [34, -91], [34, -106]], '#799995', 2);
      glow(c, 0, -58, lit ? 117 : 48, lit ? '#c1e2ab36' : '#e1bd7420');
      if (lit) {
        path(c, [[0, -85], [0, -148]], '#c6e3ae14', 25); path(c, [[0, -85], [0, -148]], '#d5edbe55', 2);
        for (const side of [-1, 1]) path(c, [[side * 25, -68], [side * 34, -60], [side * 25, -52]], '#d3e9bb', 2);
      }
    }
    c.restore();
    if (nearby && active) label(c, 'E · ' + (item.label || item.title || '查看'), x, y + 35, '#ead7a3', 10);
    else if (nearby && (item.used || finished)) {
      label(c, kind === 'route-winch' ? '桥已升起' : kind === 'route-gate' ? '主轨闸已打开' : '信号已点亮', x, y + 32, '#abc6a4', 9);
    }
  }
  function dispatchConsole(c, item, scene, player) {
    const { x, y } = item, light = item.kind === 'dispatch-light';
    const on = scene.circuit === (light ? 'light' : 'vent');
    const near = player && !player.downed && !player.carry && Math.hypot(player.x - x, player.y - y) < 76;
    const color = on ? (light ? '#edc989' : '#a7d4c8') : '#91a59a';
    shadow(c, x, y, 27);
    rect(c, x - 24, y - 25, 48, 32, '#1a3335');
    rect(c, x - 21, y - 22, 42, 22, '#496560');
    rect(c, x - 18, y - 19, 36, 16, '#203c3b');
    rect(c, x - 20, y + 5, 40, 4, on ? color : '#688277');
    if (light) {
      rect(c, x - 4, y - 16, 8, 8, color);
      rect(c, x - 3, y - 6, 6, 2, color);
    } else {
      for (const at of [-7, 0, 7]) path(c, [[x + at - 2, y - 6], [x + at + 1, y - 10], [x + at, y - 16]], color, 1.5);
    }
    const name = light ? '照明' : '排风';
    label(c, on ? name + ' · 已接通' : near && item.active ? 'E · 接通' + name : name, x, y + 24, color, 11);
  }

  function deviceBody(item) {
    if (item.verb === 'gate-slam') return 'gate';
    if (item.verb === 'low-pillar') return 'pillar';
    if (item.verb === 'vent-hush' || item.verb === 'mouth-vent' || item.verb === 'pulse-vent' || item.kind === 'story-vent') return 'vent';
    if (item.kind === 'story-valve') return 'valve';
    if (item.verb === 'shade-lamp') return 'blue-lamp';
    if (item.verb === 'name-lamp') return 'name-lamp';
    return 'lamp';
  }
  function valveWheel(c, x, y, open) {
    rect(c, x - 19, y - 11, 38, 18, '#243c3b');
    rect(c, x - 16, y - 10, 32, 4, '#718479');
    rect(c, x - 3, y - 22, 6, 17, '#999271');
    path(c, [[x, y - 18], [x + (open ? 13 : -13), y - 32]], '#b99668', 4);
    rect(c, x - 15, y - 3, 6, 4, open ? '#a4d6d1' : '#c6c887');
  }
  function slamGate(c, x, y, live) {
    rect(c, x - 26, y - 6, 52, 16, '#2b4147');
    rect(c, x - 28, y - 10, 56, 7, '#9a987c');
    rect(c, x - 22, y - 48, 44, 40, '#253c43');
    rect(c, x - 20, y - 48, 40, 4, '#a2a584');
    rect(c, x - 16, y - 42, 32, 22, live ? '#8fb39a' : '#657c73');
    rect(c, x - 14, y - 40, 28, 16, '#1a333a');
    path(c, [[x - 10, y - 34], [x, y - 34], [x + 6, y - 40]], live ? '#c2d8ac' : '#d3ad73', 2);
    for (const side of [-1, 1]) rect(c, x + side * 18 - 2, y - 36, 4, 24, '#8a997f');
    if (live) glow(c, x, y - 28, 40, '#b4d8aa28');
  }
  function ventBench(c, x, y, live) {
    const color = live ? '#b8dac0' : '#9aa890';
    rect(c, x - 30, y - 16, 60, 24, '#263a42');
    rect(c, x - 27, y - 18, 54, 20, '#647d7a');
    rect(c, x - 25, y - 17, 50, 3, '#a1b29a');
    for (let i = -17; i < 20; i += 8) rect(c, x + i, y - 10, 3, 14, '#82938a');
    rect(c, x + 6, y - 32, 7, 18, '#344d4e');
    c.strokeStyle = '#a89a70'; c.lineWidth = 3;
    c.beginPath(); c.arc(x + 9, y - 33, 9, 0, Math.PI * 2); c.stroke();
    path(c, [[x + 2, y - 33], [x + 16, y - 33]], '#d1c08c', 2);
    path(c, [[x + 9, y - 40], [x + 9, y - 26]], '#d1c08c', 2);
    rect(c, x - 18, y - 8, 12, 6, color);
    if (live) glow(c, x - 12, y - 6, 36, '#bce6c042');
  }
  function paintDeviceSprite(c, item, time, state, localId) {
    const x = num(item.x), y = num(item.y);
    const live = num(item.zoneUntil) > num(state.time);
    const body = deviceBody(item);
    shadow(c, x, y, 22, .3);
    if (live) {
      const span = Math.max(0.4, num(item.flowFor, 1.6));
      const progress = Math.max(0, Math.min(1, 1 - (num(item.zoneUntil) - num(state.time)) / span));
      const reach = 22 + progress * 62;
      c.save();
      c.strokeStyle = '#79B6C8'; c.setLineDash([6, 5]); c.lineWidth = 2;
      c.beginPath(); c.ellipse(x, y + 8, reach, reach * 0.42, 0, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
      for (const offset of [-0.7, -0.28, 0.18, 0.62]) {
        const endX = x + Math.cos(offset) * reach, endY = y + 8 + Math.sin(offset) * reach * 0.42;
        path(c, [[x, y + 4], [endX, endY]], '#9fd4d888', 2);
        rect(c, endX - 4, endY - 1, 8, 2, '#d7f4f6');
      }
      c.restore();
    }
    if (body === 'valve') valveWheel(c, x, y - 4, live);
    else if (body === 'gate') slamGate(c, x, y + 6, live);
    else if (body === 'pillar') corePillarFace(c, x - 24, y - 52, 48, 58, live);
    else if (body === 'vent') ventBench(c, x, y + 4, live);
    else if (body === 'name-lamp') {
      rect(c, x - 22, y - 6, 44, 18, '#243236');
      rect(c, x - 18, y - 3, 16, 10, live ? '#f3d48a' : '#3d4c45');
      rect(c, x + 2, y - 3, 16, 10, '#2a3330');
      lantern(c, x, y - 30, time, .78);
    } else lantern(c, x, y - 10, time, item.kind === 'story-trial' ? 1.15 : 1, body === 'blue-lamp');
    const p = state.players && state.players[localId];
    const nearby = p && !p.downed && Math.hypot(num(p.x) - x, num(p.y) - y) < 100;
    const active = item.active !== false && !item.used;
    if (item.label) label(c, nearby && active ? 'E · ' + item.label : item.label, x, y + 30, active ? '#E6C68D' : '#98A395', 12);
  }
  function interactable(c, item, time, state, localId, still = false, dispatch = null) {
    if (state.mode === 'chapter' && ['chapter-intake', 'rail-route', 'route-pin'].includes(item.kind)) {
      storyMechanism(c, item, state, localId); return;
    }
    if (item.kind === 'story-device' || item.kind === 'story-vent' || item.kind === 'story-valve' || item.kind === 'story-trial') {
      paintDeviceSprite(c, item, time, state, localId); return;
    }
    if (trainChapter(state) && /^train-/.test(item.kind)) { trainInteractable(c, item, time, state, localId, still); return; }
    if (!item || (item.kind === 'relic' && item.used)) return;
    if (state.mode === 'rescue' && item.kind === 'rescue-survivor') return;
    if (state.mode === 'rescue' && item.kind === 'rescue-extract') { rescueExtraction(c, item, state, localId); return; }
    if (item.kind === 'fox-cage') { foxCage(c,item,time,state,localId,still); return; }
    if (dispatch?.station && (item.kind === 'dispatch-light' || item.kind === 'dispatch-vent')) { dispatchConsole(c, item, dispatch, state.players?.[localId]); return; }
    if (state.mode === 'random' && (item.kind === 'refuge-rest' || item.kind === 'refuge-relic')) { refugeInteractable(c, item, time, state, localId, still); return; }
    if (state.mode === 'chapter' && /^chapter-/.test(item.kind)) { chapterInteractable(c, item, time, state, localId, still); return; }
    if (railChapter(state) && /^rail-/.test(item.kind)) { railInteractable(c, item, time, state, localId, still); return; }
    if (routeChapter(state) && /^route-/.test(item.kind)) { routeInteractable(c, item, time, state, localId, still); return; }
    if (item.kind === 'breach-cache') { breachCache(c,item,state,localId); return; }
    if (['forge','forge-reward','storehouse-switch','storehouse-cache'].includes(item.kind)) { expeditionInteractable(c, item, still ? 0 : time, state, localId); return; }
    const x = num(item.x), y = num(item.y), kind = item.kind, active = item.active !== false && !item.used;
    const p = state.players && state.players[localId], nearby = p && !p.downed && Math.hypot(num(p.x) - x, num(p.y) - y) < 100;
    const color = kind === 'cache' || kind === 'supply-cache' ? '#9ac9c3' : kind === 'relic' ? relicColors[item.buff] || relicColors.pierce : kind === 'extraction' || kind === 'relay-extraction' ? '#bed6a3' : '#e9c780';
    shadow(c, x, y, kind === 'beacon' ? 28 : 19, .3);
    if (active) {
      glow(c, x, y - 8, nearby ? 66 : 44, kind === 'cache' ? '#a6d8cc1c' : '#d3d8a51c');
      c.strokeStyle = color + (nearby ? 'a0' : '48'); c.lineWidth = nearby ? 2 : 1; c.setLineDash([4,5]); c.beginPath(); c.ellipse(x, y + 7, 25 + Math.sin(time * .003) * 2, 11, 0, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    }
    c.save(); c.translate(Math.round(x), Math.round(y));
    if (kind === 'sluice' || kind === 'lift') {
      eventMachine(c, item, time, state);
    } else if (kind === 'cache' || kind === 'supply-cache') {
      rect(c, -20, -11, 40, 26, '#112c2c'); rect(c, -18, -11, 36, 23, '#405d58'); rect(c, -16, -9, 32, 18, '#5a7970'); rect(c, -16, -9, 5, 18, '#829982'); rect(c, 11, -9, 5, 18, '#345650');
      rect(c, -19, item.used ? -21 : -16, 38, 7, item.used ? '#849f87' : '#7d9e8b'); rect(c, -16, item.used ? -22 : -17, 32, 3, '#a7bca0');
      if (item.used) { rect(c, -14, -11, 28, 6, '#203f39'); rect(c, -9, -6, 18, 3, '#b6b389'); }
      else { rect(c, -4, -11, 8, 16, active ? '#b9d9c3' : '#857e60'); rect(c, -8, -7, 16, 7, active ? '#9fc9b6' : '#857e60'); rect(c, -2, -6, 4, 5, active ? '#edf2c7' : '#263e36'); }
      rect(c, -18, 10, 36, 4, '#294b40');
      if(kind==='supply-cache'&&!item.used){rect(c,-3,-11,6,15,'#d5e3b5');rect(c,-8,-6,16,5,'#d5e3b5');rect(c,-1,-9,2,11,'#f8f2cd');}
    } else if (kind === 'beacon') {
      const mission = state.mission || {}, running = mission.phase === 'defend', lit = mission.started || mission.phase === 'extract';
      ellipse(c, 0, 11, 29, 12, '#152e2c'); ellipse(c, 0, 7, 25, 11, '#5d7258'); ellipse(c, 0, 3, 21, 9, '#81916a'); ellipse(c, 0, 1, 15, 6, '#3e5948');
      rect(c, -8, -28, 16, 30, '#233e33'); rect(c, -6, -28, 12, 27, '#75855f'); rect(c, -5, -28, 4, 26, '#acac77'); rect(c, -11, -34, 22, 8, '#9a9b65'); rect(c, -8, -37, 16, 4, '#c6b87a');
      crystal(c, 0, -45 + Math.sin(time * .004) * 2, 1.05, lit ? '#f5d98a' : '#90a379');
      if (lit) {
        glow(c, 0, -44, 80, '#f0c66d2b'); path(c, [[0,-50],[0,-105]], '#ead59318', 15); path(c, [[0,-50],[0,-105]], '#eed79a50', 2);
        for (let i = 0; i < 3; i++) { const rise = (time * .022 + i * 21) % 65; alpha(c, 1 - rise / 65, () => rect(c, Math.sin(i * 5 + time * .002) * 11, -42 - rise, 2, 4, '#f0d791')); }
        c.strokeStyle = running ? '#e5bd6c66' : '#d6d8a066'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 6, 41 + Math.sin(time * .004) * 3, 18, 0, 0, Math.PI * 2); c.stroke();
      }
      c.restore();
      const waveText = running ? `第 ${num(mission.wave, 1)} / ${num(mission.waves, 3)} 波` : mission.phase === 'prep' ? `下一波 ${Math.ceil(num(mission.prep))} 秒` : mission.phase === 'extract' ? '守夜完成' : '启动后守住三波';
      label(c, waveText, x, y - 74, lit ? '#f1d78e' : '#a9bd93', 10);
      if (lit) { bar(c, x, y + 28, 58, num(mission.progress) / Math.max(1, num(mission.total, 3)), '#d9bd77', 3); }
      label(c, nearby && active ? 'E · ' + (item.label || '启动信标') : item.label || '守夜信标', x, y + 43, nearby && active ? '#f3dfaa' : color, 9);
      return;
    } else if (kind === 'relay-extraction') {
      const delivered = !!(state.relay && state.relay.delivered), carrying = !!(p && state.relay && p.carry === state.relay.coreId);
      ellipse(c,0,8,40,20,'#112b2b');ellipse(c,0,3,37,19,'#77936e');ellipse(c,0,0,31,15,'#24483e');
      c.strokeStyle=carrying||delivered?'#ddedb8':'#8aaf92';c.lineWidth=2;c.beginPath();c.ellipse(0,0,25,12,0,0,Math.PI*2);c.stroke();
      for(let i=0;i<6;i++){const a=i*Math.PI/3;rect(c,Math.cos(a)*32-3,Math.sin(a)*16-2,6,4,'#c2ce9a');}
      for(const side of [-1,1]){rect(c,side*35-4,-43,8,47,'#33584b');rect(c,side*35-3,-43,3,42,'#a2b787');crystal(c,side*35,-46,.65,'#d0dfad');}
      glow(c,0,-21,73,carrying||delivered?'#d2e9ac30':'#a2d4bd1a');
      path(c,[[0,-4],[0,-90]],carrying||delivered?'#d8edb518':'#aedcc014',35);
      path(c,[[0,-8],[0,-91]],carrying||delivered?'#e1efbf55':'#c0dfc433',2);
      if(delivered){crystal(c,0,-34,1.4,'#ffe2a0');path(c,[[-8,-67],[-1,-60],[12,-74]],'#e1efbf',3);}
      c.restore();
      label(c,delivered?'炉芯已归位':nearby&&carrying?'E · 交付炉芯':'炉芯撤离台',x,y+39,carrying||delivered?'#e1edb8':'#a5c3a4',10);
      return;
    } else if (kind === 'extraction') {
      ellipse(c, 0, 6, 31, 14, '#16342d'); ellipse(c, 0, 3, 27, 12, active ? '#6a8c61' : '#4c6250'); ellipse(c, 0, 1, 21, 9, '#254837');
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; rect(c, Math.cos(a) * 25 - 3, Math.sin(a) * 10 - 1, 6, 4, active ? '#b2d097' : '#667e5b'); }
      rect(c, -3, -43, 6, 43, '#445f45'); rect(c, -2, -44, 3, 42, active ? '#c8d4a1' : '#7b9067');
      c.fillStyle = active ? '#a4c786' : '#637b58'; c.beginPath(); c.moveTo(1,-42); c.lineTo(25,-35); c.lineTo(4,-25); c.closePath(); c.fill();
      if (active) { glow(c, 1, -35, 55, '#a9d59220'); path(c, [[-13,-12],[-6,-19],[1,-12]], '#c4ddac', 3); path(c, [[-13,-20],[-6,-27],[1,-20]], '#c4ddac88', 2); }
    } else if (kind === 'relic') {
      ellipse(c, 0, 6, 19, 8, '#213e36'); rect(c, -14, -3, 28, 9, '#4d6753'); rect(c, -12, -6, 24, 5, '#879a72');
      const bob = Math.sin(time * .003 + x) * 3; c.translate(0, bob - 22); glow(c, 0, 0, 37, color+'22');
      if (item.buff === 'swift') {
        c.save(); c.rotate(.45); rect(c,-3,-13,6,26,'#729675');rect(c,-1,-13,2,28,'#e1e6b6');for(let i=0;i<4;i++){rect(c,-9+i*2,-10+i*5,8-i,4,'#b8cf99');rect(c,2,-9+i*5,7-i,4,'#8eb789');}c.restore();
      } else if (item.buff === 'vigor') {
        rect(c,-10,-6,20,13,'#56774f');rect(c,-7,-10,14,20,'#8cab76');rect(c,-3,-8,6,16,'#e5bd92');rect(c,-8,-3,16,6,'#e5bd92');rect(c,-2,-7,3,14,'#f5d8aa');
      } else if (item.buff === 'resonance') {
        rect(c,-4,-11,8,23,'#a78956');rect(c,-2,-10,4,21,'#f2dca1');
        for(const side of [-1,1])for(const radius of [10,17]){c.strokeStyle=radius===10?'#efd798':'#bca16c';c.lineWidth=2;c.beginPath();c.arc(0,0,radius,side>0?-.65:Math.PI-.65,side>0?.65:Math.PI+.65);c.stroke();}
      } else if (item.buff === 'riposte') {
        for(const angle of [-.7,.7]){c.save();c.rotate(angle);rect(c,-2,-16,4,29,'#a87561');rect(c,-1,-15,2,23,'#f4ddbf');rect(c,-6,6,12,3,'#d4a772');c.restore();}
        crystal(c,0,2,.55,'#f1bca0');
      } else if (item.buff === 'decoy') {
        for(const side of [-1,1]){alpha(c,side===-1?.5:1,()=>{rect(c,side*6-5,-7,10,18,'#7fbbac');rect(c,side*6-4,-14,8,8,'#cbe6cb');rect(c,side*6-7,-8,14,3,'#e1ebbe');});}
        path(c,[[-13,10],[0,15],[13,10]],'#b7e1d4',2);
      } else {
        c.save();c.rotate(Math.PI/4);rect(c,-10,-10,20,20,'#527c87');rect(c,-7,-7,14,14,'#9cc8ce');rect(c,-4,-4,8,8,'#e6eac2');c.restore();path(c,[[-17,1],[17,-2]],'#cfebe0',2);rect(c,12,-4,7,4,'#eff5c7');
      }
    }
    c.restore();
    const machine = kind==='sluice'||kind==='lift', current = state.roomEvent || {};
    const stageText = machine && current.kind===kind ? current.stage==='complete'?'已运转':current.stage==='active'?'运转中':'' : '';
    const name = stageText || (item.used ? '已回收' : item.label || (kind === 'cache' ? '物资箱' : kind==='supply-cache'?'全队补给':kind==='sluice'?'水闸手轮':kind==='lift'?'废弃升降台':kind === 'extraction' ? '撤离点' : '遗物'));
    const engine = globalThis.AdventureEngine;
    const relicHint = kind === 'relic' && nearby && active && state.mode === 'random' && engine && typeof engine.relicStyleHint === 'function' ? engine.relicStyleHint(state, item.buff) : '';
    let textY = y + (machine ? 62 : kind === 'relic' ? 25 : 30);
    if (kind === 'relic' && nearby && active && state.mode === 'random' && Math.abs(num(p.x) - x) < 105 && num(p.y) > y && num(p.y) < y + 105) {
      const lastLine = relicHint ? item.description ? 33 : 17 : item.description ? 17 : 0;
      textY = Math.max(textY, num(p.y) + 35);
      if (textY + lastLine > H - 22) textY = y - 77;
    }
    label(c, nearby && active ? 'E · ' + name : name, x, textY, item.used ? '#758f7b' : active ? color : '#7e927b', kind === 'relic' ? 9 : 10);
    if (nearby && item.description && !item.used) label(c, item.description, x, textY+17, active ? '#c6d0aa' : '#94a58c', 8);
    if (relicHint) label(c, relicHint, Math.max(170, Math.min(W - 170, x)), textY + (item.description ? 33 : 17), '#d7cce6', 8);
  }
  function refugeInteractable(c, item, time, state, localId, still) {
    const x = num(item.x), y = num(item.y), rest = item.kind === 'refuge-rest', active = item.active !== false && !item.used;
    const p = state.players && state.players[localId];
    const nearby = p && !p.downed && !p.carry && Math.hypot(num(p.x) - x, num(p.y) - y) < 76;
    time = still ? 0 : time;
    shadow(c, x, y, rest ? 33 : 25, .27);
    c.save(); c.translate(Math.round(x), Math.round(y));
    if (rest) {
      rect(c, -34, -14, 68, 36, '#3f4936'); rect(c, -32, -16, 64, 35, '#948663');
      rect(c, -28, -12, 20, 26, '#d1c397'); rect(c, -5, -13, 32, 30, active ? '#778c6b' : '#65745c');
      rect(c, -3, -13, 4, 30, '#9ca984'); rect(c, 2, 11, 25, 3, '#4b6753');
      rect(c, -36, 19, 72, 4, '#6d6447');
      if (active) { rect(c, 32, -9, 10, 15, '#a78c5f'); rect(c, 34, -12, 6, 3, '#d4bf8b'); rect(c, 35, -5, 4, 7, '#dfe2b6'); }
    } else {
      ellipse(c, 0, 13, 33, 13, '#263b30'); rect(c, -26, 0, 52, 13, '#53634b'); rect(c, -29, -6, 58, 9, '#8f9670');
      rect(c, -25, -7, 50, 3, '#bac299'); rect(c, -19, 5, 3, 9, '#a8a47a'); rect(c, 16, 5, 3, 9, '#a8a47a');
      if (active) {
        const bob = Math.sin(time * .0025) * 2;
        glow(c, 0, -23, 48, '#c9bbdc1a'); crystal(c, -10, -22 + bob, .85, '#c0b5d8'); crystal(c, 11, -19 - bob, .65, '#d6cf9e');
        path(c, [[-12, -2], [-12, 3], [12, 3], [12, -2]], '#e5d7ac', 1);
      } else { rect(c, -18, -2, 36, 3, '#56634d'); }
    }
    c.restore();
    if (nearby && active) {
      const belowPlayer = Math.abs(num(p.x) - x) < 104 && num(p.y) > y && num(p.y) < y + 70;
      const ty = Math.min(H - 34, Math.max(y + 49, belowPlayer ? num(p.y) + 32 : 0));
      const caption = 'E · ' + (item.label || (rest ? '歇息 · 全队恢复2点生命' : '借取遗物 · 放弃治疗'));
      const width = Math.min(280, caption.length * 10 + 20);
      rect(c, x - width / 2, ty - 11, width, 21, '#102823e8'); label(c, caption, x, ty, rest ? '#dce6ba' : '#e0d0eb', 10);
      label(c, '本局只能选择一项', x, ty + 17, '#b0b494', 8);
    }
  }
  function breachGeometry(state) {
    const run=state.roomEvent;
    if(state.mode!=='random'||!run||run.kind!=='breach')return null;
    const solid=values(state.walls).find(w=>w.id===run.wallId&&w.breachWall);
    if(solid)return{run,wall:solid};
    // The permanent chamber frame also describes the missing wall after a
    // revisit. No renderer history is needed to remember the collapsed gap.
    if(run.stage!=='complete')return null;
    const frame=values(state.walls).filter(w=>w.breachFrame&&num(w.w)>num(w.h)&&num(w.h)<30);
    if(frame.length<2)return null;
    const y=Math.max(...frame.map(w=>num(w.y))),bottom=frame.filter(w=>num(w.y)===y).sort((a,b)=>num(a.x)-num(b.x));
    if(bottom.length<2)return null;
    const left=bottom[0],right=bottom[bottom.length-1],x=num(left.x)+num(left.w),width=num(right.x)-x;
    if(width<=0)return null;
    return{run,wall:{x,y,w:width,h:num(left.h,18)}};
  }
  function breachCache(c,item,state,localId) {
    if(!state.roomEvent||state.roomEvent.kind!=='breach')return;
    const x=num(item.x),y=num(item.y),used=!!item.used||state.roomEvent.collected,active=item.active!==false&&!used;
    const p=state.players&&state.players[localId],near=p&&!p.downed&&Math.hypot(num(p.x)-x,num(p.y)-y)<96;
    shadow(c,x,y,26,.32);c.save();c.translate(Math.round(x),Math.round(y));
    if(!used)glow(c,0,-9,active?60:34,active?'#b6d7b828':'#b6d7b80e');
    rect(c,-27,-8,54,25,'#253d32');rect(c,-24,-8,48,22,'#7a8565');rect(c,-24,9,48,6,'#4d6651');
    rect(c,-26,used?-26:-15,52,8,'#9d9f77');rect(c,-23,used?-26:-15,46,3,'#d0cda0');
    for(const side of[-1,1])rect(c,side*19-3,-5,6,18,'#b7b98a');
    if(used){rect(c,-18,-8,36,12,'#19372c');rect(c,-17,-7,34,3,'#102c25');rect(c,-13,5,26,3,'#526c54');}
    else{
      rect(c,-12,-9,24,23,'#d3d6af');rect(c,-3,-6,6,17,'#627e65');rect(c,-8,-1,16,6,'#627e65');
      rect(c,16,-24,8,16,'#678e7a');rect(c,17,-23,3,13,'#bad1aa');rect(c,17,-27,6,4,'#d6ce9e');
      rect(c,-22,-10,10,5,'#aeb99a');
    }
    c.restore();
    // Locked supplies remain visible behind the stone, with no misleading
    // interaction invitation through that intact wall.
    if(near&&(active||used)){
      const hintY=Math.max(y+55,num(p.y)+38);
      rect(c,x-(active?88:58),hintY-12,active?176:116,active?42:24,'#102823ed');
      if(active){label(c,'E · 领取藏室补给',x,hintY,'#d8dfaf',10);label(c,'全队恢复 2 点生命',x,hintY+16,'#adbf9d',9);}
      else label(c,'补给已取走',x,hintY,'#91a58d',9);
    }
  }
  function breachWindupClear(state,guardian,wall) {
    const run=state.roomEvent;
    if(state.mode!=='random'||!run||run.kind!=='breach'||run.stage!=='ready'||guardian.id!==run.guardianId||guardian.kind!=='brute'||!guardian.elite||guardian.hp<=0)return false;
    const x=num(wall.x),y=num(wall.y),width=num(wall.w),height=num(wall.h);
    if(x<=28||y<=28||x+width>=W-28||y+height>=H-28)return false;
    const target={x:Math.max(x,Math.min(x+width,num(guardian.x))),y:Math.max(y,Math.min(y+height,num(guardian.y)))};
    const distance=Math.hypot(num(guardian.x)-target.x,num(guardian.y)-target.y);if(distance>180)return false;
    const count=Math.max(1,Math.ceil(distance/4));
    const circleRect=(px,py,w)=>{
      const nearestX=Math.max(num(w.x),Math.min(num(w.x)+num(w.w),px)),nearestY=Math.max(num(w.y),Math.min(num(w.y)+num(w.h),py));
      return(px-nearestX)*(px-nearestX)+(py-nearestY)*(py-nearestY)<4;
    };
    // Mirror the simulation's small swept ray. The broad quake footprint is
    // deliberately insufficient: intervening cover prevents this invitation.
    for(let i=0;i<=count;i++){
      const px=num(guardian.x)+(target.x-num(guardian.x))*i/count,py=num(guardian.y)+(target.y-num(guardian.y))*i/count;
      if(values(state.walls).some(w=>w!==wall&&circleRect(px,py,w))||values(state.doors).some(d=>d.locked&&circleRect(px,py,d))||
        values(state.props).some(q=>!q.destroyed&&(q.kind==='crate'||q.kind==='barrel')&&Math.hypot(num(q.x)-px,num(q.y)-py)<num(q.r)+2))return false;
    }
    return true;
  }
  function breachScene(c,state,time,localId,still) {
    const info=breachGeometry(state);if(!info)return;
    const{run,wall:w}=info,x=num(w.x),y=num(w.y),width=num(w.w),height=num(w.h),cx=x+width/2;
    if(run.stage==='complete'){
      // Rubble stays at the jambs. The clear central strip matches the newly
      // walkable collision gap and is not painted like a remaining barrier.
      for(const side of[-1,1])for(let i=0;i<4;i++){
        const px=cx+side*(width/2-4+i*3),py=y+height/2+(i%2?9:-3);
        rect(c,px-5,py-3,9-i,5+i%2,'#596d56');rect(c,px-4,py-3,7-i,2,'#98a080');
      }
      for(const [dx,dy]of[[-23,7],[17,18],[32,-1],[-38,23]])rect(c,cx+dx,y+dy,3,2,'#7d8c6a66');
      path(c,[[x+3,y-2],[x+7,y+4],[x+3,y+11],[x+5,y+height+4]],'#b2b18b',2);
      path(c,[[x+width-3,y-2],[x+width-8,y+5],[x+width-3,y+12],[x+width-6,y+height+4]],'#9fa27c',2);
      return;
    }
    const guardian=values(state.enemies).find(e=>e.id===run.guardianId&&e.hp>0&&!e.dead);
    const charged=guardian&&guardian.rhythm&&guardian.rhythm.type==='quake'&&guardian.rhythm.phase==='windup'&&breachWindupClear(state,guardian,w);
    const progress=charged?1-Math.max(0,Math.min(1,num(guardian.rhythm.remaining)/Math.max(.01,num(guardian.rhythm.duration,1)))):0;
    const fractures=[[[.13,0],[.27,.31],[.20,.55],[.36,1]],[[.68,0],[.57,.35],[.65,.69],[.51,1]],[[.27,.31],[.48,.52],[.57,.35]],[[.65,.69],[.84,.55],[.95,.78]]];
    for(const points of fractures){const a=points.map(([px,py])=>[x+px*width,y+py*height]);path(c,a,'#1a322c',4);path(c,a,charged?'#f0cf91':'#c1b88b',charged?2.5:1.5);}
    for(const px of[.05,.44,.91])rect(c,x+px*width,y+height-1,4,3,'#8f9b78');
    if(charged){
      glow(c,cx,y+height/2,58,'#e2bd6222');
      const phaseTime=still?0:time;
      for(let i=0;i<5;i++){
        const phase=((phaseTime*.0008+i*.173)%1+1)%1,px=x+width*(.12+i*.18);
        alpha(c,(.2+progress*.5)*(1-phase),()=>rect(c,px+Math.sin(i*4)*phase*7,y+height+phase*17,2,2,'#d9ca9a'));
      }
    }
    const p=state.players&&state.players[localId],px=p?Math.max(x,Math.min(x+width,num(p.x))):0,py=p?Math.max(y,Math.min(y+height,num(p.y))):0;
    if(p&&!p.downed&&Math.hypot(num(p.x)-px,num(p.y)-py)<112){
      const hintY=Math.max(y+height+39,num(p.y)+38);
      const crowded=hintX=>values(state.enemies).some(e=>!e.dead&&e.hp>0&&Math.abs(num(e.x)-hintX)<104+num(e.r,20)+16&&hintY+12>num(e.y)-num(e.r,20)-25&&hintY-12<num(e.y)+num(e.r,20)+15);
      const hintX=crowded(cx)?[Math.max(116,num(p.x)-140),Math.min(W-116,num(p.x)+140)].find(x=>!crowded(x))??cx:cx;
      rect(c,hintX-104,hintY-12,208,24,'#102823ed');
      label(c,guardian?'贴近裂墙的重砸能震开它':'守卫已倒下 · 本局无法震开',hintX,hintY,guardian?'#c8c39d':'#93a58e',10);
    }
  }
  function expeditionInteractable(c, item, time, state, localId) {
    const x = num(item.x), y = num(item.y), current = state.roomEvent || {}, kind = item.kind;
    const p = state.players && state.players[localId], nearby = p && !p.downed && Math.hypot(num(p.x)-x,num(p.y)-y) < 100;
    const forge = kind === 'forge' || kind === 'forge-reward';
    const used = forge ? !!current.collected || kind === 'forge-reward' && item.used : item.used || current.collected;
    const running = forge && current.kind === 'forge' && current.stage === 'active';
    const complete = current.stage === 'complete', active = item.active !== false && !item.used;
    if (kind === 'forge' && values(state.interactables).some(v => v.kind === 'forge-reward')) return;
    shadow(c,x,y,forge?41:kind==='storehouse-cache'?25:21,.35);
    c.save(); c.translate(Math.round(x),Math.round(y));
    if (forge) {
      // A recessed hearth, bellows and anvil make the encounter recognizable
      // without putting a permanent task list over the arena.
      ellipse(c,0,15,47,22,'#192f2b'); rect(c,-40,0,80,17,'#43574b'); rect(c,-37,0,74,4,'#849078');
      rect(c,-31,-40,62,42,'#273e35'); rect(c,-26,-35,52,34,'#645d46'); rect(c,-21,-30,42,27,'#1f3029');
      const hot = running || complete && !used;
      glow(c,0,-16,hot?92:48,hot?'#eda14b35':'#c7974e17');
      rect(c,-16,-18,32,14,used?'#4d4b35':hot?'#bb733c':'#795537');
      for (let i=0;i<4;i++) rect(c,-14+i*8,-15,5,10,used?'#796448':hot?'#f1ba66':'#af7c47');
      for (const side of [-1,1]) { rect(c,side*32-6,-34,12,37,'#7c6747'); rect(c,side*32-5,-34,3,33,'#c1935e'); }
      rect(c,-38,-42,76,8,'#a27b4e'); rect(c,-34,-42,68,3,'#d4aa6b');
      rect(c,-10,-59,20,20,'#42584b'); rect(c,-13,-61,26,5,'#78876b'); rect(c,-9,-55,18,3,'#263e33');
      // The glowing blade is the actual pending reward, rather than a loot box.
      if (complete && !used) {
        c.save(); c.translate(0,-22); c.rotate(-.23); rect(c,-3,-18,6,35,'#b8c9b7'); rect(c,-1,-18,2,33,'#fff0bc'); rect(c,-10,11,20,4,'#dfa760'); rect(c,-3,15,6,12,'#806044'); c.restore();
        glow(c,0,-28,36,'#ffcf7940');
      }
      if (running) for (let i=0;i<7;i++) {
        const phase=((time*.0006+i*.149)%1+1)%1, dx=Math.sin(i*5.7)*phase*45;
        alpha(c,(1-phase)*.8,()=>rect(c,dx,-20-phase*59,2,i%2?3:2,'#f5cd7e'));
      }
      // A hand-operated bellows sits to one side of the fire.
      path(c,[[35,-16],[55,-23],[64,-14],[54,-5],[35,-9]],'#8d6a43',4); rect(c,49,-25,17,4,'#b7955e');
    } else if (kind === 'storehouse-switch') {
      rect(c,-19,2,38,12,'#3c5547'); rect(c,-21,-4,42,7,'#899373'); rect(c,-7,-37,14,35,'#5d6952');
      rect(c,-5,-36,4,32,'#a59161');
      const open = current.breach === 'quiet' || current.breach === 'loud';
      c.save(); c.translate(0,-30); c.rotate(open?Math.PI*.25:0); c.strokeStyle=open?'#b4c99a':'#d2b275';c.lineWidth=4;c.beginPath();c.arc(0,0,14,0,Math.PI*2);c.stroke();
      for (let i=0;i<4;i++) { const a=i*Math.PI/2; path(c,[[Math.cos(a)*4,Math.sin(a)*4],[Math.cos(a)*13,Math.sin(a)*13]],'#b7a575',3); } c.restore();
      if (!open) path(c,[[-25,-36],[-30,-30],[-25,-24]],'#a8c4b0',2);
    } else {
      // Pale medical cloth and a repair wrench distinguish supplies from the
      // rough wood seal that can be broken outside the enclosure.
      rect(c,-27,-3,54,19,'#2a4037'); rect(c,-25,-13,50,28,'#658271'); rect(c,-23,-12,46,5,'#b2c9a3');
      rect(c,-25,10,50,5,'#3a5b49'); rect(c,-21,-8,6,20,'#9bb28b'); rect(c,15,-8,6,20,'#9bb28b');
      rect(c,-12,-7,24,19,used?'#788671':'#c9d4ad');
      if (!used) { rect(c,-3,-5,6,15,'#547b6e'); rect(c,-8,0,16,5,'#547b6e'); path(c,[[26,-22],[18,-13]],'#c8bc8b',4); path(c,[[24,-28],[29,-23],[26,-18],[20,-21]],'#c8bc8b',3); }
      else { rect(c,-24,-21,48,7,'#a4b995'); rect(c,-20,-13,40,4,'#243e32'); path(c,[[-8,-9],[-2,-3],[10,-15]],'#d2e3b6',3); }
      if (active && !used) glow(c,0,-6,62,'#b1dbbc25');
    }
    c.restore();
    if (!nearby) return;
    let name = '', detail = '', color = '#d8d1a4';
    if (forge) {
      name = used ? '淬火已领取' : running ? '锻炉运转中' : complete ? '领取武器淬火' : '启动锻炉';
      detail = used ? '' : running ? '击退追兵后领取' : complete ? '本局近战 +1 · 远程每轮 +1' : '引来追兵 · 本局近战 / 远程每轮伤害 +1';
      if (used) color = '#91a38b';
    } else if (kind === 'storehouse-switch') {
      name = current.breach === 'sealed' ? '转动仓门机关' : current.breach === 'quiet' ? '仓门已安静开启' : '仓门已被击碎';
      detail = current.breach === 'sealed' ? '安静开门 / 击碎封板会引来守卫' : current.stage === 'active' ? '追兵赶来 · 击退后领取存货' : '';
    } else {
      name = used ? '存货已领取' : active ? '领取仓库存货' : current.stage === 'active' ? '击退守卫后领取' : '仓库存货';
      detail = !used && active ? '全队治疗 2 · 修复远程 · 护盾 1 层' : '';
      if (!active || used) color = '#9eaf91';
    }
    const prefix = active && !used && !running ? 'E · ' : '';
    label(c,prefix+name,x,y+(forge?39:34),color,10);
    if (detail) label(c,detail,x,y+(forge?56:51),'#aebc9e',9);
  }
  function fire(c, f, time) {
    const x = num(f.x), y = num(f.y), r = num(f.r, 20);
    ellipse(c, x, y + 4, r, r * .5, '#1b2925');
    rect(c, x - r * .7, y, r * 1.3, 4, '#454747'); rect(c, x - r * .45, y - 3, r * .9, 3, '#6c5941');
    rect(c, x - r * .6, y, r * .4, 1, '#a48655'); rect(c, x + r * .2, y + 2, r * .35, 1, '#192b31');
    if (f.active === false) { alpha(c, .3, () => ellipse(c, x + Math.sin(time * .001) * 5, y - 11, 6, 5, '#8fa293')); return; }
    glow(c, x, y - 8, r * 3.5, '#ed993c35');
    for (let i = 0; i < 5; i++) { const dx = (i - 2) * r * .25, flame = Math.round(Math.sin(time * .012 + i * 3) * 3); rect(c, x + dx - 5, y - 7 - Math.abs(dx) * .2 + flame, 9, 10, '#a95433'); rect(c, x + dx - 3, y - 12 - Math.abs(dx) * .1 + flame, 6, 12, '#e6a254'); rect(c, x + dx - 1, y - 15 + flame, 3, 12, '#f6c977'); rect(c, x + dx - 1, y - 7 + flame, 3, 7, '#fff0b5'); }
    for (let i = 0; i < 3; i++) { const rise = (time * .04 + i * 17) % 44; alpha(c, 1 - rise / 44, () => rect(c, x + Math.sin(rise + i) * 8, y - rise - 8, 2, 2, '#f2c16b')); }
  }

  function shadow(c, x, y, r = 14, opacity = .38) { ellipse(c, x + 2, y + 10, r * 1.05, r * .42, `rgba(5,19,24,${opacity})`); }
  function prop(c, p, time, held = false) {
    const x = num(p.x), y = num(p.y), kind = p.kind || p.type || 'crate';
    if (p.carriedBy && !held) return;
    if (kind === 'core') {
      // The furnace core is unmistakable beside brown crates and red barrels.
      // Its trail follows simulation velocity, so paused/repeated snapshots stay stable.
      if (!held) shadow(c, x, y, 19, p.thrown ? .2 : .36);
      if (p.thrown && Math.hypot(num(p.vx), num(p.vy)) > 1) {
        const a = Math.atan2(num(p.vy), num(p.vx));
        for (let i = 3; i > 0; i--) alpha(c, .25 / i, () => crystal(c, x - Math.cos(a) * i * 13, y - Math.sin(a) * i * 13 - 4, .8 - i * .12, '#ffc56e'));
      }
      c.save(); c.translate(Math.round(x), Math.round(y - 7));
      glow(c, 0, 0, held ? 48 : 62, '#f1ae482d');
      c.strokeStyle = '#9d7b4c'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, 18, 10, -.3, 0, Math.PI * 2); c.stroke();
      crystal(c, 0, -1, 1.65, '#f9bd68');
      path(c, [[-10,-12],[-17,-7],[-14,8],[-7,12]], '#dca65f', 3);
      path(c, [[10,-12],[17,-7],[14,8],[7,12]], '#dca65f', 3);
      rect(c,-2,-12,4,19,'#fff0ba'); rect(c,-6,-4,12,3,'#ffe0a0');
      rect(c,-16,-8,3,3,'#f2d198');rect(c,12,6,3,3,'#7b6147');
      path(c,[[-7,10],[0,14],[7,10]],'#725d42',2);
      c.restore();
      if (!held && !p.thrown) label(c, '炉芯', x, y + 26, '#f0d299', 10);
      return;
    }
    const bob = p.thrown ? Math.sin(time * .022) * 3 : 0;
    if (!held) shadow(c, x, y, num(p.r, 15), p.thrown ? .2 : .36);
    c.save(); c.translate(Math.round(x), Math.round(y - bob)); if (p.thrown) c.rotate(time * .009);
    if (kind === 'barrel' || kind === 'explosive') {
      rect(c, -10, -19, 20, 33, '#17272c');rect(c,-12,-15,24,26,'#17272c');
      rect(c, -10, -16, 20, 27, '#986045');rect(c,-8,-16,5,27,'#b78255');rect(c,-3,-16,5,27,'#a06d4b');rect(c,2,-16,5,27,'#82543e');rect(c,7,-14,3,23,'#633f33');
      rect(c,-7,-12,1,10,'#d09c65');rect(c,-2,-7,1,12,'#704c38');rect(c,5,-9,1,8,'#5a4033');
      rect(c, -11, -13, 22, 4, '#526168');rect(c,-10,-13,17,1,'#93a095');rect(c,-10,-10,20,1,'#2a3e46');
      rect(c, -11, 3, 22, 4, '#46585e');rect(c,-10,3,17,1,'#849187');rect(c, -8, -19, 16, 4, '#bb945f');rect(c,-7,-19,13,1,'#e1bd7e');rect(c,-5,-17,9,1,'#75583c');
      for(const py of[-12,4]){rect(c,-8,py,2,2,'#d1c8a0');rect(c,7,py,2,2,'#31464b');}
      rect(c, 2, -21, 4, 3, '#bca16f');
      rect(c, -4, -7, 8, 8, '#382e28'); rect(c, -1, -8, 3, 6, '#e0b76b'); rect(c, -4, -2, 9, 2, '#e0b76b');
      if (p.lit || p.fuse > 0) { glow(c, 3, -22, 35, '#ffb65c55'); rect(c, 1, -25 + Math.sin(time * .02) * 2, 4, 5, '#ffe3a1'); }
    } else if (kind === 'water' || kind === 'waterjar') {
      const dry=p.charges===0;
      rect(c, -9, -10, 18, 21, '#172e39');rect(c,-12,-6,24,13,'#284653');rect(c,-8,-13,16,25,dry?'#617071':'#3b7482');
      rect(c,-10,-5,3,10,dry?'#77837d':'#5c9b9f');rect(c,-7,-12,5,21,dry?'#929e8f':'#7fb6b4');rect(c,-6,-10,2,7,dry?'#b3bca6':'#bbd4c2');
      rect(c, 5, -7, 5, 15, dry?'#485c61':'#2b596b');rect(c,7,-4,2,11,'#203f4e');
      rect(c,-6,-17,12,5,'#a4b7aa');rect(c,-5,-17,9,1,'#d6d9bb');rect(c,-4,-18,8,3,'#294a55');rect(c,-3,-18,5,1,'#91aea8');
      rect(c,-9,8,18,3,'#304f59');rect(c,-6,11,12,1,'#233b46');rect(c,-2,-5,4,7,'#b9d0bd');rect(c,-4,-1,8,4,'#b9d0bd');rect(c,-2,-5,1,4,'#e0e1bd');
    } else if (kind === 'relic' || kind === 'loot' || kind === 'gem') {
      glow(c, 0, 0, 30, '#d5c27e22'); crystal(c, 0, Math.sin(time * .003 + x) * 2, 1, '#dfc780');
    } else {
      rect(c,-15,-14,30,28,'#172b31');rect(c,-13,-15,26,28,'#745a3f');rect(c,-11,-11,22,20,'#6f553e');
      for(let i=0;i<3;i++){const px=-10+i*7;rect(c,px,-10,6,18,i===0?'#9d7952':i===1?'#8c6948':'#77583f');rect(c,px,-10,5,1,'#b49363');rect(c,px+1,-5+i*3,3,1,'#674c37');rect(c,px+3,-7+i*2,1,5,'#b18a58');}
      rect(c,-13,-14,26,4,'#c0a16c');rect(c,-12,-14,22,1,'#e4c58b');rect(c,-13,8,26,4,'#9b774f');rect(c,-12,8,22,1,'#b99660');
      rect(c,-13,-10,3,18,'#b69260');rect(c,10,-10,3,18,'#70543c');rect(c,13,-10,1,21,'#3b4038');
      for(const[px,py]of[[-13,-13],[8,-13],[-13,7],[8,7]]){rect(c,px,py,5,5,'#455a5f');rect(c,px,py,4,1,'#8c9a8e');rect(c,px+1,py+1,2,2,'#c5c4a1');}
      if (p.eventSeal) {
        // Broad crossed planks read as a breakable warehouse closure, with
        // exactly the same ground footprint as the engine's larger crate.
        const radius=Math.max(16,num(p.r,30));
        rect(c,-radius,-14,radius*2,28,'#715d3d');rect(c,-radius,-14,radius*2,4,'#bd9a5d');rect(c,-radius,10,radius*2,4,'#a17f4d');
        for(const angle of [-.38,.38]){c.save();c.rotate(angle);rect(c,-radius+1,-3,radius*2-2,6,'#c2a16a');rect(c,-radius+3,-3,radius*2-6,2,'#dfbf81');c.restore();}
        for (const side of [-1,1]) rect(c,side*(radius-5)-1,-9,3,18,'#344b3e');
      }
    }
    c.restore();
    if (p.hp > 0 && p.maxHp && p.hp < p.maxHp) bar(c, x, y - 23, 24, p.hp / p.maxHp, '#b19b67');
  }
  function bar(c, x, y, width, ratio, color, height = 3) { rect(c, x - width / 2 - 1, y - 1, width + 2, height + 2, '#132828'); rect(c, x - width / 2, y, width, height, '#283e36'); rect(c, x - width / 2, y, width * Math.max(0, Math.min(1, ratio)), height, color); }
  function storyGun(c, x, y, angle, kind) {
    c.save(); c.translate(x, y); c.rotate(angle || 0);
    rect(c, 4, -4, 8, 12, '#142a2d'); rect(c, 6, 1, 5, 7, '#795c48');
    rect(c, 7, 3, 3, 2, '#bd9968'); rect(c, 4, -2, 5, 5, '#d6b38a');
    if (kind === 'echo') {
      // The blue glass chamber is the same light used by the deployed lure.
      rect(c, 8, -8, 17, 15, '#13283a'); rect(c, 10, -7, 13, 11, '#577981');
      rect(c, 11, -6, 10, 1, '#c7cfad'); rect(c, 12, -4, 8, 7, '#5361a6');
      rect(c, 14, -5, 5, 7, '#89cfff'); rect(c, 15, -4, 3, 5, '#e4f7ff');
      rect(c, 22, -5, 10, 9, '#142839'); rect(c, 24, -4, 6, 6, '#8a9fa4');
      rect(c, 29, -5, 3, 7, '#33435c'); rect(c, 29, -4, 2, 2, '#c2d1cb');
    } else {
      // Wider than the rifle and rounded at the shoulder, with a bronze valve.
      rect(c, 7, -7, 19, 14, '#192b2d'); rect(c, 10, -9, 13, 16, '#1a3035');
      rect(c, 9, -6, 15, 11, '#638b83'); rect(c, 11, -7, 10, 4, '#a5bba0');
      rect(c, 10, 2, 12, 3, '#43655e'); rect(c, 19, -7, 3, 12, '#be9867');
      rect(c, 19, -6, 3, 3, '#e6c780'); rect(c, 24, -5, 9, 10, '#313d3a');
      rect(c, 24, -4, 8, 2, '#c5aa78'); rect(c, 31, -4, 3, 7, '#736b54');
      rect(c, 32, -2, 2, 3, '#142a30');
    }
    c.restore();
  }
  function gun(c, x, y, angle, kind, color = '#b8b99a', enemy = false) {
    if (kind === 'echo' || kind === 'vent') { storyGun(c, x, y, angle, kind); return; }
    c.save(); c.translate(Math.round(x), Math.round(y)); c.rotate(angle || 0); const length = kind === 'scatter' ? 23 : enemy ? 14 : 17;
    rect(c, 4, -4, length, 8, '#152928'); rect(c, 6, -3, length - 2, 5, enemy ? '#aa9970' : color); rect(c, 7, -3, length - 3, 2, '#d0d5b2'); rect(c, 6, 2, 5, 5, '#735945'); rect(c, 4, -2, 4, 5, '#d6b38a');
    if (kind === 'scatter') { rect(c, length + 1, -5, 4, 9, '#52675b'); rect(c, 12, 2, 7, 3, '#8f7050'); }
    // Steel edge, recessed chamber and bound grip read as different materials.
    rect(c, 8, -3, length - 6, 1, '#edf0d8'); rect(c, length + 1, -2, 2, 4, '#26363b');
    rect(c, 9, -1, 5, 3, '#4d5b5a'); rect(c, 10, -1, 3, 1, '#9ba79c');
    rect(c, 7, 3, 4, 1, '#b99a6b'); rect(c, 7, 5, 4, 1, '#493b34');
    rect(c, 5, -5, 3, 2, '#d2b777');
    if (kind === 'scatter') { rect(c, 15, 3, 2, 2, '#d0aa75'); rect(c, length + 2, -4, 2, 2, '#aebdb2'); }
    c.restore();
  }
  // Walk and idle offsets for the code-drawn traveler and Ahe. A still flag
  // freezes the bob; a melee swing is sampled from meleeTime instead.
  function actorMotion(time, moving, x, sneaking) {
    const clock = num(time), origin = num(x);
    const step = moving ? Math.sin(clock * (sneaking ? .012 : .02)) * (sneaking ? .85 : 2.4) : Math.sin(clock * .0025 + origin) * .4;
    const breath = Math.sin(clock * (moving ? .016 : .0052) + origin * .01) * (moving ? .55 : 1.25);
    return { step, breath };
  }
  // Knife (and the retired spear / hook) poses over one attack. meleeTime
  // counts down from the engine window, so t = 0 is the wind-up and t = 1
  // is the recovery landing on the ready angle.
  function meleeSwing(weapon, meleeTime, guarding) {
    const kind = weapon === 'blade' || weapon === 'spear' || weapon === 'hook' ? weapon : '';
    const duration = kind === 'hook' ? 0.21 : kind === 'spear' ? 0.2 : kind === 'blade' ? 0.18 : 0;
    const ready = { phase: 'ready', angle: 0, reach: 0, trail: 0, lean: 0, t: 1, duration };
    if (!kind) return ready;
    if (guarding) return { phase: 'guard', angle: -0.8, reach: 0, trail: 0, lean: -0.04, t: 0, duration };
    const remaining = Math.max(0, num(meleeTime));
    if (remaining <= 0) return ready;
    const t = 1 - Math.min(1, remaining / duration);
    const ease = value => { const p = Math.max(0, Math.min(1, value)); return p * p * (3 - 2 * p); };
    if (kind === 'spear') {
      if (t < 0.3) {
        const p = ease(t / 0.3);
        return { phase: 'windup', angle: 0, reach: -8 * p, trail: 0, lean: -0.05 * p, t, duration };
      }
      if (t < 0.62) {
        const p = ease((t - 0.3) / 0.32);
        return { phase: 'strike', angle: 0, reach: -8 + 22 * p, trail: p, lean: 0.07 * p, t, duration };
      }
      const p = ease((t - 0.62) / 0.38);
      return { phase: 'recover', angle: 0, reach: 14 * (1 - p), trail: 1 - p, lean: 0.04 * (1 - p), t, duration };
    }
    const back = kind === 'hook' ? 0.95 : 1.2;
    const forward = kind === 'hook' ? 1.05 : 1.35;
    if (t < 0.28) {
      const p = ease(t / 0.28);
      return { phase: 'windup', angle: -back * p, reach: -6 * p, trail: 0, lean: -0.09 * p, t, duration };
    }
    if (t < 0.58) {
      const p = ease((t - 0.28) / 0.3);
      return { phase: 'strike', angle: -back + (back + forward) * p, reach: -6 + 13 * p, trail: 0.25 + 0.75 * p, lean: -0.09 + 0.2 * p, t, duration };
    }
    const p = ease((t - 0.58) / 0.42);
    return { phase: 'recover', angle: forward * (1 - p), reach: 7 * (1 - p), trail: Math.max(0, 0.45 * (1 - p)), lean: 0.11 * (1 - p), t, duration };
  }
  function blade(c, x, y, angle, guarding, striking, large = false, swing = null) {
    c.save(); c.translate(x, y);
    const length = large ? 43 : 30;
    if (swing) {
      // The slash is painted in facing space, from the cocked angle through
      // the current one, so the arc moves instead of sitting on the grip.
      if (swing.trail > 0.05) {
        c.save(); c.rotate(angle);
        const tip = length + 10, from = Math.min(swing.angle, -0.35), to = Math.max(swing.angle, from + 0.22);
        c.strokeStyle = `rgba(247,229,184,${0.28 + swing.trail * 0.55})`; c.lineWidth = large ? 8 : 5;
        c.beginPath(); c.arc(0, 0, tip, from, to); c.stroke();
        c.strokeStyle = '#fff2cdcc'; c.lineWidth = 2;
        c.beginPath(); c.arc(0, 0, tip + 3, from + 0.08, to); c.stroke();
        c.restore();
      }
      c.rotate(angle + swing.angle); c.translate(swing.reach, 0);
    } else {
      c.rotate(angle);
      if (striking) {
        c.strokeStyle = '#f7e5b8b0'; c.lineWidth = large ? 8 : 5;
        c.beginPath(); c.arc(0, 0, length + 9, -.85, .85); c.stroke();
        c.strokeStyle = '#fff2cd'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, length + 12, -.75, .75); c.stroke();
      }
      if (guarding) c.rotate(-.8);
    }
    rect(c, 8, -3, length, 6, '#172b2b'); rect(c, 12, -2, length - 3, 4, '#b7c9bd');
    rect(c, 14, -2, length - 6, 1, '#f2eed0'); rect(c, length + 9, -1, 5, 2, '#f8eed1');
    rect(c, 9, -7, 4, 14, '#c7a265'); rect(c, 2, -2, 7, 4, '#776448'); rect(c, 4, -3, 5, 6, '#d4b28a');
    rect(c, 14, 1, length - 8, 1, '#748e91'); rect(c, length + 5, -2, 4, 1, '#f8f5db');
    rect(c, 9, -7, 3, 2, '#f0d39b'); rect(c, 10, 5, 2, 2, '#795b3d');
    rect(c, 2, -2, 2, 4, '#3b3534'); rect(c, 5, -2, 1, 4, '#9e794e');
    c.restore();
  }
  function spear(c, x, y, angle, guarding, striking, swing = null) {
    c.save(); c.translate(x, y); c.rotate(angle + (swing ? swing.angle : (guarding ? -.8 : 0)));
    // Only the held polearm is drawn. The long, narrow steel head reads as a
    // thrusting weapon at half scale without resembling a second gun or blade.
    const extension = swing ? swing.reach : (striking && !guarding ? 6 : 0);
    path(c, [[-17 + extension, 0], [46 + extension, 0]], '#152c29', 7);
    path(c, [[-15 + extension, -1], [47 + extension, -1]], '#9c7c52', 3);
    path(c, [[-13 + extension, -2], [43 + extension, -2]], '#d0b57e', 1);
    rect(c, 10 + extension, -4, 9, 8, '#c7a67b');
    rect(c, 37 + extension, -4, 8, 7, '#685d45');
    c.fillStyle = '#c7d7c8'; c.beginPath(); c.moveTo(43 + extension, -5);
    c.lineTo(66 + extension, 0); c.lineTo(43 + extension, 5); c.closePath(); c.fill();
    path(c, [[45 + extension, -3], [61 + extension, 0]], '#f4efcc', 1.5);
    rect(c, 36 + extension, 2, 3, 9, '#a9764e'); rect(c, 38 + extension, 4, 3, 7, '#cda46c');
    for (const sx of [0, 5, 24, 29]) rect(c, sx + extension, -2, 2, 4, '#65503e');
    path(c, [[46 + extension, 2], [60 + extension, 0]], '#6b8587', 1);
    rect(c, 37 + extension, -4, 2, 2, '#edd19c');
    c.restore();
  }
  function hookBlade(c, x, y, angle, guarding, striking, swing = null) {
    c.save(); c.translate(x, y); c.rotate(angle + (swing ? swing.angle : (guarding ? -.8 : 0)));
    const extension = swing ? swing.reach : (striking && !guarding ? 4 : 0);
    c.translate(extension, 0);
    const hook = [[9, 1], [24, 1], [31, -3], [31, -9], [27, -13], [21, -13], [17, -9]];
    c.lineJoin = 'round';
    path(c, hook, '#182b2e', 9);
    path(c, hook, '#8c9e95', 6);
    path(c, [[12, -1], [23, -1], [29, -4], [29, -9], [26, -11], [21, -11], [17, -9]], '#e4dbc0', 2);
    rect(c, 4, -4, 10, 8, '#263436'); rect(c, 5, -3, 7, 6, '#a47b4d');
    rect(c, 7, -4, 2, 8, '#d9aa6c'); rect(c, 11, -5, 3, 10, '#b58c58');
    rect(c, 11, -4, 3, 2, '#f0cb8b'); rect(c, 4, -2, 4, 4, '#d4b28a');
    c.restore();
  }
  function decoy(c, d, time) {
    if (!d || num(d.ttl) <= 0) return;
    const x=num(d.x),y=num(d.y),opacity=Math.min(.42,num(d.ttl)*.6);
    alpha(c,opacity,()=>{
      ellipse(c,x,y+9,18,7,'#a8ded24d');
      rect(c,x-10,y-13,20,23,'#a8ded2');rect(c,x-7,y-30,14,17,'#d2e6c6');rect(c,x-12,y-28,24,5,'#c5e1ba');
      rect(c,x-6,y+7,4,9,'#b3d6c4');rect(c,x+3,y+7,4,9,'#b3d6c4');
      const scan=(time*.015+hash(d.id))%37;path(c,[[x-11,y-29+scan],[x+11,y-29+scan]],'#edffe3',2);
    });
  }
  function echoLamp(c, lamp, time, still) {
    const ttl = num(lamp.ttl);
    if (ttl <= 0) return;
    const x = num(lamp.x), y = num(lamp.y);
    const flicker = still ? 0 : Math.floor(time / 150 + hash(lamp.id) % 7) % 3;
    const offset = flicker === 1 ? -2 : flicker === 2 ? 2 : 0;
    alpha(c, Math.min(1, ttl * 3.2), () => {
      ellipse(c, x, y + 3, 18, 8, '#172844b8');
      glow(c, x, y - 6, 31, '#667aeb62');
      c.strokeStyle = '#86acfa'; c.lineWidth = 1;
      c.beginPath(); c.ellipse(x, y + 3, 16, 7, 0, .12, Math.PI * 1.9); c.stroke();
      rect(c, x - 6, y - 6, 12, 8, '#26374e'); rect(c, x - 4, y - 5, 8, 3, '#89a9c1');
      rect(c, x - 3 + offset, y - 14, 6, 9, '#7384e3');
      rect(c, x - 1 - offset, y - 17, 3, 10, '#b7deff');
      rect(c, x - 5 - offset, y - 11, 10, 2, '#a1b5fa'); rect(c, x, y - 12, 2, 6, '#e4f5ff');
      rect(c, x - 11, y + 2, 4, 2, '#c3daff'); rect(c, x + 7, y + 2, 4, 2, '#c3daff');
    });
  }
  function roomEchoLamps(c, state, time, still) {
    for (const lamp of values(state.decoys)) if (lamp.kind === 'echo-lamp') echoLamp(c, lamp, time, still);
  }
  function hookTethers(c, state) {
    for (const player of roomPlayers(state)) {
      if (!player.hookProp || !(player.hookTime > 0) || player.dead || player.downed) continue;
      const p = values(state.props).find(prop => prop.id === player.hookProp &&
        !prop.carriedBy && !prop.destroyed && (prop.hp == null || prop.hp > 0));
      if (!p) continue;
      const x = num(player.x), y = num(player.y) - 5, tx = num(p.x), ty = num(p.y);
      const dx = tx - x, dy = ty - y, length = Math.hypot(dx, dy);
      if (length < 1) continue;
      const links = Math.min(18, Math.floor(length / 9));
      alpha(c, Math.min(1, player.hookTime * 3), () => {
        path(c, [[x, y], [tx, ty]], '#222d30', 4);
        path(c, [[x, y], [tx, ty]], '#ad8c67', 1.5);
        for (let i = 1; i <= links; i++) {
          const t = i / (links + 1), lx = x + dx * t, ly = y + dy * t;
          rect(c, lx - 1, ly - 1, 3, 2, i % 2 ? '#e4c897' : '#8f8e72');
        }
        const r = num(p.r, 13) + 3;
        for (const side of [-1, 1]) {
          path(c, [[tx + side * (r - 5), ty + 12], [tx + side * r, ty + 12], [tx + side * r, ty + 7]], '#f0c790', 2);
        }
      });
    }
  }
  function foxBody(c, fox, time, still = false, caged = false) {
    const mode = caged ? 'idle' : fox.mode, pouncing = mode === 'pounce', sniffing = mode === 'sniff', sitting = mode === 'idle';
    const clock = still ? 0 : time, side = Math.cos(num(fox.facing)) < 0 ? -1 : 1;
    const stride = mode === 'follow' ? Math.sin(clock * .022 + hash(fox.id) % 13) * 2 : pouncing ? 2 : 0;
    const wag = caged ? 0 : sniffing ? Math.sin(clock * .012) * 3 : Math.sin(clock * .004 + hash(fox.id) % 7);
    const leap = pouncing ? Math.sin(Math.max(0, Math.min(1, num(fox.assistTime) / .24)) * Math.PI) * (still ? 2 : fox.assistKind === 'counter' ? 7 : 4) : 0;
    c.save(); c.scale(side,1); c.translate(0,-leap);
    // The broad pale tail and two triangular ears stay recognizable beside
    // the coats, bronze helmets and square crates at the game's small scale.
    c.save(); c.translate(-7,sitting?1:-2); c.rotate((sitting?-.25:sniffing?.12:0)+wag*.055);
    c.fillStyle='#344842'; c.beginPath(); c.moveTo(1,1); c.lineTo(-8,-11); c.lineTo(-19,-16); c.lineTo(-23,-9); c.lineTo(-21,0); c.lineTo(-11,6); c.lineTo(-2,6); c.closePath(); c.fill();
    c.fillStyle='#a7b2aa'; c.beginPath(); c.moveTo(-1,1); c.lineTo(-9,-9); c.lineTo(-18,-13); c.lineTo(-20,-8); c.lineTo(-18,-1); c.lineTo(-10,3); c.lineTo(-2,4); c.closePath(); c.fill();
    c.fillStyle='#e4e5d8'; c.beginPath(); c.moveTo(-11,-11); c.lineTo(-18,-13); c.lineTo(-20,-8); c.lineTo(-18,-1); c.lineTo(-13,1); c.lineTo(-14,-5); c.closePath(); c.fill(); c.restore();
    if(sitting){rect(c,-7,-14,15,21,'#52665b');rect(c,-6,-14,12,18,'#aab7ad');rect(c,-4,-10,10,15,'#e4e6d8');rect(c,-8,4,8,4,'#8e9d90');rect(c,3,4,9,4,'#c7d1c2');}
    else{
      rect(c,-10,-10,22,14,'#344a42');rect(c,-9,-10,20,11,'#a7b4a8');rect(c,-8,-10,17,4,'#cbd2c4');rect(c,-6,-1,17,4,'#e0e3d2');
      for(const [x,phase] of [[-7,1],[6,-1]]){rect(c,x,1+stride*phase,4,pouncing?3:7,'#8c9c8d');rect(c,x,6+stride*phase,6,2,'#cbd4c4');}
    }
    // Broad silver fur clusters follow the shoulder and haunch instead of a
    // speckled texture; the underside stays darker than the face and tail tip.
    rect(c,sitting?-6:-8,sitting?-12:-9,5,2,'#eff0de');
    rect(c,sitting?-5:-7,sitting?-10:-7,3,2,'#d6ddcf');
    rect(c,sitting?5:7,sitting?-5:-3,3,3,'#7f9190');
    const hx=sitting?5:sniffing?11:9,hy=sitting?-16:sniffing?-7:-13;
    c.save(); c.translate(hx,hy); if(sniffing)c.rotate(Math.sin(num(fox.facing))*side*.45);
    c.fillStyle='#354c42';c.beginPath();c.moveTo(-8,-2);c.lineTo(-8,-12);c.lineTo(-1,-6);c.lineTo(5,-12);c.lineTo(9,-2);c.lineTo(7,8);c.lineTo(-4,9);c.closePath();c.fill();
    c.fillStyle='#bdc8bb';c.beginPath();c.moveTo(-6,-2);c.lineTo(-6,-9);c.lineTo(-1,-4);c.lineTo(4,-9);c.lineTo(7,-2);c.lineTo(6,6);c.lineTo(-3,7);c.closePath();c.fill();
    rect(c,-5,-6,2,4,'#9a8e80');rect(c,3,-6,2,4,'#9a8e80');
    c.fillStyle='#edf0dd';c.beginPath();c.moveTo(-4,2);c.lineTo(5,1);c.lineTo(13,5);c.lineTo(7,9);c.lineTo(0,7);c.closePath();c.fill();
    rect(c,11,4,3,3,'#30473d');rect(c,4,-1,2,3,'#334638');rect(c,5,-1,1,1,'#eee3b9');
    rect(c,-4,-3,3,2,'#e7ecdc');rect(c,4,-4,2,2,'#e7ecdc');rect(c,8,7,3,1,'#a7b6ac');
    // The owner's small cloth tie identifies two foxes without another HUD.
    rect(c,-5,7,10,3,fox.ownerId==='p2'?'#bd8b75':'#88b39d');
    c.restore();
    if(pouncing){path(c,[[-17,3],[-11,0],[-6,-3]],'#c6d7c064',1);path(c,[[-18,7],[-12,5]],'#c6d7c048',1);}
    c.restore();
  }
  function foxCompanion(c, fox, time, state, localId, still = false) {
    if(!fox||fox.kind!=='fox')return;
    const owner=state.players&&state.players[fox.ownerId];if(!owner||!playerInRoom(state,fox.ownerId))return;
    const x=num(fox.x),y=num(fox.y),crowded=roomPlayers(state).some(p=>!p.downed&&Math.hypot(num(p.x)-x,num(p.y)-y)<33)||values(state.enemies).some(e=>e.hp>0&&!e.dead&&Math.hypot(num(e.x)-x,num(e.y)-y)<num(e.r,16)+21);
    shadow(c,x,y,10,.2);
    c.save();c.translate(Math.round(x),Math.round(y));if(crowded)c.globalAlpha*=.48;
    foxBody(c,fox,time,still);c.restore();
    const observer=state.players&&state.players[localId],peaceful=!values(state.enemies).some(e=>e.hp>0&&!e.dead&&Math.hypot(num(e.x)-x,num(e.y)-y)<180);
    if(fox.mode==='idle'&&fox.ownerId===localId&&observer&&!observer.downed&&!crowded&&peaceful&&Math.hypot(num(observer.x)-x,num(observer.y)-y)<110)label(c,String(fox.name||'灰尾狐').slice(0,12),x,y+20,'#b9ccbd',8);
  }
  function foxCage(c,item,time,state,localId,still=false){
    const x=num(item.x),y=num(item.y),p=state.players&&state.players[localId],nearby=p&&!p.downed&&Math.hypot(num(p.x)-x,num(p.y)-y)<76,used=!!item.used,active=item.active!==false&&!used;
    shadow(c,x,y,24,.3);c.save();c.translate(Math.round(x),Math.round(y));
    rect(c,-25,-3,50,18,'#273e34');rect(c,-23,-1,46,12,'#685c42');rect(c,-20,2,40,7,'#393e2e');
    rect(c,-23,-30,46,5,'#8f8056');rect(c,-22,-29,44,2,'#c1aa71');
    rect(c,-24,-28,4,34,'#536554');rect(c,20,-28,4,34,'#536554');
    for(const px of[-13,0,13])rect(c,px-1,-28,2,29,'#5a6b54');
    if(!used){c.save();c.translate(1,1);c.scale(.72,.72);foxBody(c,{id:item.id,kind:'fox',ownerId:'p1',facing:0,mode:'idle',assistTime:0},time,still,true);c.restore();}
    rect(c,-25,9,50,5,'#998254');rect(c,-24,9,48,2,'#c6ac72');
    if(used){
      // An open front, empty straw and tilted door survive return visits.
      rect(c,-17,3,7,2,'#a69561');rect(c,4,4,11,2,'#9c8c58');
      path(c,[[-22,-25],[-37,-18],[-37,13],[-22,9]],'#93a080',3);path(c,[[-29,-21],[-29,11]],'#667b63',2);
    }else{
      for(const px of[-15,-4,8,19])rect(c,px,-26,2,35,'#8c9b7d');
      rect(c,-22,-15,44,3,'#859374');rect(c,-3,-11,9,10,'#334b3c');rect(c,-1,-9,5,6,'#d0b77a');rect(c,1,-8,1,3,'#695a3d');
      rect(c,-10,-33,22,4,'#596c53');rect(c,-7,-34,16,2,'#8a9b77');
    }
    c.restore();
    if(nearby&&(active||used)){
      const caption=active?'E · '+(item.label||'打开兽笼'):'兽笼已空',width=Math.min(210,String(caption).length*10+16);
      const belowPlayer=Math.abs(num(p.x)-x)<92&&num(p.y)>y&&num(p.y)<y+70,ty=Math.min(H-22,Math.max(y+40,belowPlayer?num(p.y)+30:0));
      rect(c,x-width/2,ty-10,width,20,'#102823e8');label(c,caption,x,ty,active?'#e1d5a8':'#9aac95',active?10:9);
    }
  }
  function player(c, p, time, localId, state, still = false) {
    if (!playerInRoom(state, p.id)) return;
    if (!p || p.dead) return;
    const x = num(p.x), y = num(p.y), isLocal = (p.id || '') === localId || (!localId && (p.id === 'p1' || !p.id));
    const second = p.id === 'p2' || p.color === '#f08c69', main = second ? '#ad695b' : '#538d87', light = second ? '#e3ad83' : '#acd0b4', dark = second ? '#654854' : '#2d5359';
    const movement = Math.hypot(num(p.vx), num(p.vy)) > 3 || p.moving;
    const shocked = railChapter(state) && p.railStun > 0;
    const motion = still || shocked ? { step: 0, breath: 0 } : actorMotion(time, !!movement, x, !!p.sneaking);
    const step = motion.step;
    const isDash = p.dashing || p.dashTime > 0 || p.dashTimer > 0;
    shadow(c, x, y, num(p.r, 14));
    if (isDash) {
      const angle = Math.atan2(num(p.vy, Math.sin(p.facing)), num(p.vx, Math.cos(p.facing)));
      for (let i = 1; i < 4; i++) alpha(c, .2 - i * .04, () => { rect(c, x - Math.cos(angle) * i * 12 - 8, y - Math.sin(angle) * i * 12 - 18, 16, 27, light); });
    }
    if (isLocal) {
      c.strokeStyle = second ? '#dca58970' : '#bed29b65'; c.lineWidth = 1; c.setLineDash([4,4]); c.beginPath(); c.ellipse(x, y + 10, 18, 8, 0, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      rect(c, x - 3, y + 21, 6, 2, second ? '#d69d80' : '#adc98d');
    }
    if (p.downed || p.hp <= 0) {
      c.save(); c.translate(x, y); c.rotate(-.5); rect(c, -15, -3, 25, 12, '#172925'); rect(c, -12, -3, 17, 10, main); rect(c, 5, -7, 10, 12, '#ddb591'); rect(c, 3, -9, 15, 5, light); c.restore();
      const pulse = .65 + Math.sin(time * .005) * .2; alpha(c, pulse, () => { rect(c, x - 2, y - 33, 5, 14, '#e2bb79'); rect(c, x - 7, y - 29, 15, 5, '#e2bb79'); });
      label(c, '等待救援', x, y + 31, '#e6c38a', 9); return;
    }
    const blink = p.invuln > 0 && Math.floor(time / 80) % 2 === 0;
    c.save(); if (blink) c.globalAlpha = .48; c.translate(Math.round(x), Math.round(y));
    const facing = num(p.facing);
    const melee = p.weapon === 'blade' || p.weapon === 'spear' || p.weapon === 'hook';
    const pose = melee ? meleeSwing(p.weapon, p.meleeTime, !!p.guarding) : { angle: 0, reach: 0, trail: 0, lean: 0, phase: 'ready' };
    if (pose.lean) c.rotate(pose.lean);
    c.translate(0, Math.round(motion.breath));
    // Traveler and Ahe stay code-drawn. The 48×48 sheets are a crude still,
    // and stamping one would hide the walk, the breath, and the knife arc.
    // Cut coat tails, layered boots and a leather harness keep the traveler
    // readable in a single small silhouette; highlights are clustered, not noise.
    if (second) {
      // Ahe's cloak hangs past the coat and sways, so she is not a recolor
      // of the traveler or a one-frame stamp.
      const hem = still ? 0 : Math.round(Math.sin(time * .007 + 1.1) * 2);
      rect(c, -17, -8, 8, 26 + hem, '#3a2b28');
      rect(c, -16, -6, 5, 22 + hem, '#8d5646');
      rect(c, -15, -4, 2, 14 + hem, '#f0c3a2');
    }
    for (const [bx, phase] of [[-8, 1], [3, -1]]) {
      const by = 4 + step * phase;
      rect(c, bx, by, 6, 9, '#15272e'); rect(c, bx + 1, by, 4, 6, '#695546');
      rect(c, bx + 1, by + 1, 2, 3, '#a08b6a'); rect(c, bx, by + 7, 7, 2, '#29363a');
      rect(c, bx + 1, by + 6, 4, 1, '#b1a184');
    }
    rect(c, -11, -12, 22, 18, '#14272e'); rect(c, -9, -12, 18, 17, dark);
    rect(c, -8, -11, 15, 13, main); rect(c, -8, -10, 3, 10, light);
    rect(c, 5, -9, 3, 12, dark); rect(c, -8, 1, 6, 6, main); rect(c, 2, 1, 6, 6, dark);
    rect(c, -7, 5, 4, 1, '#adcbb0'); rect(c, 2, 5, 5, 1, '#76a69a');
    rect(c, -1, -7, 2, 10, '#233e46'); rect(c, 1, -7, 1, 8, '#bbd1af');
    rect(c, -9, 0, 18, 3, '#654e3c'); rect(c, -2, 0, 5, 4, '#d4b576'); rect(c, -1, 1, 3, 2, '#4c5144');
    rect(c, -12, -8 + step, 4, 11, dark); rect(c, -12, -7 + step, 3, 2, main);
    rect(c, -12, -1 + step, 4, 5, '#b69273'); rect(c, -11, -1 + step, 2, 2, '#e3c095');
    rect(c, -13, -12, 7, 12, '#283c40'); rect(c, -12, -11, 5, 4, '#a68b60');
    rect(c, -12, -7, 4, 5, '#6b5a43'); rect(c, -12, -6, 4, 1, '#c6a976'); rect(c, -10, -5, 1, 3, '#d3c090');
    rect(c, -8, -12, 3, 12, '#866a46'); rect(c, -7, -11, 1, 9, '#d4b783');
    // Ivory collar and ochre scarf separate face from the cooler coat.
    rect(c, -5, -15, 12, 6, '#e3ba70'); rect(c, -4, -15, 10, 2, '#f5d79b');
    rect(c, -8, -12, 8, 3, '#b07b49'); rect(c, -7, -9, 4, 8, '#c59352'); rect(c, -6, -8, 1, 6, '#edc77e');
    rect(c, -9, -27, 19, 16, '#172b30'); rect(c, -7, -24, 15, 13, '#d8b38e');
    rect(c, -7, -24, 3, 10, '#b58c71'); rect(c, -4, -23, 9, 8, '#eed0a3'); rect(c, -3, -15, 9, 3, '#ae806a');
    if (Math.sin(facing) > -.6) { const look = Math.cos(facing) >= 0 ? 2 : -3; rect(c, look, -20, 2, 3, '#26373b'); rect(c, look + 5, -20, 2, 3, '#26373b'); rect(c, look, -20, 1, 1, '#faf0cf'); }
    rect(c, -10, -28, 20, 7, dark); rect(c, -8, -31, 16, 7, main);
    rect(c, -7, -31, 11, 2, light); rect(c, -6, -29, 3, 4, '#75ac9d'); rect(c, 5, -29, 3, 5, dark);
    rect(c, -12, -23, 25, 4, '#83b2a0'); rect(c, -11, -23, 20, 1, '#d9dfb9'); rect(c, -11, -21, 23, 2, dark);
    rect(c, -8, -25, 17, 2, '#51483c');     rect(c, 4, -30, 3, 6, '#dec68a'); rect(c, 5, -30, 1, 3, '#fff0c4');
    if (second) rect(c, -3, -33, 7, 3, '#f0c3a2');
    const hand = 2 + pose.reach * 0.12;
    if (p.weapon === 'spear') spear(c, Math.cos(facing) * 2, -3, facing, !!p.guarding, pose.phase === 'strike', pose);
    else if (p.weapon === 'blade') blade(c, Math.cos(facing) * hand, -4 + Math.sin(facing) * 2, facing, false, pose.trail > 0, false, pose);
    else if (p.weapon === 'hook') hookBlade(c, Math.cos(facing) * 2, -3, facing, !!p.guarding, pose.phase === 'strike', pose);
    else gun(c, 0, -3, facing - (p.guarding ? .65 : 0), p.weapon, '#aebaa0');
    if (state.runUpgrades && state.runUpgrades.tempered) {
      // Warm steel follows the equipped weapon; a stowed second weapon never
      // reappears on the player's back and the HUD gains no permanent panel.
      const reach = { spear: 62, blade: 30, hook: 25, scatter: 24, echo: 25, vent: 23 }[p.weapon] || 18;
      c.save(); c.rotate(facing + (melee ? pose.angle : (p.guarding ? -.65 : 0)));
      path(c,[[reach-5,-4],[reach+3,-4]],'#e8b467',1);
      rect(c,reach,-5,2,2,'#ffe0a0'); c.restore();
    }
    if ((p.weapon === 'pistol' || p.weapon === 'scatter') && p.fireCd > (p.weapon === 'scatter' ? .48 : .155)) {
      c.save(); c.translate(Math.cos(facing) * (p.weapon === 'scatter' ? 31 : 25), -3 + Math.sin(facing) * (p.weapon === 'scatter' ? 31 : 25)); c.rotate(facing);
      rect(c,-2,-4,10,8,'#f3d496');rect(c,2,-2,10,4,'#fff3c6');rect(c,2,-7,4,14,'#f3d496');c.restore();
      if(p.weapon==='scatter')for(const side of [-1,1]){
        const angle=facing+side*.24;
        path(c,[[Math.cos(angle)*34,-3+Math.sin(angle)*34],[Math.cos(angle)*53,-3+Math.sin(angle)*53]],'#edc89090',2);
      }
    }
    if (p.weapon === 'echo' && p.fireCd > .61) {
      c.save(); c.translate(0, -3); c.rotate(facing);
      rect(c, 30, -2, 9, 4, '#9bbfff'); rect(c, 35, -1, 9, 2, '#e4f6ff');
      rect(c, 32, -5, 2, 10, '#81a8e180'); c.restore();
    }
    c.restore();
    if (p.guarding) {
      const ready = p.guardWindow > 0, ranged = !melee, color = ranged ? '#e2af7d' : ready ? '#fff1b9' : '#9cb9af';
      c.strokeStyle = color; c.lineWidth = ranged ? 2 : ready ? 4 : 2;
      if(ranged)c.setLineDash([5,5]);
      c.beginPath(); c.arc(x, y, 24, facing - .85, facing + .85); c.stroke(); c.setLineDash([]);
      if (ready && !ranged) { c.strokeStyle = '#ffe6a650'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 29, facing - .85, facing + .85); c.stroke(); }
      else if(ready){c.strokeStyle='#e2af7d66';c.lineWidth=1;c.setLineDash([3,5]);c.beginPath();c.arc(x,y,29,facing-.85,facing+.85);c.stroke();c.setLineDash([]);}
    }
    if (p.counterTime > 0) {
      const color = p.counterKind === 'mikiri' ? '#eac2a2' : p.counterKind === 'dodge' ? '#a8ddd5' : '#f4d58c';
      c.strokeStyle = color; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 23, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p.counterTime / 1.25)); c.stroke();
      // A short-lived actionable state, rather than a permanent control reminder.
      label(c, '反击', x, y + 34, color, 10);
      const chain=Math.max(0,Math.min(4,Math.floor(num(p.parryChain))));
      if(chain>=2)for(let i=0;i<chain;i++)rect(c,x-(chain*6-2)/2+i*6,y+44,4,2,'#f3d694');
    }
    if (p.ward > 0) {
      c.strokeStyle='#d5ddab80';c.lineWidth=1;c.beginPath();c.arc(x,y-6,23,Math.PI*.12,Math.PI*.87);c.stroke();
      c.save();c.translate(x+19,y-25);c.rotate(Math.PI/4);rect(c,-4,-4,8,8,'#dce8b2');rect(c,-2,-2,4,4,'#758e70');c.restore();
    }
    if (num(p.relayBoost) > 0 && state.mode === 'relay') {
      const ratio = Math.min(1, num(p.relayBoost) / 3);
      c.strokeStyle='#f8d696';c.lineWidth=2;c.beginPath();c.ellipse(x,y+9,25,11,0,-Math.PI/2,-Math.PI/2+Math.PI*2*ratio);c.stroke();
      for(const side of [-1,1])path(c,[[x+side*24,y-2],[x+side*29,y-8],[x+side*24,y-14]],'#f8d696',2);
    }
    if (p.hp < p.maxHp) bar(c, x, y - 39, 28, p.hp / Math.max(1, p.maxHp), p.hp / p.maxHp < .3 ? '#df8e73' : '#adc98d');
    if (values(state.players).length > 1) label(c, second ? '伙伴' : isLocal ? '你' : '队长', x, y - 48, second ? '#e0ae93' : '#bdcf9f', 8);
    if (p.carry) {
      const heldProp = values(state.props).find(v => v.id === p.carry);
      if (!heldProp && state.mode === 'relay' && state.relay && p.carry === state.relay.coreId) return;
      const carried = heldProp || { kind: 'crate' };
      if (carried.kind === 'core' && state.relay && (state.relay.delivered || state.relay.coreRoom !== (state.room && state.room.index))) return;
      const ang = num(p.facing); prop(c, { ...carried, x: x + Math.cos(ang) * 22, y: y + Math.sin(ang) * 17 - 9, thrown: false }, time, true);
    }
  }

  function rescueExtraction(c, item, state, localId) {
    const { x, y } = item, done = state.rescue.phase === 'complete', ready = item.active && !item.used;
    const actor = state.players?.[localId], near = actor && !actor.downed && Math.hypot(actor.x - x, actor.y - y) < 78;
    const lamp = done || ready ? '#bce7b2' : '#e0be83';
    shadow(c, x, y, 44, .38);
    ellipse(c, x, y + 6, 52, 22, '#1f3736');
    ellipse(c, x, y + 3, 46, 18, done || ready ? '#527365' : '#565d52');
    c.strokeStyle = lamp; c.lineWidth = 2;
    c.beginPath(); c.ellipse(x, y + 1, 39, 13, 0, 0, Math.PI * 2); c.stroke();
    for (const side of [-1, 1]) {
      const bx = x + side * 39;
      rect(c, bx - 5, y - 42, 11, 47, '#2e4849');
      rect(c, bx - 3, y - 40, 6, 42, '#81998a');
      rect(c, bx - 4, y - 45, 8, 7, lamp);
    }
    rect(c, x - 25, y - 48, 50, 13, '#244847');
    rect(c, x - 23, y - 47, 46, 2, lamp);
    label(c, done ? '救援完成' : near && ready && state.rescue.guide === localId ? 'E · 撤离' : '撤离站', x, y + 33, lamp, 11);
  }
  function rescueSurvivor(c, state, local, time, still, viewTop) {
    const run = state.rescue, { x, y } = run;
    const guide = state.players?.[run.guide], traveling = run.phase === 'escort' && guide && !guide.downed;
    const near = local && !local.downed && Math.hypot(local.x - x, local.y - y) < 78;
    const step = traveling && !still && guide.moving ? Math.sin(time * .014) * 2 : 0;
    shadow(c, x, y, 18, .35);
    if (!traveling && run.phase === 'search') glow(c, x, y + 1, 48, '#d2a97b33');
    c.save();
    c.translate(Math.round(x), Math.round(y));
    if (traveling) {
      for (const [bx, by] of [[-8, step], [3, -step]]) {
        rect(c, bx, 2 + by, 7, 10, '#1c2b34');
        rect(c, bx + 1, 3 + by, 5, 6, '#605349');
      }
      rect(c, -11, -16, 23, 23, '#22343a');
      rect(c, -9, -15, 18, 19, '#806052');
      rect(c, -8, -13, 6, 15, '#c58d6e');
      rect(c, -8, -18, 16, 5, '#dba975');
      path(c, [[-6, -9], [7, 1]], '#e0d4ac', 4);
      path(c, [[12, -5], [14, 11]], '#b59c71', 3);
    } else {
      rect(c, -14, -13, 29, 20, '#24383b');
      rect(c, -12, -11, 23, 15, '#936f58');
      rect(c, -10, -11, 16, 4, '#c0806c');
      rect(c, 4, 1, 13, 7, '#65564b');
      rect(c, -11, -4, 9, 4, '#dfcfac');
    }
    const head = traveling ? -30 : -24;
    rect(c, -8, head, 16, 14, '#2f3b3e');
    rect(c, -7, head + 4, 14, 9, '#d9a782');
    rect(c, -8, head + 1, 16, 5, '#ddd0ac');
    rect(c, 4, head + 8, 2, 2, '#333c39');
    c.restore();
    const titleY = y - 49 < viewTop + 12 ? y + 29 : y - 49;
    const role = run.phase === 'complete' ? '已获救' : run.phase === 'search' && near ? 'E · 扶起伤员' :
      traveling && run.guide === local?.id ? '伤员 · 跟随你' :
        run.phase === 'escort' && near && run.guide !== local?.id ? 'E · 接手护送' : '伤员';
    const width = Math.max(40, role.length * 11 + 9);
    rect(c, x - width / 2, titleY - 8, width, 16, '#182d32dd');
    label(c, role, x, titleY, run.phase === 'complete' ? '#cae7ae' : '#f2d6a1', 10);
  }
  function railAllyReadout(c, ally, x, y, downed, viewTop) {
    const below = y - 45 < viewTop + 11;
    const nameY = below ? y + 29 : y - 49;
    const width = downed ? 58 : 38;
    const hp = num(ally.hp, num(ally.maxHp, 6)) / Math.max(1, num(ally.maxHp, 6));
    rect(c, x - width / 2, nameY - 7, width, 13, '#172936da');
    rect(c, x - width / 2, nameY - 7, 2, 13, downed ? '#c99a73' : '#7fa9b0');
    label(c, (ally.name || '阿禾') + (downed ? ' · 倒地' : ''), x + 1, nameY, downed ? '#eed1a1' : '#c1e0dc', 10);
    bar(c, x, nameY + 7, width - 2, hp, hp < .35 ? '#dd9c7b' : '#90cabb', 3);
    return below;
  }

  function railShockStatus(c, actor, time, still, viewTop, viewBottom) {
    const remaining = num(actor.railStun);
    if (remaining <= 0 || actor.downed || actor.dead) return;
    const x = num(actor.x), y = num(actor.y);
    const wobble = still ? 0 : Math.sin(time * .015) * 2;
    const ally = actor.id === 'rail-ally';
    const below = y + (ally && y - 45 < viewTop + 11 ? 49 : 29);
    const captionY = below < viewBottom - 8 ? below : Math.max(viewTop + 8, y - (ally ? 67 : 61));
    for (const side of [-1, 1]) {
      const at = x + side * 17;
      path(c, [[at + side * 3, y - 30 + side * wobble], [at - side * 2, y - 22],
        [at + side * 4, y - 23], [at - side * 2, y - 13 + side * wobble]], '#172832', 3.5);
      path(c, [[at + side * 3, y - 30 + side * wobble], [at - side * 2, y - 22],
        [at + side * 4, y - 23], [at - side * 2, y - 13 + side * wobble]], '#ffe2a2', 1.5);
    }
    rect(c, x - 32, captionY - 7, 64, 14, '#1b2632ee');
    label(c, `触电 ${(Math.ceil(remaining * 10) / 10).toFixed(1)}s`, x, captionY, '#f5d99a', 9);
  }

  function railAlly(c, ally, time, still, viewTop, viewBottom, local) {
    const x = num(ally.x), y = num(ally.y), facing = num(ally.facing);
    const side = Math.cos(facing) < 0 ? -1 : 1;
    const shocked = ally.railStun > 0;
    const evade = !shocked && ally.mode === 'evade' && num(ally.evadeTime) > 0;
    const attackTime = num(ally.attackTime), aiming = !shocked && !evade && (ally.mode === 'attack' || attackTime > 0);
    const stride = still || shocked || !ally.moving ? 0 : Math.sin(time * .020) * 2;
    shadow(c, x, y, num(ally.r, 14), .34);
    if (ally.downed || ally.hp === 0) {
      c.save(); c.translate(x, y); c.rotate(-.43);
      rect(c, -15, -5, 29, 13, '#172a34'); rect(c, -12, -4, 17, 10, '#4d6e82');
      rect(c, -10, -4, 13, 2, '#7898a0'); rect(c, 5, -8, 11, 12, '#d2a98b');
      rect(c, 4, -9, 13, 4, '#56677a'); c.restore();
      const below = railAllyReadout(c, ally, x, y, true, viewTop);
      rect(c, x - 1, y - 26, 3, 9, '#e6c18d'); rect(c, x - 4, y - 23, 9, 3, '#e6c18d');
      if (local && !local.downed && !(local.railStun > 0) && Math.hypot(local.x - x, local.y - y) < 78) {
        const captionY = below ? y + 49 : y + 26;
        label(c, 'E · 扶起', x, captionY < viewBottom - 8 ? captionY : y - 16, '#eed6a3', 9);
      }
      return;
    }
    path(c, [[x - 7, y + 15], [x - 3, y + 18], [x, y + 15]], '#a4d6da85', 1);
    path(c, [[x, y + 15], [x + 3, y + 18], [x + 7, y + 15]], '#a4d6da85', 1);
    if (evade && !still) {
      const dx = Math.cos(facing), dy = Math.sin(facing);
      const fade = Math.min(1, num(ally.evadeTime) / .24);
      for (const offset of [-5, 5]) {
        const tailX = x - dx * 20 - dy * offset, tailY = y - dy * 20 + dx * offset + 8;
        alpha(c, fade * .7, () => path(c, [[tailX, tailY], [tailX - dx * 14, tailY - dy * 14]], '#91b8bf', 1.5));
      }
    }
    c.save(); c.translate(Math.round(x), Math.round(y));
    if (evade) {
      c.translate(0, 3);
      if (!still) c.rotate(side * .17);
    } else if (shocked) c.translate(0, 1);
    for (const [bx, foot] of [[-8, 1], [3, -1]]) {
      const by = 5 + (evade ? foot * 2 : stride * foot);
      rect(c, bx, by, 6, 9, '#182c36');
      rect(c, bx + 1, by, 4, 5, '#685d51');
      rect(c, bx, by + 7, 8, 2, '#111f29');
      rect(c, bx + 1, by + 6, 4, 1, '#aa9677');
    }
    rect(c, -11, -16, 22, 23, '#192d3a');
    rect(c, -9, -15, 18, 18, '#344b62');
    rect(c, -8, -14, 13, 16, '#547184');
    rect(c, -8, -13, 4, 11, '#7d9da1');
    rect(c, 4, -12, 5, 13, '#354f67');
    rect(c, -9, 0, 18, 3, '#7c634a');
    rect(c, -2, 0, 5, 3, '#d3ae75');
    rect(c, -side * 10 - 3, -13, 6, 14, '#263946');
    rect(c, -side * 10 - 2, -11, 4, 7, '#876f55');
    rect(c, -8, -18, 16, 5, '#e2b77f');
    rect(c, -7, -14, 5, 6, '#af805f');
    rect(c, -8 + side * 2, -30, 16, 14, '#25313a');
    rect(c, -7 + side * 2, -27, 14, 10, '#d2a98b');
    rect(c, -6 + side * 2, -26, 10, 5, '#e8c39e');
    rect(c, -9, -32, 18, 6, '#3e5267');
    rect(c, -7, -32, 14, 2, '#91a6a6');
    rect(c, -9 + Math.max(0, side) * 6, -27, 13, 2, '#a4c4bc');
    rect(c, side * 5, -24, 2, 2, '#2a3740');
    if (aiming) {
      const kick = still ? 0 : Math.max(0, attackTime - .09) * 29;
      c.save(); c.translate(0, -6); c.rotate(facing);
      path(c, [[6, 0], [12, 0], [17 - kick, 0]], '#354f67', 6);
      rect(c, 12 - kick, -2, 7, 4, '#d1ac8e');
      rect(c, 16 - kick, -3, 10, 4, '#26353e');
      rect(c, 17 - kick, -3, 8, 1, '#a3b3b5');
      if (!still && attackTime > .115) {
        path(c, [[25 - kick, -4], [29, 0], [25 - kick, 4]], '#a7d7dc', 2);
        rect(c, 28, -1, 4, 2, '#e9f5e5');
      }
      c.restore();
    } else {
      rect(c, side * 10 - 2, -9 + stride, 4, 10, '#4e6c7e');
      rect(c, side * 10 - 2, -1 + stride, 4, 4, '#c9a182');
    }
    c.restore();
    railAllyReadout(c, ally, x, y, false, viewTop);
  }

  function lanternActive(e) { return e && e.kind === 'lamplighter' && e.hp > 0 && !e.dead && num(e.stun) <= 0 && num(e.stagger) <= 0; }
  function lanternBlocked(state, x, y) {
    if (x < 31 || x > W - 31 || y < 31 || y > H - 31) return true;
    const inside = w => { const nx = Math.max(num(w.x), Math.min(num(w.x) + num(w.w), x)), ny = Math.max(num(w.y), Math.min(num(w.y) + num(w.h), y)); return (x - nx) ** 2 + (y - ny) ** 2 < 9; };
    return values(state.walls).some(inside) || values(state.doors).some(d => d.locked && inside(d));
  }
  function lanternLineClear(state, a, b) {
    // Same radius and sampling as the simulation. Low movable props do not
    // cut the lamp's protection, whereas walls and closed doors do.
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 20));
    for (let i = 1; i < n; i++) if (lanternBlocked(state, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
    return true;
  }
  function lanternSource(state, target) {
    const engine = globalThis.AdventureEngine;
    if (engine && typeof engine.lanternSource === 'function') return engine.lanternSource(state, target);
    if (!target || target.hp <= 0 || target.dead || target.kind === 'lamplighter' || target.kind === 'boss') return null;
    return values(state.enemies).find(e => lanternActive(e) && Math.hypot(num(e.x) - num(target.x), num(e.y) - num(target.y)) <= 165 && lanternLineClear(state, e, target)) || null;
  }
  function lanternAuras(c, state) {
    const active = values(state.enemies).filter(lanternActive);
    if (!active.length) return;
    for (const e of active) {
      const x = num(e.x), y = num(e.y), rim = [];
      // Clip the faint pool to visible floor. A circle painted through a wall
      // would suggest that enemies on the other side were still protected.
      for (let i = 0; i < 72; i++) {
        const a = i * Math.PI / 36, dx = Math.cos(a), dy = Math.sin(a); let reach = 165;
        for (let d = 4; d <= 165; d += 4) if (lanternBlocked(state, x + dx * d, y + dy * d)) { reach = Math.max(0, d - 4); break; }
        rim.push([x + dx * reach, y + dy * reach]);
      }
      c.fillStyle = '#e4b9770a'; c.beginPath(); rim.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill();
      c.save(); c.setLineDash([3, 7]); path(c, rim.concat([rim[0]]), '#d6bd8037', 1); c.restore();
    }
    for (const target of values(state.enemies)) {
      if (target.hp <= 0 || target.dead) continue;
      const source = lanternSource(state, target); if (!source) continue;
      path(c, [[num(source.x), num(source.y)], [num(target.x), num(target.y)]], '#d6bc7c32', 1);
      ellipse(c, num(target.x), num(target.y) + 7, num(target.r, 15) + 5, (num(target.r, 15) + 5) * .46, '#e1c58b13');
      c.strokeStyle = '#ddc68b94'; c.lineWidth = 1.5; c.beginPath(); c.arc(num(target.x), num(target.y) - 4, num(target.r, 15) + 5, -.8, .8); c.stroke();
    }
  }

  const chapterEnemyNames = { chaser: '巡炉刀兵', shooter: '炉火枪兵', shield: '执盾守卫', charger: '搬运撞兽',
    duelist: '守刃监工', brute: '重装炉卫', pyromancer: '提灯司炉者', boss: '炉心守卫' };
  const motionClamp = value => Math.max(0, Math.min(1, value));
  const motionEase = value => { const p = motionClamp(value); return p * p * (3 - 2 * p); };
  const ordinaryWindup = { chaser: .36, shooter: .6, ranged: .6, shield: .85, charger: .85 };
  const ordinaryCooldown = { chaser: .9, shooter: 1.3, ranged: 1.3, shield: 1.65, charger: 1.7 };
  function enemyPose(e, motion = {}, reduced = false) {
    const rhythm = e.rhythm, kind = e.kind || e.type, stunned = num(e.stun) > 0 || num(e.stagger) > 0;
    const locked = rhythm || num(e.windup) > 0 || num(e.chargeTime) > 0 || num(motion.release) > 0;
    const aim = Math.atan2(num(e.aimY, num(e.y)) - num(e.y), num(e.aimX, num(e.x) + 100) - num(e.x));
    const attackFacing = rhythm ? num(rhythm.angle, num(e.facing)) : num(e.chargeTime) > 0 ? Math.atan2(num(e.chargeY), num(e.chargeX, 1)) : locked ? num(e.windup) > 0 || num(motion.release) > 0 ? aim : num(e.facing) : num(motion.facing, num(e.facing));
    // A shield's front is gameplay geometry. Unlike a cosmetic body turn it
    // must never lead or trail its real defense arc while its gun takes aim.
    const facing = kind === 'shield' ? num(e.facing) : attackFacing;
    let phase = 'idle', type = '', progress = 0;
    if (rhythm) {
      phase = rhythm.phase; type = rhythm.type;
      progress = motionClamp(1 - num(rhythm.remaining) / Math.max(.001, num(rhythm.duration, 1)));
    } else if (num(e.chargeTime) > 0) {
      phase = 'active'; type = 'rush'; progress = motionClamp(1 - num(e.chargeTime) / .65);
    } else if (num(e.windup) > 0) {
      phase = 'windup'; type = kind === 'charger' ? 'rush' : kind === 'chaser' ? 'combo' : 'shot';
      progress = motionClamp(1 - num(e.windup) / (ordinaryWindup[kind] || .78));
    } else if (num(motion.release) > 0 && !stunned) {
      // The first rendered release frame is already the authoritative hit.
      // Only its follow-through is retained, never a delayed visual windup.
      type = kind === 'chaser' ? 'combo' : 'shot';
      const age = .28 - motion.release;
      phase = age < .075 ? 'active' : 'recover';
      progress = phase === 'active' ? motionClamp(age / .075) : motionClamp((age - .075) / .205);
    }
    if (stunned) { phase = 'stagger'; type = ''; progress = 0; }
    const winding = phase === 'windup', active = phase === 'active', recovering = phase === 'recover';
    const p = motionEase(progress), side = rhythm && num(rhythm.beat, 1) % 2 === 0 ? -1 : 1;
    const attack = winding || active || recovering;
    const walking = !attack && !stunned && !!motion.moving && !reduced;
    const step = walking ? Math.sin(num(motion.walk)) * (kind === 'brute' || kind === 'boss' ? 2.8 : 2.3) : 0;
    const pose = { facing, step, bob: walking ? -Math.abs(Math.sin(num(motion.walk))) * 1.2 : 0,
      tilt: walking ? Math.sin(num(motion.walk)) * .025 : 0,
      turn: Math.cos(facing) * .025,
      phase, type, progress, side, weaponAngle: facing, gunAngle: kind === 'shield' && attack ? aim : facing,
      reach: 0, lift: 0, recoil: 0, brace: 0 };
    if (type === 'quake') {
      // Strike damage resolves on the first active tick, so both fists must
      // already be down then rather than finishing their fall after the hit.
      pose.lift = winding ? motionEase(Math.min(1, progress * 1.4)) : recovering ? -(.7 * (1 - p)) : 0;
      pose.brace = winding ? p * .7 : active ? 1 : recovering ? (1 - p) * .8 : 0;
      pose.bob += winding ? 1.5 * p : active ? 3 : recovering ? 2 * (1 - p) : 0;
      const raiseTurn = Math.atan2(Math.sin(-Math.PI / 2 - facing), Math.cos(-Math.PI / 2 - facing));
      pose.weaponAngle = winding ? facing + raiseTurn * motionEase(Math.min(1, progress * 1.4)) : active ? facing : facing + side * .65 * (1 - p);
    } else if (type === 'rush') {
      pose.brace = winding ? p : active ? 1 : recovering ? (1 - p) : 0;
      pose.bob += pose.brace * 1.5;
      pose.tilt += Math.cos(facing) * (active ? .035 : -.025 * p);
      pose.reach = winding ? -4 * p : active ? 5 : 0;
      // The feet pump only while a charging body actually changes position.
      if (active && motion.moving && !reduced) pose.step = Math.sin(num(motion.walk) * 1.4) * 3;
    } else if (type === 'thrust' || type === 'hook') {
      pose.reach = winding ? -9 * p : active ? 13 : recovering ? 10 * (1 - p) : 0;
      pose.brace = winding ? p * .8 : active ? 1 : recovering ? .5 * (1 - p) : 0;
      pose.tilt += Math.cos(facing) * (winding ? -.02 * p : active ? .03 : recovering ? .02 * (1 - p) : 0);
      pose.lift = type === 'hook' && winding ? .5 * p : 0;
    } else if (type === 'combo' || type === 'sweep') {
      const swing = type === 'sweep' ? 1.35 : 1.0;
      pose.weaponAngle = facing + (winding ? side * (-.2 - swing * p) : active ? side * swing * p : recovering ? side * swing * (1 - p) : 0);
      pose.reach = winding ? -3 * p : active ? 5 : recovering ? 3 * (1 - p) : 0;
      pose.tilt += winding ? -side * .025 * p : active ? side * .03 : recovering ? side * .02 * (1 - p) : 0;
      pose.brace = winding ? p * .5 : active ? .8 : recovering ? .5 * (1 - p) : 0;
    } else if (type === 'shot' || type === 'fireball') {
      pose.lift = winding ? p * (type === 'fireball' ? 1 : .25) : recovering ? .2 * (1 - p) : 0;
      pose.recoil = active ? 5 * (1 - p * .7) : recovering ? 2 * (1 - p) : 0;
      pose.reach = winding ? 3 * p : -pose.recoil;
      pose.brace = winding ? p * .4 : active ? .6 : recovering ? .3 * (1 - p) : 0;
      pose.tilt -= Math.cos(facing) * pose.recoil * .005;
    }
    if (stunned) { pose.bob = 2; pose.tilt = -.035; }
    if (reduced) { pose.step = 0; pose.bob = 0; pose.tilt = 0; pose.turn = 0; }
    return pose;
  }
  function enemyMotionFrame(c, state, options = {}) {
    const room = state.room || {}, time = num(state.time), paused = !!options.paused;
    const key = [state.seed, state.mode, !!state.practice, room.id, room.index].join(':');
    let history = enemyMotionCache.get(c);
    if (!history || history.key !== key || time < history.time || time === 0 && history.time !== 0) {
      history = { key, time, enemies: new Map() }; enemyMotionCache.set(c, history);
    }
    const dt = Math.max(0, time - history.time), poses = new Map(), live = new Set();
    for (const e of values(state.enemies)) {
      if (!e || num(e.hp) <= 0 || e.dead) continue;
      const id = e.id, x = num(e.x), y = num(e.y); live.add(id);
      let entry = history.enemies.get(id);
      if (!entry || entry.kind !== (e.kind || e.type)) {
        entry = { kind: e.kind || e.type, x, y, facing: num(e.facing), walk: (Math.abs(hash(id)) % 13) * .2,
          moving: false, windup: num(e.windup), cooldown: num(e.attackCd), firedAt: -100 };
        history.enemies.set(id, entry);
      }
      if (dt > 0) {
        const distance = Math.hypot(x - entry.x, y - entry.y), stable = distance < 96 && dt <= .6;
        const movement = !paused && stable && distance > .025 && !num(e.stun) && !num(e.stagger);
        if (!paused) entry.moving = movement;
        if (movement) entry.walk += distance / (e.kind === 'boss' || e.kind === 'brute' ? 9 : 6);
        const releaseAge = num(ordinaryCooldown[e.kind || e.type]) - num(e.attackCd);
        // A delayed guest snapshot must not make an old shot look newly fired.
        // The live cooldown places follow-through at its actual release age.
        if (!paused && stable && entry.windup > 0 && num(e.windup) <= 0 && !e.rhythm && !num(e.stun) && !num(e.stagger) && num(e.attackCd) > entry.cooldown + .1 && releaseAge >= -1e-6 && releaseAge < .28) entry.firedAt = time - Math.max(0, releaseAge);
        const delta = Math.atan2(Math.sin(num(e.facing) - entry.facing), Math.cos(num(e.facing) - entry.facing));
        if (!paused) entry.facing += delta * Math.min(1, dt * 13);
        entry.x = x; entry.y = y; entry.windup = num(e.windup); entry.cooldown = num(e.attackCd);
      }
      const age = time - entry.firedAt;
      poses.set(id, enemyPose(e, { facing: entry.facing, walk: entry.walk, moving: entry.moving,
        release: age >= 0 && age < .28 ? .28 - age : 0 }, !!options.reducedMotion));
    }
    for (const id of history.enemies.keys()) if (!live.has(id)) history.enemies.delete(id);
    history.time = time;
    return poses;
  }
  function rivetPlate(c, x, y, w, h, copper = '#98654d', rim = '#d1a06b') {
    // A stepped plate has a bright upper lip and a recessed lower seam. Keep
    // its broad color blocks intact at 1x instead of covering it with grain.
    rect(c, x + 1, y, w - 2, h, '#233238'); rect(c, x, y + 2, w, h - 4, '#233238');
    rect(c, x + 2, y + 1, w - 4, h - 3, copper); rect(c, x + 2, y + 1, w - 4, 2, rim);
    rect(c, x + 2, y + 3, 2, h - 6, '#b28d68'); rect(c, x + w - 5, y + 3, 3, h - 5, '#5b4940');
    rect(c, x + 3, y + h - 3, w - 6, 1, '#171f27');
    for (const px of [x + 3, x + w - 5]) { rect(c, px, y + 4, 2, 2, '#e4c18c'); rect(c, px + 1, y + 5, 1, 1, '#605345'); }
  }
  function enemyBlade(c, e, pose, large = false) {
    const active = pose.phase === 'active', winding = pose.phase === 'windup';
    const reach = pose.reach, facing = pose.facing;
    const x = Math.cos(facing) * reach, y = -3 + Math.sin(facing) * reach * .65 - Math.max(0, pose.lift) * 22;
    path(c, [[Math.cos(facing) * 7, -9], [x + Math.cos(pose.weaponAngle) * 6, y + Math.sin(pose.weaponAngle) * 6]], '#8f987b', large ? 7 : 5);
    rect(c, x - (large ? 4 : 3), y - 3, large ? 8 : 6, 6, '#805d49'); rect(c, x - 2, y - 3, 3, 2, '#d0a471');
    blade(c, x, y, pose.weaponAngle, false, active && pose.type !== 'thrust', large);
    if (winding && pose.type === 'thrust') rect(c, x - 2, y - 3, 5, 6, '#d6bb86');
  }
  function enemyGun(c, pose, color = '#c8ae79') {
    const facing = num(pose.gunAngle, pose.facing);
    const x = Math.cos(facing) * pose.reach, y = -3 + Math.sin(facing) * pose.reach * .65 - pose.lift * 8;
    path(c, [[Math.cos(facing) * 5, -10], [x + Math.cos(facing) * 7, y + Math.sin(facing) * 7]], '#99876a', 5);
    gun(c, x, y, facing, 'pistol', color, true);
  }
  function quakeArms(c, pose, chapter = false, boss = false) {
    const down = pose.phase === 'active' || pose.phase === 'recover', lift = Math.max(0, pose.lift);
    const top = -21 - lift * 31 + (down ? 11 * (pose.phase === 'recover' ? 1 - motionEase(pose.progress) : 1) : 0);
    for (const side of [-1, 1]) {
      const x = side * (boss ? 31 : 28), hand = top + (down ? 16 : 0);
      path(c, [[side * 20, -19], [x, top + 8], [x + (down ? side * 3 : 0), hand]], chapter ? '#7e6650' : '#66765b', 11);
      rect(c, x - 8, hand - 5, 17, 13, chapter ? '#a2744d' : '#b1aa7b');
      rect(c, x - 7, hand - 5, 15, 3, chapter ? '#d09c60' : '#d2c694');
      rect(c, x - 6, hand - 4, 3, 10, '#e4c58c'); rect(c, x + 4, hand - 1, 3, 8, '#655044');
      rect(c, x - 5, hand + 3, 10, 2, '#524c42'); rect(c, x - 4, hand + 3, 2, 1, '#b2a47c');
    }
  }
  function furnaceCylinder(c, from, to, width, finish) {
    const dx = to[0] - from[0], dy = to[1] - from[1];
    const length = Math.hypot(dx, dy);
    c.save(); c.translate(from[0], from[1]); c.rotate(Math.atan2(dy, dx));
    rect(c, -2, -width / 2, length + 4, width, '#24353e');
    rect(c, 0, -width / 2 + 2, length, width - 4, finish);
    rect(c, 1, -width / 2 + 2, Math.max(1, length - 2), 2, '#c6ac7d');
    c.restore();
  }
  function furnaceActuator(c, shoulder, elbow, wrist, wide, extend) {
    const tip = Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]);
    furnaceCylinder(c, shoulder, elbow, 15, '#637b7f');
    furnaceCylinder(c, elbow, wrist, extend ? 11 : 14, extend ? '#aab6ae' : '#7b8b85');
    c.save(); c.translate(elbow[0], elbow[1]); c.rotate(tip);
    // A broad sleeve stays on the elbow as the brighter rod slides through it.
    rivetPlate(c, -6, -8, extend ? 20 : 13, 16, '#7c715c', '#d0b283');
    c.restore();
    c.save(); c.translate(wrist[0], wrist[1]); c.rotate(tip);
    const cap = wide ? 22 : extend ? 13 : 17;
    rivetPlate(c, -8, -cap / 2, 17, cap, '#927757', '#e3bf82');
    rect(c, 5, -cap / 2 + 2, 4, cap - 4, '#b6a786');
    for (let notch = -cap / 2 + 5; notch < cap / 2 - 3; notch += 5) rect(c, 5, notch, 3, 2, '#574e42');
    c.restore();
  }
  function furnaceKneel(c, facing) {
    const side = Math.cos(facing) < 0 ? -1 : 1;
    c.save(); c.scale(side, 1);
    path(c, [[-11, 7], [-17, 15], [-28, 17]], '#24343c', 13);
    path(c, [[12, 9], [19, 17], [31, 18]], '#24343c', 13);
    rivetPlate(c, -27, 10, 17, 12, '#6e746c', '#aca893');
    rivetPlate(c, 12, 12, 16, 12, '#858071', '#c7b48f');
    rect(c, -33, 19, 13, 4, '#4c5551');
    rect(c, 25, 20, 13, 4, '#545752');
    c.restore();
  }
  function furnaceBracedArms(c, facing, drop, bothArms) {
    const lead = Math.cos(facing) < 0 ? -1 : 1;
    for (const side of [-1, 1]) {
      const planted = bothArms || side === lead;
      const shoulder = [side * 21, -20];
      const elbow = [side * 34, planted ? -9 : -5];
      const wrist = [side * (planted ? 42 : 28), planted ? 16 - drop : 4 - drop * .4];
      furnaceActuator(c, shoulder, elbow, wrist, planted, false);
      rivetPlate(c, shoulder[0] - 10, shoulder[1] - 7, 20, 12, '#987e5f', '#dec18a');
    }
  }
  function furnaceOpenChest(c) {
    glow(c, 0, -8, 46, '#fbd37b75');
    rect(c, -15, -20, 30, 25, '#293234');
    for (const side of [-1, 1]) {
      c.save(); c.translate(side * 16, -8); c.rotate(side * -.24);
      rivetPlate(c, -6, -10, 12, 22, '#886b4d', '#e1bf85');
      c.restore();
    }
    rect(c, -9, -17, 18, 19, '#a75f35');
    crystal(c, 0, -8, 1.4, '#f3c16d');
    rect(c, -2, -15, 4, 11, '#fff2c6');
  }
  function furnaceArms(c, pose) {
    const { type, facing, phase, side } = pose;
    const progress = motionEase(pose.progress), winding = phase === 'windup';
    const reach = phase === 'active' ? 1 : phase === 'recover' ? 1 - progress : 0;
    const forwardX = Math.cos(facing), forwardY = Math.sin(facing);
    const leadSide = forwardX < 0 ? -1 : 1;
    const attackSide = type === 'combo' ? side : leadSide;
    const bracing = type === 'rush' ? pose.brace : 0;
    // Rear arm first, to keep the visible leading shoulder and its joint on top.
    for (const hand of [-leadSide, leadSide]) {
      const leading = hand === leadSide, striking = hand === attackSide && type !== 'rush';
      const shoulder = [hand * 25 + forwardX * bracing * (leading ? 7 : 3), -19 + forwardY * bracing * 3];
      const elbow = [shoulder[0] + hand * 3, shoulder[1] + 9];
      const wrist = [elbow[0], -3];
      if (striking && winding) {
        wrist[0] += (hand * 6 - forwardX * 10) * progress;
        wrist[1] -= (9 + forwardY * 3) * progress;
        elbow[0] += hand * 4 * progress;
        elbow[1] -= 4 * progress;
      } else if (striking && reach > 0) {
        const angle = type === 'sweep' ? pose.weaponAngle : facing;
        const length = type === 'thrust' ? 66 : type === 'sweep' ? 57 : 49;
        const hitX = Math.cos(angle) * length + hand * 5;
        const hitY = -9 + Math.sin(angle) * length * .72;
        wrist[0] += (hitX - wrist[0]) * reach;
        wrist[1] += (hitY - wrist[1]) * reach;
        elbow[0] += (shoulder[0] + (wrist[0] - shoulder[0]) * .42 - elbow[0]) * reach;
        elbow[1] += (shoulder[1] + (wrist[1] - shoulder[1]) * .42 + 3 - elbow[1]) * reach;
      } else if (bracing > 0) {
        wrist[0] += (forwardX * 6 - hand * 5) * bracing;
        wrist[1] -= 10 * bracing;
      }
      furnaceActuator(c, shoulder, elbow, wrist, striking && type === 'sweep', striking && type === 'thrust');
      const width = leading ? 16 + 7 * bracing : 16;
      rivetPlate(c, shoulder[0] - width / 2, shoulder[1] - 7, width, 14, leading ? '#a1815c' : '#896d50', '#dec18a');
      rect(c, shoulder[0] - 2, shoulder[1] - 1, 4, 4, '#3b525a');
      rect(c, shoulder[0] - 1, shoulder[1] - 1, 2, 2, '#ddc59e');
    }
  }
  function chapterConstruct(c, e, time, step, pose) {
    const kind = e.kind, attack = e.rhythm || {}, facing = pose.facing;
    const large = kind === 'brute', low = kind === 'charger', width = large ? 44 : low ? 38 : kind === 'shield' ? 28 : 24;
    const top = large ? -26 : low ? -13 : -17, height = large ? 36 : low ? 25 : 26;
    const stone = '#64757b', lightStone = '#a3b0ac', darkStone = '#35464e', copper = '#9e6947', brightCopper = '#cb965e', amber = '#f4be6b';
    if (low) {
      // A squat load carrier with four piston legs and forked copper tusks.
      for (const side of [-1, 1]) for (const end of [-1, 1]) {
        const x = side * 16, y = end * 6 + 7 + step * side * end;
        rect(c, x - 5, y - 3, 10, 13, '#1c302a'); rect(c, x - 4, y - 2, 8, 8, copper); rect(c, x - 3, y - 2, 3, 6, brightCopper);
      }
    } else {
      for (const side of [-1, 1]) {
        const x = side * (large ? 13 : 7), y = 6 + step * side;
        rect(c, x - (large ? 6 : 4), y, large ? 12 : 8, large ? 16 : 12, '#1b302a');
        rect(c, x - (large ? 5 : 3), y, large ? 10 : 6, large ? 11 : 8, darkStone);
        rect(c, x - (large ? 5 : 3), y + 2, large ? 10 : 6, 3, copper);
      }
    }
    rect(c, -width / 2 - 3, top - 2, width + 6, height + 3, '#172e2b');
    rect(c, -width / 2, top, width, height, stone); rect(c, -width / 2 + 1, top + 1, 6, height - 2, lightStone);
    rect(c, width / 2 - 7, top + 2, 7, height - 3, darkStone);
    rect(c, -width / 2, top + height - 8, width, 5, copper); rect(c, -width / 2, top + height - 8, width, 2, brightCopper);
    for (const side of [-1, 1]) { rect(c, side * (width / 2 - 5) - 1, top + 3, 3, 3, brightCopper); rect(c, side * (width / 2 - 5) - 1, top + height - 6, 2, 2, '#e1bc80'); }
    rect(c, -width / 2 + 7, top + 2, width - 14, 2, '#bcc1ae');
    rect(c, -width / 2 + 7, top + 5, width - 14, 1, '#34424a');
    for (const side of [-1, 1]) {
      const sx = side * (width / 2 - 5);
      rect(c, sx - 1, top + 9, 3, 5, '#313e44'); rect(c, sx, top + 9, 1, 3, '#cead77');
      rect(c, sx - 2, top + height - 11, 4, 1, '#25333b');
    }
    // Every construct shares an inset amber furnace, never an exposed face.
    const coreY = low ? -3 : -7, coreW = large ? 18 : 11;
    rect(c, -coreW / 2 - 3, coreY - 6, coreW + 6, 16, '#29352d'); rect(c, -coreW / 2 - 1, coreY - 5, coreW + 2, 13, copper);
    rect(c, -coreW / 2 + 1, coreY - 3, coreW - 2, 9, amber); rect(c, -2, coreY - 3, 3, 9, '#ffe6aa');
    for (let i = -1; i <= 1; i++) rect(c, i * 5 - 1, coreY - 5, 2, 13, '#5c4c36');
    if (attack.phase === 'windup') glow(c, 0, coreY, large ? 38 : 26, '#efad5225');
    if (!low) {
      const headY = large ? -45 : kind === 'pyromancer' ? -39 : -35, headW = large ? 29 : 22;
      rect(c, -headW / 2 - 2, headY, headW + 4, 23, '#1b302b'); rect(c, -headW / 2, headY + 1, headW, 20, stone);
      rect(c, -headW / 2 + 1, headY + 2, 5, 17, lightStone); rect(c, headW / 2 - 5, headY + 2, 5, 17, darkStone);
      rect(c, -headW / 2 - 3, headY, headW + 6, 5, copper); rect(c, -headW / 2 - 2, headY, headW + 4, 2, brightCopper);
      rect(c, -headW / 2 + 2, headY + 9, headW - 4, 5, '#24372f'); rect(c, -headW / 2 + 4, headY + 10, headW - 8, 2, amber);
      rect(c, -headW / 2 + 4, headY + 18, headW - 8, 2, copper);
      rect(c, -headW / 2 + 2, headY + 5, headW - 4, 1, '#ccd0b6');
      rect(c, -3, headY + 5, 6, 3, copper); rect(c, -2, headY + 5, 3, 1, '#ecc990');
      rect(c, -4, headY + 15, 2, 3, '#2c3941'); rect(c, 2, headY + 15, 2, 3, '#2c3941');
    } else {
      rect(c, -17, -20, 34, 10, copper); rect(c, -15, -19, 30, 3, brightCopper); rect(c, -10, -16, 20, 3, '#f4be6b');
    }
    if (kind === 'chaser' || kind === 'duelist') {
      if (kind === 'duelist') {
        rect(c, -16, -22, 32, 6, copper); rect(c, -18, -25, 12, 6, brightCopper); rect(c, 7, -25, 12, 6, brightCopper);
        rect(c, -3, -48, 6, 14, copper); rect(c, -2, -50, 4, 8, '#e6bd76');
      }
      enemyBlade(c, e, pose, kind === 'duelist');
    } else if (kind === 'shooter') {
      rect(c, -19, -25, 8, 19, '#34473b'); rect(c, -18, -27, 6, 4, copper);
      for (let y = -22; y < -9; y += 4) rect(c, -18, y, 6, 2, brightCopper);
      enemyGun(c, pose, brightCopper);
    } else if (kind === 'shield') {
      enemyGun(c, { ...pose, reach: pose.reach + 7 }, brightCopper);
      c.save(); c.translate(Math.cos(facing) * (17 + pose.reach * .35), -3 + Math.sin(facing) * 12 - pose.lift * 6); c.rotate(facing);
      rect(c, -5, -20, 11, 40, '#22382f'); rect(c, -3, -19, 9, 38, copper); rect(c, -2, -18, 3, 36, brightCopper);
      for (const y of [-13, 0, 13]) { rect(c, -3, y - 2, 9, 4, '#d7b37b'); }
      rect(c, 1, -6, 4, 12, '#5f5f4b'); c.restore();
    } else if (low) {
      for (const side of [-1, 1]) {
        const sx = Math.cos(facing) * 18 + Math.cos(facing + Math.PI / 2) * side * 12;
        const sy = -1 + Math.sin(facing) * 13 + Math.sin(facing + Math.PI / 2) * side * 8;
        path(c, [[sx, sy], [sx + Math.cos(facing) * 19, sy + Math.sin(facing) * 15]], copper, 7);
        path(c, [[sx, sy - 2], [sx + Math.cos(facing) * 19, sy + Math.sin(facing) * 15 - 2]], brightCopper, 3);
      }
      rect(c, -10, -26, 20, 6, darkStone); for (let x = -7; x <= 7; x += 7) rect(c, x, -28, 3, 6, copper);
    } else if (large) {
      for (const side of [-1, 1]) {
        if (pose.type === 'quake') {
          rect(c, side * 22 - 6, -24, 12, 4, brightCopper);
        } else {
          const y = -17 + step * side;
          rect(c, side * 27 - 7, y, 14, 26, darkStone); rect(c, side * 27 - 9, y - 4, 18, 14, stone);
          rect(c, side * 27 - 9, y - 4, 18, 4, brightCopper); rect(c, side * 27 - 6, y + 6, 12, 7, copper);
        }
      }
      if (pose.type === 'quake') quakeArms(c, pose, true);
      rect(c, -18, -29, 36, 6, copper); rect(c, -15, -29, 30, 2, brightCopper);
      for (const side of [-1, 1]) { rect(c, side * 12 - 3, -53, 6, 12, '#3e5048'); rect(c, side * 12 - 2, -53, 4, 3, copper); }
    } else if (kind === 'pyromancer') {
      rect(c, -15, 5, 30, 8, '#46574b'); rect(c, -12, 8, 24, 5, copper);
      rect(c, -16, -42, 32, 5, copper); rect(c, -19, -38, 38, 4, brightCopper);
      const handX = Math.cos(facing) * (22 + pose.reach), handY = -4 + Math.sin(facing) * 13 - pose.lift * 24;
      path(c, [[Math.cos(facing) * 9, -8], [handX, handY]], copper, 6);
      rect(c, handX - 2, handY - 43, 4, 57, '#594c35'); rect(c, handX - 1, handY - 43, 2, 53, '#bd945c');
      rect(c, handX - 14, handY - 45, 28, 4, brightCopper); lantern(c, handX, handY - 26, time, .8);
    }
  }
  function enemy(c, e, time, events = [], still = false, chapter = false, random = false, pose = null, coreRoom = false, viewTop = 0, rail = false) {
    if (!e || e.hp <= 0 || e.dead) return;
    const x = num(e.x), y = num(e.y), kind = e.kind || e.type, boss = kind === 'boss', r = num(e.r, boss ? 27 : 15);
    const recovering = boss && e.rhythm && e.rhythm.phase === 'recover' && num(e.stagger) <= 0;
    const overload = (random || chapter) && recovering && e.stage >= 2 && e.rhythm.type === 'quake' && num(e.rhythm.beats) === 2 && num(e.rhythm.beat) === 2 && num(e.weakTime) > 0;
    pose = pose || enemyPose(e);
    const step = pose.step, facing = pose.facing;
    const mechanicalCore = coreRoom && boss && !e.timber;
    const readout = mechanicalCore ? mechanicalReadout(y, viewTop) : null;
    const openingRush = mechanicalCore && e.rhythm?.type === 'rush' && e.rhythm.opening === true;
    const openingCore = mechanicalCore && e.coreExposed === true && num(e.weakTime) > 0;
    const quakeBrace = mechanicalCore && recovering && e.stage >= 2 && e.rhythm.type === 'quake' && e.rhythm.beats === 2 && e.rhythm.beat === 2;
    const coreImpact = mechanicalCore && events.find(({ event, age }) => event.enemyId === e.id && age <= .20 && furnaceCoreHit(event));
    const bodyDrop = openingCore || coreImpact ? 13 : quakeBrace ? 11 : 0;
    const drivingArms = mechanicalCore && ['combo', 'thrust', 'sweep', 'rush'].includes(pose.type);
    // Furnace flicker and hanging equipment share the simulation clock passed
    // by draw; pausing or repeating a guest snapshot preserves their position.
    shadow(c, x, y, mechanicalCore ? r * 1.12 : r, .43);
    if (recovering) {
      // This small mint opening belongs to the body, not an attack footprint.
      // Its arc drains with the authoritative recovery timer on every client.
      const left = Math.max(0, Math.min(1, num(e.rhythm.remaining) / Math.max(.01, num(e.rhythm.duration, 1))));
      ellipse(c, x, y + 9, r + 13, (r + 13) * .42, '#aadac51b');
      c.strokeStyle = '#b9e4c1a8'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(x, y + 9, r + 14, (r + 14) * .42, 0, -.5 * Math.PI, -.5 * Math.PI + Math.PI * 2 * left); c.stroke();
      for (const side of [-1, 1]) path(c, [[x + side * (r + 21), y - 4], [x + side * (r + 15), y + 2], [x + side * (r + 21), y + 8]], '#c5e8c6', 2);
    }
    if (e.elite && !boss) {
      glow(c, x, y - 12, 47, '#e4b96b1f');
      c.strokeStyle = '#dbb66c90'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(x, y + 6, r + 7, (r + 7) * .47, 0, 0, Math.PI * 2); c.stroke();
    }
    const storyMarked = typeof AdventureStoryDraw !== 'undefined' && AdventureStoryDraw.owns(kind);
    if (e.windup > 0 && !e.rhythm && !storyMarked) {
      if (e.attack === 'ring') {
        const rr = boss ? 104 : 38;
        ellipse(c, x, y + 5, rr, rr * .65, '#e696631b'); c.strokeStyle = '#de947a'; c.lineWidth = 2; c.setLineDash([6,5]); c.beginPath(); c.ellipse(x, y + 5, rr, rr * .65, 0, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      } else if (kind === 'charger' && e.attack === 'turn') {
        const face = num(e.facing);
        c.strokeStyle = '#efb281'; c.lineWidth = 2;
        c.beginPath(); c.arc(x, y, 30, face - 0.95, face + 0.95); c.stroke();
      } else {
        const angle = Math.atan2(num(e.aimY, y) - y, num(e.aimX, x + 100) - x), length = boss ? 550 : kind === 'shooter' ? 500 : kind === 'charger' ? 360 : 60;
        const tx = x + Math.cos(angle) * length, ty = y + Math.sin(angle) * length;
        const locked = kind === 'shooter' && e.attack === 'lock';
        path(c, [[x,y],[tx,ty]], kind === 'charger' ? '#ef8d702b' : locked ? '#f0c2a244' : '#d0876a22', boss ? 18 : kind === 'charger' ? 29 : locked ? 12 : 9);
        c.setLineDash(locked ? [] : [7,5]);
        path(c, [[x,y],[tx,ty]], kind === 'charger' ? '#ffb692cc' : locked ? '#ffe0c4' : '#eea17b9c', locked ? 3 : 2);
        c.setLineDash([]);
      }
    }
    if ((kind === 'charger' || kind==='brute') && (e.chargeTime > 0 || e.rhythm && e.rhythm.type==='rush' && e.rhythm.phase==='active')) { const a = e.rhythm ? num(e.rhythm.angle) : Math.atan2(num(e.chargeY), num(e.chargeX, 1)); path(c, [[x - Math.cos(a) * 46, y - Math.sin(a) * 46],[x,y]], '#e6ab7470', kind==='brute'?28:18); }
    const impact = coreImpact || events.find(({ event, age }) => event.enemyId === e.id && age <= .13 && ['enemy-hit','weakpoint-hit','environment-hit'].includes(event.type));
    if (num(e.washLean) > 0 && !boss) {
      ellipse(c, x + 10, y + 8, 18, 6, '#d7f4f6aa');
      ellipse(c, x - 4, y + 10, 7, 3, '#f4ffff');
    }
    c.save(); c.translate(Math.round(x), Math.round(y));
    if (num(e.washLean) > 0 && !boss) { c.rotate(.42); c.translate(12, 5); }
    c.translate(0, pose.bob); c.rotate(pose.tilt); c.transform(1, 0, pose.turn, 1, 0, 0);
    if (impact && !still) {
      const recoil = coreImpact ? (1 - impact.age / .20) * 6 : (1 - impact.age / .13) * (impact.event.type === 'weakpoint-hit' ? 3 : 1.7);
      c.translate(Math.cos(num(e.facing)) * -recoil, Math.sin(num(e.facing)) * -recoil);
    }
    if (mechanicalCore) {
      // Scale the entire pose around the soles, including its attached arms.
      c.translate(0, 20); c.scale(1.18, 1.28); c.translate(0, -20);
    }
    if (chapter && !boss) {
      if (typeof AdventureStoryDraw !== 'undefined' && AdventureStoryDraw.owns(kind)) AdventureStoryDraw.body(c, e, pose, time);
      else chapterConstruct(c, e, time, step, pose);
    } else if (boss) {
      const awakened = e.stage >= 2;
      glow(c, 0, -12, awakened?76:56, awakened?'#ef8b4532':'#cfa66217');
      if (bodyDrop) {
        furnaceKneel(c, facing);
        c.save(); c.translate(0, bodyDrop);
      } else {
        rect(c, -21, 5 + step, 15, 16, '#182a32'); rect(c, 8, 5 - step, 15, 16, '#182a32');
        rivetPlate(c,-21,5+step,15,13,'#7f7970','#bec2ac');rivetPlate(c,8,5-step,15,13,'#626b6b','#a2a995');
        rect(c,-22,18+step,17,3,'#3e4549');rect(c,7,18-step,17,3,'#303d45');
      }
      rect(c, -25, -24, 50, 34, '#182a32'); rect(c,-22,-23,44,30,'#465b64');
      // Separate sloped chest, rib plates and bronze hip segments, with a
      // charcoal gap around the furnace; this is no longer one green slab.
      rect(c,-19,-24,38,4,'#b8bba2');rect(c,-22,-20,44,5,'#85948e');
      rect(c,-21,-15,13,20,'#62787e');rect(c,9,-15,12,20,'#354c58');
      for(const side of[-1,1]){
        const px=side<0?-20:10;
        for(const py of[-12,-6,0]){rect(c,px,py,10,4,side<0?'#a48c68':'#79664f');rect(c,px,py,9,1,side<0?'#d7bd8c':'#ae926a');}
        rect(c,side*22-2,-16,4,4,'#ddbd7d');
      }
      rect(c,-9,-16,18,21,'#273841');rect(c,-8,-15,16,2,'#9d7b54');
      rect(c,-21,5,16,5,'#a17d55');rect(c,6,5,16,5,'#816446');rect(c,-18,5,10,1,'#e4c68f');rect(c,8,5,10,1,'#c4a573');
      if (bodyDrop) {
        furnaceBracedArms(c, facing, bodyDrop, quakeBrace);
      } else if (pose.type === 'quake') {
        rect(c, -31, -26, 14, 7, '#9f8965'); rect(c, 19, -26, 14, 7, '#8d795d');
      } else if (drivingArms) {
        furnaceArms(c, pose);
      } else {
        rect(c,-31,-23+step,14,25,'#6e7c7e');rect(c,-34,-18+step,5,18,'#344851');rect(c,19,-23-step,14,25,'#536974');rect(c,30,-18-step,5,18,'#293f4a');
        rivetPlate(c,-32,-26+step,16,12,'#a1815c','#dec18a');rivetPlate(c,18,-26-step,16,12,'#896d50','#c4aa7c');
        rect(c,-31,-9+step,13,4,'#bfac83');rect(c,20,-9-step,13,4,'#9e8b68');rect(c,-30,-3+step,11,5,'#394b53');rect(c,21,-3-step,11,5,'#2b424e');
      }
      const shoulderDrop = mechanicalCore && pose.type === 'rush' ? pose.brace * (openingRush ? 1.3 : 1) : 0;
      if (shoulderDrop) { c.save(); c.translate(Math.cos(facing) * 5 * shoulderDrop, 5 * shoulderDrop); }
      rect(c, -17, -47, 34, 25, '#192c34'); rect(c, -15, -45, 30, 23, '#778a8d'); rect(c, -13, -45, 8, 20, '#b0b9a7'); rect(c, 7, -45, 8, 20, '#405c68');
      rect(c,-20,-43,40,5,'#876b50');rect(c,-17,-45,34,4,'#aa8a5d');rect(c,-12,-49,24,5,'#d3b985');rect(c,-10,-49,17,1,'#f4dfb0');
      rect(c,-12,-39,24,1,'#d1b783');rect(c,-12,-36,24,7,'#243840');rect(c,-4,-29,8,6,'#738783');rect(c,-3,-29,2,4,'#d8c197');
      rect(c, -10, -35, 7, 4, '#e7b96d'); rect(c, 4, -35, 7, 4, '#e7b96d'); rect(c, -8, -26, 16, 3, '#334b3e');
      if (shoulderDrop) c.restore();
      c.save(); c.rotate(Math.PI / 4); rect(c, -6, -7, 12, 12, '#c8ab63'); rect(c, -3, -4, 6, 6, '#eee0a0'); c.restore();
      const headX = Math.cos(facing) * 5 * shoulderDrop, headY = 5 * shoulderDrop;
      grass(c, -12 + headX, -48 + headY, '#9cab6b'); grass(c, 12 + headX, -42 + headY, '#879f63');
      if(awakened){
        rect(c,-12,-18,24,22,'#302e25');rect(c,-9,-16,18,19,'#c3713f');rect(c,-5,-14,10,16,'#e8a355');rect(c,-2,-12,4,12,'#ffe3a1');
        for(const side of [-1,1]){path(c,[[side*10,-17],[side*17,-12],[side*15,-3],[side*21,2]],'#f4bb6f',2);rect(c,side*7-3,-36,6,4,'#ffe0a0');}
        for(let i=0;i<3;i++){const rise=(time*.024+i*13)%31;alpha(c,1-rise/31,()=>rect(c,-9+i*9,y%3-25-rise,2,3,'#eab36d'));}
      }
      if (overload) {
        // The final shock has opened the real, consumable weak point. Use the
        // chest rather than a second floor warning to separate it from danger.
        glow(c, 0, -8, 41, '#b2f2dc3a');
        rect(c, -11, -17, 22, 22, '#334b42'); rect(c, -8, -16, 16, 19, '#86c9b3'); rect(c, -4, -14, 8, 15, '#dbffe0');
        for (const side of [-1, 1]) path(c, [[side * 12, -19], [side * 18, -14], [side * 18, 3], [side * 12, 8]], '#b4e3c7', 2);
      }
      if (recovering) { glow(c, 0, -9, 33, '#b4e5c527'); rect(c, -5, -13, 10, 14, '#b9dcb4'); rect(c, -2, -11, 4, 10, '#f0f3cf'); }
      if (openingCore || coreImpact) furnaceOpenChest(c);
      if (pose.type === 'quake' && !quakeBrace) quakeArms(c, pose, false, true);
      if (bodyDrop) c.restore();
    } else if (kind === 'lamplighter') {
      const active = lanternActive(e), side = Math.cos(facing) < 0 ? -1 : 1;
      if (!active) c.rotate(-.13);
      // A low cloth hood, copper shoulder and one hanging square lantern make
      // this small supporter distinct from the tall, pointed fireball caster.
      rect(c, -9, 4 + step, 6, 10, '#1b302b'); rect(c, 4, 4 - step, 6, 10, '#1b302b');
      rect(c, -8, 5 + step, 5, 6, '#775b45'); rect(c, 4, 5 - step, 5, 6, '#775b45');
      c.fillStyle = '#766c51'; c.beginPath(); c.moveTo(-9, -18); c.lineTo(9, -18); c.lineTo(14, 9); c.lineTo(-13, 9); c.closePath(); c.fill();
      rect(c, -9, -16, 6, 23, '#aaa17a'); rect(c, 6, -14, 5, 22, '#514f3d'); rect(c, -11, 3, 23, 4, '#9b754d');
      rect(c, -11, -17, 8, 6, '#b08451'); rect(c, 5, -17, 8, 6, '#936643'); rect(c, -11, -17, 8, 2, '#d1aa6c');
      rect(c, -10, -30, 20, 18, '#263b2f'); rect(c, -8, -29, 16, 16, '#928063'); rect(c, -7, -28, 5, 13, '#b9a07a');
      rect(c, -9, -24, 18, 11, '#2a3b30'); rect(c, -5, -22, 3, 2, '#dbbd7c'); rect(c, 3, -22, 3, 2, '#dbbd7c');
      rect(c, -12, -30, 24, 5, '#b38f60'); rect(c, -10, -33, 20, 4, '#89734f'); rect(c, -5, -34, 10, 3, '#c3a571');
      rect(c,-8,-14,4,2,'#e0c08a');rect(c,6,-13,3,2,'#c3a06b');
      rect(c,-6,-3,3,8,'#c1ad7d');rect(c,-4,6,7,2,'#4d4642');rect(c,-3,7,5,1,'#d3b77e');
      rect(c,-7,-31,10,1,'#e3c694');rect(c,-6,-19,12,3,'#34414a');
      const handX = side * 19 + step * .45, handY = (active ? -7 : 0) + Math.abs(step) * .5;
      path(c, [[side * 8, -13], [handX, handY]], '#ae8a60', 5); rect(c, handX - 3, handY - 3, 6, 6, '#ddba83');
      path(c, [[handX, handY], [handX, handY + 7]], '#c9ad71', 2);
      if (active) lantern(c, handX, handY + 14, still ? 0 : time, .62);
      else { rect(c, handX - 5, handY + 7, 10, 13, '#5d5c43'); rect(c, handX - 3, handY + 9, 6, 8, '#847756'); rect(c, handX - 6, handY + 6, 12, 2, '#b7a472'); }
    } else if (kind === 'hookwarden') {
      const attack=e.rhythm||{},casting=attack.type==='hook'&&attack.phase==='windup',side=Math.cos(facing)<0?-1:1;
      rect(c,-12,4+step,8,13,'#1b302b');rect(c,5,4-step,8,13,'#1b302b');rect(c,-11,5+step,7,8,'#a08659');rect(c,5,5-step,7,8,'#84764f');
      rect(c,-17,-18,34,28,'#1c352e');rect(c,-14,-17,28,25,'#6a7767');rect(c,-13,-16,8,22,'#a3a786');rect(c,6,-15,8,22,'#435f52');
      rect(c,-18,-18,10,12,'#9c6d46');rect(c,8,-18,10,12,'#9c6d46');rect(c,-17,-18,8,3,'#d0a569');rect(c,9,-18,8,3,'#c39259');
      rect(c,-13,3,27,5,'#97764c');rect(c,-3,3,7,7,'#c7a66d');
      // The broad, low copper helmet and large exposed hook stay different
      // from the swordsman's tall crest and the lantern caster's pointed hat.
      rect(c,-13,-31,26,18,'#283e32');rect(c,-11,-31,22,17,'#896c49');rect(c,-10,-30,7,15,'#be955f');rect(c,5,-28,6,13,'#65583f');
      rect(c,-18,-31,36,6,'#a87848');rect(c,-15,-34,30,4,'#ce9a5b');rect(c,-10,-24,21,5,'#243b32');rect(c,-6,-23,4,2,'#f1c579');rect(c,3,-23,4,2,'#f1c579');
      rivetPlate(c,-13,-14,26,13,'#7b715e','#bbab7b');rect(c,-3,-10,6,4,'#33454b');rect(c,-1,-9,2,2,'#d0ac72');
      for(const sx of[-15,9]){rect(c,sx,-17,6,1,'#ecc992');rect(c,sx+1,-12,2,2,'#d2b381');}
      const handX=Math.cos(pose.weaponAngle)*(23+pose.reach),handY=-3-pose.lift*26+Math.sin(pose.weaponAngle)*(13+pose.reach*.6);
      path(c,[[side*9,-12],[handX,handY]],'#9e8056',6);rect(c,handX-4,handY-4,8,8,'#d0ac77');
      const hx=handX+side*13,hy=handY+(casting?-9*motionEase(pose.progress):4);
      for(let i=0;i<3;i++){c.strokeStyle=i%2?'#788a79':'#c2b383';c.lineWidth=2;c.beginPath();c.ellipse(side*(5+i*8),-5+i*3,5,3,i%2?.6:-.4,0,Math.PI*2);c.stroke();}
      path(c,[[handX,handY],[hx,hy]],'#b6b486',3);
      c.save();c.translate(hx,hy);c.scale(side,1);path(c,[[0,-10],[9,-11],[15,-4],[14,7],[7,13],[0,9],[5,3]],'#344d41',7);path(c,[[0,-10],[9,-11],[15,-4],[14,7],[7,13],[0,9],[5,3]],'#d8c797',3);c.restore();
      if(casting)path(c,[[hx-5,hy-16],[hx+7,hy-19],[hx+16,hy-12]],'#edce8f',2);
    } else if (kind === 'duelist') {
      rect(c,-10,4+step,7,12,'#172b29');rect(c,4,4-step,7,12,'#172b29');rect(c,-9,5+step,6,8,'#8b8570');rect(c,4,5-step,6,8,'#8b8570');
      rect(c,-15,-17,30,25,'#142c2a');rect(c,-12,-16,24,22,'#787f72');rect(c,-11,-16,7,20,'#a8ac8a');rect(c,5,-15,7,20,'#4e655c');
      rect(c,-14,2,29,5,'#b7a273');rect(c,-3,-16,6,20,'#a66453');rect(c,-8,7,7,10,'#675a4c');rect(c,2,7,7,10,'#675a4c');
      rect(c,-12,-35,24,22,'#203733');rect(c,-10,-34,20,19,'#9b9f86');rect(c,-9,-33,6,16,'#c5c6a4');rect(c,5,-31,5,15,'#647d6c');
      rect(c,-10,-26,20,6,'#243d36');rect(c,-6,-25,4,2,'#efc997');rect(c,3,-25,4,2,'#efc997');
      rect(c,-14,-36,28,5,'#70826b');rect(c,-4,-42,8,7,'#b89d68');rect(c,-2,-46,4,5,'#e0bd79');
      // A narrow red tabard divides the knight's steel breast and hip lames.
      rect(c,-14,-16,8,5,'#d0c4a2');rect(c,7,-15,8,5,'#a19d87');
      rect(c,-10,-10,6,9,'#596b74');rect(c,-9,-10,4,1,'#c9d0ba');rect(c,5,-9,5,9,'#354b59');
      rect(c,-2,-14,4,23,'#8e4e45');rect(c,-1,-13,1,21,'#d7976d');
      rect(c,-9,6,7,2,'#ab9975');rect(c,3,6,7,2,'#8a7e66');
      enemyBlade(c, e, pose, true);
    } else if (kind === 'brute') {
      const attack=e.rhythm||{},charging=attack.type==='rush'&&attack.phase==='active',staggered=e.stagger>0||e.stun>0;
      rect(c,-19,4+step,13,16,'#1b302b');rect(c,7,4-step,13,16,'#1b302b');rect(c,-18,5+step,11,11,'#a1875c');rect(c,8,5-step,11,11,'#90794f');
      rect(c,-26,-27,52,37,'#1c342c');rect(c,-22,-25,44,34,'#8c7957');rect(c,-21,-24,12,30,'#b19c6b');rect(c,10,-23,12,30,'#635e47');
      if(pose.type==='quake'){
        rect(c,-26,-25,11,5,'#b5ad7c');rect(c,15,-25,11,5,'#b5ad7c');
      }else{
        rect(c,-29,-23,13,29,'#65755a');rect(c,17,-23,13,29,'#596e52');rect(c,-32,-24,18,7,'#b5ad7c');rect(c,15,-24,18,7,'#b5ad7c');
      }
      rect(c,-15,-43,30,22,'#293b2e');rect(c,-12,-42,24,20,'#ac9f72');rect(c,-11,-41,7,17,'#d0bf8a');rect(c,5,-40,7,17,'#7f825f');
      rect(c,-18,-39,8,6,'#b5a77c');rect(c,-22,-45,6,11,'#dfc99a');rect(c,10,-39,8,6,'#a79870');rect(c,16,-45,6,11,'#d5c08c');
      rect(c,-8,-34,5,3,charging?'#ffe2a0':'#5a4838');rect(c,4,-34,5,3,charging?'#ffe2a0':'#5a4838');rect(c,-7,-25,14,4,'#4f4f37');
      rect(c,-20,2,40,6,'#626f50');rect(c,-4,1,8,9,'#d0b573');
      rivetPlate(c,-20,-23,40,23,'#987750','#d6b87d');
      rect(c,-5,-21,10,21,'#3d4142');for(const py of[-16,-10,-4])rect(c,-2,py,4,2,'#c8a26b');
      rect(c,-20,3,13,3,'#ab8e60');rect(c,8,3,13,3,'#8b7654');
      if(pose.type==='quake')quakeArms(c,pose);
      if(staggered){path(c,[[-24,-51],[-30,-58]],'#edcf8d',2);path(c,[[22,-53],[29,-58]],'#edcf8d',2);}
      if(e.huntTarget){
        // A broken red crest marks the quarry without changing its collision body.
        rect(c,-10,-46,20,5,'#713d35');rect(c,-7,-51,14,6,'#b8674b');rect(c,-3,-57,6,9,'#e5aa73');
        path(c,[[-19,-19],[-10,-13],[-16,-2]],'#d69362',3);path(c,[[17,-20],[10,-14],[15,-6]],'#c7895d',3);
        rect(c,-7,-34,4,3,'#eabd84');rect(c,4,-34,4,3,'#eabd84');
      }
    } else if (kind === 'pyromancer') {
      const attack=e.rhythm||{},casting=attack.phase==='windup';
      c.fillStyle='#233a33';c.beginPath();c.moveTo(-9,-23);c.lineTo(10,-23);c.lineTo(19,16);c.lineTo(-18,16);c.closePath();c.fill();
      rect(c,-11,-18,22,30,'#715f55');rect(c,-9,-17,7,28,'#9d7c5b');rect(c,5,-17,7,28,'#4e5147');rect(c,-2,-15,4,28,'#c6a05e');
      rect(c,-10,-35,20,21,'#20352f');rect(c,-8,-33,16,17,'#837a5d');rect(c,-6,-28,12,10,'#223831');rect(c,-4,-26,3,3,'#efbf75');rect(c,3,-26,3,3,'#efbf75');
      c.fillStyle='#927c57';c.beginPath();c.moveTo(-14,-31);c.lineTo(0,-50);c.lineTo(14,-31);c.closePath();c.fill();rect(c,-15,-33,30,4,'#c5a66c');
      rect(c,-8,-18,5,28,'#ac7959');rect(c,-7,-16,2,24,'#d8ac75');rect(c,6,-14,4,25,'#343e49');
      for(const py of[-10,-2,6]){rect(c,-1,py,3,2,'#ead092');rect(c,-3,py+2,2,2,'#906b4e');}
      rect(c,-2,-44,3,5,'#dabb82');rect(c,-10,-32,16,1,'#efcf97');
      const side=Math.cos(facing)<0?-1:1,handX=side*23+Math.cos(facing)*pose.reach,handY=-6-pose.lift*23+Math.sin(facing)*pose.reach*.6;
      path(c,[[side*8,-14],[handX,handY-5]],'#a78b66',5);path(c,[[handX,handY-9],[handX,handY+9]],'#c4aa71',2);
      lantern(c,handX,handY+12,time,casting?.88:.68);
      if(casting){glow(c,handX,handY+10,44,'#eaa35435');path(c,[[handX-12,handY+13],[handX,handY+20],[handX+12,handY+13]],'#f0d195',2);}
    } else if (kind === 'shield') {
      rect(c,-10,3+step,7,12,'#182932');rect(c,4,3-step,7,12,'#182932');rect(c,-10,4+step,7,7,'#8b7b62');rect(c,4,4-step,7,7,'#665b50');
      rect(c,-10,12+step,8,2,'#b5a083');rect(c,4,12-step,8,2,'#8f806b');
      rect(c,-14,-16,28,24,'#182830');rect(c,-12,-15,24,21,'#465b63');
      rivetPlate(c,-13,-15,26,19,'#936b50','#d1ad77');
      rect(c,-3,-12,6,14,'#35434a');rect(c,-2,-10,4,2,'#c9a76a');rect(c,-2,-6,4,2,'#c9a76a');
      rect(c,-15,-16,8,8,'#d4b17d');rect(c,8,-15,8,8,'#9d7958');rect(c,-13,4,27,4,'#574537');
      rect(c,-11,-33,22,21,'#172831');rect(c,-10,-32,20,18,'#66767c');rect(c,-9,-31,5,16,'#a8b1a5');rect(c,4,-30,5,16,'#40515a');
      rect(c,-9,-24,18,5,'#172831');rect(c,-6,-23,4,2,'#f1bd76');rect(c,3,-23,4,2,'#f1bd76');
      rect(c,-13,-33,26,5,'#a47a53');rect(c,-12,-33,23,2,'#e0bc83');rect(c,-3,-37,6,5,'#b28e60');rect(c,-2,-37,2,3,'#f3d59c');
      rect(c,-4,-17,2,3,'#25343c');rect(c,2,-17,2,3,'#25343c');
      enemyGun(c, { ...pose, reach: pose.reach + 7 });
      c.save();c.translate(Math.cos(facing)*pose.reach*.45,Math.sin(facing)*pose.reach*.3-pose.lift*8);c.rotate(facing+(e.shieldOpen>0||e.stun>0?-.5:0));
      rect(c,14,-18,9,36,'#172831');rect(c,15,-17,8,34,e.shieldOpen>0||e.stun>0?'#6e8287':'#ac8356');
      rect(c,14,-13,8,26,'#415961');rect(c,20,-11,4,22,e.shieldOpen>0||e.stun>0?'#a0b5af':'#ddbe84');
      for(const sy of[-13,10]){rect(c,15,sy,8,3,'#d4b17b');rect(c,16,sy,2,1,'#f1d8a6');}
      rect(c,17,-5,8,10,'#a98055');rect(c,18,-2,6,4,'#ead19b');rect(c,22,-2,2,3,'#7c5f42');c.restore();
    } else if (kind === 'charger') {
      rect(c,-12,2+step,8,12,'#263b31');rect(c,5,2-step,8,12,'#263b31');rect(c,-11,4+step,7,7,'#9d7d5e');rect(c,5,4-step,7,7,'#9d7d5e');
      rect(c,-15,-14,30,23,'#20382d');rect(c,-13,-13,26,20,'#a87e58');rect(c,-12,-12,7,18,'#d1a06d');rect(c,6,-11,7,17,'#785c47');rect(c,-14,3,29,5,'#6d6549');
      rect(c,-12,-30,24,19,'#263a30');rect(c,-10,-29,20,19,'#b69b70');rect(c,-9,-28,6,16,'#d6bf87');rect(c,-7,-22,4,4,e.windup>0?'#f3b071':'#493c31');rect(c,4,-22,4,4,e.windup>0?'#f3b071':'#493c31');rect(c,-5,-14,10,4,'#69593d');
      rect(c,-17,-28,7,5,'#bbab7f');rect(c,-20,-33,5,9,'#dec996');rect(c,10,-28,7,5,'#aa9b74');rect(c,15,-33,5,9,'#d9c38e');rect(c,-5,-33,10,6,'#8a674a');rect(c,-2,-37,4,7,'#ca8858');
      rivetPlate(c,-13,-12,26,15,'#976b50','#d6aa73');rect(c,-9,-11,18,2,'#bda17b');
      rect(c,-7,-17,14,5,'#675248');rect(c,-5,-16,10,2,'#c4a681');rect(c,-4,-15,2,2,'#362f30');rect(c,3,-15,2,2,'#362f30');
      if(e.windup>0){rect(c,-2,-52,5,9,'#efb281');rect(c,-2,-40,5,3,'#efb281');}
    } else if (kind === 'shooter' || kind === 'ranged') {
      rect(c, -8, 4 + step, 6, 10, '#19282f'); rect(c, 3, 4 - step, 6, 10, '#19282f'); rect(c, -8, 5 + step, 5, 6, '#746256'); rect(c, 3, 5 - step, 5, 6, '#746256');
      rect(c,-8,12+step,7,2,'#ad9475');rect(c,3,12-step,7,2,'#8d7a63');
      rect(c, -12, -13, 24, 21, '#192a32'); rect(c, -10, -12, 20, 18, '#666472'); rect(c, -9, -12, 5, 16, '#a69b91'); rect(c, 4, -9, 6, 15, '#3c4855');
      rect(c,-12,-13,6,8,'#a66f50');rect(c,-11,-13,5,2,'#d6aa77');rect(c,7,-12,5,7,'#805e4f');
      rect(c,-7,-8,3,11,'#655144');rect(c,-6,-8,1,9,'#ceaa76');
      for(const ax of[-3,1,5]){rect(c,ax,-8,2,5,'#d2a565');rect(c,ax,-8,2,1,'#f1ce8c');}
      rect(c, -10, 4, 21, 4, '#927348');rect(c,-1,4,4,4,'#d7b679');rect(c,-5,7,4,3,'#45434b');
      // A low hood and a charcoal respirator replace the shared green helmet.
      rect(c, -12, -27, 24, 19, '#192832'); rect(c, -9, -28, 18, 19, '#817b82'); rect(c,-8,-27,5,8,'#b2a69c');rect(c,5,-26,4,13,'#4a4d5a');
      rect(c, -7, -23, 14, 12, '#26343e'); rect(c, -4, -21, 3, 3, '#f1bd88'); rect(c, 3, -21, 3, 3, '#f1bd88');
      rect(c,-5,-15,10,3,'#53616a');rect(c,-3,-15,1,3,'#b7b5a0');rect(c,1,-15,1,3,'#b7b5a0');
      rect(c, -11, -28, 22, 4, '#a37d60');rect(c,-9,-28,14,1,'#e0b689');
      enemyGun(c, pose);
    } else {
      rect(c, -9, 4 + step, 6, 9, '#1a2930'); rect(c, 4, 4 - step, 6, 9, '#1a2930'); rect(c, -9, 5 + step, 5, 5, '#7e624d'); rect(c, 4, 5 - step, 5, 5, '#6b5548');
      rect(c,-9,11+step,6,2,'#b4956e');rect(c,4,11-step,6,2,'#9f805f');
      rect(c, -11, -10, 22, 17, '#172b32'); rect(c, -9, -10, 18, 16, '#45575e');
      rivetPlate(c,-9,-10,18,14,'#9b6550','#dbaf7b');rect(c,-3,-6,6,5,'#634c40');rect(c,-1,-5,2,3,'#e7bd7d');
      rect(c, -10, 2, 21, 5, '#4c413c');rect(c,-2,3,5,3,'#c4a16e');
      // Stepped copper brow and a dark visor give the blade guard a compact,
      // angular silhouette distinct from the gunner's low cloth hood.
      rect(c,-10,-26,20,17,'#1b2c34');rect(c,-8,-25,16,15,'#8d785f');rect(c,-8,-24,4,12,'#c3a17b');rect(c,5,-23,3,12,'#574d49');
      rect(c,-15,-22,30,5,'#4d5c61');rect(c,-13,-22,25,2,'#bf9464');rect(c,-12,-20,22,1,'#e6c28b');
      rect(c,-7,-18,15,5,'#202e36');rect(c,-5,-17,3,2,'#efb77e');rect(c,3,-17,3,2,'#efb77e');rect(c,-2,-12,7,2,'#b19169');
      rect(c,-5,-29,10,5,'#9e6d4d');rect(c,-3,-29,5,2,'#e1ba7e');rect(c,1,-31,4,3,'#6c5550');
      enemyBlade(c, e, pose);
    }
    if (boss && !mechanicalCore && e.rhythm && pose.type !== 'quake') {
      if (recovering && pose.type !== 'thrust') blade(c, 1, 8, Math.cos(facing) < 0 ? Math.PI * .75 : Math.PI * .25, false, false, true);
      else enemyBlade(c, e, pose, true);
    }
    if (e.hitFlash > 0 || e.flash > 0) { c.globalCompositeOperation = 'screen'; rect(c, boss ? -21 : -10, boss ? -43 : -24, boss ? 42 : 20, boss ? 55 : 31, '#d9d69c60'); }
    c.restore();
    if (num(e.weakTime) > 0) {
      // The mark sits on the body, away from its name and health/posture bars.
      // Its remaining arc is simulation state, so repeated snapshots cannot
      // restart the opportunity or make a consumed weak point look available.
      const radius = boss ? 13 : kind === 'brute' ? 12 : 9, cy = mechanicalCore ? y + pose.bob - 18 + bodyDrop * 1.28 : y - (boss ? 10 : 7);
      const ratio = Math.min(1, num(e.weakTime) / (openingCore ? 3.5 : 1.6));
      glow(c,x,cy,radius*2.6,'#e9bd6628');
      for(const side of [-1,1]){
        path(c,[[x+side*(radius+4),cy-5],[x+side*radius,cy-5],[x+side*radius,cy+5],[x+side*(radius+4),cy+5]],'#f9d68e',2);
      }
      path(c,[[x,cy-5],[x+4,cy],[x,cy+5],[x-4,cy],[x,cy-5]],'#fff0bb',2);
      c.strokeStyle='#edbf73';c.lineWidth=1;c.beginPath();c.arc(x,cy,radius+7,-Math.PI/2,-Math.PI/2+Math.PI*2*ratio);c.stroke();
    }
    if (kind === 'shield') { if(e.shieldOpen>0||e.stun>0)label(c,'破绽',x,y-46,'#eac891',8);else{c.strokeStyle='#d3c38b88';c.lineWidth=2;c.beginPath();c.arc(x,y,num(e.r,18)+10,num(e.facing)-Math.PI/3,num(e.facing)+Math.PI/3);c.stroke();} }
    if (e.hp < e.maxHp || boss || e.elite) bar(c, x, readout?.health ?? y - (boss ? 60 : e.elite ? 51 : 36), boss ? 64 : e.elite ? 43 : 25, e.hp / Math.max(1, e.maxHp || e.hp), boss || e.elite ? '#e2bb70' : '#d08d6f', boss || e.elite ? 4 : 3);
    if (e.maxPosture > 0 && (num(e.posture) > 0 || kind === 'duelist' || boss || e.elite && e.rhythm)) {
      const ratio=num(e.posture)/e.maxPosture, width=boss?64:e.elite?43:25, by=readout?.posture ?? y-(boss?53:e.elite?44:30), nearBreak=ratio>=.75;
      bar(c, x, by, width, ratio, e.stagger > 0 ? '#fff0b5' : nearBreak ? '#f7d18d' : '#d99c69', 3);
      if(nearBreak)for(const side of [-1,1])path(c,[[x+side*(width/2+7),by-3],[x+side*(width/2+4),by],[x+side*(width/2+7),by+3]],'#f7d18d',1);
      if (e.stagger > 0) label(c, openingCore ? '炉芯外露' : '失衡', x, readout?.stagger ?? y - (boss ? 91 : 87), '#ffe2a4', openingCore ? 13 : 10);
    }
    const chapterName = e.name || (rail ? '旧线守卫' : chapterEnemyNames[kind] || '炉卫');
    if (e.elite && !boss) {
      const crownY = y - 64;
      path(c, [[x - 8, crownY - 4],[x - 6, crownY + 2],[x + 6, crownY + 2],[x + 8, crownY - 4],[x + 3, crownY - 1],[x, crownY - 7],[x - 3, crownY - 1],[x - 8, crownY - 4]], '#e8c67d', 2);
      label(c, chapter ? chapterName : e.huntTarget ? '逐迹巨兽' : {duelist:'守刃者',brute:'冲撞巨兽',pyromancer:'引火祭司',hookwarden:'链钩监工'}[kind] || '精英', x, crownY - 15, e.huntTarget ? '#e7b18a' : '#ebcf8e', 8);
    }
    if (chapter && !boss && !e.elite) label(c, chapterName, x, y - (kind === 'charger' ? 40 : 50), '#d6b789', 8);
    if (kind === 'lamplighter') label(c, '提灯侍从', x, y - 48, '#d8c18e', 8);
    if (boss) label(c, e.stage>=2?'炉心守卫 · 炉火觉醒':'炉心守卫', x, readout?.name ?? y - 72, e.stage>=2?'#efbc84':'#ddca97', 9);
  }
  function bullet(c, b, state) {
    const x = num(b.x), y = num(b.y), r = num(b.r, 3), friendly = b.friendly !== false;
    const vx = num(b.vx), vy = num(b.vy), speed = Math.hypot(vx, vy) || 1, dx = vx / speed, dy = vy / speed;
    if (b.hook) {
      const owner = values(state && state.enemies).find(e=>e.id===b.owner&&e.hp>0&&!e.dead);
      if (!owner || b.ttl !== undefined && num(b.ttl) <= 0 || b.life !== undefined && num(b.life) <= 0) return;
      const ox=num(owner.x),oy=num(owner.y)-3,length=Math.hypot(x-ox,y-oy),links=Math.min(64,Math.floor(length/12));
      // Each link spans only the authoritative live projectile. No trail is
      // retained after wall collision, room transition or the caster's death.
      path(c,[[ox,oy],[x,y]],'#263c32',4);
      for(let i=1;i<=links;i++){
        const t=i/(links+1),cx=ox+(x-ox)*t,cy=oy+(y-oy)*t;
        c.save();c.translate(cx,cy);c.rotate(Math.atan2(y-oy,x-ox));c.strokeStyle=i%2?'#a4ab82':'#c8ba8d';c.lineWidth=1.5;
        c.beginPath();c.ellipse(0,0,4.5,i%2?2.4:1.1,0,0,Math.PI*2);c.stroke();c.restore();
      }
      c.save();c.translate(x,y);c.rotate(Math.atan2(vy,vx));
      path(c,[[-11,-5],[-2,-9],[7,-6],[12,2],[8,11],[-1,12],[-7,7],[-1,2]],'#203b32',8);
      path(c,[[-11,-5],[-2,-9],[7,-6],[12,2],[8,11],[-1,12],[-7,7],[-1,2]],'#dfce9a',4);
      path(c,[[-2,-9],[7,-6],[12,2]],'#fff0c0',1.5); c.restore();
      return;
    }
    if(b.kind==='fireball'||b.fireball){
      const core=friendly?'#d2f0d2':'#ffe2a0',edge=friendly?'#6db9ac':'#dd8e50';
      glow(c,x,y,Math.max(20,r*4),friendly?'#86d4c441':'#f2a4553b');
      for(let i=3;i>=1;i--)alpha(c,.34-i*.06,()=>ellipse(c,x-dx*i*9,y-dy*i*9,Math.max(2,r-i),Math.max(2,r-i),edge));
      ellipse(c,x,y,r+2,r+2,edge);ellipse(c,x,y,Math.max(1,r-1),Math.max(1,r-1),core);
      if((b.reflectable||b.fireball)&&!friendly){c.strokeStyle='#f5d99d';c.lineWidth=2;c.beginPath();c.arc(x,y,r+6,-Math.PI*.25,Math.PI*.25);c.stroke();c.beginPath();c.arc(x,y,r+6,Math.PI*.75,Math.PI*1.25);c.stroke();}
      if(friendly)path(c,[[x-dx*(r+7)-dy*5,y-dy*(r+7)+dx*5],[x-dx*(r+2),y-dy*(r+2)],[x-dx*(r+7)+dy*5,y-dy*(r+7)-dx*5]],'#d8f5db',2);
      return;
    }
    if (friendly && b.railAlly === true && (railChapter(state) || routeChapter(state) || trainChapter(state))) {
      path(c, [[x - dx * 11, y - dy * 11], [x, y]], '#93c8cc8c', 2);
      rect(c, x - 2, y - 2, 4, 4, '#8cbac5');
      rect(c, x - 1, y - 1, 2, 2, '#dcf0e9');
      return;
    }
    const scatter=friendly&&b.weapon==='scatter',trail=friendly?(scatter?7:14):7;
    c.lineCap = 'round'; path(c, [[x - dx * trail, y - dy * trail], [x, y]], friendly ? scatter?'#edc89080':'#efd89b60' : '#d98c7066', friendly ? scatter?4:2 : 4); c.lineCap = 'butt';
    if (friendly) { rect(c, x - r, y - r, r * 2, r * 2, '#efd293'); rect(c, x - 1, y - 1, 3, 3, '#fff4c6'); }
    else { glow(c, x, y, 14, '#e8a67533'); ellipse(c, x, y, r + 1, r + 1, '#8d594c'); ellipse(c, x, y, r, r, '#e4a576'); rect(c, x - 1, y - 1, 2, 2, '#ffe5a5'); }
  }
  function particle(c, p, time) {
    const x = num(p.x), y = num(p.y), life = num(p.ttl ?? p.life, 1), maxLife = num(p.maxLife ?? p.duration ?? p.life, 1), ratio = Math.max(0, Math.min(1, life / Math.max(.01, maxLife))), opacity = Math.min(1, ratio * 1.5);
    const kind = p.kind || p.type;
    alpha(c, opacity, () => {
      if (p.text != null || kind === 'text' || kind === 'damage') label(c, p.text ?? p.amount ?? '', x, y, p.color || '#f2d7a2', num(p.size, 12));
      else if (kind === 'ring' || kind === 'explosion' || kind === 'blast') { const radius = num(p.r ?? p.radius, 20) * (.35 + (1 - ratio) * .65); glow(c, x, y, radius, '#f4c0794d'); c.strokeStyle = p.color || '#e5b16f'; c.lineWidth = 3 * ratio + 1; c.beginPath(); c.arc(x, y, radius, 0, Math.PI * 2); c.stroke(); }
      else if (kind === 'water') { const radius = num(p.r, 40) * (.45 + (1 - ratio) * .55); ellipse(c,x,y,radius,radius*.58,'#9acdd014'); c.strokeStyle='#addbce';c.lineWidth=2;c.beginPath();c.ellipse(x,y,radius,radius*.58,0,0,Math.PI*2);c.stroke();for(let i=0;i<9;i++){const angle=i*Math.PI*2/9;rect(c,x+Math.cos(angle)*radius,y+Math.sin(angle)*radius*.58,3,5,'#aed8ce');} }
      else if (kind === 'smoke' || kind === 'steam') ellipse(c, x, y, num(p.r, 5), num(p.r, 5) * .7, p.color || '#a2ae8870');
      else if (kind === 'trail') { ellipse(c,x,y+7,num(p.r,14)*.8,num(p.r,14)*.36,'#bad4aa45');rect(c,x-7,y-22,14,24,p.color||'#a7c6a3'); }
      else if (kind === 'slash') { const angle=num(p.angle,.25),arc=num(p.arc,2.1);c.strokeStyle=p.color||'#e5c78e';c.lineWidth=2+ratio*3;c.beginPath();c.arc(x,y,num(p.r,22),angle-arc/2,angle+arc/2);c.stroke(); }
      else if (kind === 'shockwave') { const radius=num(p.r,80)*(.86+(1-ratio)*.14);c.strokeStyle=p.color||'#e5c78e';c.lineWidth=2+ratio*4;c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.stroke();c.strokeStyle='#f0d7a340';c.lineWidth=2;c.beginPath();c.arc(x,y,radius*.92,0,Math.PI*2);c.stroke(); }
      else if (kind === 'counter') { const radius=9+(1-ratio)*num(p.r,30);c.strokeStyle=p.color||'#d9e6bd';c.lineWidth=1+ratio*2;c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.stroke(); }
      else { const size = num(p.size ?? p.r, 3); rect(c, x - size / 2, y - size / 2, size, size, p.color || '#c6c396'); }
    });
  }
  function pickup(c, item, time) {
    const x=num(item.x),y=num(item.y)+Math.sin(time*.004+num(item.x))*3;shadow(c,x,y,10,.25);glow(c,x,y,27,'#e5a08e1a');
    if(item.kind==='heart'){const s=2;const shape=['0110110','1111111','1111111','0111110','0011100','0001000'];shape.forEach((row,iy)=>[...row].forEach((v,ix)=>{if(v==='1')rect(c,x+(ix-3)*s,y+(iy-3)*s,s,s,iy<2?'#e9ad89':'#cb8c76');}));rect(c,x-3,y-4,3,2,'#f3d4ac');}
    else crystal(c,x,y,.7,'#dfc780');
  }
  function aimReticle(c, p, time) {
    if (!p || p.downed || !Number.isFinite(p.aimX) || !Number.isFinite(p.aimY)) return;
    const x = p.aimX, y = p.aimY; c.strokeStyle = '#d9dfb480'; c.lineWidth = 1;
    for (const [dx,dy] of [[-1,-1],[1,-1],[-1,1],[1,1]]) { path(c, [[x + dx * 5, y + dy * 9],[x + dx * 9, y + dy * 9],[x + dx * 9, y + dy * 5]], '#d9dfb480'); }
    rect(c, x, y, 1, 1, '#e6ddb4');
  }
  function paintWeaponCue(c, cue) {
    if (!cue || cue.latched) return;
    const x = num(cue.x), y = num(cue.y);
    if (cue.type === 'echo') {
      if (cue.targetId) return;
      path(c, [[x, y - 6], [x + 15, y], [x, y + 6], [x - 15, y], [x, y - 6]], '#91c5ffce', 2);
      rect(c, x - 1, y - 1, 3, 3, '#c6e6ff');
      return;
    }
    const vent = cue.type === 'vent', markY = y + (vent ? 0 : 9);
    const width = Math.max(16, num(cue.r) + 5);
    for (const side of [-1, 1]) {
      const outer = x + side * width, inner = x + side * (width - 7);
      const corner = vent ? [[outer, markY - 9], [inner, markY], [outer, markY + 9]] :
        [[outer, markY - 6], [outer, markY + 3], [inner, markY + 6]];
      path(c, corner, '#152522c4', 4);
      path(c, corner, vent ? '#a1eadb' : '#f3cf8f', 2);
    }
  }
  function interceptLanding(c, { x, y }) {
    // A small stance mark distinguishes the destination from an attack area.
    c.save();
    ellipse(c, x, y, 20, 12, '#879ac022');
    for (const side of [-1, 1]) {
      path(c, [[x + side * 22, y - 8], [x + side * 13, y], [x + side * 22, y + 8]], '#9eafd0ba', 3);
    }
    rect(c, x - 4, y - 1, 8, 2, '#9eafd08c');
    c.restore();
  }
  function interceptBadge(c, e, viewTop) {
    const x = Math.round(e.x), y = Math.round(furnaceReadout(e.y, viewTop).cue);
    c.save();
    rect(c, x - 13, y - 11, 26, 22, '#17252f');
    rect(c, x - 13, y - 11, 26, 2, '#a3b8d8');
    rect(c, x - 13, y + 9, 26, 2, '#a3b8d8');
    label(c, '截', x, y, '#d1def2', 15);
    c.restore();
  }
  function ambient(c, state, time) {
    // A few slow gold specks give still rooms life, without resembling bullets.
    for (let i = 0; i < 13; i++) {
      const x = (i * 137.7 + 49 + Math.sin(time * .0002 + i) * 14) % W, y = (i * 83.4 + 50 - time * .003) % H;
      if (y > 0) alpha(c, (.25 + Math.sin(time * .001 + i) * .2), () => rect(c, x, y, 1, 1, '#d8c795'));
    }
    paintVignette(c, 'vignette:play', '#091a2600', '#091a2610', '#091a2666');
  }
  function railGuard(c, e, state, pose, viewTop, still) {
    if (e.hp <= 0 || e.dead) return;
    const x = num(e.x), y = num(e.y), rhythm = e.rhythm;
    const stalled = e.stagger > 0, opening = e.weakTime > 0;
    const shorted = stalled && values(state.combatEvents).some(event =>
      event.type === 'environment-hit' && event.source === 'rail' && event.enemyId === e.id &&
      num(state.time) - num(event.time, -10) < 2.8);
    const readout = mechanicalReadout(y, viewTop);
    const eye = shorted ? '#b9f2d9' : rhythm?.phase === 'windup' ? '#f5b17d' : '#dfa66d';
    const driving = e.chargeTime > 0 && !stalled;
    const trackStep = !still && driving ? Math.floor(num(state.time) * 15) % 4 : 0;
    const reach = shorted ? 1 : Math.max(0, num(pose?.reach));
    const angle = shorted ? num(e.facing) : num(pose?.weaponAngle, num(rhythm?.angle, num(e.facing)));
    shadow(c, x, y + 7, 49, .46);
    c.save(); c.translate(Math.round(x), Math.round(y));
    c.translate(0, stalled ? 8 : num(pose?.bob));
    c.rotate(stalled ? -.09 : num(pose?.tilt));
    c.translate(0, 21); c.scale(1.16, 1.08); c.translate(0, -21);
    c.save(); c.rotate(angle);
    // A broad buffer and its two exposed rams replace the furnace guard's fists.
    for (const side of [-1, 1]) {
      path(c, [[13, side * 14], [35 + reach, side * 14]], '#25343d', 10);
      path(c, [[18, side * 14], [37 + reach, side * 14]], '#a38a69', 5);
    }
    rect(c, 30 + reach, -22, 13, 44, '#253640');
    rect(c, 32 + reach, -20, 9, 40, '#8b9490');
    for (const sy of [-17, 13]) rect(c, 34 + reach, sy, 6, 5, '#d6b283');
    c.restore();
    // Two separate tracked bogies and a low plated car body.
    for (const side of [-1, 1]) {
      const sx = side === -1 ? -39 : 18;
      rect(c, sx, -16, 21, 39, '#26333e');
      rect(c, sx + 3, -14, 15, 35, '#566366');
      for (let sy = -11; sy <= 17; sy += 7) {
        rect(c, sx + 3, sy + trackStep, 15, 2, '#9a907b');
      }
      for (const sy of [-9, 13]) {
        ellipse(c, sx + 10, sy, 6, 6, '#343e43');
        rect(c, sx + 8, sy - 2, 4, 4, '#a59375');
      }
    }
    rect(c, -32, -40, 64, 53, '#23343e');
    rect(c, -29, -38, 58, 47, '#65747a');
    rect(c, -25, -43, 50, 10, '#82918d');
    rect(c, -22, -45, 45, 3, '#b1a486');
    rect(c, -28, -33, 56, 5, '#a8906e');
    rect(c, -28, -28, 56, 3, '#32454c');
    for (const side of [-1, 1]) {
      const sx = side < 0 ? -26 : 11;
      rect(c, sx, -22, 15, 24, '#465861');
      for (let sy = -20; sy <= -2; sy += 6) {
        rect(c, sx + 2, sy, 11, 2, '#9c8b71');
        rect(c, sx + 2, sy + 2, 11, 1, '#303f44');
      }
      rect(c, side * 24 - 2, 4, 4, 4, '#b5a382');
    }
    path(c, [[-17, -43], [-17, -53], [14, -53], [22, -43]], '#394d54', 4);
    rect(c, -17, -54, 31, 2, '#a4977c');
    rect(c, -9, -28, 18, 31, '#20333c');
    rect(c, -7, -25, 14, 18, opening ? '#79bba7' : '#524f44');
    glow(c, 0, -19, shorted ? 33 : 19, shorted ? '#93efd760' : '#ffc17540');
    rect(c, -6, -21, 12, 5, eye);
    rect(c, -3, -22, 6, 2, '#fff0bb');
    if (opening) crystal(c, 0, -8, .72, '#c7f0cb');
    if (driving || shorted) {
      for (const sx of [-13, 8]) {
        rect(c, sx, 10, 5, 12, '#795f49');
        rect(c, sx - 2, 20, 9, 3, shorted ? '#b7e5d2' : '#c39d64');
      }
    }
    if (shorted) {
      for (const side of [-1, 1]) path(c, [[side * 24, -38], [side * 33, -45], [side * 30, -36], [side * 40, -40]], '#a8ead8', 2);
    }
    c.restore();
    bar(c, x, readout.health, 75, num(e.hp) / Math.max(1, num(e.maxHp, 1)), '#ddb683', 5);
    if (num(e.posture) > 0) bar(c, x, readout.posture + 2, 75, num(e.posture) / Math.max(1, num(e.maxPosture, 1)), '#cca079', 3);
    label(c, e.name || '旧线守卫', x, readout.name, '#e0c499', 10);
    if (stalled) label(c, shorted ? '短路停机' : '失衡', x, readout.stagger, shorted ? '#c3f3da' : '#ebd49a', 10);
  }
  function trainReturner(c, e, pose, viewTop, still) {
    if (e.hp <= 0 || e.dead) return;
    pose = pose || enemyPose(e, {}, still);
    const x = num(e.x), y = num(e.y), r = num(e.r, 47), readout = mechanicalReadout(y, viewTop);
    const open = num(e.weakTime) > 0, stagger = num(e.stagger) > 0 || num(e.stun) > 0;
    const winding = pose.phase === 'windup', active = pose.phase === 'active';
    const angle = num(pose.weaponAngle, num(e.facing)), step = num(pose.step), reach = num(pose.reach);
    const hot = winding || active, light = open ? '#bcead3' : hot ? '#ffd68c' : '#e7a176';
    shadow(c, x, y + 8, r + 9, .53);
    c.save(); c.translate(Math.round(x), Math.round(y));
    c.translate(0, num(pose.bob)); c.rotate(num(pose.tilt)); c.scale(r / 47, r / 47);
    // Both articulated limbs stay visible between attacks. Their reach and
    // sweep follow the authoritative wind-up pose rather than a new blade.
    c.save(); c.rotate(angle);
    for (const side of [-1, 1]) {
      const lift = num(pose.lift) * 17, handX = 56 + reach + (side > 0 ? 8 : 0);
      const handY = side * (29 + num(pose.brace) * 6) - lift;
      const arm = [[20, side * 26], [35, side * 38], [handX - 9, handY]];
      path(c, arm, '#1b2a30', 19); path(c, arm, '#637377', 12);
      path(c, [[26, side * 30], [35, side * 38], [handX - 9, handY]], '#a18f6e', 4);
      rect(c, 31, side * 38 - 5, 9, 10, '#b1a47d');
      rect(c, handX - 13, handY - 8, 21, 16, '#293e46');
      rect(c, handX - 9, handY - 9, 13, 5, '#aa9670');
      for (const jaw of [-1, 1]) {
        path(c, [[handX, handY + jaw * 5], [handX + 13, handY + jaw * 9], [handX + 17, handY + jaw * 4]], '#293840', 7);
        path(c, [[handX + 1, handY + jaw * 5], [handX + 13, handY + jaw * 9], [handX + 17, handY + jaw * 4]], '#b5a17b', 3);
      }
    }
    c.restore();
    // Heavy feet and overhead lifting frame establish the silhouette first.
    for (const side of [-1, 1]) {
      const lx = side * 34, ly = 18 + side * step;
      rect(c, lx - 17, ly - 23, 34, 40, '#20333e'); rect(c, lx - 14, ly - 21, 28, 32, '#536772');
      rect(c, lx - 15, ly + 9, 30, 9, '#334953'); rect(c, lx - 12, ly + 9, 24, 3, '#869084');
      for (let dx = -10; dx < 13; dx += 8) rect(c, lx + dx, ly + 13, 4, 5, '#283940');
      path(c, [[lx, ly - 19], [side * 30, -51], [side * 20, -65]], '#23343d', 10);
      path(c, [[lx, ly - 19], [side * 30, -51], [side * 20, -65]], '#8d8d76', 4);
      rect(c, lx - 4, ly - 9, 8, 8, '#b4a27e');
    }
    rect(c, -32, -66, 64, 10, '#30424d'); rect(c, -29, -66, 58, 3, '#a39374');
    rect(c, -43, -51, 86, 62, '#1a2c37'); rect(c, -39, -49, 78, 55, '#586a72');
    rect(c, -36, -51, 72, 9, '#84938d'); rect(c, -33, -50, 66, 2, '#bca581');
    rect(c, -29, -38, 58, 35, '#364c58'); rect(c, -24, -35, 48, 26, '#263c47');
    for (const side of [-1, 1]) {
      const tx = side * 29;
      rect(c, tx - 7, -39, 14, 27, '#283f48');
      for (const ty of [-35, -28, -21]) rect(c, tx - 4, ty, 8, 2, '#a39275');
      rect(c, tx - 3, 0, 6, 4, '#ad9673');
    }
    rect(c, -15, -33, 30, 17, '#1f3440'); rect(c, -11, -30, 22, 8, light);
    rect(c, -4, -29, 8, 5, open ? '#e8fff1' : '#ffe3a9');
    glow(c, 0, -26, hot || open ? 39 : 23, open ? '#9de7cc58' : '#eba36850');
    rect(c, -13, -11, 26, 14, '#405560');
    if (open) {
      rect(c, -17, -13, 34, 18, '#1b3540'); rect(c, -15, -8, 30, 7, '#7ebcac');
      for (const tx of [-10, -1, 8]) rect(c, tx, -8, 3, 7, '#c9efd7');
      if (!still) for (const side of [-1, 1]) path(c,
        [[side * 26, -33], [side * 38, -40], [side * 34, -32], [side * 44, -34]], '#b9f1cf', 2);
    }
    if (hot) for (const side of [-1, 1]) rect(c, side * 37 - 3, -46, 6, 6, light);
    c.restore();
    bar(c, x, readout.health, 95, num(e.hp) / Math.max(1, num(e.maxHp, 1)), '#e2af80', 6);
    if (num(e.posture) > 0) bar(c, x, readout.posture + 2, 95, num(e.posture) / Math.max(1, num(e.maxPosture, 1)), '#d7a775', 3);
    label(c, e.name || '归炉者', x, readout.name, '#f0cd9f', 11);
    if (open || stagger) label(c, open ? '破绽' : '失衡', x, readout.stagger, open ? '#c4f0d5' : '#efd4a6', 11);
  }
  const rhythmColors = { combo: '#efc485', thrust: '#e8aa8e', sweep: '#a9d1cd', quake: '#dcba7b', rush: '#e9b37c', fireball: '#eab475', hook: '#c9d5a0' };
  function furnaceRushLane(c, radius, halfWidth, progress, color) {
    rect(c, 0, -halfWidth, radius, halfWidth * 2, color + '1a');
    c.setLineDash(progress > .68 ? [] : [10, 7]);
    for (const side of [-1, 1]) path(c, [[0, side * halfWidth], [radius, side * halfWidth]], color + 'bc', progress > .68 ? 3 : 2);
    c.setLineDash([]);
    path(c, [[radius, -halfWidth], [radius, halfWidth]], color + 'df', 3);
    path(c, [[12, 0], [radius, 0]], color + '46', 2);
    for (const distance of [.18, .38, .58, .78, .94]) {
      const x = radius * distance;
      path(c, [[x - 12, -8], [x, 0], [x - 12, 8]], color + 'd9', 3);
    }
  }
  function rhythmArea(c, e, state, localId, viewTop = 0, dark = false) {
    const r = e && e.rhythm;
    if (!r || e.hp <= 0 || e.dead || !rhythmColors[r.type] || !['windup','active'].includes(r.phase)) return;
    const x = num(e.x), y = num(e.y), radius = Math.max(1, Math.min(1100, num(r.range, 100)));
    const angle = num(r.angle), arc = Math.max(.03, Math.min(Math.PI * 2, num(r.arc, Math.PI / 2)));
    const progress = 1 - Math.max(0, Math.min(1, num(r.remaining) / Math.max(.01, num(r.duration, 1))));
    const active = r.phase === 'active';
    const mechanicalCore = e.kind === 'boss' && !e.timber && chapterCoreRoom(state);
    const mechanicalRail = e.railGuard === true && railChapter(state);
    const returner = e.trainReturner === true && trainChapter(state);
    const lineRush = r.type === 'rush' && (mechanicalRail || mechanicalCore && r.opening === true);
    // The pinned warning ends at the original target. Painting from the
    // moving body would incorrectly slide the warning beyond its old bounds.
    if (lineRush && active) return;
    const readout = mechanicalCore || mechanicalRail || returner ? mechanicalReadout(y, viewTop) : null;
    const pairedQuake = e.kind === 'boss' && e.stage >= 2 && r.type === 'quake' && num(r.beats) === 2;
    const chapterQuake = pairedQuake && chapterCoreRoom(state);
    const doubleQuake = pairedQuake && (state?.mode === 'random' || chapterQuake);
    const secondShock = chapterQuake && num(r.beat) === 2;
    const color = lineRush || secondShock ? '#ef9d82' : rhythmColors[r.type];
    // Reach the target at the start of the usable parry window, so players do
    // not wait for the impact flash before pressing. The cue is slightly inside
    // the simulation's 0.38s window to leave room for input/frame timing.
    const parryReady = !active && r.type === 'combo' && num(r.remaining) <= .32;
    const circle = r.type === 'quake' || arc >= Math.PI * 2 - .01;
    c.save(); c.translate(x, y); c.rotate(angle);
    const shape = () => { c.beginPath(); if (!circle) c.moveTo(0, 0); c.arc(0, 0, radius, circle ? 0 : -arc / 2, circle ? Math.PI * 2 : arc / 2); c.closePath(); };
    if (lineRush) {
      const halfWidth = num(e.r, 34) + num(state.players?.[localId]?.r, 14) + 3;
      furnaceRushLane(c, radius, halfWidth, progress, color);
    } else if (r.type === 'hook') {
      // A narrow locked lane plus hooked arrowheads identifies a travelling
      // chain. Its edge uses the engine's exact 430px range and .18rad arc.
      shape();c.fillStyle=color+(dark?(active?'17':'08'):(active?'27':'0d'));c.fill();
      c.strokeStyle=color+(active?'da':'75');c.lineWidth=active?3:1;
      if(!active)c.setLineDash([8,7]);shape();c.stroke();c.setLineDash([]);
      path(c,[[num(e.r,20)+8,0],[radius,0]],color+'68',1.5);
      for(let i=1;i<=3;i++){
        const px=radius*(.18+i*.2);
        path(c,[[px-7,-5],[px,0],[px-7,5],[px-12,2]],color+'b8',2);
      }
    } else if (r.type === 'fireball') {
      // This line previews a travelling projectile, not an instant floor-wide hit.
      path(c,[[num(e.r,20)+8,0],[radius,0]],color+(dark?'14':'28'),12);
      if(!active)c.setLineDash([9,7]);path(c,[[num(e.r,20)+8,0],[radius,0]],color+(active?'cf':'88'),2);c.setLineDash([]);
      for(let i=1;i<=3;i++){const dx=radius*(.22+i*.19);path(c,[[dx-7,-5],[dx,0],[dx-7,5]],color+'a0',2);}
    } else {
      shape(); c.fillStyle = color + (dark ? (active ? '1c' : '0a') : (active ? '38' : '13')); c.fill();
      c.strokeStyle = color + (active ? 'ee' : '88'); c.lineWidth = active ? 4 : 2;
      if (!active) c.setLineDash(secondShock ? [13, 5] : [7, 6]); shape(); c.stroke(); c.setLineDash([]);
    }
    if (!lineRush && (r.type === 'thrust' || r.type === 'rush')) {
      // Directional spearheads also identify a thrust when color is hard to see.
      for (let i = 1; i <= 3; i++) { const dx = radius * (.26 + i * .17); path(c, [[dx-9,-8],[dx,0],[dx-9,8]], color + (active ? 'ed' : '99'), active ? 3 : 2); }
      if (e.kind === 'boss' && r.type === 'thrust') {
        const edge = Math.min(22, Math.sin(arc / 2) * radius * .45);
        for (const side of [-1, 1]) path(c, [[radius * .25, side * edge * .3], [radius * .82, side * edge]], color + (active ? 'd0' : '68'), 2);
      }
    } else if (r.type === 'combo' && e.kind === 'boss') {
      // Parallel blade tracks and the existing beat pips read as a sequence;
      // thrust keeps its straight arrows and quake keeps its radial cracks.
      for (const scale of [.57, .74]) {
        c.strokeStyle = color + (active ? 'c8' : '6b'); c.lineWidth = active ? 4 : 2;
        c.beginPath(); c.arc(0, 0, radius * scale, -arc * .38, arc * .38); c.stroke();
      }
    } else if (r.type === 'sweep') {
      for (const scale of [.52, .76]) { c.strokeStyle = color + '60'; c.lineWidth = 2; c.beginPath(); c.arc(0,0,radius*scale,-arc/2,arc/2); c.stroke(); }
      const tip = arc / 2; const tx = Math.cos(tip) * radius * .76, ty = Math.sin(tip) * radius * .76;
      path(c, [[tx-10,ty-5],[tx,ty],[tx+4,ty-10]], color + 'c0', 2);
    } else if (r.type === 'quake') {
      c.strokeStyle = color + (active ? 'a0' : '48'); c.lineWidth = 2; c.beginPath(); c.arc(0,0,radius*.66,0,Math.PI*2); c.stroke();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; path(c, [[Math.cos(a)*radius*.72,Math.sin(a)*radius*.72],[Math.cos(a+.03)*radius*.86,Math.sin(a+.03)*radius*.86],[Math.cos(a)*radius,Math.sin(a)*radius]], color + '66', 2); }
      if (e.kind === 'boss') for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, rr = radius * .42;
        const tx = Math.cos(a) * rr, ty = Math.sin(a) * rr;
        path(c, [[tx - Math.cos(a - .5) * 11, ty - Math.sin(a - .5) * 11], [tx, ty], [tx - Math.cos(a + .5) * 11, ty - Math.sin(a + .5) * 11]], color + (active ? 'db' : '82'), 2);
      }
    }
    if (!active && !lineRush) {
      const target = num(e.r, 20) + 12;
      const arrival = r.type === 'combo' ? Math.max(0, num(r.remaining) - .32) / Math.max(.01, num(r.duration, 1) - .32) : 1 - progress;
      const contracting = target + Math.min(1, arrival) * 48;
      c.strokeStyle = parryReady ? '#c6f2cb' : '#e6d9b360'; c.lineWidth = parryReady ? 5 : 2; c.beginPath(); c.arc(0,0,target,0,Math.PI*2); c.stroke();
      c.strokeStyle = parryReady ? '#efffe4' : color; c.lineWidth = parryReady ? 3 : progress > .8 ? 3 : 2; c.beginPath(); c.arc(0,0,contracting,0,Math.PI*2); c.stroke();
      if (parryReady) {
        // Four steady notches mark an interval, rather than another flash that
        // can be confused with the attack's impact.
        for (let i=0;i<4;i++) { const a=i*Math.PI/2;path(c,[[Math.cos(a)*(target+6),Math.sin(a)*(target+6)],[Math.cos(a)*(target+13),Math.sin(a)*(target+13)]],'#c6f2cb',3); }
      }
    }
    c.restore();
    if (!active) {
      const glyph = { combo: mechanicalCore ? '拳' : mechanicalRail || returner ? '砸' : '刃',
        thrust: '突', sweep: '扫', quake: '震', rush: '冲', fireball: '炎', hook: '钩' }[r.type];
      const gy = readout?.cue ?? y - (e.kind === 'boss' ? 108 : 103);
      c.save(); c.translate(x, gy); c.rotate(Math.PI / 4); rect(c,-10,-10,20,20,'#142c2be8'); c.strokeStyle=color;c.lineWidth=2;c.strokeRect(-10,-10,20,20);c.restore();
      label(c, glyph, x, gy, color, 13);
      const beats = Math.max(1, Math.min(4, Math.floor(num(r.beats, 1)))), beat = Math.max(1, Math.floor(num(r.beat, 1)));
      if (beats > 1) for (let i = 0; i < beats; i++) rect(c,x-(beats*9-3)/2+i*9,gy+22,6,3,i<beat?color:'#566e62');
      if (doubleQuake) label(c, `${Math.max(1, Math.min(2, beat))} / 2`, readout?.below ? x + 34 : x, readout?.below ? gy : gy - 24, chapterQuake ? color : '#ead7ae', chapterQuake ? 13 : 10);
      const p = state && state.players && state.players[localId];
      if (state && state.practice && parryReady && p && !p.downed && !p.carry && num(p.guardAttackLock) <= 0 && num(p.dashTime) <= 0 && num(p.invuln) <= .3) {
        const direction = Math.atan2(num(p.y)-y,num(p.x)-x);
        const delta = Math.atan2(Math.sin(direction-angle),Math.cos(direction-angle));
        if (Math.hypot(num(p.x)-x,num(p.y)-y) <= radius+num(p.r,14) && Math.abs(delta) <= arc/2+.08) {
          label(c,'招架',num(p.x),num(p.y)-63,'#dcffd2',13);
        }
      }
    }
    if (active && doubleQuake) label(c, `${Math.max(1, Math.min(2, Math.floor(num(r.beat, 1))))} / 2`, x, readout?.cue ?? y - 108, chapterQuake ? color : '#ead7ae', chapterQuake ? 13 : 10);
  }
  function combatEvents(state) {
    const source = Array.isArray(state.combatEvents) ? state.combatEvents : values(state.events);
    // A retained history can arrive again in every network snapshot. Rendering is
    // a pure function of simulation age: it never restarts an effect on receipt.
    const local = source.filter(event => !state.players?.[event.playerId] || playerInRoom(state, event.playerId) ||
      !(weaponEffects.has(event.type) || ['perfect-parry', 'perfect-dodge', 'mikiri', 'counterattack', 'guard-break',
        'weapon-switch', 'weapon-broken', 'ranged-block', 'melee-block', 'player-hit', 'decoy', 'rail-shock'].includes(event.type)));
    return local.slice(-24).map(e => ({ event: e, age: num(state.time) - num(e.time, -10) }))
      .filter(({ event, age }) => age >= 0 && age <= (event.type === 'boss-phase' || event.type === 'core-deliver' || event.type === 'hunt-defeated' || event.type === 'weapon-broken' ? 1 : /^event-|^supply-collected$|^hunt-|^weapon-tempered$|^storehouse-open$|^wall-breached$|^fox-rescued$|^style-formed$|^refuge-chosen$|^boss-overload-open$/.test(event.type) ? .85 : .62) && (weaponEffects.has(event.type) || ['rhythm-windup','rhythm-beat','perfect-parry','perfect-dodge','mikiri','counterattack','guard-break','fireball-reflected','hook-reflected','hook-pull','weapon-tempered','storehouse-open','wall-breached','spear-thrust','lantern-guard','fox-rescued','fox-assist','fox-sniff','boss-phase','event-start','event-complete','supply-collected','decoy','core-throw','core-catch','core-deliver','core-knock','hunt-arrival','hunt-lured','hunt-defeated','weapon-switch','weapon-broken','ranged-block','melee-block','player-hit','enemy-hit','weakpoint-open','weakpoint-hit','posture-break','scatter-push','environment-hit','refuge-chosen','style-formed','style-trigger','boss-overload-open','train-hit'].includes(event.type)));
  }
  function furnaceCoreHit(e) {
    return e.type === 'weakpoint-hit' && e.source === 'furnace-core';
  }
  function combatMotion(events, disabled, coreRoom = false, routeRoom = false) {
    if (disabled) return { x:0, y:0, flash:0, hurt:0 };
    let x = 0, y = 0, flash = 0, hurtFlash = 0;
    for (const {event:e, age} of events) {
      const success = ['perfect-parry','mikiri','counterattack','fireball-reflected'].includes(e.type), beat = e.type === 'rhythm-beat', phase = e.type === 'boss-phase';
      const coreHit = coreRoom && furnaceCoreHit(e);
      const wallBreak = routeRoom && e.type === 'wall-breached';
      const hurt = e.type === 'player-hit';
      const gunHit = e.type === 'enemy-hit' && (e.weapon === 'pistol' || e.weapon === 'scatter');
      if (!success && !beat && !phase && !coreHit && !wallBreak && !hurt && !gunHit) continue;
      const duration = hurt ? .12 : gunHit ? .08 : wallBreak ? .20 : coreHit ? .20 : phase ? .24 : beat ? .16 : .13;
      if (age > duration) continue;
      const amplitude = (hurt ? 2.4 : gunHit ? 1.15 : wallBreak ? 3 : coreHit ? 3.7 : phase ? 1.5 : beat ? 1.8 : 2.5) * (1 - age / duration), oscillation = (hash(e.id || e.type) % 17) + age * 175;
      x += Math.sin(oscillation) * amplitude; y += Math.cos(oscillation * 1.3) * amplitude * .7;
      if (success || beat || coreHit) flash = Math.max(flash, (coreHit ? .048 : success ? .07 : .035) * Math.max(0, 1 - age / .09));
      if (hurt) hurtFlash = Math.max(hurtFlash, .16 * Math.max(0, 1 - age / duration));
    }
    return { x:Math.max(-3, Math.min(3, x)), y:Math.max(-2, Math.min(2, y)), flash:Math.min(.07,flash), hurt:Math.min(.16, hurtFlash) };
  }
  function damageText(amount) { return '-' + String(Math.round(Math.abs(num(amount)) * 100) / 100); }
  function impactLabel(c,text,x,y,color,size) {
    // Keep local hit feedback on the playing field. The map and mode status
    // are painted after these effects and remain completely stationary.
    label(c,text,Math.max(62,Math.min(W-62,x)),Math.max(112,Math.min(H-24,y)),color,size);
  }
  function furnaceCoreBurst(c, e, age, still) {
    const life = .59, ratio = age / life;
    if (ratio > 1) return;
    const x = num(e.x), y = num(e.y) - 3, travel = still ? .35 : motionEase(ratio);
    alpha(c, 1 - ratio, () => {
      glow(c, x, y, 53, '#f6cc715b');
      const rand = seedRandom(hash(e.id));
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5 + rand() * .42, reach = 12 + travel * (20 + rand() * 34);
        c.save(); c.translate(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach * .68); c.rotate(angle + travel * 2);
        rect(c, -4, -2, 8, 4, i % 3 ? '#d6a36b' : '#fbdc88');
        rect(c, -4, -2, 6, 1, '#fff0bc');
        c.restore();
      }
      impactLabel(c, '炉芯击破  ' + damageText(e.amount), x + 49, y - 31 - travel * 11, '#fff0b5', 15);
    });
  }
  function tacticsEffect(c, e, age, events, state, still) {
    if(!['melee-block','player-hit','enemy-hit','weakpoint-open','weakpoint-hit','posture-break','scatter-push','environment-hit'].includes(e.type))return false;
    const weak=e.type==='weakpoint-hit',ordinary=e.type==='enemy-hit',opening=e.type==='weakpoint-open',posture=e.type==='posture-break',environment=e.type==='environment-hit',scatter=e.type==='scatter-push',blocked=e.type==='melee-block',hurt=e.type==='player-hit';
    const coreRoom = chapterCoreRoom(state);
    if (coreRoom && furnaceCoreHit(e)) { furnaceCoreBurst(c, e, age, still); return true; }
    if (coreRoom && ordinary && events.some(other => other.event.enemyId === e.enemyId && Math.abs(other.age - age) < .09 && furnaceCoreHit(other.event))) return true;
    if (railChapter(state)) {
      if (environment && e.source === 'rail') {
        const x = num(e.x), y = num(e.y), progress = still ? .34 : Math.min(1, age / .6);
        alpha(c, 1 - age / .63, () => {
          glow(c, x, y - 8, 69, '#93ead63c');
          for (let i = 0; i < 6; i++) {
            const a = i * Math.PI / 3, reach = 32 + progress * 34;
            c.save(); c.translate(x, y - 8); c.rotate(a);
            path(c, [[8, 1], [reach * .46, -6], [reach * .58, 4], [reach, -3]], '#b9fae1', 2.5);
            c.restore();
          }
          impactLabel(c, '轨道短路  ' + damageText(e.amount), x + 68, y - 37 - progress * 12, '#c8f6dd', 14);
        });
        return true;
      }
      if (opening && events.some(other => other.event.type === 'environment-hit' && other.event.source === 'rail' &&
          other.event.enemyId === e.enemyId && Math.abs(other.age - age) < .09)) return true;
    }
    const life=opening||posture?.58:weak?.6:blocked?.38:.48;
    if(age>life)return true;
    // A single physical hit can produce several semantic events. Keep its
    // strongest useful feedback rather than stacking several damage numbers.
    if(ordinary&&e.weapon==null&&events.some(other=>other.event!==e&&other.event.enemyId===e.enemyId&&Math.abs(other.age-age)<.09&&other.event.type==='environment-hit'))return true;
    if(opening&&events.some(other=>other.event!==e&&other.event.enemyId===e.enemyId&&Math.abs(other.age-age)<.09&&other.event.type==='posture-break'))return true;
    if(hurt&&events.some(other=>other.event.playerId===e.playerId&&Math.abs(other.age-age)<.09&&other.event.type==='ranged-block'))return true;
    const weakAlongside=ordinary&&events.some(other=>other.event.enemyId===e.enemyId&&Math.abs(other.age-age)<.09&&other.event.type==='weakpoint-hit');
    const ratio=age/life,motion=still?.25:ratio,x=num(e.x),y=num(e.y),propItem=environment&&values(state.props).find(item=>item.id===e.propId);
    const wood=environment&&e.target==='prop'&&(e.kind==='crate'||propItem&&propItem.kind==='crate');
    const color=weak?'#fff0b1':posture?'#f3ce8c':opening?'#f9d68e':blocked?'#b4d8c8':hurt?'#f0a18b':environment?wood?'#c9a673':e.source==='fireball'||e.source==='explosion'?'#f0b078':'#d5c09a':scatter?'#efd1a0':'#dfd5ad';
    alpha(c,1-ratio,()=>{
      if(blocked){
        const actor=state.players&&state.players[e.playerId],facing=num(actor&&actor.facing);
        c.save();c.translate(x,y);c.rotate(facing);
        c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.arc(0,0,22+motion*7,-.85,.85);c.stroke();
        path(c,[[13,-11],[20,-4],[30,-16]],'#e0efcc',2);c.restore();
        impactLabel(c,'格挡',x,y-55-motion*5,color,10);return;
      }
      if(opening){
        for(const side of [-1,1])path(c,[[x+side*(12+motion*9),y-17],[x+side*(7+motion*9),y-17],[x+side*(7+motion*9),y-3],[x+side*(12+motion*9),y-3]],color,2);
        const pillarClang = e.playerId === null && e.source === 'counter' && coreRoom &&
          values(state.enemies).some(enemy => enemy.id === e.enemyId && enemy.kind === 'boss' && enemy.stage === 1 && enemy.coreExposed !== true);
        const openingPillar = coreRoom && e.source === 'furnace-core';
        impactLabel(c, openingPillar ? '炉芯外露' : pillarClang ? '碰响' : '破绽', x, y + 26 + motion * 5, color, openingPillar || pillarClang ? 12 : 10); return;
      }
      if(scatter){
        const owner=state.players&&state.players[e.playerId],angle=num(e.angle,owner?Math.atan2(y-num(owner.y),x-num(owner.x)):0);
        c.save();c.translate(x,y);c.rotate(angle);
        for(const side of [-1,1]){
          path(c,[[6+motion*15,side*(5+motion*9)],[18+motion*29,side*(9+motion*14)]],color,2);
          path(c,[[-4+motion*11,side*(12+motion*10)],[6+motion*23,side*(17+motion*15)]],color,1);
        }
        c.strokeStyle='#efd1a066';c.lineWidth=3;c.beginPath();c.arc(0,0,15+motion*24,-.7,.7);c.stroke();c.restore();
        // Only the shove is illustrated here; its pellet damage is already
        // coalesced by the engine and shown once by enemy-hit.
        return;
      }
      if(posture){
        path(c,[[x-22-motion*8,y-17],[x-6,y-9],[x-13-motion*7,y+7]],color,3);
        path(c,[[x+22+motion*8,y-17],[x+6,y-9],[x+13+motion*7,y+7]],color,3);
        impactLabel(c,'架势击破',x,y+30+motion*7,color,12);return;
      }
      if(ordinary&&(e.weapon==='pistol'||e.weapon==='scatter')){
        glow(c,x,y-8,22,'#f4f0d888');
        rect(c,x-3,y-11,6,6,'#fff6d4');
      }
      const count=environment?wood?7:8:weak?6:hurt?3:4;
      for(let i=0;i<count;i++){
        const angle=i*Math.PI*2/count+(hash(e.id)%13)*.1,inner=weak?7:3,outer=inner+(weak?13:environment?17:7)+motion*(environment?23:12);
        if(wood){
          c.save();c.translate(x+Math.cos(angle)*outer,y+Math.sin(angle)*outer*.7+motion*9);c.rotate(angle+motion*2);rect(c,-3,-1,7,3,color);rect(c,-3,-1,4,1,'#e1c195');c.restore();
        }else path(c,[[x+Math.cos(angle)*inner,y-7+Math.sin(angle)*inner],[x+Math.cos(angle)*outer,y-7+Math.sin(angle)*outer]],color,weak?i%2?2:3:1.5);
      }
      if(environment&&e.target==='prop'){
        if(wood)impactLabel(c,'木箱破裂',x,y+28+motion*5,color,10);
        return;
      }
      const amount=num(e.amount??e.damage);
      if(amount>0){
        const misfire=environment&&e.target==='enemy'&&e.playerId==null&&['rush','fireball','quake'].includes(e.source);
        const prefix=weak?'弱点 ':misfire?'误伤 ':environment&&e.source==='rush'?'撞击 ':'';
        impactLabel(c,prefix+damageText(amount),x+(hurt?20:weak?0:environment?-18:weakAlongside?25:15),y+(hurt?25:environment?-13:weakAlongside?18:-25)-motion*(weak?20:13),color,weak?15:hurt?11:12);
      }
    });
    return true;
  }
  function storyWeaponEffect(c, e, age, still) {
    const x = num(e.x), y = num(e.y), duration = e.type === 'vent-break' ? .62 : .38;
    if (age > duration) return;
    const ratio = age / duration, phase = still ? .28 : ratio;
    alpha(c, 1 - ratio, () => {
      if (e.type === 'echo-lamp') {
        const reach = 8 + phase * 21;
        c.strokeStyle = '#9ebdff'; c.lineWidth = 1.5; c.beginPath();
        c.ellipse(x, y + 2, reach, reach * .43, 0, 0, Math.PI * 2); c.stroke();
      } else if (e.type === 'vent-shot') {
        c.save(); c.translate(x, y - 3); c.rotate(num(e.angle));
        // A short mechanical jet travels in the spray cone before it fades.
        const flight = still ? .84 : Math.min(1, age / .10);
        for (const n of [-2, -1, 0, 1, 2]) {
          const front = 43 + flight * 53 - Math.abs(n) * 4, spread = 6 + flight * 15;
          const row = n * spread;
          path(c, [[32, n * 1.6], [front * .74, row * .6], [front, row]], '#b1d2cb70', 3.5);
          rect(c, front - 5, row, 7, 2, '#d4e3d6c0');
          if (n % 2 === 0) rect(c, front + 3, row - 1, 4, 2, '#c4e2d3ae');
        }
        if (age < .12) { rect(c, 33, -4, 14, 8, '#b1d9d0'); rect(c, 34, -2, 14, 4, '#f1f2d8'); }
        c.restore();
      } else if (e.type === 'vent-break') {
        glow(c, x, y - 9, 26, '#d6ede633');
        for (const side of [-1, 1]) {
          const front = x + side * (9 + phase * 22);
          path(c, [[x + side * 7, y - 12], [front, y - 15 - phase * 10], [front + side * 3, y - 8 - phase * 10]], '#dbebd7', 2);
        }
        impactLabel(c, '护板松开', x, y - 61 - phase * 10, '#e3ebc5', 11);
      } else if (e.type === 'hook-latch' || e.type === 'hook-drag') {
        const dragged = e.type === 'hook-drag';
        if (dragged && Number.isFinite(e.fromX) && Number.isFinite(e.fromY)) {
          const startX = e.fromX + (x - e.fromX) * phase, startY = e.fromY + (y - e.fromY) * phase;
          c.setLineDash([5, 3]); path(c, [[startX, startY + 6], [x, y + 6]], '#d7af7eac', 2); c.setLineDash([]);
        }
        const reach = dragged ? 14 + phase * 7 : 11 + phase * 4;
        for (const side of [-1, 1]) {
          path(c, [[x + side * reach, y - 8], [x + side * reach, y + 4], [x + side * (reach - 5), y + 4]], '#efd0a1', 2);
        }
        if (dragged) ellipse(c, x, y + 12, reach, 5, '#d9ac7c34');
      }
    });
  }
  function combatEffects(c, events, state, still) {
    for (const {event:e, age} of events) {
      if (e.type === 'rhythm-windup') continue;
      if (weaponEffects.has(e.type)) { storyWeaponEffect(c, e, age, still); continue; }
      if (e.type === 'train-hit') {
        if (!trainChapter(state) || age > .48) continue;
        const x = num(e.x), y = num(e.y), progress = still ? .25 : age / .48;
        alpha(c, 1 - age / .48, () => {
          for (let i = 0; i < 6; i++) {
            const a = i * Math.PI / 3, reach = 9 + progress * 22;
            path(c, [[x + Math.cos(a) * 5, y + Math.sin(a) * 5], [x + Math.cos(a) * reach, y + Math.sin(a) * reach]], '#e0b784', i % 2 ? 1 : 2);
          }
          label(c, '车体 ' + damageText(e.amount), x, y - 42 - progress * 12, '#ebba94', 11);
        });
        continue;
      }
      if (e.type === 'weakpoint-open' && events.some(other => ['boss-overload-open', 'vent-break'].includes(other.event.type) && other.event.enemyId === e.enemyId && Math.abs(other.age - age) < .09)) continue;
      if (e.kind === 'breach' && e.type === 'event-complete') continue;
      if (e.kind === 'storehouse' && (e.type === 'event-start' || e.type === 'event-complete' && events.some(other=>other.event.type==='storehouse-open'&&other.event.room===e.room))) continue;
      if(tacticsEffect(c,e,age,events,state,still))continue;
      if (e.type === 'style-formed' || e.type === 'style-trigger') {
        if (state.mode !== 'random' || !styleColors[e.style]) continue;
        const formed = e.type === 'style-formed', life = formed ? .8 : .34; if (age > life) continue;
        const ratio = age / life, motion = still ? .2 : ratio, x = num(e.x), y = num(e.y), color = styleColors[e.style];
        alpha(c, (1 - ratio) * (formed ? .85 : .72), () => {
          if (formed || e.style === 'echo') {
            for (const offset of formed ? [0, 8] : [0, 6]) {
              c.strokeStyle = offset ? color + '70' : color; c.lineWidth = formed ? 1.5 : 1;
              c.beginPath(); c.ellipse(x, y + 6, 13 + motion * 23 + offset, 6 + motion * 9 + offset * .4, 0, 0, Math.PI * 2); c.stroke();
            }
          } else if (e.style === 'pursuit') {
            const p = state.players && state.players[e.playerId], angle = num(p && p.facing);
            c.save(); c.translate(x, y - 5); c.rotate(angle);
            for (const side of [-1, 1]) path(c, [[8 + motion * 8, side * 7], [17 + motion * 15, 0], [8 + motion * 8, -side * 7]], color, 1.5);
            c.restore();
          } else {
            for (const side of [-1, 1]) {
              const dx = side * (8 + motion * 10);
              path(c, [[x + dx, y - 18], [x + dx + side * 4, y - 12], [x + dx + side * 4, y + 5], [x + dx, y + 10]], color, 1.5);
            }
          }
          if (formed) {
            const same = events.filter(other => other.event.type === 'style-formed' && styleNames[other.event.style] && Math.abs(other.age - age) < .09 && Math.hypot(num(other.event.x) - x, num(other.event.y) - y) < 8);
            if (same.length < 2 || same[0].event === e) {
              const caption = [...new Set(same.map(other => styleNames[other.event.style]))].join(' / ') || styleNames[e.style];
              impactLabel(c, caption + ' · 成形', x, y - 55 - motion * 5, color, 11);
            }
          }
        });
        continue;
      }
      if (e.type === 'refuge-chosen' || e.type === 'boss-overload-open') {
        const overload = e.type === 'boss-overload-open';
        if (state.mode !== 'random' && !(overload && chapterCoreRoom(state))) continue;
        const life = overload ? .8 : .7; if (age > life) continue;
        const ratio = age / life, motion = still ? .2 : ratio, x = num(e.x), y = num(e.y), color = overload ? '#bfe8ca' : e.choice === 'rest' ? '#d9e4b7' : '#dfccec';
        alpha(c, (1 - ratio) * .82, () => {
          c.strokeStyle = color; c.lineWidth = 1.5; c.beginPath(); c.ellipse(x, y + 9, 18 + motion * 31, 8 + motion * 12, 0, 0, Math.PI * 2); c.stroke();
          if (overload) impactLabel(c, '炉芯外露', x, y - 104 - motion * 7, color, 12);
          else impactLabel(c, e.choice === 'rest' ? '灯下歇息' : '借取遗物', x, y - 56 - motion * 7, color, 11);
        });
        continue;
      }
      if(e.type==='fox-rescued'||e.type==='fox-assist'||e.type==='fox-sniff'){
        const rescued=e.type==='fox-rescued',assist=e.type==='fox-assist',life=rescued?.8:.3;if(age>life)continue;
        const ratio=age/life,motion=still?.2:ratio,x=num(e.x),y=num(e.y);
        alpha(c,1-ratio,()=>{
          if(rescued){c.strokeStyle='#b7d4bc88';c.lineWidth=1;c.beginPath();c.ellipse(x,y+8,18+motion*16,8+motion*6,0,0,Math.PI*2);c.stroke();label(c,'小狐脱困',x,y-47-motion*6,'#d0e0c6',11);}
          else if(assist){
            const strong=e.assistKind==='counter',ink=strong?'#efd599':'#d9e2c7';
            for(let i=0;i<3;i++)path(c,[[x-8+i*6,y-10],[x-4+i*6,y-3]],ink,strong?2:1.5);
            if(num(e.amount)>0)impactLabel(c,damageText(e.amount),x-20,y+21-motion*6,strong?'#efd599':'#d5dfc3',strong?11:10);
          }else{for(const side of[-1,1])path(c,[[x+side*7,y-9],[x+side*10,y-13]],'#b8cbb184',1);}
        });continue;
      }
      if (e.type === 'spear-thrust') {
        const life = e.perfect ? .28 : .22; if (age > life) continue;
        const reach = Math.max(0, Math.min(e.perfect ? 250 : 156, num(e.range))); if (reach < 2) continue;
        const ratio = age / life, color = e.perfect ? '#fff0ba' : '#e1e8c6', from = Math.min(15, reach);
        alpha(c, (1 - ratio) * (e.perfect ? .9 : .72), () => {
          c.save(); c.translate(num(e.x), num(e.y)); c.rotate(num(e.angle));
          // The engine publishes the collision-limited extent. No trail,
          // spearhead or sparkle is allowed to overshoot that exact endpoint.
          path(c, [[from, 0], [reach, 0]], e.perfect ? '#e6c98360' : '#d1dfb74d', e.perfect ? 9 : 5);
          path(c, [[from, 0], [reach, 0]], color, e.perfect ? 2.5 : 1.5);
          for (const side of [-1, 1]) path(c, [[Math.max(from, reach - (e.perfect ? 25 : 15)), side * (e.perfect ? 5 : 3)], [reach, 0]], color, e.perfect ? 2 : 1);
          c.restore();
        });
        continue;
      }
      if (e.type === 'lantern-guard') {
        if (age > .3 || num(e.reduced) <= 0) continue;
        const ratio = age / .3, x = num(e.x), y = num(e.y);
        alpha(c, (1 - ratio) * .8, () => {
          // One brief shield at the target's feet leaves the actual enemy-hit
          // damage number clear. The steady aura is derived afresh each draw.
          path(c, [[x - 10, y + 6], [x - 9, y + 15], [x, y + 21], [x + 9, y + 15], [x + 10, y + 6]], '#e4c78d', 2);
          path(c, [[x, y + 9], [x, y + 15]], '#fff0bd', 1.5);
        });
        continue;
      }
      if(e.type==='wall-breached'){
        const life=.8;if(age>life)continue;
        const ratio=age/life,motion=still?.22:ratio,x=num(e.x),y=num(e.y);
        if (routeChapter(state)) {
          alpha(c, 1 - ratio, () => {
            ellipse(c, x, y + 15, 44 + motion * 52, 12 + motion * 18, '#c0b08420');
            for (let i = 0; i < 20; i++) {
              const angle = i * 2.399, reach = 19 + motion * (33 + i % 5 * 13), lift = still ? 8 : Math.sin(Math.min(1, motion * 1.3) * Math.PI) * (8 + i % 4 * 6);
              const px = x + Math.cos(angle) * reach, py = y + Math.sin(angle) * reach * .47 - lift;
              rect(c, px - 3, py + 2, 7 + i % 4, 5, '#24383a');
              rect(c, px - 3, py, 6 + i % 4, 4 + i % 2, i % 3 ? '#92927a' : '#b7a575');
              rect(c, px - 2, py, 4 + i % 4, 1, '#d4bf8c');
            }
            for (const side of [-1, 1]) path(c, [[x + side * (15 + motion * 21), y - 17], [x + side * (32 + motion * 29), y - 26], [x + side * (48 + motion * 37), y - 18]], '#e1c28b', 2);
            label(c, '裂墙崩塌', x, y - 49 - motion * 8, '#ead7a6', 12);
          });
          continue;
        }
        alpha(c,1-ratio,()=>{
          for(let i=0;i<12;i++){
            const side=i%2?-1:1,dx=side*(9+(i%6)*8+motion*15),dy=Math.sin(i*3.7)*10+motion*15;
            rect(c,x+dx,y+dy,3+i%3,2+i%2,i%3?'#a5ad89':'#d7c9a1');
          }
          ellipse(c,x,y+7,21+motion*31,8+motion*8,'#b6b59a12');
          label(c,'裂墙震开',x,y-44-motion*8,'#d8d6af',12);
        });
        continue;
      }
      if (e.type === 'hook-pull') {
        if(age>.42)continue;
        const ratio=age/.42,x=num(e.x),y=num(e.y),color=e.target==='enemy'?'#d2e5b1':'#d7bc88';
        alpha(c,1-ratio,()=>{
          for(const side of [-1,1])path(c,[[x+side*(23+ratio*12),y-4],[x+side*(16+ratio*12),y+2],[x+side*(23+ratio*12),y+8]],color,2);
        });
        continue;
      }
      if (e.type === 'weapon-switch' || e.type === 'weapon-broken' || e.type === 'ranged-block') {
        const broken=e.type==='weapon-broken',blocked=e.type==='ranged-block',life=broken?1:blocked?.55:.45;
        if(age>life)continue;
        const ratio=age/life,x=num(e.x),y=num(e.y),color=broken?'#e9a083':blocked?'#e2af7d':'#c9d8ae';
        alpha(c,1-ratio,()=>{
          if(broken){for(const side of [-1,1])path(c,[[x+side*9,y-9],[x+side*(14+ratio*11),y-14-ratio*9]],color,2);}
          else if(blocked){c.strokeStyle=color;c.lineWidth=2;c.setLineDash([4,4]);c.beginPath();c.arc(x,y,22+ratio*10,0,Math.PI*2);c.stroke();c.setLineDash([]);}
          // A break can accompany the same block: show its single useful label.
          if(!blocked||!e.broken){const name=broken?'远程武器损坏':blocked?'半效格挡':weaponLabels[e.weapon] || weaponLabels.pistol;label(c,name,x,y-57-ratio*10,color,broken?12:10);}
          if(blocked&&num(e.damage)>0)impactLabel(c,damageText(e.damage),x+20,y+25-(still?.25:ratio)*9,'#f0a18b',11);
        });
        continue;
      }
      if (/^hunt-/.test(e.type)) {
        const won=e.type==='hunt-defeated',life=won?1:.8;
        if(age>life)continue;
        const ratio=age/life,x=num(e.x),y=num(e.y),color=won?'#d4deb0':e.type==='hunt-lured'?'#e9c285':'#dfad83';
        alpha(c,1-ratio,()=>{
          c.strokeStyle=color;c.lineWidth=won?2:1;c.beginPath();c.ellipse(x,y,18+ratio*(won?65:31),10+ratio*(won?32:15),0,0,Math.PI*2);c.stroke();
          const name=won?'狩猎完成':e.type==='hunt-lured'?'巨兽循声而来':'沉重脚步逼近';
          label(c,name,x,y-59-ratio*12,color,won?15:11);
        });
        continue;
      }
      if (/^core-/.test(e.type)) {
        const delivered=e.type==='core-deliver',caught=e.type==='core-catch',perfect=caught&&e.perfect,life=delivered?1:.58;
        if(age>life)continue;
        const ratio=age/life,x=num(e.x),y=num(e.y),color=delivered?'#c9e5b5':perfect?'#ffe4a6':'#eac17e';
        alpha(c,1-ratio,()=>{
          c.strokeStyle=color;c.lineWidth=delivered||perfect?3:1;c.beginPath();c.ellipse(x,y,16+ratio*(delivered?88:36),(16+ratio*(delivered?88:36))*.55,0,0,Math.PI*2);c.stroke();
          if(perfect)for(let i=0;i<6;i++){const a=i*Math.PI/3,inner=20+ratio*17,outer=inner+8;path(c,[[x+Math.cos(a)*inner,y+Math.sin(a)*inner],[x+Math.cos(a)*outer,y+Math.sin(a)*outer]],color,2);}
          const name=delivered?'炉芯归位':caught?perfect?'精准接力':'接住了':e.type==='core-knock'?'炉芯掉落':'';
          if(name)label(c,name,x,y-52-ratio*12,color,perfect||delivered?15:12);
        });
        continue;
      }
      if (e.type === 'boss-phase' || e.type === 'event-start' || e.type === 'event-complete' || e.type === 'supply-collected' || e.type === 'decoy' || e.type === 'weapon-tempered' || e.type === 'storehouse-open') {
        const phase=e.type==='boss-phase',supplied=e.type==='supply-collected',ghost=e.type==='decoy',life=phase?1:ghost?.48:.85;
        if(age>life)continue;
        const ratio=age/life,x=num(e.x),y=num(e.y),color=phase?'#eeb77d':supplied||ghost?'#b7e1cf':e.kind==='sluice'?'#9bd0c4':'#e3ce91';
        alpha(c,1-ratio,()=>{
          const radius=14+ratio*(phase?94:ghost?27:56);
          c.strokeStyle=color;c.lineWidth=phase?3:2;c.beginPath();c.ellipse(x,y,radius,radius*(phase?.62:.5),0,0,Math.PI*2);c.stroke();
          if(phase){for(let i=0;i<6;i++){const angle=i*Math.PI/3,inner=17+ratio*12,outer=inner+19+ratio*31;path(c,[[x+Math.cos(angle)*inner,y+Math.sin(angle)*inner*.65],[x+Math.cos(angle+.05)*outer,y+Math.sin(angle+.05)*outer*.65]],color,2);}label(c,'炉火觉醒',x,y-88-ratio*12,color,16);}
          else if(!ghost){const name=e.type==='weapon-tempered'?'武器淬火 · 本局生效':e.type==='storehouse-open'?e.breach==='loud'?'封板碎裂 · 追兵赶来':'仓门安静开启':supplied?'补给已领取':e.type==='event-complete'?e.kind==='forge'?'淬火已就绪':e.kind==='storehouse'?'存货可以领取':'机关已运转':e.kind==='sluice'?'水路开启':e.kind==='forge'?'锻炉启动 · 追兵赶来':'升降台启动';label(c,name,x,y-66-ratio*10,color,12);}
        });
        continue;
      }
      const beat = e.type === 'rhythm-beat', broken = e.type === 'guard-break';
      const life = beat ? .24 : .55;
      if (age > life) continue;
      const ratio = age / life, x = num(e.x), y = num(e.y), color = broken ? '#e39b83' : e.type === 'perfect-dodge' || e.type === 'fireball-reflected' ? '#b4e1da' : '#ffe0a2';
      alpha(c, 1-ratio, () => {
        c.strokeStyle = color; c.lineWidth = beat ? 2 : 3 * (1-ratio) + 1;
        c.beginPath(); c.arc(x,y,11+ratio*(beat?36:49),0,Math.PI*2); c.stroke();
        if (!beat) {
          for (let i=0; i<8; i++) { const a=i*Math.PI/4+(hash(e.id)%7)*.1, inner=7+ratio*12, outer=inner+9+ratio*15;
            path(c,[[x+Math.cos(a)*inner,y+Math.sin(a)*inner],[x+Math.cos(a)*outer,y+Math.sin(a)*outer]],color,i%2?2:3); }
          const name = { 'perfect-parry':'铮', 'perfect-dodge':'闪', mikiri:'看破', counterattack:'反击', 'guard-break':'破防', 'fireball-reflected':'反射', 'hook-reflected':'反拉' }[e.type];
          if (name) label(c,name,x,y-45-ratio*12,color,e.type==='counterattack'?17:14);
        }
      });
    }
  }
  function practiceStatus(c, state) {
    if (!state.practice) return;
    const e = values(state.enemies).find(enemy => enemy.hp > 0 && enemy.maxPosture > 0);
    if (!e) return;
    const x = W / 2;
    rect(c,x-128,18,256,84,'#102523e8'); c.strokeStyle='#a58d5f70';c.lineWidth=1;c.strokeRect(x-127.5,18.5,255,83);
    label(c,e.kind==='boss'?'炉心守卫':'听刃试炼',x,32,'#e5cd99',12);
    bar(c,x,46,222,num(e.hp)/Math.max(1,num(e.maxHp,1)),'#b79a6d',4);
    label(c,'架势',x-111,66,'#b9b692',9,'left');
    bar(c,x+16,64,188,num(e.posture)/Math.max(1,num(e.maxPosture,1)),e.stagger>0?'#ffedb3':'#dfa576',5);
    label(c,`成功招架 ${Math.max(0,Math.floor(num(state.practiceParries)))} 次`,x,88,'#c7dfb0',10);
  }
  function mapTeammates(c, state, points) {
    if (!state.playerRooms) return;
    for (const [id, room] of Object.entries(state.playerRooms)) {
      const actor = state.players?.[id], point = points.get(room);
      if (!actor || !point || room === state.room?.index) continue;
      const color = actor.downed ? '#edaa82' : actor.color || (id === 'p2' ? '#f5b655' : '#72dfc7');
      const x = num(point.x), y = num(point.y);
      c.save();
      path(c, [[x, y - 10], [x + 10, y], [x, y + 10], [x - 10, y], [x, y - 10]], '#142b29', 4);
      path(c, [[x, y - 10], [x + 10, y], [x, y + 10], [x - 10, y], [x, y - 10]], color, 1.5);
      if (actor.downed) {
        rect(c, x - 1, y - 4, 2, 8, color);
        rect(c, x - 4, y - 1, 8, 2, color);
      } else rect(c, x - 2, y - 2, 4, 4, color);
      label(c, actor.downed ? '待救' : '伙伴', x, y < 67 ? y + 19 : y - 19, color, 8);
      c.restore();
    }
  }
  function mapRailAlly(c, state, points) {
    const ally = state.railAlly, point = ally && points.get(ally.roomIndex);
    if (!point || railAllyInRoom(state)) return;
    const x = num(point.x), y = num(point.y), color = ally.downed ? '#edaa82' : '#f5b655';
    const rim = [[x, y - 10], [x + 10, y], [x, y + 10], [x - 10, y], [x, y - 10]];
    c.save(); path(c, rim, '#142b29', 4); path(c, rim, color, 1.5);
    if (ally.downed) {
      rect(c, x - 1, y - 4, 2, 8, color); rect(c, x - 4, y - 1, 8, 2, color);
    } else rect(c, x - 2, y - 2, 4, 4, color);
    label(c, ally.downed ? `${ally.name || '阿禾'}待救` : ally.name || '阿禾', x, y + 19, color, 8);
    c.restore();
  }
  function relayMap(c, state) {
    if (state.practice || !state.relay || !Array.isArray(state.rooms)) return;
    const rooms=state.rooms.filter(room=>Number.isFinite(room.gx)&&Number.isFinite(room.gy));
    if(!rooms.length)return;
    const run=state.relay,current=state.room&&state.room.index,visible=rooms.filter(room=>room.visited||room.discovered||room.index===run.extractionRoom||teammateInRoom(state,room.index));
    const left=752,top=18,width=190,height=126,minX=Math.min(...rooms.map(room=>room.gx)),maxX=Math.max(...rooms.map(room=>room.gx)),minY=Math.min(...rooms.map(room=>room.gy)),maxY=Math.max(...rooms.map(room=>room.gy));
    const spacing=Math.min(54,144/Math.max(1,maxX-minX),52/Math.max(1,maxY-minY));
    const points=new Map(rooms.map(room=>[room.index,{x:left+width/2+(room.gx-(minX+maxX)/2)*spacing,y:top+66+(room.gy-(minY+maxY)/2)*spacing,room}]));
    c.save();rect(c,left,top,width,height,'#102523e8');c.strokeStyle='#71886865';c.lineWidth=1;c.strokeRect(left+.5,top+.5,width-1,height-1);
    label(c,'接力路线',left+12,top+14,'#d7c498',10,'left');
    if(num(run.perfectCatches)>0)label(c,`精准 ${Math.floor(num(run.perfectCatches))}`,left+width-12,top+14,'#eacb91',8,'right');
    for(const room of visible){
      if(!room.visited)continue;
      const point=points.get(room.index);
      for(const adjacent of values(room.neighbors)){
        const next=points.get(adjacent);
        if(next&&(next.room.visited||next.room.discovered))path(c,[[point.x,point.y],[next.x,next.y]],next.room.visited?'#7b9270aa':'#70866a55',2);
      }
    }
    for(const room of visible){
      const point=points.get(room.index),isCurrent=room.index===current,isExit=room.index===run.extractionRoom,size=isCurrent?15:12;
      rect(c,point.x-size/2-2,point.y-size/2-2,size+4,size+4,'#102523');rect(c,point.x-size/2,point.y-size/2,size,size,isCurrent?'#d9dca6':room.visited?'#657f63':'#203a32');
      c.strokeStyle=isCurrent?'#f2e4ad':isExit?'#b8d1a5':'#7c927466';c.lineWidth=isCurrent?2:1;c.strokeRect(Math.round(point.x-size/2)+.5,Math.round(point.y-size/2)+.5,size,size);
      if(isExit){path(c,[[point.x-3,point.y+4],[point.x-3,point.y-5],[point.x+4,point.y-2],[point.x-3,point.y]],'#c8dfb4',2);label(c,'撤离',point.x,point.y+21,'#b8cfaa',8);}
      if(!run.delivered&&room.index===run.coreRoom){
        c.fillStyle='#ffc66d';c.beginPath();c.moveTo(point.x,point.y-24);c.lineTo(point.x+5,point.y-17);c.lineTo(point.x,point.y-10);c.lineTo(point.x-5,point.y-17);c.closePath();c.fill();
      }
    }
    mapTeammates(c, state, points);
    const known=visible.some(room=>room.index===run.coreRoom),carried=values(state.players).some(p=>p.carry===run.coreId),flying=values(state.props).some(p=>p.id===run.coreId&&p.thrown);
    const status=run.delivered?'炉芯已交付':carried?'炉芯搬运中':known?flying?'炉芯飞行中':'炉芯已定位':'寻找炉芯';
    label(c,status,left+12,top+height-12,run.delivered?'#c9dfaf':'#dec695',9,'left');
    label(c,`${rooms.filter(room=>room.visited).length} / ${rooms.length}`,left+width-12,top+height-12,'#92a38a',8,'right');
    c.restore();
  }
  function huntTracks(c, state) {
    if(state.mode!=='hunt'||!state.hunt)return;
    const current=state.room&&state.room.index,run=state.hunt,rooms=values(state.rooms),time=num(state.time);
    const tracks=values(run.tracks).filter(track=>track.room===current&&num(track.time)<=time);
    for(const track of tracks){
      const from=rooms.find(room=>room.index===track.from),to=rooms.find(room=>room.index===track.to);
      if(!from||!to)continue;
      const dx=num(to.gx)-num(from.gx),dy=num(to.gy)-num(from.gy);
      if(!dx&&!dy)continue;
      const angle=Math.atan2(dy,dx),age=Math.max(0,time-num(track.time)),strength=Math.max(.22,.64-age*.004);
      c.save();c.translate(Math.max(44,Math.min(W-44,num(track.x))),Math.max(44,Math.min(H-44,num(track.y))));c.rotate(angle);
      alpha(c,strength,()=>{
        for(let i=0;i<3;i++){
          ellipse(c,-19+i*16,(i%2?-1:1)*6,6,3.4,'#ba9369');
          rect(c,-15+i*16,(i%2?-1:1)*6-2,3,4,'#d3ac7a');
        }
      });
      c.restore();
    }
    // Hearing reveals the doorway that made the sound, never a remote position.
    const arrival=run.arrival&&run.arrival.to===current?run.arrival:null;
    const heard=arrival?arrival.from:run.heardFrom;
    const doorway=values(state.portals).find(portal=>portal.target===heard);
    if(doorway&&!run.defeated&&heard!==null&&heard!==undefined){
      const x=num(doorway.x),y=num(doorway.y),room=rooms.find(value=>value.index===current),other=rooms.find(value=>value.index===heard);
      const dx=room&&other?num(room.gx)-num(other.gx):W/2-x,dy=room&&other?num(room.gy)-num(other.gy):H/2-y;
      const angle=Math.atan2(dy,dx);
      c.save();c.translate(x,y);c.rotate(angle);
      for(let i=0;i<3;i++){
        c.strokeStyle=i===0?'#efc797':'#c69c7190';c.lineWidth=i===0?2:1;
        c.beginPath();c.arc(5+i*10,0,13+i*5,-.65,.65);c.stroke();
      }
      c.restore();
      const inwardX=x+Math.cos(angle)*50,inwardY=y+Math.sin(angle)*50;
      label(c,arrival?'巨兽将至':'沉重脚步',inwardX,Math.max(46,Math.min(H-38,inwardY-33)),'#e7ba8b',10);
      if(arrival){
        const ratio=1-Math.max(0,Math.min(1,num(arrival.remaining)/Math.max(.01,num(arrival.duration,1.15))));
        bar(c,inwardX,Math.max(53,Math.min(H-26,inwardY-19)),38,ratio,'#e4ad7c',3);
      }
    }
  }
  function huntStatus(c,state){
    if(state.mode!=='hunt'||!state.hunt)return;
    const target=values(state.enemies).find(enemy=>enemy.huntTarget&&enemy.hp>0&&!enemy.dead);
    if(!target)return;
    const x=W/2;
    rect(c,x-136,18,272,61,'#102523e8');c.strokeStyle='#b77d5e70';c.lineWidth=1;c.strokeRect(x-135.5,18.5,271,60);
    label(c,'逐迹巨兽',x,31,'#e7b18a',12);
    bar(c,x,49,234,num(target.hp)/Math.max(1,num(target.maxHp,1)),'#c58d67',6);
    label(c,`${Math.max(0,Math.ceil(num(target.hp)))} / ${Math.max(1,Math.ceil(num(target.maxHp,1)))}`,x,66,'#dfc8a7',9);
  }
  function huntMap(c,state){
    if(state.practice||!state.hunt||!Array.isArray(state.rooms))return;
    const rooms=state.rooms.filter(room=>Number.isFinite(room.gx)&&Number.isFinite(room.gy));
    if(!rooms.length)return;
    const run=state.hunt,current=state.room&&state.room.index,visible=rooms.filter(room=>room.visited||room.discovered||teammateInRoom(state,room.index)),time=num(state.time);
    const left=752,top=18,width=190,height=164,minX=Math.min(...rooms.map(room=>room.gx)),maxX=Math.max(...rooms.map(room=>room.gx)),minY=Math.min(...rooms.map(room=>room.gy)),maxY=Math.max(...rooms.map(room=>room.gy));
    const spacing=Math.min(44,140/Math.max(1,maxX-minX),67/Math.max(1,maxY-minY));
    const points=new Map(visible.map(room=>[room.index,{x:left+width/2+(room.gx-(minX+maxX)/2)*spacing,y:top+77+(room.gy-(minY+maxY)/2)*spacing,room}]));
    const targetVisible=values(state.enemies).some(enemy=>enemy.huntTarget&&enemy.hp>0&&!enemy.dead),lastSeen=run.lastSeenRoom===null||run.lastSeenRoom===undefined?null:points.get(run.lastSeenRoom);
    c.save();rect(c,left,top,width,height,'#102523e8');c.strokeStyle='#71886865';c.lineWidth=1;c.strokeRect(left+.5,top+.5,width-1,height-1);
    label(c,'苔火猎场',left+12,top+14,'#d8bb93',10,'left');
    label(c,run.defeated?'狩猎完成':targetVisible?'猎物在场':'追踪巨兽',left+width-12,top+14,run.defeated?'#bed9ad':'#d7b48d',8,'right');
    for(const room of visible){
      const point=points.get(room.index);
      for(const adjacent of values(room.neighbors)){
        const next=points.get(adjacent);
        if(next&&adjacent>room.index)path(c,[[point.x,point.y],[next.x,next.y]],room.visited&&next.room.visited?'#7b9270aa':'#70866a55',2);
      }
    }
    for(const room of visible){
      const point=points.get(room.index),active=room.index===current,size=active?15:12;
      rect(c,point.x-size/2-2,point.y-size/2-2,size+4,size+4,'#102523');rect(c,point.x-size/2,point.y-size/2,size,size,active?'#d9dca6':room.visited?'#657f63':'#203a32');
      c.strokeStyle=active?'#f2e4ad':'#7c927477';c.lineWidth=active?2:1;c.strokeRect(Math.round(point.x-size/2)+.5,Math.round(point.y-size/2)+.5,size,size);
      if(active)rect(c,point.x-2,point.y-2,4,4,'#20372e');
    }
    mapTeammates(c, state, points);
    // The server's actual targetRoom is deliberately not consulted by this map.
    if(lastSeen&&!run.defeated){
      c.strokeStyle='#df9c73';c.lineWidth=2;c.beginPath();c.arc(lastSeen.x,lastSeen.y,11,0,Math.PI*2);c.stroke();
      label(c,targetVisible&&run.lastSeenRoom===current?'在场':'目击',lastSeen.x,lastSeen.y-19,'#dfad82',8);
    }
    const arrival=run.arrival&&run.arrival.to===current?run.arrival:null,heard=arrival?arrival.from:run.heardFrom,from=points.get(current),toward=points.get(heard);
    const currentRoom=rooms.find(room=>room.index===current);
    if(from&&toward&&!run.defeated&&values(currentRoom&&currentRoom.neighbors).includes(heard)){
      const x=(from.x+toward.x)/2,y=(from.y+toward.y)/2,angle=Math.atan2(toward.y-from.y,toward.x-from.x);
      c.save();c.translate(x,y);c.rotate(angle);path(c,[[-4,-4],[1,0],[-4,4]],'#efc797',2);c.restore();
    }
    const seenAge=Math.max(0,Math.floor(time-num(run.lastSeenAt))),caption=run.defeated?'猎场已肃清':arrival?'沉重脚步正在逼近':heard!==null&&heard!==undefined?'邻室传来沉重脚步':targetVisible?'目标就在这里':lastSeen?`目击 · ${seenAge} 秒前`:'寻找足迹与脚步';
    label(c,caption,left+12,top+height-38,'#c4c7a5',9,'left');
    const audible=run.noiseRoom===current&&time-num(run.noiseAt)<=1.5?Math.max(0,Math.min(3,Math.floor(num(run.noiseLevel)))):0;
    const noiseText=['静谧','轻微脚步','交战声响','巨响回荡'][audible],noiseColor=audible>=2?'#e2b587':'#a5bd9a';
    label(c,noiseText,left+12,top+height-14,noiseColor,8,'left');
    for(let i=0;i<3;i++)rect(c,left+width-37+i*8,top+height-16-i*2,5,4+i*2,i<audible?noiseColor:'#415c4d');
    c.restore();
  }
  function chapterMap(c, state) {
    if (!state.chapter || !Array.isArray(state.rooms)) return;
    if (/^(chapter[2-5]|secret_)/.test(String(state.chapter.id || ''))) { storyMap(c, state); return; }
    if (trainChapter(state)) { trainMap(c, state); return; }
    if (routeChapter(state)) { routeMap(c, state); return; }
    const rooms = state.rooms.filter(room => Number.isFinite(room.gx) && Number.isFinite(room.gy));
    if (!rooms.length) return;
    const run = state.chapter, rail = railChapter(state), current = state.room && state.room.index;
    const feeder = rail && rooms.find(room => room.index === 6);
    const feederBlocked = !!feeder && !(run.feederRouted ?? feeder.cleared);
    const visible = rooms.filter(room => room.visited || room.discovered || teammateInRoom(state, room.index));
    const left = 752, top = 18, width = 190, height = 162;
    const minX = Math.min(...rooms.map(room => room.gx)), maxX = Math.max(...rooms.map(room => room.gx));
    const minY = Math.min(...rooms.map(room => room.gy)), maxY = Math.max(...rooms.map(room => room.gy));
    const spacing = Math.min(36, 144 / Math.max(1, maxX - minX), 74 / Math.max(1, maxY - minY));
    const points = new Map(visible.map(room => [room.index, { room, x: left + width / 2 + (room.gx - (minX + maxX) / 2) * spacing,
      y: top + 79 + (room.gy - (minY + maxY) / 2) * spacing }]));
    c.save(); rect(c, left, top, width, height, '#102523e8'); c.strokeStyle = '#a0845e80'; c.lineWidth = 1; c.strokeRect(left + .5, top + .5, width - 1, height - 1);
    label(c, rail ? '第三节 · 借走的主芯' : '第一节 · 借火归营', left + 12, top + 15, '#e1c08a', 9, 'left');
    const phases = rail ? { arrive: '启程', track: '沿轨追查', guard: feederBlocked ? '配电廊' : '拨道场', car: '前往救援车', complete: '已会合', failed: '探险中断' } :
      { depart: '启程', workshop: '探查工坊', core: '前往炉心', return: '带火归营', complete: '归火已成', failed: '探险中断' };
    label(c, phases[run.phase] || (rail ? '第三节' : '第一节'), left + width - 12, top + 15, run.lampLit || run.reachedCar ? '#dce3b0' : '#bda98b', 8, 'right');
    for (const room of visible) {
      if (!room.visited) continue;
      const point = points.get(room.index);
      for (const nextIndex of values(room.neighbors)) {
        const next = points.get(nextIndex); if (!next) continue;
        const a = Math.min(room.index, nextIndex), b = Math.max(room.index, nextIndex);
        const blocked = rail && (a === 2 && b === 6 && !run.repairerMet ||
          a === 3 && b === 6 && feederBlocked || a === 3 && b === 4 && !run.bossDefeated);
        if (blocked) c.setLineDash([3, 4]);
        path(c, [[point.x, point.y], [next.x, next.y]], blocked ? '#b392657a' : run.fireTaken && next.room.visited ? '#c69b6380' : next.room.visited ? '#82937899' : '#63785e66', 2);
        if (blocked) c.setLineDash([]);
      }
    }
    for (const room of visible) {
      const point = points.get(room.index), active = room.index === current, size = active ? 14 : 10;
      rect(c, point.x - size / 2 - 2, point.y - size / 2 - 2, size + 4, size + 4, '#142c28');
      rect(c, point.x - size / 2, point.y - size / 2, size, size, active ? '#dfd7a0' : room.visited ? '#78866c' : '#334c3e');
      c.strokeStyle = active ? '#f2dda5' : room.index === 4 ? '#b99462' : '#8d987b70'; c.lineWidth = active ? 2 : 1;
      c.strokeRect(Math.round(point.x - size / 2) + .5, Math.round(point.y - size / 2) + .5, size, size);
      if (rail) {
        if (room.index === 3) path(c, [[point.x + 2, point.y - 5], [point.x - 3, point.y], [point.x + 2, point.y], [point.x - 2, point.y + 5]], run.bossDefeated ? '#bbdbb0' : '#d8b877', 1.5);
        if (room.index === 4) { rect(c, point.x - 4, point.y - 3, 8, 5, run.reachedCar ? '#f7d18a' : '#c0bc92'); rect(c, point.x - 3, point.y + 3, 6, 2, '#a29573'); }
        if (room.index === 6) {
          for (const x of [point.x - 3, point.x + 2]) rect(c, x, point.y - 4, 2, 8, feederBlocked ? '#c9a972' : '#b9d3ab');
        }
      } else if (room.index === 0) {
        rect(c, point.x - 2, point.y - 6, 4, 11, run.lampLit ? '#f7ce7c' : '#9ba783');
        rect(c, point.x - 4, point.y - 5, 8, 3, run.lampLit ? '#fff0b5' : '#c5c8a0');
      } else if (room.index === 4) {
        path(c, [[point.x, point.y - 5], [point.x + 4, point.y], [point.x, point.y + 5], [point.x - 4, point.y], [point.x, point.y - 5]], run.fireTaken ? '#f6ce86' : '#a5ae91', 2);
      } else if (room.visited && room.index === 3) {
        path(c, [[point.x - 4, point.y], [point.x - 1, point.y + 2], [point.x + 3, point.y]], run.sluiceOpen ? '#a5d3c2' : '#6e9c96', 2);
      } else if (room.visited && (room.index === 5 || room.index === 6)) {
        rect(c, point.x - 2, point.y - 2, 4, 4, (room.index === 5 ? run.suppliesTaken : run.beaconLit) ? '#f0ca83' : '#b0b394');
        if (room.index === 5 && typeof run.intakeOpen === 'boolean') {
          path(c, [[point.x - 4, point.y + 3], [point.x - 2, point.y + 1], [point.x + 2, point.y + 3], [point.x + 4, point.y + 1]],
            run.intakeOpen ? '#afddd0' : '#c8a573', 1.5);
        }
      }
    }
    mapTeammates(c, state, points);
    if (rail) mapRailAlly(c, state, points);
    const objective = rail ? run.reachedCar ? '已与救援车会合' : run.bossDefeated ? '前往救援车' :
      run.repairerMet ? feederBlocked ? run.feederRouted === false ? '接通拨道旁路' : '清理配电廊' : '拨道场守卫挡路' : '循车辙寻找陶铆' :
      run.lampLit ? '第一盏归途灯已点亮' : run.fireTaken ? '火种同行 · 返回哨站' :
      run.intakeOpen === true && !run.sluiceOpen ? '进水已通 · 打开冷却水闸' : run.intakeOpen === false && current !== 0 ? '寻找进水栅' : '循着回收队的痕迹';
    const ally = rail && state.railAlly;
    const allyTask = ally && { investigate: '工棚调查', rendezvous: '站台会合', feeder: '支援配电廊', guard: '支援拨道场', rescue: '接应伤员', done: '任务完成' }[ally.task];
    const mission = allyTask && `${ally.name || '阿禾'} · ${ally.downed ? '倒地待救' : allyTask}`;
    label(c, mission || objective, left + 12, top + height - 33, mission ? ally.downed ? '#edaa82' : '#e5c08a' : run.lampLit || run.reachedCar ? '#e8d79e' : '#c1b895', 8, 'left');
    label(c, `线索 ${values(run.clues).length} / ${rail ? 2 : 3}`, left + 12, top + height - 13, '#a8b39a', 8, 'left');
    label(c, `${rooms.filter(room => room.visited).length} / ${rooms.length}`, left + width - 12, top + height - 13, '#92a38a', 8, 'right');
    c.restore();
  }
  function routeMap(c, state) {
    const rooms = state.rooms.filter(room => Number.isFinite(room.gx) && Number.isFinite(room.gy));
    if (!rooms.length) return;
    const run = state.chapter, current = state.room?.index;
    const visible = rooms.filter(room => room.visited || room.discovered || teammateInRoom(state, room.index));
    const left = 752, top = 18, width = 190, height = 162, spacing = 36;
    const minX = Math.min(...rooms.map(room => room.gx)), maxX = Math.max(...rooms.map(room => room.gx));
    const points = new Map(visible.map(room => [room.index, { room,
      x: left + width / 2 + (room.gx - (minX + maxX) / 2) * spacing, y: top + 67 + room.gy * 28 }]));
    c.save(); rect(c, left, top, width, height, '#102631ed'); c.strokeStyle = '#92a19380'; c.lineWidth = 1; c.strokeRect(left + .5, top + .5, width - 1, height - 1);
    label(c, '第四节 · 断轨开路', left + 12, top + 15, '#d9c391', 9, 'left');
    const phases = { arrive: '维修棚', routes: '开路', dispatch: '调度室', gate: '主轨闸', signal: '冷却站', complete: '道路已通', failed: '探险中断' };
    label(c, phases[run.phase] || '开路', left + width - 12, top + 15, run.signalLit ? '#d7e9b9' : '#afbea9', 8, 'right');
    const linked = new Set();
    for (const room of visible) {
      const a = points.get(room.index);
      for (const nextIndex of values(room.neighbors)) {
        const b = points.get(nextIndex); if (!b || !room.visited && !b.room.visited) continue;
        const first = Math.min(room.index, nextIndex), last = Math.max(room.index, nextIndex), key = `${first}:${last}`;
        if (linked.has(key)) continue; linked.add(key);
        const blocked = first === 3 && last === 6 && !run.bridgeRaised || first === 5 && last === 6 && !run.wallBreached ||
          first === 1 && last === 6 && !run.gateOpened || first === 6 && last === 7 && !run.gateOpened;
        if (blocked) c.setLineDash([3, 4]);
        path(c, [[a.x, a.y], [b.x, b.y]], blocked ? '#b0956b80' : room.visited && b.room.visited ? '#b8c0a4b0' : '#708c8a75', 2);
        c.setLineDash([]);
      }
    }
    for (const room of visible) {
      const p = points.get(room.index), active = room.index === current, size = active ? 14 : 10;
      rect(c, p.x - size / 2 - 2, p.y - size / 2 - 2, size + 4, size + 4, '#142c32');
      rect(c, p.x - size / 2, p.y - size / 2, size, size, active ? '#e3d9ac' : room.visited ? '#79988a' : '#354f55');
      c.strokeStyle = active ? '#f1e2b2' : '#a7b49b80'; c.lineWidth = active ? 2 : 1;
      c.strokeRect(Math.round(p.x - size / 2) + .5, Math.round(p.y - size / 2) + .5, size, size);
      if (room.index === 2 && room.visited && run.pinTaken === false) {
        path(c, [[p.x - 4, p.y + 3], [p.x + 3, p.y - 3]], '#d4ac72', 2);
      } else if (room.index === 3) {
        c.strokeStyle = run.bridgeRaised ? '#c8e0b7' : '#d3ac70'; c.lineWidth = 1.5; c.beginPath(); c.arc(p.x, p.y, 4, 0, Math.PI * 2); c.stroke();
        path(c, [[p.x - 3, p.y + 3], [p.x + 3, p.y - 3]], c.strokeStyle, 1);
      } else if (room.index === 5) {
        path(c, [[p.x - 2, p.y - 5], [p.x + 2, p.y - 1], [p.x - 2, p.y + 2], [p.x + 1, p.y + 5]], run.wallBreached ? '#c8e0b7' : '#d3ac70', 1.5);
      } else if (room.index === 6) {
        for (const dx of [-3, 2]) rect(c, p.x + dx, p.y - 4, 2, 8, run.gateOpened ? '#c5e4bc' : '#d8b57b');
      } else if (room.index === 7) {
        rect(c, p.x - 1, p.y - 5, 2, 10, '#afc5b4'); rect(c, p.x - 3, p.y - 5, 6, 4, run.signalLit ? '#f0efbc' : '#91b0ad');
      }
    }
    mapTeammates(c, state, points); mapRailAlly(c, state, points);
    const orderRead = values(run.clues).includes('route-order');
    const objective = run.signalLit ? '通往冷却站的路已打通' : run.gateOpened ? '前往冷却站点亮信号' : orderRead ? '打开主轨闸' :
      run.bridgeRaised || run.wallBreached ? '前往旧线调度室' : run.pinTaken === false && (current === 2 || current === 3) ? '栈桥绞盘缺制动销' : '寻找通往调度室的路';
    const rescue = state.railAlly?.downed;
    label(c, rescue ? '阿禾倒地 · 前往接应' : objective, left + 12, top + height - 33, rescue ? '#e4ac85' : '#bdc9ad', 8, 'left');
    label(c, `线索 ${values(run.clues).length} / 2`, left + 12, top + height - 13, '#a8b9a7', 8, 'left');
    label(c, `${rooms.filter(room => room.visited).length} / ${rooms.length}`, left + width - 12, top + height - 13, '#92aaa4', 8, 'right');
    c.restore();
  }
  function trainMap(c, state) {
    const rooms = values(state.rooms).filter(room => Number.isFinite(room.gx) && Number.isFinite(room.gy)), run = state.chapter, car = run.cart;
    if (!rooms.length || !car) return;
    const final = run.ending, left = 752, top = 18, width = 190, height = 179, spacing = final ? 20 : 24;
    const visible = rooms.filter(room => room.visited || room.discovered || room.index === car.roomIndex || teammateInRoom(state, room.index));
    const points = new Map(visible.map(room => [room.index, { room, x: left + 23 + room.gx * spacing, y: top + 83 + room.gy * 32 }]));
    c.save(); rect(c, left, top, width, height, '#10262deb'); c.strokeStyle = '#9ba98b80'; c.lineWidth = 1;
    c.strokeRect(left + .5, top + .5, width - 1, height - 1);
    label(c, '第五节 · 末班车', left + 12, top + 15, '#dfc895', 9, 'left');
    const phases = { board: '准备发车', escort: '护送中', gate: '交汇道闸', water: '等待接水', cooling: '冷却中',
      unload: '安置伤员', divert: '转移主芯', returner: '归炉者来袭', relight: '点亮归途灯', complete: final ? '第一章完' : '安全抵达', failed: '撤离中断' };
    label(c, phases[run.phase] || '护送中', left + width - 12, top + 15, run.unloaded ? '#cbe4b4' : '#aabdab', 8, 'right');
    const linked = new Set();
    for (const room of visible) {
      const a = points.get(room.index);
      for (const nextIndex of values(room.neighbors)) {
        const b = points.get(nextIndex), key = [Math.min(room.index, nextIndex), Math.max(room.index, nextIndex)].join(':');
        if (!b || linked.has(key)) continue; linked.add(key);
        const blocked = key === '2:4' && !run.gateOpened || final && (key === '4:5' && !run.cooled || key === '7:8' && !final.diverted);
        if (blocked) c.setLineDash([3, 3]);
        path(c, [[a.x, a.y], [b.x, b.y]], blocked ? '#d3aa6c70' : '#93ab938a', 2); c.setLineDash([]);
      }
    }
    for (const room of visible) {
      const p = points.get(room.index), current = room.index === state.room.index, size = current ? 12 : 8;
      rect(c, p.x - size / 2 - 2, p.y - size / 2 - 2, size + 4, size + 4, '#142b31');
      rect(c, p.x - size / 2, p.y - size / 2, size, size, current ? '#e1d7aa' : room.visited ? '#779582' : '#344e51');
      c.strokeStyle = current ? '#efe2b3' : '#93aa9370'; c.lineWidth = current ? 2 : 1;
      c.strokeRect(Math.round(p.x - size / 2) + .5, Math.round(p.y - size / 2) + .5, size, size);
      if (room.index === 3) path(c, [[p.x - 3, p.y + 2], [p.x + 3, p.y - 3]], run.gateOpened ? '#c9e5b4' : '#cba26b', 2);
      if (room.index === 4) { rect(c, p.x - 1, p.y - 3, 2, 6, '#bbd8ce'); rect(c, p.x - 3, p.y - 1, 6, 2, '#bbd8ce'); }
      if (room.index === 7) rect(c, p.x - 3, p.y - 3, 6, 6, run.unloaded ? '#d1deb1' : '#9ca983');
      if (room.index === 8) {
        const color = final?.stopped ? '#b9d7b6' : '#d79e7b';
        path(c, [[p.x - 4, p.y], [p.x, p.y - 4], [p.x + 4, p.y], [p.x, p.y + 4], [p.x - 4, p.y]], color, 2);
      }
    }
    for (const [id, index] of Object.entries(state.playerRooms || {})) {
      const actor = state.players?.[id], node = points.get(index);
      if (!actor || !node || index === state.room.index) continue;
      const color = actor.downed ? '#e4a681' : actor.color || '#8bc9bd';
      const rim = [[node.x, node.y - 10], [node.x + 10, node.y], [node.x, node.y + 10], [node.x - 10, node.y], [node.x, node.y - 10]];
      path(c, rim, '#10272d', 4); path(c, rim, color, 1.5);
      if (actor.downed) { rect(c, node.x - 1, node.y - 4, 2, 8, color); rect(c, node.x - 4, node.y - 1, 8, 2, color); }
    }
    mapRailAlly(c, state, points);
    const p = points.get(car.roomIndex), ratio = Math.max(0, Math.min(1, num(car.hp) / Math.max(1, num(car.maxHp, 14))));
    if (p) {
      rect(c, p.x - 8, p.y - 23, 16, 9, '#0c232b'); rect(c, p.x - 6, p.y - 22, 12, 6, ratio < .3 ? '#e1a27d' : '#d9c38a');
      rect(c, p.x - 5, p.y - 16, 3, 3, '#b8c8ac'); rect(c, p.x + 2, p.y - 16, 3, 3, '#b8c8ac');
      if (car.moving) path(c, [[p.x + 9, p.y - 21], [p.x + 12, p.y - 18], [p.x + 9, p.y - 15]], '#d9d8ad', 1.5);
    }
    const healthColor = ratio < .3 ? '#e7a17c' : ratio < .6 ? '#dfba7f' : '#bfd5ae';
    if (final && run.unloaded) {
      label(c, '伤员已安置', left + 12, top + 128, '#bed6b0', 9, 'left');
    } else {
      label(c, '车体 ' + Math.ceil(Math.max(0, num(car.hp))) + ' / ' + num(car.maxHp, 14), left + 12, top + 128, healthColor, 9, 'left');
      bar(c, left + 149, top + 128, 48, ratio, healthColor, 4);
    }
    const roomName = rooms.find(room => room.index === car.roomIndex)?.name || '旧线';
    const status = final && run.unloaded ? final.lampLit ? '归途灯已亮' : final.stopped ? '归炉者已停机' :
      final.diverted ? '主芯已引至隔离炉' : '主芯仍在车上' : run.unloaded ? '伤员已进入避风车库' :
      run.coolingLeft > 0 ? '冷却 ' + num(run.coolingLeft).toFixed(1) + 's · 留神追兵' : '救援车 · ' + roomName;
    label(c, status, left + 12, top + 148, '#c1cbb0', 8, 'left');
    if (!final || !run.unloaded) label(c, '补修 ' + num(run.repairsLeft) + ' 次', left + 12, top + 166, '#99b2a1', 8, 'left');
    if (!final || !run.unloaded || state.railAlly?.downed) label(c, state.railAlly?.downed ? '阿禾待救' : car.moving ? '行进' : '停车',
      left + width - 12, top + 166, state.railAlly?.downed ? '#e4a480' : '#bac8ab', 8, 'right');
    c.restore();
  }
  function rescueMap(c, state) {
    const run = state.rescue, rooms = values(state.rooms);
    if (!run || !rooms.length) return;
    const left = 752, top = 18, width = 190, height = 139;
    const colors = { canal: '#79b6c8', track: '#baa985', elite: '#e4aa87', exit: '#c2dca7', wounded: '#f0d6a2' };
    const midX = (Math.min(...rooms.map(room => room.gx)) + Math.max(...rooms.map(room => room.gx))) / 2;
    const midY = (Math.min(...rooms.map(room => room.gy)) + Math.max(...rooms.map(room => room.gy))) / 2;
    const points = new Map(rooms.map(room => [room.index, { x: left + 95 + (room.gx - midX) * 47,
      y: top + 61 + (room.gy - midY) * 27, room }]));
    c.save();
    rect(c, left, top, width, height, '#132729eb');
    c.strokeStyle = '#8195818a'; c.lineWidth = 1; c.strokeRect(left + .5, top + .5, width - 1, height - 1);
    label(c, '失联救援', left + 11, top + 13, '#dce1c1', 10, 'left');
    label(c, run.phase === 'search' ? '搜寻' : run.phase === 'escort' ? '护送' : run.phase === 'complete' ? '已撤离' : '未完成',
      left + width - 11, top + 13, colors.wounded, 9, 'right');
    for (const point of points.values()) {
      for (const neighbor of values(point.room.neighbors)) {
        const other = points.get(neighbor), a = point.room.index, b = neighbor;
        if (!other || a >= b) continue;
        const color = b === 6 ? colors.elite : a === 1 || b === 1 ? colors.canal : colors.track;
        path(c, [[point.x, point.y], [other.x, other.y]], color + (point.room.visited || other.room.visited ? 'a0' : '55'), 2);
      }
    }
    for (const point of points.values()) {
      const i = point.room.index, current = i === state.room.index;
      const size = current ? 16 : 12;
      rect(c, point.x - size / 2 - 2, point.y - size / 2 - 2, size + 4, size + 4, '#132729');
      rect(c, point.x - size / 2, point.y - size / 2, size, size, current ? '#d9e4c4' : point.room.visited ? '#5d8277' : '#365451');
      const color = current ? '#334a37' : i === 0 ? colors.exit : i === 6 ? colors.elite : colors.wounded;
      if (i === 0) path(c, [[point.x - 3, point.y + 4], [point.x - 3, point.y - 4], [point.x + 4, point.y - 2], [point.x - 3, point.y + 1]], color, 1.5);
      if (i === 6 && !run.eliteDown) {
        rect(c, point.x - 1, point.y - 4, 2, 5, color);
        rect(c, point.x - 1, point.y + 2, 2, 2, color);
      }
      if (i === run.room && run.phase !== 'complete' && run.phase !== 'failed') {
        // On the exit or beside another player, keep the wounded marker
        // outside the center cell so both icons stay visible.
        const mx = point.x + 11, my = point.y - 8;
        rect(c, mx - 6, my - 6, 12, 12, '#2c3d3b');
        rect(c, mx - 1, my - 4, 2, 8, colors.wounded);
        rect(c, mx - 4, my - 1, 8, 2, colors.wounded);
      }
    }
    mapTeammates(c, state, points);
    rect(c, left + 12, top + 104, 7, 3, colors.canal);
    label(c, '旧渠近路', left + 24, top + 105, colors.canal, 8, 'left');
    rect(c, left + 94, top + 104, 7, 3, colors.track);
    label(c, '轨道绕行', left + 106, top + 105, colors.track, 8, 'left');
    const bottom = run.phase === 'escort' ? '带伤员回旗标撤离' : run.phase === 'search' ? '十字为伤员 · ! 为精英' : run.phase === 'complete' ? '伤员已带回' : '救援中断';
    label(c, bottom, left + 11, top + 124, colors.wounded, 8, 'left');
    c.restore();
  }
  function minimap(c, state) {
    if (state.mode === 'chapter') { chapterMap(c, state); return; }
    if (state.mode === 'relay') { relayMap(c, state); return; }
    if (state.mode === 'hunt') { huntMap(c, state); return; }
    if (state.mode === 'rescue') { rescueMap(c, state); return; }
    if (state.practice || state.mode !== 'random' || !Array.isArray(state.rooms) || !state.rooms.length) return;
    const rooms = state.rooms.filter(room => Number.isFinite(room.gx) && Number.isFinite(room.gy));
    if (!rooms.length) return;
    const bossIndex = state.bossIndex, current = state.room && state.room.index, progress = state.exploration || {};
    const visible = rooms.filter(room => room.visited || room.discovered || room.index === bossIndex || teammateInRoom(state, room.index));
    // Concealed rooms and their connections never reach the drawing pass.
    const points = new Map(), left = 752, top = 18, width = 190, height = 150;
    const minX = Math.min(...rooms.map(room => room.gx)), maxX = Math.max(...rooms.map(room => room.gx));
    const minY = Math.min(...rooms.map(room => room.gy)), maxY = Math.max(...rooms.map(room => room.gy));
    const spacing = Math.min(30, 152 / Math.max(1, maxX - minX), 92 / Math.max(1, maxY - minY));
    const centerX = left + width / 2, centerY = top + 77;
    rooms.forEach(room => points.set(room.index, { x: centerX + (room.gx - (minX + maxX) / 2) * spacing, y: centerY + (room.gy - (minY + maxY) / 2) * spacing, room }));
    c.save();
    rect(c, left, top, width, height, '#102523e8');
    c.strokeStyle = '#71886865'; c.lineWidth = 1; c.strokeRect(left + .5, top + .5, width - 1, height - 1);
    label(c, '遗迹地图', left + 12, top + 13, '#a9ba97', 9, 'left');
    const wakeColor = progress.bossDefeated ? '#b8d8a0' : progress.bossAwake ? '#e9bc78' : '#879c8b';
    label(c, progress.bossDefeated ? '已击败' : progress.bossAwake ? '已苏醒' : '沉睡', left + width - 12, top + 13, wakeColor, 8, 'right');
    for (const room of visible) {
      if (!room.visited) continue;
      const point = points.get(room.index);
      for (const adjacent of values(room.neighbors)) {
        const next = points.get(adjacent);
        if (!next || !(next.room.visited || next.room.discovered)) continue;
        path(c, [[point.x, point.y],[next.x, next.y]], next.room.visited ? '#7b9270aa' : '#70866a55', 2);
      }
    }
    for (const room of visible) {
      const point = points.get(room.index), isCurrent = room.index === current, isBoss = room.index === bossIndex;
      const size = isCurrent ? 13 : 10, half = size / 2;
      rect(c, point.x - half - 2, point.y - half - 2, size + 4, size + 4, '#102523');
      rect(c, point.x - half, point.y - half, size, size, isCurrent ? '#d9dca6' : room.visited ? '#657f63' : '#203a32');
      c.strokeStyle = isCurrent ? '#f2e4ad' : isBoss ? wakeColor : '#7c927466'; c.lineWidth = isCurrent || isBoss ? 2 : 1;
      c.strokeRect(Math.round(point.x - half) + .5, Math.round(point.y - half) + .5, size, size);
      // A discovered refuge is an optional safe landmark. Its hidden room and
      // connections still never enter this pass; combat content needs a visit.
      if (isBoss) {
        c.fillStyle = progress.bossAwake ? '#f2c77c' : '#8fa295';
        c.beginPath(); c.moveTo(point.x, point.y - 5); c.lineTo(point.x + 4, point.y); c.lineTo(point.x, point.y + 5); c.lineTo(point.x - 4, point.y); c.closePath(); c.fill();
      } else if (room.kind === 'refuge') {
        path(c, [[point.x - 4, point.y + 4], [point.x + 4, point.y + 4]], '#d9bc83', 1.5);
        c.fillStyle = '#e6c58c'; c.beginPath(); c.moveTo(point.x - 3, point.y + 2); c.lineTo(point.x - 1, point.y - 4); c.lineTo(point.x + 1, point.y - 1); c.lineTo(point.x + 2, point.y - 3); c.lineTo(point.x + 3, point.y + 2); c.closePath(); c.fill();
      } else if (room.index === progress.dispatch?.room) {
        path(c, [[point.x - 3, point.y + 3], [point.x, point.y], [point.x + 3, point.y + 3]], '#93cabd', 1.5);
        path(c, [[point.x, point.y - 4], [point.x, point.y]], '#93cabd', 1.5);
      } else if (room.visited && room.elite) {
        rect(c, point.x - 2, point.y - 2, 4, 4, '#e5bc70');
        if(room.eventKind==='breach')path(c,[[point.x-5,point.y-5],[point.x-2,point.y-1],[point.x-4,point.y+1],[point.x-1,point.y+5]],'#c6c19b',1.5);
      } else if (room.visited && room.eventKind === 'sluice') {
        path(c,[[point.x-3,point.y-1],[point.x,point.y+1],[point.x+3,point.y-1]],'#8dbcb8',2);
      } else if (room.visited && room.eventKind === 'lift') {
        rect(c,point.x-3,point.y-3,2,6,'#d3c795');rect(c,point.x+1,point.y-3,2,6,'#d3c795');
      } else if (room.visited && room.eventKind === 'forge') {
        path(c,[[point.x-4,point.y-3],[point.x+4,point.y-3],[point.x+2,point.y],[point.x-2,point.y],[point.x-4,point.y-3]],'#e0bb7e',1);rect(c,point.x-1,point.y,2,4,'#e0bb7e');
      } else if (room.visited && room.eventKind === 'storehouse') {
        c.strokeStyle='#b5c8a1';c.lineWidth=1;c.strokeRect(point.x-3.5,point.y-2.5,7,6);rect(c,point.x-1,point.y-1,2,3,'#b5c8a1');
      } else if (room.visited && room.encounter === 'crossfire') {
        path(c, [[point.x - 3, point.y - 3], [point.x + 3, point.y + 3]], '#c6b38a', 1);
        path(c, [[point.x + 3, point.y - 3], [point.x - 3, point.y + 3]], '#c6b38a', 1);
      } else if (room.visited && room.encounter === 'bulwark') {
        path(c, [[point.x - 3, point.y - 3], [point.x + 3, point.y - 3], [point.x + 3, point.y + 1], [point.x, point.y + 4], [point.x - 3, point.y + 1], [point.x - 3, point.y - 3]], '#c6bc92', 1);
      } else if (room.visited && room.encounter === 'patrol') {
        rect(c, point.x - 3, point.y - 2, 2, 2, '#b9c6a2'); rect(c, point.x + 1, point.y + 1, 2, 2, '#b9c6a2');
      }
      if (isCurrent) rect(c, point.x - 1, point.y - 1, 2, 2, '#20372e');
    }
    mapTeammates(c, state, points);
    const kills = Math.min(num(progress.target), num(progress.kills)), target = num(progress.target);
    label(c, progress.bossDefeated ? '归途已开启' : progress.bossAwake ? '◆  炉心守卫' : `唤醒 ${kills} / ${target}`, left + 12, top + height - 12, wakeColor, 9, 'left');
    const discovered = rooms.filter(room => room.visited).length;
    label(c, `${discovered} / ${rooms.length}`, left + width - 12, top + height - 12, '#92a38a', 8, 'right');
    c.restore();
  }
  // This short return home belongs only to presentation. Its clock is supplied
  // by the local client; no civilian or timeline enters the saved world.
  function chapterEndingScene(state, options = {}) {
    if (state.mode !== 'chapter' || state.status !== 'won' || !state.chapter || !state.chapter.lampLit || num(state.room && state.room.index, -1) !== 0) return null;
    const age = Math.max(0, Math.min(12, num(options.chapterEndingAge, 12)));
    const t = options.reducedMotion ? 12 : age, walk = Math.max(0, Math.min(1, (t - 1) / 5.5));
    const move = (start, end) => start + (end - start) * walk;
    const gait = walk > 0 && walk < 1 ? Math.sin((t - 1) * 8) : 0;
    const welcome = Math.max(0, Math.min(1, (t - 6.5) / 1.6));
    return { age, t, gait, seated: t >= 7.6, looking: t >= 8.5,
      lead: { x: move(868, 533), y: move(296, 255) },
      pair: { x: move(913, 543), y: move(322, 350) },
      elder: { x: 395 + welcome * 76, y: 354 },
      pulse: options.reducedMotion ? .16 : t >= 8.5 && t < 11.8 ? Math.pow(Math.max(0, Math.sin((t - 8.5) * Math.PI * 2 / 1.1)), 2) * .7 : .12 };
  }
  function chapterEndingCivilian(c, x, y, role, gait = 0, looking = false, seated = false) {
    const elder = role === 'elder', hurt = role === 'injured', lead = role === 'lead';
    const coat = lead ? '#668a82' : hurt ? '#8c7764' : elder ? '#8b7b58' : '#77855a';
    const light = lead ? '#a9c4ab' : hurt ? '#c1a184' : elder ? '#c5b47b' : '#b9c08b';
    const shade = lead ? '#344f54' : elder ? '#554f3b' : '#455342';
    shadow(c, x, y, seated ? 19 : 14, .3);
    c.save(); c.translate(Math.round(x), Math.round(y));
    const bob = seated ? 8 : Math.abs(gait) * (hurt ? .7 : 1);
    c.translate(hurt && !seated ? 2 : 0, bob);
    if (seated) {
      rect(c, -10, -1, 17, 8, shade); rect(c, -13, 5, 17, 5, '#25383c');
      rect(c, 3, 3, 17, 5, '#c8c8ab'); rect(c, 9, 5, 5, 2, '#848e80'); rect(c, 18, 3, 7, 6, '#293a3d');
      rect(c, -14, 9, 14, 3, '#1c2c32');
    } else {
      for (const [bx, phase] of [[-8, 1], [3, -1]]) {
        const by = 3 + gait * phase * (hurt ? 1 : 2);
        rect(c, bx, by, 6, 10, '#25343b'); rect(c, bx + 1, by, 4, 6, '#645b4a');
        rect(c, bx, by + 8, 8, 3, '#1b2a30'); rect(c, bx + 1, by + 7, 4, 1, '#a39271');
        if (hurt && phase === -1) { rect(c, bx, by, 6, 7, '#d7d8b9'); rect(c, bx + 1, by + 2, 5, 1, '#9da48f'); rect(c, bx, by + 5, 5, 1, '#a0a78e'); }
      }
    }
    rect(c, -11, -16, 22, 22, '#172b31'); rect(c, -9, -16, 18, 20, shade);
    rect(c, -8, -15, 15, 16, coat); rect(c, -8, -14, 3, 13, light); rect(c, 5, -13, 3, 15, shade);
    rect(c, -9, 0, 18, 4, '#67513c'); rect(c, -1, 0, 4, 4, '#c0a16a');
    if (!elder) { rect(c, 6, -18, 11, 19, '#263a36'); rect(c, 8, -17, 9, 17, '#7b6950'); rect(c, 8, -17, 8, 3, '#baa473'); rect(c, 11, -13, 2, 12, '#9a875e'); }
    rect(c, -9, -32, 18, 17, '#25343a'); rect(c, -7, -30, 14, 14, '#b98f6e'); rect(c, -6, -29, 12, 6, '#d9b68c');
    rect(c, -9, -33, 17, 7, elder ? '#a2aaa0' : '#3a3e36'); rect(c, -10, -28, 4, 10, elder ? '#919c91' : '#3b4137');
    rect(c, looking ? 4 : -6, -24, 3, 2, '#25323a'); rect(c, looking ? 7 : -8, -21, 3, 3, '#d9b48c');
    if (elder) { rect(c, -5, -19, 10, 7, '#c0c2aa'); rect(c, -2, -16, 4, 8, '#adb69e'); rect(c, -13, -13, 4, 21, '#ab9262'); rect(c, -14, 7, 5, 4, '#635539'); }
    else { rect(c, -9, -18, 18, 4, lead ? '#d5aa6c' : '#a59165'); rect(c, -4, -14, 4, 10, lead ? '#ae7955' : '#97875d'); }
    if (lead) {
      rect(c, -14, -13, 5, 13, shade); rect(c, -14, -1, 5, 4, '#cfab82');
      if (looking) { path(c, [[8, -11], [18, -18], [27, -28]], coat, 5); rect(c, 25, -31, 4, 5, '#d9b48c'); }
      else { rect(c, 8, -12, 5, 15, shade); rect(c, 8, 1, 5, 4, '#d3af86'); }
    }
    if (hurt) { rect(c, -2, -31, 9, 3, '#dcdac0'); rect(c, 3, -30, 3, 5, '#b7bca4'); }
    c.restore();
  }
  function chapterEndingPair(c, scene) {
    const x = scene.pair.x, y = scene.pair.y, gait = scene.gait;
    // One composite sprite keeps the supporting arm attached throughout the
    // walk. The bandaged right leg drags while the helper takes shorter steps.
    chapterEndingCivilian(c, x + 21, y + (scene.seated ? 6 : -2), 'injured', gait * .55, false, scene.seated);
    chapterEndingCivilian(c, x - 5, y, 'helper', gait * .7);
    if (!scene.seated) {
      path(c, [[x + 3, y - 20], [x + 13, y - 13], [x + 24, y - 17]], '#a89b73', 5);
      rect(c, x + 20, y - 20, 6, 4, '#d2ad86');
      path(c, [[x + 15, y - 20], [x + 7, y - 26], [x - 8, y - 23]], '#887862', 5);
      rect(c, x - 11, y - 25, 5, 4, '#c5a081');
    } else { path(c, [[x + 3, y - 12], [x + 12, y - 3], [x + 16, y - 5]], '#a1ad80', 4); }
  }
  function chapterEndingLight(c, scene) {
    const warm = Math.min(1, scene.t);
    glow(c, 450, 280, 145 + warm * 50, '#f6c47c20');
    ellipse(c, 458, 318, 82 + warm * 28, 32, '#e3b36b0e');
    if (scene.t < 8.5) return;
    // A distant, sheltered amber slit suggests the lumberyard's signal rather
    // than a new interactable in this room. Three slow pulses are non-flashing.
    const x = 704, y = 39;
    alpha(c, .45, () => { rect(c, x - 18, y - 28, 36, 36, '#14282e'); rect(c, x - 15, y - 25, 30, 3, '#526359'); rect(c, x - 14, y - 22, 28, 22, '#172b31'); rect(c, x - 18, y + 1, 36, 5, '#53645b'); });
    alpha(c, .2 + scene.pulse, () => { glow(c, x, y - 12, 41, '#e0b66b35'); rect(c, x - 3, y - 20, 6, 13, '#e1b673'); rect(c, x - 1, y - 18, 2, 9, '#f7d6a2'); });
  }
  function timberFloor(c, state) {
    floor(c, state);
    const index = num(state.room && state.room.index), rand = seedRandom(hash('timber-floor-' + index));
    rect(c, 28, 28, W - 56, H - 56, '#39443558');
    // The broad worn decking belongs to the walking surface. Only the actual
    // simulation walls and the moving cart are painted as standing obstacles.
    const deck = index === 2 || index === 3 || index === 5;
    if (deck) {
      for (let y = 64, row = 0; y < 554; y += 28, row++) {
        for (let x = row % 2 ? 30 : -64; x < 930; x += 188) {
          rect(c, Math.max(28, x + 2), y, Math.min(184, 930 - Math.max(28, x + 2)), 25, row % 3 ? '#55533e' : '#5c5842');
          rect(c, Math.max(28, x + 4), y + 1, Math.min(179, 928 - Math.max(28, x + 4)), 2, '#7a71504d');
          rect(c, Math.max(28, x + 3), y + 22, Math.min(182, 929 - Math.max(28, x + 3)), 2, '#253b3675');
          for (const dx of [12, 173]) if (x + dx > 29 && x + dx < 929) rect(c, x + dx, y + 5, 2, 2, '#b1a2777a');
        }
      }
    }
    for (let i = 0; i < 85; i++) {
      const x = 48 + rand() * 858, y = 70 + rand() * 474;
      rect(c, x, y, 2 + rand() * 7, 1, i % 3 ? '#b2a16a24' : '#bca3743b');
    }
    for (const y of [90, 504]) {
      path(c, [[72, y], [886, y]], '#222f2b90', 5);
      path(c, [[72, y - 2], [886, y - 2]], '#8f87614d', 1);
      for (let x = 92; x < 878; x += 48) rect(c, x, y - 5, 4, 10, '#6e70539a');
    }
    if (index === 1 || index === 4) {
      for (let x = 138; x < 845; x += 70) {
        rect(c, x, 318, 37, 4, '#a2875859'); rect(c, x + 4, 324, 24, 2, '#c0aa783d');
        path(c, [[x + 18, 340], [x + 26, 348], [x + 18, 356]], '#b6a36d43', 2);
      }
    }
    if (index === 5) {
      for (const x of [453, 507]) {
        rect(c, x - 4, 272, 8, 225, '#182c2b'); rect(c, x - 3, 272, 6, 225, '#85846c');
        rect(c, x - 2, 272, 2, 225, '#c7bc8d');
      }
      for (let y = 278; y < 493; y += 24) { rect(c, 445, y, 70, 7, '#6c5740'); rect(c, 449, y + 1, 62, 2, '#a18b5c'); }
      for (const y of [300, 445]) for (const x of [423, 537]) {
        rect(c, x - 6, y - 12, 12, 24, '#223a32'); rect(c, x - 4, y - 10, 8, 20, '#a49662');
        rect(c, x - 2, y - 8, 4, 16, '#ded0a0');
      }
      path(c, [[480, 490], [480, 540]], '#9a875739', 13);
      // An overhead gantry spans the upper part of the room. Its support feet
      // stay against the room edge, so no decorative post invents cover.
      rect(c, 226, 61, 560, 14, '#152d2d'); rect(c, 229, 61, 554, 5, '#a29568'); rect(c, 232, 66, 548, 7, '#5c6656');
      for (let x = 242; x < 776; x += 27) { path(c, [[x, 72], [x + 15, 85], [x + 27, 72]], '#384d40', 3); rect(c, x + 11, 65, 3, 3, '#c8b67e'); }
      path(c, [[250, 83], [762, 83]], '#c2ad72', 2); path(c, [[250, 87], [762, 87]], '#263a32', 3);
      for (const x of [228, 773]) { rect(c, x - 6, 29, 14, 47, '#3f5142'); rect(c, x - 4, 29, 4, 47, '#b3a16f'); rect(c, x - 9, 30, 21, 6, '#d1bb82'); }
    }
    if (index === 0) {
      path(c, [[95, 304], [384, 304]], '#a29c6b35', 18);
      for (const x of [158, 236, 348]) { rect(c, x, 323, 24, 5, '#b19c6638'); rect(c, x + 4, 330, 15, 2, '#c9b7792a'); }
    }
  }
  function timberWall(c, w) {
    const x = num(w.x), y = num(w.y), width = num(w.w, 32), height = num(w.h, 32);
    if (x <= 28 || y <= 28 || x + width >= W - 28 || y + height >= H - 28) { wall(c, w); return; }
    rect(c, x + 5, y + 7, width, height, '#142922a0');
    rect(c, x, y, width, height, '#3c4030');
    const horizontal = width >= height;
    for (let offset = 2; offset < (horizontal ? height : width) - 2; offset += 15) {
      if (horizontal) {
        rect(c, x + 2, y + offset, width - 4, Math.min(13, height - offset - 2), '#766347');
        rect(c, x + 3, y + offset, width - 6, 3, '#aa8b58'); rect(c, x + 5, y + offset + 5, width - 10, 1, '#c8a97566');
        rect(c, x + 8, y + offset + 9, Math.max(2, width - 24), 1, '#4b4c36');
      } else {
        rect(c, x + offset, y + 2, Math.min(13, width - offset - 2), height - 4, '#766347');
        rect(c, x + offset, y + 3, 3, height - 6, '#aa8b58'); rect(c, x + offset + 5, y + 5, 1, height - 10, '#c8a97566');
      }
    }
    for (const at of [.2, .8]) {
      if (horizontal) { rect(c, x + width * at - 4, y, 8, height, '#465143'); rect(c, x + width * at - 3, y + 1, 6, 3, '#c4b482'); }
      else { rect(c, x, y + height * at - 4, width, 8, '#465143'); rect(c, x + 1, y + height * at - 3, width - 2, 3, '#c4b482'); }
    }
  }
  function timberCart(c, w, state) {
    const x = num(w.x) + num(w.w, 84) / 2, y = num(w.y) + num(w.h, 56) / 2;
    const run = state.chapter, moving = Math.abs(num(run.cart.position) - num(run.cart.target)) > .001;
    // The log load and undercarriage stay aligned to the authoritative wall.
    ellipse(c, x + 4, y + 18, 47, 21, '#0e26256b');
    for (const sx of [-31, 31]) for (const sy of [-18, 18]) {
      rect(c, x + sx - 5, y + sy - 5, 10, 11, '#192b29'); rect(c, x + sx - 3, y + sy - 5, 6, 11, '#a3966e'); rect(c, x + sx - 1, y + sy - 3, 2, 7, '#d9cb9a');
    }
    rect(c, x - 42, y - 25, 84, 49, '#1e342d'); rect(c, x - 39, y - 23, 78, 44, '#64583b');
    for (let i = 0; i < 4; i++) {
      const ly = y - 21 + i * 11;
      rect(c, x - 36, ly, 72, 10, i % 2 ? '#a28350' : '#8a7048'); rect(c, x - 34, ly, 68, 2, '#d0ae70');
      rect(c, x - 30, ly + 5, 38 + i * 4, 1, '#5f573a'); rect(c, x - 12 + i * 5, ly + 3, 18, 1, '#bd9a5e');
      ellipse(c, x + 31, ly + 5, 5, 4, '#c9aa70'); ellipse(c, x + 31, ly + 5, 2, 2, '#8b7448');
    }
    for (const sx of [-23, 20]) { rect(c, x + sx, y - 25, 5, 50, '#4e6350'); rect(c, x + sx + 1, y - 24, 2, 48, '#b5b18a'); rect(c, x + sx, y + 2, 6, 4, '#e6cb8e'); }
    rect(c, x - 43, y + 18, 86, 6, '#64765c'); rect(c, x - 42, y + 18, 84, 2, '#b3b58a');
    path(c, [[x + 42, y], [620, y], [620, 410], [680, 410]], moving ? '#dfc68b' : '#929773', 2);
    if (moving) for (const sx of [-32, 31]) { rect(c, x + sx, y + 26, 3, 4, '#dec48f72'); rect(c, x + sx + 4, y + 28, 2, 2, '#bda66e66'); }
  }
  function timberInteractable(c, item, time, state, localId, still) {
    if (item.kind === 'timber-brake') { storyMechanism(c, item, state, localId); return; }
    if (item.kind === 'chapter-note' || !/^timber-/.test(item.kind || '')) { interactable(c, item, time, state, localId, still); return; }
    const x = num(item.x), y = num(item.y), run = state.chapter, active = item.active !== false && !item.used;
    const p = state.players && state.players[localId], nearby = p && !p.downed && Math.hypot(num(p.x) - x, num(p.y) - y) < 105;
    if (item.kind === 'timber-supplies') { chapterInteractable(c, { ...item, kind: 'chapter-supplies' }, time, state, localId, still); return; }
    if (item.kind === 'timber-worker') {
      if (!run.workerFreed) {
        rect(c, x - 55, y - 24, 108, 52, '#20352d');
        for (let i = 0; i < 4; i++) { rect(c, x - 49 + i * 25, y - 18, 23, 40, '#777053'); rect(c, x - 46 + i * 25, y - 17, 3, 37, '#ad9966'); }
      } else { rect(c, x - 35, y - 15, 74, 43, '#6e75516b'); rect(c, x - 34, y - 14, 72, 3, '#b5b184'); }
      chapterEndingCivilian(c, x + 2, y + 5, 'injured', 0, false, true);
      if (!run.workerFreed) {
        c.save(); c.translate(x, y + 17); c.rotate(-.22); rect(c, -54, -13, 108, 13, '#453f2b'); rect(c, -53, -13, 106, 3, '#b18e58'); rect(c, -52, -8, 102, 2, '#7b6845'); c.restore();
        path(c, [[x + 29, y - 47], [x + 37, y - 38], [x + 32, y - 27]], '#a68a55', 5);
      } else { rect(c, x - 32, y + 6, 15, 19, '#60735d'); rect(c, x - 29, y + 7, 9, 3, '#d7d2ab'); rect(c, x - 25, y + 12, 3, 10, '#dcd6ab'); rect(c, x - 28, y + 16, 9, 3, '#dcd6ab'); }
    } else if (item.kind === 'timber-winch') {
      shadow(c, x, y, 29, .34); rect(c, x - 29, y + 3, 58, 18, '#344936'); rect(c, x - 26, y + 1, 52, 7, '#9a8c5d');
      rect(c, x - 9, y - 33, 18, 41, '#51634c'); rect(c, x - 7, y - 33, 4, 37, '#c1ad75');
      c.save(); c.translate(x, y - 23); c.rotate((num(run.cart.position) - .5) * Math.PI);
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) path(c, [[0, 0], [Math.cos(a) * 20, Math.sin(a) * 20]], '#c0a468', 4);
      c.strokeStyle = '#c7ad75'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 20, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#f1d5a0'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, 20, Math.PI, Math.PI * 1.7); c.stroke();
      rect(c, -4, -4, 8, 8, '#f0cf88'); c.restore();
      rect(c, x + 24, y - 31, 8, 38, '#354b3b'); rect(c, x + 25, y - 30, 6, 34, '#9f9c6d');
      const targetY = y - 23 + num(run.cart.position) * 18; rect(c, x + 25, targetY, 7, 5, '#ead09a');
    } else if (item.kind === 'timber-extraction') {
      const ready = !!(run.workerFreed && run.bossDefeated);
      shadow(c, x, y, 26, .3); rect(c, x - 23, y + 3, 46, 10, '#566246'); rect(c, x - 26, y - 1, 52, 5, '#b5a16a');
      rect(c, x - 4, y - 50, 8, 50, '#7c6c46'); rect(c, x - 3, y - 50, 3, 48, '#d5b778');
      c.fillStyle = ready ? '#c4bf7f' : '#7d8a61'; c.beginPath(); c.moveTo(x + 4, y - 51); c.lineTo(x + 41, y - 40); c.lineTo(x + 4, y - 28); c.closePath(); c.fill();
      lantern(c, x - 1, y - 20, still ? 0 : time, ready ? .9 : .65);
      if (state.status === 'won' && run.evacuated) {
        chapterEndingCivilian(c, x + 62, y + 28, 'injured', 0, false, true);
        chapterEndingCivilian(c, x + 35, y + 23, 'helper', 0, true);
      }
    }
    if (nearby && active) label(c, 'E · ' + (item.label || '互动'), x, y + (item.kind === 'timber-worker' ? 48 : 52), '#e6d29a', 10);
  }
  function timberGuard(c, e, time, pose) {
    if (!e || e.hp <= 0) return;
    const x = num(e.x), y = num(e.y), r = num(e.r, 16); pose = pose || enemyPose(e);
    shadow(c, x, y, r, .4);
    if (e.elite) { glow(c, x, y - 12, 45, '#d6b2711f'); ellipse(c, x, y + 7, r + 6, (r + 6) * .45, '#d6b27116'); }
    if (num(e.windup) > 0 && !e.rhythm && e.kind === 'shooter') {
      const angle = Math.atan2(num(e.aimY, y) - y, num(e.aimX, x + 1) - x);
      path(c, [[x, y], [x + Math.cos(angle) * 500, y + Math.sin(angle) * 500]], '#d0876a22', 9);
      c.setLineDash([7, 5]); path(c, [[x, y], [x + Math.cos(angle) * 500, y + Math.sin(angle) * 500]], '#eea17b9c', 2); c.setLineDash([]);
    }
    c.save(); c.translate(Math.round(x), Math.round(y)); c.translate(0, pose.bob); c.rotate(pose.tilt); c.transform(1, 0, pose.turn, 1, 0, 0);
    chapterConstruct(c, e, time, pose.step, pose); c.restore();
    if (num(e.weakTime) > 0) { glow(c, x, y - 9, 28, '#edc17a28'); path(c, [[x - 13, y - 15], [x - 17, y - 15], [x - 17, y - 4], [x - 13, y - 4]], '#f5d99c', 2); path(c, [[x + 13, y - 15], [x + 17, y - 15], [x + 17, y - 4], [x + 13, y - 4]], '#f5d99c', 2); }
    if (e.hp < e.maxHp || e.elite) bar(c, x, y - (e.elite ? 51 : 36), e.elite ? 43 : 25, num(e.hp) / Math.max(1, num(e.maxHp, 1)), e.elite ? '#e2bb70' : '#d08d6f', e.elite ? 4 : 3);
    if (num(e.posture) > 0) bar(c, x, y - (e.elite ? 44 : 30), e.elite ? 43 : 25, num(e.posture) / Math.max(1, num(e.maxPosture, 1)), '#d99c69', 3);
    if (e.elite) { const cy = y - 64; path(c, [[x - 8, cy - 4], [x - 6, cy + 2], [x + 6, cy + 2], [x + 8, cy - 4], [x + 3, cy - 1], [x, cy - 7], [x - 3, cy - 1], [x - 8, cy - 4]], '#d8ba75', 2); }
    label(c, e.name || '木场守卫', x, y - (e.elite ? 79 : e.kind === 'charger' ? 40 : 50), '#d6bd86', 8);
  }
  function timberBoss(c, e, state, events, still) {
    if (!e || e.hp <= 0) return;
    const x = num(e.x), y = num(e.y), rhythm = e.rhythm, jammed = num(e.stagger) > 0;
    const angle = rhythm ? num(rhythm.angle) : num(e.facing), windup = rhythm && rhythm.phase === 'windup';
    const progress = windup ? Math.max(0, Math.min(1, 1 - num(rhythm.remaining) / Math.max(.01, num(rhythm.duration, 1)))) : 0;
    shadow(c, x, y + 3, 43, .38);
    // Paired bogies grip the overhead rail; the suspended copper motor and
    // clamp remain centred on the engine's actual circular body footprint.
    for (const sx of [-25, 25]) { rect(c, x + sx - 9, 73, 18, 19, '#1b302d'); rect(c, x + sx - 7, 74, 14, 7, '#b4aa7b'); rect(c, x + sx - 4, 77, 8, 3, '#ece0aa'); }
    path(c, [[x - 25, 92], [x - 19, y - 35]], '#8a9272', 5); path(c, [[x + 25, 92], [x + 19, y - 35]], '#8a9272', 5);
    rect(c, x - 35, y - 43, 70, 48, '#1b302e'); rect(c, x - 32, y - 41, 64, 44, '#726346');
    rect(c, x - 31, y - 40, 62, 6, '#c2a56b'); rect(c, x - 28, y - 31, 56, 29, '#4b6152');
    rect(c, x - 25, y - 30, 7, 29, '#94a179'); rect(c, x + 18, y - 30, 7, 29, '#2f4b42');
    for (const sx of [-27, 25]) for (const sy of [-35, -4]) { rect(c, x + sx, y + sy, 3, 3, '#e1c98d'); }
    const axle = num(e.weakTime) > 0;
    ellipse(c, x, y - 17, 16, 16, axle ? '#d8b971' : '#85764d'); ellipse(c, x, y - 17, 12, 12, '#233d34');
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + (jammed ? -.12 : still ? 0 : num(state.time) * .8);
      path(c, [[x + Math.cos(a) * 5, y - 17 + Math.sin(a) * 5], [x + Math.cos(a) * 12, y - 17 + Math.sin(a) * 12]], axle ? '#ffe3a4' : '#b4a479', 3);
    }
    rect(c, x - 4, y - 21, 8, 8, axle ? '#fff0b9' : '#d1bb79');
    rect(c, x - 19, y + 2, 38, 11, '#3c5041'); rect(c, x - 18, y + 2, 36, 3, '#a59968');
    c.save(); c.translate(x, y + 5); c.rotate(angle);
    const extension = jammed ? 4 : windup ? 9 + progress * 17 : 17;
    for (const sy of [-16, 16]) { path(c, [[10, sy], [26 + extension, sy * .7]], '#3a4d3f', 9); path(c, [[11, sy - 2], [26 + extension, sy * .7 - 2]], '#b8a06b', 4); }
    if (!values(state.bullets).some(b => b.hook && !b.dead && b.owner === e.id)) {
      path(c, [[26 + extension, -12], [40 + extension, -14], [48 + extension, -3], [44 + extension, 12], [33 + extension, 17], [25 + extension, 10]], '#243d32', 9);
      path(c, [[26 + extension, -12], [40 + extension, -14], [48 + extension, -3], [44 + extension, 12], [33 + extension, 17], [25 + extension, 10]], '#cfb97d', 5);
    }
    c.restore();
    if (jammed) {
      path(c, [[x - 25, 91], [x - 31, y - 12], [x - 10, y + 24], [x + 17, y + 27]], '#aaa77c', 3);
      if (axle) { glow(c, x, y - 17, 53, '#eccc7638'); label(c, '卷扬轴暴露', x, y + 65, '#e4d49e', 9); }
    }
    const impact = events.find(({ event, age }) => event.enemyId === e.id && age < .12 && ['enemy-hit', 'weakpoint-hit'].includes(event.type));
    if (impact) alpha(c, Math.max(0, .18 - impact.age), () => ellipse(c, x, y - 15, 30, 24, '#fff0ba'));
    bar(c, x, y - 64, 76, num(e.hp) / Math.max(1, num(e.maxHp, 1)), '#d5b570', 5);
    if (num(e.posture) > 0) bar(c, x, y - 55, 76, num(e.posture) / Math.max(1, num(e.maxPosture, 1)), '#e2a276', 3);
    label(c, '吊木守卫', x, y - 79, '#e5d29e', 10);
  }
  function timberMap(c, state) {
    const rooms = values(state.rooms), run = state.chapter, current = state.room.index;
    const left = 776, top = 18, width = 166, height = 140;
    c.save(); rect(c, left, top, width, height, '#132a24eb'); c.strokeStyle = '#a8986780'; c.lineWidth = 1; c.strokeRect(left + .5, top + .5, width - 1, height - 1);
    label(c, '第二节 · 木场求援', left + 10, top + 14, '#ddc58e', 9, 'left');
    const points = new Map(rooms.map(room => [room.index, { x: left + 26 + num(room.gx) * 35, y: top + 57 + num(room.gy) * 32 }]));
    for (const room of rooms) for (const next of values(room.neighbors)) {
      if (next <= room.index || !points.has(next)) continue;
      const a = points.get(room.index), b = points.get(next), shortcut = [room.index, next].includes(2) && [room.index, next].includes(3), blocked = shortcut && !run.shortcutOpen;
      if (blocked) c.setLineDash([3, 4]); path(c, [[a.x, a.y], [b.x, b.y]], blocked ? '#8a6e4d72' : '#8a9b7988', 2); c.setLineDash([]);
    }
    for (const room of rooms) {
      const point = points.get(room.index), active = current === room.index, size = active ? 12 : 9;
      rect(c, point.x - size / 2 - 2, point.y - size / 2 - 2, size + 4, size + 4, '#172e25');
      rect(c, point.x - size / 2, point.y - size / 2, size, size, active ? '#e8d7a0' : room.visited ? '#8c9774' : '#405947');
      if (room.index === 3) { rect(c, point.x - 1, point.y - 3, 3, 7, run.workerFreed ? '#c9dfa8' : '#caac78'); rect(c, point.x - 3, point.y - 1, 7, 3, run.workerFreed ? '#c9dfa8' : '#caac78'); }
      if (room.index === 4 && room.visited && typeof run.brakeSet === 'boolean') {
        path(c, [[point.x - 4, point.y + 3], [point.x - 1, point.y - 3], [point.x + 3, point.y - 3]], run.brakeSet ? '#b9d5a3' : '#d0aa74', 2);
      }
      if (room.index === 5) path(c, [[point.x - 3, point.y - 3], [point.x + 3, point.y - 3], [point.x + 3, point.y + 2], [point.x, point.y + 4], [point.x - 3, point.y + 2]], run.bossDefeated ? '#c9dfa8' : '#d5b276', 1.5);
    }
    mapTeammates(c, state, points);
    const objective = run.evacuated ? '工人已接应' : run.bossDefeated ? '回信号岗接应' :
      run.workerFreed ? run.brakeSet === false ? '落下吊机的保险卡' : '出库口有吊装守卫' : run.cart.position >= .999 ? '侧门已打开' : '寻找绞盘，移开木车';
    label(c, objective, left + 10, top + height - 30, '#d2c08e', 8, 'left');
    label(c, `线索 ${values(run.clues).length} / 2`, left + 10, top + height - 13, '#aab89c', 8, 'left');
    label(c, `${rooms.filter(r => r.visited).length} / ${rooms.length}`, left + width - 10, top + height - 13, '#9aa98c', 8, 'right'); c.restore();
  }
  function timberCampVisitor(c) {
    chapterEndingCivilian(c, 843, 453, 'helper', 0, true);
    rect(c, 862, 451, 38, 6, '#ad9660'); rect(c, 865, 457, 5, 18, '#5c5c3e'); rect(c, 892, 457, 5, 18, '#5c5c3e');
    rect(c, 865, 448, 30, 3, '#e0c082'); path(c, [[871, 442], [884, 448]], '#c2c7a5', 3); rect(c, 868, 440, 6, 4, '#e4d5a4');
  }
  function openWorld(c, view) {
    c.save();
    c.imageSmoothingEnabled = false;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    if (view && view.w > 0 && view.h > 0) {
      const sx = c.canvas.width / view.w, sy = c.canvas.height / view.h;
      c.setTransform(sx, 0, 0, sy, -view.x * sx, -view.y * sy);
    }
  }
  function resetHudTransform(c, view) {
    if (!view || !(view.w > 0) || !(view.h > 0)) {
      const sx = c.canvas.width / W, sy = c.canvas.height / H;
      if (Math.abs(sx - 1) > 0.01 || Math.abs(sy - 1) > 0.01) c.setTransform(sx, 0, 0, sy, 0, 0);
      return;
    }
    // The bitmap can be a device-pixel multiple of the camera. HUD anchors stay
    // in camera pixels, so the same scale keeps text the same size on screen.
    c.setTransform(c.canvas.width / view.w, 0, 0, c.canvas.height / view.h, 0, 0);
  }
  function wallKey(w) {
    return [Math.round(num(w.x)), Math.round(num(w.y)), Math.round(num(w.w ?? w.width, 32)), Math.round(num(w.h ?? w.height, 32)), w.routeGap ? 1 : 0, w.routeCar ? 1 : 0, w.corePillar ? 1 : 0, w.routeWall ? 1 : 0, w.id || ''].join(',');
  }
  function paintWalls(c, walls, openingId) {
    const list = values(walls);
    const parts = ['w', openingId || ''];
    for (let i = 0; i < list.length; i += 1) if (!list[i] || !list[i].timberCart) parts.push(wallKey(list[i]));
    const sprite = remember(layerCache, parts.join('|'), 24, () => {
      const surface = scratchCanvas(W, H);
      const g = surface.getContext('2d');
      for (let i = 0; i < list.length; i += 1) {
        if (!list[i] || list[i].timberCart) continue;
        wall(g, list[i], !!(openingId && list[i].id === openingId));
      }
      return surface;
    });
    c.drawImage(sprite, 0, 0);
  }
  function paintTimberWalls(c, walls) {
    const list = values(walls).filter(w => w && !w.timberCart);
    const sprite = remember(layerCache, 't|' + list.map(wallKey).join('|'), 24, () => {
      const surface = scratchCanvas(W, H);
      const g = surface.getContext('2d');
      list.forEach(w => timberWall(g, w));
      return surface;
    });
    c.drawImage(sprite, 0, 0);
  }
  function paintProp(c, p, time) {
    const kind = p.kind || p.type || 'crate';
    const busy = p.thrown || p.carriedBy || p.lit || num(p.fuse) > 0 || kind === 'core' || kind === 'relic' || kind === 'loot' || kind === 'gem' || (num(p.hp) > 0 && num(p.maxHp) > num(p.hp));
    if (busy || p.eventSeal) { prop(c, p, time); return; }
    const radius = Math.max(16, num(p.r, 16));
    const size = Math.ceil(radius * 2 + 48);
    const key = ['p', kind, p.charges === 0 ? 0 : 1, Math.round(radius), size].join(':');
    const sprite = remember(propCache, key, 32, () => {
      const surface = scratchCanvas(size, size);
      prop(surface.getContext('2d'), Object.assign({}, p, { x: size / 2, y: size / 2 + 8 }), 0);
      return surface;
    });
    c.drawImage(sprite, Math.round(num(p.x) - size / 2), Math.round(num(p.y) - size / 2 - 8));
  }
  function paintAnchored(c, scale, x, y, fn) {
    if (!(scale > 1.02)) { fn(); return; }
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.translate(-x, -y);
    fn();
    c.restore();
  }
  // Handheld play can pass mapScale plus a top-right anchor. Desktop keeps the
  // existing uiScale anchor so keyboard play is unchanged.
  function paintCornerMap(c, state, options, drawMap) {
    if (!options || !Number.isFinite(options.mapScale)) {
      paintAnchored(c, num(options && options.uiScale, 1), 942, 18, () => drawMap(c, state));
      return;
    }
    const scale = Math.max(.45, Math.min(1.45, num(options.mapScale, 1)));
    const ax = num(options.mapAnchorX, 942), ay = num(options.mapAnchorY, 18);
    c.save();
    c.translate(ax, ay);
    c.scale(scale, scale);
    c.translate(-942, -18);
    drawMap(c, state);
    c.restore();
  }
  function paintTopStatus(c, state, options) {
    const ui = num(options && options.uiScale, 1);
    if (!(ui > 1.02)) { practiceStatus(c, state); huntStatus(c, state); return; }
    const scale = Math.min(ui, 1.35);
    c.save();
    c.translate(12, 148);
    c.scale(scale, scale);
    c.translate(-(W / 2 - 136), -18);
    practiceStatus(c, state);
    huntStatus(c, state);
    c.restore();
  }
  function timberDraw(c, state, options = {}) {
    if (!c) return;
    const localId = options.localId || 'p1', time = num(state.time) * 1000, still = !!(options.paused || options.reducedMotion);
    const events = combatEvents(state), motion = state.status === 'playing' ? combatMotion(events, still) : { x: 0, y: 0, flash: 0 };
    const poses = enemyMotionFrame(c, state, options);
    openWorld(c, options.view); rect(c, 0, 0, W, H, '#23382e'); c.save(); c.translate(motion.x, motion.y);
    timberFloor(c, state); lanternAuras(c, state);
    paintTimberWalls(c, state.walls);
    values(state.doors).forEach(d => door(c, d, time)); values(state.portals).forEach(p => portal(c, p, time)); values(state.portals).forEach(p => portalDestination(c, p, state, localId));
    values(state.fountains).forEach(f => fountain(c, f, time)); values(state.fires).forEach(f => fire(c, f, time)); values(state.pickups).forEach(p => pickup(c, p, time));
    for (const [x, y] of [[77, 53], [883, 53], [77, 553], [883, 553]]) lantern(c, x, y, still ? 0 : time, .85);
    values(state.companions).forEach(fox => foxCompanion(c, fox, time, state, localId, still));
    values(state.enemies).forEach(e => rhythmArea(c, e, state, localId));
    hookTethers(c, state);
    const sprites = [
      ...values(state.decoys).filter(d => d.kind !== 'echo-lamp').map(d => ({ y: num(d.y), draw: () => decoy(c, d, time) })),
      ...values(state.props).filter(p => !p.carriedBy && !p.destroyed && (p.hp == null || p.hp > 0)).map(p => ({ y: p.y, draw: () => paintProp(c, p, time) })),
      ...values(state.walls).filter(w => w.timberCart).map(w => ({ y: num(w.y) + num(w.h) / 2, draw: () => timberCart(c, w, state) })),
      ...values(state.interactables).map(item => ({ y: item.y, draw: () => timberInteractable(c, item, time, state, localId, still) })),
      ...values(state.enemies).map(e => ({ y: e.y, draw: () => e.timber ? timberBoss(c, e, state, events, still) : timberGuard(c, e, time, poses.get(e.id)) })),
      ...roomPlayers(state).map(p => ({ y: p.y, draw: () => player(c, p, time, localId, state, still) }))
    ];
    sprites.sort((a, b) => num(a.y) - num(b.y)).forEach(s => s.draw());
    values(state.bullets).forEach(b => bullet(c, b, state));
    if (state.status === 'playing') {
      values(state.particles).forEach(p => particle(c, p, time)); combatEffects(c, events, state, still);
      if (options.weaponCue?.type !== 'echo') aimReticle(c, state.players && state.players[localId], time);
      paintWeaponCue(c, options.weaponCue);
    }
    ambient(c, state, time);
    roomEchoLamps(c, state, time, still); c.restore();
    if (motion.flash > 0) alpha(c, motion.flash, () => rect(c, 0, 0, W, H, '#fff0c4'));
    if (motion.hurt > 0) alpha(c, motion.hurt, () => { rect(c, 0, 0, W, 16, '#c45a48'); rect(c, 0, H - 16, W, 16, '#c45a48'); rect(c, 0, 0, 14, H, '#c45a48'); rect(c, W - 14, 0, 14, H, '#c45a48'); });
    resetHudTransform(c, options.view);
    paintCornerMap(c, state, options, timberMap); c.restore();
  }
  function draw(c, state, options = {}) {
    if (state && state.mode === 'chapter' && state.chapter && state.chapter.id === 'chapter1_2') { timberDraw(c, state, options); return; }
    if (!c || !state) { if (c) preview(c); return; }
    const time = num(options.now, performance.now()), localId = options.localId || 'p1';
    const ending = chapterEndingScene(state, options);
    const coreRoom = chapterCoreRoom(state), rail = railChapter(state), route = routeChapter(state), train = trainChapter(state);
    readableScale = Number.isFinite(options.labelScale) ? Math.max(1, Math.min(1.85, options.labelScale)) : 1;
    const trainEndingAge = options.reducedMotion ? 7 : Math.max(0, Math.min(7, num(options.chapterEndingAge, 7)));
    const tao = train && state.room.index === 7 && state.chapter.ending?.lampLit ? trainGarageTao(trainEndingAge) : null;
    const still=!!(options.paused||options.reducedMotion),events = combatEvents(state), motion = ending ? { x: 0, y: 0, flash: 0 } : combatMotion(events, still, coreRoom, route);
    const enemyPoses = enemyMotionFrame(c, state, options), enemyTime = num(state.time) * 1000;
    const enemies = values(state.enemies);
    const viewTop = num(options.view?.y), viewBottom = viewTop + num(options.view?.h, H);
    const local = state.players?.[localId];
    const storyDraw = state.status === 'playing' && typeof AdventureStoryDraw !== 'undefined' ? AdventureStoryDraw : null;
    if (storyDraw && storyDraw.setReadableScale) storyDraw.setReadableScale(readableScale);
    const storyTells = storyDraw ? enemies.filter(e => storyDraw.owns(e.kind) && storyDraw.activeTell(e)) : [];
    const engine = globalThis.AdventureEngine;
    const dispatch = engine?.dispatchView?.(state);
    const opening = engine?.chapterOpeningView?.(state);
    const washValve = opening?.wash && values(state.interactables).find(item => item.kind === 'chapter-wash');
    const inspection = engine?.storyInspection?.(state);
    const worker = inspection && inspectionPose(inspection, num(state.time), options.reducedMotion);
    const dark = state.room?.dark || darkExpedition(state, dispatch);
    const paintStoryTells = () => storyTells.forEach(e => storyDraw.telegraph(c, e, enemyTime, local, still, dark));
    const intercepting = state.status === 'playing' && coreRoom && enemies.find(e =>
      e.kind === 'boss' && !e.timber && e.hp > 0 && !e.dead && !e.rhythm && !e.stagger && e.intercept?.remaining > 0 &&
      Number.isFinite(e.intercept.x) && Number.isFinite(e.intercept.y));
    openWorld(c, options.view);
    rect(c,0,0,W,H,'#142a28'); c.save(); c.translate(motion.x,motion.y);
    floor(c, state);
    chapterFloor(c, state, time, still, trainEndingAge);
    if (washValve) openingWash(c, opening.wash, washValve, enemyTime, still);
    if (inspection) inspectionFloor(c, inspection, worker, enemies.find(e => e.kind === 'surveyor' && e.hp > 0));
    expeditionFloor(c, state, time, still, dispatch);
    rescueFloor(c, state, time, still, local);
    lanternAuras(c, state);
    // Canal collision strips describe the gap in the floor, not upright walls.
    const westExposed = coreRoom && enemies.some(e => e.kind === 'boss' && !e.timber && e.coreExposed === true);
    paintWalls(c, storyCanal(state) ? values(state.walls).filter(w => !/^story-canal-/.test(w.id || '')) : state.walls, westExposed ? 'core-pillar-west' : '');
    if (coreRoom && !westExposed && events.some(({ event, age }) => event.type === 'weakpoint-open' && event.source === 'counter' && age < .45)) {
      const px = 637, py = 420;
      for (const [dx, dy] of [[-8, -6], [6, -2], [0, 8]]) rect(c, px + dx, py + dy, 3, 3, '#f4efe2');
      label(c, '碰响', px, py - 18, '#efe6cf', 12);
    }
    revisionCues(c, state, enemyTime, still);
    if (ending) chapterEndingLight(c, ending);
    breachScene(c,state,time,localId,still);
    values(state.doors).forEach(d => door(c, d, time));
    values(state.portals).forEach(p => portal(c, p, time));
    values(state.portals).forEach(p => portalDestination(c, p, state, localId));
    huntTracks(c,state);
    values(state.switches).forEach(s => pressureSwitch(c, s, time));
    values(state.fountains).forEach(f => fountain(c, f, time));
    values(state.fires).forEach(f => fire(c, f, time));
    values(state.pickups).forEach(p => pickup(c, p, time));
    const torchList = values(state.torches || state.lanterns);
    if (torchList.length) torchList.forEach(t => lantern(c, t.x, t.y, time));
    else { lantern(c, 77, 53, time); lantern(c, W - 77, 53, time); lantern(c, 77, H - 47, time); lantern(c, W - 77, H - 47, time); }
    // Small friendly bodies stay below both danger footprints and all actors.
    // Their position belongs to the engine; the renderer adds only a tiny hop.
    values(state.companions).forEach(fox=>foxCompanion(c,fox,time,state,localId,still));
    if (intercepting) interceptLanding(c, intercepting.intercept);
    enemies.forEach(e => rhythmArea(c, e, state, localId, viewTop, dark));
    if (!dark) paintStoryTells();
    hookTethers(c, state);
    // All sprites share a ground plane, so passing behind a crate feels natural.
    const sprites = [
      ...values(state.decoys).filter(d => d.kind !== 'echo-lamp').map(d => ({ y: num(d.y)-.25, draw: () => decoy(c, d, time) })),
      ...(opening?.signal ? [{ y: opening.signal.y, draw: () => openingSignal(c, opening.signal, still) }] : []),
      ...(worker ? [{ y: worker.y, draw: () => inspectionWorker(c, inspection, worker) }] : []),
      ...(route && state.room.index === 0 ? [{ y: 255, draw: () => railInteractable(c,
        { kind: 'rail-car', x: 705, y: 255, active: false, used: true }, enemyTime, state, localId, still) }] : []),
      ...(train && state.chapter.cart?.roomIndex === state.room.index ? [{ y: num(state.chapter.cart.y) + 9,
        draw: () => trainCar(c, state, enemyTime, localId, still, viewTop) }] : []),
      ...(storyCartChapter(state) && state.chapter.cartRoom === state.room.index ? [{ y: 309,
        draw: () => storyCart(c, state, still, viewTop) }] : []),
      ...(state.mode === 'rescue' && state.rescue?.room === state.room.index ? [{
        y: state.rescue.y, draw: () => rescueSurvivor(c, state, local, enemyTime, still, viewTop)
      }] : []),
      ...(tao ? [{ y: tao.y, draw: () => chapterEndingCivilian(c, tao.x, tao.y, 'helper', tao.gait) }] : []),
      ...values(state.props).filter(p => !p.carriedBy && !p.destroyed && (p.hp == null || p.hp > 0) && (p.kind !== 'core' || !state.relay || !state.relay.delivered && state.relay.coreRoom === (state.room && state.room.index))).map(p => ({
        y: storyFloatingBox(p, state) ? p.y - 40 : p.y,
        draw: () => storyFloatingBox(p, state) ? storyFloat(c, p, state, time, still) : paintProp(c, p, time)
      })),
      ...values(state.interactables).map(item => ({ y: item.y, draw: () => item === washValve ?
        openingValve(c, item, opening.wash, local) : interactable(c, item, time, state, localId, still, dispatch) })),
      ...enemies.map(e => ({ y: e.y, draw: () => {
        const pose = enemyPoses.get(e.id);
        if (train && e.trainReturner === true) trainReturner(c, e, pose, viewTop, still);
        else if (rail && e.railGuard === true) railGuard(c, e, state, pose, viewTop, still);
        else enemy(c, e, enemyTime, events, still, state.mode === 'chapter', state.mode === 'random', pose, coreRoom, viewTop, rail || train);
      } })),
      ...((rail || route || train || storyChapter(state)) && railAllyInRoom(state) ? [{
        y: state.railAlly.y, draw: () => railAlly(c, state.railAlly, enemyTime, still, viewTop, viewBottom, local)
      }] : []),
      ...roomPlayers(state).map(p => ({ y: p.y, draw: () => player(c, p, time, localId, state, still) })),
      ...(ending ? [
        { y: ending.lead.y, draw: () => chapterEndingCivilian(c, ending.lead.x, ending.lead.y, 'lead', ending.gait, ending.looking) },
        { y: ending.pair.y + 6, draw: () => chapterEndingPair(c, ending) },
        { y: ending.elder.y, draw: () => chapterEndingCivilian(c, ending.elder.x, ending.elder.y, 'elder', 0, true) }
      ] : [])
    ];
    sprites.sort((a,b) => num(a.y) - num(b.y)).forEach(s => s.draw());
    if ((rail || route) && state.status === 'playing') {
      roomPlayers(state).forEach(actor => railShockStatus(c, actor, enemyTime, still, viewTop, viewBottom));
      if (railAllyInRoom(state)) railShockStatus(c, state.railAlly, enemyTime, still, viewTop, viewBottom);
    }
    if (intercepting) interceptBadge(c, intercepting, viewTop);
    values(state.bullets).forEach(b => bullet(c, b, state));
    if (ending) { if (ending.t < .8) alpha(c, 1 - ending.t / .8, () => values(state.particles).forEach(p => particle(c, p, time))); }
    else values(state.particles).forEach(p => particle(c, p, time));
    if (!ending) combatEffects(c, events, state, still);
    if (!ending && !(rail && local?.railStun > 0)) {
      if (options.weaponCue?.type !== 'echo') aimReticle(c, local, time);
      paintWeaponCue(c, options.weaponCue);
    }
    if (values(state.runBuffs).includes('windfeather')) {
      values(state.enemies).forEach(enemy => {
        if (enemy.storyRole === 'listen' && num(enemy.hp) > 0) ellipse(c, num(enemy.x), num(enemy.y), 42, 20, '#9fd7ff24');
      });
    }
    ambient(c, state, time);
    storyDarkness(c, state, dispatch);
    dispatchVentCue(c, dispatch, enemyTime, still);
    // A false lamp remains visible without punching a light hole in the fog.
    roomEchoLamps(c, state, enemyTime, still);
    // Telegraphs remain legible when a fog or lantern mask hides the attacker.
    if (dark) paintStoryTells();
    if (state.mode === 'random' && state.room && state.room.mood === 'pulse') {
      alpha(c, (Math.sin(time * .008) + 1) * .06, () => rect(c, 0, 0, W, H, '#ff8a4a'));
    }
    if (state.mode === 'random' && state.room && state.room.mood === 'flood') rect(c, 28, 430, W - 56, 120, '#1c6e8a33');
    c.restore();
    if (motion.flash > 0) alpha(c,motion.flash,()=>rect(c,0,0,W,H,'#fff0c4'));
    if (motion.hurt > 0) alpha(c, motion.hurt, () => { rect(c, 0, 0, W, 16, '#c45a48'); rect(c, 0, H - 16, W, 16, '#c45a48'); rect(c, 0, 0, 14, H, '#c45a48'); rect(c, W - 14, 0, 14, H, '#c45a48'); });
    resetHudTransform(c, options.view);
    openingSignalCue(c, opening?.signal, options.view, still);
    if (storyDraw && storyTells.length) storyDraw.offscreenWarning(c, storyTells, local, options.view);
    paintTopStatus(c, state, options);
    paintCornerMap(c, state, options, minimap);
    c.restore();
  }

  function previewAtmosphere(c, time) {
    // Title-menu atmosphere stays in the courtyard on the right. Slow, faint
    // specks do not drift through the navigation or resemble combat bullets.
    for (let i = 0; i < 12; i++) {
      const x = 574 + (i * 61.7) % 314 + Math.sin(time * .00012 + i * 1.7) * 8;
      const y = 89 + ((i * 43.3 + 371 - time * .0018) % 371 + 371) % 371;
      alpha(c, .10 + (1 + Math.sin(time * .0004 + i)) * .045,
        () => rect(c, x, y, 1, 1, '#d8c795'));
    }
    // Each ember fades out before returning to the hearth. A low-opacity wisp
    // and steady warm pool connect the flame to the quiet courtyard around it.
    glow(c, 703, 369, 108 + Math.sin(time * .0007) * 2, '#eda45112');
    for (let i = 0; i < 5; i++) {
      const phase = ((time * (.00011 + i * .000006) + i * .21) % 1 + 1) % 1;
      const x = 703 + Math.sin(phase * 5 + i * 2.1) * (7 + phase * 12);
      const y = 365 - phase * 105;
      alpha(c, Math.sin(phase * Math.PI) * .46,
        () => rect(c, x, y, i % 2 ? 1 : 2, 2, '#efbe78'));
    }
    for (let i = 0; i < 2; i++) {
      const phase = ((time * .00007 + i * .5) % 1 + 1) % 1;
      alpha(c, Math.sin(phase * Math.PI) * .034,
        () => ellipse(c, 705 + Math.sin(phase * 3 + i) * 11, 346 - phase * 66, 10 + phase * 12, 6 + phase * 10, '#b8b19a'));
    }
    paintVignette(c, 'vignette:preview', '#071a2300', '#071a2315', '#071a2399');
  }

  function preview(c, profile = {}) {
    enemyMotionCache.delete(c);
    if (!c) return;
    // Callers explicitly supply animation time. Older calls are deterministic,
    // while reduced motion keeps the complete lit scene without moving specks.
    const time = profile.reducedMotion ? 0 : Math.max(0, num(profile.now)) * .68;
    c.save(); c.imageSmoothingEnabled = false;
    if (!floorCache.has('camp-preview')) floorCache.set('camp-preview', makeFloor('camp-preview', 'camp'));
    c.drawImage(floorCache.get('camp-preview'), 0, 0);
    // The camp is a title backdrop: soften the tile pattern so the fire,
    // adventurers and account entrance each keep a clear visual place.
    rect(c, 0, 0, W, H, '#10202791');
    // A camp tucked into the open courtyard, visible to the right of the title.
    c.save(); c.globalAlpha *= .62;
    wall(c, { x: 0, y: 0, w: 960, h: 32 }); wall(c, { x: 0, y: 0, w: 31, h: 600 }); wall(c, { x: 929, y: 0, w: 31, h: 600 }); wall(c, { x: 0, y: 568, w: 960, h: 32 });
    wall(c, { x: 652, y: 47, w: 237, h: 34 });
    wall(c, { x: 653, y: 48, w: 34, h: 145 }); wall(c, { x: 855, y: 48, w: 34, h: 145 });
    // The sleeping doorway: an original arched ruin built from blocky stones.
    rect(c, 712, 68, 117, 122, '#10282a'); rect(c, 725, 81, 91, 109, '#192f2d');
    rect(c, 707, 102, 18, 89, '#5c755e'); rect(c, 816, 102, 18, 89, '#49644e');
    rect(c, 721, 81, 19, 30, '#718566'); rect(c, 801, 81, 19, 30, '#637d5b'); rect(c, 737, 66, 65, 24, '#6b825e');
    rect(c, 749, 61, 42, 12, '#84966c'); rect(c, 750, 89, 40, 3, '#3d5d46');
    crystal(c, 770, 116, 1.1, '#b3c08a');
    rect(c, 729, 170, 83, 10, '#2a4438'); rect(c, 718, 181, 106, 9, '#5b7052'); rect(c, 708, 191, 126, 9, '#465d45');
    for (let i = 0; i < 4; i++) { grass(c, 652 + i * 10, 89 + (i % 2) * 4, '#8fa15f'); grass(c, 864 + i * 6, 98 + (i % 2) * 5, '#708c52'); }
    lantern(c, 682, 116, time, 1.1); lantern(c, 860, 116, time, 1.1);
    c.restore();
    // Faded path from the campfire to the old gate.
    for (let i = 0; i < 6; i++) { const x = 736 + Math.sin(i * .8) * 14, y = 225 + i * 42; rect(c, x, y, 35, 23, '#50614444'); rect(c, x + 2, y + 2, 30, 1, '#75825a33'); }
    // A bedroll and one supply crate frame the quiet camp rather than a row
    // of interactive-looking objects competing with the menu.
    c.save(); c.globalAlpha *= .62;
    shadow(c, 854, 331, 31); rect(c, 831, 307, 42, 38, '#1a302c'); rect(c, 834, 309, 36, 33, '#697858'); rect(c, 835, 311, 34, 7, '#a5aa79'); rect(c, 836, 320, 4, 20, '#859165'); rect(c, 867, 320, 3, 20, '#425e47'); rect(c, 843, 312, 16, 4, '#bec096');
    prop(c, { kind:'crate', x: 870, y: 404 }, time);
    c.restore();
    // Deliberately roomy camp: the title and scene can breathe together.
    glow(c, 703, 376, 145, '#d69e5121');
    fire(c, { x: 703, y: 376, r: 24, active:true }, time);
    for (const [x,y] of [[676,376],[684,391],[705,396],[727,385],[729,369],[712,357],[689,357]]) { ellipse(c,x,y,7,4,'#182e2b'); rect(c,x-5,y-4,10,6,'#788369'); rect(c,x-4,y-4,8,2,'#9a9e7b'); }
    player(c, { id:'p1',x:647,y:375,r:14,hp:100,maxHp:100,weapon:'pistol',facing:.2 }, time, '', { players:[],props:[] }, !!profile.reducedMotion);
    player(c, { id:'p2',x:754,y:411,r:14,hp:100,maxHp:100,weapon:'pistol',facing:-2.2 }, time, '', { players:[],props:[] }, !!profile.reducedMotion);
    if(profile.companion&&profile.companion.kind==='fox'){
      shadow(c,679,439,10,.22);c.save();c.translate(679,439);
      foxBody(c,{id:'camp-fox',kind:'fox',ownerId:'p1',name:profile.companion.name,facing:-.4,mode:'idle',assistTime:0},time,!!profile.reducedMotion);c.restore();
    }
    // Broken column in the foreground, with a scattering of young plants.
    c.save(); c.globalAlpha *= .48;
    wall(c, { x: 551, y: 481, w: 53, h: 40 }); rect(c, 546, 477, 63, 9, '#78906b'); rect(c, 552, 474, 48, 4, '#9caa7b'); grass(c, 558, 476, '#a1af74');
    for (const [x,y,s] of [[629,491,1.4],[907,510,1.3],[803,527,1]]) grass(c,x,y,'#6f8c50',s);
    c.restore();
    // These three repaired lamps are the expedition campaign's visible goal.
    const lit = Math.max(profile.chapter1 ? 1 : 0, Math.max(0, Math.min(3, Math.floor(num(profile.lit)))));
    for (let i = 0; i < 3; i++) {
      const x = 665 + i * 73, y = 511;
      shadow(c,x,y,19,.25);rect(c,x-16,y-4,32,11,'#334f42');rect(c,x-18,y-8,36,6,'#6c8160');rect(c,x-13,y-11,26,4,'#92a078');rect(c,x-2,y-21,4,12,'#6d7d55');
      if (i < lit) lantern(c,x,y-33,time,.9);
      else { rect(c,x-7,y-44,14,18,'#263d34');rect(c,x-5,y-42,10,13,'#405846');rect(c,x-3,y-40,6,10,'#2a4136');rect(c,x-8,y-45,16,3,'#7b8b65');rect(c,x-8,y-28,16,3,'#6a7d59');rect(c,x-2,y-48,4,3,'#70845d'); }
      alpha(c,.45,()=>label(c,['炉心','物资','守夜'][i],x,y+15,i<lit?'#d8c58b':'#809676',8));
    }
    alpha(c,.45,()=>label(c,`归途灯 · ${lit} / 3`,739,553,'#bdc499',9));
    if (profile.chapter1) {
      // Returning collectors and their recovered cart stay in the camp after
      // chapter completion, giving the restored lamp a visible consequence.
      for (const [x, y, flip] of [[842, 253, 1], [898, 291, -1]]) {
        shadow(c, x, y, 14, .3); rect(c, x - 7, y + 3, 5, 10, '#23382d'); rect(c, x + 3, y + 3, 5, 10, '#23382d');
        rect(c, x - 10, y - 14, 20, 20, '#7c7651'); rect(c, x - 9, y - 13, 5, 17, '#b5a571');
        rect(c, x - 8, y - 28, 16, 15, '#bd9e76'); rect(c, x - 11, y - 29, 22, 6, '#786a45');
        rect(c, x - 6, y - 16, 13, 4, '#b67d48'); rect(c, x + flip * 10 - 3, y - 12, 6, 17, '#53674a');
        rect(c, x - 14, y - 5, 28, 18, '#715e3e'); rect(c, x - 12, y - 4, 24, 14, '#aa8c58'); rect(c, x - 2, y - 5, 4, 18, '#d0b978');
      }
      rect(c, 861, 313, 47, 6, '#88754c'); rect(c, 866, 293, 37, 23, '#5e6648'); rect(c, 869, 294, 31, 5, '#adb183');
      for (const x of [870, 899]) { ellipse(c, x, 322, 6, 6, '#22372b'); ellipse(c, x, 322, 3, 3, '#a78b57'); }
      alpha(c,.5,()=>label(c, '采集队已归营', 868, 228, '#d7c48f', 9));
    }
    if (profile.chapter2) timberCampVisitor(c);
    lantern(c, 904, 529, time, .85);
    previewAtmosphere(c, time); c.restore();
  }
  window.AdventureRenderer = { draw, preview, meleeSwing, actorMotion };
})();
