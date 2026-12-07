'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const E = require('../adventure/engine.js');

function step(state, frames, input) {
  for (let i = 0; i < frames && state.status === 'playing'; i += 1) E.step(state, input || {}, 1 / 60);
}

function silence(state, keep) {
  state.enemies.forEach(enemy => {
    if (enemy !== keep) enemy.hp = 0;
  });
  state.players.p1.invuln = 30;
}

test('a charger turns before the lane locks, and a gunner aims before the shot freezes', () => {
  const state = E.create({ mode: 'chapter', mission: 'chapter1', seed: 2 });
  assert.equal(E.enterRoom(state, 2, true, 'p1'), true);
  const charger = state.enemies.find(enemy => enemy.kind === 'charger');
  silence(state, charger);
  charger.x = 400; charger.y = 280; charger.attackCd = 0; charger.windup = 0; charger.stun = 0;
  const player = state.players.p1;
  player.x = 560; player.y = 280;
  let turned = false;
  for (let i = 0; i < 90 && !turned; i += 1) {
    E.step(state, {}, 1 / 60);
    turned = charger.attack === 'turn' && charger.windup > 0.72;
  }
  assert.equal(turned, true);
  const before = charger.aimX;
  player.x = 430; player.y = 160;
  step(state, 4);
  assert.equal(charger.attack, 'turn');
  assert.ok(Math.abs(charger.aimX - before) > 8, 'the charger is still turning toward the player');

  let locked = false;
  for (let i = 0; i < 40 && charger.chargeTime <= 0; i += 1) {
    E.step(state, {}, 1 / 60);
    if (charger.attack === 'charge' && charger.windup > 0.05) locked = charger.aimX;
  }
  assert.equal(typeof locked, 'number');
  player.x = 800; player.y = 500;
  step(state, 3);
  assert.equal(charger.aimX, locked, 'the charge lane stays on the direction it locked');

  const guns = E.create({ mode: 'chapter', mission: 'chapter1', seed: 2 });
  assert.equal(E.enterRoom(guns, 2, true, 'p1'), true);
  const shooter = guns.enemies.find(enemy => enemy.kind === 'shooter');
  silence(guns, shooter);
  shooter.x = 420; shooter.y = 300; shooter.attackCd = 0; shooter.stun = 0;
  const mark = guns.players.p1;
  mark.x = 620; mark.y = 300; mark.invuln = 30;
  shooter.windup = 0.55; shooter.attack = 'aim'; shooter.aimX = mark.x; shooter.aimY = mark.y; shooter.targetId = 'p1';
  const tracked = shooter.aimY;
  mark.y = 180;
  step(guns, 3);
  assert.equal(shooter.attack, 'aim');
  assert.ok(Math.abs(shooter.aimY - tracked) > 8);
  let frozen = null;
  for (let i = 0; i < 40 && shooter.attack !== 'lock'; i += 1) E.step(guns, {}, 1 / 60);
  assert.equal(shooter.attack, 'lock');
  frozen = shooter.aimY;
  mark.y = 520;
  step(guns, 2);
  assert.ok(shooter.windup > 0);
  assert.equal(shooter.aimY, frozen);
});

test('a sound-hunter turns, then pounces on a locked line', () => {
  const state = E.create({ mode: 'chapter', mission: 'chapter3_2', seed: 4 });
  assert.equal(E.enterRoom(state, 1, true, 'p1'), true);
  state.chapter.alerted = true;
  const listener = state.enemies.find(enemy => enemy.kind === 'listener' && enemy.storyRole === 'listen');
  silence(state, listener);
  listener.x = 420; listener.y = 300; listener.attackCd = 0; listener.stun = 0; listener.windup = 0;
  const player = state.players.p1;
  player.x = 560; player.y = 300; player.invuln = 30;
  let turning = false;
  for (let i = 0; i < 80 && !turning; i += 1) {
    E.step(state, {}, 1 / 60);
    turning = listener.attack === 'turn' && listener.windup > 0.2;
  }
  assert.equal(turning, true);
  assert.notEqual(listener.attack, 'lunge');
  player.y = 180;
  step(state, 4);
  assert.ok(listener.facing < -0.4, 'the hunter turns toward the new noise before it commits');
  let locked = null;
  for (let i = 0; i < 50 && listener.chargeTime <= 0; i += 1) {
    E.step(state, {}, 1 / 60);
    if (listener.attack === 'lunge' && listener.windup > 0.2) locked = listener.facing;
  }
  assert.equal(typeof locked, 'number');
  player.x = 200; player.y = 480;
  step(state, 3);
  assert.ok(Math.abs(listener.facing - locked) < 0.02);
});

test('a committed gust can be sidestepped, and a heavy swing can be baited into another machine', () => {
  const state = E.create({ mode: 'chapter', mission: 'chapter2', seed: 5 });
  assert.equal(E.enterRoom(state, 1, true, 'p1'), true);
  const foes = state.enemies.filter(enemy => enemy.kind === 'mistwarden');
  const foe = foes[0], other = foes[1];
  state.players.p1.x = 80; state.players.p1.y = 80; state.players.p1.invuln = 30;
  foe.x = 400; foe.y = 300; foe.stun = 0; foe.attack = 'gust'; foe.windup = 0.7; foe.facing = Math.PI;
  foe.aimX = 200; foe.aimY = 300;
  state.players.p1.x = 520; state.players.p1.y = 220;
  E.step(state, {}, 1 / 60);
  assert.ok(foe.facing < 0 && foe.facing > -1.2, 'the early wind-up still follows');
  foe.windup = 0.2; foe.facing = 0; foe.aimX = 520; foe.aimY = 300;
  state.players.p1.x = 400; state.players.p1.y = 120;
  E.step(state, {}, 1 / 60);
  assert.equal(foe.facing, 0, 'the last part of the gust stays on the locked line');

  other.x = foe.x + 48; other.y = foe.y; other.hp = other.maxHp; other.stun = 0;
  foe.rushHitIds = []; foe.windup = 0.01; foe.attack = 'gust'; foe.facing = 0; foe.stun = 0;
  state.players.p1.x = 80; state.players.p1.y = 80;
  const hp = other.hp;
  E.step(state, {}, 1 / 60);
  assert.ok(other.hp < hp, 'a player can pull a heavy gust onto another machine');
  assert.ok(state.combatEvents.some(event => event.type === 'environment-hit' && event.source === 'rush' && event.enemyId === other.id));
});

test('a device stumble shows 破绽 only after the effect is live, and the label is spelled correctly', () => {
  const state = E.create({ mode: 'chapter', mission: 'chapter2', seed: 3 });
  assert.equal(E.enterRoom(state, 1, true, 'p1'), true);
  const device = state.interactables.find(item => item.verb === 'lamp-ward');
  const patrol = state.enemies.find(enemy => enemy.storyRole === 'snuff');
  patrol.x = device.x + 12; patrol.y = device.y; patrol.stun = 0;
  state.players.p1.x = device.x; state.players.p1.y = device.y; state.players.p1.invuln = 30;
  assert.equal(E.interact(state, 'p1'), true);
  assert.ok(device.flowFor > 1);
  step(state, 2);
  assert.ok(patrol.weakTime > 1);
  assert.equal(patrol.washLean, 1);
  assert.match(state.message, /破绽/);
  const root = path.join(__dirname, '..', 'adventure');
  const blob = ['engine.js', 'renderer.js', 'app.js', 'devices.js', 'story-draw.js', 'story.js', 'index.html']
    .map(name => fs.readFileSync(path.join(root, name), 'utf8')).join('\n');
  assert.equal(blob.includes('破绽暴漏'), false);
  assert.equal(blob.includes('破综暴露'), false);
  assert.equal(blob.includes('破绮暴露'), false);
  assert.equal(blob.includes('破绽暴露'), true);
});

test('检线 tells the outer player their gate held and the inner player the worker landed', () => {
  const state = E.create({ mode: 'chapter', mission: 'chapter3_4', players: 2, seed: 13 });
  assert.equal(E.enterRoom(state, 1, false, 'p1'), true);
  assert.equal(E.enterRoom(state, 1, false, 'p2'), true);
  assert.equal(E.enterRoom(state, 2, false, 'p2'), true);
  const outer = E.viewForPlayer(state, 'p1').interactables.find(item => item.kind === 'story-link');
  Object.assign(state.players.p1, { x: outer.x, y: outer.y });
  assert.equal(E.interact(state, 'p1'), true);
  assert.equal(state.chapter.hung, 1);
  assert.match(E.viewForPlayer(state, 'p1').message, /这一头合上了/);
  const inner = E.viewForPlayer(state, 'p2').interactables.find(item => item.kind === 'story-link');
  Object.assign(state.players.p2, { x: inner.x, y: inner.y });
  assert.equal(E.interact(state, 'p2'), true);
  assert.match(E.viewForPlayer(state, 'p1').message, /我这边合了/);
  assert.match(E.viewForPlayer(state, 'p1').message, /他下来没/);
  assert.match(E.viewForPlayer(state, 'p2').message, /脚着地了/);
  assert.equal(E.storyInspection(E.viewForPlayer(state, 'p2')).phase, 'recognized');
  assert.equal(E.storyInspection(E.viewForPlayer(state, 'p1')), null);
});
