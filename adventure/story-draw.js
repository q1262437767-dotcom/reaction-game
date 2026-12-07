(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AdventureStoryDraw = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var KINDS = { mistwarden: 1, shadeling: 1, listener: 1, program: 1, pulseling: 1, echoguard: 1, surveyor: 1, grandfurnace: 1, wardenblade: 1 };
  var WORDS = { gust: '吹灯', slash: '横斩', blink: '落点', ring: '扇火', vent: '炉口', lunge: '冲', beam: '扫描', slam: '砸地', hook: '钩索', turn: '转头' };
  var FAN = [-0.42, -0.2, 0, 0.2, 0.42];
  var readable = 1;

  function owns(kind) { return !!KINDS[kind]; }
  function num(value, fallback) { return typeof value === 'number' && isFinite(value) ? value : fallback || 0; }
  function box(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(x, y, w, h); }
  function words(c, text, x, y, color) {
    c.font = '600 ' + Math.round(14 * readable) + 'px "Microsoft YaHei", "Noto Sans SC", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 3; c.strokeStyle = '#102028ee'; c.strokeText(text, x, y);
    c.fillStyle = color || '#f6e7bf'; c.fillText(text, x, y);
  }

  function facing(e) {
    return num(e.facing, Math.atan2(num(e.aimY, e.y) - e.y, num(e.aimX, e.x + 80) - e.x));
  }
  function sector(c, x, y, angle, reach, halfAngle, fill, edge) {
    c.fillStyle = fill; c.strokeStyle = edge; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y); c.arc(x, y, reach, angle - halfAngle, angle + halfAngle);
    c.closePath(); c.fill(); c.stroke();
  }
  function activeTell(e) {
    return e.hp > 0 && !e.dead && !e.stagger && !e.stun && (e.windup > 0 || e.chargeTime > 0);
  }
  function telegraph(c, e, time, actor, still, dark) {
    var attack = e.attack || '';
    var x = num(e.x), y = num(e.y);
    var face = num(e.chargeTime) > 0 ? Math.atan2(num(e.chargeY), num(e.chargeX, 1)) : facing(e);
    var word = WORDS[attack] || '';
    var labelX = x, labelY = e.storyBoss ? (y > 116 ? y - 101 : y + 35) : y - 64;
    // The dark-room tell is painted over the fog. Keep the floor subdued and
    // put the last-beat emphasis on the boundary, where players read the range.
    var imminent = num(e.chargeTime) > 0 || (num(e.windup) > 0 && num(e.windup) <= 0.17);
    var warmEdge = dark ? (imminent ? '#d8a584' : '#b07a66') : null;
    var coldEdge = dark ? (imminent ? '#a3cadd' : '#749caf') : null;
    var warmFill = dark ? '#a65c3816' : null, coldFill = dark ? '#5488a614' : null;
    c.save();
    if (attack === 'turn') {
      c.strokeStyle = dark ? '#9fd8e6' : '#b7f3ff'; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, 34, face - 1.05, face + 1.05); c.stroke();
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(face) * 22, y + Math.sin(face) * 22); c.stroke();
      word = '转头';
    } else if (num(e.chargeTime) > 0 || attack === 'lunge') {
      var reach = e.kind === 'grandfurnace' ? 168 : 132;
      c.fillStyle = warmFill || '#ffb0782e';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(face - 0.22) * reach, y + Math.sin(face - 0.22) * reach);
      c.lineTo(x + Math.cos(face + 0.22) * reach, y + Math.sin(face + 0.22) * reach);
      c.closePath(); c.fill();
      if (dark) { c.strokeStyle = warmEdge; c.lineWidth = 1.5; c.stroke(); }
      c.setLineDash([8, 6]); c.strokeStyle = dark ? warmEdge + '9c' : '#ffd0a4'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(face) * reach, y + Math.sin(face) * reach); c.stroke();
      word = '冲';
    } else if (attack === 'gust') {
      sector(c, x, y, face, 118, 0.7, coldFill || '#8fd4ff38', coldEdge || '#e7f7ff');
    } else if (attack === 'slam') {
      var slam = e.kind === 'grandfurnace' ? 118 : 100;
      c.fillStyle = warmFill || '#ff9a5a30'; c.beginPath(); c.arc(x, y, slam, 0, Math.PI * 2); c.fill();
      c.setLineDash([7, 5]); c.strokeStyle = warmEdge || '#ffd2a4'; c.lineWidth = dark && !imminent ? 2 : 3; c.stroke();
    } else if (attack === 'vent') {
      var vx = num(e.aimX, x), vy = num(e.aimY, y);
      labelX = vx; labelY = vy + 22;
      c.fillStyle = warmFill || '#ff6a3a40'; c.beginPath(); c.arc(vx, vy, 76, 0, Math.PI * 2); c.fill();
      c.setLineDash([5, 4]); c.strokeStyle = warmEdge || '#ffe0bf'; c.lineWidth = dark && !imminent ? 2 : 3; c.stroke();
      c.setLineDash([]); c.strokeStyle = dark ? warmEdge + '80' : '#ffb08988'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, y); c.lineTo(vx, vy); c.stroke();
    } else if (attack === 'blink') {
      var bx = num(e.aimX, x), by = num(e.aimY, y);
      labelX = bx; labelY = by + 41;
      if (!dark) c.globalAlpha = still ? 0.75 : 0.65 + Math.sin(num(time) * 0.012) * 0.15;
      c.fillStyle = coldFill || '#8ec7ff55'; c.beginPath(); c.arc(bx, by, 28, 0, Math.PI * 2); c.fill();
      c.strokeStyle = coldEdge || '#f3fbff'; c.lineWidth = 2; c.setLineDash([4, 4]); c.stroke();
      if (dark) c.strokeStyle = coldEdge + '80';
      c.setLineDash([]); c.beginPath(); c.moveTo(x, y); c.lineTo(bx, by); c.stroke();
    } else if (attack === 'ring') {
      c.strokeStyle = warmEdge || '#ffb27a'; c.lineWidth = dark ? 2.5 : 4; c.globalAlpha = 0.85;
      for (var i = 0; i < FAN.length; i += 1) {
        var a = face + FAN[i];
        c.beginPath(); c.moveTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20);
        c.lineTo(x + Math.cos(a) * 150, y + Math.sin(a) * 150); c.stroke();
      }
    } else if (attack === 'hook') {
      sector(c, x, y, face, 220, 0.55, warmFill || '#caa96938', warmEdge || '#f0d38a');
      c.setLineDash([8, 6]); c.strokeStyle = dark ? warmEdge + '9c' : '#fff0b0'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(face) * 220, y + Math.sin(face) * 220); c.stroke();
    } else if (attack === 'slash') {
      var slashReach = Math.min(160, num(e.r, 18) + num(actor && actor.r, 14) + 30);
      sector(c, x, y, face, slashReach, 0.9, warmFill || '#f6a26947', warmEdge || '#ffd0b0');
    } else {
      var length = attack === 'beam' ? 280 : 78;
      c.strokeStyle = warmEdge || (attack === 'beam' ? '#f2e2a4' : '#ffd0b0');
      c.lineWidth = dark ? 2 : attack === 'beam' ? 5 : 3; c.globalAlpha = 0.9;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(face) * length, y + Math.sin(face) * length); c.stroke();
    }
    c.restore();
    if (word) words(c, word, labelX, labelY, dark ? '#dec4ad' : '#fff4d2');
  }

  function offscreenWarning(c, enemies, actor, view) {
    if (!actor || actor.downed || !view || view.w >= 960 || view.w < 100 || view.h < 160) return;
    var warn = null, nearest = Infinity;
    for (var i = 0; i < enemies.length; i += 1) {
      var e = enemies[i];
      if (!e.storyBoss || !activeTell(e) || (e.x >= view.x && e.x <= view.x + view.w)) continue;
      var dx = actor.x - e.x, dy = actor.y - e.y, gap = Math.hypot(dx, dy);
      if (gap >= nearest || gap < 1) continue;
      var angle = Math.atan2(dy, dx), face = facing(e);
      var reach = e.attack === 'hook' ? 220 : e.attack === 'beam' || e.attack === 'ring' ? 400 : 0;
      if (!reach || gap > reach) continue;
      var halfAngle = e.attack === 'hook' ? 0.55 : e.attack === 'ring' ? 0.49 : 0.13;
      if (Math.cos(angle - face) < Math.cos(halfAngle)) continue;
      warn = e; nearest = gap;
    }
    if (!warn) return;
    var left = warn.x < view.x, x = left ? 14 : view.w - 14;
    var y = Math.min(view.h - 45, Math.max(165, warn.y - view.y));
    var sign = left ? 1 : -1;
    c.save();
    box(c, left ? x - 7 : x - 57, y - 12, 64, 24, '#172731ef');
    c.fillStyle = '#ffd7a7';
    c.beginPath(); c.moveTo(x - sign * 3, y); c.lineTo(x + sign * 5, y - 5); c.lineTo(x + sign * 5, y + 5); c.closePath(); c.fill();
    words(c, WORDS[warn.attack], x + sign * 29, y, '#ffdfa7');
    c.restore();
  }

  function pips(c, stage) {
    for (var i = 1; i <= 3; i += 1) {
      box(c, -18 + i * 11, -68, 8, 4, i <= stage ? '#f2d48a' : '#2c3e46');
    }
  }
  function core(c, x, y, w, h, hot) {
    box(c, x, y, w, h, '#2a241c');
    box(c, x + 2, y + 2, w - 4, h - 4, hot ? '#ffb15a' : '#8fd0e8');
    box(c, x + w / 2 - 1, y + 2, 2, h - 4, '#fff1c4');
  }

  function body(c, e, pose, time) {
    var kind = e.kind, step = pose && pose.step || 0, hot = (num(time) * 0.01 + (e.stage || 1)) % 2 > 0.35;
    if (kind === 'mistwarden') {
      box(c, -7, 2 + step, 5, 12, '#1c3344'); box(c, 2, 2 - step, 5, 12, '#1c3344');
      box(c, -10, -16, 20, 22, '#24506a'); box(c, -8, -14, 7, 18, '#8eb8c8');
      box(c, -12, -34, 24, 20, '#163246'); box(c, -9, -32, 18, 8, '#d7e7ef');
      box(c, -4, -28, 3, 3, '#9fd8ff'); box(c, 2, -28, 3, 3, '#9fd8ff');
      box(c, 8, -8, 8, 6, '#cfe8f4'); box(c, 14, -7, 6, 4, '#9fd4ff');
    } else if (kind === 'shadeling') {
      box(c, -16, -2, 32, 10, '#24182e'); box(c, -18, -6, 36, 6, '#4a3560');
      box(c, -12, -10, 8, 4, '#d7d2e4'); box(c, 4, -10, 8, 4, '#d7d2e4');
      box(c, -6, 6, 4, 5, '#1a1222'); box(c, 3, 6, 4, 5, '#1a1222');
    } else if (kind === 'listener') {
      box(c, -5, 2 + step, 4, 12, '#24343a'); box(c, 2, 2 - step, 4, 12, '#24343a');
      box(c, -8, -14, 16, 18, '#3d5962'); box(c, -6, -12, 5, 14, '#9cb8b4');
      box(c, -6, -30, 12, 16, '#1e3338'); box(c, -4, -26, 3, 3, '#b7f3ff'); box(c, 2, -26, 3, 3, '#b7f3ff');
      c.strokeStyle = '#b7f3ff'; c.lineWidth = 2;
      c.beginPath(); c.arc(-12, -24, 7, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(12, -24, 7, 0, Math.PI * 2); c.stroke();
    } else if (kind === 'program') {
      c.save(); c.translate(0, -16);
      box(c, -8, -8, 16, 16, '#3a3428'); core(c, -5, -5, 10, 10, true);
      c.strokeStyle = '#f0d48a'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 16, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (kind === 'pulseling') {
      box(c, -8, 4 + step, 6, 10, '#3a2a22'); box(c, 3, 4 - step, 6, 10, '#3a2a22');
      box(c, -14, -12, 28, 18, '#4a3428'); box(c, -12, -10, 10, 14, '#a87848');
      core(c, -6, -8, 12, 12, hot);
      box(c, -10, -22, 20, 8, '#2c241c'); box(c, -3, -28, 6, 8, '#ffb15a');
    } else if (kind === 'echoguard') {
      box(c, -8, 4 + step, 6, 14, '#163246'); box(c, 2, 4 - step, 6, 14, '#163246');
      box(c, -14, -18, 28, 26, '#1d4c66'); box(c, -12, -16, 10, 20, '#9fd0e4');
      core(c, -6, -12, 12, 16, false);
      box(c, -11, -40, 22, 22, '#102838'); box(c, -8, -37, 16, 6, '#d5f3ff');
      box(c, -4, -32, 3, 4, '#bfe9ff'); box(c, 2, -32, 3, 4, '#bfe9ff');
      c.strokeStyle = '#9fd8ff88'; c.lineWidth = 2; c.beginPath(); c.arc(18, -8, 12, 0, Math.PI * 2); c.stroke();
      pips(c, e.stage || 1);
    } else if (kind === 'surveyor') {
      box(c, -16, 8, 4, 12, '#4a4034'); box(c, 12, 8, 4, 12, '#4a4034'); box(c, -2, 10, 4, 14, '#4a4034');
      box(c, -7, -28, 14, 36, '#6a5a40'); box(c, -5, -26, 4, 30, '#e6c98a');
      c.fillStyle = hot ? '#fff1c4' : '#f0d48a'; c.beginPath(); c.arc(0, -36, 8, 0, Math.PI * 2); c.fill();
      box(c, -10, -40, 20, 4, '#2c2418');
      pips(c, e.stage || 1);
    } else if (kind === 'grandfurnace') {
      box(c, -16, 8 + step, 12, 16, '#2a211c'); box(c, 6, 8 - step, 12, 16, '#2a211c');
      box(c, -24, -20, 48, 32, '#3a2c28'); box(c, -22, -18, 16, 26, '#8a6244');
      box(c, -28, -28, 56, 10, '#2a211c'); box(c, -22, -40, 44, 14, '#4a382c');
      core(c, -10, -14, 20, 18, true);
      box(c, -16, -8, 32, 6, '#1a1412');
      for (var tooth = -12; tooth <= 12; tooth += 8) box(c, tooth, -8, 3, 5, '#d7c3a4');
      pips(c, e.stage || 1);
    } else if (kind === 'wardenblade') {
      box(c, -6, 4 + step, 4, 14, '#2a3138'); box(c, 2, 4 - step, 4, 14, '#2a3138');
      box(c, -9, -18, 18, 24, '#3d4c5c'); box(c, -8, -16, 6, 20, '#c3b59a');
      box(c, -8, -36, 16, 18, '#2c3540'); box(c, -6, -34, 12, 5, '#e6d7b8');
      box(c, -3, -30, 2, 3, '#f2e2b0'); box(c, 2, -30, 2, 3, '#f2e2b0');
      box(c, -12, -28, 4, 10, '#e6c56a');
      c.strokeStyle = '#f0e2c0'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(10, -8); c.lineTo(22, -28); c.stroke();
      box(c, 18, -32, 6, 4, '#d7c4a4');
      pips(c, e.stage || 1);
    }
  }

  return { owns: owns, activeTell: activeTell, telegraph: telegraph, offscreenWarning: offscreenWarning, body: body,
    setReadableScale: function (value) { readable = value > 0 ? value : 1; } };
});
