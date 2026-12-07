(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AdventureEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // A deterministic, JSON-safe simulation. Positions and aim points are world pixels;
  // step's dt is seconds. Shoot is held; dash and interact are rising-edge actions.
  var W = 960, H = 600, TAU = Math.PI * 2;
  var ECHO_RADIUS = 10, ECHO_LIFE = 5, ECHO_SAME_SPOT = 42;
  var HOOK_REACH = 120, HOOK_ARC = 1.15, HOOK_TETHER = 180, HOOK_LIFE = 4;
  var VENT_REACH = 132, VENT_ARC = Math.PI / 4, VENT_WINDOW = 0.85;
  var DISPATCH_PERIOD = 6, DISPATCH_WARN = 0.4, DISPATCH_FIRE = 1.15, DISPATCH_END = 1.9;
  var DISPATCH_SWITCH_DELAY = 2.5;
  var DISPATCH_LIGHTS = Object.freeze([Object.freeze({ x: 205, y: 375, r: 115 }), Object.freeze({ x: 760, y: 185, r: 115 })]);
  var DISPATCH_VENT = Object.freeze({ x: 520, y: 340, r: 70 });
  var MISSIONS = {
    ember: { id: 'ember', name: '熄灭炉心', goal: '穿过遗迹，击败炉心守卫，带回营地灯芯', total: 1, coins: 40 },
    salvage: { id: 'salvage', name: '物资回收', goal: '搜集 3 箱补给，再到水闸撤离点按 E 撤离', total: 3, coins: 30 },
    holdout: { id: 'holdout', name: '信标守夜', goal: '启动庭院信标，守住 3 波敌人，再按 E 撤离', total: 3, coins: 35 },
    chapter1: { id: 'chapter1', name: '第一章 · 第一节 · 借火归营', goal: '进入苔火工坊，借回火种，重新点亮营地归途灯', total: 1, coins: 40 },
    chapter1_2: { id: 'chapter1_2', name: '第一章 · 第二节 · 木场求援', goal: '移开木车，救出工人，停下吊木守卫后返回信号岗接应', total: 1, coins: 50 },
    chapter1_3: { id: 'chapter1_3', name: '第一章 · 第三节 · 借走的主芯', goal: '找到陶铆，穿过配电廊和拨道场，接应救援车', total: 1, coins: 60 },
    chapter1_4: { id: 'chapter1_4', name: '第一章 · 第四节 · 断轨开路', goal: '绕过断桥，查明回收程序，打开通往冷却站的轨闸', total: 1, coins: 70 },
    chapter1_5: { id: 'chapter1_5', name: '第一章 · 第五节 · 末班车', goal: '护送伤员，停下归炉者，重新点亮归途灯', total: 1, coins: 70 }
  };
  var CHAPTER_NOTES = {
    trail: { title: '采集队的刻痕', text: '木牌上是阿禾的字：“灯突然灭了，小林脚上又有伤。我们去工坊找火，劳烦老岑把灯点回去。看得见灯，大家就能找回来。”' },
    cooling: { title: '停炉维修记录', text: '“主芯不在，备用炉烧红了。水闸拧不动就先去北边旧仓，抬起进水栅。别信守卫的绿灯，它的识别线早就断了。”' },
    'missing-core': { title: '空置的主炉芯座', text: '铜扣是从里面解开的，螺丝也整整齐齐放在地上。搬运车印一直伸向木场。老岑说过，工坊还剩一个知道怎么拆芯的维修匠。' },
    'timber-tracks': { title: '压深的车辙', text: '工人指了指西边那道深辙。车从那儿走的。' },
    'timber-bandage': { title: '带血的绑带', text: '干净的半卷留给后来的人，带血的半卷包成一团。木板背面写着：“陶师傅把人送上车了。我去把吊机断掉，别让它跟过来。”' },
    'rail-tracks': { title: '一路向西的车辙', text: '两道车印很沉，枕木下却没有拖人的痕迹，只有从车上掉下来的布条和几颗药片。开车的人一路都没敢停。' },
    'rail-order': { title: '守卫的调度单', text: '“目标离开炉座后继续追踪，以主芯的脉冲为准。”下边有一行新写的字：“借的，有伤员，回头再解释。陶铆。”' },
    'route-shift': { title: '交班簿上的小字', text: '“绞盘销留在栈道箱顶，拆了它谁也别去扳绞盘。”边上画了几道身高线，最矮那道旁边写着：“等我长高，也来接班。”' },
    'route-order': { title: '没有撤销的回收令', text: '“识别线断开。停炉回收程序继续，以主芯脉冲为准。”调度板把救援车标成了设备。一个更重的光点正往维修棚移动，名字是：归炉者。' },
    'train-passengers': { title: '车上的便签', text: '“小林怕冷，毯子给他。老周左腿别碰，水留一点。”纸角沾着机油。陶铆说：“别问还有几站了，先把这一站开过去。”' },
    'train-refuge': { title: '避风站的值班灯', text: '接车的人在门边挂了盏暖灯，墙上写着：“伤员先进去，炉芯留在外头。”旧线尽头传来的脚步声，比车轮更重。' }
  };
  var BUFFS = {
    pierce: { label: '穿透棱镜', description: '子弹穿透 2 个敌人；近战伤害 +1' },
    swift: { label: '疾风羽饰', description: '全队移动速度 +15%，闪避冷却缩短至 0.75 秒' },
    vigor: { label: '生命苔石', description: '全队生命上限 +1，并恢复 2 点生命；本局最多 7 点生命' },
    resonance: { label: '鸣震核心', description: '主动反击产生冲击，伤害并推开附近敌人' },
    riposte: { label: '回刃纹章', description: '连续成功招架 2 次，下一次主动反击附带范围斩击' },
    decoy: { label: '留影灯芯', description: '精准闪避或看破后留下残影，吸引敌人的下一招' }
  };
  var STYLES = [
    { id: 'echo', label: '回响反击', requires: ['resonance', 'riposte'], description: '每次主动反击都附带回刃斩击' },
    { id: 'pursuit', label: '闪身射击', requires: ['pierce', 'swift'], description: '闪避中开火，每轮中央弹伤害 +1' },
    { id: 'phantom', label: '残影牵制', requires: ['swift', 'decoy'], description: '残影持续 5 秒，能牵制更远的可见敌人' }
  ];
  function activeStyles(s) {
    if (!s || s.practice || s.mode !== 'random' || !Array.isArray(s.runBuffs)) return [];
    return STYLES.filter(function (style) { return style.requires.every(function (key) { return s.runBuffs.indexOf(key) >= 0; }); })
      .map(function (style) { return style.id; });
  }
  function relicStyleHint(s, buff) {
    if (!s || s.practice || s.mode !== 'random' || !BUFFS[buff] || s.runBuffs.indexOf(buff) >= 0) return '';
    var related = STYLES.filter(function (style) { return style.requires.indexOf(buff) >= 0; });
    var next = related.find(function (style) { return style.requires.every(function (key) { return key === buff || s.runBuffs.indexOf(key) >= 0; }); });
    if (next) return '补齐' + next.label + '：' + next.description;
    if (!related.length) return '';
    next = related[0];
    var other = next.requires.find(function (key) { return key !== buff; });
    return '与' + BUFFS[other].label + '搭配：' + next.label;
  }
  var ROOM_DEFS = [
    { id: 'camp', name: '苔灯营地', kind: 'camp', next: 1 },
    { id: 'courtyard', name: '回声庭院', kind: 'battle', next: 2 },
    { id: 'foundry', name: '余烬工坊', kind: 'battle', next: 3 },
    { id: 'arsenal', name: '交叉军械库', kind: 'battle', next: 4 },
    { id: 'sluice', name: '水闸机关室', kind: 'puzzle', next: 6 },
    { id: 'vault', name: '隐藏星藏室', kind: 'secret', next: 6 },
    { id: 'warden', name: '炉心守卫', kind: 'boss', next: null }
  ];

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function finite(n, fallback) { return Number.isFinite(n) ? n : fallback; }
  function len(x, y) { return Math.sqrt(x * x + y * y); }
  function dist(a, b) { return len(a.x - b.x, a.y - b.y); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function random(s) {
    s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
    return s.rng / 4294967296;
  }
  function id(s, prefix) { s.serial += 1; return prefix + s.serial; }
  function event(s, type, extra) {
    var e = Object.assign({ id: id(s, 'event-'), type: type, time: s.time }, extra || {});
    s.events.push(e);
    if (s.events.length > 32) s.events.shift();
    if (/^(rhythm-windup|rhythm-beat|perfect-parry|perfect-dodge|mikiri|counterattack|guard-break|fireball-reflected|hook-reflected|hook-pull|weapon-tempered|storehouse-open|wall-breached|boss-phase|event-start|event-complete|supply-collected|decoy|core-throw|core-catch|core-deliver|core-knock|hunt-arrival|hunt-lured|hunt-defeated|spear-thrust|lantern-guard|fox-rescued|fox-assist|refuge-chosen|style-formed|style-trigger|boss-overload-open|weapon-switch|weapon-broken|ranged-block|melee-block|player-hit|enemy-hit|weakpoint-open|weakpoint-hit|posture-break|scatter-push|environment-hit|rail-shock|train-hit|echo-lamp|hook-latch|hook-drag|vent-shot|vent-break)$/.test(type)) {
      s.combatEvents = s.combatEvents || [];
      s.combatEvents.push(clone(e));
      // A shotgun can land five pellets at once. Routine damage feedback may
      // never evict every precision cue before a slower guest snapshot arrives.
      if (type === 'enemy-hit') {
        var hits = s.combatEvents.filter(function (entry) { return entry.type === 'enemy-hit'; });
        if (hits.length > 6) s.combatEvents = s.combatEvents.filter(function (entry) { return entry !== hits[0]; });
      }
      if (s.combatEvents.length > 24) s.combatEvents.shift();
    }
    return e;
  }
  function particle(s, kind, x, y, extra) {
    s.particles.push(Object.assign({ id: id(s, 'fx-'), kind: kind, x: x, y: y,
      r: 10, ttl: 0.45, life: 0.45, vx: 0, vy: 0, color: '#ffd77c' }, extra || {}));
    if (s.particles.length > 180) s.particles.splice(0, s.particles.length - 180);
  }
  function burst(s, kind, x, y, color, count) {
    for (var i = 0; i < (count || 7); i += 1) {
      var a = random(s) * TAU, speed = 30 + random(s) * 100;
      particle(s, kind, x, y, { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        r: 2 + random(s) * 4, color: color });
    }
  }
  function rect(x, y, w, h) { return { x: x, y: y, w: w, h: h }; }
  function circleRect(c, r) {
    var x = clamp(c.x, r.x, r.x + r.w), y = clamp(c.y, r.y, r.y + r.h);
    return (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) < c.r * c.r;
  }
  function alivePlayers(s) {
    return Object.keys(s.players).map(function (k) { return s.players[k]; })
      .filter(function (p) { return !p.downed; });
  }
  function partyPlayers(s) {
    return s._split && s._split.allPlayers || s.players;
  }
  function partyStanding(s) {
    var players = partyPlayers(s);
    return Object.keys(players).some(function (key) { return !players[key].downed; }) ||
      !!(s.railAlly && !s.railAlly.downed);
  }
  function livingParty(s) {
    var members = partyPlayers(s);
    var result = Object.keys(members).map(function (key) { return members[key]; })
      .filter(function (p) { return !p.downed; });
    if (s.railAlly && !s.railAlly.downed) result.push(s.railAlly);
    return result;
  }
  function aliveCombatants(s) {
    var party = alivePlayers(s);
    if (railAllyHere(s) && !s.railAlly.downed) party.push(s.railAlly);
    return party;
  }
  function railAllyHere(s) {
    return !!(s.railAlly && (!s.playerRooms || s.railAlly.roomIndex === s.room.index));
  }
  function storyFloatProp(p) { return /^story-float-[0-2]$/.test(p.id); }
  function solidProp(p) { return !p.destroyed && !storyFloatProp(p) && (p.kind === 'crate' || p.kind === 'barrel'); }
  function collides(s, x, y, r, ignoreId, ignoreProps) {
    var c = { x: x, y: y, r: r };
    if (x < 28 + r || x > W - 28 - r || y < 28 + r || y > H - 28 - r) return true;
    if (s.walls.some(function (wall) { return circleRect(c, wall); })) return true;
    if (s.doors.some(function (door) { return door.locked && circleRect(c, door); })) return true;
    if (!ignoreProps && trainCartHere(s) && ignoreId !== 'train-cart' && circleRect(c, trainCartBody(s.chapter.cart))) return true;
    return !ignoreProps && s.props.some(function (prop) {
      return solidProp(prop) && prop.id !== ignoreId && prop.carriedBy !== ignoreId &&
        !prop.thrown && len(x - prop.x, y - prop.y) < r + prop.r - 1;
    });
  }
  function move(s, entity, dx, dy, ignoreProps) {
    if (entity.timber && isTimber(s)) { dx = clamp(entity.x + dx, 260, 760) - entity.x; dy = 0; }
    // Short substeps prevent fast dashes and thrown objects from passing thin walls.
    var n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 9));
    var moved = false, railActor = railPowered(s) && (s.players[entity.id] === entity || s.railAlly === entity);
    for (var i = 0; i < n; i += 1) {
      if (!collides(s, entity.x + dx / n, entity.y, entity.r, entity.id, ignoreProps)) {
        entity.x += dx / n; moved = true;
      }
      if (!collides(s, entity.x, entity.y + dy / n, entity.r, entity.id, ignoreProps)) {
        entity.y += dy / n; moved = true;
      }
      if (railActor && shockRailCombatant(s, entity)) break;
    }
    if (entity.timber && isTimber(s)) { entity.timber.railX = entity.x; entity.y = 150; }
    return moved;
  }
  function isMeleeWeapon(value) { return value === 'blade' || value === 'spear' || value === 'hook'; }
  function isRangedWeapon(value) { return value === 'pistol' || value === 'scatter' || value === 'echo' || value === 'vent'; }
  // The four story weapons are retired. Old saves and old loadout packets fall
  // back here: melee to the base blade, ranged to the pistol. Scatter stays.
  function resolveMelee() { return 'blade'; }
  function resolveRanged(value) { return value === 'scatter' ? 'scatter' : 'pistol'; }
  function isPlayerWeapon(value) { return isMeleeWeapon(value) || isRangedWeapon(value); }
  function player(idValue, index, weapon, rangedWeapon, meleeWeapon) {
    return { id: idValue, name: index ? '萤火搭档' : '探险队长', x: 128, y: 275 + index * 52,
      r: 14, hp: 6, maxHp: 6, weapon: weapon, color: index ? '#f5b655' : '#72dfc7',
      weapons: { melee: meleeWeapon, ranged: rangedWeapon },
      activeSlot: isMeleeWeapon(weapon) ? 'melee' : 'ranged', rangedBroken: false,
      prevSwitch: false, switchCd: 0, sneaking: false,
      facing: 0, vx: 0, vy: 0, moving: false, dashCd: 0, dashTime: 0, dashX: 1, dashY: 0, invuln: 0,
      fireCd: 0, downed: false, carry: null, kills: 0, prevDash: false, prevInteract: false,
      prevGuard: false, prevShoot: false, guarding: false, guardWindow: 0, guardCd: 0, guardStrain: 0,
      dashWindow: 0, dashOriginX: 0, dashOriginY: 0, counterTime: 0, counterEnemy: null,
      counterKind: '', meleeTime: 0, guardLoad: 0, guardAttackLock: 0, parryChain: 0, ward: 0, relayBoost: 0 };
  }
  function campUpgrades(camp) {
    return ['ward', 'stride', 'relicCase'].filter(function (key) {
      return camp && Array.isArray(camp.upgrades) && camp.upgrades.indexOf(key) >= 0;
    });
  }
  function hasPreparation(s, key, upgrade) {
    var preparation = s.preparations && s.preparations[key];
    return !s.practice && preparation && Array.isArray(preparation.upgrades) && preparation.upgrades.indexOf(upgrade) >= 0;
  }
  function companionName(value) {
    var name = typeof value === 'string' ? value.trim() : '';
    return /^[\u3400-\u9fffA-Za-z0-9 ·_-]{1,12}$/.test(name) ? name : '灰尾狐';
  }
  function addCompanion(s, owner, option) {
    if (s.practice || !owner || !option || option.kind !== 'fox') return null;
    var fox = { id: 'fox-' + owner.id, ownerId: owner.id, kind: 'fox', name: companionName(option.name),
      x: owner.x - 32, y: owner.y + 16, r: 10, facing: owner.facing, mode: 'idle',
      assistCd: 0, assistTime: 0, assistKind: null, targetId: null, hintId: null };
    s.companions.push(fox); placeCompanion(s, fox); return fox;
  }
  function addPlayer(s, requestedId, companionOption) {
    var key = requestedId || (s.players.p1 ? 'p2' : 'p1');
    if (s.players[key]) return s.players[key];
    if (Object.keys(s.players).length >= 2) return null;
    var index = Object.keys(s.players).length;
    var melee = key === 'p2' ? s.partnerMeleeLoadout : s.meleeLoadout;
    var p = player(key, index, s.loadout === 'blade' ? melee : s.rangedLoadout, s.rangedLoadout, melee);
    if (s.runBuffs && s.runBuffs.indexOf('vigor') >= 0) p.hp = p.maxHp = 7;
    if (hasPreparation(s, key, 'ward')) p.ward = 1;
    var anchor = alivePlayers(s)[0];
    if (anchor) { p.x = anchor.x; p.y = clamp(anchor.y + 40, 50, H - 50); }
    s.players[key] = p;
    s.playerCount = Object.keys(s.players).length;
    if (s.playerCount > 1) clearRailAlly(s);
    if (s.playerRooms) {
      s.playerRooms[key] = s.room.index;
      s._split.cooldowns[key] = 0.9;
    }
    if (isTrainChapter(s)) placeTrainArrival(s, p);
    event(s, 'player-joined', { playerId: key });
    addCompanion(s, p, companionOption);
    if (s.room && s.playerCount === 2 && !s.practice && !s.playerRooms) enableSplitRooms(s);
    return p;
  }
  function removePlayer(s, key) {
    if (s.playerRooms && !s._split.active) return removeSplitPlayer(s, key);
    var p = s.players[key];
    if (!p) return false;
    if (s.rescue && s.rescue.phase === 'escort' && s.rescue.guide === key) s.rescue.guide = '';
    releaseCarry(s, p, false, true);
    delete s.players[key];
    s.companions = s.companions.filter(function (fox) { return fox.ownerId !== key; });
    s.playerCount = Object.keys(s.players).length;
    if (key === 'p1') clearRailAlly(s);
    else if (key === 'p2' && s.status === 'playing' && !s.playerRooms) placeRailAlly(s);
    event(s, 'player-left', { playerId: key });
    if (s.status === 'playing' && !partyStanding(s)) finish(s, 'lost');
    return true;
  }
  function storyBook() {
    if (typeof AdventureStory !== 'undefined' && AdventureStory && AdventureStory.chapter) return AdventureStory;
    if (typeof module === 'object' && module.exports) {
      try { return require('./story.js'); } catch (err) { return null; }
    }
    return null;
  }
  function deviceBook() {
    if (typeof AdventureDevices !== 'undefined' && AdventureDevices && AdventureDevices.arm) return AdventureDevices;
    if (typeof module === 'object' && module.exports) {
      try { return require('./devices.js'); } catch (err) { return null; }
    }
    return null;
  }
  function isStory(s) { return !!(s && s.mode === 'chapter' && s.chapter && storyBook() && storyBook().chapter(s.chapter.id)); }
  function storyDef(s) { var book = storyBook(); return book ? book.chapter(s.chapter.id) : null; }
  function storyPulseHigh(s) {
    var wide = s.runBuffs && s.runBuffs.indexOf('pulsering') >= 0;
    return (s.chapter.pulse % 7) >= (wide ? 5.2 : 4);
  }
  function finaleWindow(s) {
    return s.chapter.id === 'chapter5_2' && s.chapter.link === 2 && s.chapter.linkLeft > 0;
  }
  function finaleOrderReady(s) {
    return s.chapter.phase === 'down' || finaleWindow(s);
  }
  function finaleOrderBlock(s, target) {
    if (target.ending === 'true' && !(s.unlocks && s.unlocks.sevenReady)) return '七盏秘灯还没齐。';
    return finaleOrderReady(s) ? '' : '先击退衡石，或到脉冲终端开授权。';
  }
  function finaleConsoleBlock(s) {
    if (s.chapter.phase === 'down') return '衡石已经停手，回总炉之心下令。';
    if (finaleWindow(s)) return '授权还开着，抓紧下令。';
    return storyPulseHigh(s) ? '脉冲太强，再等一拍。' : '';
  }
  function storyCartSection(s) {
    return isStory(s) && (s.chapter.id === 'chapter4_2' || s.chapter.id === 'chapter4_4');
  }
  function storyCartArrived(c) {
    return c.id === 'chapter4_2' ? c.cartRoom === 5 && c.cartX >= 680 : c.cartRoom === 1 && c.cartX >= 260;
  }
  function storyCartMoving(c, moving) {
    var index = c.clues.indexOf('rolling');
    if (!moving && index >= 0) c.clues.splice(index, 1);
    if (moving && index < 0) c.clues.push('rolling');
  }
  function advanceStoryCart(s, dt) {
    if (!storyCartSection(s)) return;
    var c = s.chapter;
    if (c.id === 'chapter4_2' && c.cartRoom === 4 && c.cartX >= 360 && c.cartX <= 660 && storyPulseHigh(s)) {
      var glove = hasPreparation(s, 'p1', 'railGlove') || hasPreparation(s, 'p2', 'railGlove');
      c.cartHp = Math.max(0, c.cartHp - dt * (glove ? 1.1 : 2.3));
      if (c.cartHp <= 0) {
        finish(s, 'lost');
        s.message = '运芯车在炉口里烧坏了。';
        return;
      }
    }
    if (c.clues.indexOf('rolling') < 0) return;
    var handoff = c.id === 'chapter4_4' && c.cartRoom === 1;
    var end = handoff ? 260 : c.cartRoom === 5 ? 680 : 840;
    if (c.id === 'chapter4_2' && c.cartRoom === 3 && !storyNeed(s, s.rooms[4])) {
      if (c.cartX >= 740) return;
      end = 740;
    }
    c.cartX = Math.min(end, c.cartX + dt * 158);
    if (storyCartArrived(c)) { storyCartMoving(c, false); return; }
    if (c.cartX < 840) return;
    c.cartRoom = c.id === 'chapter4_4' ? 1 : c.cartRoom === 0 ? (c.anchor === 2 ? 2 : 1) :
      c.cartRoom <= 2 ? 3 : c.cartRoom + 1;
    c.cartX = 120;
  }
  function storyCanal(s) { return s.chapter.id === 'chapter3' && s.room.index === 1; }
  function storyCanalGeometry(walls, props, raised) {
    var hasGap = walls.some(function (wall) { return wall.id === 'story-canal-gap'; });
    var fixProps = props.some(function (p) { return storyFloatProp(p) && p.y !== (raised ? 300 : 430); });
    if (!walls.some(function (wall) { return wall.id === 'story-canal-north'; })) {
      walls = walls.concat(
        Object.assign(rect(390, 28, 180, 236), { id: 'story-canal-north' }),
        Object.assign(rect(390, 336, 180, 236), { id: 'story-canal-south' }));
    }
    if (raised && hasGap) walls = walls.filter(function (wall) { return wall.id !== 'story-canal-gap'; });
    if (!raised && !hasGap) walls = walls.concat(Object.assign(rect(390, 264, 180, 72), { id: 'story-canal-gap' }));
    return { walls: walls, props: fixProps ? props.map(function (p) {
      return storyFloatProp(p) ? Object.assign({}, p, { y: raised ? 300 : 430 }) : p;
    }) : props };
  }
  function storyInDeepWater(s, actor) {
    // The shallow canal is crossed entirely on its deck. Other flooded
    // rooms still have a wadeable basin below the drawn waterline.
    return s.room.deep && s.chapter.water === 2 && !storyCanal(s) &&
      actor.x >= 40 && actor.x <= W - 40 && actor.y >= 350 && actor.y <= 560 &&
      !s.interactables.some(function (q) { return q.kind === 'story-air' && dist(actor, q) < 80; });
  }
  function storyCanalArrival(s, from, actor) {
    if (storyCanal(s) && from === 4) actor.x = 282;
  }
  function storyFox(s) {
    if (s.unlocks && s.unlocks.foxHere) return true;
    var list = s._split && s._split.allCompanions || s.companions;
    return !!(list && list.length);
  }
  function storyNeed(s, room) {
    if (!room) return false;
    var need = room.need || '', c = s.chapter;
    if (!need) return true;
    if (need === 'lit') return !!(c.lit && c.oil > 0);
    if (need === 'well') return !c.lit || storyFox(s);
    if (need === 'code') return c.clues.indexOf('code-set') >= 0;
    if (need === 'linked') return c.link >= 2;
    if (need === 'quiet') return !c.alerted;
    if (need === 'water0') return c.water === 0;
    if (need === 'water1') return c.water >= 1;
    if (need === 'low') return !storyPulseHigh(s);
    if (need === 'mouth') return !storyPulseHigh(s) && c.clues.indexOf('code-set') >= 0;
    if (need === 'core') return c.clues.indexOf('core-taken') >= 0;
    if (need === 'down') return c.phase === 'down' || c.phase === 'choice';
    if (need === 'seat') return !!(s.unlocks && s.unlocks.readCore);
    if (need === 'echo') return !!(s.unlocks && s.unlocks.lampCount >= 6) && storyFox(s);
    return true;
  }
  function storyGate(s, from, to) { return !!(s.rooms[to] && storyNeed(s, s.rooms[to])); }
  function storyLightRadius(s) { return s.runBuffs && s.runBuffs.indexOf('bluehood') >= 0 ? 210 : 158; }
  function storyLightOf(s) {
    var c = s.chapter;
    if (!c || !c.lit || c.oil <= 0) return null;
    if (c.hung === s.room.index) {
      var stand = (s.interactables || []).filter(function (q) { return q.kind === 'story-lantern' || q.kind === 'story-flame'; })[0];
      return { x: stand ? stand.x : 480, y: stand ? stand.y : 180, r: storyLightRadius(s) };
    }
    var id = c.bearer && s.players[c.bearer] ? c.bearer : '';
    var bearer = id ? s.players[id] : null;
    if (bearer && s.playerRooms && s.playerRooms[id] !== s.room.index) bearer = null;
    if (!bearer) {
      var present = Object.keys(s.players).map(function (key) { return s.players[key]; }).filter(function (p) {
        return !p.downed && (!s.playerRooms || s.playerRooms[p.id] === s.room.index);
      })[0];
      bearer = present || null;
    }
    return bearer ? { x: bearer.x, y: bearer.y, r: storyLightRadius(s) } : null;
  }
  function storyInLight(s, point) {
    if (!s.room || !s.room.dark) return true;
    var light = storyLightOf(s);
    return !!(light && dist(light, point) <= light.r);
  }
  function storyRemember(s, clue) {
    if (!clue || s.chapter.clues.indexOf(clue) >= 0 || s.chapter.clues.length >= 4) return;
    s.chapter.clues.push(clue);
  }
  function createStory(s) {
    var book = storyBook(), def = book.chapter(s.mission.id);
    s.chapter = book.blank(s.mission.id);
    s.chapter.oil = 0;
    s.rooms = def.rooms.map(function (src, i) {
      return { index: i, id: s.mission.id + '-' + i, name: src.name, kind: src.kind, gx: src.gx, gy: src.gy,
        neighbors: src.neighbors.slice(), need: src.need || '', secret: !!src.secret, dark: !!src.dark,
        wind: !!src.wind, deep: !!src.deep, hot: !!src.hot, listen: !!src.listen, terminal: !!src.terminal,
        cleared: !i, visited: false, discovered: !src.secret };
    });
    s.rooms.forEach(function (room) {
      var src = def.rooms[room.index];
      var data = { walls: [], doors: [], portals: [], props: [], enemies: [], fires: [], switches: [], pickups: [], fountains: [], interactables: [] };
      addChapterRoutes(s, room, data, 'story-path-', function (to) { return storyGate(s, room.index, to); }, '往前走', '这边还没开');
      (src.walls || []).forEach(function (w) { data.walls.push(rect(w[0], w[1], w[2], w[3])); });
      (src.props || []).forEach(function (entry, index) {
        var object = prop(s, entry[0], entry[1], entry[2]);
        if (s.chapter.id === 'chapter3' && room.index === 1) object.id = 'story-float-' + index;
        data.props.push(object);
      });
      if (s.chapter.id === 'chapter3' && room.index === 1) {
        data.portals.find(function (gate) { return gate.target === 4; }).x = 282;
        // Put the southern doorway on the west bank so it remains reachable at low water.
        data.doors.find(function (door) { return door.id === 'door-south'; }).x = 238;
        var bank = data.walls.filter(function (wall) { return wall.y === H - 28 && wall.h === 28 && wall.w > 28; });
        bank[0].w = 226; bank[1].x = 338; bank[1].w = W - 338;
        data.walls = storyCanalGeometry(data.walls, data.props, false).walls;
      }
      (src.foes || []).forEach(function (f, index) {
        var e = enemy(s, f.kind, f.x, f.y);
        e.name = f.name;
        tuneStoryBody(e, index);
        if (f.role) e.storyRole = f.role;
        if (f.boss) {
          e.storyBoss = true;
          e.elite = true;
          var base = { pulseling: 40, echoguard: 70, surveyor: 76, grandfurnace: 88, wardenblade: 96 }[f.kind] || 72;
          if (f.role === 'lost') base = 58;
          e.hp = e.maxHp = Math.round(base * (s.playerCount > 1 ? 1.3 : 1));
          e.attackCd = 1.35;
          if (f.role === 'lost' && s.unlocks && s.unlocks.archive) { e.stagger = 2.4; e.attackCd = 2.6; }
        }
        data.enemies.push(e);
      });
      (src.items || []).forEach(function (item, index) {
        var noted = item.clue ? book.note(item.clue) : null;
        var placed = { id: s.mission.id + '-' + room.index + '-' + item.kind + '-' + index, kind: item.kind,
          x: item.x, y: item.y, r: 26, label: item.label, active: true, used: false,
          clueId: item.clue || '', title: noted ? noted.title : '', text: noted ? noted.text : '',
          lamp: item.lamp || '', pair: item.pair == null ? -1 : item.pair, relic: item.relic || '',
          ending: item.ending || '', needClue: item.needClue || '', needDown: !!item.needDown,
          description: noted ? noted.text : '' };
        if (item.verb) {
          placed.verb = item.verb;
          placed.zoneUntil = 0;
          placed.readyAt = 0;
          placed.hitIds = [];
        }
        data.interactables.push(placed);
      });
      data.enemies.forEach(function (e) { placeEnemyInRoom(data, e); });
      s.roomData[room.index] = data;
    });
    s.mission.name = def.name; s.mission.goal = def.goal; s.mission.total = 1;
  }
  var INSPECTION_WORKER = Object.freeze({ x: 450, y: 260 });
  var INSPECTION_CRATE = Object.freeze({ x: 530, y: 370 });
  var INSPECTION_SHELTER = Object.freeze({ x: 450, y: 92 });
  function storyInspection(s) {
    if (!s || s.mode !== 'chapter' || !s.chapter || s.chapter.id !== 'chapter3_4' || !s.room || s.room.index !== 2) return null;
    var phase = s.chapter.clues.indexOf('worker-freed') >= 0 ? 'recognized' :
      s.chapter.phase === 'down' || s.chapter.phase === 'complete' ? 'offline' : 'cargo';
    var release = (s.combatEvents || []).find(function (e) {
      return e.type === 'story-worker-released' && e.reason === phase && Number.isFinite(e.time) && e.time >= 0 && e.time <= s.time;
    });
    return { worker: INSPECTION_WORKER, crate: INSPECTION_CRATE, shelter: INSPECTION_SHELTER,
      phase: phase, releasedAt: release ? release.time : null };
  }
  function releaseInspectionWorker(s, reason, message) {
    // A terminal can complete the loop from the adjacent room. The escape
    // belongs to the arena scene, including when its viewer is a guest.
    var arena = s.room.index === 2 ? s : splitRoomData(s, 2);
    var events = arena.combatEvents || (arena.combatEvents = []);
    events.push({ id: id(s, 'event-'), type: 'story-worker-released', time: s.time,
      reason: reason, x: INSPECTION_WORKER.x, y: INSPECTION_WORKER.y });
    if (events.length > 24) events.shift();
    arena.message = message;
    arena.messageTime = 5;
  }
  function storySurveyor(s) {
    var room = s.room.index === 2 ? s : s.roomData[2];
    return room && room.enemies.find(function (e) { return e.kind === 'surveyor' && e.storyBoss && e.hp > 0; });
  }
  function linkSurveyor(s, actor, target) {
    var c = s.chapter, boss = storySurveyor(s);
    if (!boss || c.phase === 'down' || c.link >= 2) return false;
    if (c.link === 1 && c.linkLeft > 0) {
      if (c.anchor !== s.room.index) {
        s.message = '这边已经合上了。去另一头。'; s.messageTime = 3; return false;
      }
      c.link = 2; c.linkLeft = 6; c.hung = -1; c.anchor = -1;
      boss.stagger = Math.max(boss.stagger, 1.5);
      boss.attackCd = Math.max(boss.attackCd, 0.7);
      boss.windup = 0; boss.chargeTime = 0; boss.attack = '';
      if (s.room.index === 2) openWeakpoint(s, boss, actor.id, 'counter', c.linkLeft);
      else boss.weakTime = c.linkLeft;
      if (s.railAlly && s.railAlly.task === 'wire') s.railAlly.task = 'follow';
      if (c.clues.indexOf('worker-freed') < 0) {
        storyRemember(s, 'worker-freed');
        var outsideLine = actor === s.railAlly ? '阿禾：我这边合了。你看一眼，他下来没？' : '我这边合了。你看一眼，他下来没？';
        releaseInspectionWorker(s, 'recognized', '脚着地了。走！');
        if (s.playerRooms) {
          var outsideScene = splitRoomData(s, 1);
          outsideScene.message = outsideLine;
          outsideScene.messageTime = 5;
          // The ally report would paint the outer line over the courtyard.
          // The inner player has to keep the landing line.
          if (s.room.index !== 2) { s.message = outsideLine; s.messageTime = 5; }
        } else if (s.room.index !== 2) {
          s.message = outsideLine;
          railAllyReport(s, outsideLine);
        } else {
          s.message = '阿禾：我这边合了。脚着地了。走！';
          railAllyReport(s, s.message);
        }
      } else {
        railAllyReport(s, actor === s.railAlly ? '阿禾：合上了！趁现在打它露出来的护舱。' :
          '护舱打开了。趁它还没合上，打！');
      }
      return true;
    }
    c.link = 1; c.linkLeft = 12; c.hung = s.room.index; c.anchor = target.pair;
    if (s.playerCount < 2 && s.railAlly && !s.railAlly.downed) {
      s.railAlly.task = 'wire';
      s.message = s.room.index === 2 ? '阿禾：我去另一头。你看着检线官。' : '阿禾：我进庭里看着他。你把这边合稳。';
    } else s.message = '这一头合上了。十二秒内到另一头。';
    s.messageTime = 4;
    return true;
  }
  function syncStory(s) {
    var c = s.chapter, playing = s.status === 'playing';
    if (playing && c.phase !== 'down' && c.phase !== 'choice' && c.phase !== 'boss') c.phase = c.clues.length ? 'mid' : 'arrive';
    s.mission.phase = c.phase; s.mission.progress = s.status === 'won' ? 1 : 0;
    s.rooms.forEach(function (room) { if (room.secret) room.discovered = room.visited || storyNeed(s, room); });
    s.portals.forEach(function (gate) { gate.active = storyGate(s, s.room.index, gate.target); });
    s.doors.forEach(function (door) {
      var portal = s.portals.find(function (p) { return door.id === 'door-' + p.direction; });
      if (portal) { door.locked = !portal.active; door.label = door.locked ? '这边还没开' : '往前走'; }
    });
    if (storyCanal(s)) {
      var geometry = storyCanalGeometry(s.walls, s.props, c.water > 0);
      s.walls = geometry.walls;
      s.props = geometry.props;
    }
    if (storyCartSection(s)) {
      var drive = s.interactables.find(function (q) { return q.kind === 'story-drive'; });
      if (c.cartRoom !== s.room.index || storyCartArrived(c)) {
        if (drive) s.interactables = s.interactables.filter(function (q) { return q !== drive; });
      } else {
        if (!drive) {
          drive = { id: 'story-cart-drive', kind: 'story-drive', y: 358, r: 26, used: false };
          s.interactables = s.interactables.concat(drive);
        }
        drive.x = c.cartX;
        drive.active = playing && c.cartHp > 0;
        drive.label = c.clues.indexOf('rolling') >= 0 ? '停车' : '开车';
      }
    }
    s.interactables.forEach(function (q) {
      if (q.kind === 'story-note') { q.used = c.clues.indexOf(q.clueId) >= 0; q.active = !q.used; }
      if (c.id === 'chapter3_4' && q.kind === 'story-link') {
        q.active = playing && c.phase !== 'down' && c.link !== 2 && (c.link !== 1 || c.anchor === s.room.index);
        q.description = c.phase === 'down' ? '检线官已经停机。' :
          c.link === 2 ? '护舱已经打开。' : c.link === 1 && c.anchor !== s.room.index ? '这一头已合上，另一头还没动。' : '';
      }
      if (q.kind === 'story-lamp') q.active = playing && !q.used && c.lamp !== q.lamp;
      if (c.id === 'chapter5_2' && q.kind === 'story-order') {
        q.description = finaleOrderBlock(s, q);
        q.active = playing && !q.description;
      }
      if (c.id === 'chapter5_2' && q.kind === 'story-switch') {
        q.description = finaleConsoleBlock(s);
        q.active = playing && !q.description;
        q.label = q.active ? '开启授权（16 秒）' : '脉冲终端';
      }
      if (q.kind === 'story-goal') {
        q.active = playing && !q.used && (!q.needClue || c.clues.indexOf(q.needClue) >= 0) && (!q.needDown || c.phase === 'down' || c.phase === 'choice');
        if (c.id === 'chapter4_2' && !storyCartArrived(c)) { q.active = false; q.description = '运芯车还没到轨尾。'; }
      }
      if (q.kind === 'story-core' && c.id === 'chapter4_4') {
        q.active = playing && !q.used && storyCartArrived(c) && c.phase === 'down';
        q.description = !storyCartArrived(c) ? '先把运芯车送到泄压台。' : '先击退总归炉者。';
      }
      if (q.kind === 'story-vent') q.active = playing && s.enemies.some(function (e) { return e.storyBoss && e.hp > 0; });
      if (q.kind === 'story-device') { q.active = playing; q.used = false; }
    });
  }
  function storyWin(s) {
    var def = storyDef(s);
    s.message = def && def.endWin || '这一节走完了。';
    finish(s, 'won');
  }
  function interactStory(s, p, target) {
    var c = s.chapter, book = storyBook();
    if (!target || target.used && target.kind !== 'story-lantern' && target.kind !== 'story-valve' && target.kind !== 'story-drive' && target.kind !== 'story-smash') return false;
    if (target.kind === 'story-device') {
      var devices = deviceBook();
      if (!devices || !foxSight(s, p, target, 3)) return false;
      var armed = devices.arm(s, target, p, {
        pulseHigh: function () { return storyPulseHigh(s); },
        window: function () { return finaleWindow(s); }
      });
      if (armed) devices.tick(s, deviceApi(s));
      return armed;
    }
    if (target.kind === 'story-note' || target.kind === 'story-talk' || target.kind === 'story-home') {
      var clue = target.kind === 'story-home' ? (s.unlocks && s.unlocks.dawnEnding === 'true' ? 'home-true' : s.unlocks && s.unlocks.dawnEnding === 'ash' ? 'home-ash' : 'home-normal') : target.clueId;
      var noted = book && book.note(clue);
      storyRemember(s, clue);
      target.used = target.kind === 'story-note';
      s.message = noted ? noted.title + '：' + noted.text : target.label;
      s.messageTime = 8;
      event(s, 'chapter-note', { clueId: clue, title: noted ? noted.title : target.label, text: noted ? noted.text : '', playerId: p.id, x: target.x, y: target.y });
      return true;
    }
    if (target.kind === 'story-lantern' || target.kind === 'story-flame') {
      if (c.hung === s.room.index) { c.hung = -1; c.bearer = p.id; c.lit = c.oil > 0; s.message = '灯又在手里了。'; }
      else if (c.bearer === p.id && c.lit) { c.hung = s.room.index; c.bearer = ''; s.message = '灯挂在这儿。暗处的路留给另一人。'; }
      else { c.oil = Math.max(c.oil, 78); c.lit = true; c.bearer = p.id; c.hung = -1; s.message = '灯在手里。风会吹，油会尽，E 可以点灭。'; }
      s.messageTime = 4; return true;
    }
    if (target.kind === 'story-oil') {
      c.oil = Math.min(100, Math.max(c.oil, 0) + 55);
      s.message = '灯油补上了。'; s.messageTime = 3; burst(s, 'spark', target.x, target.y, '#9fd4c8', 8); return true;
    }
    if (target.kind === 'story-valve') {
      if (c.id === 'chapter3' && c.water === 2 && livingParty(s).some(function (actor) {
        var roomIndex = actor === s.railAlly ? actor.roomIndex : s.playerRooms ? s.playerRooms[actor.id] : s.room.index;
        return roomIndex === 1 && actor.x + actor.r > 390 && actor.x - actor.r < 570;
      })) {
        s.message = '先让桥上的人上岸，再泄水。'; s.messageTime = 3; return false;
      }
      c.water = (c.water + 1) % 3;
      s.message = c.id === 'chapter3' ? (c.water === 0 ? '水退了。西岸底舱的门露出来了。' :
        c.water === 1 ? '浮箱接成了桥，可以去东岸。' : '水漫进前面的漂箱廊，浸线机会短路。') :
        c.water === 0 ? '水退了。' : c.water === 1 ? '水位升了一格。' : '水漫进低处，提灯别沾水。';
      s.messageTime = 4; burst(s, 'steam', target.x, target.y, '#8ec9d4', 10); return true;
    }
    if (target.kind === 'story-flash') {
      c.link = 1; c.linkLeft = 20; c.anchor = -1;
      s.message = '三短一长打出去了。闸下趁这二十秒读码。'; s.messageTime = 4; return true;
    }
    if (target.kind === 'story-read') {
      if (c.link < 1 || c.linkLeft <= 0) {
        if (s.playerCount < 2 && s.railAlly && target.pair >= 0) {
          s.railAlly.task = 'signal'; c.anchor = target.pair;
          s.message = '阿禾：我上塔打灯讯。你留在闸下。'; s.messageTime = 4; return true;
        }
        s.message = '塔上还没有三短一长。'; s.messageTime = 3; return false;
      }
      storyRemember(s, 'code-set');
      s.message = '闸开了。灯讯对上了。'; s.messageTime = 4; return true;
    }
    if (target.kind === 'story-link' && c.id === 'chapter3_4') return linkSurveyor(s, p, target);
    if (target.kind === 'story-link' || target.kind === 'story-tune') {
      if (c.link >= 2) { s.message = '这一头已经接上了。'; s.messageTime = 2; return true; }
      if (c.link === 1 && c.linkLeft > 0 && c.hung !== s.room.index && c.hung >= 0) {
        c.link = 2; c.anchor = -1;
        s.message = '两端在同一拍里合上了。'; s.messageTime = 4; return true;
      }
      c.link = 1; c.linkLeft = target.kind === 'story-tune' ? 12 : 8; c.hung = s.room.index;
      if (s.playerCount < 2 && s.railAlly && target.pair >= 0) {
        s.railAlly.task = 'wire'; c.anchor = target.pair;
        s.message = target.kind === 'story-tune' ? '阿禾：你按刻度，我去转锁。' : '阿禾去对端了。窗口很短。';
      } else s.message = '这一端按下了。对端要在窗口里合上。';
      s.messageTime = 4; return true;
    }
    if (target.kind === 'story-switch') {
      if (c.id === 'chapter5_2') {
        var consoleBlock = finaleConsoleBlock(s);
        if (consoleBlock) { s.message = consoleBlock; s.messageTime = 3; return false; }
        c.link = 2; c.linkLeft = 16;
        s.message = '总炉授权打开了。十六秒内回总炉之心下令。'; s.messageTime = 5;
        return true;
      }
      if (c.id === 'chapter4_2' && s.room.index === 0) {
        if (c.cartRoom !== 0) { s.message = '车已经过了道岔。'; s.messageTime = 3; return false; }
        c.anchor = target.pair;
        s.message = c.anchor === 2 ? '道岔已转向下轨。' : '道岔已转向上轨。';
        s.messageTime = 3; return true;
      }
      if (storyPulseHigh(s)) { s.message = '高潮还没过去。炉口此刻吞火。'; s.messageTime = 3; return false; }
      storyRemember(s, 'code-set');
      s.message = c.id === 'chapter4_2' ? '低潮。炉口开了。衡石压住车尾这一拍，发车还是你来。错过就等下一轮。' : '低潮。炉口开了，快过。';
      s.messageTime = 3; return true;
    }
    if (target.kind === 'story-drive') {
      if (!storyCartSection(s) || c.cartRoom !== s.room.index || storyCartArrived(c)) return false;
      var moving = c.clues.indexOf('rolling') < 0;
      if (moving && c.id === 'chapter4_2' && c.cartRoom === 0 && c.anchor < 0) c.anchor = 1;
      storyCartMoving(c, moving);
      s.message = moving ? '陶铆：走。你们盯着脉冲。' : '陶铆：车停下了。';
      s.messageTime = 3; return true;
    }
    if (target.kind === 'story-trial') {
      target.readyAt = s.time + 1.35;
      s.message = '中继亮了一下。远处下一站还是暗的。松开闸，它退回待命。';
      s.messageTime = 4;
      burst(s, 'spark', target.x, target.y, '#f0d7a2', 8);
      return true;
    }
    if (target.kind === 'story-core') {
      storyRemember(s, 'core-taken');
      s.message = c.id === 'chapter4' ? '主芯离座。远处红灯一盏接一盏转过来。' : '主芯离开炉座了。该醒的都会醒。';
      s.messageTime = 4;
      burst(s, 'spark', target.x, target.y, '#ffb067', 12); target.used = true; target.active = false; return true;
    }
    if (target.kind === 'story-vent') {
      var foe = s.enemies.filter(function (e) { return e.storyBoss && e.hp > 0; }).sort(function (a, b) { return dist(a, target) - dist(b, target); })[0];
      if (!foe || dist(foe, target) > 190) { s.message = '等它靠近泄压口。'; s.messageTime = 2; return false; }
      openWeakpoint(s, foe, p.id, 'counter', 3.4);
      s.message = '护板松了。趁这一拍打。'; s.messageTime = 3; return true;
    }
    if (target.kind === 'story-bark') {
      if (!storyFox(s)) { s.message = '灰尾狐不在身边，这声只能自己忍住。'; s.messageTime = 3; return false; }
      s.rooms.forEach(function (room) {
        if (!room.listen) return;
        var list = room.index === s.room.index ? s.enemies : (s.roomData[room.index] && s.roomData[room.index].enemies) || [];
        list.forEach(function (e) { if (e.storyRole === 'listen' && e.hp > 0) { e.stun = 3.2; e.x = 180; e.y = 460; } });
      });
      s.message = '灰尾狐叫了一声。听声的机器追了过去。你的脚步还是要轻。'; s.messageTime = 4; return true;
    }
    if (target.kind === 'story-supply') {
      if (target.used) return false;
      target.used = true; target.active = false;
      livingParty(s).forEach(function (q) { q.hp = Math.min(q.maxHp, q.hp + 3); });
      s.message = '小穗留下的给养。全队恢复 3 点。'; s.messageTime = 3; return true;
    }
    if (target.kind === 'story-cabinet') {
      storyRemember(s, 'cabinet-lit');
      if (c.id === 'chapter5_3') {
        var dawn = s.unlocks && s.unlocks.dawnEnding;
        s.message = dawn === 'true' ? '这一站应了。蓝灯和金灯都还在叫。' :
          dawn === 'ash' ? '灯口是冷的。这一路没有应答。' : '营灯还在。中间的站没有应。';
      } else s.message = '有一格灯亮了。不点也出得去。';
      s.messageTime = 3; return true;
    }
    if (target.kind === 'story-lamp') {
      if (!target.lamp || c.lamp === target.lamp) return false;
      c.lamp = target.lamp; target.used = true; target.active = false;
      var names = { wellblue: '盲井里的蓝焰', archive: '登记库里的识别晶', unlisted: '检修班的灯芯', private: '陶铆私藏的灯芯', echo: '回声祠的芯' };
      s.message = '收下了' + (names[target.lamp] || '一枚灯芯') + '。它会计入七灯。'; s.messageTime = 4;
      burst(s, 'spark', target.x, target.y, '#9ecbff', 12); return true;
    }
    if (target.kind === 'story-relic' && target.relic) {
      if (s.runBuffs.indexOf(target.relic) < 0 && s.runBuffs.length < 10) s.runBuffs.push(target.relic);
      target.used = true; target.active = false;
      var labels = { bluehood: '蓝焰罩', moss: '隔水苔', windfeather: '听风羽', pulsering: '脉同步环' };
      s.message = (labels[target.relic] || '遗物') + '并入这一局。'; s.messageTime = 3; return true;
    }
    if (target.kind === 'story-order') {
      var blocked = finaleOrderBlock(s, target);
      if (blocked) { s.message = blocked; s.messageTime = 4; return false; }
      c.ending = target.ending;
      s.message = target.ending === 'true' ? '重明令送进去了。灯路会重新认人。' : '完结令送进去了。回收停，总炉封上。';
      storyWin(s); return true;
    }
    if (target.kind === 'story-smash') {
      if (c.ending !== 'warn') {
        c.ending = 'warn';
        if (c.phase !== 'down') c.phase = 'choice';
        var warning = book && book.note('ash-warn');
        s.message = warning ? warning.text : '再确认一次。这一下会灭掉许多灯。';
        s.messageTime = 8; return true;
      }
      c.ending = 'ash';
      s.message = '炉心碎了。回收停了，很多灯也灭了。';
      storyWin(s); return true;
    }
    if (target.kind === 'story-skip' || target.kind === 'story-goal') {
      if (target.kind === 'story-goal' && !target.active) {
        s.message = target.needClue ? '话还没听完。' : '还没到离开的时候。'; s.messageTime = 3; return false;
      }
      if (s.mission.id === 'chapter5_3' && s.unlocks && /^(true|normal|ash)$/.test(s.unlocks.dawnEnding || '')) c.ending = s.unlocks.dawnEnding === 'true' ? 'true' : s.unlocks.dawnEnding === 'ash' ? 'ash' : 'normal';
      storyWin(s); return true;
    }
    if (target.kind === 'story-air') { s.message = '气窝里能换一口气。别在深水里久留。'; s.messageTime = 2; return true; }
    return false;
  }
  function deviceApi(s) {
    return {
      dist: dist,
      open: function (enemy, owner, source, duration) { openWeakpoint(s, enemy, owner, source, duration); }
    };
  }
  function updateStory(s, dt) {
    if (!isStory(s) || s.status !== 'playing') return;
    var devices = deviceBook();
    if (devices) devices.tick(s, deviceApi(s));
    var c = s.chapter, globalStep = !s._split || !s._split.active || s._split.advanceGlobals;
    if (globalStep) {
      if (c.lit && c.oil > 0) {
        var rate = 7;
        if (hasPreparation(s, c.bearer || 'p1', 'lampOil') || hasPreparation(s, 'p2', 'lampOil')) rate = 3.5;
        c.oil = Math.max(0, Math.min(100, c.oil - rate * dt));
        if (c.oil <= 0) { c.lit = false; s.message = '灯油尽了。'; s.messageTime = 3; }
      }
      if (c.linkLeft > 0) {
        c.linkLeft = Math.max(0, c.linkLeft - dt);
        if (c.id === 'chapter3_4') {
          // The window elapses even if nobody is currently in the arena.
          var surveyor = c.link === 2 ? storySurveyor(s) : null;
          if (surveyor) surveyor.weakTime = c.linkLeft;
          if (c.linkLeft <= 0) {
            c.link = 0; c.anchor = -1; c.hung = -1;
            if (s.railAlly && s.railAlly.task === 'wire') s.railAlly.task = 'follow';
          }
        }
        if (c.id === 'chapter5_2' && c.link === 2 && c.linkLeft <= 0) c.link = 0;
        if (c.link === 1 && c.linkLeft <= 0) { c.link = 0; c.anchor = -1; if (c.hung >= 0 && s.mission.id.indexOf('chapter2') !== 0) c.hung = -1; }
      }
      c.pulse = (c.pulse + dt) % 7;
      advanceStoryCart(s, dt);
      if (s.status !== 'playing') return;
    }
    if (s.room.wind && c.lit && globalStep) {
      var gust = Math.floor(s.elapsed / 8);
      if (gust > 0 && s.elapsed - gust * 8 < dt + 0.001) { c.lit = false; s.message = '风把灯吹灭了。'; s.messageTime = 3; }
    }
    if (s.room.deep && c.water >= 2) {
      var wet = aliveCombatants(s).filter(function (actor) { return storyInDeepWater(s, actor); });
      wet.forEach(function (actor) {
        var moss = s.runBuffs && s.runBuffs.indexOf('moss') >= 0;
        if (!moss && Math.floor(s.elapsed * 2) !== Math.floor((s.elapsed - dt) * 2)) damagePlayer(s, actor, 1, 'fire');
      });
      if (c.lit && wet.some(function (actor) { return actor.id === c.bearer; })) {
        c.lit = false; s.message = '深水把提灯浇灭了。'; s.messageTime = 3;
      }
    }
  }
  function storyFoe(s, e, p, dt) {
    var c = s.chapter;
    if (e.storyRole === 'shade' && e.kind !== 'shadeling' && s.room.dark && storyInLight(s, p)) return true;
    if (e.storyRole === 'snuff' && e.kind !== 'mistwarden' && c.lit && dist(e, p) < 84) {
      c.lit = false; c.oil = Math.max(0, c.oil - 10);
      s.message = '雾巡卫把灯吹灭了。'; s.messageTime = 2;
    }
    if (e.storyRole === 'listen' && !c.alerted && p.sneaking && p.dashTime <= 0) return true;
    if (e.storyRole === 'seek' && c.hung === s.room.index) {
      var light = storyLightOf(s);
      var fooled = s.decoys.some(function (d) { return noticesDecoy(e, d) && dist(d, e) < 760; });
      if (light && !fooled && dist(e, light) > 40) {
        var dx = light.x - e.x, dy = light.y - e.y, span = len(dx, dy) || 1;
        move(s, e, dx / span * e.speed * dt, dy / span * e.speed * dt, false);
        e.facing = Math.atan2(dy, dx);
        return true;
      }
    }
    if (e.storyRole === 'echo' && e.kind !== 'echoguard' && c.lit && e.stagger <= 0 && e.weakTime <= 0 && Math.floor(s.elapsed) % 5 === 0 && s.elapsed - Math.floor(s.elapsed) < dt + 0.001) {
      e.x = clamp(p.x + (e.x < p.x ? -90 : 90), 70, W - 70);
      e.y = clamp(p.y, 70, H - 70);
    }
    if (e.storyBoss && e.storyRole === 'lost' && s.unlocks && s.unlocks.archive && e.attackCd > 2) {
      s.message = '它停了半拍，像是快要认出人来。'; s.messageTime = 3;
    }
    return false;
  }
  function storyAllyGoal(s, ally) {
    var c = s.chapter, owner = partyPlayers(s).p1;
    if (c.id === 'chapter3_4' && ally.task === 'wire') {
      if (c.link === 1 && c.anchor >= 0 && c.phase !== 'down') {
        var surveyorTerminal = ally.roomIndex === c.anchor ?
          s.interactables.find(function (q) { return q.kind === 'story-link' && q.active; }) : null;
        if (!surveyorTerminal) return { roomIndex: c.anchor, x: 480, y: 300, combat: false };
        if (dist(ally, surveyorTerminal) >= 68 || !foxSight(s, ally, surveyorTerminal, 3))
          return { roomIndex: c.anchor, x: surveyorTerminal.x, y: surveyorTerminal.y, combat: false };
        linkSurveyor(s, ally, surveyorTerminal);
      }
      ally.task = 'follow';
    }
    if ((ally.task === 'signal' || ally.task === 'wire') && c.anchor >= 0) {
      if (ally.roomIndex === c.anchor) {
        if (ally.task === 'signal') {
          c.link = 1; c.linkLeft = 20; ally.task = 'follow'; c.anchor = -1;
          railAllyReport(s, '阿禾：三短一长，打过了。你开闸。');
        } else if (c.link === 1 && c.linkLeft > 0) {
          c.link = 2; ally.task = 'follow'; c.anchor = -1;
          railAllyReport(s, '阿禾：对端合上了。');
        }
      }
      if ((ally.task === 'signal' || ally.task === 'wire') && c.anchor >= 0) return { roomIndex: c.anchor, x: 480, y: 300, combat: true };
    }
    if (!owner) return { roomIndex: ally.roomIndex, x: ally.x, y: ally.y, combat: false };
    var direction = owner.moving ? Math.atan2(owner.vy, owner.vx) : owner.facing;
    return { roomIndex: s.playerRooms ? s.playerRooms.p1 : s.room.index, x: owner.x - Math.cos(direction) * 64,
      y: owner.y - Math.sin(direction) * 64, combat: true };
  }
  function tagExpeditionMoods(s) {
    var moods = s.unlocks && s.unlocks.moods;
    if (!Array.isArray(moods) || !moods.length) return;
    var plain = s.rooms.filter(function (r) { return r.kind === 'battle' && !r.elite && !r.eventKind && r.encounter; })
      .concat(s.rooms.filter(function (r) { return r.kind === 'refuge'; }));
    moods.forEach(function (mood, index) { if (plain[index] && /^(dark|flood|pulse)$/.test(mood)) plain[index].mood = mood; });
  }

  function create(options) {
    options = options || {};
    var seed = finite(Number(options.seed), Date.now()) >>> 0;
    var mode = ['chapter', 'hunt', 'relay', 'random', 'rescue'].indexOf(options.mode) >= 0 ? options.mode : 'story';
    var storyMission = mode === 'chapter' && storyBook() && storyBook().chapter(options.mission);
    var missionId = mode === 'chapter' ? (['chapter1', 'chapter1_2', 'chapter1_3', 'chapter1_4', 'chapter1_5'].indexOf(options.mission) >= 0 || storyMission ? options.mission : 'chapter1') : ['hunt', 'relay', 'rescue'].indexOf(mode) >= 0 ? 'salvage' : mode === 'random' ? 'ember' : /^(ember|salvage|holdout)$/.test(options.mission) ? options.mission : 'ember';
    if (storyMission && !MISSIONS[missionId]) MISSIONS[missionId] = { id: missionId, name: storyMission.name, goal: storyMission.goal, total: 1, coins: storyMission.coins };
    var missionDef = MISSIONS[missionId];
    var hostUpgrades = options.practice ? [] : campUpgrades(options.camp);
    var partnerUpgrades = options.practice ? [] : campUpgrades(options.partnerCamp);
    var startingRelic = hostUpgrades.indexOf('relicCase') >= 0 && options.camp && Object.keys(BUFFS).indexOf(options.camp.startingRelic) >= 0 ? options.camp.startingRelic : null;
    var s = { version: 1, combatVersion: 1, contentVersion: 1, weaponVersion: 1, tacticsVersion: 1, practice: !!options.practice, mode: mode, width: W, height: H, seed: seed, rng: seed || 1, serial: 0,
      time: 0, elapsed: 0, status: 'playing', loadout: options.practice || options.loadout === 'blade' ? 'blade' : resolveRanged(options.loadout),
      meleeLoadout: 'blade',
      partnerMeleeLoadout: 'blade',
      rangedLoadout: options.practice ? 'pistol' : resolveRanged(options.rangedLoadout != null ? options.rangedLoadout : options.loadout),
      difficulty: ['chapter', 'hunt', 'relay', 'rescue'].indexOf(mode) >= 0 ? 1 : Number(options.difficulty) === 2 ? 2 : 1,
      mission: { id: missionId, name: missionDef.name, goal: missionDef.goal, progress: 0,
        total: missionDef.total, phase: 'travel', wave: 0, waves: 3, caches: [], started: false, prep: 0 },
      preparations: { p1: { upgrades: hostUpgrades }, p2: { upgrades: partnerUpgrades }, startingRelic: startingRelic },
      runBuffs: startingRelic ? [startingRelic] : [], runUpgrades: { tempered: false }, relicRooms: [], interactables: [], decoys: [], roomEvent: null,
      companions: [], foxRescue: null,
      unlocks: clone(options.unlocks || {}), playerCount: 0, players: {}, enemies: [], bullets: [], props: [],
      particles: [], events: [], combatEvents: [], walls: [], doors: [], portals: [], fires: [], switches: [], pickups: [], fountains: [],
      room: null, roomData: {}, rooms: ROOM_DEFS.map(function (r, i) {
        return { index: i, id: r.id, name: r.name, kind: r.kind,
          cleared: r.kind === 'camp', visited: false, discovered: r.kind !== 'secret' };
      }), travelCd: 0, secretOpened: false, secretCleared: false, reward: null, rewardGranted: false,
      stats: { kills: 0, damage: 0, revives: 0, barrels: 0, fires: 0, rooms: 0 },
      hint: '', objective: '', message: '', messageTime: 0 };
    if (missionId === 'salvage') { s.rooms[4].name = '水闸撤离点'; s.rooms[4].kind = 'extraction'; }
    if (missionId === 'holdout') { s.rooms[1].name = '长夜信标庭院'; s.rooms[1].kind = 'holdout'; }
    addPlayer(s, 'p1', options.companion);
    if (options.players === 2) addPlayer(s, 'p2', options.partnerCompanion);
    if (s.practice) {
      s.mode = 'story';
      s.practiceParries = 0;
      s.rooms = [{ index: 0, id: 'blade-trial', name: '听刃试炼', kind: 'practice', cleared: false, visited: false, discovered: true }];
      var master = enemy(s, 'duelist', 590, 300); master.elite = true; master.hp = master.maxHp = 36;
      s.roomData[0] = { walls: [rect(0, 0, W, 28), rect(0, H - 28, W, 28), rect(0, 0, 28, H), rect(W - 28, 0, 28, H)],
        doors: [], portals: [], props: [], enemies: [master], fires: [], switches: [], pickups: [], fountains: [], interactables: [] };
      s.mission.name = '听刃试炼'; s.mission.goal = '击败持刀守卫';
    } else if (mode === 'chapter') {
      if (storyBook() && storyBook().chapter(missionId)) createStory(s);
      else if (missionId === 'chapter1_5') createTrainChapter(s);
      else if (missionId === 'chapter1_4') createRouteChapter(s);
      else if (missionId === 'chapter1_3') createRailChapter(s);
      else if (missionId === 'chapter1_2') createTimber(s);
      else createChapter(s);
    }
    else if (mode === 'hunt') createHunt(s);
    else if (mode === 'relay') createRelay(s);
    else if (mode === 'rescue') createRescue(s);
    else if (mode === 'random') createExploration(s);
    enterRoom(s, 0, true);
    if (!s.practice && (s.playerCount === 2 || s.railAlly)) enableSplitRooms(s);
    return s;
  }
  function addChapterRoutes(s, room, data, prefix, gateOpen, openLabel, lockedLabel) {
    var exits = {};
    room.neighbors.forEach(function (index) {
      var next = s.rooms[index], dx = next.gx - room.gx, dy = next.gy - room.gy, active = gateOpen(index);
      var direction = dx > 0 ? 'east' : dx < 0 ? 'west' : dy > 0 ? 'south' : 'north';
      exits[direction] = true;
      data.portals.push({ id: prefix + room.index + '-' + index, x: dx ? dx > 0 ? 884 : 76 : 480,
        y: dy ? dy > 0 ? 524 : 76 : 300, r: 27, target: index, direction: direction,
        active: active, label: next.name });
      data.doors.push({ id: 'door-' + direction, x: dx ? dx > 0 ? 916 : 28 : 436,
        y: dy ? dy > 0 ? 556 : 28 : 256, w: dx ? 16 : 88, h: dy ? 16 : 88,
        locked: !active, label: active ? openLabel : lockedLabel });
    });
    ['north', 'south'].forEach(function (edge) {
      var y = edge === 'north' ? 0 : H - 28;
      if (exits[edge]) data.walls.push(rect(0, y, 424, 28), rect(536, y, W - 536, 28));
      else data.walls.push(rect(0, y, W, 28));
    });
    ['west', 'east'].forEach(function (edge) {
      var x = edge === 'west' ? 0 : W - 28;
      if (exits[edge]) data.walls.push(rect(x, 0, 28, 244), rect(x, 356, 28, H - 356));
      else data.walls.push(rect(x, 0, 28, H));
    });
  }
  var OPENING_SIGNAL = { x: 355, y: 220 }, SIGNAL_OUT_AT = 2.4;
  var CHAPTER_WASH = { x: 398, y: 310, r: 126 }, CHAPTER_WASH_TIME = 2.1, CHAPTER_WASH_COOLDOWN = 5.5;
  function isChapterOpening(s) {
    return s && s.mode === 'chapter' && s.chapter && s.chapter.id === 'chapter1';
  }
  function chapterWashValve(s) {
    return s.room.index === 1 && s.interactables.find(function (q) { return q.kind === 'chapter-wash'; });
  }
  function chapterOpeningView(s) {
    if (!isChapterOpening(s)) return null;
    if (s.room.index === 0) {
      var out = s.elapsed >= SIGNAL_OUT_AT || s.chapter.fireTaken;
      return { signal: { x: OPENING_SIGNAL.x, y: OPENING_SIGNAL.y, out: out,
        lit: !out && Math.floor(s.elapsed * 5) % 2 === 0,
        dimming: out && s.elapsed >= SIGNAL_OUT_AT && s.elapsed < SIGNAL_OUT_AT + 0.7 } };
    }
    var valve = chapterWashValve(s);
    if (!valve) return null;
    return { wash: { x: CHAPTER_WASH.x, y: CHAPTER_WASH.y, r: CHAPTER_WASH.r,
      active: s.time < valve.sprayUntil, ready: s.time >= valve.readyAt } };
  }
  function splashChapterWash(s, valve) {
    if (s.time >= valve.sprayUntil) return;
    var hit = false;
    s.enemies.forEach(function (e) {
      if (e.hp <= 0 || e.kind !== 'chaser') return;
      if (e.stun <= 0) e.washLean = 0;
      if (e.chapterWashedAt === valve.sprayUntil || dist(e, CHAPTER_WASH) > CHAPTER_WASH.r) return;
      e.chapterWashedAt = valve.sprayUntil;
      e.alerted = true;
      e.windup = 0; e.chargeTime = 0; e.rhythm = null;
      e.washLean = 1;
      e.facing = 0;
      move(s, e, 48, 0, false);
      e.stun = Math.max(finite(e.stun, 0), 1.15);
      e.attackCd = Math.max(finite(e.attackCd, 0), 1.15);
      openWeakpoint(s, e, null, 'counter', Math.max(finite(e.weakTime, 0), 1.8));
      burst(s, 'steam', e.x, e.y + e.r * 0.7, '#d7f6f8', 7);
      burst(s, 'steam', e.x, e.y, '#a9d8de', 5);
      hit = true;
    });
    if (hit) { s.message = '冷水打在刀兵脚上，它朝水流那边踉跄。趁它没站稳，打！'; s.messageTime = 2.5; }
  }
  function updateChapterOpening(s, dt) {
    if (!isChapterOpening(s)) return;
    if (s.room.index === 0 && !s.chapter.fireTaken && s.elapsed >= SIGNAL_OUT_AT && s.elapsed - dt < SIGNAL_OUT_AT) {
      s.message = '守灯人：求援灯灭了。沿工坊那条路去，采集队还在等火。';
      s.messageTime = 4;
      event(s, 'chapter-signal-out', { x: OPENING_SIGNAL.x, y: OPENING_SIGNAL.y });
    }
    var valve = chapterWashValve(s);
    if (!valve) return;
    splashChapterWash(s, valve);
    s.enemies.forEach(function (e) { if (e.stun <= 0) e.washLean = 0; });
    if (valve.sprayUntil > 0 && s.time >= valve.sprayUntil && valve.flowNoted !== valve.sprayUntil) {
      valve.flowNoted = valve.sprayUntil;
      var soaked = s.enemies.some(function (e) { return e.chapterWashedAt === valve.sprayUntil; });
      if (!soaked) { s.message = '水冲过了空地。等阀门回压，再把刀兵引进水圈。'; s.messageTime = 2.6; }
    }
  }
  function createChapter(s) {
    var definitions = [
      ['归途灯营地', 'camp', 0, 0, [1]], ['工坊外庭', 'battle', 1, 0, [0, 2, 6]],
      ['苔火工坊', 'battle', 2, 0, [1, 3, 5]], ['冷却水闸', 'puzzle', 2, 1, [2, 4]],
      ['备用炉心大厅', 'boss', 3, 1, [3]], ['旧物资仓', 'battle', 2, -1, [2, 6]],
      ['失联信号台', 'battle', 1, -1, [1, 5]]
    ];
    s.chapter = { id: 'chapter1', version: 1, phase: 'depart', clues: [], intakeOpen: false, sluiceOpen: false,
      bossDefeated: false, fireTaken: false, lampLit: false, suppliesTaken: false, beaconLit: false };
    s.rooms = definitions.map(function (d, i) {
      return { index: i, id: 'chapter1-' + i, name: d[0], kind: d[1], gx: d[2], gy: d[3],
        neighbors: d[4], cleared: !i, visited: false, discovered: true };
    });
    function item(data, kind, x, y, label, extra) {
      data.interactables.push(Object.assign({ id: 'chapter1-' + kind, kind: 'chapter-' + kind,
        x: x, y: y, r: 23, label: label, active: true, used: false }, extra || {}));
    }
    function note(data, clue, x, y) {
      var def = CHAPTER_NOTES[clue];
      item(data, 'note', x, y, '查看' + def.title, { id: 'chapter1-note-' + clue,
        clueId: clue, title: def.title, text: def.text });
    }
    function guard(data, kind, x, y, elite, relic) {
      var names = { chaser: '巡炉刀兵', shooter: '炉火枪兵', shield: '执盾守卫', charger: '搬运撞兽',
        duelist: '守刃监工', brute: '重装炉卫', pyromancer: '提灯司炉者', boss: '炉心守卫' };
      var foe = enemy(s, kind, x, y); foe.name = names[kind];
      if (elite) { foe.elite = true; foe.relicBuff = relic; }
      data.enemies.push(foe); return foe;
    }
    s.rooms.forEach(function (room) {
      var data = { walls: [], doors: [], portals: [], props: [], enemies: [], fires: [],
        switches: [], pickups: [], fountains: [], interactables: [] };
      addChapterRoutes(s, room, data, 'chapter-path-', function (to) { return to !== 4; }, '工坊通道', '冷却水闸未开');
      if (room.index === 0) {
        data.walls.push(rect(390, 120, 120, 45), rect(390, 435, 120, 45));
        item(data, 'lamp', 450, 300, '点亮归途灯', { active: false,
          description: '守灯人：请从苔火工坊借回备用火，给采集队照亮回来的路。' });
      } else if (room.index === 1) {
        data.walls.push(rect(390, 130, 55, 100));
        data.props.push(prop(s, 'crate', 370, 390), prop(s, 'barrel', 670, 425));
        // The west approach introduces one patrol before the two side guards.
        // These are sight/distance encounters, so every exit stays usable.
        var patrol = guard(data, 'chaser', 385, 300); patrol.alertRadius = 265; patrol.alerted = false;
        var gunner = guard(data, 'shooter', 755, 445); gunner.alertRadius = 265; gunner.alerted = false;
        var overseer = guard(data, 'duelist', 775, 135, true, 'riposte'); overseer.alertRadius = 180; overseer.alerted = false;
        item(data, 'wash', 268, 382, '外庭冲洗阀 · 打断巡炉刀兵', { readyAt: 0, sprayUntil: 0, flowNoted: 0 });
        note(data, 'trail', 290, 150);
      } else if (room.index === 2) {
        data.walls.push(rect(330, 140, 65, 105), rect(600, 365, 65, 105));
        data.props.push(prop(s, 'crate', 330, 325), prop(s, 'barrel', 570, 285));
        guard(data, 'shield', 630, 220); guard(data, 'shooter', 760, 440); guard(data, 'charger', 735, 140);
        note(data, 'cooling', 440, 425);
      } else if (room.index === 3) {
        data.walls.push(rect(350, 130, 80, 70));
        data.props.push(prop(s, 'crate', 420, 450), prop(s, 'barrel', 670, 350));
        guard(data, 'pyromancer', 720, 170, true, 'resonance');
        data.fires.push({ id: 'chapter-cooling-fire', x: 810, y: 300, r: 38, active: true, chapterCooling: true });
        item(data, 'sluice', 480, 355, '打开冷却水闸', { active: false, description: '水道里没水。先到北边旧物资仓抬起进水栅。' });
      } else if (room.index === 4) {
        data.walls.push(
          Object.assign(rect(120, 265, 66, 70), { id: 'core-pillar-west', corePillar: true }),
          Object.assign(rect(604, 385, 66, 70), { id: 'core-pillar-east', corePillar: true })
        );
        data.props.push(prop(s, 'barrel', 360, 420), prop(s, 'barrel', 650, 170));
        var furnace = guard(data, 'boss', 620, 300);
        furnace.coreOpeningPending = true; furnace.attackCd = 3.2;
        note(data, 'missing-core', 370, 165);
        item(data, 'fire', 680, 300, '借取备用火种', { active: false,
          description: '先稳定暴走的炉心守卫，再取出可携带的备用火种。' });
      } else if (room.index === 5) {
        data.walls.push(rect(310, 160, 65, 95), rect(580, 365, 65, 95));
        data.props.push(prop(s, 'crate', 320, 360), prop(s, 'barrel', 650, 300));
        guard(data, 'brute', 700, 210, true, 'vigor');
        item(data, 'intake', 465, 235, '抬起卡住的进水栅');
        item(data, 'supplies', 470, 370, '取用药物补给', { description: '全队恢复 3 点生命，只能取用一次。' });
      } else {
        data.walls.push(rect(360, 125, 70, 100));
        data.props.push(prop(s, 'crate', 570, 380), prop(s, 'barrel', 680, 200));
        guard(data, 'chaser', 690, 420); guard(data, 'shooter', 730, 160);
        item(data, 'beacon', 440, 350, '接通信号台', { description: '全队获得一次护盾；旧线路通向营地。' });
      }
      data.enemies.forEach(function (foe) { placeEnemyInRoom(data, foe); });
      s.roomData[room.index] = data;
    });
  }
  function syncChapter(s) {
    if (isStory(s)) { syncStory(s); return; }
    if (isTrainChapter(s)) { syncTrainChapter(s); return; }
    if (isRouteChapter(s)) { syncRouteChapter(s); return; }
    if (isTimber(s)) { syncTimber(s); return; }
    if (isRailChapter(s)) { syncRailChapter(s); return; }
    var c = s.chapter;
    if (s.status === 'playing') c.phase = c.fireTaken ? 'return' : c.sluiceOpen ? 'core' :
      s.rooms.some(function (room) { return room.index !== 0 && room.visited; }) ? 'workshop' : 'depart';
    s.mission.phase = c.phase; s.mission.progress = c.lampLit ? 1 : 0;
    s.portals.forEach(function (gate) { gate.active = gate.target !== 4 || c.sluiceOpen; });
    s.doors.forEach(function (door) { door.locked = s.room.index === 3 && door.id === 'door-east' && !c.sluiceOpen; });
    s.fires.forEach(function (fire) { if (fire.chapterCooling && c.sluiceOpen) fire.active = false; });
    s.interactables.forEach(function (q) {
      if (q.kind === 'chapter-note') { q.used = c.clues.indexOf(q.clueId) >= 0; q.active = !q.used; }
      if (q.kind === 'chapter-lamp') { q.used = c.lampLit; q.active = c.fireTaken && !q.used; }
      if (q.kind === 'chapter-fire') { q.used = c.fireTaken; q.active = c.bossDefeated && !q.used; }
      if (q.kind === 'chapter-intake') { q.used = c.intakeOpen; q.active = !q.used; }
      if (q.kind === 'chapter-sluice') { q.used = c.sluiceOpen; q.active = c.intakeOpen && !q.used; }
      if (q.kind === 'chapter-supplies') q.used = c.suppliesTaken;
      if (q.kind === 'chapter-beacon') q.used = c.beaconLit;
      if (q.kind === 'chapter-wash') {
        q.active = s.time >= q.readyAt;
        q.description = q.active ? '战斗用冲洗阀。把巡炉刀兵引进浅水，再开阀。' : s.time < q.sprayUntil ? '冷水正在冲过湿痕' : '冲洗阀正在回压';
      }
      if (q.kind.indexOf('chapter-') === 0 && q.used) q.active = false;
      if (q.kind === 'relic' && s.runBuffs.indexOf(q.buff) >= 0) { q.used = true; q.active = false; }
    });
  }
  function interactChapter(s, p, target) {
    if (isStory(s)) return interactStory(s, p, target);
    if (isTrainChapter(s)) return interactTrainChapter(s, p, target);
    if (isRouteChapter(s)) return interactRouteChapter(s, p, target);
    if (isTimber(s)) return interactTimber(s, p, target);
    if (isRailChapter(s)) return interactRailChapter(s, p, target);
    var c = s.chapter;
    if (!c || target.kind.indexOf('chapter-') !== 0 || target.used || !target.active) return false;
    if (target.kind === 'chapter-wash') {
      if (s.room.index !== 1 || s.time < target.readyAt || !foxSight(s, p, target, 3)) return false;
      target.readyAt = s.time + CHAPTER_WASH_COOLDOWN;
      target.sprayUntil = s.time + CHAPTER_WASH_TIME;
      s.message = '冷水沿着湿痕冲进外庭。刀兵踩进水里，才会被冲歪。'; s.messageTime = 2.5;
      event(s, 'chapter-wash', { playerId: p.id, x: target.x, y: target.y });
      splashChapterWash(s, target);
      syncChapter(s); setHint(s); return true;
    }
    target.used = true; target.active = false;
    if (target.kind === 'chapter-note') {
      if (c.clues.indexOf(target.clueId) < 0) c.clues.push(target.clueId);
      event(s, 'chapter-note', { clueId: target.clueId, title: target.title, text: target.text,
        playerId: p.id, x: target.x, y: target.y });
      s.message = target.title + '：' + target.text;
    } else {
      if (target.kind === 'chapter-intake') {
        c.intakeOpen = true;
        s.message = '进水栅抬起来了。管里有水声了，现在去南边开冷却水闸。';
        burst(s, 'steam', target.x, target.y, '#9bd9e3', 12);
      } else if (target.kind === 'chapter-sluice') {
        c.sluiceOpen = true;
        s.fires.forEach(function (f) { if (f.chapterCooling && f.active) { f.active = false; s.stats.fires += 1; burst(s, 'steam', f.x, f.y, '#b4d6d6', 14); } });
        s.message = '冷却水重新流动，热浪退去了。备用炉心的轰鸣从东侧传来。';
      } else if (target.kind === 'chapter-fire') {
        c.fireTaken = true;
        s.message = '备用火种已装入提灯。沿原路返回营地，采集队还在等归途灯。';
        burst(s, 'heal', target.x, target.y, '#ffd77c', 16);
      } else if (target.kind === 'chapter-lamp') {
        c.lampLit = true; c.phase = 'complete';
        event(s, 'chapter-lamp', { playerId: p.id, x: target.x, y: target.y });
        burst(s, 'heal', target.x, target.y, '#ffd77c', 30); finish(s, 'won');
        return true;
      } else if (target.kind === 'chapter-supplies') {
        c.suppliesTaken = true;
        livingParty(s).forEach(function (q) { q.hp = Math.min(q.maxHp, q.hp + 3); });
        s.message = '取出尚未损坏的药物，全队恢复 3 点生命。这些物资也能帮营地渡过今夜。';
        burst(s, 'heal', target.x, target.y, '#8ce6b0', 15);
      } else if (target.kind === 'chapter-beacon') {
        c.beaconLit = true; livingParty(s).forEach(function (q) { q.ward = 1; });
        s.message = '旧线路接通了。守灯人的声音传来：“我们看见信号了，等你们带火回来。”全队获得一次护盾。';
        burst(s, 'heal', target.x, target.y, '#a5f6e4', 15);
      } else return false;
      event(s, target.kind, { playerId: p.id, x: target.x, y: target.y });
    }
    s.messageTime = target.kind === 'chapter-note' ? 8 : 5;
    syncChapter(s); setHint(s); return true;
  }
  function isTimber(s) { return s.mode === 'chapter' && s.chapter && s.chapter.id === 'chapter1_2'; }
  function timberCartWall(c) { return { id: 'timber-cart', timberCart: true, x: 438, y: 417 - 145 * c.cart.position, w: 84, h: 56 }; }
  // Speculative slide rect only. Never inserted into a room; a blocked cart leaves the live wall as it was.
  var timberSlide = { id: 'timber-cart', timberCart: true, x: 438, y: 417, w: 84, h: 56 };
  function placeTimberCart(walls, position) {
    if (!walls) return;
    var y = 417 - 145 * position, last = walls.length - 1, wall = last >= 0 ? walls[last] : null, i;
    if (wall && wall.timberCart) {
      for (i = 0; i < last; i += 1) if (walls[i].timberCart) { wall = null; break; }
      if (wall) { if (wall.y !== y) wall.y = y; return; }
    }
    var next = [], cart = null;
    for (i = 0; i < walls.length; i += 1) {
      if (walls[i].timberCart) cart = walls[i];
      else next.push(walls[i]);
    }
    if (!cart) cart = timberCartWall({ cart: { position: position } });
    cart.id = 'timber-cart'; cart.timberCart = true; cart.x = 438; cart.y = y; cart.w = 84; cart.h = 56;
    next.push(cart);
    walls.length = 0;
    for (i = 0; i < next.length; i += 1) walls.push(next[i]);
  }
  function createTimber(s) {
    var definitions = [['信号岗','camp',0,0,[1]],['堆木道','battle',1,0,[0,2]],['绞盘棚','puzzle',2,0,[1,3,5]],
      ['塌棚','rescue',2,1,[2,4]],['装车坪','battle',3,1,[3,5]],['吊装场','boss',3,0,[2,4]]];
    s.chapter = { id:'chapter1_2', version:1, phase:'arrive', clues:[], cart:{position:0,target:0}, workerFreed:false,
      brakeSet:false, bossDefeated:false, evacuated:false, suppliesTaken:false, shortcutOpen:false };
    s.rooms = definitions.map(function(d,i){return {index:i,id:'chapter1_2-'+i,name:d[0],kind:d[1],gx:d[2],gy:d[3],neighbors:d[4],cleared:!i,visited:false,discovered:true};});
    function item(data,kind,x,y,label,extra){data.interactables.push(Object.assign({id:'timber-'+kind,kind:'timber-'+kind,x:x,y:y,r:23,label:label,active:true,used:false},extra||{}));}
    function note(data,key,x,y){var n=CHAPTER_NOTES[key];data.interactables.push({id:'timber-note-'+key,kind:'chapter-note',x:x,y:y,r:23,label:'查看'+n.title,active:true,used:false,clueId:key,title:n.title,text:n.text});}
    function guard(data,kind,x,y,elite,relic){var e=enemy(s,kind,x,y);e.name={chaser:'巡木刀兵',shooter:'木场枪兵',shield:'夹板守卫',charger:'运木撞兽',duelist:'看料监工'}[kind]||'木场守卫';if(elite){e.elite=true;e.relicBuff=relic;}data.enemies.push(e);}
    s.rooms.forEach(function(room){
      var data={walls:[],doors:[],portals:[],props:[],enemies:[],fires:[],switches:[],pickups:[],fountains:[],interactables:[]},exits={};
      room.neighbors.forEach(function(index){var next=s.rooms[index],dx=next.gx-room.gx,dy=next.gy-room.gy,dir=dx?dx>0?'east':'west':dy>0?'south':'north';exits[dir]=true;
        data.portals.push({id:'timber-path-'+room.index+'-'+index,x:dx?dx>0?884:76:480,y:dy?dy>0?524:76:300,r:27,target:index,direction:dir,active:true,label:next.name});
        data.doors.push({id:'door-'+dir,x:dx?dx>0?916:28:436,y:dy?dy>0?556:28:256,w:dx?16:88,h:dy?16:88,locked:false,label:'木场通道'});
      });
      ['north','south'].forEach(function(edge){var y=edge==='north'?0:H-28;if(exits[edge])data.walls.push(rect(0,y,424,28),rect(536,y,W-536,28));else data.walls.push(rect(0,y,W,28));});
      ['west','east'].forEach(function(edge){var x=edge==='west'?0:W-28;if(exits[edge])data.walls.push(rect(x,0,28,244),rect(x,356,28,H-356));else data.walls.push(rect(x,0,28,H));});
      if(room.index===0){data.walls.push(rect(390,135,125,55));item(data,'extraction',310,300,'接应工人返回营地',{active:false,description:'先救出塌棚工人，再让吊木守卫停下来。'});}
      if(room.index===1){data.walls.push(rect(360,360,150,45));data.props.push(prop(s,'crate',590,185),prop(s,'barrel',690,390));guard(data,'chaser',415,285);guard(data,'shooter',730,190);note(data,'timber-tracks',440,145);}
      if(room.index===2){data.walls.push(rect(330,145,90,90));data.props.push(prop(s,'crate',570,410));guard(data,'charger',690,160);guard(data,'duelist',735,430,true,'swift');}
      if(room.index===3){data.walls.push(rect(440,120,110,55),rect(420,395,155,55));item(data,'worker',650,220,'扶出被困工人',{description:'喂，外面的！走右边的空隙，别碰那根柱子！'});}
      if(room.index===4){data.walls.push(rect(320,175,70,100));data.props.push(prop(s,'crate',580,410),prop(s,'barrel',720,220));guard(data,'shield',610,280);guard(data,'shooter',750,405);item(data,'supplies',390,400,'取用急救药物');note(data,'timber-bandage',690,170);
        item(data,'brake',520,325,'落下吊机安全卡',{active:false,description:'先把塌棚里的人扶出来。吊机的安全卡就在这里。'});}
      if(room.index===5){data.walls.push(timberCartWall(s.chapter));item(data,'winch',690,410,'转动绞盘 · 拉开木车',{description:'拉开木车，南边的料门才能通。'});guard(data,'chaser',690,255);guard(data,'shooter',770,355);}
      data.enemies.forEach(function(e){placeEnemyInRoom(data,e);});s.roomData[room.index]=data;
    });
  }
  function timberGate(s,from,to) {
    if ((from===2&&to===3)||(from===3&&to===2)) return s.chapter.shortcutOpen;
    if ((from===5&&to===4)||(from===4&&to===5)) return s.chapter.cart.position>=.99;
    return true;
  }
  function syncTimber(s) {
    var c=s.chapter;
    if(s.status==='playing')c.phase=c.bossDefeated?'return':c.workerFreed?'yard':s.rooms.some(function(room){return room.index!==0&&room.visited;})?'rescue':'arrive';
    s.mission.phase=c.phase;s.mission.progress=c.evacuated?1:0;
    s.portals.forEach(function(q){q.active=timberGate(s,s.room.index,q.target);});
    s.doors.forEach(function(d){var gate=s.portals.find(function(q){return q.direction===d.id.slice(5);});d.locked=!!gate&&!gate.active;d.label=d.locked?(s.room.index===2||s.room.index===3?'塌棚内侧才能打开':'木车挡住了料门'):'木场通道';});
    s.interactables.forEach(function(q){
      if(q.kind==='chapter-note')q.used=c.clues.indexOf(q.clueId)>=0;
      if(q.kind==='timber-worker')q.used=c.workerFreed;
      if(q.kind==='timber-brake'){q.used=c.brakeSet;q.active=c.workerFreed&&!q.used;}
      if(q.kind==='timber-supplies')q.used=c.suppliesTaken;
      if(q.kind==='timber-extraction'){q.used=c.evacuated;q.active=c.workerFreed&&c.brakeSet&&c.bossDefeated&&!c.evacuated;}
      if(q.kind==='timber-winch'){q.used=false;q.active=true;q.label=c.cart.target?'转动绞盘 · 放回木车':'转动绞盘 · 拉开木车';}
      else if(q.used)q.active=false;
      if(q.kind==='relic'&&s.runBuffs.indexOf(q.buff)>=0){q.used=true;q.active=false;}
    });
    if(s.room.index===5)placeTimberCart(s.walls,c.cart.position);
  }
  function spawnTimberBoss(s) {
    if(!isTimber(s)||!s.chapter.workerFreed||!s.chapter.brakeSet||s.chapter.bossDefeated)return;
    var data=s.room.index===5?s:s.roomData[5];if(!data||data.enemies.some(function(e){return !!e.timber;}))return;
    var boss=enemy(s,'boss',640,150);boss.name='吊木守卫';boss.timber={railX:640,railDir:-1};boss.attackCd=1.3;data.enemies.push(boss);
  }
  function updateTimber(s,dt) {
    if(!isTimber(s)||dt<=0)return;var c=s.chapter,delta=c.cart.target-c.cart.position;
    if(Math.abs(delta)>.00001){
      var nextPos=clamp(c.cart.position+Math.sign(delta)*Math.min(Math.abs(delta),dt*.8),0,1);
      if(Math.abs(nextPos-c.cart.target)<.00001)nextPos=c.cart.target;
      timberSlide.y=417-145*nextPos;
      var members = partyPlayers(s);
      var data=s.room.index===5?s:s.roomData[5],blocked=Object.keys(members).some(function(k){
        return (!s.playerRooms ? s.room.index === 5 : s.playerRooms[k] === 5) && circleRect(members[k],timberSlide);
      });
      if(!blocked&&data)blocked=data.enemies.some(function(e){return e.hp>0&&!e.timber&&circleRect(e,timberSlide);});
      if(!blocked){c.cart.position=nextPos;if(data)placeTimberCart(data.walls,nextPos);}
    }
    spawnTimberBoss(s);syncTimber(s);
  }
  function interactTimber(s,p,target) {
    var c=s.chapter;if(!isTimber(s)||target.used||!target.active)return false;
    if(target.kind==='chapter-note'){if(c.clues.indexOf(target.clueId)<0)c.clues.push(target.clueId);target.used=true;target.active=false;s.message=target.title+'：'+target.text;}
    else if(target.kind==='timber-winch'){if(Math.abs(c.cart.position-c.cart.target)>.00001){s.message='绞盘还在转。先让车停稳，留开轨道。';s.messageTime=2;return false;}c.cart.target=c.cart.target?0:1;s.message='绞盘动了。留开轨道，让车过去。';}
    else if(target.kind==='timber-worker'){c.workerFreed=true;c.shortcutOpen=true;target.used=true;target.active=false;s.message='工人指了指西边那道深辙。先落下安全卡，吊钩落空时才能救人。';}
    else if(target.kind==='timber-brake'){c.brakeSet=true;s.message='吊链猛地一顿。工人：卡住了！它还在动，趁吊钩回收时过去。';burst(s,'spark',target.x,target.y,'#d4bf87',14);spawnTimberBoss(s);}
    else if(target.kind==='timber-supplies'){c.suppliesTaken=true;target.used=true;target.active=false;livingParty(s).forEach(function(q){q.hp=Math.min(q.maxHp,q.hp+3);});s.message='纱布和药都还能用。先把伤口包上。';burst(s,'heal',target.x,target.y,'#8ce6b0',12);}
    else if(target.kind==='timber-extraction'){if(!c.workerFreed||!c.brakeSet||!c.bossDefeated)return false;c.evacuated=true;c.phase='complete';target.used=true;target.active=false;finish(s,'won');return true;}
    else return false;
    event(s,target.kind==='chapter-note'?'chapter-note':target.kind,{playerId:p.id,x:target.x,y:target.y});s.messageTime=6;syncTimber(s);setHint(s);return true;
  }
  function jamTimber(s,boss,owner) {
    if(!boss||!boss.timber||boss.hp<=0)return;boss.rhythm=null;boss.chargeTime=0;boss.stagger=Math.max(boss.stagger,2);boss.attackCd=1;openWeakpoint(s,boss,owner,'counter');
    s.message='吊钩卡住了！趁现在！';s.messageTime=2.5;particle(s,'counter',boss.x,boss.y,{r:80,ttl:.4,life:.4,color:'#d9edc2'});
  }
  function updateTimberBoss(s,e,target,dt) {
    if(dt<=0)return;e.y=150;e.x=e.timber.railX;e.stagger=Math.max(0,e.stagger-dt);if(e.stagger>0)return;
    if(e.rhythm){updateRhythm(s,e,target,dt);e.x=e.timber.railX;e.y=150;return;}
    e.attackCd-=dt;
    var desired=clamp(target.x,260,760),delta=desired-e.timber.railX;e.timber.railDir=delta<0?-1:1;
    // The engaged safety pawl limits how fast the suspended carriage can follow.
    e.timber.railX=clamp(e.timber.railX+Math.sign(delta)*Math.min(Math.abs(delta),82*dt),260,760);e.x=e.timber.railX;e.facing=Math.atan2(target.y-e.y,target.x-e.x);
    if(e.attackCd>0)return;
    var distance=dist(e,target),type=distance<145?'combo':distance<390&&e.rhythmCycle%3===2?'sweep':'hook';
    e.rhythmCycle+=1;rhythmWindup(s,e,type,1,type==='combo'?2:1,target);
    if(type==='hook')e.rhythm.range=760;
    if(type==='sweep')e.rhythm.range=315;
  }
  function isRailChapter(s) { return s.mode === 'chapter' && s.chapter && s.chapter.id === 'chapter1_3'; }
  function railGate(s, from, to) {
    if (from === 2 && to === 6) return s.chapter.repairerMet;
    if (from === 6 && to === 3) return s.chapter.feederRouted;
    if (from === 3 && to === 4) return s.chapter.bossDefeated;
    return true;
  }
  function railGateLabel(room) {
    if (room === 2) return '先到站台找陶铆';
    if (room === 6) return '配电旁路还没接通';
    return '巡轨守卫封锁通道';
  }
  function createRailChapter(s) {
    var rooms = [
      ['西线入口', 'camp', 0, 0, [1]], ['旧轨岔口', 'battle', 1, 0, [0, 2, 5]],
      ['维修站台', 'rescue', 2, 0, [1, 6]], ['拨道场', 'boss', 4, 0, [6, 4]],
      ['救援车', 'rescue', 5, 0, [3]], ['废轨工棚', 'battle', 1, -1, [1]],
      ['配电廊', 'battle', 3, 0, [2, 3]]
    ];
    s.chapter = { id: 'chapter1_3', version: 1, phase: 'arrive', clues: [], repairerMet: false, feederRouted: false,
      bossDefeated: false, reachedCar: false, railPower: 0, railCooldown: 0 };
    s.rooms = rooms.map(function (definition, index) {
      return { index: index, id: 'chapter1_3-' + index, name: definition[0], kind: definition[1],
        gx: definition[2], gy: definition[3], neighbors: definition[4],
        cleared: index === 0 || index === 2 || index === 4, visited: false, discovered: true };
    });
    function item(data, kind, x, y, label, extra) {
      data.interactables.push(Object.assign({ id: kind, kind: kind, x: x, y: y, r: 23,
        label: label, active: true, used: false }, extra || {}));
    }
    function note(data, clue, x, y) {
      var def = CHAPTER_NOTES[clue];
      item(data, 'chapter-note', x, y, '查看' + def.title, {
        id: 'chapter1-note-' + clue, clueId: clue, title: def.title, text: def.text
      });
    }
    function guard(data, kind, x, y, name) {
      var foe = enemy(s, kind, x, y); foe.name = name;
      data.enemies.push(foe);
      return foe;
    }
    s.rooms.forEach(function (room) {
      var data = { walls: [], doors: [], portals: [], props: [], enemies: [], fires: [],
        switches: [], pickups: [], fountains: [], interactables: [] };
      addChapterRoutes(s, room, data, 'rail-path-', function (to) { return railGate(s, room.index, to); },
        '西线通道', railGateLabel(room.index));
      if (room.index === 0) {
        data.walls.push(rect(400, 125, 108, 60), rect(565, 405, 100, 55));
      } else if (room.index === 1) {
        data.walls.push(rect(343, 363, 126, 64), rect(668, 122, 76, 61));
        data.props.push(prop(s, 'crate', 535, 432), prop(s, 'barrel', 726, 370));
        guard(data, 'chaser', 428, 307, '寻轨刀兵');
        guard(data, 'shooter', 700, 410, '站口枪兵');
        note(data, 'rail-tracks', 400, 178);
      } else if (room.index === 2) {
        data.walls.push(rect(386, 130, 146, 52), rect(601, 399, 126, 57));
        item(data, 'rail-repairer', 530, 307, '和陶铆说话', {
          description: '陶铆：主芯是我借的。车上有伤员，离了它，暖炉撑不了多久。'
        });
      } else if (room.index === 3) {
        data.walls.push(rect(260, 112, 72, 74), rect(638, 410, 86, 60));
        data.props.push(prop(s, 'barrel', 617, 469));
        var boss = guard(data, 'boss', 680, 300, '巡轨守卫');
        boss.railGuard = true; boss.hp = boss.maxHp = s.playerCount > 1 ? 285 : 200; boss.attackCd = 2.35;
        item(data, 'rail-switch', 356, 397, '合上轨道电闸', {
          description: '铜轨短暂带电。守卫冲刺时，脚下的取电靴会伸出来。'
        });
      } else if (room.index === 4) {
        data.walls.push(rect(348, 146, 137, 55), rect(445, 409, 107, 57));
        item(data, 'rail-car', 645, 305, '上前接应救援车', {
          description: '车上的暖炉还在响。下一段轨道却在前方断开了。'
        });
      } else if (room.index === 6) {
        data.walls.push(rect(278, 154, 100, 68), rect(559, 145, 118, 54), rect(632, 455, 114, 52));
        data.props.push(prop(s, 'crate', 576, 410), prop(s, 'barrel', 735, 340));
        guard(data, 'charger', 652, 302, '检修冲车');
        guard(data, 'shield', 676, 245, '配电守卫');
        guard(data, 'shooter', 783, 420, '巡廊枪兵');
        item(data, 'rail-switch', 350, 375, '合上配电闸', {
          description: '合闸三秒，踩上铜轨的守卫会短路。也能趁这时接通旁路。'
        });
        item(data, 'rail-route', 400, 215, '接通拨道旁路', {
          active: false, description: '先合上电闸，趁通电沿西侧去接旁路。也可以先清理守卫再安全操作。'
        });
      } else {
        data.walls.push(rect(325, 163, 89, 66), rect(658, 363, 106, 64));
        data.props.push(prop(s, 'crate', 450, 187), prop(s, 'barrel', 676, 289));
        var overseer = guard(data, 'duelist', 635, 257, '检修监工');
        overseer.elite = true; overseer.relicBuff = 'swift';
        item(data, 'rail-supplies', 470, 370, '取用工棚急救包', { description: '全队恢复 3 点生命。' });
        note(data, 'rail-order', 710, 221);
      }
      data.enemies.forEach(function (foe) { placeEnemyInRoom(data, foe); });
      s.roomData[room.index] = data;
    });
  }
  function syncRailChapter(s) {
    var c = s.chapter;
    if (s.status === 'playing') c.phase = c.bossDefeated ? 'car' : c.repairerMet ? 'guard' : s.rooms[1].visited ? 'track' : 'arrive';
    s.mission.phase = c.phase; s.mission.progress = c.reachedCar ? 1 : 0;
    s.portals.forEach(function (q) { q.active = railGate(s, s.room.index, q.target); });
    s.doors.forEach(function (q) {
      var gate = s.portals.find(function (p) { return 'door-' + p.direction === q.id; });
      q.locked = !!gate && !gate.active;
      q.label = q.locked ? railGateLabel(s.room.index) : '西线通道';
    });
    s.interactables.forEach(function (q) {
      if (q.kind === 'chapter-note') q.used = c.clues.indexOf(q.clueId) >= 0;
      if (q.kind === 'rail-repairer') { q.used = c.repairerMet; q.active = !q.used; }
      if (q.kind === 'rail-switch') q.active = s.room.index === 6 ? !s.room.cleared : !c.bossDefeated;
      if (q.kind === 'rail-route') {
        q.used = c.feederRouted;
        q.active = c.repairerMet && !q.used && (quantizeNumber(c.railPower) > 0 || s.rooms[6].cleared);
      }
      if (q.kind === 'rail-car') { q.used = c.reachedCar; q.active = c.bossDefeated && !q.used; }
    });
  }
  function interactRailChapter(s, p, target) {
    var c = s.chapter;
    if (target.used || !target.active) return false;
    if (target.kind === 'chapter-note' && (target.clueId === 'rail-tracks' || target.clueId === 'rail-order')) {
      c.clues.push(target.clueId);
      target.used = true; target.active = false;
      event(s, 'chapter-note', { clueId: target.clueId, title: target.title, text: target.text,
        playerId: p.id, x: target.x, y: target.y });
      s.message = target.text;
    } else if (target.kind === 'rail-repairer') {
      c.repairerMet = true;
      s.message = '陶铆：毯子底下是小林。车底那点暖光，是我拆下来的主芯。他冻得不行。先帮我接通配电廊的旁路。';
    } else if (target.kind === 'rail-switch') {
      if (c.railCooldown > 0) {
        s.message = '电闸还在复位。'; s.messageTime = 1.3; return false;
      }
      c.railPower = 3; c.railCooldown = 5;
      shockRailCombatants(s);
      s.message = '铜轨通电了！';
    } else if (target.kind === 'rail-route') {
      c.feederRouted = true;
      s.message = '拨道机转到了检修线。阿禾：东边通了，别和这些铁家伙耗。';
      burst(s, 'spark', target.x, target.y, '#b4dbc9', 12);
    } else if (target.kind === 'rail-supplies') {
      target.used = true; target.active = false;
      livingParty(s).forEach(function (q) { q.hp = Math.min(q.maxHp, q.hp + 3); });
      burst(s, 'heal', target.x, target.y, '#8ce6b0', 14);
      s.message = '急救包还有药，全队恢复 3 点生命。';
    } else if (target.kind === 'rail-car' && c.bossDefeated) {
      c.reachedCar = true;
      target.used = true; target.active = false;
      event(s, 'rail-car', { playerId: p.id, x: target.x, y: target.y });
      finish(s, 'won'); return true;
    } else return false;
    if (target.kind !== 'chapter-note') event(s, target.kind, { playerId: p.id, x: target.x, y: target.y });
    s.messageTime = target.kind === 'rail-switch' ? 2 : 8;
    syncRailChapter(s); setHint(s); return true;
  }
  function updateRailChapter(s, dt) {
    if (!isRailChapter(s) || s.room.index !== 3 && s.room.index !== 6 || dt <= 0) return;
    s.chapter.railPower = Math.max(0, s.chapter.railPower - dt);
    s.chapter.railCooldown = Math.max(0, s.chapter.railCooldown - dt);
    if (s.room.index !== 6 || s.chapter.railPower <= 0) return;
    s.enemies.forEach(function (foe) {
      if (foe.hp <= 0 || foe.stun > 0 || foe.x < 452 || foe.x > 508 || foe.y < 92 || foe.y > 508) return;
      // Keep the target disabled until the pulse ends so it cannot be hit twice.
      foe.stun = Math.max(1.7, s.chapter.railPower + 0.15);
      foe.chargeTime = 0; foe.rhythm = null; foe.windup = 0;
      var amount = damageEnemy(s, foe, Math.min(foe.hp, 4), null, null, true);
      event(s, 'environment-hit', { enemyId: foe.id, playerId: null, weapon: null, source: 'rail',
        target: 'enemy', amount: amount, x: foe.x, y: foe.y });
      burst(s, 'spark', foe.x, foe.y, '#b6ecfa', 8);
    });
  }
  function tripRailGuard(s, e) {
    if (s.chapter.railPower <= 0 || e.hp <= 0 || e.x < 452 || e.x > 508 || e.y < 92 || e.y > 508) return false;
    s.chapter.railPower = 0;
    e.chargeTime = 0; e.rhythm = null; e.stagger = 2.8; e.posture = 0; e.attackCd = 0.8;
    var amount = damageEnemy(s, e, Math.min(e.hp, Math.round(e.maxHp * 0.2)), null, null, true);
    event(s, 'environment-hit', { enemyId: e.id, playerId: null, weapon: null, source: 'rail',
      target: 'enemy', amount: amount, x: e.x, y: e.y });
    burst(s, 'spark', e.x, e.y, '#b6ecfa', 12);
    if (e.hp > 0) {
      openWeakpoint(s, e, null, 'counter');
      s.message = '巡轨守卫短路了，趁现在！'; s.messageTime = 2.4;
    }
    return true;
  }
  function isRouteChapter(s) { return s.mode === 'chapter' && s.chapter && s.chapter.id === 'chapter1_4'; }
  function chapterAllySection(s) { return isRailChapter(s) || isRouteChapter(s) || isTrainChapter(s) || isStory(s); }
  function routeGate(s, from, to) {
    if (from === 3 && to === 6 || from === 6 && to === 3) return s.chapter.bridgeRaised;
    if (from === 5 && to === 6 || from === 6 && to === 5) return s.chapter.wallBreached;
    if (from === 1 && to === 6 || from === 6 && to === 1 || from === 6 && to === 7 || from === 7 && to === 6) return s.chapter.gateOpened;
    return true;
  }
  function routeGateLabel(s, from, to) {
    if (from === 3 && to === 6 || from === 6 && to === 3) return '栈桥还没升起';
    if (from === 5 && to === 6 || from === 6 && to === 5) return '塌墙挡住了货道';
    return '主轨闸要从调度室打开';
  }
  function createRouteChapter(s) {
    var definitions = [
      ['维修棚', 'camp', 0, 0, [1]], ['断桥岔口', 'battle', 1, 0, [0, 2, 4, 6]],
      ['绞盘栈道', 'battle', 1, -1, [1, 3]], ['上桥机房', 'puzzle', 2, -1, [2, 6]],
      ['废料坡道', 'battle', 1, 1, [1, 5]], ['塌墙货场', 'battle', 2, 1, [4, 6]],
      ['旧线调度室', 'puzzle', 2, 0, [3, 5, 1, 7]], ['冷却站入口', 'rescue', 3, 0, [6]]
    ];
    s.chapter = { id: 'chapter1_4', version: 1, phase: 'arrive', clues: [],
      pinTaken: false, bridgeRaised: false, wallBreached: false, gateOpened: false, signalLit: false };
    s.rooms = definitions.map(function (d, index) {
      return { index: index, id: 'chapter1_4-' + index, name: d[0], kind: d[1], gx: d[2], gy: d[3],
        neighbors: d[4], cleared: index === 0 || index === 7, visited: false, discovered: true };
    });
    function item(data, kind, x, y, label, extra) {
      data.interactables.push(Object.assign({ id: kind, kind: kind, x: x, y: y, r: 23,
        label: label, used: false, active: true }, extra || {}));
    }
    function note(data, clue, x, y) {
      var def = CHAPTER_NOTES[clue];
      item(data, 'chapter-note', x, y, '查看' + def.title, {
        id: 'chapter1-note-' + clue, clueId: clue, title: def.title, text: def.text
      });
    }
    function guard(data, kind, x, y, name) {
      var foe = enemy(s, kind, x, y); foe.name = name; data.enemies.push(foe); return foe;
    }
    s.rooms.forEach(function (room) {
      var data = { walls: [], doors: [], portals: [], props: [], enemies: [], fires: [],
        switches: [], pickups: [], fountains: [], interactables: [] };
      addChapterRoutes(s, room, data, 'route-path-', function (to) { return routeGate(s, room.index, to); },
        '检修通道', routeGateLabel(s, room.index, 6));
      if (room.index === 0) {
        data.walls.push(rect(346, 135, 120, 52), Object.assign(rect(625, 205, 160, 90), { id: 'route-car-body', routeCar: true }));
        item(data, 'route-repairer', 530, 307, '问问陶铆接下来怎么走', {
          description: '陶铆：上头的绞盘能放桥，下头货道也通。你们先去开闸，我守着车。'
        });
      } else if (room.index === 1) {
        data.walls.push(rect(320, 365, 105, 55), rect(620, 125, 105, 55));
        data.props.push(prop(s, 'crate', 710, 385));
        guard(data, 'chaser', 545, 305, '夜班刀兵'); guard(data, 'shooter', 745, 210, '守桥枪兵');
      } else if (room.index === 2) {
        data.walls.push(rect(335, 230, 105, 65), rect(578, 120, 120, 55));
        data.props.push(prop(s, 'crate', 560, 365));
        guard(data, 'shooter', 742, 310, '栈道枪兵'); guard(data, 'chaser', 615, 405, '缆索巡兵');
        note(data, 'route-shift', 380, 175);
        item(data, 'route-pin', 490, 178, '拿走绞盘制动销');
        item(data, 'route-supplies', 650, 402, '取用夜班留下的药包', { description: '全队恢复 2 点生命。' });
      } else if (room.index === 3) {
        data.walls.push(rect(350, 140, 110, 50), rect(660, 405, 90, 65),
          Object.assign(rect(424, 496, 112, 76), { id: 'route-bridge-gap', routeGap: true }));
        data.props.push(prop(s, 'barrel', 730, 230));
        guard(data, 'shield', 565, 245, '绞盘护卫'); guard(data, 'chaser', 735, 325, '机房巡兵');
        item(data, 'route-winch', 620, 342, '装上制动销 · 升起栈桥', { active: false,
          description: '绞盘少了制动销。回绞盘栈道找，箱顶应该还留着一支。' });
      } else if (room.index === 4) {
        data.walls.push(rect(327, 175, 110, 70), rect(610, 395, 100, 55));
        data.props.push(prop(s, 'barrel', 715, 215), prop(s, 'crate', 560, 390));
        guard(data, 'charger', 625, 295, '废料撞兽'); guard(data, 'shooter', 770, 405, '坡道枪兵');
      } else if (room.index === 5) {
        data.walls.push(rect(315, 370, 105, 65), rect(705, 245, 95, 55),
          Object.assign(rect(425, 130, 110, 50), { id: 'route-breach-wall', routeWall: true }));
        data.props.push(prop(s, 'crate', 720, 400));
        var breaker = guard(data, 'brute', 540, 320, '拆梁重工');
        breaker.routeBreaker = true; breaker.elite = true; breaker.relicBuff = 'resonance'; breaker.attackCd = 1.4;
      } else if (room.index === 6) {
        data.walls.push(rect(330, 135, 100, 55), rect(535, 405, 125, 55));
        guard(data, 'shooter', 765, 235, '调度枪兵'); guard(data, 'chaser', 600, 370, '回收巡兵');
        note(data, 'route-order', 515, 235);
        item(data, 'route-gate', 700, 340, '打开主轨闸', { active: false, description: '先看清调度板上的回收令。' });
      } else {
        data.walls.push(rect(365, 145, 125, 55), rect(540, 415, 105, 55));
        item(data, 'route-signal', 665, 300, '点亮冷却站入口信号', { active: false,
          description: '告诉陶铆路已接通，让救援车准备出发。' });
      }
      data.enemies.forEach(function (foe) { placeEnemyInRoom(data, foe); });
      s.roomData[room.index] = data;
    });
  }
  function syncRouteChapter(s) {
    var c = s.chapter, read = c.clues.indexOf('route-order') >= 0;
    if (s.status === 'playing') c.phase = c.gateOpened ? 'signal' : read ? 'gate' :
      c.bridgeRaised || c.wallBreached ? 'dispatch' : s.rooms[1].visited ? 'routes' : 'arrive';
    s.mission.phase = c.phase; s.mission.progress = c.signalLit ? 1 : 0;
    s.walls = s.walls.filter(function (wall) { return !(wall.routeGap && c.bridgeRaised || wall.routeWall && c.wallBreached); });
    s.portals.forEach(function (q) { q.active = routeGate(s, s.room.index, q.target); });
    s.doors.forEach(function (q) {
      var gate = s.portals.find(function (p) { return 'door-' + p.direction === q.id; });
      q.locked = !!gate && !gate.active;
      q.label = q.locked ? routeGateLabel(s, s.room.index, gate.target) : '检修通道';
    });
    s.interactables.forEach(function (q) {
      if (q.kind === 'chapter-note') {
        q.used = c.clues.indexOf(q.clueId) >= 0;
        q.active = !q.used && (q.clueId !== 'route-order' || c.bridgeRaised || c.wallBreached);
      }
      if (q.kind === 'route-pin') { q.used = c.pinTaken; q.active = !q.used; }
      if (q.kind === 'route-winch') { q.used = c.bridgeRaised; q.active = c.pinTaken && !q.used; }
      if (q.kind === 'route-gate') { q.used = c.gateOpened; q.active = read && !q.used; }
      if (q.kind === 'route-signal') { q.used = c.signalLit; q.active = c.gateOpened && !q.used; }
    });
    if (c.gateOpened && !c.signalLit) {
      s.enemies.forEach(function (e) {
        if (!e || e.hp <= 0) return;
        e.facing = Math.atan2(300 - e.y, 160 - e.x);
        e.aimX = 160; e.aimY = 300;
      });
    }
    if (s.railAlly) s.railAlly.task = c.signalLit ? 'done' : c.gateOpened ? 'signal' :
      c.bridgeRaised || c.wallBreached ? 'dispatch' : 'route';
  }
  function interactRouteChapter(s, p, target) {
    var c = s.chapter;
    if (target.used || !target.active) return false;
    if (target.kind === 'chapter-note') {
      if (['route-shift', 'route-order'].indexOf(target.clueId) < 0) return false;
      if (target.clueId === 'route-order' && !c.bridgeRaised && !c.wallBreached) return false;
      c.clues.push(target.clueId);
      event(s, 'chapter-note', { clueId: target.clueId, title: target.title, text: target.text,
        playerId: p.id, x: target.x, y: target.y });
      s.message = target.clueId === 'route-order' ? '阿禾按住令页，转向闸门。' : target.text;
    } else if (target.kind === 'route-repairer') {
      s.message = '陶铆：上边绞盘能把桥拉起来。下边的重工也能砸开货道，就是别站它正前头。我守车，你们去开闸。';
    } else if (target.kind === 'route-pin') {
      c.pinTaken = true;
      s.message = '制动销还在。阿禾：好，装回绞盘就能抬桥。';
    } else if (target.kind === 'route-winch') {
      c.bridgeRaised = true;
      s.message = '阿禾：桥接上了！南边能过去，先去调度室。';
      burst(s, 'spark', target.x, target.y, '#d4bf87', 12);
    } else if (target.kind === 'route-gate') {
      if (c.clues.indexOf('route-order') < 0 || !c.bridgeRaised && !c.wallBreached) return false;
      c.gateOpened = true;
      s.message = '车灯灭了。追兵的探头还是一盏盏转向主芯。闸已经升起，去东边点信号。';
      burst(s, 'spark', target.x, target.y, '#b4dbc9', 14);
    } else if (target.kind === 'route-supplies') {
      livingParty(s).forEach(function (q) { q.hp = Math.min(q.maxHp, q.hp + 2); });
      burst(s, 'heal', target.x, target.y, '#8ce6b0', 12);
      s.message = '药包还没受潮。全队恢复 2 点生命。';
    } else if (target.kind === 'route-signal') {
      if (!c.gateOpened) return false;
      c.signalLit = true;
      if (s.railAlly) s.railAlly.task = 'done';
      target.used = true; target.active = false;
      event(s, 'chapter-beacon', { playerId: p.id, x: target.x, y: target.y });
      burst(s, 'heal', target.x, target.y, '#c8ead4', 18);
      finish(s, 'won'); return true;
    } else return false;
    target.used = true; target.active = false;
    if (target.kind !== 'chapter-note') event(s, 'interact', { playerId: p.id, x: target.x, y: target.y });
    s.messageTime = target.kind === 'chapter-note' ? 8 : 6;
    syncRouteChapter(s); setHint(s); return true;
  }
  function breakRouteWall(s, e) {
    if (!isRouteChapter(s) || s.room.index !== 5 || s.chapter.wallBreached || !e.routeBreaker || e.hp <= 0) return false;
    var wall = s.walls.find(function (q) { return q.id === 'route-breach-wall' && q.routeWall; });
    if (!wall) return false;
    s.chapter.wallBreached = true;
    s.walls = s.walls.filter(function (q) { return q !== wall; });
    burst(s, 'wood', 480, 155, '#c7aa79', 16);
    event(s, 'wall-breached', { kind: 'breach', room: 5, enemyId: e.id, wallId: wall.id, x: 480, y: 155 });
    s.message = '阿禾：墙开了！别和它耗，北边就是调度室。'; s.messageTime = 5;
    return true;
  }
  function isTrainChapter(s) { return s.mode === 'chapter' && s.chapter && s.chapter.id === 'chapter1_5'; }
  var TRAIN_ROUTE = [0, 1, 2, 4, 5, 6, 7];
  function trainCartBody(cart) { return rect(cart.x - 74, cart.y - 27, 148, 54); }
  function trainCartHere(s) { return !!(isTrainChapter(s) && s.room && s.chapter.cart.roomIndex === s.room.index && s.chapter.cart.hp > 0); }
  function placeTrainArrival(s, actor) {
    if (!trainCartHere(s) || !circleRect(actor, trainCartBody(s.chapter.cart))) return;
    var cart = s.chapter.cart, candidates = [
      { x: actor.x, y: 396 }, { x: actor.x, y: 204 },
      { x: clamp(cart.x - 105, 65, 895), y: 390 }, { x: clamp(cart.x + 105, 65, 895), y: 210 }
    ];
    var next = candidates.find(function (q) { return !collides(s, q.x, q.y, actor.r, actor.id, false); });
    if (next) { actor.x = next.x; actor.y = next.y; }
  }
  function trainGate(s, from, to) {
    if (from === 2 && to === 4 || from === 4 && to === 2) return s.chapter.gateOpened;
    if (from === 4 && to === 5 || from === 5 && to === 4) return s.chapter.cooled;
    if (from === 7 && to === 8 || from === 8 && to === 7) return s.chapter.ending.diverted;
    return true;
  }
  function trainPhase(c, status) {
    return status === 'won' ? 'complete' : status === 'lost' ? 'failed' : !c.started ? 'board' :
      c.unloaded ? c.ending.stopped ? 'relight' : c.ending.diverted ? 'returner' : 'divert' :
      c.arrived ? 'unload' : c.coolingStarted && !c.cooled ? 'cooling' :
      c.cart.roomIndex === 2 && c.cart.x >= 600 && !c.gateOpened ? 'gate' :
      c.cart.roomIndex === 4 && c.cart.x >= 480 && !c.coolingStarted ? 'water' : 'escort';
  }
  function createTrainChapter(s) {
    var defs = [
      ['冷却站月台', 'camp', 0, 0, [1]], ['缓坡旧轨', 'battle', 1, 0, [0, 2]],
      ['交汇道闸', 'battle', 2, 0, [1, 3, 4]], ['转辙机房', 'puzzle', 2, -1, [2]],
      ['冷凝水站', 'battle', 3, 0, [2, 5]], ['回收截停口', 'battle', 4, 0, [4, 6]],
      ['避风站外', 'battle', 5, 0, [5, 7]], ['避风车库', 'rescue', 6, 0, [6, 8]],
      ['隔离炉', 'boss', 7, 0, [7]]
    ];
    s.chapter = { id: 'chapter1_5', version: 1, phase: 'board', clues: [], started: false,
      gateOpened: false, coolingStarted: false, coolingLeft: 0, cooled: false, arrived: false,
      unloaded: false, repairsLeft: 2, ending: { diverted: false, stopped: false, lampLit: false, ventLeft: 0 },
      cart: { roomIndex: 0, x: 180, y: 300, hp: 14, maxHp: 14, moving: false, hitCd: 0 } };
    s.rooms = defs.map(function (d, i) {
      return { index: i, id: 'chapter1_5-' + i, name: d[0], kind: d[1], gx: d[2], gy: d[3],
        neighbors: d[4], cleared: i === 0 || i === 7, visited: false, discovered: true };
    });
    function item(data, kind, x, y, label, extra) {
      data.interactables.push(Object.assign({ id: kind, kind: kind, x: x, y: y, r: 23,
        label: label, active: true, used: false }, extra || {}));
    }
    function guard(data, kind, x, y, name) {
      var e = enemy(s, kind, x, y); e.name = name; data.enemies.push(e); return e;
    }
    function note(data, clue, x, y) {
      var n = CHAPTER_NOTES[clue];
      item(data, 'chapter-note', x, y, '查看' + n.title,
        { id: 'chapter1-note-' + clue, clueId: clue, title: n.title, text: n.text });
    }
    s.rooms.forEach(function (room) {
      var data = { walls: [], doors: [], portals: [], props: [], enemies: [], fires: [],
        switches: [], pickups: [], fountains: [], interactables: [] };
      addChapterRoutes(s, room, data, 'train-path-', function (to) { return trainGate(s, room.index, to); },
        '沿旧线通行', room.index === 4 ? '救援车还没完成冷却' : '转辙器还没接上');
      if (room.index !== 3 && room.index !== 8) {
        data.walls.push(rect(330, 130, 105, 55), rect(585, 420, 100, 55));
      }
      if (room.index === 0) note(data, 'train-passengers', 470, 190);
      else if (room.index === 1) {
        guard(data, 'chaser', 600, 205, '追车刀兵'); guard(data, 'shooter', 750, 405, '回收枪兵');
        data.props.push(prop(s, 'crate', 680, 175));
      } else if (room.index === 2) {
        guard(data, 'chaser', 645, 400, '道闸巡兵'); guard(data, 'shooter', 760, 180, '转辙枪兵');
      } else if (room.index === 3) {
        data.walls.push(rect(350, 140, 110, 60), rect(590, 420, 110, 55));
        guard(data, 'chaser', 730, 390, '机房巡兵');
        item(data, 'train-switch', 650, 300, '接通转辙器', { active: false,
          description: '先把救援车发动，再接通道闸。' });
      } else if (room.index === 4) {
        guard(data, 'shooter', 760, 180, '水站枪兵');
        item(data, 'train-pump', 480, 390, '接上冷凝水管', { active: false,
          description: '等车停到水站中央，再接上水管。' });
      } else if (room.index === 5) {
        guard(data, 'charger', 650, 300, '截车撞兽'); guard(data, 'shooter', 770, 405, '截停枪兵');
        data.props.push(prop(s, 'barrel', 720, 175));
      } else if (room.index === 6) {
        guard(data, 'shield', 600, 205, '站外护卫'); guard(data, 'chaser', 750, 410, '追车巡兵');
        note(data, 'train-refuge', 650, 190);
      } else if (room.index === 7) {
        item(data, 'train-unload', 680, 390, '把伤员扶进避风车库', { active: false,
          description: '等救援车靠站，再把伤员扶下来。' });
        item(data, 'train-divert', 780, 390, '将主芯送往隔离炉', { active: false,
          description: '先安置伤员，再把主芯送上空载滑轨。' });
        item(data, 'train-lamp', 540, 365, '点亮归途灯', { active: false,
          description: '停下归炉者之后，用隔离炉引出灯火。' });
        if (s.unlocks && s.unlocks.garageCache) item(data, 'train-cache', 610, 250, '打开暖灯后的暗格', { active: false,
          description: '等车进了站，暖灯后面才摸得到这格。第二章之后重走末班车，它才会在。' });
      } else {
        data.walls.push(rect(355, 130, 108, 58), rect(675, 430, 110, 55));
        var returner = enemy(s, 'boss', 680, 300);
        returner.name = '归炉者'; returner.trainReturner = true; returner.r = 47;
        returner.hp = returner.maxHp = s.playerCount > 1 ? 144 : 112;
        returner.speed = 132; returner.attackCd = 1.35;
        data.enemies.push(returner);
        item(data, 'train-vent', 445, 405, '开启隔离炉泄压', { active: false,
          description: '把归炉者引到炉口附近，再泄压冲开它的护板。' });
      }
      data.enemies.forEach(function (e) { placeEnemyInRoom(data, e); });
      s.roomData[room.index] = data;
    });
  }
  function syncTrainChapter(s) {
    var c = s.chapter, cart = c.cart, ending = c.ending, local = cart.roomIndex === s.room.index;
    c.phase = trainPhase(c, s.status);
    s.mission.phase = c.phase; s.mission.progress = ending.lampLit ? 1 : 0;
    s.portals.forEach(function (q) { q.active = trainGate(s, s.room.index, q.target); });
    s.doors.forEach(function (door) {
      var portal = s.portals.find(function (p) { return 'door-' + p.direction === door.id; });
      door.locked = !!portal && !portal.active;
      door.label = door.locked ? s.room.index === 7 ? '先转移主芯' :
        s.room.index === 4 ? '救援车还没完成冷却' : '转辙器还没接上' : '旧线通道';
    });
    s.interactables = s.interactables.filter(function (q) { return q.kind !== 'train-cart' && q.kind !== 'train-repair'; });
    s.interactables.forEach(function (q) {
      if (q.kind === 'chapter-note') { q.used = c.clues.indexOf(q.clueId) >= 0; q.active = !q.used; }
      if (q.kind === 'train-switch') { q.used = c.gateOpened; q.active = c.started && !q.used && s.status === 'playing'; }
      if (q.kind === 'train-pump') {
        q.used = c.coolingStarted; q.active = local && cart.x === 480 && !q.used && s.status === 'playing';
      }
      if (q.kind === 'train-unload') { q.used = c.unloaded; q.active = c.arrived && !q.used && s.status === 'playing'; }
      if (q.kind === 'train-divert') { q.used = ending.diverted; q.active = c.unloaded && !q.used && s.status === 'playing'; }
      if (q.kind === 'train-vent') { q.active = ending.diverted && !ending.stopped && ending.ventLeft === 0 && s.status === 'playing'; }
      if (q.kind === 'train-lamp') { q.used = ending.lampLit; q.active = ending.stopped && !q.used && s.status === 'playing'; }
      if (q.kind === 'train-cache') { q.used = s.storyFind === 'letter'; q.active = c.arrived && !q.used && s.status === 'playing'; }
    });
    if (local) {
      var enabled = s.status === 'playing' && !c.unloaded && cart.hp > 0;
      s.interactables.push({ id: 'train-cart', kind: 'train-cart', x: cart.x, y: 346, r: 23,
        used: false, active: enabled && ['gate', 'water', 'cooling', 'unload'].indexOf(c.phase) < 0,
        label: !c.started ? '发车' : cart.moving ? '停下救援车' : '让救援车继续前进',
        description: c.phase === 'gate' ? '道闸挡着路，去北侧机房接通转辙器。' :
          c.phase === 'water' ? '陶铆：水管在旁边，接上就能给主芯降温。' :
          c.phase === 'cooling' ? '水管正在冷却主芯，先掩护车上的人。' : c.arrived ? '车已靠站，可以扶伤员进库了。' : '' });
      s.interactables.push({ id: 'train-repair', kind: 'train-repair', x: cart.x - 35, y: 384, r: 21,
        used: c.repairsLeft === 0, active: enabled && c.started && !cart.moving && cart.hp < cart.maxHp && c.repairsLeft > 0,
        label: '补修护栏 · 恢复 4 点耐久', description: cart.moving ? '先停稳救援车，再补修护栏。' :
          cart.hp === cart.maxHp ? '护栏完好，先把材料留着。' : '补修材料只剩 ' + c.repairsLeft + ' 份。' });
    }
    if (s.railAlly) s.railAlly.task = ending.lampLit ? 'done' : ending.stopped ? 'relight' :
      ending.diverted ? 'returner' : c.unloaded ? 'divert' : c.arrived ? 'unload' : c.phase === 'cooling' ? 'cooling' :
      c.phase === 'gate' || c.phase === 'water' ? 'repair-stop' : 'escort';
  }
  function interactTrainChapter(s, p, target) {
    var c = s.chapter, cart = c.cart, ending = c.ending;
    if (target.used || !target.active || s.status !== 'playing') return false;
    if (target.kind === 'chapter-note') {
      if (['train-passengers', 'train-refuge'].indexOf(target.clueId) < 0) return false;
      if (c.clues.indexOf(target.clueId) < 0) c.clues.push(target.clueId);
      s.message = target.title + '：' + target.text;
      event(s, 'chapter-note', { clueId: target.clueId, title: target.title, text: target.text, playerId: p.id, x: target.x, y: target.y });
    } else if (target.kind === 'train-cart') {
      c.started = true; cart.moving = !cart.moving;
      s.message = cart.moving ? '陶铆：走了！你们盯住两边，别让它们贴上车。' : '陶铆：车停稳了。你们先忙，我看着伤员。';
    } else if (target.kind === 'train-switch') {
      c.gateOpened = true;
      s.message = '道闸接通了。回到车边，叫陶铆继续开。';
      burst(s, 'spark', target.x, target.y, '#d2e7b9', 12);
    } else if (target.kind === 'train-pump') {
      c.coolingStarted = true; c.coolingLeft = 10; cart.moving = false;
      s.enemies.push(enemy(s, 'chaser', 820, 195), enemy(s, 'chaser', 790, 430));
      s.message = '陶铆：接上了！十来秒就好，别让它们碰到水管和车。';
      burst(s, 'steam', 480, 300, '#b8e3e2', 14);
    } else if (target.kind === 'train-repair') {
      if (cart.moving || c.repairsLeft <= 0 || cart.hp >= cart.maxHp) return false;
      c.repairsLeft -= 1; cart.hp = Math.min(cart.maxHp, cart.hp + 4);
      s.message = '护栏补好了，还剩 ' + c.repairsLeft + ' 份补修材料。';
      burst(s, 'heal', cart.x, cart.y, '#b3ddc5', 12);
    } else if (target.kind === 'train-unload') {
      if (!c.arrived || cart.hp <= 0) return false;
      c.unloaded = true; cart.moving = false; cart.hitCd = 0;
      var crew = partyPlayers(s);
      Object.keys(crew).map(function (key) { return crew[key]; }).concat(s.railAlly || []).forEach(function (actor) {
        if (!actor.downed && actor.hp > 0) actor.hp = Math.min(actor.maxHp, Math.max(actor.hp, 4));
      });
      s.message = '伤员先下车。主芯还在车上，等会儿再送进隔离炉。';
      burst(s, 'heal', target.x, target.y, '#b3ddc5', 12);
    } else if (target.kind === 'train-divert') {
      ending.diverted = true;
      s.message = '主芯沿滑轨进了隔离炉。追兵跟错了目标。芯留在炉里，谁也没把它揣走。';
      burst(s, 'spark', target.x, target.y, '#d2e7b9', 12);
    } else if (target.kind === 'train-vent') {
      var foe = s.enemies.find(function (e) { return e.trainReturner && e.hp > 0; });
      if (!foe || dist(foe, { x: 660, y: 300 }) > 180) {
        s.message = '陶铆：它还没走到炉口，等它靠近导流圈。'; s.messageTime = 3;
        return false;
      }
      ending.ventLeft = 7;
      damageEnemy(s, foe, 12, p.id, null, true);
      if (foe.hp > 0) {
        foe.rhythm = null; foe.chargeTime = 0; foe.rushHitIds = [];
        foe.stagger = 2.8; foe.posture = 0; foe.attackCd = 0.9;
        openWeakpoint(s, foe, p.id, 'counter', 4.2);
        s.message = '护板松了！趁蒸汽散开前，打它露出来的芯。';
      }
      burst(s, 'steam', 660, 300, '#c9dfd9', 16);
      burst(s, 'spark', foe.x, foe.y, '#ffd18f', 12);
    } else if (target.kind === 'train-cache') {
      if (!c.arrived || s.storyFind === 'letter') return false;
      s.storyFind = 'letter';
      s.message = '暗格里是一封写给北方的旧信，还有一枚没点过的灯芯。';
      s.messageTime = 7;
      burst(s, 'spark', target.x, target.y, '#f0d7a2', 10);
    } else if (target.kind === 'train-lamp') {
      ending.lampLit = true;
      event(s, 'interact', { playerId: p.id, x: target.x, y: target.y });
      finish(s, 'won'); syncTrainChapter(s); return true;
    } else return false;
    s.messageTime = target.kind === 'chapter-note' ? 8 : 5;
    event(s, 'interact', { playerId: p.id, x: target.x, y: target.y });
    syncTrainChapter(s); setHint(s); return true;
  }
  function trainCartTarget(s) {
    if (!trainCartHere(s) || !s.chapter.started || s.chapter.unloaded) return null;
    var c = s.chapter.cart;
    return { id: 'train-cart', escortCart: true, x: c.x, y: c.y, r: 60, hp: c.hp,
      downed: false, invuln: c.hitCd, guarding: false, guardWindow: 0, dashWindow: 0, dashTime: 0, ward: 0 };
  }
  function damageTrainCart(s, amount, source) {
    var c = s.chapter, cart = c.cart;
    if (!trainCartHere(s) || !c.started || c.unloaded || cart.hitCd > 0 || s.status !== 'playing') return false;
    var damage = source === 'charge' ? 2 : 1;
    cart.hp = Math.max(0, cart.hp - damage); cart.hitCd = 0.8;
    event(s, 'train-hit', { cartId: 'train-cart', amount: damage, hp: cart.hp, source: source,
      x: cart.x, y: cart.y });
    burst(s, 'spark', cart.x, cart.y, '#e6b17f', 8);
    if (cart.hp <= 0) {
      cart.moving = false; finish(s, 'lost');
      s.message = '护栏散了，救援车没能驶过旧线。'; s.objective = '重新整备，再来接这趟车';
    }
    return true;
  }
  function advanceTrainChapter(s, dt) {
    if (!isTrainChapter(s) || dt <= 0 || s.status !== 'playing') return;
    var c = s.chapter, cart = c.cart;
    if (s.room.index === 8 && c.ending.ventLeft > 0) {
      c.ending.ventLeft = Math.max(0, c.ending.ventLeft - dt);
      if (c.ending.ventLeft < 0.005) c.ending.ventLeft = 0;
    }
    if (c.unloaded || !trainCartHere(s)) return;
    cart.hitCd = Math.max(0, cart.hitCd - dt);
    if (c.coolingStarted && !c.cooled) {
      c.coolingLeft = Math.max(0, c.coolingLeft - dt);
      if (c.coolingLeft <= 0.000001) {
        c.coolingLeft = 0; c.cooled = true;
        s.message = '陶铆：温度下来了。收管子，走！'; s.messageTime = 5;
      }
    }
    if (cart.moving) {
      var limit = cart.roomIndex === 2 && !c.gateOpened ? 600 : cart.roomIndex === 4 && !c.cooled ? 480 : cart.roomIndex === 7 ? 680 : 780;
      var nextX = Math.min(limit, cart.x + 40 * dt), body = trainCartBody({ x: nextX, y: cart.y });
      var people = alivePlayers(s).slice();
      if (railAllyHere(s) && !s.railAlly.downed) people.push(s.railAlly);
      if (!people.some(function (p) { return circleRect({ x: p.x, y: p.y, r: p.r + 1 }, body); })) cart.x = nextX;
      // Snap station approaches before compact JSON rounds them onto the stop.
      if (limit - cart.x <= 0.005) cart.x = limit;
      if (cart.x >= limit) {
        cart.x = limit;
        if (limit !== 780) {
          cart.moving = false;
          if (cart.roomIndex === 7) c.arrived = true;
        } else {
          var next = TRAIN_ROUTE[TRAIN_ROUTE.indexOf(cart.roomIndex) + 1];
          if (s._split) s._split.pendingCart = next;
          else { cart.roomIndex = next; cart.x = 180; }
        }
      }
    }
    syncTrainChapter(s);
  }
  function moveTrainCart(s, index) {
    if (!isTrainChapter(s) || !s.rooms[index] || s.status !== 'playing') return;
    var c = s.chapter, old = c.cart.roomIndex;
    var entry = trainCartBody({ x: 180, y: 300 }), all = partyPlayers(s);
    if (Object.keys(all).some(function (key) {
      return s.playerRooms[key] === index && !all[key].downed && circleRect(all[key], entry);
    }) || s.railAlly && s.railAlly.roomIndex === index && !s.railAlly.downed && circleRect(s.railAlly, entry)) return;
    c.cart.roomIndex = index; c.cart.x = 180;
    s.rooms[index].discovered = true;
    // The car's scene stays occupied even if both people are scouting elsewhere.
    // Existing room arrays remain intact; the car is a shared dynamic actor.
    [old, index].forEach(function (room) {
      s.players = splitPlayers(s, room);
      s.companions = (s._split.allCompanions || s.companions).filter(function (fox) { return s.playerRooms[fox.ownerId] === room; });
      selectSplitScene(s, room);
      if (room === old) {
        // A vehicle damage cue belongs to the room where the vehicle can be drawn.
        s.events = s.events.filter(function (entry) { return entry.type !== 'train-hit'; });
        s.combatEvents = s.combatEvents.filter(function (entry) { return entry.type !== 'train-hit'; });
      }
      syncTrainChapter(s); cacheSplitScene(s);
    });
  }
  function createRelay(s) {
    s.mission.name = '接力夺宝'; s.mission.goal = '带回炉芯，在苔灯撤离站按 E 交付';
    s.mission.total = 1; s.mission.phase = 'search';
    s.rooms = ['苔灯撤离站', '断桥庭院', '炉芯密库'].map(function (name, i) {
      return { index: i, id: 'relay-' + i, name: name, kind: i ? 'battle' : 'extraction',
        gx: i, gy: 0, neighbors: i === 1 ? [0, 2] : [1], cleared: !i,
        visited: false, discovered: true };
    });
    s.relay = { coreId: '', coreRoom: 2, extractionRoom: 0, delivered: false, throws: 0, catches: 0, perfectCatches: 0 };
    s.rooms.forEach(function (room) {
      var data = { walls: [rect(0, 0, W, 28), rect(0, H - 28, W, 28), rect(0, 0, 28, H), rect(W - 28, 0, 28, H)],
        doors: [], portals: [], props: [], enemies: [], fires: [], switches: [], pickups: [], fountains: [], interactables: [] };
      if (room.index < 2) data.portals.push({ id: 'relay-east-' + room.index, x: 884, y: 300, r: 26,
        target: room.index + 1, active: true, label: s.rooms[room.index + 1].name });
      if (room.index > 0) data.portals.push({ id: 'relay-west-' + room.index, x: 76, y: 300, r: 26,
        target: room.index - 1, active: true, back: true, label: s.rooms[room.index - 1].name });
      if (room.index === 0) {
        data.walls.push(rect(410, 130, 120, 45), rect(410, 425, 120, 45));
        data.interactables.push({ id: 'relay-exit', kind: 'relay-extraction', x: 120, y: 300, r: 34,
          active: true, used: false, label: '交付炉芯', description: '携带炉芯时按 E 交付' });
      } else if (room.index === 1) {
        data.walls.push(rect(380, 110, 55, 145), rect(570, 345, 55, 145));
        data.props.push(prop(s, 'crate', 490, 170), prop(s, 'barrel', 480, 445));
        data.enemies.push(enemy(s, 'chaser', 610, 200), enemy(s, 'shooter', 750, 410));
        data.pickups.push({ id: id(s, 'pickup-'), kind: 'heart', x: 500, y: 300, r: 14, amount: 2 });
      } else {
        data.walls.push(rect(360, 105, 70, 115), rect(360, 380, 70, 115));
        data.enemies.push(enemy(s, 'chaser', 610, 165), enemy(s, 'chaser', 620, 440));
        var sentinel = enemy(s, 'duelist', 805, 300); sentinel.hp = sentinel.maxHp = 14;
        data.enemies.push(sentinel);
        var core = prop(s, 'core', 720, 300);
        core.r = 14; core.hp = core.maxHp = 1; core.flightTime = 0; core.catchLock = 0;
        core.knockCd = 0; core.thrower = null; core.hitIds = [];
        data.props.push(core); s.relay.coreId = core.id;
        data.pickups.push({ id: id(s, 'pickup-'), kind: 'heart', x: 500, y: 300, r: 14, amount: 2 });
      }
      s.roomData[room.index] = data;
    });
  }
  function createRescue(s) {
    var flip = s.seed % 2 ? -1 : 1;
    var rival = Math.floor(s.seed / 2) % 2 ? 'brute' : 'duelist';
    var layouts = [
      ['苔灯撤离站', 'extraction', 0, 0, [1, 3]],
      ['旧渠捷径', 'battle', 1, 0, [0, 2]],
      ['失联避难站', 'rescue', 2, 0, [1, 5, 6]],
      ['轨道西口', 'puzzle', 0, flip, [0, 4]],
      ['检修栈道', 'puzzle', 1, flip, [3, 5]],
      ['轨道东口', 'puzzle', 2, flip, [2, 4]],
      ['精英巢', 'battle', 2, -flip, [2]]
    ];
    s.mission.name = '失联救援';
    s.mission.goal = '找到伤员，带他回苔灯撤离站';
    s.mission.total = 2;
    s.rescue = { phase: 'search', guide: '', room: 2, x: 650, y: 280, eliteId: '', eliteDown: false, water: 0 };
    s.rooms = layouts.map(function (row, index) {
      return { index: index, id: 'rescue-' + index, name: row[0], kind: row[1],
        gx: row[2], gy: row[3] || 0, neighbors: row[4], cleared: false, visited: false, discovered: true };
    });
    s.rooms.forEach(function (room) {
      var data = { walls: [], doors: [], portals: [], props: [], enemies: [], fires: [], switches: [], pickups: [],
        fountains: [], interactables: [] };
      addChapterRoutes(s, room, data, 'rescue-path-', function () { return true; }, '通往下一间', '');
      if (room.index === 0) {
        data.walls.push(rect(330, 125, 120, 45), rect(565, 420, 100, 48));
      } else if (room.index === 1) {
        data.walls.push(rect(255, 141, 68, 56), rect(635, 402, 68, 56));
        data.props.push(prop(s, 'barrel', 313, 439));
        data.enemies.push(enemy(s, rival === 'brute' ? 'shooter' : 'chaser', 660, 190));
      } else if (room.index === 2) {
        data.walls.push(rect(580, 136, 120, 55), rect(595, 398, 111, 54));
        data.props.push(prop(s, 'crate', 735, 385));
        data.enemies.push(enemy(s, 'chaser', 370, 252));
      } else if (room.index === 3) {
        data.walls.push(rect(268, 141, 70, 105));
      } else if (room.index === 4) {
        data.walls.push(rect(340, 135, 60, 92), rect(560, 373, 60, 92));
        data.pickups.push({ id: id(s, 'pickup-'), kind: 'heart', x: 480, y: 300, r: 14, amount: 2 });
      } else if (room.index === 5) {
        data.walls.push(rect(687, 345, 65, 80));
        data.enemies.push(enemy(s, 'chaser', 650, 170));
      } else {
        data.walls.push(rect(210, 210, 75, 90), rect(675, 364, 70, 95));
        var elite = enemy(s, rival, 620, 308);
        elite.elite = true;
        elite.relicBuff = Object.keys(BUFFS)[(s.seed >>> 2) % Object.keys(BUFFS).length];
        elite.hp = elite.maxHp = (rival === 'brute' ? 23 : 20) + (s.playerCount > 1 ? 7 : 0);
        data.enemies.push(elite); s.rescue.eliteId = elite.id;
      }
      data.enemies.forEach(function (e) { placeEnemyInRoom(data, e); });
      s.roomData[room.index] = data;
    });
  }
  var RESCUE_PAD = { x: 160, y: 300 };
  function syncRescue(s) {
    var run = s.rescue, playing = s.status === 'playing';
    var local = playing && s.room.index === run.room;
    var survivor = s.interactables.find(function (q) { return q.kind === 'rescue-survivor'; });
    var extract = s.interactables.find(function (q) { return q.kind === 'rescue-extract'; });
    var nextExtract = playing && run.phase === 'escort' && run.room === 0 && dist(run, RESCUE_PAD) < 100;
    var used = run.phase === 'complete';
    if (s.room.index === 0 && (!extract || extract.active !== nextExtract || extract.used !== used)) {
      s.interactables = s.interactables.filter(function (q) { return q.kind !== 'rescue-extract'; }).concat({
        id: 'rescue-extract', kind: 'rescue-extract', x: RESCUE_PAD.x, y: RESCUE_PAD.y, r: 32, active: nextExtract,
        used: used, label: '护送伤员撤离', description: '把伤员带到撤离灯旁'
      });
    }
    var label = run.phase === 'search' ? '扶起伤员' : '接手护送';
    if (local && (!survivor || survivor.x !== run.x || survivor.y !== run.y || survivor.label !== label)) {
      s.interactables = s.interactables.filter(function (q) { return q.kind !== 'rescue-survivor'; }).concat({
        id: 'rescue-survivor', kind: 'rescue-survivor', x: run.x, y: run.y, r: 25, active: true,
        used: false, label: label, description: '失联的探险队员'
      });
    } else if (!local && survivor) {
      s.interactables = s.interactables.filter(function (q) { return q.kind !== 'rescue-survivor'; });
    }
    s.mission.phase = run.phase;
    if (playing) s.mission.progress = run.phase === 'search' ? 0 : 1;
  }
  function rescueInteraction(s, p, item) {
    var run = s.rescue;
    if (item.kind === 'rescue-extract') {
      if (run.guide !== p.id) {
        s.message = '让护送伤员的人来确认撤离。'; s.messageTime = 3; return false;
      }
      run.x = RESCUE_PAD.x; run.y = RESCUE_PAD.y;
      finish(s, 'won');
      syncRescue(s);
      return true;
    }
    if (!foxSight(s, p, run, 3)) return false;
    var first = run.phase === 'search';
    run.phase = 'escort'; run.guide = p.id;
    if (first) {
      var scene = s.roomData[1];
      [[303, 213], [689, 410]].forEach(function (xy, i) {
        var foe = enemy(s, i ? 'charger' : 'shooter', xy[0], xy[1]);
        if (placeEnemyInRoom(scene, foe)) scene.enemies.push(foe);
      });
      s.rooms[1].cleared = false;
    }
    s.message = first ? '伤员：我还能走。渠里水声一响就别往下冲，走轨道也能回去。' : '现在由你护送伤员。';
    s.messageTime = first ? 6 : 3;
    syncRescue(s); setHint(s);
    return true;
  }
  function rescueArrival(s, guide) {
    var run = s.rescue;
    if (!run || run.phase !== 'escort' || run.guide !== guide.id) return;
    run.room = s.room.index;
    var spots = [[0, 40], [0, -40], [40, 0], [-40, 0]];
    var spot = spots.find(function (at) { return !collides(s, guide.x + at[0], guide.y + at[1], 12, 'rescue-survivor', false); });
    run.x = guide.x + (spot ? spot[0] : 0);
    run.y = guide.y + (spot ? spot[1] : 0);
  }
  function rescueWater(s, p) {
    return s.rescue && s.rescue.phase === 'escort' && s.room.index === 1 &&
      s.rescue.water >= 3.6 && p.x >= 380 && p.x <= 580 && p.y >= 70 && p.y <= 530;
  }
  function rescuePortalReady(s, p) {
    return !s.rescue || s.rescue.guide !== p.id || dist(s.rescue, p) <= 165;
  }
  function updateRescue(s, dt) {
    var run = s.rescue;
    if (!run || run.phase !== 'escort') return;
    if (!s._split || s._split.advanceGlobals) run.water = (run.water + dt) % 6;
    // Active tide is a slow but avoidable burst across the marked channel.
    alivePlayers(s).forEach(function (p) {
      if (rescueWater(s, p)) damagePlayer(s, p, 1, 'fire');
    });
    var guide = s.room.index === run.room && s.players[run.guide];
    if (!guide || guide.downed || s.status !== 'playing') return;
    var distance = dist(run, guide);
    if (distance <= 42) return;
    var patient = { id: 'rescue-survivor', x: run.x, y: run.y, r: 12 };
    var next = foxWaypoint(s, patient, guide);
    var dx = next.x - patient.x, dy = next.y - patient.y, gap = len(dx, dy);
    var speed = distance > 145 ? 240 : rescueWater(s, patient) ? 137 : 192;
    if (gap > 0.1) {
      var travel = Math.min(gap, (next === guide ? distance - 42 : gap), speed * dt);
      move(s, patient, dx * travel / gap, dy * travel / gap, false);
      run.x = patient.x; run.y = patient.y;
    }
  }
  function createHunt(s) {
    var cells = [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1]];
    var names = ['苔灯哨站', '旧木场', '火药回廊', '苔火猎窝', '断柱庭院', '回声水道'];
    s.mission.name = '苔火猎场'; s.mission.goal = '循着足迹与声音，击败逐迹巨兽';
    s.mission.total = 1; s.mission.phase = 'track';
    s.rooms = cells.map(function (cell, i) {
      return { index: i, id: 'hunt-' + i, name: names[i], kind: i ? 'hunt' : 'camp',
        gx: cell[0], gy: cell[1], neighbors: [(i + 5) % 6, (i + 1) % 6],
        cleared: false, visited: false, discovered: true };
    });
    s.hunt = { targetId: '', targetRoom: 3, defeated: false, previousRoom: null,
      lastSeenRoom: null, lastSeenAt: 0, heardFrom: null, tracks: [],
      noiseRoom: null, noiseAt: 0, noiseLevel: 0, roamTimer: 6, lures: 0,
      arrival: null, lastLureAt: 0, stepAt: { p1: 0 } };
    if (s.players.p2) s.hunt.stepAt.p2 = 0;
    s.rooms.forEach(function (room) {
      var data = { walls: [rect(0, 0, W, 28), rect(0, H - 28, W, 28), rect(0, 0, 28, H), rect(W - 28, 0, 28, H)],
        doors: [], portals: [], props: [], enemies: [], fires: [], switches: [], pickups: [], fountains: [], interactables: [] };
      room.neighbors.forEach(function (next) {
        var dest = s.rooms[next], dx = dest.gx - room.gx, dy = dest.gy - room.gy;
        data.portals.push({ id: 'hunt-door-' + room.index + '-' + next,
          x: dx ? dx > 0 ? 884 : 76 : 480, y: dy ? dy > 0 ? 524 : 76 : 300,
          r: 27, target: next, active: true, label: names[next] });
      });
      // Wide central lanes keep every portal reachable for both the players and
      // the large hunter. Cover is useful, but never seals a whole corridor.
      if (room.index % 2) data.walls.push(rect(350, 132, 70, 100), rect(550, 368, 70, 100));
      else data.walls.push(rect(350, 148, 130, 42), rect(480, 410, 130, 42));
      data.props.push(prop(s, 'barrel', 660, 270), prop(s, 'barrel', 300, 330), prop(s, 'crate', 480, 225));
      if (room.index === 2 || room.index === 5) data.enemies.push(enemy(s, 'chaser', 700, 435));
      if (room.index === 0 || room.index === 3 || room.index === 5) {
        data.pickups.push({ id: id(s, 'pickup-'), kind: 'heart', x: 480, y: 345, r: 14, amount: 2 });
      }
      if (room.index === 3) {
        var target = enemy(s, 'brute', 690, 300);
        target.huntTarget = true; target.name = '逐迹巨兽'; target.elite = true;
        target.hp = target.maxHp = s.playerCount > 1 ? 54 : 38;
        target.speed = 82; target.attackCd = 1.1;
        data.enemies.push(target); s.hunt.targetId = target.id;
      }
      data.enemies.forEach(function (foe) { placeEnemyInRoom(data, foe); });
      s.roomData[room.index] = data;
    });
    // An old, readable trail gives the first hunt a direction before the beast
    // starts roaming. New tracks later reveal its actual path, not its future.
    [0, 1, 2].forEach(function (from) { huntTrack(s, from, from + 1, from); });
  }
  function huntDistance(s, from, to) {
    var queue = [{ room: from, distance: 0 }], seen = {};
    seen[from] = true;
    for (var i = 0; i < queue.length; i += 1) {
      var current = queue[i];
      if (current.room === to) return current.distance;
      s.rooms[current.room].neighbors.forEach(function (next) {
        if (!seen[next]) { seen[next] = true; queue.push({ room: next, distance: current.distance + 1 }); }
      });
    }
    return Infinity;
  }
  function huntTrack(s, from, to, roomIndex) {
    var source = s.rooms[from], dest = s.rooms[to], room = s.rooms[roomIndex];
    var dx = dest.gx - source.gx, dy = dest.gy - source.gy;
    var entering = roomIndex === to;
    var x = dx ? dx > 0 ? entering ? 132 : 828 : entering ? 828 : 132 : 480;
    var y = dy ? dy > 0 ? entering ? 132 : 468 : entering ? 468 : 132 : 300;
    if (!room || room.neighbors.indexOf(entering ? from : to) < 0) return;
    s.hunt.tracks.push({ room: roomIndex, from: from, to: to, x: x, y: y, time: s.time });
    if (s.hunt.tracks.length > 24) s.hunt.tracks.shift();
  }
  function huntNoise(s, level, x, y) {
    if (s.mode !== 'hunt' || s.hunt.defeated || s.status !== 'playing') return;
    var run = s.hunt, room = s.room.index;
    if (huntDistance(s, run.targetRoom, room) > level) return;
    // Nearby footsteps cannot erase a shot or explosion from the next room.
    if (level < run.noiseLevel && s.time - run.noiseAt < 2.2) return;
    var newLure = level >= 2 && run.targetRoom !== room &&
      (run.noiseRoom !== room || s.time - run.lastLureAt >= 5);
    run.noiseRoom = room; run.noiseAt = s.time; run.noiseLevel = level;
    if (newLure) {
      run.lures += 1; run.lastLureAt = s.time;
      event(s, 'hunt-lured', { room: room, x: x, y: y, level: level });
    }
  }
  function huntEnemy(s) {
    var data = s.hunt.targetRoom === s.room.index ? s : s.roomData[s.hunt.targetRoom];
    return data && data.enemies.find(function (e) { return e.id === s.hunt.targetId && e.huntTarget && e.hp > 0; });
  }
  function moveHunter(s, to) {
    var run = s.hunt, from = run.targetRoom;
    if (from === s.room.index || s.rooms[from].neighbors.indexOf(to) < 0) return false;
    var source = s.roomData[from], destination = to === s.room.index ? s : s.roomData[to];
    var target = huntEnemy(s);
    if (!source || !destination || !target) return false;
    var oldX = target.x, oldY = target.y;
    var dx = s.rooms[to].gx - s.rooms[from].gx, dy = s.rooms[to].gy - s.rooms[from].gy;
    target.x = dx ? dx > 0 ? 122 : W - 122 : 480;
    target.y = dy ? dy > 0 ? 122 : H - 122 : 300;
    if (!placeEnemyInRoom(destination, target, to === s.room.index ? alivePlayers(s) : [])) {
      target.x = oldX; target.y = oldY; return false;
    }
    source.enemies = source.enemies.filter(function (e) { return e.id !== target.id; });
    target.rhythm = null; target.windup = 0; target.chargeTime = 0; target.stagger = 0; target.weakTime = 0;
    target.attackCd = 1.25; target.navTime = 0; target.navX = target.x; target.navY = target.y;
    destination.enemies.push(target);
    run.previousRoom = from; run.targetRoom = to; run.roamTimer = 6; run.arrival = null;
    huntTrack(s, from, to, from); huntTrack(s, from, to, to);
    run.heardFrom = s.rooms[s.room.index].neighbors.indexOf(to) >= 0 ? to : null;
    if (to === s.room.index) {
      if (alivePlayers(s).some(function (p) { return lineClear(s, p, target, 2); })) {
        run.lastSeenRoom = to; run.lastSeenAt = s.time;
      }
      run.heardFrom = null;
      s.message = '逐迹巨兽循声而至'; s.messageTime = 2;
    }
    return true;
  }
  function updateHunt(s, dt) {
    if (s.mode !== 'hunt' || s.hunt.defeated || s.status !== 'playing') return;
    var run = s.hunt, target = huntEnemy(s);
    run.tracks = run.tracks.filter(function (track) { return s.time - track.time < 90; }).slice(-24);
    if (s.time - run.noiseAt > 8) { run.noiseRoom = null; run.noiseLevel = 0; }
    if (!target) return;
    if (s.playerRooms && Object.keys(partyPlayers(s)).some(function (key) {
      return s.playerRooms[key] === run.targetRoom;
    }) && run.targetRoom !== s.room.index) {
      run.roamTimer = 6;
      return;
    }
    if (run.targetRoom === s.room.index) {
      run.arrival = null; run.roamTimer = 6; run.heardFrom = null;
      if (alivePlayers(s).some(function (p) { return lineClear(s, p, target, 2); })) {
        run.lastSeenRoom = s.room.index; run.lastSeenAt = s.time;
      }
      return;
    }
    if (run.heardFrom !== null && s.rooms[s.room.index].neighbors.indexOf(run.heardFrom) < 0) run.heardFrom = null;
    if (run.arrival) {
      run.arrival.remaining = Math.max(0, run.arrival.remaining - dt);
      if (run.arrival.remaining <= 0) moveHunter(s, run.arrival.to);
      return;
    }
    run.roamTimer = Math.max(0, run.roamTimer - dt);
    if (run.roamTimer > 0) return;
    var neighbors = s.rooms[run.targetRoom].neighbors;
    var destination;
    if (run.noiseRoom !== null && run.noiseRoom !== run.targetRoom && s.time - run.noiseAt <= 8) {
      destination = neighbors.slice().sort(function (a, b) {
        return huntDistance(s, a, run.noiseRoom) - huntDistance(s, b, run.noiseRoom) || a - b;
      })[0];
    } else {
      var options = neighbors.filter(function (n) { return n !== run.previousRoom; });
      destination = options[Math.floor(random(s) * options.length)];
    }
    if (destination === s.room.index) {
      var door = s.portals.find(function (gate) { return gate.target === run.targetRoom; });
      run.arrival = { from: run.targetRoom, to: destination, remaining: 1.15, duration: 1.15 };
      run.heardFrom = run.targetRoom;
      s.message = '门后传来沉重脚步'; s.messageTime = 1.2;
      event(s, 'hunt-arrival', { from: run.targetRoom, to: destination, room: destination,
        x: door ? door.x : 480, y: door ? door.y : 300, duration: 1.15 });
    } else moveHunter(s, destination);
  }
  function dispatchPhase(d, time) {
    if (d.circuit !== 'vent') return d.circuit;
    var beat = Math.max(0, time - d.changedAt) % DISPATCH_PERIOD;
    return beat >= DISPATCH_FIRE && beat < DISPATCH_END ? 'active' :
      beat >= DISPATCH_WARN && beat < DISPATCH_FIRE ? 'warning' : 'idle';
  }
  function dispatchView(s) {
    var d = s && s.mode === 'random' && s.exploration && s.exploration.dispatch;
    if (!d) return null;
    return { room: d.room, bossRoom: s.bossIndex, circuit: d.circuit,
      station: !!s.room && s.room.index === d.room, arena: !!s.room && s.room.index === s.bossIndex,
      phase: dispatchPhase(d, s.time), lights: DISPATCH_LIGHTS, vent: DISPATCH_VENT, openedAt: d.openedAt };
  }
  function setDispatchCircuit(s, p, target) {
    var d = s.exploration && s.exploration.dispatch;
    if (!d || s.room.index !== d.room || !foxSight(s, p, target, 3)) return false;
    var circuit = target.kind === 'dispatch-light' ? 'light' : 'vent';
    if (d.circuit === circuit || d.circuit !== 'off' && s.time - d.changedAt < DISPATCH_SWITCH_DELAY) return false;
    d.circuit = circuit; d.changedAt = s.time;
    s.message = circuit === 'light' ? '照明线接上了。可以先接好再一起进，也可以留在站里把巡灯机引开。' : '气口按拍喷气。先接线再进更稳；留人在站里，也能把大怪引到气口。';
    s.messageTime = 3;
    burst(s, 'spark', target.x, target.y, circuit === 'light' ? '#eac08a' : '#9ad4d7', 8);
    return true;
  }
  function updateDispatchVent(s) {
    var d = s.exploration && s.exploration.dispatch;
    if (!d || d.circuit !== 'vent' || s.room.index !== s.bossIndex ||
        d.openedAt !== null && s.time - d.openedAt < DISPATCH_PERIOD - (DISPATCH_END - DISPATCH_FIRE)) return;
    if (dispatchPhase(d, s.time) !== 'active') return;
    var boss = s.enemies.find(function (e) {
      return e.kind === 'boss' && e.hp > 0 && e.weakTime <= 0 && dist(e, DISPATCH_VENT) <= e.r + DISPATCH_VENT.r;
    });
    if (!boss) return;
    d.openedAt = s.time;
    openWeakpoint(s, boss, null, 'counter', 2.2);
    boss.ventOpenUntil = s.time + 2.2;
    burst(s, 'steam', boss.x, boss.y, '#b0dbe2', 12);
    s.message = '泄压掀开了护板。'; s.messageTime = 2;
  }
  function createExploration(s) {
    // A small polyomino begins with one loop, then grows in a different shape
    // for each seed. Every touching pair of cells has a two-way doorway.
    var cells = [[0, 0], [1, 0], [1, 1], [0, 1]], occupied = {};
    var vectors = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    cells.forEach(function (c) { occupied[c.join(',')] = true; });
    while (cells.length < 12) {
      var candidates = [];
      cells.forEach(function (c) {
        vectors.forEach(function (v) {
          var n = [c[0] + v[0], c[1] + v[1]];
          if (!occupied[n.join(',')] && Math.abs(n[0]) <= 3 && Math.abs(n[1]) <= 3) candidates.push(n);
        });
      });
      var selected = candidates[Math.floor(random(s) * candidates.length)];
      occupied[selected.join(',')] = true; cells.push(selected);
    }
    var lookup = {};
    cells.forEach(function (c, i) { lookup[c.join(',')] = i; });
    s.rooms = cells.map(function (c, i) {
      var neighbors = [];
      vectors.forEach(function (v) {
        var n = lookup[[c[0] + v[0], c[1] + v[1]].join(',')];
        if (n !== undefined) neighbors.push(n);
      });
      return { index: i, id: 'ruin-' + i, name: i ? '迷雾遗迹' : '远征入口', kind: i ? 'battle' : 'camp',
        gx: c[0], gy: c[1], neighbors: neighbors, cleared: !i, visited: false, discovered: !i, elite: false };
    });
    var distances = { 0: 0 }, queue = [0];
    for (var head = 0; head < queue.length; head += 1) {
      s.rooms[queue[head]].neighbors.forEach(function (n) {
        if (distances[n] === undefined) { distances[n] = distances[queue[head]] + 1; queue.push(n); }
      });
    }
    s.bossIndex = queue.reduce(function (best, n) { return distances[n] >= distances[best] ? n : best; }, 0);
    s.rooms[s.bossIndex].kind = 'boss'; s.rooms[s.bossIndex].name = '沉眠炉心';
    var battleRooms = s.rooms.filter(function (r) { return r.kind === 'battle'; });
    for (var i = battleRooms.length - 1; i > 0; i -= 1) {
      var j = Math.floor(random(s) * (i + 1)), swap = battleRooms[i]; battleRooms[i] = battleRooms[j]; battleRooms[j] = swap;
    }
    var relicPool = Object.keys(BUFFS);
    for (var b = relicPool.length - 1; b > 0; b -= 1) {
      var k = Math.floor(random(s) * (b + 1)), relic = relicPool[b]; relicPool[b] = relicPool[k]; relicPool[k] = relic;
    }
    var eliteKinds = ['duelist', 'brute', 'pyromancer'];
    for (var q = eliteKinds.length - 1; q > 0; q -= 1) {
      var pick = Math.floor(random(s) * (q + 1)), old = eliteKinds[q]; eliteKinds[q] = eliteKinds[pick]; eliteKinds[pick] = old;
    }
    eliteKinds = ['hookwarden'].concat(eliteKinds.slice(0, 2));
    // Reuse one of the three initial elite slots. Keep the same shuffle and
    // random draws while ensuring the wall puzzle has its real heavy guard.
    if (eliteKinds.indexOf('brute') < 0) eliteKinds[2] = 'brute';
    battleRooms.slice(0, 3).forEach(function (r, index) {
      r.elite = true; r.eliteKind = eliteKinds[index]; r.eliteBuff = relicPool[index];
      if (r.eliteKind === 'brute') r.eventKind = 'breach';
    });
    battleRooms.slice(3, 5).forEach(function (r, index) { r.eventKind = index ? 'lift' : 'sluice'; });
    battleRooms.slice(5, 7).forEach(function (r, index) { r.eventKind = index ? 'storehouse' : 'forge'; });
    // Route choices use a separate seed-derived order: changing an encounter
    // never consumes the content RNG used by elites and machinery rooms.
    var plain = s.rooms.filter(function (r) { return r.kind === 'battle' && !r.elite && !r.eventKind; });
    var far = plain.filter(function (r) { return distances[r.index] >= 2; });
    var refuge = (far.length ? far : plain).slice().sort(function (a, b) {
      return (a.neighbors.length === 1 ? 0 : 1) - (b.neighbors.length === 1 ? 0 : 1) ||
        a.neighbors.length - b.neighbors.length || ((a.index + s.seed) % 13) - ((b.index + s.seed) % 13);
    })[0];
    refuge.kind = 'refuge'; refuge.name = '避风灯室'; refuge.cleared = true;
    var encounters = ['patrol', 'crossfire', 'bulwark'];
    plain.filter(function (r) { return r !== refuge; }).forEach(function (r, index) { r.encounter = encounters[(s.seed + index) % 3]; });
    s.exploration = { kills: 0, target: 0, totalEnemies: 0, bossAwake: false, bossSpawned: false, bossDefeated: false };
    if (s.seed % 3 === 0) {
      var core = s.rooms[s.bossIndex];
      function circuitDistance(r) { return Math.abs(r.gx - core.gx) + Math.abs(r.gy - core.gy); }
      var station = plain.filter(function (r) { return r !== refuge; }).sort(function (a, b) {
        return circuitDistance(a) - circuitDistance(b) || b.neighbors.length - a.neighbors.length || a.index - b.index;
      })[0];
      if (station) s.exploration.dispatch = { room: station.index, circuit: 'off', changedAt: 0, openedAt: null };
    }
    var lanternRoom = s.rooms.find(function (r) { return r.kind === 'battle' && !r.elite && !r.eventKind; });
    s.rooms.forEach(function (r) {
      var data = randomRoomContent(s, r, r.eventKind === 'breach' || r === lanternRoom);
      s.roomData[r.index] = data;
      s.exploration.totalEnemies += data.enemies.length;
    });
    s.exploration.target = Math.ceil(s.exploration.totalEnemies * 0.6);
    tagExpeditionMoods(s);
    if (s.unlocks.foxRescued !== true) addFoxRescue(s);
    s.mission.name = '迷雾远征'; s.mission.goal = '探索遗迹，唤醒并击败炉心守卫';
    s.mission.total = s.exploration.target; s.mission.phase = 'explore';
  }
  function addFoxRescue(s) {
    // Deterministic side-room placement consumes no random draw or serial id.
    // The cage never occupies a solid tile or changes a doorway or enemy count.
    var candidates = s.rooms.filter(function (room) { return room.kind === 'battle' && !room.elite && !room.eventKind; })
      .sort(function (a, b) { return (a.neighbors.length === 1 ? 0 : 1) - (b.neighbors.length === 1 ? 0 : 1) || a.neighbors.length - b.neighbors.length || a.index - b.index; });
    for (var i = 0; i < candidates.length; i += 1) {
      var room = candidates[i], data = s.roomData[room.index], positions = [[710, 240], [730, 380], [230, 440], [450, 430], [450, 180]];
      for (var j = 0; j < positions.length; j += 1) {
        var point = { x: positions[j][0], y: positions[j][1], r: 24 };
        if (data.walls.some(function (w) { return circleRect(point, w); }) ||
            data.props.some(function (q) { return solidProp(q) && dist(point, q) < point.r + q.r + 15; }) ||
            data.fires.some(function (f) { return f.active && dist(point, f) < point.r + f.r + 15; }) ||
            data.enemies.some(function (e) { return dist(point, e) < point.r + e.r + 26; })) continue;
        data.interactables.push({ id: 'fox-cage-' + room.index, kind: 'fox-cage', x: point.x, y: point.y, r: 22,
          label: '打开旧笼门', active: true, used: false });
        s.foxRescue = { roomIndex: room.index, rescued: false }; return;
      }
    }
  }
  function randomRoomContent(s, room, withLantern) {
    var data = { walls: [],
      doors: [], portals: [], props: [], enemies: [], fires: [], switches: [], pickups: [], fountains: [], interactables: [] };
    var exits = { north: false, east: false, south: false, west: false };
    room.neighbors.forEach(function (index) {
      var next = s.rooms[index], dx = next.gx - room.gx, dy = next.gy - room.gy;
      var direction = dx > 0 ? 'east' : dx < 0 ? 'west' : dy > 0 ? 'south' : 'north';
      exits[direction] = true;
      var x = dx > 0 ? 884 : dx < 0 ? 76 : 480, y = dy > 0 ? 524 : dy < 0 ? 76 : 300;
      data.portals.push({ id: 'path-' + room.index + '-' + index, x: x, y: y, r: 27,
        target: index, direction: direction, active: true, label: next.kind === 'boss' ? '炉心' : '遗迹通道' });
      data.doors.push({ id: 'door-' + direction, x: dx ? dx > 0 ? 916 : 28 : 436,
        y: dy ? dy > 0 ? 556 : 28 : 256, w: dx ? 16 : 88, h: dy ? 16 : 88, locked: false, label: '通道' });
    });
    // The visible wall is genuinely interrupted at each connected doorway.
    ['north', 'south'].forEach(function (edge) {
      var y = edge === 'north' ? 0 : H - 28;
      if (exits[edge]) data.walls.push(rect(0, y, 424, 28), rect(536, y, W - 536, 28));
      else data.walls.push(rect(0, y, W, 28));
    });
    ['west', 'east'].forEach(function (edge) {
      var x = edge === 'west' ? 0 : W - 28;
      if (exits[edge]) data.walls.push(rect(x, 0, 28, 244), rect(x, 356, 28, H - 356));
      else data.walls.push(rect(x, 0, 28, H));
    });
    if (!room.index) {
      data.props.push(prop(s, 'crate', 320, 230), prop(s, 'barrel', 650, 380), prop(s, 'water', 320, 380));
      data.fountains.push({ id: id(s, 'spring-'), x: 320, y: 380, r: 25 });
      return data;
    }
    if (room.kind === 'boss') {
      data.walls.push(rect(290, 150, 66, 70), rect(604, 380, 66, 70));
      data.props.push(prop(s, 'barrel', 340, 400), prop(s, 'barrel', 640, 200));
      return data;
    }
    var variant = Math.floor(random(s) * 4);
    room.template = variant;
    var layouts = [[], [rect(305, 140, 62, 90), rect(593, 370, 62, 90)],
      [rect(260, 150, 130, 45), rect(570, 405, 130, 45)],
      [rect(295, 380, 70, 85), rect(595, 135, 70, 85)]];
    data.walls = data.walls.concat(layouts[variant]);
    data.props.push(prop(s, 'crate', 330, 345), prop(s, 'barrel', 640, 345));
    if (variant === 2) {
      data.props.push(prop(s, 'water', 330, 425));
      data.fountains.push({ id: id(s, 'spring-'), x: 330, y: 425, r: 25 });
      data.fires.push({ id: id(s, 'fire-'), x: 690, y: 215, r: 27, active: true });
      room.name = '漏水工坊';
    } else room.name = ['回声庭院', '破碎回廊', '余烬工坊', '交叉军械库'][variant];
    var spots = [[690, 140], [740, 435], [235, 400], [230, 170]];
    var kinds = ['chaser', 'shooter', 'shield', 'charger'];
    var count = 3 + (random(s) < 0.5 ? 1 : 0);
    for (var n = 0; n < count; n += 1) {
      var kind = room.elite && !n ? room.eliteKind || 'duelist' : kinds[Math.floor(random(s) * kinds.length)];
      var encounterKinds = room.encounter === 'patrol' ? ['chaser', 'shooter', 'charger', 'chaser'] :
        room.encounter === 'crossfire' ? ['shield', 'shooter', 'shooter', 'chaser'] :
        room.encounter === 'bulwark' ? ['shield', 'shooter', 'charger', 'shield'] : null;
      if (encounterKinds) kind = encounterKinds[n];
      // Consume the original kind draw, then reuse one ordinary slot. Counts,
      // elite slots and subsequent map RNG remain unchanged.
      if (withLantern && n === count - 1) kind = 'lamplighter';
      var encounterSpots = room.encounter === 'patrol' ? [[440, 235], [720, 300], [520, 385], [650, 430]] :
        room.encounter === 'crossfire' ? [[470, 300], [710, 155], [710, 445], [560, 410]] :
        room.encounter === 'bulwark' ? [[520, 300], [740, 240], [660, 420], [700, 350]] : spots;
      var point = encounterSpots[n];
      if (room.encounter && s.seed % 2) point = [W - point[0], H - point[1]];
      var foe = enemy(s, kind, point[0], point[1]);
      if (room.elite && !n) {
        foe.elite = true; foe.relicBuff = room.eliteBuff;
        foe.hp = foe.maxHp = foe.maxHp + 5; foe.r += 4; foe.speed *= 1.08;
      }
      data.enemies.push(foe);
    }
    if (room.kind === 'refuge') {
      // Generate then discard the former ordinary room to retain all subsequent
      // random draws and ids in the existing expedition content.
      room.name = '避风灯室';
      data.walls = data.walls.filter(function (w) { return w.x <= 28 || w.y <= 28 || w.x + w.w >= W - 28 || w.y + w.h >= H - 28; });
      data.enemies = []; data.props = []; data.fires = []; data.fountains = [];
      data.interactables.push({ id: 'refuge-rest-' + room.index, kind: 'refuge-rest', x: 380, y: 300, r: 26,
        label: '歇息 · 全队恢复2点生命', active: true, used: false });
      data.interactables.push({ id: 'refuge-relic-' + room.index, kind: 'refuge-relic', x: 580, y: 300, r: 26,
        label: '借取遗物 · 放弃治疗', active: s.runBuffs.length < 6, used: false });
    } else if (room.encounter) room.name = { patrol: '巡逻交汇处', crossfire: '交叉哨阵', bulwark: '护灯防线' }[room.encounter];
    if (room.eventKind) {
      data.roomEvent = { kind: room.eventKind, stage: 'ready', enemyIds: [], collected: false };
      if (room.eventKind !== 'storehouse' && room.eventKind !== 'breach') data.interactables.push({ id: 'event-' + room.index, kind: room.eventKind, x: 480, y: room.eventKind === 'forge' ? 405 : 440, r: 25,
        label: room.eventKind === 'sluice' ? '开启水闸' : room.eventKind === 'forge' ? '启动锻炉' : '启动升降台', active: true, used: false });
      if (room.eventKind === 'sluice') {
        room.name = '失压水闸';
        var barrier = rect(430, 215, 100, 42); barrier.eventBarrier = true; data.walls.push(barrier);
        data.fires.push({ id: id(s, 'fire-'), x: 480, y: 288, r: 34, active: true, sluiceFire: true });
      } else if (room.eventKind === 'forge') {
        room.name = '余温锻炉';
        // A dedicated interior keeps the machine and every approach clear of
        // the randomly selected cover, without changing doorway geometry.
        data.walls = data.walls.filter(function (w) { return w.x <= 28 || w.y <= 28 || w.x + w.w >= W - 28 || w.y + w.h >= H - 28; });
        data.fires = []; data.fountains = [];
        data.props = [prop(s, 'crate', 330, 210), prop(s, 'barrel', 650, 200)];
      } else if (room.eventKind === 'storehouse') {
        room.name = '封存物资仓';
        data.walls = data.walls.filter(function (w) { return w.x <= 28 || w.y <= 28 || w.x + w.w >= W - 28 || w.y + w.h >= H - 28; });
        data.fires = []; data.fountains = [];
        data.props = [prop(s, 'crate', 330, 345), prop(s, 'barrel', 630, 375)];
        [rect(580, 130, 240, 16), rect(580, 130, 16, 190), rect(804, 130, 16, 190),
          rect(580, 304, 80, 16), rect(740, 304, 80, 16)].forEach(function (wall) { wall.storehouseWall = true; data.walls.push(wall); });
        var seal = prop(s, 'crate', 700, 312); seal.r = 30; seal.hp = seal.maxHp = 8; seal.eventSeal = true; data.props.push(seal);
        data.roomEvent.sealId = seal.id; data.roomEvent.breach = 'sealed';
        data.interactables.push({ id: 'storehouse-switch-' + room.index, kind: 'storehouse-switch', x: 835, y: 370, r: 22,
          label: '转动仓门机关', active: true, used: false });
        data.interactables.push({ id: 'storehouse-cache-' + room.index, kind: 'storehouse-cache', x: 700, y: 230, r: 23,
          label: '领取仓库存货', active: false, used: false });
        data.enemies.forEach(function (foe) { if (foe.x > 550 && foe.y < 345) { foe.x = 450; foe.y = 170; } });
      } else if (room.eventKind === 'breach') {
        room.name = '裂墙藏室';
        data.walls = data.walls.filter(function (w) { return w.x <= 28 || w.y <= 28 || w.x + w.w >= W - 28 || w.y + w.h >= H - 28; });
        data.fires = []; data.fountains = [];
        data.props = data.props.filter(function (q) { return q.kind === 'crate' || q.kind === 'barrel'; });
        // Keep the lower approach clear so the guardian can be baited toward
        // the crack; portable cover belongs beside the northern approach.
        data.props.forEach(function (q) { q.x = q.kind === 'crate' ? 330 : 480; q.y = q.kind === 'crate' ? 175 : 220; });
        [rect(600, 110, 200, 16), rect(600, 110, 16, 212), rect(784, 110, 16, 212),
          rect(600, 304, 44, 18), rect(756, 304, 44, 18)].forEach(function (wall) { wall.breachFrame = true; data.walls.push(wall); });
        var cracked = rect(644, 304, 112, 18); cracked.id = 'breach-wall-' + room.index; cracked.breachWall = true; data.walls.push(cracked);
        var guardian = data.enemies.find(function (foe) { return foe.kind === 'brute' && foe.elite; });
        data.roomEvent.wallId = cracked.id; data.roomEvent.guardianId = guardian.id;
        guardian.x = 200; guardian.y = 465;
        var lantern = data.enemies.find(function (foe) { return foe.kind === 'lamplighter'; });
        if (lantern) { lantern.x = 190; lantern.y = 355; }
        data.enemies.forEach(function (foe) { if (foe !== guardian && foe.x > 580 && foe.y < 345) { foe.x = 480; foe.y = 170; } });
        data.interactables.push({ id: 'breach-cache-' + room.index, kind: 'breach-cache', x: 700, y: 210, r: 23,
          label: '领取藏室补给', active: false, used: false });
      } else room.name = '遗落升降台';
    }
    if (s.exploration.dispatch && room.index === s.exploration.dispatch.room) {
      room.name = '断灯调度站';
      data.interactables.push({ id: 'dispatch-light', kind: 'dispatch-light', x: 380, y: 300, r: 24,
        label: '给炉心照明送电', active: true, used: false });
      data.interactables.push({ id: 'dispatch-vent', kind: 'dispatch-vent', x: 580, y: 300, r: 24,
        label: '给炉心排风送电', active: true, used: false });
    }
    data.enemies.forEach(function (foe) { placeEnemyInRoom(data, foe); });
    return data;
  }
  function placeEnemyInRoom(data, foe, players) {
    function free(x, y) {
      var point = { x: x, y: y, r: foe.r };
      return x >= 30 + foe.r && x <= W - 30 - foe.r && y >= 30 + foe.r && y <= H - 30 - foe.r &&
        !data.walls.some(function (w) { return circleRect(point, w); }) &&
        !data.doors.some(function (w) { return w.locked && circleRect(point, w); }) &&
        !data.props.some(function (q) { return solidProp(q) && dist(point, q) < foe.r + q.r + 3; }) &&
        !data.enemies.some(function (q) { return q !== foe && q.hp > 0 && dist(point, q) < foe.r + q.r + 4; }) &&
        !(players || []).some(function (p) { return dist(point, p) < foe.r + p.r + 48; });
    }
    var x = foe.x, y = foe.y;
    if (free(x, y)) return true;
    for (var radius = 24; radius <= 240; radius += 24) {
      for (var angle = 0; angle < 16; angle += 1) {
        var px = x + Math.cos(angle * TAU / 16) * radius, py = y + Math.sin(angle * TAU / 16) * radius;
        if (free(px, py)) { foe.x = px; foe.y = py; return true; }
      }
    }
    for (var gy = 90; gy <= 510; gy += 40) for (var gx = 90; gx <= 870; gx += 40) {
      if (free(gx, gy)) { foe.x = gx; foe.y = gy; return true; }
    }
    return false;
  }
  function awakenBoss(s) {
    var run = s.exploration;
    if (!run || run.bossAwake || run.kills < run.target) return;
    run.bossAwake = true; run.bossSpawned = true;
    var boss = enemy(s, 'boss', 640, 300);
    var local = s.room && s.room.index === s.bossIndex;
    var arena = local ? s : s.roomData[s.bossIndex], players = local ? alivePlayers(s) : undefined;
    placeEnemyInRoom(arena, boss, players); arena.enemies.push(boss);
    if (run.dispatch) {
      // The two patrols arrive with the boss; they are independent of the
      // original map's wake quota and retain its RNG sequence.
      var beforePatrols = s.rng;
      [[455, 235], [565, 407]].forEach(function (point) {
        var patrol = enemy(s, 'chaser', point[0], point[1]);
        patrol.name = '巡灯机';
        if (placeEnemyInRoom(arena, patrol, players)) arena.enemies.push(patrol);
      });
      s.rng = beforePatrols;
    }
    s.message = '炉心守卫已苏醒'; s.messageTime = 3;
    event(s, 'boss-awakened', { room: s.bossIndex });
  }
  function prop(s, kind, x, y) {
    return { id: id(s, 'prop-'), kind: kind, x: x, y: y,
      r: kind === 'crate' ? 20 : kind === 'barrel' ? 17 : 13,
      hp: kind === 'crate' ? 9 : 1, maxHp: kind === 'crate' ? 9 : 1,
      carriedBy: null, thrown: false, vx: 0, vy: 0, fuse: 0, lit: false,
      charges: kind === 'water' ? 3 : 0, destroyed: false };
  }
  function enemy(s, kind, x, y) {
    var hp = kind === 'boss' ? (s.playerCount > 1 ? 58 : 42) : kind === 'hookwarden' ? 26 : kind === 'brute' ? 30 : kind === 'pyromancer' ? 20 : kind === 'duelist' ? 24 : kind === 'shield' || kind === 'charger' || kind === 'pulseling' ? 4 : 3;
    if (s.difficulty === 2) hp += kind === 'boss' ? 10 : 1;
    if (kind === 'boss') hp *= 10;
    else if (/^(chaser|shooter|shield|charger|lamplighter|mistwarden|shadeling|listener|program|pulseling)$/.test(kind)) hp *= 3;
    return { id: id(s, 'enemy-'), kind: kind, x: x, y: y, r: kind === 'boss' ? 34 : kind === 'hookwarden' ? 20 : kind === 'brute' ? 27 : kind === 'charger' ? 19 : 16,
      hp: hp, maxHp: hp, speed: (kind === 'duelist' ? 102 : kind === 'brute' ? 72 : kind === 'pyromancer' || kind === 'hookwarden' ? 65 : kind === 'boss' ? 43 : kind === 'lamplighter' ? 50 : kind === 'chaser' ? 78 : kind === 'charger' ? 64 : 40) * (s.difficulty === 2 ? 1.1 : 1),
      facing: Math.PI, attackCd: 0.65 + random(s) * 0.6, windup: 0, attack: '',
      aimX: 0, aimY: 0, phase: 0, flash: 0, stun: 0, navTime: 0, navX: x, navY: y,
      chargeTime: 0, chargeX: 0, chargeY: 0, shieldOpen: 0,
      rhythm: null, rhythmCycle: 0, stagger: 0, posture: 0, stage: 1, maxPosture: kind === 'boss' ? 7 : 4,
      weakTime: 0, lastScatterVolley: '', scatterVolleys: [], rushHitIds: [] };
  }
  function roomContent(s, index) {
    var data = { walls: [rect(0, 0, W, 28), rect(0, H - 28, W, 28),
      rect(0, 0, 28, H), rect(W - 28, 0, 28, H)],
      doors: [{ id: 'east-door', x: 916, y: 256, w: 16, h: 88, locked: false, label: '出口' }],
      portals: [], props: [], enemies: [], fires: [], switches: [], pickups: [], fountains: [], interactables: [] };
    var defs = ROOM_DEFS[index];
    function addProp(kind, x, y) {
      data.props.push(prop(s, kind, x, y));
      if (kind === 'water') data.fountains.push({ id: id(s, 'spring-'), x: x, y: y, r: 25 });
    }
    function addEnemy(kind, x, y) { data.enemies.push(enemy(s, kind, x, y)); }
    function addFire(x, y, r) { data.fires.push({ id: id(s, 'fire-'), x: x, y: y, r: r, active: true }); }
    if (index === 0) {
      data.walls.push(rect(440, 115, 120, 46), rect(440, 439, 120, 46));
      addProp('crate', 355, 290); addProp('barrel', 520, 300); addProp('water', 355, 380);
    } else if (index === 1) {
      data.walls.push(rect(365, 150, 60, 115), rect(570, 350, 60, 105));
      addProp('crate', 290, 340); addProp('barrel', 550, 245);
      addEnemy('chaser', 660, 160); addEnemy('chaser', 730, 430);
      addEnemy('shooter', 790, 300);
    } else if (index === 2) {
      data.walls.push(rect(360, 120, 66, 122), rect(360, 360, 66, 122), rect(635, 260, 75, 60));
      addProp('crate', 265, 220); addProp('barrel', 500, 175); addProp('barrel', 590, 420);
      addProp('water', 235, 400); addFire(530, 305, 28); addFire(730, 165, 29);
      addEnemy('chaser', 525, 100); addEnemy('chaser', 745, 455);
      addEnemy('shooter', 770, 200); addEnemy('shooter', 790, 385);
    } else if (index === 3) {
      data.walls.push(rect(315, 105, 65, 150), rect(315, 345, 65, 150),
        rect(590, 185, 50, 230));
      addProp('crate', 235, 305); addProp('crate', 460, 455);
      addProp('barrel', 500, 270); addProp('barrel', 745, 340);
      addEnemy('chaser', 480, 120); addEnemy('chaser', 790, 450);
      addEnemy('shooter', 750, 130); addEnemy('shooter', 800, 290); addEnemy('shooter', 720, 480);
    } else if (index === 4) {
      data.walls.push(rect(445, 28, 48, 182), rect(445, 390, 48, 182), rect(735, 92, 145, 26));
      addProp('water', 255, 310); addProp('crate', 330, 410);
      addFire(470, 264, 43); addFire(470, 340, 43);
      data.switches.push({ id: 'vault-switch', x: 710, y: 450, r: 27, pressed: false });
      data.doors.push({ id: 'secret-door', x: 780, y: 118, w: 66, h: 18,
        locked: true, secret: true, label: '星纹暗门' });
      data.portals.push({ id: 'secret-portal', x: 814, y: 163, r: 25, target: 5,
        active: false, secret: true, label: '隐藏星藏室' });
    } else if (index === 5) {
      data.walls.push(rect(420, 115, 110, 44), rect(420, 441, 110, 44));
      addProp('barrel', 560, 300); addProp('crate', 320, 350);
      addEnemy('chaser', 690, 205); addEnemy('shooter', 765, 390);
    } else if (index === 6) {
      data.walls.push(rect(300, 130, 65, 70), rect(300, 400, 65, 70),
        rect(690, 130, 65, 70), rect(690, 400, 65, 70));
      addProp('crate', 235, 300); addProp('barrel', 505, 150); addProp('barrel', 505, 450);
      addEnemy('boss', 740, 300);
    }
    if (index === 2) data.enemies[2] = enemy(s, 'shield', 770, 200);
    if (index === 3) data.enemies[1] = enemy(s, 'charger', 790, 450);
    // Reflect complete, tested layouts rather than sprinkling obstacles into paths.
    // Their gates and spawn area stay fixed and every variant remains connected.
    if (index >= 1 && index <= 3) {
      var variant = Math.floor(random(s) * 3);
      data.variant = variant;
      if (variant === 1 && index > 1) {
        data.walls.slice(4).forEach(function (w) { w.y = H - w.y - w.h; });
        ['props', 'enemies', 'fires', 'fountains'].forEach(function (key) {
          data[key].forEach(function (entity) { entity.y = H - entity.y; if (entity.navY !== undefined) entity.navY = entity.y; });
        });
      } else if (variant === 2 && index > 1) {
        data.enemies.forEach(function (e, i) {
          if (e.kind === 'chaser' && i === 0) { e.kind = 'charger'; e.r = 19; e.hp = e.maxHp = (s.difficulty === 2 ? 5 : 4) * 3; e.speed = 64; }
        });
      }
    }
    if (s.mission.id === 'salvage' && index >= 1 && index <= 3) {
      data.interactables.push({ id: 'cache-' + index, kind: 'cache', x: 800, y: 300, r: 22,
        label: '营地补给箱', description: '清理守卫后按 E 搜索补给', used: false, active: false });
    }
    if (s.mission.id === 'salvage' && index === 4) {
      data.walls = data.walls.slice(0, 4); data.fires = []; data.switches = []; data.doors = data.doors.slice(0, 1);
      data.portals = []; data.interactables.push({ id: 'salvage-exit', kind: 'extraction', x: 800, y: 300,
        r: 30, label: '补给撤离点', description: '带齐 3 箱补给，按 E 返回营地', used: false, active: false });
    }
    if (s.mission.id === 'holdout' && index === 1) {
      data.enemies = []; data.interactables.push({ id: 'night-beacon', kind: 'beacon', x: 480, y: 300,
        r: 28, label: '长夜信标', description: '按 E 启动第 1 波；波间可提前开始下一波', used: false, active: true });
    }
    if (defs.next !== null && !(s.mission.id === 'salvage' && index === 4) &&
        !(s.mission.id === 'holdout' && index === 1)) data.portals.push({ id: 'next-portal', x: 884, y: 300,
      r: 26, target: defs.next, active: index === 0, label: index === 0 ? '开始探险' : '下一房间' });
    if (index > 0 && !(s.mission.id === 'holdout' && index === 1)) data.portals.push({ id: 'back-portal', x: 70, y: 300, r: 22,
      target: index === 5 || index === 6 ? 4 : index - 1, active: false, back: true, label: '返回' });
    return data;
  }
  function saveRoom(s) {
    if (!s.room) return;
    var data = {};
    ['walls', 'doors', 'portals', 'props', 'enemies', 'fires', 'switches', 'pickups', 'fountains', 'interactables'].forEach(function (key) {
      data[key] = clone(s[key]);
    });
    // Carried objects travel with their owner; don't duplicate them on revisits.
    data.props = data.props.filter(function (p) { return !p.carriedBy; });
    data.roomEvent = s.roomEvent ? clone(s.roomEvent) : null;
    s.roomData[s.room.index] = data;
  }
  var SCENE_ARRAYS = ['walls', 'doors', 'portals', 'props', 'enemies', 'fires', 'switches',
    'pickups', 'fountains', 'interactables', 'bullets', 'particles', 'events', 'combatEvents', 'decoys'];
  var SCENE_VALUES = ['roomEvent', 'hint', 'objective', 'message', 'messageTime'];
  function enableSplitRooms(s) {
    s.playerRooms = {};
    Object.keys(s.players).forEach(function (key) { s.playerRooms[key] = s.room.index; });
    s._split = { cooldowns: {}, pending: {}, active: false, displayTravelCd: s.travelCd };
    Object.keys(s.players).forEach(function (key) { s._split.cooldowns[key] = s.travelCd; });
    cacheSplitScene(s);
  }
  function cacheSplitScene(s) {
    if (!s.room) return;
    var data = s.roomData[s.room.index] || {};
    SCENE_ARRAYS.concat(SCENE_VALUES).forEach(function (key) { data[key] = s[key]; });
    data.scenePhase = s.mission.phase;
    if (isRailChapter(s)) data.railPulse = { power: s.chapter.railPower, cooldown: s.chapter.railCooldown };
    data.sceneReady = true;
    s.roomData[s.room.index] = data;
  }
  function splitRoomData(s, index) {
    var data = s.roomData[index];
    if (!data) {
      data = s.mode === 'random' ? randomRoomContent(s, s.rooms[index]) : roomContent(s, index);
      s.roomData[index] = data;
    }
    if (!data.sceneReady) {
      SCENE_ARRAYS.forEach(function (key) { if (!data[key]) data[key] = []; });
      data.roomEvent = data.roomEvent || null;
      data.hint = ''; data.objective = ''; data.message = s.rooms[index].name; data.messageTime = 2;
      data.railPulse = { power: 0, cooldown: 0 };
      data.sceneReady = true;
    }
    return data;
  }
  function selectSplitScene(s, index) {
    var data = splitRoomData(s, index);
    SCENE_ARRAYS.concat(SCENE_VALUES).forEach(function (key) { s[key] = data[key]; });
    s.room = clone(s.rooms[index]);
    if (data.scenePhase !== undefined && s.mode !== 'chapter' && !s.rescue) {
      s.mission.phase = data.scenePhase;
      if (s.chapter) s.chapter.phase = data.scenePhase;
    }
    if (isRailChapter(s)) {
      s.chapter.railPower = data.railPulse ? data.railPulse.power : 0;
      s.chapter.railCooldown = data.railPulse ? data.railPulse.cooldown : 0;
    }
    var local = Object.keys(s.players).filter(function (key) { return s.playerRooms[key] === index; });
    s.travelCd = local.length ? Math.min.apply(null, local.map(function (key) { return s._split.cooldowns[key] || 0; })) : 0;
    // Chapter flags are shared. Derive each scene's controls from the live
    // flags instead of letting its cached phase restore an old objective.
    if (s.mode === 'chapter') { syncChapter(s); setHint(s); }
    if (s.rescue) { syncRescue(s); setHint(s); }
  }
  function splitPlayers(s, index) {
    var all = partyPlayers(s), local = {};
    Object.keys(all).forEach(function (key) {
      if (s.playerRooms[key] === index) local[key] = all[key];
    });
    return local;
  }
  function playerTravelReady(s, key) {
    return s.playerRooms ? (s._split.cooldowns[key] || 0) <= 0 : s.travelCd <= 0;
  }
  function canEnterSplitRoom(s, key, index, initial) {
    var from = s.playerRooms[key], previous = s.rooms[from];
    if (!partyPlayers(s)[key] || !Number.isInteger(index) || !s.rooms[index] || s.status !== 'playing') return false;
    if (initial || index === from) return true;
    if (!rescuePortalReady(s, partyPlayers(s)[key])) return false;
    if (['chapter', 'random', 'relay', 'hunt', 'rescue'].indexOf(s.mode) >= 0 &&
        (!previous.neighbors || previous.neighbors.indexOf(index) < 0)) return false;
    if (s.mode === 'chapter' && s.chapter.id === 'chapter1' && index === 4 && !s.chapter.sluiceOpen) return false;
    if (isTimber(s) && !timberGate(s, from, index)) return false;
    if (isRouteChapter(s) && !routeGate(s, from, index)) return false;
    if (isTrainChapter(s) && !trainGate(s, from, index)) return false;
    if (isStory(s) && !storyGate(s, from, index)) return false;
    return !isRailChapter(s) || railGate(s, from, index);
  }
  function moveSplitPlayer(s, key, index, initial) {
    var split = s._split, all = split.allPlayers || s.players, allCompanions = split.allCompanions || s.companions;
    var from = s.playerRooms[key], previous = s.rooms[from], p = all[key];
    if (!canEnterSplitRoom(s, key, index, initial)) return false;
    if (from === index) return true;
    s.players = splitPlayers(s, from);
    s.companions = allCompanions.filter(function (fox) { return s.playerRooms[fox.ownerId] === from; });
    selectSplitScene(s, from);
    var carried = null;
    if (p.carry) {
      if (s.mode === 'relay' && p.carry === s.relay.coreId) {
        carried = s.props.find(function (item) { return item.id === p.carry && item.carriedBy === key; });
        s.props = s.props.filter(function (item) { return item !== carried; });
      } else if (!releaseCarry(s, p, false, false)) return false;
    }
    cacheSplitScene(s);
    s.playerRooms[key] = index;
    s.players = splitPlayers(s, index);
    s.companions = allCompanions.filter(function (fox) { return s.playerRooms[fox.ownerId] === index; });
    selectSplitScene(s, index);
    if (carried) { s.props.push(carried); s.relay.coreRoom = index; }
    s.rooms[index].visited = true; s.rooms[index].discovered = true;
    if (s.mode === 'random') s.rooms[index].neighbors.forEach(function (n) { s.rooms[n].discovered = true; });
    s.room = clone(s.rooms[index]);
    var i = key === 'p2' ? 1 : 0, dx = s.rooms[index].gx - previous.gx, dy = s.rooms[index].gy - previous.gy;
    p.x = 130; p.y = 275 + i * 52;
    if (['chapter', 'random', 'relay', 'hunt', 'rescue'].indexOf(s.mode) >= 0) {
      p.x = dx ? dx > 0 ? 132 : W - 132 : W / 2 + (i ? 28 : -24);
      p.y = dy ? dy > 0 ? 132 : H - 132 : H / 2 + (i ? 28 : -24);
      if (s.mode === 'chapter' && s.chapter.id === 'chapter1' && index === 4 && from === 3) p.x = 220;
    }
    resetCombat(p); p.invuln = Math.max(p.invuln, 0.9); p.moving = false; p.vx = 0; p.vy = 0;
    split.cooldowns[key] = 0.9;
    if (isTrainChapter(s)) placeTrainArrival(s, p);
    if (isStory(s)) storyCanalArrival(s, from, p);
    if (collides(s, p.x, p.y, p.r, key, false)) placeEnemyInRoom(s, p, alivePlayers(s).filter(function (other) { return other !== p; }));
    rescueArrival(s, p);
    s.companions.filter(function (fox) { return fox.ownerId === key; }).forEach(function (fox) { placeCompanion(s, fox); });
    refreshProgress(s);
    event(s, 'room-enter', { room: index, name: s.room.name, playerId: key });
    cacheSplitScene(s);
    captureFurnaceDoor(s, index);
    return true;
  }
  function restoreSplitHost(s, all, companions) {
    s.players = all; s.companions = companions;
    var key = all.p1 ? 'p1' : Object.keys(all)[0];
    if (key) selectSplitScene(s, s.playerRooms[key]);
    s.players = all; s.companions = companions;
    s._split.displayTravelCd = s.travelCd;
  }
  function moveSplitAlly(s, index) {
    var ally = s.railAlly, split = s._split;
    if (!ally || ally.downed || ally.railStun > 0 || !s.rooms[index] || s.status !== 'playing') return false;
    var from = ally.roomIndex, previous = s.rooms[from];
    if (!previous.neighbors || previous.neighbors.indexOf(index) < 0 ||
        (isTrainChapter(s) ? !trainGate(s, from, index) : isRouteChapter(s) ? !routeGate(s, from, index) : !railGate(s, from, index))) return false;
    s.players = splitPlayers(s, from);
    s.companions = (split.allCompanions || s.companions).filter(function (fox) { return s.playerRooms[fox.ownerId] === from; });
    selectSplitScene(s, from); cacheSplitScene(s);
    ally.roomIndex = index;
    s.players = splitPlayers(s, index);
    s.companions = (split.allCompanions || s.companions).filter(function (fox) { return s.playerRooms[fox.ownerId] === index; });
    selectSplitScene(s, index);
    s.rooms[index].visited = true; s.rooms[index].discovered = true;
    s.room = clone(s.rooms[index]);
    var dx = s.rooms[index].gx - previous.gx, dy = s.rooms[index].gy - previous.gy;
    ally.x = dx ? dx > 0 ? 132 : W - 132 : W / 2;
    ally.y = dy ? dy > 0 ? 132 : H - 132 : H / 2;
    resetCombat(ally); ally.invuln = Math.max(ally.invuln, 0.9);
    ally.moving = false; ally.vx = 0; ally.vy = 0; ally.navTime = 0; ally.travelCd = 0.9;
    if (isTrainChapter(s)) placeTrainArrival(s, ally);
    if (collides(s, ally.x, ally.y, ally.r, ally.id, false)) placeEnemyInRoom(s, ally, alivePlayers(s));
    refreshProgress(s);
    event(s, 'room-enter', { room: index, name: s.room.name, playerId: null, allyId: ally.id });
    cacheSplitScene(s);
    return true;
  }
  function finishSplitViews(s, all) {
    if (s.status === 'playing') return;
    var endingRoom = s._split.endRoom === undefined ? s.room.index : s._split.endRoom;
    Object.keys(all).forEach(function (key) { s.playerRooms[key] = endingRoom; });
    Object.keys(s.roomData).forEach(function (key) { s.roomData[key].bullets = []; });
  }
  function enterSplitRoom(s, index, initial, playerId) {
    index = Number(index);
    var split = s._split, key = playerId || split.actor;
    if (key && !canEnterSplitRoom(s, key, index, initial)) return false;
    if (split.active) {
      if (!key) return false;
      if (split.pending[key] === undefined) split.pending[key] = { index: index, initial: !!initial };
      return true;
    }
    var all = s.players, companions = s.companions;
    split.allPlayers = all; split.allCompanions = companions;
    cacheSplitScene(s);
    var keys = key ? [key] : Object.keys(all), success = true;
    for (var i = 0; i < keys.length; i += 1) {
      if (!moveSplitPlayer(s, keys[i], index, initial)) { success = false; break; }
    }
    finishSplitViews(s, all);
    restoreSplitHost(s, all, companions);
    delete split.allPlayers; delete split.allCompanions;
    return success;
  }
  function removeSplitPlayer(s, key) {
    var split = s._split, all = s.players, companions = s.companions;
    if (!all[key]) return false;
    cacheSplitScene(s);
    selectSplitScene(s, s.playerRooms[key]);
    split.active = true;
    var removed = removePlayer(s, key);
    split.active = false;
    cacheSplitScene(s);
    delete s.playerRooms[key]; delete split.cooldowns[key];
    if (s.playerCount < 2) {
      var remaining = Object.keys(s.players)[0];
      if (remaining) selectSplitScene(s, s.playerRooms[remaining]);
      if (remaining === 'p1' && chapterAllySection(s)) {
        if (s.status === 'playing') placeRailAlly(s);
        cacheSplitScene(s);
        split.displayTravelCd = s.travelCd;
      } else {
        delete s.playerRooms; delete s._split;
        if (s.status === 'playing') placeRailAlly(s);
      }
    } else restoreSplitHost(s, s.players, s.companions);
    return removed;
  }
  function viewForPlayer(s, key) {
    if (!s || !s.playerRooms || !s.players[key]) return s;
    var index = s.playerRooms[key], data = index === s.room.index ? null : s.roomData[index];
    var view = Object.assign({}, s);
    delete view._split;
    view.roomData = {};
    if (data) SCENE_ARRAYS.concat(SCENE_VALUES).forEach(function (field) { view[field] = data[field]; });
    view.room = clone(s.rooms[index]);
    view.travelCd = s._split ? s._split.cooldowns[key] || 0 : s.travelCd;
    view.companions = s.companions.filter(function (fox) { return s.playerRooms[fox.ownerId] === index; });
    view.mission = Object.assign({}, s.mission);
    if (data && data.scenePhase !== undefined && s.mode !== 'chapter' && !s.rescue) view.mission.phase = data.scenePhase;
    if (s.rescue) { syncRescue(view); setHint(view); }
    if (s.chapter) {
      view.chapter = Object.assign({}, s.chapter);
      if (isRailChapter(s) && data) {
        view.chapter.railPower = data.railPulse ? data.railPulse.power : 0;
        view.chapter.railCooldown = data.railPulse ? data.railPulse.cooldown : 0;
      }
    }
    if (s.mode === 'chapter' && !isRouteChapter(s) && !isTrainChapter(s)) {
      // Timber moves its cart wall and the first workshop drains its fire
      // hazard, so those records also need copies for a read-only view.
      if (isTimber(s)) view.walls = view.walls.map(function (wall) { return Object.assign({}, wall); });
      if (s.chapter.id === 'chapter1') view.fires = view.fires.map(function (fire) { return Object.assign({}, fire); });
      view.portals = view.portals.map(function (item) { return Object.assign({}, item); });
      view.doors = view.doors.map(function (item) { return Object.assign({}, item); });
      view.interactables = view.interactables.map(function (item) { return Object.assign({}, item); });
      syncChapter(view); setHint(view);
    }
    if (isRouteChapter(s)) {
      // Project the shared mechanism flags into this room without mutating its
      // cached arrays or the live ally while constructing a read-only view.
      view.walls = view.walls.slice();
      view.portals = view.portals.map(function (item) { return Object.assign({}, item); });
      view.doors = view.doors.map(function (item) { return Object.assign({}, item); });
      view.interactables = view.interactables.map(function (item) { return Object.assign({}, item); });
      if (view.railAlly) view.railAlly = Object.assign({}, view.railAlly);
      syncRouteChapter(view); setHint(view);
    }
    if (isTrainChapter(s)) {
      view.chapter.cart = Object.assign({}, s.chapter.cart);
      view.chapter.ending = Object.assign({}, s.chapter.ending);
      view.portals = view.portals.map(function (item) { return Object.assign({}, item); });
      view.doors = view.doors.map(function (item) { return Object.assign({}, item); });
      view.interactables = view.interactables.map(function (item) { return Object.assign({}, item); });
      if (view.railAlly) view.railAlly = Object.assign({}, view.railAlly);
      syncTrainChapter(view); setHint(view);
    }
    if (s.hunt) {
      view.hunt = Object.assign({}, s.hunt);
      view.hunt.heardFrom = s.rooms[index].neighbors.indexOf(s.hunt.targetRoom) >= 0 ? s.hunt.targetRoom : null;
      if (view.hunt.arrival && view.hunt.arrival.to !== index) view.hunt.arrival = null;
    }
    return view;
  }
  function resetCombat(p) {
    clearPropHook(p);
    p.guarding = false; p.guardWindow = 0; p.guardCd = 0; p.guardStrain = 0; p.guardLoad = 0;
    p.dashWindow = 0; p.dashTime = 0; p.counterTime = 0; p.counterEnemy = null; p.counterKind = '';
    p.meleeTime = 0; p.guardAttackLock = 0; p.prevGuard = false; p.prevShoot = false;
    p.parryChain = 0; p.sneaking = false;
  }
  function enterRoom(s, index, initial, playerId) {
    if (s.playerRooms) return enterSplitRoom(s, index, initial, playerId);
    index = Number(index);
    if (!Number.isInteger(index) || !s.rooms[index] || s.status !== 'playing') return false;
    var previous = s.room;
    if (s.mode === 'hunt' && !initial && (!previous || previous.neighbors.indexOf(index) < 0)) return false;
    if (['random', 'relay', 'chapter', 'rescue'].indexOf(s.mode) >= 0 && !initial) {
      if (!previous || previous.neighbors.indexOf(index) < 0) return false;
      if (s.rescue && !rescuePortalReady(s, s.players[playerId || 'p1'])) return false;
      if (s.mode === 'chapter' && s.chapter.id === 'chapter1' && index === 4 && !s.chapter.sluiceOpen) return false;
      if (isTimber(s) && !timberGate(s, previous.index, index)) return false;
      if (isRailChapter(s) && !railGate(s, previous.index, index)) return false;
      if (isRouteChapter(s) && !routeGate(s, previous.index, index)) return false;
      if (isTrainChapter(s) && !trainGate(s, previous.index, index)) return false;
      // A carried object belongs to its original room. Place it safely before
      // saving, rather than duplicating it at the next room's entrance.
      var carriers = Object.keys(s.players).map(function (key) { return s.players[key]; }).filter(function (p) { return p.carry; });
      for (var c = 0; c < carriers.length; c += 1) {
        if (s.mode === 'relay' && carriers[c].carry === s.relay.coreId) continue;
        if (!releaseCarry(s, carriers[c], false, false)) return false;
      }
    }
    var carried = s.props.filter(function (p) { return p.carriedBy && !p.destroyed; });
    // Do not cache a pending strike and resume it on a later room visit.
    s.enemies.forEach(function (e) {
      e.rhythm = null; e.windup = 0; e.chargeTime = 0; e.stagger = 0; e.weakTime = 0;
      e.attackCd = Math.max(e.attackCd, 0.8);
      delete e.ai; delete e.pursuit; delete e.coreOpeningPending; delete e.coreExposed;
      clearCoreIntercept(e);
    });
    if (isRailChapter(s)) { s.chapter.railPower = 0; s.chapter.railCooldown = 0; }
    if (!initial) saveRoom(s);
    var data = s.roomData[index] ? clone(s.roomData[index]) : s.mode === 'random' ? randomRoomContent(s, s.rooms[index]) : roomContent(s, index);
    // Relay keeps one authoritative core: its active room is never also cached.
    if (s.mode === 'relay' || s.mode === 'hunt' || s.mode === 'chapter' || s.rescue) delete s.roomData[index];
    ['walls', 'doors', 'portals', 'props', 'enemies', 'fires', 'switches', 'pickups', 'fountains', 'interactables'].forEach(function (key) {
      s[key] = data[key] || [];
    });
    s.enemies.forEach(function (e) { delete e.ai; delete e.pursuit; clearCoreIntercept(e); });
    s.roomEvent = data.roomEvent || null; s.decoys = [];
    carried.forEach(function (p) { if (!s.props.some(function (q) { return q.id === p.id; })) s.props.push(p); });
    s.rooms[index].visited = true; s.rooms[index].discovered = true;
    if (s.mode === 'random') s.rooms[index].neighbors.forEach(function (n) { s.rooms[n].discovered = true; });
    s.room = clone(s.rooms[index]);
    s.bullets = []; s.particles = []; s.combatEvents = []; s.travelCd = 0.9;
    Object.keys(s.players).forEach(function (key, i) {
      var p = s.players[key]; p.x = 130; p.y = 275 + i * 52;
      resetCombat(p);
      if (s.practice) { p.x = 390; p.y = 300 + i * 48; p.facing = 0; }
      if (['random', 'relay', 'hunt', 'chapter', 'rescue'].indexOf(s.mode) >= 0) {
        var dx = previous ? s.rooms[index].gx - previous.gx : 0;
        var dy = previous ? s.rooms[index].gy - previous.gy : 0;
        p.x = dx ? dx > 0 ? 132 : W - 132 : W / 2 + (i ? 28 : -24);
        p.y = dy ? dy > 0 ? 132 : H - 132 : H / 2 + (i ? 28 : -24);
        if (s.mode === 'chapter' && s.chapter.id === 'chapter1' && index === 4 && previous && previous.index === 3) p.x = 220;
        if ((s.mode === 'relay' || s.rescue) && initial) { p.x = 170; p.y = 276 + i * 48; }
        if (s.mode === 'chapter' && initial) { p.x = 180; p.y = 276 + i * 48; }
        if (isTrainChapter(s) && initial) { p.x = 150 + i * 55; p.y = 390; }
      }
      if (isStory(s)) storyCanalArrival(s, previous && previous.index, p);
      p.invuln = Math.max(p.invuln, 0.9); p.dashTime = 0;
    });
    if (s.mode === 'random' || s.rescue) alivePlayers(s).forEach(function (p) {
      // An eastern arrival can meet the outside wall of the sealed warehouse.
      // Keep the doorway and authored room intact; nudge only a blocked arrival
      // to the closest valid spot before movement resumes.
      if (collides(s, p.x, p.y, p.r, p.id, false)) placeEnemyInRoom(s, p, alivePlayers(s).filter(function (other) { return other !== p; }));
      if (s.rescue) rescueArrival(s, p);
    });
    resetCompanions(s);
    placeRailAlly(s);
    if (s.mode === 'relay' && s.props.some(function (q) { return q.id === s.relay.coreId; })) s.relay.coreRoom = index;
    if (s.mode === 'hunt') {
      if (s.hunt.targetRoom === index) {
        s.hunt.arrival = null; s.hunt.heardFrom = null;
        var seen = huntEnemy(s);
        if (seen && alivePlayers(s).some(function (p) { return lineClear(s, p, seen, 2); })) {
          s.hunt.lastSeenRoom = index; s.hunt.lastSeenAt = s.time;
        }
      } else if (s.hunt.heardFrom !== null && s.room.neighbors.indexOf(s.hunt.heardFrom) < 0) s.hunt.heardFrom = null;
    }
    updateCarries(s); refreshProgress(s);
    captureFurnaceDoor(s, index);
    event(s, 'room-enter', { room: index, name: s.room.name });
    s.message = s.room.name; s.messageTime = 2;
    if (s.mode === 'chapter' && initial) {
      s.message = isTrainChapter(s) ? '陶铆：都上车了。你们点个头，我就开。阿禾：我跟着车，你去看前面的路。' :
        isRouteChapter(s) ? '陶铆：车在棚里还能凉一会儿。你们先去开路，我看着他们。' :
        isRailChapter(s) ? s.railAlly ? '阿禾：我去北边工棚看看。你沿轨道找陶铆，咱们在维修站台碰头。' : '阿禾：就是这条旧线。车辙还新，顺着找。' :
        isTimber(s) ? '阿禾：灯还在闪。先进去找人，听见敲铁管就回应一声。' : '守灯人：快看，工坊方向还有人在打求援灯。';
      s.messageTime = 8;
    }
    return true;
  }
  function clearFoxAction(fox) {
    fox.mode = 'idle'; fox.assistTime = 0; fox.assistKind = null; fox.targetId = null; fox.hintId = null;
  }
  function placeCompanion(s, fox) {
    var owner = s.players[fox.ownerId];
    if (!owner) return;
    fox.x = owner.x; fox.y = owner.y; fox.facing = owner.facing;
    for (var i = 0; i < 16; i += 1) {
      var angle = owner.facing + Math.PI + i * TAU / 16;
      var x = owner.x + Math.cos(angle) * 34, y = owner.y + Math.sin(angle) * 34;
      if (!collides(s, x, y, fox.r, fox.id, false)) { fox.x = x; fox.y = y; break; }
    }
    clearFoxAction(fox);
  }
  function resetCompanions(s) {
    s.companions = s.companions.filter(function (fox) { return !!s.players[fox.ownerId]; });
    s.companions.forEach(function (fox) { placeCompanion(s, fox); });
  }
  function railPowered(s) {
    return isRailChapter(s) && s.room && (s.room.index === 3 || s.room.index === 6) && s.chapter.railPower > 0;
  }
  function inPoweredRail(point) {
    return point.x >= 452 && point.x <= 508 && point.y >= 92 && point.y <= 508;
  }
  function advanceRailStun(actor, dt) {
    if (actor.railStun === undefined) return false;
    actor.railStun -= dt;
    if (actor.railStun > 0.00001) return true;
    delete actor.railStun;
    return false;
  }
  function shockRailCombatant(s, actor) {
    if (!railPowered(s)) { delete actor.railShockLatch; return false; }
    if (actor.downed || actor.railShockLatch || !inPoweredRail(actor)) return false;
    actor.railShockLatch = true;
    actor.railStun = 2.5;
    // Input edges still get consumed during the stun. Cancel any action
    // carried over from the preceding tick as soon as the actor touches rail.
    var heldGuard = actor.prevGuard, heldShoot = actor.prevShoot;
    resetCombat(actor);
    actor.prevGuard = heldGuard; actor.prevShoot = heldShoot;
    actor.vx = 0; actor.vy = 0; actor.moving = false;
    if (actor === s.railAlly) {
      actor.mode = 'stunned'; actor.attackTime = 0; actor.evadeTime = 0; actor.navTime = 0;
    }
    event(s, 'rail-shock', { playerId: actor.id, x: actor.x, y: actor.y, duration: 2.5 });
    burst(s, 'spark', actor.x, actor.y, '#9de5ff', 10);
    return true;
  }
  function shockRailCombatants(s) {
    aliveCombatants(s).forEach(function (actor) { shockRailCombatant(s, actor); });
  }
  function crossesPoweredRail(s, from, to) {
    if (!railPowered(s) || inPoweredRail(from)) return false;
    var dx = to.x - from.x, dy = to.y - from.y, first = 0, last = 1;
    if (dx === 0) {
      if (from.x < 452 || from.x > 508) return false;
    } else {
      var left = (452 - from.x) / dx, right = (508 - from.x) / dx;
      first = Math.max(first, Math.min(left, right));
      last = Math.min(last, Math.max(left, right));
    }
    var y1 = from.y + dy * first, y2 = from.y + dy * last;
    return first <= last && Math.max(y1, y2) >= 92 && Math.min(y1, y2) <= 508;
  }
  function clearRailAlly(s) {
    if (!s.railAlly) return;
    var key = s.railAlly.id;
    if (s._split) s._split.allyTask = s.railAlly.task;
    delete s.railAlly;
    function unrelated(e) { return e.playerId !== key && e.by !== key && e.allyId !== key; }
    function clearScene(scene) {
      if (scene.bullets) scene.bullets = scene.bullets.filter(function (bullet) { return !bullet.railAlly && bullet.owner !== key; });
      if (scene.events) scene.events = scene.events.filter(unrelated);
      if (scene.combatEvents) scene.combatEvents = scene.combatEvents.filter(unrelated);
      (scene.enemies || []).forEach(function (enemy) {
        if (enemy.targetId === key) delete enemy.targetId;
        if (enemy.rhythm && enemy.rhythm.targetId === key) enemy.rhythm.targetId = null;
        if (enemy.pursuit && enemy.pursuit.targetId === key) delete enemy.pursuit;
        if (enemy.intercept && enemy.intercept.targetId === key || enemy.coreInterceptRead && enemy.coreInterceptRead.targetId === key) clearCoreIntercept(enemy);
        if (enemy.rushHitIds) enemy.rushHitIds = enemy.rushHitIds.filter(function (idValue) { return idValue !== key; });
      });
    }
    clearScene(s);
    Object.keys(s.roomData).forEach(function (index) { clearScene(s.roomData[index]); });
    if (s._split) delete s._split.pendingAlly;
  }
  function placeRailAlly(s) {
    var owner = s.players.p1;
    if (!chapterAllySection(s) || !owner || s.playerCount !== 1) return;
    if (s.railAlly && s.playerRooms) return;
    var ally = s.railAlly || player('rail-ally', 1, 'pistol', 'pistol', 'blade');
    Object.assign(ally, { name: '阿禾', x: owner.x, y: owner.y,
      roomIndex: s.room.index, task: s._split && s._split.allyTask || ally.task || (isStory(s) ? 'follow' : isTrainChapter(s) ? 'escort' : isRouteChapter(s) ? 'route' : 'investigate'), travelCd: 0.9,
      facing: owner.facing, travelFacing: owner.facing, moving: false,
      mode: ally.downed ? 'downed' : ally.railStun > 0 ? 'stunned' : 'follow',
      attackTime: 0, evadeTime: 0, fireCd: 0.35, evadeX: 0, evadeY: 0,
      navX: owner.x, navY: owner.y, navTime: 0 });
    ally.invuln = Math.max(ally.invuln, 0.9);
    delete ally.railShockLatch;
    for (var i = 0; i < 12; i += 1) {
      var angle = owner.facing + 2.45 + i * TAU / 12;
      var point = { x: owner.x + Math.cos(angle) * 68, y: owner.y + Math.sin(angle) * 68 };
      if (foxSight(s, owner, point, ally.r)) { ally.x = point.x; ally.y = point.y; break; }
    }
    s.railAlly = ally;
  }
  function railAllyRushLane(ally, guard, point) {
    var r = guard.rhythm, dx = Math.cos(r.angle), dy = Math.sin(r.angle);
    var x = point.x - guard.x, y = point.y - guard.y;
    var along = x * dx + y * dy, side = y * dx - x * dy;
    var reach = r.phase === 'windup' ? r.range : guard.chargeTime * 620;
    return along >= -guard.r && along <= reach + guard.r && Math.abs(side) < guard.r + ally.r + 12;
  }
  function evadeRailAlly(s, ally, guard) {
    var angle = guard.rhythm.angle, dx = -Math.sin(angle), dy = Math.cos(angle);
    var offset = (ally.x - guard.x) * dx + (ally.y - guard.y) * dy;
    var side = offset < 0 ? -1 : 1;
    for (var attempt = 0; attempt < 2; attempt += 1, side *= -1) {
      var distance = Math.min(128, guard.r + ally.r + 22 - side * offset);
      var point = { x: ally.x + dx * side * distance, y: ally.y + dy * side * distance };
      if (!crossesPoweredRail(s, ally, point) && foxSight(s, ally, point, ally.r)) {
        ally.evadeX = dx * side * distance / 0.24; ally.evadeY = dy * side * distance / 0.24;
        ally.evadeTime = 0.24; ally.attackTime = 0; ally.navTime = 0; ally.dashCd = 0.8;
        ally.invuln = Math.max(ally.invuln, 0.24);
        return;
      }
    }
  }
  function shootRailAlly(s, ally, target) {
    var angle = Math.atan2(target.y - ally.y, target.x - ally.x), dx = Math.cos(angle), dy = Math.sin(angle);
    var heavyGuard = target.railGuard || target.trainReturner;
    ally.facing = angle; ally.fireCd = heavyGuard ? 1.1 : 0.65; ally.attackTime = 0.18;
    s.bullets.push({ id: id(s, 'bullet-'), x: ally.x + dx * 21, y: ally.y + dy * 21, r: 4,
      vx: dx * 650, vy: dy * 650, friendly: true, owner: ally.id,
      damage: heavyGuard ? (target.weakTime > 0 ? 3 : 1) : 2,
      ttl: 0.52, weapon: null, volleyId: null, originX: ally.x, originY: ally.y,
      color: '#ffe0a2', railAlly: true, hitsLeft: 1, hitIds: [], dead: false });
    event(s, 'shoot', { playerId: null, allyId: ally.id, weapon: 'pistol', x: ally.x, y: ally.y });
  }
  function railAllyTarget(s, ally) {
    var best = Infinity, target = null;
    s.enemies.forEach(function (enemy) {
      if (enemy.hp <= 0 || (enemy.railGuard || enemy.trainReturner) && enemy.hp <= 1) return;
      if (isRouteChapter(s) && enemy.routeBreaker && !s.chapter.wallBreached) return;
      var gap = dist(ally, enemy);
      if (gap > 465) return;
      var score = gap + (foxSight(s, ally, enemy, 4) ? 0 : 95) - (enemy.weakTime > 0 ? 60 : 0);
      if (score < best) { best = score; target = enemy; }
    });
    return target;
  }
  function moveRailAlly(s, ally, goal, rush, dt, speed) {
    if (rush && railAllyRushLane(ally, rush, goal)) return;
    if (crossesPoweredRail(s, ally, goal)) {
      // Wait on the current bank, or head toward the nearest clear end.
      goal = { x: ally.x < 480 ? 423 : 537, y: ally.y < 300 ? 68 : 532 };
    }
    if (dist(ally, goal) <= 13) return;
    ally.navTime = Math.max(0, ally.navTime - dt);
    var next = goal;
    if (!foxSight(s, ally, goal, ally.r + 1)) {
      if (ally.navTime <= 0 || dist(ally, { x: ally.navX, y: ally.navY }) < 5) {
        var waypoint = foxWaypoint(s, ally, goal);
        ally.navX = waypoint.x; ally.navY = waypoint.y; ally.navTime = 0.18;
      }
      next = { x: ally.navX, y: ally.navY };
    }
    var stepX = next.x - ally.x, stepY = next.y - ally.y, gap = len(stepX, stepY);
    if (gap <= 0.01) return;
    var step = Math.min(gap, speed * dt);
    var point = { x: ally.x + stepX * step / gap, y: ally.y + stepY * step / gap };
    if (crossesPoweredRail(s, ally, point)) return;
    var oldX = ally.x, oldY = ally.y;
    ally.moving = move(s, ally, point.x - ally.x, point.y - ally.y, false);
    if (ally.railStun > 0) { ally.moving = false; return; }
    ally.vx = (ally.x - oldX) / dt; ally.vy = (ally.y - oldY) / dt;
    if (ally.moving && ally.attackTime <= 0) ally.facing = Math.atan2(stepY, stepX);
    shockRailCombatant(s, ally);
  }
  function railAllyReport(s, text) {
    s.message = text; s.messageTime = 7;
    var ownerRoom = s.playerRooms && s.playerRooms.p1;
    if (ownerRoom !== undefined && ownerRoom !== s.room.index) {
      var data = splitRoomData(s, ownerRoom);
      data.message = text; data.messageTime = 7;
    }
  }
  function railAllyMissionGoal(s, ally) {
    var c = s.chapter;
    if (isStory(s)) return storyAllyGoal(s, ally);
    if (isTrainChapter(s)) {
      if (c.ending.diverted && !c.ending.stopped && s.playerRooms.p1 === 8) {
        var escort = partyPlayers(s).p1;
        return { roomIndex: 8, x: clamp(escort.x - 62, 66, W - 66),
          y: clamp(escort.y + 50, 66, H - 66), combat: true };
      }
      return { roomIndex: c.cart.roomIndex, x: Math.max(105, c.cart.x - 85), y: 380, combat: true };
    }
    if (isRouteChapter(s)) {
      var owner = partyPlayers(s).p1;
      var direction = owner.moving ? Math.atan2(owner.vy, owner.vx) : owner.facing;
      var goal = { roomIndex: s.playerRooms.p1, x: owner.x - Math.cos(direction) * 65,
        y: owner.y - Math.sin(direction) * 65, combat: true };
      if (goal.roomIndex === ally.roomIndex && collides(s, goal.x, goal.y, ally.r, ally.id, false)) {
        goal.x = owner.x; goal.y = owner.y;
      }
      return goal;
    }
    if (ally.task === 'investigate') {
      var note = ally.roomIndex === 5 && s.interactables.find(function (q) { return q.clueId === 'rail-order'; });
      if (note && dist(ally, note) < 68 && foxSight(s, ally, note, 3)) {
        if (c.clues.indexOf('rail-order') < 0) {
          c.clues.push('rail-order'); note.used = true; note.active = false;
          event(s, 'chapter-note', { clueId: note.clueId, title: note.title, text: note.text,
            playerId: null, allyId: ally.id, x: note.x, y: note.y });
        }
        ally.task = 'rendezvous';
        railAllyReport(s, '阿禾：工棚里找到一张调度单，主芯是陶铆借走的。我去维修站台等你。');
      } else return { roomIndex: 5, x: 710, y: 221, combat: ally.roomIndex === 5 };
    }
    if (ally.task === 'rendezvous') {
      if (ally.roomIndex === 2 && dist(ally, { x: 465, y: 307 }) < 75 && c.repairerMet) {
        ally.task = 'feeder';
        railAllyReport(s, '阿禾：那我先去配电廊看路，你跟上。电闸等你来操作。');
      } else return { roomIndex: 2, x: 465, y: 307, combat: false };
    }
    if (ally.task === 'feeder') {
      if (c.feederRouted) ally.task = 'guard';
      else return { roomIndex: 6, x: 475, y: 305, combat: true };
    }
    if (ally.task === 'guard') {
      if (c.bossDefeated) {
        ally.task = 'rescue';
        railAllyReport(s, '阿禾：守卫倒了，我去接应救援车。');
      } else return { roomIndex: 3, x: 395, y: 305, combat: true };
    }
    if (ally.task === 'rescue') {
      if (ally.roomIndex === 4 && dist(ally, { x: 600, y: 305 }) < 45) {
        ally.task = 'done';
        railAllyReport(s, '阿禾：人都在车上，过来看看吧。');
      }
      return { roomIndex: 4, x: 600, y: 305, combat: false };
    }
    return { roomIndex: 4, x: 600, y: 305, combat: false };
  }
  function railAllyNextRoom(s, from, destination) {
    var queue = [from], previous = {}; previous[from] = -1;
    for (var head = 0; head < queue.length; head += 1) {
      var index = queue[head];
      if (index === destination) {
        while (previous[index] !== from && previous[index] !== -1) index = previous[index];
        return index === from ? null : index;
      }
      s.rooms[index].neighbors.forEach(function (next) {
        if (previous[next] !== undefined || (isStory(s) ? !storyGate(s, index, next) : isTrainChapter(s) ? !trainGate(s, index, next) : isRouteChapter(s) ? !routeGate(s, index, next) : !railGate(s, index, next))) return;
        previous[next] = index; queue.push(next);
      });
    }
    return null;
  }
  function updateRailAlly(s, dt) {
    var ally = s.railAlly, owner = partyPlayers(s).p1;
    if (!railAllyHere(s) || dt <= 0 || s.status !== 'playing' || !owner) return;
    ally.invuln = Math.max(0, ally.invuln - dt);
    ally.dashCd = Math.max(0, ally.dashCd - dt);
    ally.fireCd = Math.max(0, ally.fireCd - dt);
    ally.attackTime = Math.max(0, ally.attackTime - dt);
    ally.travelCd = Math.max(0, (ally.travelCd || 0) - dt);
    ally.moving = false; ally.vx = 0; ally.vy = 0;
    if (ally.downed || ally.railStun > 0) { ally.mode = ally.downed ? 'downed' : 'stunned'; return; }
    var rush = s.enemies.find(function (e) {
      return e.hp > 0 && (e.railGuard || e.trainReturner || isRouteChapter(s) && e.routeBreaker) && e.rhythm && e.rhythm.type === 'rush' &&
        (e.rhythm.phase === 'windup' || e.chargeTime > 0);
    });
    if (rush && ally.dashCd <= 0 && ally.evadeTime <= 0 &&
        railAllyRushLane(ally, rush, ally) && foxSight(s, rush, ally, 3)) evadeRailAlly(s, ally, rush);
    if (ally.evadeTime > 0) {
      var duration = Math.min(dt, ally.evadeTime);
      ally.moving = move(s, ally, ally.evadeX * duration, ally.evadeY * duration, false);
      if (ally.railStun > 0) { ally.moving = false; return; }
      ally.facing = Math.atan2(ally.evadeY, ally.evadeX); ally.mode = 'evade';
      ally.evadeTime = Math.max(0, ally.evadeTime - dt);
      shockRailCombatant(s, ally);
      return;
    }
    // A rescue is a temporary detour; the assigned task survives the trip.
    var goal = owner.downed ? { roomIndex: s.playerRooms ? s.playerRooms.p1 : ally.roomIndex,
      x: owner.x, y: owner.y, combat: false } : railAllyMissionGoal(s, ally);
    ally.mode = owner.downed ? 'revive' : 'follow';
    if (owner.downed && goal.roomIndex === ally.roomIndex && dist(ally, owner) < 78 && foxSight(s, ally, owner, 3)) {
      reviveCombatant(s, ally, owner); return;
    }
    var traveling = goal.roomIndex !== ally.roomIndex;
    if (traveling) {
      var nextRoom = railAllyNextRoom(s, ally.roomIndex, goal.roomIndex);
      var portal = s.portals.find(function (q) { return q.target === nextRoom && q.active; });
      if (!portal) return;
      goal = portal;
      if (dist(ally, portal) < portal.r + 7 && ally.travelCd <= 0) {
        if (s._split) s._split.pendingAlly = portal.target;
        return;
      }
    }
    var target = railAllyTarget(s, ally);
    if (isRouteChapter(s) && (dist(ally, owner) > 270 || s.playerRooms.p1 !== ally.roomIndex)) goal.combat = false;
    var range = target ? dist(ally, target) : 0;
    var line = target && foxSight(s, ally, target, 4);
    if (line && range <= 306 && range > target.r + 23 && ally.fireCd <= 0) shootRailAlly(s, ally, target);
    if (ally.attackTime > 0) ally.mode = 'attack';
    if (target && !owner.downed && !traveling && goal.combat) {
      var safeRange = target.kind === 'duelist' || target.railGuard || target.trainReturner ? 190 : 135;
      if (range < safeRange) {
        var retreat = { x: ally.x + (ally.x - target.x) * 100 / (range || 1),
          y: ally.y + (ally.y - target.y) * 100 / (range || 1) };
        if (!collides(s, retreat.x, retreat.y, ally.r, ally.id, false)) {
          moveRailAlly(s, ally, retreat, rush, dt, 215);
          return;
        }
      } else if (line && range <= 280 && !(target.kind === 'shield' && target.shieldOpen <= 0)) return;
      var angle = Math.atan2(ally.y - target.y, ally.x - target.x);
      var firingLane = { x: target.x + Math.cos(angle) * 218, y: target.y + Math.sin(angle) * 218 };
      if (!line && dist(ally, firingLane) < 25) {
        firingLane.x -= Math.sin(angle) * 82;
        firingLane.y += Math.cos(angle) * 82;
      }
      if (target.kind === 'shield' && target.shieldOpen <= 0) {
        firingLane.x = target.x + Math.cos(target.facing + Math.PI * 0.7) * 160;
        firingLane.y = target.y + Math.sin(target.facing + Math.PI * 0.7) * 160;
      }
      if (!collides(s, firingLane.x, firingLane.y, ally.r, ally.id, false)) {
        moveRailAlly(s, ally, firingLane, rush, dt, 212);
        return;
      }
    }
    moveRailAlly(s, ally, goal, rush, dt, owner.downed ? 260 : 205);
  }
  function foxSight(s, a, b, radius) {
    if (b.escortCart) return lineClear(s, a, b, radius);
    // Fine sampling keeps thin walls and closed doors honest. Portable solid
    // cover also blocks a physical pounce and a claimed visible clue.
    var distance = dist(a, b), count = Math.max(1, Math.ceil(distance / 4));
    for (var i = 1; i <= count; i += 1) {
      if (collides(s, a.x + (b.x - a.x) * i / count, a.y + (b.y - a.y) * i / count, radius || 3, a.id, false)) return false;
    }
    return true;
  }
  function foxWaypoint(s, fox, target) {
    if (foxSight(s, fox, target, fox.r + 1)) return target;
    var size = 40, cols = 24, rows = 15;
    var start = clamp(Math.floor(fox.y / size), 1, rows - 2) * cols + clamp(Math.floor(fox.x / size), 1, cols - 2);
    var queue = [start], seen = {}, closest = start, best = Infinity;
    seen[start] = -1;
    for (var head = 0; head < queue.length && head < 360; head += 1) {
      var at = queue[head], x = at % cols, y = Math.floor(at / cols);
      var score = len(x * size + 20 - target.x, y * size + 20 - target.y);
      if (score < best) { best = score; closest = at; }
      if (score < 24) break;
      [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].forEach(function (cell) {
        var key = cell[1] * cols + cell[0];
        var from = at === start ? fox : { x: x * size + 20, y: y * size + 20 };
        var to = { x: cell[0] * size + 20, y: cell[1] * size + 20 };
        if (cell[0] < 1 || cell[0] >= cols - 1 || cell[1] < 1 || cell[1] >= rows - 1 || seen[key] !== undefined ||
            collides(s, to.x, to.y, fox.r + 1, fox.id, false) || !foxSight(s, from, to, fox.r + 1)) return;
        seen[key] = at; queue.push(key);
      });
    }
    if (closest === start) return fox;
    var current = closest, previous = seen[current];
    while (previous !== start && previous !== -1) { current = previous; previous = seen[current]; }
    return { x: current % cols * size + 20, y: Math.floor(current / cols) * size + 20 };
  }
  function foxClue(s, fox, owner) {
    var hints = s.interactables.filter(function (q) {
      return q.active && !q.used && /^(fox-cage|cache|supply-cache|storehouse-cache|breach-cache|forge-reward|storehouse-switch|sluice|lift|forge|chapter-sluice|chapter-beacon|chapter-supply)$/.test(q.kind);
    }).map(function (q) { return { id: q.id, x: q.x, y: q.y }; });
    s.switches.filter(function (q) { return !q.pressed; }).forEach(function (q) { hints.push({ id: q.id, x: q.x, y: q.y }); });
    s.walls.filter(function (wall) { return wall.breachWall; }).forEach(function (wall) {
      var x = clamp(owner.x, wall.x, wall.x + wall.w), y = clamp(owner.y, wall.y, wall.y + wall.h);
      var dx = owner.x - x, dy = owner.y - y, distance = len(dx, dy) || 1;
      hints.push({ id: wall.id, x: x + dx / distance * 6, y: y + dy / distance * 6 });
    });
    return hints.filter(function (q) { return dist(owner, q) <= 180 && dist(fox, q) <= 200 && foxSight(s, owner, q, 3) && foxSight(s, fox, q, 3); })
      .sort(function (a, b) { return (a.id === fox.hintId ? -1 : 0) - (b.id === fox.hintId ? -1 : 0) || dist(owner, a) - dist(owner, b); })[0] || null;
  }
  function queueFoxAssist(s, owner, target, counter) {
    var fox = s.companions.find(function (q) { return q.ownerId === owner.id; });
    if (!fox || s.practice || owner.downed || target.hp <= 0 || !counter && fox.assistCd > 0 ||
        dist(fox, target) > 320 || dist(fox, owner) > 220 || !foxSight(s, fox, target, 4)) return;
    fox.mode = 'pounce'; fox.assistCd = counter ? 6 : 2.4; fox.assistTime = 0.24; fox.assistKind = counter ? 'counter' : 'bite'; fox.targetId = target.id; fox.hintId = null;
    fox.facing = Math.atan2(target.y - fox.y, target.x - fox.x);
  }
  function updateCompanions(s, dt) {
    if (dt <= 0 || !s.companions.length) return;
    s.companions.forEach(function (fox) {
      var owner = s.players[fox.ownerId];
      fox.assistCd = Math.max(0, fox.assistCd - dt);
      if (!owner || owner.downed || s.status !== 'playing') { clearFoxAction(fox); return; }
      if (fox.mode === 'pounce') {
        var target = s.enemies.find(function (e) { return e.id === fox.targetId && e.hp > 0; });
        if (!target || dist(fox, owner) > 360 || !foxSight(s, fox, target, 4)) { clearFoxAction(fox); return; }
        var angle = Math.atan2(target.y - fox.y, target.x - fox.x), gap = Math.max(0, dist(fox, target) - target.r - 8);
        var travel = Math.min(gap, 1300 * dt, gap * dt / Math.max(dt, fox.assistTime));
        var oldX = fox.x, oldY = fox.y;
        move(s, fox, Math.cos(angle) * travel, Math.sin(angle) * travel, false);
        fox.facing = angle; fox.assistTime = Math.max(0, fox.assistTime - dt);
        if (travel > 1 && len(fox.x - oldX, fox.y - oldY) < travel * 0.4) { clearFoxAction(fox); return; }
        if (fox.assistTime <= 0) {
          if (target.hp > 0 && dist(fox, target) <= target.r + 32 && foxSight(s, fox, target, 3)) {
            var assistKind = fox.assistKind, amount = Math.min(target.hp, assistKind === 'counter' ? 3 : 1);
            amount = damageEnemy(s, target, amount, owner.id, null, true);
            event(s, 'fox-assist', { playerId: owner.id, enemyId: target.id, assistKind: assistKind, amount: amount, x: target.x, y: target.y });
          }
          clearFoxAction(fox);
        }
        return;
      }
      fox.assistTime = 0; fox.assistKind = null; fox.targetId = null;
      var goal = { x: owner.x - Math.cos(owner.facing) * 34, y: owner.y - Math.sin(owner.facing) * 34 };
      if (collides(s, goal.x, goal.y, fox.r + 1, fox.id, false)) goal = owner;
      if (dist(fox, goal) > 11) {
        var next = foxWaypoint(s, fox, goal), dx = next.x - fox.x, dy = next.y - fox.y, distance = len(dx, dy) || 1;
        var speed = clamp(dist(fox, owner) * 2.4, 145, 310), stepLength = Math.min(distance, speed * dt);
        move(s, fox, dx / distance * stepLength, dy / distance * stepLength, false);
        fox.facing = Math.atan2(dy, dx); fox.mode = 'follow'; fox.hintId = null;
      } else {
        var clue = foxClue(s, fox, owner);
        fox.mode = clue ? 'sniff' : 'idle'; fox.hintId = clue ? clue.id : null;
        if (clue) fox.facing = Math.atan2(clue.y - fox.y, clue.x - fox.x);
      }
    });
  }
  function setHint(s) {
    if (s.status !== 'playing') return;
    if (s.practice) { s.objective = '击败持刀守卫'; s.hint = ''; return; }
    if (s.mode === 'chapter') {
      if (isStory(s)) {
        var story = storyDef(s), run = s.chapter;
        s.objective = story ? story.objective : '';
        s.hint = run.lit ? '灯油 ' + Math.ceil(run.oil) : s.room.dark ? 'E 点灯' : '';
        if (run.alerted) s.hint = '惊动过了';
        if (s.mission.id.indexOf('chapter3') === 0) s.hint = '水位 ' + run.water + (run.alerted ? ' · 已惊动' : '');
        if (storyCartSection(s)) {
          s.hint = s.rooms[run.cartRoom].name + ' · 车体 ' + Math.ceil(run.cartHp) + '/14';
          if (run.id === 'chapter4_2') {
            s.objective = storyCartArrived(run) ? '到轨尾交付运芯车' :
              run.cartRoom === 0 ? '选条轨道，到车边叫陶铆发车' :
              run.cartRoom === 3 ? '趁脉冲低潮打开炉口' : '跟上运芯车，红线里别停车';
            s.hint += storyPulseHigh(s) ? ' · 高潮' : ' · 低潮';
          } else if (!storyCartArrived(run)) s.objective = '到车边发车，送到泄压台';
        }
        return;
      }
      if (isTrainChapter(s)) {
        var train = s.chapter;
        s.objective = train.ending.stopped ? '返回避风车库 · 点亮归途灯' :
          train.ending.diverted ? '停下归炉者 · 炉口泄压能掀开护板' :
          train.unloaded ? '把主芯送往隔离炉 · 引开归炉者' :
          !train.started ? '在车边发车 · 护送伤员去避风站' : train.arrived ? '扶伤员进避风车库' :
          train.phase === 'gate' ? '前往北侧转辙机房 · 给救援车开闸' : train.phase === 'water' ? '接上水管 · 给主芯降温' :
          train.phase === 'cooling' ? '掩护救援车 · 冷却还需 ' + Math.ceil(train.coolingLeft) + ' 秒' :
          '护送救援车 · 当前在' + s.rooms[train.cart.roomIndex].name;
        s.hint = ''; return;
      }
      if (isRouteChapter(s)) {
        s.objective = s.chapter.gateOpened ? '前往冷却站入口 · 点亮信号' : s.chapter.clues.indexOf('route-order') >= 0 ?
          '从调度室内侧打开主轨闸' : s.chapter.bridgeRaised || s.chapter.wallBreached ?
          '前往旧线调度室 · 查看回收令' : '绕过断桥 · 上层找制动销升桥，或下层引重工撞墙';
        s.hint = ''; return;
      }
      if (isTimber(s)) {
        s.objective = s.chapter.bossDefeated ? '返回信号岗 · 接应工人回营' : s.chapter.brakeSet ?
          '让吊木守卫停下来 · 木车能卡住吊钩' : s.chapter.workerFreed ? '去装车坪 · 落下吊机安全卡' :
          s.chapter.cart.position >= .99 ? '穿过料门 · 救出塌棚工人' : '进入吊装场 · 拉开挡路木车';
        s.hint = ''; return;
      }
      if (isRailChapter(s)) {
        s.objective = s.chapter.bossDefeated ? '穿过拨道场 · 接应救援车' :
          !s.chapter.repairerMet ? '沿西线前往维修站台' :
          !s.chapter.feederRouted ? '配电廊 · 接通拨道旁路' : '停下巡轨守卫';
        s.hint = ''; return;
      }
      s.objective = s.chapter.fireTaken ? '带火回营 · 点亮归途灯' : s.chapter.bossDefeated ? '取出备用火种' :
        s.chapter.sluiceOpen ? '稳定备用炉心' : s.chapter.intakeOpen ? '去南侧打开冷却水闸' :
        s.chapter.phase === 'depart' ? '前往苔火工坊借火' : '北侧旧物资仓 · 抬起进水栅';
      s.hint = ''; return;
    }
    if (s.mode === 'hunt') {
      s.objective = s.hunt.targetRoom === s.room.index ? '击败逐迹巨兽' : '追踪逐迹巨兽';
      s.hint = ''; return;
    }
    if (s.rescue) {
      var rescue = s.rescue;
      s.objective = rescue.phase === 'search' ? '找到避难站的失联队员' :
        !rescue.guide ? '到' + s.rooms[rescue.room].name + '接手护送' :
          s.room.index === 1 ? (rescue.water >= 3.6 ? '急流来了 · 留在岸边' : rescue.water >= 2.5 ? '水声变响 · 先等一拍' : '旧渠水缓 · 可以过') :
            '送伤员回苔灯撤离站';
      s.hint = ''; return;
    }
    if (s.mode === 'relay') {
      var carrier = alivePlayers(s).find(function (p) { return p.carry === s.relay.coreId; });
      s.objective = carrier ? '带回炉芯 · 苔灯撤离站交付' : '找到炉芯 · ' + s.rooms[s.relay.coreRoom].name;
      s.hint = ''; return;
    }
    if (s.mode === 'random') {
      s.objective = s.exploration.bossAwake ? '炉心守卫已苏醒' : '守卫 ' + s.exploration.kills + ' / ' + s.exploration.target;
      s.hint = '';
      return;
    }
    var i = s.room.index;
    if (s.mission.id === 'holdout' && i === 1) {
      if (s.mission.phase === 'ready') {
        s.objective = '靠近庭院中央信标，按 E 开始 3 波守卫战';
        s.hint = '先布置箱子和炸药桶，再启动信标；每波结束能选遗物、拾取补给';
      } else if (s.mission.phase === 'prep') {
        s.objective = '已守住 ' + s.mission.progress + ' / 3 波 · ' + Math.ceil(s.mission.prep) + ' 秒后下一波';
        s.hint = '选一件遗物、拾取绿心补给；按 E 操作信标可提前开始下一波';
      } else if (s.mission.phase === 'extract') {
        s.objective = '3 波已全部守住，靠近信标按 E 撤离';
        s.hint = '这次任务需要主动撤离：在中央绿色撤离信标按 E';
      } else {
        s.objective = '守住第 ' + s.mission.wave + ' / 3 波 · 剩余守卫 ' + s.enemies.length;
        s.hint = '红线预警后冲锋；绕到盾卫身后射击，或用炸药桶击破阵形';
      }
      return;
    }
    if (s.mission.id === 'salvage' && i > 0) {
      var cache = s.interactables.find(function (q) { return q.kind === 'cache'; });
      if (i === 4) {
        s.objective = s.mission.progress >= 3 ? '补给 3 / 3 · 靠近绿色撤离点按 E 撤离' :
          '补给 ' + s.mission.progress + ' / 3 · 沿西侧光门返回，搜查遗漏的补给箱';
        s.hint = '每个战斗房有 1 个补给箱，清理守卫后靠近按 E 搜索';
      } else {
        s.objective = '补给 ' + s.mission.progress + ' / 3 · ' + (!s.room.cleared ? '清理守卫' : cache && !cache.used ? '靠近蓝色补给箱按 E 搜索' : '继续前往下一房间');
        s.hint = s.room.cleared ? '蓝箱需按 E 搜索；发光遗物为全队 2 选 1，本局有效' :
          '先清理房间；护盾正面挡弹，绕侧面或利用炸药桶';
      }
      return;
    }
    if (i === 0) {
      s.objective = '穿过东侧光门，开始一次短途探险';
      s.hint = 'WASD 移动 · 鼠标瞄准 / 按住射击 · 空格闪避 · E 搬运与使用';
    } else if (i === 4) {
      s.objective = s.room.cleared ? '进入炉心；木箱压住星纹开关可打开隐藏室' : '拿起蓝色水桶，靠近火焰按 E 浇水，开启水闸';
      s.hint = s.secretOpened ? '星纹暗门已开启：北侧光门通往隐藏星藏室' : '水桶朝瞄准方向浇水，回蓝色泉眼按 E 补满；木箱能压住金色开关';
    } else if (i === 6) {
      s.objective = '击败炉心守卫，把灯芯带回营地';
      s.hint = '红色瞄线与光圈是攻击预警；木箱挡弹，炸药桶可重创守卫';
    } else if (s.room.cleared) {
      s.objective = i === 5 ? '星藏已找到：补给与额外星屑已收集，继续前往炉心' : '房间已清理，穿过东侧光门继续';
      s.hint = '靠近补给恢复生命；搬运中的道具可以带到下一房间';
    } else {
      s.objective = '清理守卫，开启东侧光门';
      s.hint = i === 1 ? 'E 搬起木箱挡弹；再按 E 放下。炸药桶拿起后按 E 投掷' :
        '翻滚穿过弹幕；投掷炸药桶可引发范围爆炸。靠近倒地搭档按 E 救援';
    }
  }
  function offerRelics(s, group) {
    if (s.relicRooms.indexOf(group) >= 0) return;
    s.relicRooms.push(group);
    var available = ['pierce', 'swift', 'vigor'].filter(function (key) { return s.runBuffs.indexOf(key) < 0; });
    for (var i = available.length - 1; i > 0; i -= 1) {
      var j = Math.floor(random(s) * (i + 1)), swap = available[i]; available[i] = available[j]; available[j] = swap;
    }
    available.slice(0, 2).forEach(function (key, index) {
      var def = BUFFS[key];
      s.interactables.push({ id: id(s, 'relic-'), kind: 'relic', buff: key, group: group,
        x: 740, y: index ? 370 : 230, r: 18, label: def.label, description: def.description,
        active: true, used: false });
    });
    if (available.length) event(s, 'relic-offer', { group: group });
  }
  function takeRelic(s, item) {
    if (!item.active || item.used || !BUFFS[item.buff] || s.runBuffs.indexOf(item.buff) >= 0 || s.runBuffs.length >= 6) return false;
    var beforeStyles = activeStyles(s);
    s.runBuffs.push(item.buff);
    s.interactables.forEach(function (q) {
      if (q.kind === 'relic' && (q.group === item.group || q.buff === item.buff)) {
        q.used = true; q.active = false; q.selected = q.id === item.id;
      }
    });
    if (item.buff === 'vigor') Object.keys(partyPlayers(s)).forEach(function (key) {
      var p = partyPlayers(s)[key]; p.maxHp = Math.min(7, p.maxHp + 1);
      if (!p.downed) p.hp = Math.min(p.maxHp, p.hp + 2);
    });
    s.message = '全队获得：' + item.label; s.messageTime = 3;
    event(s, 'relic-selected', { buff: item.buff, label: item.label });
    activeStyles(s).forEach(function (style) {
      if (beforeStyles.indexOf(style) < 0) event(s, 'style-formed', { style: style, playerId: null, x: item.x, y: item.y });
    });
    particle(s, 'text', item.x, item.y - 25, { text: item.label, ttl: 1.6, life: 1.6, color: '#d8bcff' });
    return true;
  }
  function chooseRefuge(s, p, item) {
    if (s.mode !== 'random' || s.room.kind !== 'refuge' || !item.active || item.used) return false;
    var choices = s.interactables.filter(function (q) { return q.kind === 'refuge-rest' || q.kind === 'refuge-relic'; });
    if (choices.some(function (q) { return q.used; })) return false;
    var available = Object.keys(BUFFS).filter(function (key) { return s.runBuffs.indexOf(key) < 0; });
    var rest = item.kind === 'refuge-rest';
    if (!rest && !available.length) { item.active = false; return false; }
    // Consume the shared choice before healing/offering, so simultaneous team
    // inputs cannot collect both rewards in one simulation step.
    choices.forEach(function (q) { q.used = true; q.active = false; });
    if (rest) {
      livingParty(s).forEach(function (q) { q.hp = Math.min(q.maxHp, q.hp + 2); });
      burst(s, 'heal', item.x, item.y, '#8ce6b0', 14);
      s.message = '歇息片刻 · 全队恢复2点生命';
    } else {
      for (var i = available.length - 1; i > 0; i -= 1) {
        var j = Math.floor(random(s) * (i + 1)), swap = available[i]; available[i] = available[j]; available[j] = swap;
      }
      // A deliberate detour should help finish a route already being built.
      // The shuffle still selects between multiple missing pieces fairly.
      var completing = available.find(function (key) {
        return STYLES.some(function (style) { return style.requires.indexOf(key) >= 0 &&
          style.requires.every(function (part) { return part === key || s.runBuffs.indexOf(part) >= 0; }); });
      });
      if (completing) { available.splice(available.indexOf(completing), 1); available.unshift(completing); }
      var group = 'refuge-' + s.room.index;
      s.relicRooms.push(group);
      available.slice(0, 2).forEach(function (key, index) {
        s.interactables.push({ id: id(s, 'relic-'), kind: 'relic', buff: key, group: group,
          x: index ? 590 : 430, y: 390, r: 18, label: BUFFS[key].label, description: BUFFS[key].description,
          active: true, used: false });
      });
      event(s, 'relic-offer', { group: group });
      s.message = '借来一份力量 · 选择一件遗物';
    }
    s.messageTime = 3;
    event(s, 'refuge-chosen', { playerId: p.id, choice: rest ? 'rest' : 'relic', room: s.room.index, x: item.x, y: item.y });
    return true;
  }
  function syncMission(s) {
    var m = s.mission;
    if (s.status !== 'playing') return;
    if (s.mode === 'chapter') { syncChapter(s); return; }
    if (s.mode === 'hunt') {
      m.progress = s.hunt.defeated ? 1 : 0; m.total = 1;
      m.phase = s.hunt.targetRoom === s.room.index ? 'hunt' : 'track';
      return;
    }
    if (s.mode === 'relay') {
      m.progress = s.relay.delivered ? 1 : 0; m.total = 1;
      m.phase = alivePlayers(s).some(function (p) { return p.carry === s.relay.coreId; }) ? 'extract' : 'search';
      return;
    }
    // A skipped offer can be revisited after finding the same relic elsewhere.
    // Disable only that already-owned option instead of offering an inert choice.
    s.interactables.forEach(function (q) {
      if (q.kind === 'relic' && s.runBuffs.indexOf(q.buff) >= 0) { q.used = true; q.active = false; }
      if (q.kind === 'refuge-relic') q.active = !q.used && s.runBuffs.length < Object.keys(BUFFS).length;
    });
    if (s.mode === 'random') {
      m.progress = Math.min(s.exploration.kills, s.exploration.target);
      m.total = s.exploration.target; m.phase = s.exploration.bossAwake ? 'defend' : 'explore';
      return;
    }
    if (m.id === 'salvage') {
      m.progress = m.caches.length;
      m.phase = m.progress >= 3 ? 'extract' : s.room.index ? 'search' : 'travel';
      s.interactables.forEach(function (q) {
        if (q.kind === 'cache') q.active = s.room.cleared && !q.used;
        if (q.kind === 'extraction') q.active = m.progress >= 3 && !q.used;
      });
    } else if (m.id === 'holdout') {
      if (s.room.index === 1 && !m.started) m.phase = 'ready';
      s.interactables.forEach(function (q) {
        if (q.id === 'night-beacon') {
          q.kind = m.phase === 'extract' ? 'extraction' : 'beacon';
          q.active = m.phase === 'ready' || m.phase === 'prep' || m.phase === 'extract';
          q.label = m.phase === 'extract' ? '信标撤离点' : m.phase === 'prep' ? '提前开始下一波' : '启动长夜信标';
        }
      });
    } else m.phase = s.room.index === 6 ? 'defend' : 'travel';
  }
  function startWave(s) {
    var m = s.mission;
    if (m.id !== 'holdout' || s.room.index !== 1 || (m.phase !== 'ready' && m.phase !== 'prep')) return false;
    m.started = true; m.wave += 1; m.phase = 'defend'; m.prep = 0;
    var waves = [['chaser', 'chaser', 'shooter'], ['shield', 'charger', 'shooter', 'chaser'],
      ['charger', 'shield', 'shooter', 'charger', 'chaser']];
    var kinds = waves[m.wave - 1].slice();
    if (s.playerCount > 1) kinds.push(m.wave > 1 ? 'shield' : 'chaser');
    if (s.difficulty === 2) kinds.push('shooter');
    var spots = [[750, 140], [810, 300], [740, 480], [500, 100], [500, 500], [265, 470], [810, 445]];
    s.enemies = kinds.map(function (kind, index) { return enemy(s, kind, spots[index][0], spots[index][1]); });
    s.bullets = [];
    alivePlayers(s).forEach(function (p) { p.invuln = Math.max(p.invuln, 1); });
    s.message = '第 ' + m.wave + ' / 3 波来袭！'; s.messageTime = 2.4;
    event(s, 'wave-start', { wave: m.wave }); syncMission(s); setHint(s);
    return true;
  }
  function startRoomEvent(s, item) {
    var state = s.roomEvent;
    if (s.mode !== 'random' || !state || state.kind !== item.kind || state.stage !== 'ready' || item.used) return false;
    item.used = true; item.active = false; state.stage = 'active';
    var kinds = state.kind === 'sluice' ? ['duelist'] : state.kind === 'forge' ? ['chaser', 'shield'] : ['chaser', 'shield', 'shooter'];
    var spots = state.kind === 'sluice' ? [[740, 300]] : [[800, 140], [800, 460], [480, 100]];
    spawnEventGuards(s, state, kinds, spots);
    // Awakening keeps the original threshold: optional events never become a compulsory chore.
    if (state.kind === 'sluice') {
      s.walls = s.walls.filter(function (w) { return !w.eventBarrier; });
      s.fires.forEach(function (f) { if (f.sluiceFire && f.active) { f.active = false; s.stats.fires += 1; } });
      s.message = '水路已通 · 一名巡逻守刃者听见了动静';
    } else if (state.kind === 'forge') s.message = '锻炉升温 · 击退追兵后领取本局武器淬火';
    else s.message = '升降台启动 · 守住后可以领取补给';
    s.messageTime = 3;
    event(s, 'event-start', { kind: state.kind, room: s.room.index, x: item.x, y: item.y });
    return true;
  }
  function spawnEventGuards(s, state, kinds, spots) {
    var spawned = 0;
    kinds.forEach(function (kind, index) {
      var foe = enemy(s, kind, spots[index][0], spots[index][1]);
      if (state.kind === 'sluice') {
        foe.elite = true; foe.patrol = true;
        var available = Object.keys(BUFFS).filter(function (key) { return s.runBuffs.indexOf(key) < 0; });
        foe.relicBuff = available[Math.floor(random(s) * available.length)] || 'resonance';
      }
      if (placeEnemyInRoom(s, foe, alivePlayers(s))) {
        state.enemyIds.push(foe.id); s.enemies.push(foe); spawned += 1;
      }
    });
    s.exploration.totalEnemies += spawned;
    if (spawned) { s.rooms[s.room.index].cleared = false; s.room.cleared = false; }
  }
  function openStorehouse(s, loud) {
    var state = s.roomEvent;
    if (s.mode !== 'random' || !state || state.kind !== 'storehouse' || state.stage !== 'ready' || state.breach !== 'sealed') return false;
    state.breach = loud ? 'loud' : 'quiet'; state.stage = loud ? 'active' : 'complete';
    var seal = s.props.find(function (q) { return q.id === state.sealId; });
    if (seal) { seal.destroyed = true; seal.hp = 0; clearPropCarrier(s, seal); }
    s.interactables.forEach(function (q) {
      if (q.kind === 'storehouse-switch') { q.used = true; q.active = false; }
      if (q.kind === 'storehouse-cache') q.active = !loud;
    });
    if (loud) spawnEventGuards(s, state, ['chaser', 'shooter'], [[440, 110], [830, 450]]);
    event(s, 'storehouse-open', { kind: 'storehouse', room: s.room.index, breach: state.breach, x: 700, y: 312 });
    event(s, loud ? 'event-start' : 'event-complete', { kind: 'storehouse', room: s.room.index, x: 700, y: 312 });
    s.message = loud ? '封板碎裂 · 巡逻队听见了动静' : '仓门悄然开启 · 可以领取库存'; s.messageTime = 3;
    return true;
  }
  function updateRoomEvent(s) {
    var state = s.roomEvent;
    if (!state || state.stage !== 'active' || state.enemyIds.some(function (key) {
      return s.enemies.some(function (e) { return e.id === key && e.hp > 0; });
    })) return;
    state.stage = 'complete';
    if (state.kind === 'lift') {
      s.interactables.push({ id: 'supply-' + s.room.index, kind: 'supply-cache', x: 480, y: 440, r: 24,
        label: '领取补给与护盾', active: true, used: false });
      s.message = '补给已送达 · 升降台旁按 E 领取'; s.messageTime = 3;
    } else if (state.kind === 'forge') {
      s.interactables.push({ id: 'forge-reward-' + s.room.index, kind: 'forge-reward', x: 480, y: 405, r: 25,
        label: '领取武器淬火', active: true, used: false });
      s.message = '淬火完成 · 回到锻炉领取本局强化'; s.messageTime = 3;
    } else if (state.kind === 'storehouse') {
      s.interactables.forEach(function (q) { if (q.kind === 'storehouse-cache') q.active = true; });
      s.message = '追兵已退 · 物资仓可以领取库存'; s.messageTime = 3;
    }
    event(s, 'event-complete', { kind: state.kind, room: s.room.index, x: 480, y: 440 });
  }
  function updateHoldout(s, dt) {
    var m = s.mission;
    if (m.id !== 'holdout' || s.room.index !== 1 || s.status !== 'playing') return;
    if (m.phase === 'prep') {
      m.prep = Math.max(0, m.prep - dt);
      if (m.prep <= 0) startWave(s);
    } else if (m.phase === 'defend' && s.enemies.length === 0) {
      m.progress = m.wave;
      offerRelics(s, 'wave-' + m.wave);
      s.pickups.push({ id: id(s, 'pickup-'), kind: 'heart', x: 420, y: 320, r: 14, amount: 2 });
      event(s, 'wave-clear', { wave: m.wave });
      if (m.wave >= m.waves) {
        m.phase = 'extract'; s.rooms[1].cleared = true; s.room.cleared = true; s.stats.rooms += 1;
        event(s, 'room-clear', { room: 1 });
        s.message = '信标点亮 · 靠近信标按 E 撤离';
      } else { m.phase = 'prep'; m.prep = 8; s.message = '守住这一波！补给并选择一件遗物'; }
      s.messageTime = 3; syncMission(s);
    }
  }
  function refreshProgress(s) {
    if (s.practice) {
      s.room.cleared = !s.enemies.some(function (e) { return e.hp > 0; });
      s.rooms[0].cleared = s.room.cleared;
      if (s.room.cleared && s.status === 'playing') finish(s, 'won');
      setHint(s); return;
    }
    if (s.mode === 'chapter') {
      var clearChapter = !s.enemies.some(function (e) { return e.hp > 0; });
      if (isTimber(s) && s.room.index === 5 && !s.chapter.bossDefeated) clearChapter = false;
      if (clearChapter && !s.rooms[s.room.index].cleared) {
        s.rooms[s.room.index].cleared = true; s.stats.rooms += 1;
        event(s, 'room-clear', { room: s.room.index });
        if (s.room.index !== (isTimber(s) ? 5 : isRailChapter(s) ? 3 : 4)) s.pickups.push({ id: id(s, 'pickup-'), kind: 'heart', x: 480, y: 300, r: 14, amount: 2 });
        if (isRailChapter(s) && s.room.index === 6) {
          s.chapter.railPower = 0; s.chapter.railCooldown = 0;
          s.message = s.chapter.feederRouted ? '阿禾：这段安全了。沿检修线去拨道场。' :
            '阿禾：守卫停了。现在能直接接旁路，拨道场就在前面。';
          s.messageTime = 5;
        }
      }
      s.room.cleared = s.rooms[s.room.index].cleared;
      syncChapter(s); setHint(s); return;
    }
    if (s.mode === 'hunt') {
      var clearHuntRoom = !s.enemies.some(function (e) { return e.hp > 0; });
      if (clearHuntRoom && !s.rooms[s.room.index].cleared) {
        s.rooms[s.room.index].cleared = true; s.stats.rooms += 1;
      }
      s.room.cleared = s.rooms[s.room.index].cleared;
      s.portals.forEach(function (gate) { gate.active = true; });
      s.doors.forEach(function (door) { door.locked = false; });
      syncMission(s); setHint(s);
      if (s.hunt.defeated && s.status === 'playing') finish(s, 'won');
      return;
    }
    if (s.rescue) {
      var clearRescueRoom = !s.enemies.some(function (e) { return e.hp > 0; });
      if (clearRescueRoom && !s.rooms[s.room.index].cleared) s.stats.rooms += 1;
      s.room.cleared = s.rooms[s.room.index].cleared = clearRescueRoom;
      syncRescue(s); setHint(s); return;
    }
    if (s.mode === 'relay') {
      if (!s.enemies.some(function (e) { return e.hp > 0; }) && !s.rooms[s.room.index].cleared) {
        s.rooms[s.room.index].cleared = true; s.stats.rooms += 1;
        event(s, 'room-clear', { room: s.room.index });
      }
      s.room.cleared = s.rooms[s.room.index].cleared;
      s.portals.forEach(function (gate) { gate.active = true; });
      s.doors.forEach(function (door) { door.locked = false; });
      syncMission(s); setHint(s); return;
    }
    if (s.mode === 'random') {
      var clearRandom = s.room.kind === 'boss' ? s.exploration.bossDefeated : !s.enemies.some(function (e) { return e.hp > 0; });
      if (clearRandom && !s.rooms[s.room.index].cleared) {
        s.rooms[s.room.index].cleared = true; s.stats.rooms += 1;
        event(s, 'room-clear', { room: s.room.index });
        if (s.room.kind === 'battle') s.pickups.push({ id: id(s, 'pickup-'), kind: 'heart', x: 480, y: 300, r: 14, amount: 2 });
      }
      s.room.cleared = s.rooms[s.room.index].cleared;
      s.portals.forEach(function (p) { p.active = true; });
      s.doors.forEach(function (d) { d.locked = false; });
      awakenBoss(s); syncMission(s); setHint(s);
      if (s.exploration.bossDefeated && s.status === 'playing') finish(s, 'won');
      return;
    }
    var clear = s.room.kind === 'holdout' ? s.mission.phase === 'extract' : s.room.kind === 'camp' ||
      (s.room.kind === 'puzzle' ? s.fires.every(function (f) { return !f.active; }) : s.enemies.length === 0);
    if (clear && !s.rooms[s.room.index].cleared) {
      s.rooms[s.room.index].cleared = true; s.stats.rooms += 1;
      event(s, 'room-clear', { room: s.room.index });
      s.message = '房间清理完成 · 出口已开启'; s.messageTime = 2.4;
      if (s.room.kind === 'secret') {
        s.secretCleared = true;
        livingParty(s).forEach(function (p) { p.hp = p.maxHp; });
        event(s, 'secret-clear', { coins: 12 });
        particle(s, 'text', 480, 285, { text: '星藏补给 +12 星屑', r: 30, ttl: 2, life: 2, color: '#e4c77e' });
      } else if (s.room.kind !== 'boss' && s.room.kind !== 'puzzle') {
        s.pickups.push({ id: id(s, 'pickup-'), kind: 'heart', x: 790, y: 300, r: 14, amount: 2 });
      }
      if (s.room.kind === 'battle' || s.room.kind === 'secret') offerRelics(s, 'room-' + s.room.index);
    }
    s.room.cleared = s.rooms[s.room.index].cleared;
    s.portals.forEach(function (p) { if (!p.secret) p.active = s.room.cleared; });
    s.doors.forEach(function (d) { if (!d.secret) d.locked = !s.room.cleared; });
    if (s.mission.id === 'ember' && s.room.kind === 'boss' && clear && s.status === 'playing') finish(s, 'won');
    syncMission(s);
    setHint(s);
  }
  var FURNACE_DOORS = { chapter1: 4, chapter4_4: 1, chapter5_2: 0 };
  function captureFurnaceDoor(s, index) {
    if (!s || s._furnaceCheckpoint || s.mode !== 'chapter' || !s.chapter || FURNACE_DOORS[s.chapter.id] !== index) return;
    var scene = {};
    SCENE_ARRAYS.concat(SCENE_VALUES).forEach(function (key) { scene[key] = clone(s[key]); });
    var players = {}, all = partyPlayers(s);
    Object.keys(all).forEach(function (key) { players[key] = clone(all[key]); });
    s._furnaceCheckpoint = { room: index, scene: scene, chapter: clone(s.chapter), players: players, runBuffs: (s.runBuffs || []).slice() };
    s.doorRetry = { room: index, attempt: 0, offered: false };
  }
  function restoreFurnaceDoor(s) {
    var cp = s && s._furnaceCheckpoint;
    if (!cp || !s.doorRetry || !s.doorRetry.offered || s.status === 'won') return false;
    var index = cp.room, all = partyPlayers(s);
    s.status = 'playing';
    s.chapter = clone(cp.chapter);
    if (Array.isArray(cp.runBuffs)) s.runBuffs = cp.runBuffs.slice();
    Object.keys(all).forEach(function (key, i) {
      var p = all[key], saved = cp.players[key];
      if (saved) {
        p.hp = Math.max(1, saved.hp); p.maxHp = saved.maxHp; p.ward = saved.ward || 0;
        p.weapons = clone(saved.weapons); p.weapon = saved.weapon; p.activeSlot = saved.activeSlot;
        p.rangedBroken = !!saved.rangedBroken;
      }
      p.downed = false;
      resetCombat(p);
      p.x = 210 + (i % 2) * 46; p.y = 300;
      p.invuln = 1.2; p.moving = false; p.vx = 0; p.vy = 0;
      if (s.playerRooms) s.playerRooms[key] = index;
    });
    if (s.playerRooms) {
      var companions = s._split.allCompanions || s.companions || [];
      s._split.allPlayers = all; s._split.allCompanions = companions;
      s.players = all; s.companions = companions;
      selectSplitScene(s, index);
    }
    SCENE_ARRAYS.concat(SCENE_VALUES).forEach(function (key) { s[key] = clone(cp.scene[key]); });
    s.bullets = []; s.particles = []; s.events = []; s.combatEvents = []; s.decoys = [];
    s.room = clone(s.rooms[index]);
    if (s.playerRooms) {
      cacheSplitScene(s);
      restoreSplitHost(s, all, s._split.allCompanions || []);
    }
    s.doorRetry.attempt += 1;
    s.doorRetry.offered = false;
    s.message = '从炉门再开打。危险区、特效和首领动作都清掉了。';
    s.messageTime = 4;
    s.objective = '已经拿走的东西不会再发一次';
    if (s.mode === 'chapter') { syncChapter(s); setHint(s); }
    return true;
  }
  function finish(s, status) {
    if (s.status !== 'playing') return;
    s.status = status;
    if (s.playerRooms) s._split.endRoom = s.room.index;
    s.bullets = [];
    s.companions.forEach(clearFoxAction);
    var members = partyPlayers(s);
    Object.keys(members).forEach(function (key) { resetCombat(members[key]); });
    if (s.practice) {
      s.reward = null; s.rewardGranted = false;
      s.mission.phase = status === 'won' ? 'complete' : 'failed';
      s.message = status === 'won' ? '试炼完成' : '再听一次刀锋的节奏'; s.messageTime = 999;
      event(s, status === 'won' ? 'practice-complete' : 'defeat'); return;
    }
    if (s.mode === 'chapter') s.chapter.phase = status === 'won' ? 'complete' : 'failed';
    if (s.rescue) s.rescue.phase = status === 'won' ? 'complete' : 'failed';
    if (storyCartSection(s)) storyCartMoving(s.chapter, false);
    if (isRailChapter(s)) { s.chapter.railPower = 0; s.chapter.railCooldown = 0; }
    if (status === 'won' && !s.rewardGranted) {
      s.rewardGranted = true;
      s.mission.phase = 'complete'; s.mission.progress = s.mission.total;
      s.reward = { coins: s.rescue ? (s.rescue.eliteDown ? 32 : 24) : s.mode === 'hunt' ? 32 : s.mode === 'relay' ? 24 : MISSIONS[s.mission.id].coins + (s.secretCleared ? 12 : 0) + (s.difficulty === 2 ? 20 : 0),
        missionId: s.mission.id, difficulty: s.difficulty,
        secret: s.secretCleared, elapsed: Math.round(s.elapsed), kills: s.stats.kills };
      event(s, 'reward', clone(s.reward));
      s.message = s.mission.name + ' · 任务完成！'; s.objective = '带着战利品返回营地，准备下一次探险';
      if (s.rescue) { s.message = '伤员回到灯下了。'; s.objective = '护送完成'; }
      if (s.mode === 'chapter') {
        var storyEnd = isStory(s) ? storyDef(s) : null;
        s.message = storyEnd ? (status === 'won' ? storyEnd.endWin : storyEnd.endLose) :
          isTrainChapter(s) ? '归炉者停在隔离炉边。灯亮起来，老岑从营地回了三下灯号：这回人都在。' :
          isRouteChapter(s) ? '信号亮起，轨道通了。维修棚的方向传来一声沉重的金属拖响。阿禾：快通知陶铆，得走了。' :
          isRailChapter(s) ? '陶铆：伤员还撑得住，炉火也没断。坏在前面，那截轨已经塌了。' :
          isTimber(s) ? '工人回到灯下，指了指西边那道深辙。' : '第一双沾泥的靴子走进灯里。老岑把人让进屋，自己还朝路上望。木场方向又闪了一下。';
        s.objective = storyEnd ? storyEnd.name : isTrainChapter(s) ? '第一章完成 · 归途灯已重新点亮' :
          isRouteChapter(s) ? '第四节完成 · 通往冷却站的轨道已接通' :
          isRailChapter(s) ? '第三节完成 · 已接应救援车' :
          isTimber(s) ? '第二节完成 · 木场工人已安全回营' : '第一节完成 · 今夜的归路重新亮起';
      }
    } else if (status === 'lost') {
      s.mission.phase = 'failed';
      event(s, 'defeat');
      if (s._furnaceCheckpoint && s.doorRetry) {
        s.doorRetry.offered = true;
        s.message = '全队倒在炉门里。可以从门口再试，也可以重玩本节。';
        s.objective = '门口重试不会重发已经拿走的东西';
      } else {
        s.message = '探险队倒下了'; s.objective = '重整装备，再试一次';
      }
    }
    s.messageTime = 999;
    if (s.rescue) syncRescue(s);
    if (isTrainChapter(s)) {
      s.chapter.cart.moving = false; s.chapter.ending.ventLeft = 0; syncTrainChapter(s);
    }
  }
  function releaseCarry(s, p, throwing, force) {
    var item = s.props.find(function (q) { return q.id === p.carry; });
    if (!item) { p.carry = null; return false; }
    var a = p.facing, offset = p.r + item.r + 7;
    var angles = [a, a + Math.PI, a + Math.PI / 2, a - Math.PI / 2,
      a + Math.PI / 4, a - Math.PI / 4, a + Math.PI * 0.75, a - Math.PI * 0.75];
    var candidate = angles.map(function (angle) {
      return { x: p.x + Math.cos(angle) * offset, y: p.y + Math.sin(angle) * offset };
    }).find(function (point) { return !collides(s, point.x, point.y, item.r, item.id, false); });
    if (!candidate && !force) {
      s.message = '前方太拥挤，请移到空地再放下'; s.messageTime = 1.8;
      return false;
    }
    var x = candidate ? candidate.x : p.x, y = candidate ? candidate.y : p.y;
    p.carry = null; item.carriedBy = null;
    item.x = clamp(x, 28 + item.r, W - 28 - item.r);
    item.y = clamp(y, 28 + item.r, H - 28 - item.r);
    if (throwing && item.kind === 'core') {
      item.thrown = true; item.flightTime = 1.25; item.catchLock = 0.3; item.knockCd = 0.5;
      item.thrower = p.id; item.hitIds = []; item.vx = Math.cos(a) * 430; item.vy = Math.sin(a) * 430;
      s.relay.throws += 1;
      event(s, 'core-throw', { playerId: p.id, propId: item.id, x: item.x, y: item.y });
    } else if (throwing && item.kind === 'barrel') {
      item.thrown = true; item.lit = true; item.fuse = 1.15; item.thrower = p.id;
      item.vx = Math.cos(a) * 360; item.vy = Math.sin(a) * 360;
      event(s, 'throw', { playerId: p.id, propId: item.id });
    } else {
      item.thrown = false; item.vx = 0; item.vy = 0;
      if (item.kind === 'core') { item.flightTime = 0; item.catchLock = 0; item.knockCd = 0.8; }
      event(s, 'drop', { playerId: p.id, propId: item.id });
    }
    return true;
  }
  function activateRelayAlarm(s) {
    if (s.mode !== 'relay' || s.mission.started) return;
    s.mission.started = true;
    var data = s.room.index === 1 ? s : s.roomData[1];
    if (data) {
      [['charger', 670, 300], ['shooter', 500, 350]].forEach(function (entry) {
        var foe = enemy(s, entry[0], entry[1], entry[2]);
        if (placeEnemyInRoom(data, foe, data === s ? alivePlayers(s) : [])) data.enemies.push(foe);
      });
      s.rooms[1].cleared = false;
      if (s.room.index === 1) s.room.cleared = false;
    }
    s.message = '炉芯已启动 · 回程巡逻队正在集结'; s.messageTime = 3;
  }
  function reviveCombatant(s, helper, downed) {
    downed.downed = false; downed.hp = 3; downed.invuln = 1.8; resetCombat(downed);
    if (isTrainChapter(s)) placeTrainArrival(s, downed);
    if (downed === s.railAlly) { downed.mode = downed.railStun > 0 ? 'stunned' : 'follow'; downed.navTime = 0; }
    downed.prevInteract = true; s.stats.revives += 1;
    event(s, 'revive', { playerId: downed.id, by: helper.id });
    burst(s, 'heal', downed.x, downed.y, '#83f2b5', 12);
  }
  function interact(s, playerId) {
    if (s.playerRooms && s._split && !s._split.active) {
      var split = s._split, all = s.players, companions = s.companions, result;
      if (!all[playerId]) return false;
      cacheSplitScene(s); split.allPlayers = all; split.allCompanions = companions;
      s.players = splitPlayers(s, s.playerRooms[playerId]);
      s.companions = companions.filter(function (fox) { return s.playerRooms[fox.ownerId] === s.playerRooms[playerId]; });
      selectSplitScene(s, s.playerRooms[playerId]);
      split.active = true; split.actor = playerId;
      result = interact(s, playerId);
      split.active = false; delete split.actor;
      cacheSplitScene(s);
      var pending = split.pending;
      split.pending = {};
      Object.keys(pending).forEach(function (key) { moveSplitPlayer(s, key, pending[key].index, pending[key].initial); });
      finishSplitViews(s, all);
      restoreSplitHost(s, all, companions);
      delete split.allPlayers; delete split.allCompanions;
      return result;
    }
    if (s.status !== 'playing') return false;
    var p = s.players[playerId];
    if (!p || p.downed || p.railStun > 0 || shockRailCombatant(s, p)) return false;
    var downed = Object.keys(s.players).map(function (key) { return s.players[key]; })
      .find(function (q) { return q.downed && q.id !== p.id && dist(p, q) < 78; });
    var ally = railAllyHere(s) ? s.railAlly : null;
    if (!downed && ally && ally.downed && dist(p, ally) < 78 && foxSight(s, p, ally, 3)) downed = ally;
    if (downed) {
      reviveCombatant(s, p, downed);
      return true;
    }
    if (p.carry) {
      var held = s.props.find(function (q) { return q.id === p.carry && !q.destroyed; });
      if (held && held.kind === 'core') {
        var pad = s.interactables.find(function (q) { return q.kind === 'relay-extraction' && !q.used && dist(p, q) < 76; });
        if (pad) {
          pad.used = true; pad.active = false; s.relay.delivered = true;
          event(s, 'core-deliver', { playerId: p.id, propId: held.id, x: pad.x, y: pad.y });
          burst(s, 'heal', pad.x, pad.y, '#a5f6e4', 22); finish(s, 'won'); return true;
        }
        return releaseCarry(s, p, true, false);
      }
      if (held && held.kind === 'water' && held.charges < 3 &&
          s.fountains.some(function (f) { return dist(p, f) < 78; })) {
        held.charges = 3;
        event(s, 'refill', { playerId: p.id, propId: held.id });
        particle(s, 'text', p.x, p.y - 32, { text: '水桶已补满', ttl: 1, life: 1, color: '#89e1f3' });
        return true;
      }
      if (held && held.kind === 'water' && held.charges > 0) {
        held.charges -= 1;
        var cx = p.x + Math.cos(p.facing) * 72, cy = p.y + Math.sin(p.facing) * 72;
        particle(s, 'water', cx, cy, { r: 86, ttl: 0.48, life: 0.48, color: '#7cdaef' });
        var extinguished = 0;
        s.fires.forEach(function (fire) {
          if (fire.active && len(cx - fire.x, cy - fire.y) < 88 + fire.r) {
            fire.active = false; extinguished += 1; s.stats.fires += 1;
            burst(s, 'steam', fire.x, fire.y, '#b4d6d6', 10);
          }
        });
        s.enemies.forEach(function (e) {
          if (len(cx - e.x, cy - e.y) < 92 + e.r) {
            e.stun = 0.7;
            if (e.storyRole === 'echo' && e.hp > 0) {
              openWeakpoint(s, e, p.id, 'counter', 3.2);
              s.message = '灯腔灭了。破绽就这一会儿。'; s.messageTime = 3;
            }
          }
        });
        event(s, 'splash', { playerId: p.id, extinguished: extinguished });
        // Pouring also sets the bucket down, so a single action frees both hands
        // for the crate puzzle without introducing another key binding.
        releaseCarry(s, p, false);
      } else releaseCarry(s, p, !!held && held.kind === 'barrel');
      refreshProgress(s);
      return true;
    }
    var target = s.interactables.filter(function (q) { return !q.used && q.kind !== 'relay-extraction' &&
      !(q.kind === 'rescue-survivor' && s.rescue.guide === p.id) && dist(p, q) < 76; })
      .sort(function (a, b) { return dist(p, a) - dist(p, b); })[0];
    if (target) {
      if (!target.active) {
        s.message = ['chapter-sluice', 'timber-brake', 'rail-route', 'route-winch'].indexOf(target.kind) >= 0 ? target.description :
          isTrainChapter(s) && target.kind.indexOf('train-') === 0 ? target.description || '先把这一站的事办好，再开车。' :
          isStory(s) && target.kind.indexOf('story-') === 0 ? target.description ||
            (target.ending === 'true' ? '重明令的格子还是暗的。七盏秘灯还没齐。' :
              target.needClue ? '还有话没听完。' : '还没到操作的时候。') :
          target.kind === 'refuge-relic' ? '本局遗物已齐全，仍可在另一盏灯旁歇息' :
          target.kind === 'timber-extraction' ? '工人：先让那台吊木机停下来，我们才能安心撤。' :
          target.kind === 'rail-switch' ? '巡轨守卫已经停下，电闸断开了。' :
          target.kind === 'chapter-fire' ? '炉心仍在暴走，先让守卫停下来。' :
          target.kind === 'chapter-lamp' ? '归途灯没有火种。守灯人还在等工坊的备用火。' :
          target.kind === 'chapter-wash' ? target.description :
          target.kind === 'storehouse-cache' ? s.roomEvent && s.roomEvent.stage === 'active' ? '先击退被声响引来的巡逻队' : '转动外侧机关，或击碎仓门封板' :
          target.kind === 'breach-cache' ? '藏室仍被裂墙封住' :
          target.kind === 'cache' ? '先清理这间房的守卫，再搜索补给箱' :
          target.kind === 'rescue-extract' ? target.description :
          target.kind === 'extraction' ? '还缺补给：沿西侧光门返回搜索遗漏的蓝箱' : '先守住这一波，再操作信标';
        s.messageTime = 2;
        return false;
      }
      if (target.kind === 'fox-cage' && s.foxRescue && !s.foxRescue.rescued && s.foxRescue.roomIndex === s.room.index) {
        if (!foxSight(s, p, target, 3)) return false;
        target.used = true; target.active = false; s.foxRescue.rescued = true;
        event(s, 'fox-rescued', { playerId: p.id, x: target.x, y: target.y });
        s.message = '灰尾狐自由了 · 回营后可在伙伴栏领养'; s.messageTime = 3;
        return true;
      }
      if (s.mode === 'chapter' && (target.kind.indexOf('chapter-') === 0 || target.kind.indexOf('story-') === 0)) return interactChapter(s, p, target);
      if (isTimber(s) && target.kind.indexOf('timber-') === 0) return interactTimber(s, p, target);
      if (isRailChapter(s) && target.kind.indexOf('rail-') === 0) return interactRailChapter(s, p, target);
      if (isRouteChapter(s) && target.kind.indexOf('route-') === 0) return interactRouteChapter(s, p, target);
      if (isTrainChapter(s) && target.kind.indexOf('train-') === 0) return interactTrainChapter(s, p, target);
      if (s.rescue && (target.kind === 'rescue-survivor' || target.kind === 'rescue-extract')) return rescueInteraction(s, p, target);
      if (target.kind === 'dispatch-light' || target.kind === 'dispatch-vent') return setDispatchCircuit(s, p, target);
      if (target.kind === 'refuge-rest' || target.kind === 'refuge-relic') return chooseRefuge(s, p, target);
      if (target.kind === 'relic') return takeRelic(s, target);
      if (target.kind === 'sluice' || target.kind === 'lift' || target.kind === 'forge') return startRoomEvent(s, target);
      if (target.kind === 'storehouse-switch') return openStorehouse(s, false);
      if (target.kind === 'breach-cache' && s.roomEvent && s.roomEvent.kind === 'breach' && s.roomEvent.stage === 'complete' && !s.roomEvent.collected) {
        target.used = true; target.active = false; s.roomEvent.collected = true;
        livingParty(s).forEach(function (q) { q.hp = Math.min(q.maxHp, q.hp + 2); });
        event(s, 'supply-collected', { kind: 'breach', room: s.room.index, x: target.x, y: target.y });
        burst(s, 'heal', target.x, target.y, '#8ce6b0', 15);
        s.message = '藏室补给已领取 · 全队恢复 2 点生命'; s.messageTime = 3; return true;
      }
      if (target.kind === 'forge-reward' && s.roomEvent && s.roomEvent.kind === 'forge' && s.roomEvent.stage === 'complete' && !s.roomEvent.collected) {
        target.used = true; target.active = false; s.roomEvent.collected = true; s.runUpgrades.tempered = true;
        event(s, 'weapon-tempered', { room: s.room.index, x: target.x, y: target.y });
        burst(s, 'spark', target.x, target.y, '#ffd18a', 18);
        s.message = '武器淬火：短刃伤害+1，远程每轮伤害+1（散射整轮只加1）'; s.messageTime = 4; return true;
      }
      if (target.kind === 'storehouse-cache' && s.roomEvent && s.roomEvent.kind === 'storehouse' && s.roomEvent.stage === 'complete' && !s.roomEvent.collected) {
        target.used = true; target.active = false; s.roomEvent.collected = true;
        livingParty(s).forEach(function (q) { q.hp = Math.min(q.maxHp, q.hp + 2); q.ward = 1; q.rangedBroken = false; });
        event(s, 'supply-collected', { kind: 'storehouse', room: s.room.index, x: target.x, y: target.y });
        burst(s, 'heal', target.x, target.y, '#8ce6b0', 15);
        s.message = '库存已领取 · 全队恢复 2 点生命、修好远程武器并获得一次护盾'; s.messageTime = 3; return true;
      }
      if (target.kind === 'supply-cache' && s.roomEvent && s.roomEvent.stage === 'complete' && !s.roomEvent.collected) {
        target.used = true; target.active = false; s.roomEvent.collected = true;
        livingParty(s).forEach(function (q) { q.hp = Math.min(q.maxHp, q.hp + 2); q.ward = 1; });
        event(s, 'supply-collected', { room: s.room.index, x: target.x, y: target.y });
        burst(s, 'heal', target.x, target.y, '#8ce6b0', 15);
        s.message = '全队恢复 2 点生命，获得一次护盾'; s.messageTime = 3; return true;
      }
      if (target.kind === 'cache') {
        if (s.mission.caches.indexOf(target.id) < 0) s.mission.caches.push(target.id);
        target.used = true; target.active = false;
        event(s, 'cache-searched', { cacheId: target.id, progress: s.mission.caches.length });
        s.message = '找回营地补给 ' + s.mission.caches.length + ' / 3'; s.messageTime = 2.5;
        burst(s, 'heal', target.x, target.y, '#89e1f3', 9);
        syncMission(s); setHint(s); return true;
      }
      if (target.kind === 'beacon') return startWave(s);
      if (target.kind === 'extraction') { target.used = true; target.active = false; finish(s, 'won'); return true; }
    }
    var nearest = s.props.filter(function (q) { return !q.destroyed && !q.carriedBy && !q.thrown && !q.eventSeal && !storyFloatProp(q) &&
      dist(p, q) < 74; })
      .sort(function (a, b) { return dist(p, a) - dist(p, b); })[0];
    if (nearest) {
      p.carry = nearest.id; nearest.carriedBy = p.id; nearest.vx = 0; nearest.vy = 0;
      if (nearest.kind === 'core') {
        nearest.thrown = false; nearest.flightTime = 0; nearest.catchLock = 0; activateRelayAlarm(s);
      }
      event(s, 'pickup', { playerId: p.id, propId: nearest.id, kind: nearest.kind });
      updateCarries(s);
      return true;
    }
    var gate = s.portals.find(function (g) { return g.active && dist(p, g) < 70; });
    if (gate && playerTravelReady(s, p.id)) return enterRoom(s, gate.target, false, p.id);
    if (isStory(s) && s.room.dark && !p.carry) {
      var lamp = s.chapter;
      if (lamp.lit && lamp.bearer === p.id) { lamp.lit = false; lamp.bearer = ''; s.message = '灯灭了。暗处的字会亮起来。'; }
      else if (lamp.oil > 0) { lamp.lit = true; lamp.bearer = p.id; lamp.hung = -1; s.message = '灯亮了。'; }
      else s.message = '灯油尽了。去找油壶。';
      s.messageTime = 2;
      return true;
    }
    return false;
  }
  function updateCarries(s) {
    s.props.forEach(function (q) {
      if (!q.carriedBy) return;
      var p = s.players[q.carriedBy];
      if (!p || p.downed) { q.carriedBy = null; return; }
      var d = p.r + q.r * 0.65 + 3;
      q.x = p.x + Math.cos(p.facing) * d; q.y = p.y + Math.sin(p.facing) * d;
    });
  }
  function damagePlayer(s, p, amount, source) {
    if (p && p.escortCart) return damageTrainCart(s, amount, source);
    if (!p || p.downed || p.invuln > 0 || s.status !== 'playing') return false;
    p.parryChain = 0;
    if (p.ward > 0) {
      p.ward = 0; p.invuln = 0.85;
      event(s, 'ward-block', { playerId: p.id, x: p.x, y: p.y });
      particle(s, 'counter', p.x, p.y, { r: 35, ttl: 0.3, life: 0.3, color: '#9ed8ff' }); return true;
    }
    var oldHp = p.hp;
    p.hp = Math.max(0, p.hp - amount); p.invuln = 0.85;
    if (p !== s.railAlly) s.stats.damage += amount;
    if (s.mode === 'relay' && p.carry === s.relay.coreId) releaseCarry(s, p, false, true);
    p.counterTime = 0; p.counterEnemy = null; p.counterKind = '';
    event(s, 'player-hit', { playerId: p.id, hp: p.hp, source: source, damage: oldHp - p.hp, x: p.x, y: p.y });
    burst(s, 'hit', p.x, p.y, '#ff8d83', 7);
    if (p.hp <= 0) {
      releaseCarry(s, p, false, true); p.downed = true; resetCombat(p);
      if (s.rescue && s.rescue.guide === p.id) s.rescue.guide = '';
      if (p === s.railAlly) { p.moving = false; p.mode = 'downed'; p.attackTime = 0; p.evadeTime = 0; }
      s.companions.forEach(function (fox) { if (fox.ownerId === p.id) clearFoxAction(fox); });
      event(s, 'downed', { playerId: p.id });
      if (!partyStanding(s)) finish(s, 'lost');
    }
    return true;
  }
  function switchWeapon(s, p) {
    if (p.downed || p.switchCd > 0) return false;
    var slot = p.activeSlot === 'melee' ? 'ranged' : 'melee';
    if (slot === 'ranged' && p.rangedBroken) return false;
    p.activeSlot = slot; p.weapon = p.weapons[slot]; p.switchCd = 0.25;
    // Switching never refreshes an attack cooldown or a perfect guard window.
    p.guardWindow = 0;
    event(s, 'weapon-switch', { playerId: p.id, x: p.x, y: p.y, weapon: p.weapon, slot: slot, broken: false });
    return true;
  }
  function guardBlock(s, p, attacker, amount, source, perfect) {
    if (!p || p.downed || p.invuln > 0 || !p.guarding || p.carry || !facingEnemy(p, attacker) || s.status !== 'playing') return false;
    if (p.activeSlot === 'ranged') {
      var weapon = p.weapons.ranged, broken = random(s) < 0.1, chip = amount * 0.5, oldHp = p.hp;
      damagePlayer(s, p, chip, source);
      event(s, 'ranged-block', { playerId: p.id, enemyId: attacker.id || null, x: p.x, y: p.y,
        weapon: weapon, slot: 'ranged', perfect: !!perfect, broken: broken, damage: oldHp - p.hp });
      if (broken) {
        p.rangedBroken = true; p.activeSlot = 'melee'; p.weapon = p.weapons.melee;
        p.guardWindow = 0; p.switchCd = Math.max(p.switchCd, 0.25);
        event(s, 'weapon-broken', { playerId: p.id, x: p.x, y: p.y, weapon: weapon, slot: 'ranged', broken: true });
        s.message = s.mode === 'random' ? '远程武器损坏 · 已切换近战，可在物资仓修复' : '远程武器损坏 · 已切换近战，下次探险恢复'; s.messageTime = 2.5;
      }
    } else {
      event(s, 'guard', { playerId: p.id, enemyId: attacker.id || null, x: p.x, y: p.y });
      event(s, 'melee-block', { playerId: p.id, enemyId: attacker.id || null, weapon: p.weapons.melee, damage: 0, x: p.x, y: p.y });
    }
    particle(s, 'spark', p.x, p.y, { r: 17, ttl: 0.18, life: 0.18, color: p.activeSlot === 'ranged' ? '#efc389' : '#b5cbd3' });
    return true;
  }
  function hitFeedback(s, e, amount, owner, weapon) {
    var recent = (s.combatEvents || []).filter(function (entry) {
      return entry.type === 'enemy-hit' && entry.enemyId === e.id && entry.playerId === (partyPlayers(s)[owner] ? owner : null) &&
        entry.weapon === weapon && s.time - entry.time < 0.075;
    }).pop();
    if (recent) {
      recent.amount += amount; recent.x = e.x; recent.y = e.y;
      var fresh = s.events.find(function (entry) { return entry.id === recent.id; });
      if (fresh) { fresh.amount = recent.amount; fresh.x = e.x; fresh.y = e.y; }
    } else event(s, 'enemy-hit', { enemyId: e.id, playerId: partyPlayers(s)[owner] ? owner : null,
      weapon: weapon || null, amount: amount, x: e.x, y: e.y });
  }
  function openWeakpoint(s, e, owner, source, duration) {
    if (e.hp <= 0) return;
    delete e.ventOpenUntil;
    e.weakTime = duration || 1.6;
    event(s, 'weakpoint-open', { enemyId: e.id, playerId: partyPlayers(s)[owner] ? owner : null,
      weapon: null, source: source, x: e.x, y: e.y });
  }
  function isChapterCoreGuard(s, e) {
    return !s.practice && e.kind === 'boss' && !e.timber && s.mode === 'chapter' &&
      s.chapter && s.chapter.id === 'chapter1';
  }
  function isChapterCoreQuake(s, e, rhythm) {
    return isChapterCoreGuard(s, e) && e.stage === 2 && rhythm &&
      rhythm.type === 'quake' && rhythm.beats === 2;
  }
  function isOverloadRecovery(s, e) {
    var rhythm = e.rhythm;
    return (s.mode === 'random' && e.kind === 'boss' && e.stage === 2 || isChapterCoreQuake(s, e, rhythm)) &&
      rhythm && rhythm.type === 'quake' && rhythm.phase === 'recover' && rhythm.beats === 2;
  }
  function breakPosture(s, e, owner, weapon) {
    var overloadRecovery = isOverloadRecovery(s, e);
    e.posture = 0; e.stagger = overloadRecovery ? 0 : Math.max(e.stagger, 1);
    if (!overloadRecovery) e.rhythm = null;
    e.windup = 0; e.chargeTime = 0;
    cancelCoreIntercept(e);
    if (!/^(duelist|brute|pyromancer|hookwarden|boss)$/.test(e.kind)) e.stun = Math.max(e.stun, 1);
    e.attackCd = Math.max(e.attackCd, 0.8); e.shieldOpen = Math.max(e.shieldOpen, 1.6);
    event(s, 'posture-break', { enemyId: e.id, playerId: partyPlayers(s)[owner] ? owner : null,
      weapon: weapon || 'blade', x: e.x, y: e.y });
    openWeakpoint(s, e, owner, 'posture');
  }
  function lanternSource(s, target) {
    if (!target || target.hp <= 0 || target.kind === 'lamplighter' || target.kind === 'boss') return null;
    return s.enemies.find(function (lamp) {
      return lamp.kind === 'lamplighter' && lamp.hp > 0 && lamp.stun <= 0 && lamp.stagger <= 0 &&
        dist(lamp, target) <= 165 && lineClear(s, lamp, target, 3);
    }) || null;
  }
  function damageEnemy(s, e, amount, owner, weapon, quietHit, earnedCounter) {
    if (e.hp <= 0) return 0;
    if (e.kind === 'surveyor' && s.chapter && s.chapter.id === 'chapter3_4' && s.chapter.link === 2 &&
        s.chapter.linkLeft > 0 && partyPlayers(s)[owner] && isPlayerWeapon(weapon)) {
      amount += Math.max(1, Math.ceil(amount * 0.5));
    }
    if (e.trainReturner && !earnedCounter && e.stagger <= 0 && e.weakTime <= 0 && isPlayerWeapon(weapon)) {
      amount *= 0.5;
    }
    var source = !earnedCounter && lanternSource(s, e), original = amount;
    if (source) amount = Math.max(1, Math.ceil(amount * 0.5));
    if (source && amount < original) {
      var recentGuard = (s.combatEvents || []).find(function (q) { return q.type === 'lantern-guard' && q.enemyId === e.id && q.sourceId === source.id && q.time === s.time; });
      if (recentGuard) {
        recentGuard.amount += amount; recentGuard.reduced += original - amount;
        var freshGuard = s.events.find(function (q) { return q.id === recentGuard.id; });
        if (freshGuard) { freshGuard.amount = recentGuard.amount; freshGuard.reduced = recentGuard.reduced; }
      } else event(s, 'lantern-guard', { enemyId: e.id, sourceId: source.id, playerId: partyPlayers(s)[owner] ? owner : null,
        weapon: weapon || null, amount: amount, reduced: original - amount, x: e.x, y: e.y });
    }
    var furnaceHit = e.coreExposed && e.weakTime > 0 && partyPlayers(s)[owner] && isPlayerWeapon(weapon);
    var ventHit = e.ventOpenUntil > s.time && e.weakTime > 0 && partyPlayers(s)[owner] && isMeleeWeapon(weapon);
    if (furnaceHit) {
      delete e.coreExposed;
      e.weakTime = 0;
      amount = Math.min(e.hp, amount + Math.round(e.maxHp * 0.2));
      event(s, 'weakpoint-hit', { enemyId: e.id, playerId: owner, weapon: weapon, amount: amount,
        source: 'furnace-core', x: e.x, y: e.y });
    } else if (ventHit) {
      delete e.ventOpenUntil;
      e.weakTime = 0;
      amount += 2;
      event(s, 'weakpoint-hit', { enemyId: e.id, playerId: owner, weapon: weapon, amount: amount,
        source: 'counter', x: e.x, y: e.y });
    } else if (weapon !== undefined && !quietHit) hitFeedback(s, e, amount, owner, weapon);
    e.hp -= amount; e.flash = 0.12;
    advanceStoryBoss(s, e);
    if ((s.mode === 'random' || s.mode === 'chapter') && e.kind === 'boss' && !e.timber && !e.railGuard && e.hp > 0 && e.stage === 1 && e.hp <= e.maxHp * 0.5) {
      e.stage = 2; e.rhythm = null; e.chargeTime = 0; e.rushHitIds = []; e.stagger = 1.1; e.attackCd = 0.8; e.rhythmCycle = 0; delete e.pursuit;
      delete e.coreOpeningPending;
      if (e.coreExposed) { delete e.coreExposed; e.weakTime = 0; }
      clearCoreIntercept(e);
      if (e.trainReturner) {
        e.speed = 154;
        s.message = '归炉者开始砸地。拉开距离，或从冲击里闪过去。';
      } else {
        s.walls = s.walls.filter(function (w) {
          var boundary = w.x <= 28 || w.y <= 28 || w.x + w.w >= W - 28 || w.y + w.h >= H - 28;
          if (!boundary) burst(s, 'wood', w.x + w.w / 2, w.y + w.h / 2, '#bcaa8d', 6);
          return boundary;
        });
        s.message = '炉心暴走 · 石柱崩塌';
      }
      s.messageTime = 2;
      event(s, 'boss-phase', { enemyId: e.id, stage: 2, x: e.x, y: e.y });
    }
    if (e.hp <= 0) {
      if (e.storyBoss && isStory(s) && s.chapter.phase !== 'down' &&
          (s.chapter.phase !== 'choice' || s.chapter.id === 'chapter5_2')) {
        s.chapter.phase = 'down';
        s.message = e.name + '停住了。'; s.messageTime = 4;
        if (s.chapter.id === 'chapter3_4' && e.kind === 'surveyor' && s.chapter.clues.indexOf('worker-freed') < 0) {
          releaseInspectionWorker(s, 'offline', '检线官停机，钩索掉了下来。巡线工趁机脱身。');
        }
      }
      delete e.ai;
      s.stats.kills += 1;
      if (partyPlayers(s)[owner]) partyPlayers(s)[owner].kills += 1;
      burst(s, 'enemy-death', e.x, e.y, e.kind === 'boss' ? '#ffc477' : '#ec9c8d', 12);
      event(s, 'enemy-killed', { enemyId: e.id, kind: e.kind, playerId: owner || null });
      if (isTrainChapter(s) && e.trainReturner) {
        e.hp = 0; e.chargeTime = 0; e.rhythm = null;
        s.chapter.ending.stopped = true; s.chapter.ending.ventLeft = 0;
        s.message = '归炉者终于停了。陶铆：主芯我看着。回去点灯，让他们知道路通了。';
        s.messageTime = 6;
        event(s, 'chapter-boss-defeated', { enemyId: e.id, x: e.x, y: e.y });
      } else if (s.mode === 'chapter' && e.kind === 'boss') {
        s.chapter.bossDefeated = true;
        if (e.railGuard) {
          s.chapter.railPower = 0; s.chapter.railCooldown = 0;
          e.chargeTime = 0; e.rhythm = null;
        }
        s.message = e.railGuard ? '巡轨守卫停下了。过了东门就是救援车。' : '炉心守卫停止了暴走。备用火仍在燃烧，可以带它回营地。';
        s.messageTime = 5;
        event(s, 'chapter-boss-defeated', { enemyId: e.id, x: e.x, y: e.y });
      }
      if (s.mode === 'hunt' && e.huntTarget && e.id === s.hunt.targetId) {
        s.hunt.defeated = true; s.hunt.arrival = null; s.hunt.heardFrom = null;
        event(s, 'hunt-defeated', { enemyId: e.id, room: s.room.index, x: e.x, y: e.y });
      }
      if (s.rescue && e.id === s.rescue.eliteId) {
        s.rescue.eliteDown = true;
        s.message = '精英倒下了。拾起遗物，再把人带回营。'; s.messageTime = 4;
      }
      if (s.mode === 'random' || s.mode === 'chapter' || s.rescue) {
        if (e.kind === 'boss') { if (s.mode === 'random') s.exploration.bossDefeated = true; }
        else {
          if (s.mode === 'random' && !(s.exploration.dispatch && s.room.index === s.bossIndex)) s.exploration.kills += 1;
          if (e.elite && BUFFS[e.relicBuff]) {
            var available = Object.keys(BUFFS).filter(function (key) { return key !== e.relicBuff && s.runBuffs.indexOf(key) < 0; });
            var choices = s.runBuffs.indexOf(e.relicBuff) < 0 ? [e.relicBuff] : [];
            while (choices.length < 2 && available.length) choices.push(available.splice(Math.floor(random(s) * available.length), 1)[0]);
            choices.forEach(function (key, index) {
              var def = BUFFS[key], point = { id: 'drop-' + e.id + (index ? '-choice' : ''), kind: 'relic', buff: key, group: 'elite-' + e.id,
                x: clamp(e.x + (index ? 30 : -30), 66, W - 66), y: clamp(e.y, 66, H - 66), r: 18,
                label: def.label, description: def.description, active: true, used: false };
              // Place both alternatives in reachable space, including deaths beside cover.
              if (collides(s, point.x, point.y, point.r, null, true)) { point.x = e.x; point.y = e.y; }
              s.interactables.push(point);
            });
            if (choices.length) event(s, 'relic-dropped', { enemyId: e.id, buff: choices[0], x: e.x, y: e.y });
          }
          if (s.mode === 'random') awakenBoss(s);
        }
      }
    }
    // A real weapon hit directs one finite assist. Pet/environment damage does
    // not renew this command, so an idle player cannot sustain automatic combat.
    if (!earnedCounter && ['blade', 'spear', 'pistol', 'scatter'].indexOf(weapon) >= 0 && s.players[owner] && amount > 0 && e.hp > 0) queueFoxAssist(s, s.players[owner], e, false);
    return amount;
  }
  function clearPropCarrier(s, q) {
    Object.keys(s.players).forEach(function (key) { if (s.players[key].carry === q.id) s.players[key].carry = null; });
    q.carriedBy = null;
  }
  function destroyCrate(s, q) {
    if (q.destroyed) return;
    q.hp = 0; q.destroyed = true; clearPropCarrier(s, q);
    burst(s, 'wood', q.x, q.y, '#d6a971', 12);
    if (q.eventSeal) openStorehouse(s, true);
  }
  function explode(s, barrel, owner, source) {
    if (barrel.destroyed) return;
    barrel.destroyed = true; clearPropCarrier(s, barrel);
    s.stats.barrels += 1;
    particle(s, 'explosion', barrel.x, barrel.y, { r: 112, ttl: 0.48, life: 0.48, color: '#ffb256' });
    burst(s, 'spark', barrel.x, barrel.y, '#ffbd69', 22);
    event(s, 'explosion', { x: barrel.x, y: barrel.y });
    event(s, 'environment-hit', { enemyId: null, playerId: partyPlayers(s)[owner] ? owner : null,
      weapon: null, source: source || 'explosion', target: 'prop', propId: barrel.id, x: barrel.x, y: barrel.y });
    huntNoise(s, 3, barrel.x, barrel.y);
    s.enemies.forEach(function (e) {
      if (e.hp <= 0 || dist(e, barrel) >= 112 + e.r) return;
      var actual = damageEnemy(s, e, 8, owner, null);
      event(s, 'environment-hit', { enemyId: e.id, playerId: partyPlayers(s)[owner] ? owner : null,
        weapon: null, source: 'explosion', target: 'enemy', amount: actual, propId: barrel.id, x: e.x, y: e.y });
      if (e.huntTarget && e.hp > 0) { e.stagger = 1.2; e.rhythm = null; e.chargeTime = 0; e.attackCd = 1; }
    });
    s.props.forEach(function (p) {
      if (p.eventSeal && !p.destroyed && dist(p, barrel) < 112 + p.r) {
        p.hp -= 8; if (p.hp <= 0) destroyCrate(s, p);
      }
      if (p !== barrel && p.kind === 'barrel' && !p.destroyed && dist(p, barrel) < 110) {
        p.lit = true; p.fuse = p.fuse > 0 ? Math.min(p.fuse, 0.15) : 0.15;
        p.thrower = partyPlayers(s)[owner] ? owner : null;
      }
    });
    // The blast consumes hostile projectiles as a useful emergency tool.
    s.bullets.forEach(function (b) { if (!b.friendly && dist(b, barrel) < 115) b.dead = true; });
  }
  function echoSpotClear(s, p, point) {
    return !collides(s, point.x, point.y, ECHO_RADIUS, p.id, false) &&
      !s.enemies.some(function (e) { return e.hp > 0 && dist(e, point) < e.r + ECHO_RADIUS; });
  }
  function echoTrace(s, p, angle, distance) {
    distance = clamp(distance, 52, 320);
    var dx = Math.cos(angle), dy = Math.sin(angle), lamp = null, foe = null, contact = null;
    for (var at = p.r + 7; at <= distance; at = Math.min(at + 4, distance)) {
      var point = { x: p.x + dx * at, y: p.y + dy * at };
      if (collides(s, point.x, point.y, 4, p.id, false)) break;
      foe = s.enemies.find(function (e) { return e.hp > 0 && dist(e, point) < e.r + 4; }) || null;
      if (foe) { contact = point; break; }
      if (at >= p.r + ECHO_RADIUS + 2 && echoSpotClear(s, p, point)) lamp = point;
      if (at === distance) break;
    }
    // At point-blank range there may be no room in front of the gun. Drop the
    // lamp beside its owner if a nearby point is clear and actually reachable.
    if (!lamp) {
      var near = p.r + ECHO_RADIUS + 6;
      [Math.PI / 3, -Math.PI / 3, Math.PI / 2, -Math.PI / 2, Math.PI].some(function (offset) {
        var x = p.x + Math.cos(angle + offset) * near, y = p.y + Math.sin(angle + offset) * near;
        var q = { x: x, y: y };
        if (!echoSpotClear(s, p, q) || !meleeLineClear(s, p, q, 4)) return false;
        lamp = q;
        return true;
      });
    }
    return { lamp: lamp, foe: foe, contact: contact };
  }
  function sameEchoLamp(s, p, point) {
    return s.decoys.find(function (d) {
      return d.kind === 'echo-lamp' && d.playerId === p.id && d.ttl > 0 && dist(d, point) <= ECHO_SAME_SPOT;
    });
  }
  function echoShot(s, p, aimX, aimY) {
    var trace = echoTrace(s, p, p.facing, len(aimX - p.x, aimY - p.y)), foe = trace.foe, lamp = trace.lamp;
    if (foe) {
      var blocked = foe.kind === 'shield' && foe.stun <= 0 && foe.shieldOpen <= 0 && facingEnemy(foe, p);
      if (!blocked) damageEnemy(s, foe, s.runUpgrades.tempered ? 2 : 1, p.id, 'echo');
      burst(s, 'spark', trace.contact.x, trace.contact.y, '#8cdaff', 4);
    }
    // Finish a baited enemy's current attack at the original lamp. Holding
    // fire near it neither moves it nor extends its lifetime.
    if (!lamp || sameEchoLamp(s, p, lamp)) return;
    s.decoys = s.decoys.filter(function (d) { return d.kind !== 'echo-lamp' || d.playerId !== p.id; });
    s.decoys.push({ id: id(s, 'decoy-'), kind: 'echo-lamp', playerId: p.id, x: lamp.x, y: lamp.y, r: ECHO_RADIUS, ttl: ECHO_LIFE });
    if (s.decoys.length > 4) s.decoys.shift();
    event(s, 'echo-lamp', { playerId: p.id, weapon: 'echo', x: lamp.x, y: lamp.y });
  }
  function ventWindup(s, e) {
    if (!/^(charger|brute|boss|grandfurnace|pulseling)$/.test(e.kind) || e.timber || s.practice ||
        e.ventReadyAt > s.time || e.weakTime > 0 || e.coreOpeningPending || e.coreExposed || e.trainReturner) return false;
    var rhythm = e.rhythm;
    if (rhythm && (rhythm.phase !== 'windup' || rhythm.opening || e.railGuard && rhythm.type === 'rush')) return false;
    var time = rhythm ? rhythm.remaining : e.windup;
    return time > 0 && time <= VENT_WINDOW;
  }
  function ventTargets(s, p, angle) {
    return s.enemies.filter(function (e) {
      return e.hp > 0 && dist(p, e) <= VENT_REACH + e.r &&
        (angle === null || Math.abs(angleDelta(Math.atan2(e.y - p.y, e.x - p.x), angle)) <= VENT_ARC) && meleeLineClear(s, p, e, 4);
    });
  }
  function ventTarget(s, p, targets) {
    return targets.filter(function (e) { return ventWindup(s, e); })
      .sort(function (a, b) { return dist(p, a) - dist(p, b); })[0];
  }
  function ventShot(s, p) {
    event(s, 'vent-shot', { playerId: p.id, weapon: 'vent', x: p.x, y: p.y, angle: p.facing });
    var targets = ventTargets(s, p, p.facing), exposed = ventTarget(s, p, targets);
    if (exposed) {
      exposed.rhythm = null; exposed.windup = 0; exposed.chargeTime = 0; exposed.attack = '';
      exposed.stagger = Math.max(exposed.stagger, 0.65); exposed.stun = Math.max(exposed.stun, 0.65);
      exposed.attackCd = Math.max(exposed.attackCd, 1.2);
      exposed.ventReadyAt = s.time + 4.5;
      openWeakpoint(s, exposed, p.id, 'counter', 1.6);
      exposed.ventOpenUntil = s.time + 1.6;
      burst(s, 'spark', exposed.x, exposed.y, '#eec69a', 7);
      event(s, 'vent-break', { playerId: p.id, enemyId: exposed.id, weapon: 'vent', x: exposed.x, y: exposed.y });
    }
    var amount = s.runUpgrades.tempered ? 3 : 2;
    targets.forEach(function (e) {
      if (e.kind !== 'shield' || e.shieldOpen > 0 || e.stun > 0 || !facingEnemy(e, p)) damageEnemy(s, e, amount, p.id, 'vent');
    });
  }
  function shoot(s, p, aimX, aimY) {
    // A precision defence offers either a sword counter or a ranged follow-up.
    // Firing a gun spends that choice; it never teleports the gunner into a slash.
    p.counterTime = 0; p.counterEnemy = null; p.counterKind = '';
    if (p.weapon === 'echo' || p.weapon === 'vent') {
      if (p.weapon === 'echo') { echoShot(s, p, aimX, aimY); p.fireCd = 0.72; }
      else { ventShot(s, p); p.fireCd = 1.05; }
      event(s, 'shoot', { playerId: p.id, weapon: p.weapon, x: p.x, y: p.y });
      huntNoise(s, 2, p.x, p.y);
      return;
    }
    var scatter = p.weapon === 'scatter', n = scatter ? 5 : 1, volley = id(s, 'volley-');
    var pursuit = p.dashTime > 0 && activeStyles(s).indexOf('pursuit') >= 0;
    for (var i = 0; i < n; i += 1) {
      var a = p.facing + (scatter ? (i - 2) * 0.115 : 0);
      s.bullets.push({ id: id(s, 'bullet-'), x: p.x + Math.cos(a) * 23,
        y: p.y + Math.sin(a) * 23, r: scatter ? 4 : 4.5,
        vx: Math.cos(a) * (scatter ? 550 : 650), vy: Math.sin(a) * (scatter ? 550 : 650),
        friendly: true, owner: p.id, damage: 1 + ((s.runUpgrades.tempered ? 1 : 0) + (pursuit ? 1 : 0)) * (i === (scatter ? 2 : 0) ? 1 : 0), ttl: scatter ? 0.65 : 1.3,
        weapon: scatter ? 'scatter' : 'pistol', volleyId: volley, originX: p.x, originY: p.y,
        color: s.runBuffs.indexOf('pierce') >= 0 ? '#d8bcff' : scatter ? '#ffe6a0' : '#c4fff0',
        hitsLeft: s.runBuffs.indexOf('pierce') >= 0 ? 2 : 1, hitIds: [], dead: false });
    }
    p.fireCd = scatter ? 0.54 : 0.205;
    event(s, 'shoot', { playerId: p.id, weapon: p.weapon, x: p.x, y: p.y });
    if (pursuit) event(s, 'style-trigger', { style: 'pursuit', playerId: p.id, enemyId: null, x: p.x, y: p.y });
    huntNoise(s, 2, p.x, p.y);
  }
  function hostileBullet(s, e, a, speed, radius) {
    speed *= s.difficulty === 2 ? 1.1 : 1;
    s.bullets.push({ id: id(s, 'bullet-'), x: e.x + Math.cos(a) * (e.r + 9),
      y: e.y + Math.sin(a) * (e.r + 9), r: radius || 6,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      friendly: false, owner: e.id, damage: 1, ttl: 4.2, color: '#ff927e', dead: false,
      weapon: null, volleyId: null, originX: e.x, originY: e.y });
  }
  function lineClear(s, a, b, radius) {
    var d = dist(a, b), n = Math.max(1, Math.ceil(d / 20));
    for (var i = 1; i < n; i += 1) {
      if (collides(s, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n,
        radius || 4, null, true)) return false;
    }
    return true;
  }
  function meleeLineClear(s, a, b, radius) {
    if (!lineClear(s, a, b, radius)) return false;
    var n = Math.max(1, Math.ceil(dist(a, b) / 8));
    for (var i = 1; i < n; i += 1) {
      var x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
      if (s.props.some(function (q) { return solidProp(q) && q.id !== b.id && q.carriedBy !== a.id && !q.thrown &&
        len(q.x - x, q.y - y) < q.r + (radius || 4); })) return false;
    }
    return true;
  }
  function waypoint(s, e, target) {
    if (lineClear(s, e, target, e.r + 2)) return target;
    // A tiny grid search keeps melee guards from becoming stuck behind room pillars.
    var size = 40, cols = 24, rows = 15;
    var sx = clamp(Math.floor(e.x / size), 1, cols - 2), sy = clamp(Math.floor(e.y / size), 1, rows - 2);
    var tx = clamp(Math.floor(target.x / size), 1, cols - 2), ty = clamp(Math.floor(target.y / size), 1, rows - 2);
    var start = sy * cols + sx, end = ty * cols + tx, queue = [start], seen = {};
    var closest = start, closestDistance = Infinity;
    seen[start] = -1;
    for (var head = 0; head < queue.length && head < 360; head += 1) {
      var cur = queue[head];
      var score = len(cur % cols * size + 20 - target.x, Math.floor(cur / cols) * size + 20 - target.y);
      if (score < closestDistance) { closestDistance = score; closest = cur; }
      if (cur === end) break;
      var cx = cur % cols, cy = Math.floor(cur / cols);
      var neighbors = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
      for (var k = 0; k < neighbors.length; k += 1) {
        var nx = neighbors[k][0], ny = neighbors[k][1], key = ny * cols + nx;
        if (nx < 1 || nx >= cols - 1 || ny < 1 || ny >= rows - 1 || seen[key] !== undefined) continue;
        if (collides(s, nx * size + 20, ny * size + 20, e.r + 1, null, true)) continue;
        seen[key] = cur; queue.push(key);
      }
    }
    // A large guard cannot occupy the 60px boundary cells. Follow the nearest
    // reachable cell instead of abandoning navigation for a blocked direct line.
    var current = seen[end] === undefined ? closest : end, prev = seen[current];
    if (current === start) return e;
    while (prev !== start && prev !== -1) { current = prev; prev = seen[current]; }
    return { x: current % cols * size + 20, y: Math.floor(current / cols) * size + 20 };
  }
  function angleDelta(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); }
  function facingEnemy(p, e) { return Math.cos(Math.atan2(e.y - p.y, e.x - p.x) - p.facing) > 0.25; }
  function strikeContains(s, e, r, point) {
    var distance = dist(e, point);
    return distance <= r.range + point.r &&
      (r.arc >= TAU - 0.01 || Math.abs(angleDelta(Math.atan2(point.y - e.y, point.x - e.x), r.angle)) <= r.arc / 2 + 0.08) &&
      lineClear(s, e, point, 3);
  }
  function friendlyWaveClear(s, a, b) {
    // Ground shocks share the existing warning footprint. Fine wall/door
    // sampling prevents a thin divider from leaking damage to another guard;
    // portable props behave as they do for the same shock against players.
    var count = Math.max(1, Math.ceil(dist(a, b) / 4));
    for (var i = 1; i <= count; i += 1) {
      if (collides(s, a.x + (b.x - a.x) * i / count, a.y + (b.y - a.y) * i / count, 3, a.id, true)) return false;
    }
    return true;
  }
  function noticesDecoy(e, d) {
    return d.ttl > 0 && (d.kind !== 'echo-lamp' || !e.railGuard && !e.trainReturner &&
      (e.storyRole === 'seek' || /^(echoguard|mistwarden|charger|brute|boss)$/.test(e.kind) ||
       (e.kind === 'chaser' || e.storyRole === 'lost') && dist(e, d) <= 195));
  }
  function impactBarrels(s, hit, lamp) {
    s.props.filter(function (q) {
      return q.kind === 'barrel' && hookableProp(q) && (q.hookTrapUntil > s.time || lamp && dist(q, lamp) < 75) && hit(q);
    }).forEach(function (q) { explode(s, q, null, 'quake'); });
  }
  function faceGuardThreat(s, p) {
    // The cue identifies the attack to answer. Mouse position should not silently
    // turn a correctly timed guard away from that close, unobstructed strike.
    var threats = s.enemies.filter(function (e) {
      return e.hp > 0 && e.rhythm && e.rhythm.type === 'combo' && e.rhythm.phase === 'windup' &&
        strikeContains(s, e, e.rhythm, p);
    }).sort(function (a, b) { return a.rhythm.remaining - b.rhythm.remaining || dist(a, p) - dist(b, p); });
    if (threats.length) p.facing = Math.atan2(threats[0].y - p.y, threats[0].x - p.x);
    else {
      var ball = s.bullets.filter(function (b) {
        return !b.friendly && (b.fireball || b.hook) && !b.dead && dist(p, b) < 145 &&
          (p.x - b.x) * b.vx + (p.y - b.y) * b.vy > 0;
      }).sort(function (a, b) { return dist(p, a) - dist(p, b); })[0];
      if (ball) p.facing = Math.atan2(ball.y - p.y, ball.x - p.x);
    }
  }
  function grantCounter(s, p, e, kind, noPracticeHeal) {
    p.counterTime = 1.25; p.counterEnemy = e.id; p.counterKind = kind;
    p.guardWindow = 0; p.dashWindow = 0; p.guardStrain = 0; p.guardLoad = 0;
    p.guardCd = Math.min(p.guardCd, 0.12);
    if (kind === 'parry') p.parryChain = Math.min(2, (p.parryChain || 0) + 1);
    if (kind !== 'parry' && s.runBuffs.indexOf('decoy') >= 0) {
      var phantom = activeStyles(s).indexOf('phantom') >= 0;
      s.decoys.push({ id: id(s, 'decoy-'), playerId: p.id, x: p.dashOriginX, y: p.dashOriginY, r: 14, ttl: phantom ? 5 : 3 });
      if (s.decoys.length > 4) s.decoys.shift();
      event(s, 'decoy', { playerId: p.id, x: p.dashOriginX, y: p.dashOriginY });
      if (phantom) event(s, 'style-trigger', { style: 'phantom', playerId: p.id, enemyId: e.id, x: p.dashOriginX, y: p.dashOriginY });
    }
    if (s.practice) {
      if (kind === 'parry') s.practiceParries = (s.practiceParries || 0) + 1;
      if (!noPracticeHeal) p.hp = Math.min(p.maxHp, p.hp + 1);
    }
    e.posture = Math.min(e.maxPosture, e.posture + (kind === 'mikiri' ? 2 : 1));
    var firstShock = kind === 'dodge' && isChapterCoreQuake(s, e, e.rhythm) &&
      e.rhythm.phase === 'active' && e.rhythm.beat === 1;
    // A dodge earns the usual counter. Only landing a follow-up can stop the
    // next shock; one player's dodge never silently cancels the other cue.
    var openingRush = kind === 'dodge' && e.rhythm &&
      (e.rhythm.opening === true || e.railGuard && e.rhythm.type === 'rush');
    if (!firstShock && !openingRush) {
      if (e.posture >= e.maxPosture) {
        breakPosture(s, e, p.id, p.weapon); e.stagger = Math.max(e.stagger, 1.15);
      } else if (kind !== 'parry') { e.stagger = 0.65; e.rhythm = null; }
    }
    openWeakpoint(s, e, p.id, kind);
    var type = kind === 'parry' ? 'perfect-parry' : kind === 'mikiri' ? 'mikiri' : 'perfect-dodge';
    event(s, type, { playerId: p.id, enemyId: e.id, x: p.x, y: p.y });
    particle(s, 'counter', p.x, p.y, { r: 45, ttl: 0.3, life: 0.3, color: '#bfffee' });
  }
  function breachWallInReach(s, e) {
    if (isRouteChapter(s)) {
      if (s.room.index !== 5 || s.chapter.wallBreached || !e.routeBreaker || e.kind !== 'brute' || !e.elite || e.hp <= 0) return null;
      var cracked = s.walls.find(function (w) { return w.id === 'route-breach-wall' && w.routeWall; });
      if (!cracked) return null;
      var contact = { x: clamp(e.x, cracked.x, cracked.x + cracked.w), y: clamp(e.y, cracked.y, cracked.y + cracked.h) };
      var gap = dist(e, contact), samples = Math.max(1, Math.ceil(gap / 4));
      if (gap > 180) return null;
      for (var n = 0; n <= samples; n += 1) {
        var probe = { x: e.x + (contact.x - e.x) * n / samples, y: e.y + (contact.y - e.y) * n / samples, r: 2 };
        if (s.walls.some(function (w) { return w !== cracked && circleRect(probe, w); }) ||
            s.doors.some(function (door) { return door.locked && circleRect(probe, door); }) ||
            s.props.some(function (q) { return solidProp(q) && dist(probe, q) < q.r + probe.r; })) return null;
      }
      return cracked;
    }
    var state = s.roomEvent;
    if (s.mode !== 'random' || !state || state.kind !== 'breach' || state.stage !== 'ready' ||
        state.guardianId !== e.id || e.kind !== 'brute' || !e.elite || e.hp <= 0) return null;
    var wall = s.walls.find(function (w) { return w.id === state.wallId && w.breachWall; });
    // Never let a malformed marker remove a room boundary or another wall.
    if (!wall || wall.x <= 28 || wall.y <= 28 || wall.x + wall.w >= W - 28 || wall.y + wall.h >= H - 28) return null;
    var target = { x: clamp(e.x, wall.x, wall.x + wall.w), y: clamp(e.y, wall.y, wall.y + wall.h) };
    var distance = dist(e, target);
    if (distance > 180) return null;
    var count = Math.max(1, Math.ceil(distance / 4));
    for (var i = 0; i <= count; i += 1) {
      var point = { x: e.x + (target.x - e.x) * i / count, y: e.y + (target.y - e.y) * i / count, r: 2 };
      if (s.walls.some(function (w) { return w !== wall && circleRect(point, w); }) ||
          s.doors.some(function (door) { return door.locked && circleRect(point, door); }) ||
          s.props.some(function (q) { return solidProp(q) && dist(point, q) < q.r + point.r; })) return null;
    }
    return wall;
  }
  function breachFromQuake(s, e) {
    var wall = breachWallInReach(s, e);
    if (!wall) return;
    if (isRouteChapter(s)) { breakRouteWall(s, e); return; }
    s.walls = s.walls.filter(function (candidate) { return candidate !== wall; });
    s.roomEvent.stage = 'complete';
    s.interactables.forEach(function (q) { if (q.kind === 'breach-cache' && !q.used) q.active = true; });
    var x = wall.x + wall.w / 2, y = wall.y + wall.h / 2;
    burst(s, 'wood', x, y, '#c7aa79', 15);
    event(s, 'wall-breached', { kind: 'breach', room: s.room.index, enemyId: e.id, wallId: wall.id, x: x, y: y });
    s.message = '裂墙被重砸震开 · 藏室补给已经露出'; s.messageTime = 3;
  }
  function resolveRhythm(s, e, r) {
    event(s, 'rhythm-beat', { attack: r.type, beat: r.beat, beats: r.beats, enemyId: e.id, x: e.x, y: e.y });
    if (r.type === 'hook') {
      hostileBullet(s, e, r.angle, 360, 8);
      var hook = s.bullets[s.bullets.length - 1];
      hook.hook = true; hook.reflectable = true; hook.color = '#edc48a';
      hook.ttl = Math.max(0.1, (r.range - e.r - 9) / len(hook.vx, hook.vy));
      if (r.targetId) s.decoys = s.decoys.filter(function (d) { return d.id !== r.targetId; });
      return;
    }
    if (r.type === 'fireball') {
      particle(s, 'counter', e.x + Math.cos(r.angle) * (e.r + 9), e.y + Math.sin(r.angle) * (e.r + 9),
        { r: 24, ttl: 0.24, life: 0.24, color: '#ffd189' });
      hostileBullet(s, e, r.angle, 205, 12);
      var ball = s.bullets[s.bullets.length - 1];
      ball.fireball = true; ball.kind = 'fireball'; ball.reflectable = true; ball.color = '#ffd189'; ball.damage = 1;
      return;
    }
    if (!r.opening) particle(s, r.type === 'quake' ? 'shockwave' : 'slash', e.x, e.y,
      { r: r.range, angle: r.angle, arc: r.arc, ttl: 0.24, life: 0.24, color: '#ffd28f' });
    if (r.type === 'rush') {
      e.chargeX = Math.cos(r.angle); e.chargeY = Math.sin(r.angle); e.chargeTime = 0.85; e.rushHitIds = [];
      return;
    }
    var lamp = s.decoys.find(function (d) { return d.id === r.targetId && d.kind === 'echo-lamp'; });
    if (r.targetId) s.decoys = s.decoys.filter(function (d) { return d.id !== r.targetId; });
    aliveCombatants(s).forEach(function (p) {
      var currentHit = strikeContains(s, e, r, p);
      var origin = { x: p.dashOriginX, y: p.dashOriginY, r: p.r };
      var crossed = p.dashWindow > 0 && strikeContains(s, e, r, origin);
      if (!currentHit && !crossed) return;
      // Arrival protection is never converted into an earned perfect action.
      if (p.invuln > 0.3) return;
      if (r.type === 'combo' && p.guardWindow > 0 && p.guarding && facingEnemy(p, e)) {
        var rangedParry = p.activeSlot === 'ranged';
        if (rangedParry && !guardBlock(s, p, e, 1, 'combo', true)) return;
        if (!p.downed) grantCounter(s, p, e, 'parry', rangedParry); return;
      }
      if (p.dashWindow > 0) {
        var toward = Math.cos(Math.atan2(e.y - p.dashOriginY, e.x - p.dashOriginX) - Math.atan2(p.dashY, p.dashX)) > 0.55;
        if (r.type === 'thrust' && toward) { grantCounter(s, p, e, 'mikiri'); return; }
        if (r.type !== 'thrust') { grantCounter(s, p, e, 'dodge'); return; }
      }
      if (!currentHit) return;
      if (r.type === 'combo' && p.guarding && facingEnemy(p, e) && p.guardCd < 0.5) {
        p.guardLoad += 1;
        if (p.guardLoad < 3) {
          guardBlock(s, p, e, 1, 'combo', false); return;
        }
      }
      if (p.guarding) {
        p.guarding = false; p.guardWindow = 0; p.guardCd = 0.7; p.guardLoad = 0;
        event(s, 'guard-break', { playerId: p.id, enemyId: e.id, x: p.x, y: p.y });
      }
      var heavyShock = !s.practice && r.type === 'quake' && !(isChapterCoreQuake(s, e, r) && r.beat === 1);
      damagePlayer(s, p, heavyShock ? 2 : 1, r.type);
    });
    if (!s.practice && s.status === 'playing' && r.type === 'quake') {
      // Resolve every exposure against one pre-impact view of the cover. An
      // earlier victim can trigger a Boss phase change that removes pillars.
      var friendlyVictims = s.enemies.filter(function (other) {
        return other !== e && other.hp > 0 && strikeContains(s, e, r, other) && friendlyWaveClear(s, e, other);
      });
      friendlyVictims.forEach(function (other) {
        if (other.hp <= 0) return;
        var actual = damageEnemy(s, other, 4, null, null);
        event(s, 'environment-hit', { enemyId: other.id, playerId: null, weapon: null, source: 'quake',
          target: 'enemy', amount: actual, x: other.x, y: other.y });
      });
      impactBarrels(s, function (q) { return strikeContains(s, e, r, q) && friendlyWaveClear(s, e, q); }, lamp);
    }
    // Resolve the actual blow against the original cover first. Someone behind
    // the wall cannot be hurt by the same quake that reveals the new opening.
    if (r.type === 'quake') breachFromQuake(s, e);
  }
  function rhythmWindup(s, e, type, beat, beats, target, opening) {
    var duration = opening ? 1.9 : type === 'combo' ? beat === 1 ? 0.88 : 0.5 : type === 'thrust' || type === 'hook' ? 1.05 : type === 'quake' ? 1.3 : 1.1;
    if (e.timber && type === 'hook') duration = 1.15;
    if (type === 'quake' && beat === 2 && isChapterCoreGuard(s, e)) duration = 1.55;
    if (s.mode === 'random' && e.kind === 'boss' && e.stage === 2 && type === 'quake' && beat === 2) duration = 1.05;
    e.rhythm = { type: type, phase: 'windup', remaining: duration, duration: duration,
      beat: beat, beats: beats, angle: Math.atan2(target.y - e.y, target.x - e.x), targetId: target.id,
      range: type === 'combo' ? 145 : type === 'thrust' ? 245 : type === 'hook' ? 430 : type === 'quake' ? 450 : type === 'rush' || type === 'fireball' ? 560 : 235,
      arc: type === 'combo' ? Math.PI * 0.85 : type === 'thrust' || type === 'rush' ? 0.34 : type === 'hook' ? 0.18 : type === 'fireball' ? 0.14 : type === 'quake' ? TAU : Math.PI * 1.65 };
    if (isChapterCoreQuake(s, e, e.rhythm)) e.rhythm.range = beat === 1 ? 210 : 395;
    if (e.trainReturner && type === 'quake') e.rhythm.range = 285;
    if (opening) { e.rhythm.opening = true; e.rhythm.range = dist(e, target); }
    e.facing = e.rhythm.angle; e.attack = type; e.windup = 0;
    event(s, 'rhythm-windup', { attack: type, beat: beat, beats: beats, duration: duration, enemyId: e.id, x: e.x, y: e.y });
  }
  function rushMove(s, e, distance, ordinary) {
    var count = Math.max(1, Math.ceil(distance / 9)), stopped = false;
    var canBreakPillar = !ordinary && isChapterCoreGuard(s, e) && s.room.index === 4 && e.stage === 1;
    e.rushHitIds = e.rushHitIds || [];
    for (var i = 0; i < count; i += 1) {
      var dx = e.chargeX * distance / count, dy = e.chargeY * distance / count;
      if (trainCartHere(s) && s.chapter.started && !s.chapter.unloaded &&
          circleRect({ x: e.x + dx, y: e.y + dy, r: e.r }, trainCartBody(s.chapter.cart))) {
        damageTrainCart(s, 2, 'charge'); return true;
      }
      // Only a prop on the actual forward path can be crushed; a nearby box
      // behind a wall or behind the beast cannot be hit by a proximity check.
      var wall = collides(s, e.x + dx, e.y + dy, e.r, e.id, true);
      if (wall && canBreakPillar) {
        var next = { x: e.x + dx, y: e.y + dy, r: e.r };
        var pillar = s.walls.find(function (w) { return w.corePillar && circleRect(next, w); });
        if (pillar) {
          s.walls = s.walls.filter(function (w) { return w !== pillar; });
          burst(s, 'wood', pillar.x + pillar.w / 2, pillar.y + pillar.h / 2, '#d4b484', 16);
          return pillar.id;
        }
      }
      if (wall && isRouteChapter(s) && e.routeBreaker) {
        var impact = { x: e.x + dx, y: e.y + dy, r: e.r };
        if (s.walls.some(function (w) { return w.id === 'route-breach-wall' && w.routeWall && circleRect(impact, w); }) && breakRouteWall(s, e)) return true;
      }
      var block = !wall && s.props.find(function (q) {
        return solidProp(q) && !q.thrown && len(q.x - e.x - dx, q.y - e.y - dy) < q.r + e.r - 1;
      });
      if (block) {
        event(s, 'environment-hit', { enemyId: null, playerId: null, weapon: null, source: 'rush',
          target: 'prop', propId: block.id, x: block.x, y: block.y });
        if (block.kind === 'barrel') explode(s, block, null, 'rush');
        else if (ordinary) { block.hp -= 3; if (block.hp <= 0) destroyCrate(s, block); }
        else destroyCrate(s, block);
        stopped = true; break;
      }
      var beforeX = e.x, beforeY = e.y;
      move(s, e, dx, dy, false);
      if (!s.practice && s.status === 'playing') s.enemies.forEach(function (other) {
        if (other === e || other.hp <= 0 || e.rushHitIds.indexOf(other.id) >= 0 ||
            dist(e, other) >= e.r + other.r + 3 || !foxSight(s, e, other, 3)) return;
        e.rushHitIds.push(other.id);
        var actual = damageEnemy(s, other, ordinary ? 2 : 3, null, null);
        var push = ordinary ? 30 : 70;
        move(s, other, e.chargeX * push, e.chargeY * push, false);
        other.stun = Math.max(other.stun, ordinary ? 0.25 : 0.6);
        event(s, 'environment-hit', { enemyId: other.id, playerId: null, weapon: null, source: 'rush',
          target: 'enemy', amount: actual, x: other.x, y: other.y });
      });
      if (len(e.x - beforeX, e.y - beforeY) < distance / count * 0.45) { stopped = true; break; }
      if (e.chargeTime <= 0 || e.hp <= 0) break;
    }
    return stopped;
  }
  function bossPursuit(s, e, target, dt, coreGuard) {
    if (s.practice || e.kind !== 'boss' || e.timber || (s.mode !== 'chapter' && s.mode !== 'random') || dt <= 0) return null;
    var realTarget = target && s.players[target.id] === target && target.hp > 0 && !target.downed;
    var pressure = e.pursuit, distance = realTarget ? dist(e, target) : 0;
    var trackDistance = coreGuard ? 205 : 280, readyTime = coreGuard ? 0.6 : 1.6;
    // The chapter guard keeps pursuing around cover. It still needs a clear
    // line to commit an actual attack.
    var canTrack = realTarget && (coreGuard || foxSight(s, e, target, 3));
    if (!pressure && canTrack && distance > trackDistance) {
      pressure = e.pursuit = { time: 0, cooldown: 0, targetId: target.id };
    }
    if (!pressure) return null;
    pressure.cooldown = Math.max(0, pressure.cooldown - dt);
    if (!realTarget) { pressure.time = 0; pressure.targetId = null; return pressure; }
    if (pressure.targetId !== target.id || !canTrack) pressure.time = 0;
    pressure.targetId = target.id;
    if (!canTrack) return pressure;
    if (distance > trackDistance) pressure.time = Math.min(readyTime, pressure.time + dt);
    else if (pressure.time < readyTime) pressure.time = 0;
    return pressure;
  }
  function clearCoreIntercept(e) {
    delete e.intercept;
    delete e.coreInterceptRead;
  }
  function cancelCoreIntercept(e) {
    if (!e.intercept) return;
    delete e.intercept;
    if (e.coreInterceptRead) e.coreInterceptRead.time = 0;
  }
  function observeCoreRoute(s, e, target, dt) {
    if (dt <= 0) return null;
    var read = e.coreInterceptRead;
    if (read) read.cooldown = Math.max(0, read.cooldown - dt);
    if (e.intercept) return null;

    // Observe actual movement after collision, rather than keys or aim. A
    // stopped player, a dash or a brief turn cannot trigger a cutoff.
    var realTarget = target && s.players[target.id] === target && target.hp > 0 && !target.downed;
    var speed = realTarget ? len(target.vx, target.vy) : 0;
    var distance = realTarget ? dist(e, target) : 0;
    var sideways = speed > 0 && distance > 0 &&
      Math.abs((target.x - e.x) * target.vx + (target.y - e.y) * target.vy) / (speed * distance) < 0.66;
    if (e.stagger > 0 || e.weakTime > 0 || !realTarget || speed < 115 || target.dashTime > 0 ||
        distance < 145 || distance > 430 || !sideways) {
      if (read) read.time = 0;
      return null;
    }

    var dx = target.vx / speed, dy = target.vy / speed;
    if (!read) read = e.coreInterceptRead = { time: 0, dx: dx, dy: dy, cooldown: 0, targetId: target.id };
    if (read.targetId !== target.id || read.dx * dx + read.dy * dy < 0.82 || read.time === 0) {
      read.time = 0; read.dx = dx; read.dy = dy; read.targetId = target.id;
    }
    read.time = Math.min(0.65, read.time + dt);
    return read.time >= 0.48 && read.cooldown <= 0 ? read : null;
  }
  function planCoreIntercept(s, e, target, route) {
    // Look along the lane the player has actually been using, only as far as
    // they could move without hitting a wall. Take a shorter, inside line.
    var aim = null;
    for (var lead = 12; lead <= 204; lead += 12) {
      var point = { x: target.x + route.dx * lead, y: target.y + route.dy * lead };
      if (collides(s, point.x, point.y, target.r, target.id, false)) break;
      if (lead >= 132) aim = point;
    }
    if (!aim) return false;

    var side = (W / 2 - aim.x) * -route.dy + (H / 2 - aim.y) * route.dx < 0 ? -1 : 1;
    var offsets = [90, 115, 145], goal = null;
    for (var i = 0; i < offsets.length; i += 1) {
      var x = aim.x - route.dy * side * offsets[i], y = aim.y + route.dx * side * offsets[i];
      var landing = { x: x, y: y };
      var distance = dist(e, landing);
      if (distance < 30 || distance > 235 || collides(s, x, y, e.r + 2, e.id, false) ||
          !foxSight(s, e, landing, e.r + 2) || !foxSight(s, landing, aim, 3)) continue;
      if (!goal || distance < dist(e, goal)) goal = landing;
    }
    if (!goal) return false;

    e.intercept = { x: goal.x, y: goal.y, aimX: aim.x, aimY: aim.y, remaining: 1.2, targetId: target.id };
    e.facing = Math.atan2(goal.y - e.y, goal.x - e.x);
    route.time = 0; route.cooldown = 6;
    if (e.pursuit) e.pursuit.time = 0;
    return true;
  }
  function advanceCoreIntercept(s, e, dt) {
    if (dt <= 0) return true;
    var plan = e.intercept, target = s.players[plan.targetId];
    plan.remaining = Math.max(0, plan.remaining - dt);
    if (!target || target.downed || target.hp <= 0 || plan.remaining <= 0 ||
        collides(s, plan.x, plan.y, e.r, e.id, false)) {
      delete e.intercept;
      return false;
    }

    var gap = dist(e, plan);
    if (gap <= 3) {
      delete e.intercept;
      // Once the guard commits, reversing can bait the complete whiff.
      rhythmWindup(s, e, 'sweep', 1, 1, { x: plan.aimX, y: plan.aimY, id: plan.targetId });
      e.rhythm.arc = Math.PI * 1.2;
      return true;
    }
    var step = Math.min(gap, 260 * dt);
    move(s, e, (plan.x - e.x) * step / gap, (plan.y - e.y) * step / gap, false);
    if (dist(e, plan) < gap - 0.001) return true;
    delete e.intercept;
    return false;
  }
  function updateRhythm(s, e, target, dt) {
    var coreGuard = isChapterCoreGuard(s, e), railGuard = e.railGuard === true;
    if (e.coreOpeningPending) {
      if (dt <= 0) return true;
      e.attackCd = Math.max(0, e.attackCd - dt);
      if (e.attackCd > 0) return true;
      delete e.coreOpeningPending;
      var pillar = s.walls.find(function (w) { return w.id === 'core-pillar-west'; });
      if (pillar) {
        rhythmWindup(s, e, 'rush', 1, 1, { x: pillar.x + pillar.w, y: pillar.y + pillar.h / 2, id: target.id }, true);
        return true;
      }
    }
    // An earned counter can interrupt a charge before this enemy update. Keep
    // a cancelled Boss lane from retaining its movement or its charge pose.
    if (dt > 0 && !s.practice && e.kind === 'boss' && (s.mode === 'chapter' || s.mode === 'random') &&
        e.chargeTime > 0 && (!e.rhythm || e.rhythm.type !== 'rush' || e.rhythm.phase !== 'active')) {
      e.chargeTime = 0; e.rushHitIds = [];
    }
    var pressure = railGuard || e.trainReturner ? null : bossPursuit(s, e, target, dt, coreGuard);
    if (e.stagger > 0) cancelCoreIntercept(e);
    e.stagger = Math.max(0, e.stagger - dt);
    var route = coreGuard && s.room.index === 4 ? observeCoreRoute(s, e, target, dt) : null;
    if (e.stagger > 0) return true;
    if (e.intercept && advanceCoreIntercept(s, e, dt)) return true;
    var r = e.rhythm;
    if (r) {
      if (r.type === 'rush' && r.phase === 'active' && e.chargeTime > 0) {
        var speed = !s.practice && e.kind === 'boss' && (s.mode === 'chapter' || s.mode === 'random') ? 620 : 430;
        e.chargeTime = Math.max(0, e.chargeTime - dt);
        var blocked = rushMove(s, e, speed * dt);
        particle(s, 'trail', e.x, e.y, { r: e.r, ttl: 0.18, life: 0.18, color: '#efaa72' });
        if (railGuard && (e.hp <= 0 || tripRailGuard(s, e))) return true;
        if (blocked === 'core-pillar-west' || blocked === 'core-pillar-east') {
          var coreExposed = blocked === 'core-pillar-west';
          e.chargeTime = 0; e.rhythm = null; e.stagger = coreExposed ? 3.5 : 2; e.posture = 0; e.attackCd = 1;
          if (coreExposed) e.coreExposed = true;
          openWeakpoint(s, e, null, coreExposed ? 'furnace-core' : 'counter', coreExposed ? 3.5 : 1.6);
          particle(s, 'shockwave', e.x, e.y, { r: coreExposed ? 108 : 42, ttl: coreExposed ? 0.38 : 0.16, life: coreExposed ? 0.38 : 0.16, color: coreExposed ? '#f5bd76' : '#d7d3c4' });
          event(s, 'brute-wall-hit', { enemyId: e.id, x: e.x, y: e.y });
          s.message = coreExposed ? '西柱撞开护板，炉芯露出来了。' : '东柱只碰出一声短响。它晃了一下，护板没开。';
          s.messageTime = 2.4;
          return true;
        }
        var committedRush = r.opening || railGuard;
        var decoy = s.decoys.find(function (d) { return dist(e, d) < e.r + d.r + 8; });
        if (decoy) {
          s.decoys = s.decoys.filter(function (d) { return d.id !== decoy.id; });
          if (!committedRush) e.chargeTime = 0;
        }
        aliveCombatants(s).forEach(function (p) {
          if (dist(e, p) >= e.r + p.r + 20) return;
          if (committedRush && e.rushHitIds.indexOf(p.id) >= 0) return;
          if (p.dashWindow > 0 && p.invuln <= 0.3) {
            grantCounter(s, p, e, 'dodge');
            if (committedRush) e.rushHitIds.push(p.id);
            else e.chargeTime = 0;
          } else if (dist(e, p) < e.r + p.r + 3 && damagePlayer(s, p, 1, 'rush')) e.chargeTime = 0;
        });
        if (blocked || e.chargeTime <= 0) {
          e.chargeTime = 0; e.stagger = blocked ? 1.7 : 0.85; e.rhythm = null; e.attackCd = 1;
          if (blocked) {
            e.posture = 0;
            particle(s, 'shockwave', e.x, e.y, { r: 85, ttl: 0.35, life: 0.35, color: '#e9c49a' });
            event(s, 'brute-wall-hit', { enemyId: e.id, x: e.x, y: e.y });
          }
        }
        return true;
      }
      r.remaining = Math.max(0, r.remaining - dt);
      if (r.remaining > 0) return true;
      if (r.phase === 'windup') {
        r.phase = 'active'; r.duration = 0.12; r.remaining = r.duration;
        resolveRhythm(s, e, r);
        // The last shock has visibly exhausted the core. Even a successful
        // precision dodge must retain this earned, shared opening.
        var finalShock = r.type === 'quake' && r.beat === 2 && r.beats === 2 && e.hp > 0;
        var randomOverload = s.mode === 'random' && e.kind === 'boss' && e.stage === 2;
        if (finalShock && (randomOverload || isChapterCoreQuake(s, e, r) && s.status === 'playing')) {
          e.rhythm = r; e.stagger = 0;
          r.phase = 'recover'; r.duration = randomOverload ? 2 : 2.6; r.remaining = r.duration;
          openWeakpoint(s, e, null, 'counter');
          event(s, 'boss-overload-open', { enemyId: e.id, x: e.x, y: e.y, duration: r.duration });
        }
      } else if (r.phase === 'active') {
        if (r.beat < r.beats) rhythmWindup(s, e, r.type, r.beat + 1, r.beats, target);
        else {
          r.phase = 'recover';
          // The heavy guard visibly commits to its strike. This stationary
          // opening gives a returning blade two or three honest follow-ups.
          r.duration = e.kind === 'boss' ? r.type === 'quake' ? 1.5 : r.type === 'sweep' ? 1.25 : r.type === 'thrust' ? 1.2 : 1.05 : 0.65;
          r.remaining = r.duration;
        }
      } else { e.rhythm = null; e.attackCd = 0.55; }
      return true;
    }
    e.attackCd -= dt;
    var firstCoreQuake = coreGuard && e.stage === 2 && e.rhythmCycle === 0;
    if (!firstCoreQuake && route && e.attackCd <= 0 && planCoreIntercept(s, e, target, route)) return true;
    var distance = dist(e, target), boss = e.kind === 'boss';
    var clearRail = railGuard && foxSight(s, e, target, 3);
    if (railGuard && e.rhythmCycle === 0 && e.attackCd > 0) return true;
    if (railGuard && distance >= 128 && resetRailCharge(s, e, target, dt)) return true;
    if (clearRail && e.attackCd <= 0 && distance > 135 && distance <= 530) {
      e.rhythmCycle += 1;
      rhythmWindup(s, e, 'rush', 1, 1, target); return true;
    }
    var type = e.huntTarget ? ['combo', 'rush', 'quake'][e.rhythmCycle % 3] : e.kind === 'hookwarden' ? ['hook', 'combo', 'sweep'][e.rhythmCycle % 3] : e.kind === 'brute' ? ['rush', 'quake'][e.rhythmCycle % 2] : e.kind === 'pyromancer' ? 'fireball' :
      ['combo', 'thrust', boss && ((s.mode !== 'random' && s.mode !== 'chapter') || e.stage === 2) ? 'quake' : 'sweep'][e.rhythmCycle % 3];
    var overload = s.mode === 'random' && boss && e.stage === 2;
    if (overload) type = ['combo', 'thrust', 'sweep', 'quake'][e.rhythmCycle % 4];
    if (firstCoreQuake) type = 'quake';
    if (railGuard) type = e.hp <= e.maxHp * 0.5 && e.rhythmCycle % 2 ? 'sweep' : 'combo';
    if (e.trainReturner) {
      var pattern = e.stage === 2 ? ['quake', 'thrust', 'rush', 'sweep', 'combo'] : ['rush', 'combo', 'thrust', 'sweep'];
      type = pattern[e.rhythmCycle % pattern.length];
      if (type !== 'rush' && distance > 330 && distance < 550) type = 'rush';
    }
    if (s.practice && (s.practiceParries || 0) < 4) type = 'combo';
    var pursuing = pressure && pressure.time >= (coreGuard ? 0.6 : 1.6) && pressure.cooldown <= 0;
    var rushRange = 190;
    if (coreGuard) rushRange = e.stage === 2 ? 350 : 315;
    if (!firstCoreQuake && pursuing && distance > (coreGuard ? 155 : 128) && distance <= rushRange && e.attackCd <= 0 && foxSight(s, e, target, 3)) {
      pressure.time = 0; pressure.cooldown = coreGuard ? 5.5 : 7.5;
      rhythmWindup(s, e, 'rush', 1, 1, target); return true;
    }
    // Answer a player hovering just outside the blade instead of dragging the
    // close-range combo along behind them. The sweep keeps its existing tell.
    if (coreGuard && type === 'combo' && distance >= 128 && distance < 215) type = 'sweep';
    // A telegraph must start within the strike's reach. Previously a stationary
    // beginner saw slashes at ~168px even though they could only connect at 159px.
    var engageRange = type === 'combo' ? 128 : type === 'hook' ? 430 : type === 'thrust' ? 250 : type === 'rush' || type === 'fireball' ? 560 : type === 'quake' ? 460 : 230;
    var coreQuake = coreGuard && e.stage === 2 && type === 'quake';
    if (coreQuake) engageRange = 395;
    if (e.trainReturner && type === 'quake') engageRange = 295;
    var clearStrike = coreGuard && foxSight(s, e, target, 3);
    if (e.attackCd <= 0 && distance < engageRange && (railGuard ? clearRail : coreGuard ? clearStrike : lineClear(s, e, target, e.r + 2))) {
      if (pressure) pressure.time = 0;
      var beats = type === 'combo' ? overload ? 3 : 2 : type === 'quake' && (overload || coreQuake) ? 2 : 1;
      e.rhythmCycle += 1; rhythmWindup(s, e, type, 1, beats, target); return true;
    }
    var approachRange = type === 'combo' ? 118 : type === 'hook' ? 320 : type === 'fireball' ? 320 : type === 'rush' ? 360 : boss ? 150 : 118;
    if (distance > approachRange || (railGuard ? !clearRail : coreGuard ? !clearStrike : !lineClear(s, e, target, e.r + 1))) {
      e.navTime -= dt;
      if (e.navTime <= 0) {
        var wp = coreGuard || railGuard ? foxWaypoint(s, e, target) : waypoint(s, e, target);
        e.navX = wp.x; e.navY = wp.y; e.navTime = coreGuard || railGuard ? 0.22 : 0.35;
      }
      var dx = e.navX - e.x, dy = e.navY - e.y, length = len(dx, dy);
      // Cooldown limits how often the guard rushes, not how fast it closes.
      var approachSpeed = pursuing ? 255 : e.speed;
      if (coreGuard) approachSpeed = distance > 165 || !clearStrike ? 230 : 110;
      if (railGuard) approachSpeed = 166;
      var stepLength = coreGuard || railGuard ? Math.min(length, approachSpeed * dt) : approachSpeed * dt;
      move(s, e, dx / (length || 1) * stepLength, dy / (length || 1) * stepLength, false);
      e.facing = Math.atan2(target.y - e.y, target.x - e.x);
    }
    return true;
  }
  function resetRailCharge(s, e, target, dt) {
    var targetWest = target.x < 452, targetEast = target.x > 508;
    if (!(targetWest && e.x < 550 || targetEast && e.x > 410)) return false;
    // Return to the far side in view before committing another long charge.
    // A close player can still draw the normal arm strikes.
    var staging = { x: targetWest ? 588 : 372, y: clamp(e.y, 230, 369) };
    var route = foxWaypoint(s, e, staging), dx = route.x - e.x, dy = route.y - e.y;
    var length = len(dx, dy), stride = Math.min(length, 236 * dt);
    if (length <= 0.01) return false;
    e.facing = Math.atan2(dy, dx);
    move(s, e, dx / length * stride, dy / length * stride, false);
    return true;
  }
  // A thrust has a narrow, physical lane. The first wall or portable cover
  // stops the lane, and a normal thrust only hits its nearest entity.
  function spearLane(s, p, angle, maximum) {
    var dx = Math.cos(angle), dy = Math.sin(angle), reach = maximum;
    for (var at = p.r + 3; at <= maximum; at += 3) {
      if (collides(s, p.x + dx * at, p.y + dy * at, 15, p.id, true)) { reach = Math.max(0, at - 3); break; }
    }
    var obstacles = [];
    s.props.forEach(function (q) {
      if (!solidProp(q) || q.carriedBy === p.id || q.thrown) return;
      var forward = (q.x - p.x) * dx + (q.y - p.y) * dy;
      var side = Math.abs((q.x - p.x) * dy - (q.y - p.y) * dx), radius = q.r + 15;
      if (forward < 0 || side >= radius) return;
      var entry = Math.max(0, forward - Math.sqrt(radius * radius - side * side));
      if (entry <= reach) obstacles.push({ prop: q, entry: entry, forward: forward });
    });
    obstacles.sort(function (a, b) { return a.entry - b.entry; });
    var blocker = obstacles[0] || null;
    if (blocker) reach = Math.min(reach, blocker.entry);
    return { dx: dx, dy: dy, range: reach, blocker: blocker };
  }
  function spearTargets(s, p, lane) {
    return s.enemies.filter(function (e) { return e.hp > 0; }).map(function (e) {
      var forward = (e.x - p.x) * lane.dx + (e.y - p.y) * lane.dy;
      var side = Math.abs((e.x - p.x) * lane.dy - (e.y - p.y) * lane.dx), radius = e.r + 15;
      var entry = side < radius ? Math.max(0, forward - Math.sqrt(radius * radius - side * side)) : Infinity;
      return { enemy: e, forward: forward, entry: entry };
    }).filter(function (hit) { return hit.forward >= 0 && hit.entry <= lane.range && meleeLineClear(s, p, hit.enemy, 3); })
      .sort(function (a, b) { return a.entry - b.entry; });
  }
  function spearStep(s, p, angle, distance) {
    var n = Math.max(1, Math.ceil(distance / 3)), dx = Math.cos(angle) * distance / n, dy = Math.sin(angle) * distance / n;
    for (var i = 0; i < n; i += 1) {
      if (collides(s, p.x + dx, p.y + dy, p.r, p.id, false)) break;
      p.x += dx; p.y += dy;
      if (shockRailCombatant(s, p)) break;
    }
  }
  function spearAttack(s, p) {
    p.meleeTime = 0.2; p.fireCd = 0.58;
    var lane = spearLane(s, p, p.facing, 156), hit = spearTargets(s, p, lane)[0], target = hit && hit.enemy;
    if (target) {
      var shielded = target.kind === 'shield' && target.shieldOpen <= 0 && target.stun <= 0 && Math.cos(Math.atan2(p.y - target.y, p.x - target.x) - target.facing) > 0.5;
      if (!shielded) {
        damageEnemy(s, target, (hit.forward < 84 ? 1 : 3) + (s.runBuffs.indexOf('pierce') >= 0 ? 1 : 0) + (s.runUpgrades.tempered ? 1 : 0), p.id, 'spear');
        if (target.hp > 0) {
          target.posture = Math.min(target.maxPosture, target.posture + 0.5);
          if (target.posture >= target.maxPosture) breakPosture(s, target, p.id, 'spear');
        }
      }
    } else if (lane.blocker) {
      var q = lane.blocker.prop;
      if (q.kind === 'barrel') explode(s, q, p.id);
      else { q.hp -= 3; if (q.hp <= 0) destroyCrate(s, q); }
    }
    event(s, 'spear-thrust', { playerId: p.id, enemyId: target ? target.id : null, weapon: 'spear', x: p.x, y: p.y, angle: p.facing, range: lane.range, perfect: false });
    event(s, 'shoot', { playerId: p.id, weapon: 'spear', x: p.x, y: p.y });
    huntNoise(s, 2, p.x, p.y);
    return true;
  }
  function clearPropHook(p) {
    delete p.hookProp; delete p.hookTime;
  }
  function hookableProp(q) {
    return solidProp(q) && !q.carriedBy && !q.thrown && !q.eventSeal;
  }
  function hookedProp(s, p) {
    return p.hookProp && s.props.find(function (q) { return q.id === p.hookProp && hookableProp(q); });
  }
  function hookTarget(s, p, angle) {
    return s.props.filter(function (q) {
      return hookableProp(q) && dist(p, q) <= HOOK_REACH + q.r &&
        (angle === null || Math.abs(angleDelta(Math.atan2(q.y - p.y, q.x - p.x), angle)) <= HOOK_ARC) && meleeLineClear(s, p, q, 3);
    }).sort(function (a, b) { return dist(p, a) - dist(p, b); })[0];
  }
  function weaponCue(s, p, aimX, aimY, aimAssist) {
    if (!s || !p || s.status !== 'playing' || p.downed || p.carry || p.hp <= 0) return null;
    var gap = Number.isFinite(aimX) && Number.isFinite(aimY) ? len(aimX - p.x, aimY - p.y) : 0;
    var angle = gap > 2 ? Math.atan2(aimY - p.y, aimX - p.x) : p.facing;
    if (p.weapon === 'echo') {
      var point = echoTrace(s, p, angle, gap || 100).lamp;
      if (!point) return null;
      var lamp = sameEchoLamp(s, p, point);
      return { type: 'echo', targetId: lamp ? lamp.id : null, x: lamp ? lamp.x : point.x, y: lamp ? lamp.y : point.y, r: ECHO_RADIUS };
    }
    if (aimAssist) angle = null;
    var type, target, latched = false;
    if (p.weapon === 'hook') {
      type = 'hook';
      target = hookedProp(s, p);
      latched = !!target && p.hookTime > 0 && (p.dashTime > 0 || dist(p, target) <= HOOK_TETHER);
      if (!latched) target = hookTarget(s, p, angle);
    } else if (p.weapon === 'vent') {
      type = 'vent'; target = ventTarget(s, p, ventTargets(s, p, angle));
    }
    return target ? { type: type, targetId: target.id, x: target.x, y: target.y, r: target.r, latched: latched } : null;
  }
  function dragHookedProp(s, p) {
    var q = hookedProp(s, p);
    clearPropHook(p);
    if (!q || len(p.x - p.dashOriginX, p.y - p.dashOriginY) < 14) return;
    var fromX = q.x, fromY = q.y, dx = p.dashOriginX - fromX, dy = p.dashOriginY - fromY;
    var distance = len(dx, dy);
    if (distance < 3 || distance > HOOK_TETHER) return;
    var steps = Math.ceil(distance / 4);
    var bodies = aliveCombatants(s).concat(s.enemies.filter(function (e) { return e.hp > 0; }));
    for (var i = 1; i <= steps; i += 1) {
      var x = fromX + dx * i / steps, y = fromY + dy * i / steps;
      if (collides(s, x, y, q.r, q.id, false) || bodies.some(function (b) {
        var gap = q.r + b.r, after = len(x - b.x, y - b.y);
        return after < gap && after <= dist(q, b);
      })) break;
      q.x = x; q.y = y;
    }
    if (len(q.x - fromX, q.y - fromY) < 3) return;
    if (q.kind === 'barrel') q.hookTrapUntil = s.time + 3.5;
    event(s, 'hook-drag', { playerId: p.id, weapon: 'hook', propId: q.id, x: q.x, y: q.y, fromX: fromX, fromY: fromY });
  }
  function meleeAttack(s, p, counter) {
    if (counter) {
      if (p.counterTime <= 0) return false;
      var spear = p.weapon === 'spear';
      var foe = s.enemies.find(function (e) { return e.id === p.counterEnemy && e.hp > 0; });
      if (foe && dist(p, foe) <= (spear ? 250 : 178) + foe.r && meleeLineClear(s, p, foe, 7)) {
        var angle = Math.atan2(foe.y - p.y, foe.x - p.x), gap = Math.max(0, dist(p, foe) - p.r - foe.r - 8);
        if (spear && !spearTargets(s, p, spearLane(s, p, angle, 250)).some(function (hit) { return hit.enemy.id === foe.id; })) return false;
        if (spear) spearStep(s, p, angle, Math.min(70, gap));
        else move(s, p, Math.cos(angle) * Math.min(85, gap), Math.sin(angle) * Math.min(85, gap), false);
        if (p.railStun > 0) return false;
        if (dist(p, foe) <= (spear ? 250 : 112) + foe.r && meleeLineClear(s, p, foe, 7)) {
          p.facing = angle; p.meleeTime = 0.24; p.fireCd = 0.34; p.guarding = false; p.guardWindow = 0; p.guardAttackLock = 0.28;
          var overloadRecovery = isOverloadRecovery(s, foe);
          foe.stagger = overloadRecovery ? 0 : foe.kind === 'boss' ? 1.05 : 0.7;
          if (!overloadRecovery) foe.rhythm = null;
          foe.attackCd = 0.8;
          var counterKind = p.counterKind;
          p.counterTime = 0; p.counterEnemy = null; p.counterKind = '';
          var counterDamage = Math.min(foe.hp, foe.kind === 'boss' ? Math.max(6, Math.round(foe.maxHp * 0.04)) : 6);
          damageEnemy(s, foe, counterDamage, p.id, p.weapon, false, true);
          if (spear) {
            var lane = spearLane(s, p, angle, 250);
            spearTargets(s, p, lane).forEach(function (hit) {
              if (hit.enemy.id !== foe.id) damageEnemy(s, hit.enemy, 3, p.id, 'spear', false, true);
            });
            event(s, 'spear-thrust', { playerId: p.id, enemyId: foe.id, weapon: 'spear', x: p.x, y: p.y, angle: angle, range: lane.range, perfect: true });
          }
          openWeakpoint(s, foe, p.id, 'counter');
          var resonance = s.runBuffs.indexOf('resonance') >= 0;
          var echo = activeStyles(s).indexOf('echo') >= 0;
          var riposte = s.runBuffs.indexOf('riposte') >= 0 && (p.parryChain >= 2 || echo);
          if (resonance || riposte) {
            var radius = riposte ? 165 : 140;
            particle(s, riposte ? 'slash' : 'shockwave', p.x, p.y,
              { r: radius, angle: p.facing, arc: TAU, ttl: 0.32, life: 0.32, color: riposte ? '#d9bdff' : '#a8efe0' });
            s.enemies.forEach(function (other) {
              if (other.hp <= 0 || dist(p, other) > radius + other.r || !meleeLineClear(s, p, other, 3)) return;
              damageEnemy(s, other, (resonance ? 2 : 0) + (riposte ? 3 : 0), p.id, p.weapon, false, true);
              if (resonance) {
                var knock = Math.atan2(other.y - p.y, other.x - p.x);
                move(s, other, Math.cos(knock) * 55, Math.sin(knock) * 55, false);
                other.stagger = Math.max(other.stagger, 0.45);
              }
            });
            if (riposte) p.parryChain = 0;
            if (echo) event(s, 'style-trigger', { style: 'echo', playerId: p.id, enemyId: foe.id, x: p.x, y: p.y });
          }
          event(s, 'counterattack', { playerId: p.id, enemyId: foe.id, counterKind: counterKind, weapon: p.weapon, amount: counterDamage, x: foe.x, y: foe.y });
          queueFoxAssist(s, p, foe, true);
          return true;
        }
      }
      return false;
    }
    if (p.weapon === 'spear') return spearAttack(s, p);
    var hooking = p.weapon === 'hook';
    p.meleeTime = hooking ? 0.21 : 0.18; p.fireCd = hooking ? 0.43 : 0.38;
    var reach = hooking ? 84 : 74, arc = hooking ? 1.2 : 1.1;
    s.enemies.forEach(function (e) {
      if (e.hp <= 0 || dist(p, e) > reach + e.r || Math.abs(angleDelta(Math.atan2(e.y - p.y, e.x - p.x), p.facing)) > arc || !meleeLineClear(s, p, e, 5)) return;
      var shielded = e.kind === 'shield' && e.shieldOpen <= 0 && e.stun <= 0 && Math.cos(Math.atan2(p.y - e.y, p.x - e.x) - e.facing) > 0.5;
      if (!shielded) {
        damageEnemy(s, e, (s.runBuffs.indexOf('pierce') >= 0 ? 3 : 2) + (s.runUpgrades.tempered ? 1 : 0), p.id, p.weapon);
        if (e.hp > 0) {
          e.posture = Math.min(e.maxPosture, e.posture + 0.5);
          if (e.posture >= e.maxPosture) breakPosture(s, e, p.id);
        }
      }
    });
    if (hooking && p.dashTime <= 0 && !p.hookProp) {
      var latch = hookTarget(s, p, p.facing);
      if (latch) {
        p.hookProp = latch.id; p.hookTime = HOOK_LIFE;
        event(s, 'hook-latch', { playerId: p.id, weapon: 'hook', propId: latch.id, x: latch.x, y: latch.y });
      }
    } else if (!hooking) s.props.forEach(function (q) {
      if (!solidProp(q) || q.carriedBy === p.id || dist(p, q) > 74 + q.r || Math.abs(angleDelta(Math.atan2(q.y - p.y, q.x - p.x), p.facing)) > 1.1 || !meleeLineClear(s, p, q, 4)) return;
      if (q.kind === 'barrel') explode(s, q, p.id);
      else { q.hp -= 3; if (q.hp <= 0) destroyCrate(s, q); }
    });
    event(s, 'shoot', { playerId: p.id, weapon: p.weapon, x: p.x, y: p.y });
    huntNoise(s, 2, p.x, p.y);
    return true;
  }
  function hasOrdinaryBrain(e) { return e.kind === 'chaser' || e.kind === 'shooter' || e.kind === 'shield'; }
  function ordinaryBrain(s, e) {
    if (!e.ai) {
      // Stable handedness needs no random draw, including after a JSON restore.
      var hash = s.seed | 0;
      for (var i = 0; i < e.id.length; i += 1) hash = (hash * 31 + e.id.charCodeAt(i)) | 0;
      e.ai = { mode: e.kind === 'shield' ? 'guard' : 'approach', time: 0, side: hash & 1 ? 1 : -1 };
    }
    return e.ai;
  }
  function ordinaryTarget(s, e, targets) {
    var range = activeStyles(s).indexOf('phantom') >= 0 ? 760 : 600;
    var decoys = s.decoys.filter(function (q) { return noticesDecoy(e, q) && dist(q, e) < range && lineClear(s, e, q, 4); });
    return (decoys.length ? decoys : targets).slice().sort(function (a, b) { return dist(a, e) - dist(b, e); })[0];
  }
  function ordinaryMove(s, e, dx, dy) {
    // Legacy movement only tests scenery. These deliberate steps also respect
    // bodies, with fine sweeps so sidestepping never cuts through a neighbour.
    var count = Math.max(1, Math.ceil(len(dx, dy) / 3)), moved = false;
    var bodies = s.enemies.filter(function (q) { return q !== e && q.hp > 0; })
      .concat(Object.keys(s.players).map(function (key) { return s.players[key]; }));
    function clear(x, y) {
      if (collides(s, x, y, e.r, e.id, false)) return false;
      return bodies.every(function (q) {
        var gap = e.r + q.r + 1, before = dist(e, q), after = len(x - q.x, y - q.y);
        // Old room spawns and player movement can already overlap a body. Let
        // an enemy leave that overlap, but never deepen it or push the player.
        return after >= gap || before < gap && after > before + 0.00001;
      });
    }
    for (var i = 0; i < count; i += 1) {
      var nx = e.x + dx / count, ny = e.y + dy / count;
      if (clear(nx, ny)) { e.x = nx; e.y = ny; moved = true; }
      else if (dx && clear(nx, e.y)) { e.x = nx; moved = true; }
      else if (dy && clear(e.x, ny)) { e.y = ny; moved = true; }
    }
    return moved;
  }
  function ordinaryWalk(s, e, goal, dt, scale) {
    var direct = foxSight(s, e, goal, e.r + 1), wp;
    e.navTime = finite(e.navTime, 0) - dt;
    if (direct) wp = goal;
    else {
      if (e.navTime <= 0 || !Number.isFinite(e.navX) || !Number.isFinite(e.navY)) {
        wp = foxWaypoint(s, e, goal); e.navX = wp.x; e.navY = wp.y; e.navTime = 0.3;
      }
      wp = { x: e.navX, y: e.navY };
    }
    var dx = wp.x - e.x, dy = wp.y - e.y, distance = len(dx, dy), step = Math.min(distance, e.speed * dt * (scale || 1));
    if (distance < 0.01) return false;
    var beforeX = e.x, beforeY = e.y;
    ordinaryMove(s, e, dx / distance * step, dy / distance * step);
    if ((e.x - beforeX) * dx / distance + (e.y - beforeY) * dy / distance >= step * 0.3 && step > 0) return true;
    // Navigation knows scenery, but another soldier may occupy its next tile.
    // Peel around that body instead of forming a permanent single-file queue.
    var side = e.ai ? e.ai.side : 1, flank = step * 0.8;
    if (ordinaryMove(s, e, -dy / distance * side * flank, dx / distance * side * flank)) return true;
    if (e.ai) e.ai.side = -side;
    return ordinaryMove(s, e, dy / distance * side * flank, -dx / distance * side * flank);
  }
  function ordinarySide(s, e, p, dt, away) {
    var angle = Math.atan2(p.y - e.y, p.x - e.x), side = e.ai.side;
    var dx = -Math.sin(angle) * side - Math.cos(angle) * away;
    var dy = Math.cos(angle) * side - Math.sin(angle) * away;
    var length = len(dx, dy), step = e.speed * dt;
    if (ordinaryMove(s, e, dx / length * step, dy / length * step)) return true;
    e.ai.side = -side;
    if (ordinaryMove(s, e, (Math.sin(angle) * side - Math.cos(angle) * away) / length * step,
        (-Math.cos(angle) * side - Math.sin(angle) * away) / length * step)) return true;
    // A blocked flank becomes an approach, not an endless left/right shuffle.
    return ordinaryWalk(s, e, p, dt, 0.65);
  }
  function ordinaryReady(s, e, p) {
    if (e.hp <= 0 || e.stun > 0 || e.windup > 0 || e.chargeTime > 0 || e.alertRadius && !e.alerted) return false;
    var d = Math.max(0, dist(e, p) - (p.escortCart ? 50 : 0)), ai = e.ai;
    if (ai && (ai.mode === 'circle' || ai.mode === 'recover' || ai.mode === 'retreat' || ai.mode === 'reposition') && ai.time > 0) return false;
    if (e.kind === 'shooter' && ai && ai.mode === 'wait' && ai.time > 0) return false;
    if (e.kind === 'chaser') return d < 64 && foxSight(s, e, p, 3) && ai && ai.mode === 'wait';
    if (e.kind === 'charger') return d < 520 && lineClear(s, e, p, e.r);
    return d < 460 && foxSight(s, e, p, 5) && (e.kind !== 'shield' ||
      Math.abs(angleDelta(Math.atan2(p.y - e.y, p.x - e.x), e.facing)) <= Math.PI / 3);
  }
  function ordinaryPermit(s, e, p, targets, readyAt) {
    var melee = e.kind === 'chaser' || e.kind === 'charger';
    // Already committed attacks finish. Large elite tells reserve the next
    // opening rather than burying their readable response under fresh attacks.
    if (s.enemies.some(function (q) {
      if (q.hp <= 0) return false;
      if (q.rhythm && (q.rhythm.phase === 'windup' || q.rhythm.phase === 'active') && strikeContains(s, q, q.rhythm, p)) return true;
      return q !== e && q.targetId === p.id && (q.windup > 0 || q.kind === 'charger' && q.chargeTime > 0) &&
        (q.kind === 'chaser' || q.kind === 'charger') === melee;
    })) return false;
    // Compare ready ages captured before this tick's sequential updates. A
    // blocked archer cannot reserve a slot; the oldest actual opportunity wins.
    return !s.enemies.some(function (q) {
      if (q === e || !hasOrdinaryBrain(q) && q.kind !== 'charger' ||
          (q.kind === 'chaser' || q.kind === 'charger') !== melee || readyAt[q.id] > 0) return false;
      var target = ordinaryTarget(s, q, targets);
      if (!target || target.id !== p.id || !ordinaryReady(s, q, target)) return false;
      return readyAt[q.id] < readyAt[e.id] || readyAt[q.id] === readyAt[e.id] && q.id < e.id;
    });
  }
  function updateOrdinaryBrain(s, e, p, dt, targets, readyAt) {
    var ai = ordinaryBrain(s, e), d = Math.max(0, dist(e, p) - (p.escortCart ? 50 : 0)), angle = Math.atan2(p.y - e.y, p.x - e.x);
    ai.time = Math.max(0, ai.time - dt);
    if (ai.mode === 'windup') { ai.mode = e.kind === 'shield' ? 'guard' : 'approach'; ai.time = 0; }
    if (e.kind !== 'shield') e.facing = angle;
    else e.facing += clamp(angleDelta(angle, e.facing), -1.15 * dt, 1.15 * dt);
    if (ai.mode === 'recover' && ai.time > 0) return;
    if (e.kind === 'chaser') {
      if (ai.mode === 'circle' && ai.time > 0) { ordinarySide(s, e, p, dt, 0); return; }
      if (ai.mode === 'circle' || ai.mode === 'recover') { ai.mode = 'wait'; ai.time = 0; }
      if (d >= 64 || !foxSight(s, e, p, 3)) { ai.mode = 'approach'; ai.time = 0; ordinaryWalk(s, e, p, dt); return; }
      if (ai.mode === 'approach') { ai.mode = 'circle'; ai.time = 0.24; ordinarySide(s, e, p, dt, 0); return; }
      if (d > 49) ordinaryWalk(s, e, p, dt, 0.55);
    } else if (e.kind === 'shooter') {
      if (ai.mode === 'retreat' && ai.time <= 0) { ai.mode = 'wait'; ai.time = 0.8; }
      if (ai.mode === 'reposition' && ai.time <= 0) { ai.mode = 'wait'; ai.time = 0.8; }
      if (d < 145 && ai.mode !== 'wait' && ai.mode !== 'retreat') { ai.mode = 'retreat'; ai.time = 0.45; }
      if (ai.mode === 'retreat') { ordinarySide(s, e, p, dt, 1.6); return; }
      if (ai.mode === 'reposition' && ai.time > 0) { ordinarySide(s, e, p, dt, 0); return; }
      if (d > 300 || !foxSight(s, e, p, 5)) { ai.mode = 'approach'; ai.time = 0; ordinaryWalk(s, e, p, dt); }
      else if (ai.mode !== 'wait' || ai.time <= 0) { ai.mode = 'guard'; ai.time = 0; }
    } else {
      ai.mode = 'guard'; ai.time = 0;
      var ally = s.enemies.filter(function (q) { return q.hp > 0 && q.kind === 'shooter' && dist(q, e) < 260; })
        .sort(function (a, b) { return dist(a, e) - dist(b, e) || (a.id < b.id ? -1 : 1); })[0];
      var goal = p;
      if (ally && dist(ally, p) < 470) {
        var toward = Math.atan2(p.y - ally.y, p.x - ally.x);
        goal = { x: ally.x + Math.cos(toward) * 66, y: ally.y + Math.sin(toward) * 66 };
      }
      if (goal !== p ? dist(e, goal) > 24 : d > 250 || !foxSight(s, e, p, 5)) ordinaryWalk(s, e, goal, dt, 0.8);
    }
    if (e.attackCd <= 0 && ordinaryReady(s, e, p) && ordinaryPermit(s, e, p, targets, readyAt)) {
      e.windup = e.kind === 'chaser' ? 0.36 : e.kind === 'shooter' ? 0.6 : 0.85;
      ai.mode = 'windup'; ai.time = e.windup;
      e.aimX = p.x; e.aimY = p.y; e.targetId = p.id; e.attack = 'aim';
      event(s, 'enemy-windup', { enemyId: e.id, kind: e.kind, attack: e.attack });
    }
  }
  var STORY_KINDS = { mistwarden: 1, shadeling: 1, listener: 1, program: 1, pulseling: 1, echoguard: 1, surveyor: 1, grandfurnace: 1, wardenblade: 1 };
  var STORY_WIND = { gust: 0.85, slash: 0.72, blink: 1.02, ring: 1.08, vent: 1.18, lunge: 0.82, beam: 0.92, slam: 0.98, hook: 0.92 };
  function isStoryKind(e) { return !!(e && STORY_KINDS[e.kind]); }
  function tuneStoryBody(e, index) {
    var speed = { mistwarden: 70, shadeling: 98, listener: 86, program: 48, pulseling: 76, echoguard: 92, surveyor: 66, grandfurnace: 74, wardenblade: 100 };
    var radius = { mistwarden: 16, shadeling: 15, listener: 16, program: 14, pulseling: 18, echoguard: 22, surveyor: 24, grandfurnace: 30, wardenblade: 18 };
    if (speed[e.kind]) e.speed = speed[e.kind];
    if (radius[e.kind]) e.r = radius[e.kind];
    if (isStoryKind(e)) e.attackCd = 0.75 + (index % 4) * 0.32;
  }
  function advanceStoryBoss(s, e) {
    if (!isStory(s) || !e.storyBoss || e.hp <= 0) return;
    if (!/^(echoguard|surveyor|grandfurnace|wardenblade)$/.test(e.kind)) return;
    var next = e.hp <= e.maxHp * 0.34 ? 3 : e.hp <= e.maxHp * 0.67 ? 2 : 1;
    if (next <= (e.stage || 1)) return;
    e.stage = next; e.windup = 0; e.chargeTime = 0; e.attack = '';
    e.stun = Math.max(e.stun, 0.95);
    var lines = {
      echoguard: { 2: '回声开始吹灯。看准气口，水能浇灭灯腔。', 3: '它往亮处跳。先看落点，再闪或招架。' },
      surveyor: { 2: '扫描收成钩索。对着它招架，钩子会弹开。', 3: '钩和光一起上了。看准再挡，或者再拉一次闸。' },
      grandfurnace: { 2: '它改砸地。退出圈，或贴身把这一拍招架掉。', 3: '它要吞主芯。这一口很慢，闪或招架。' },
      wardenblade: { 2: '衡石收刃。程序的火从他身后喷出来。', 3: '炉口按程序砸下来。圈是实的，人要让开。' }
    };
    s.message = lines[e.kind][next]; s.messageTime = 3.4;
    event(s, 'boss-phase', { enemyId: e.id, stage: next, x: e.x, y: e.y });
  }
  function storyAttackName(e) {
    var stage = e.stage || 1, n = (e.phase || 0) + 1;
    if (e.kind === 'mistwarden') return 'gust';
    if (e.kind === 'shadeling' || e.kind === 'listener') return 'lunge';
    if (e.kind === 'program') return 'beam';
    if (e.kind === 'pulseling') return 'slam';
    if (e.kind === 'echoguard') return stage === 1 ? (n % 2 ? 'blink' : 'slash') : stage === 2 ? (n % 2 ? 'gust' : 'slash') : (n % 2 ? 'blink' : 'ring');
    if (e.kind === 'surveyor') return stage === 1 ? 'beam' : stage === 2 ? (n % 2 ? 'hook' : 'beam') : (n % 2 ? 'hook' : 'ring');
    if (e.kind === 'grandfurnace') return stage === 1 ? 'lunge' : stage === 2 ? 'slam' : (n % 2 ? 'hook' : 'slam');
    if (e.kind === 'wardenblade') return stage === 1 ? 'slash' : stage === 2 ? (n % 2 ? 'ring' : 'slash') : (n % 2 ? 'vent' : 'slash');
    return 'slash';
  }
  function storyBusy(s, e) {
    return s.enemies.some(function (q) {
      return q !== e && q.hp > 0 && isStoryKind(q) && (q.windup > 0 || q.chargeTime > 0);
    });
  }
  function storyResolve(s, e, p, snuff) {
    if (!p || p.downed || p.hp <= 0 || s.status !== 'playing') return 'miss';
    if (p.dashWindow > 0) return 'dodge';
    if (p.guarding && p.invuln <= 0 && facingEnemy(p, e) && guardBlock(s, p, e, 1, 'melee', false)) {
      e.stun = Math.max(e.stun, 0.9); e.attackCd = Math.max(e.attackCd, 1.2);
      e.windup = 0; e.chargeTime = 0;
      return 'parry';
    }
    if (p.invuln > 0 || !damagePlayer(s, p, 1, 'melee')) return 'miss';
    if (snuff && s.chapter && s.chapter.lit) {
      s.chapter.lit = false; s.chapter.oil = Math.max(0, s.chapter.oil - 12);
      s.message = '这一口气把灯吹灭了。'; s.messageTime = 2.4;
    }
    return 'hit';
  }
  function storyCone(e, p, reach, arc) {
    var dx = p.x - e.x, dy = p.y - e.y, d = len(dx, dy);
    if (d > reach || d < 0.01) return false;
    return Math.cos(Math.atan2(dy, dx) - e.facing) > Math.cos(arc);
  }
  function aimedMark(s, e, fallback) {
    var key = e.targetId;
    if (!key) return fallback;
    var actor = s.players[key];
    if (actor && actor.hp > 0 && !actor.downed) return actor;
    var decoy = (s.decoys || []).find(function (d) { return d.id === key; });
    return decoy || fallback;
  }
  function harmAlly(s, e, other, amount) {
    if (!other || other === e || other.hp <= 0) return;
    e.rushHitIds = e.rushHitIds || [];
    if (e.rushHitIds.indexOf(other.id) >= 0 || !friendlyWaveClear(s, e, other)) return;
    e.rushHitIds.push(other.id);
    var actual = damageEnemy(s, other, amount, null, null);
    other.stun = Math.max(other.stun || 0, 0.35);
    event(s, 'environment-hit', { enemyId: other.id, playerId: null, weapon: null, source: 'rush',
      target: 'enemy', amount: actual, x: other.x, y: other.y });
  }
  function strikeAllies(s, e, attack) {
    s.enemies.forEach(function (other) {
      if (other === e || other.hp <= 0) return;
      var caught = attack === 'gust' && storyCone(e, other, 118, 0.7) ||
        attack === 'slash' && dist(e, other) < e.r + other.r + 30 && storyCone(e, other, 160, 0.9) ||
        attack === 'slam' && dist(e, other) < (e.kind === 'grandfurnace' ? 118 : 100) + other.r ||
        attack === 'hook' && dist(e, other) < 220 && storyCone(e, other, 230, 0.55) ||
        attack === 'lunge' && dist(e, other) < e.r + other.r + 8;
      if (caught) harmAlly(s, e, other, 2);
    });
  }
  function beginStoryWindup(s, e, p) {
    if (e.kind === 'listener') {
      e.phase = (e.phase || 0) + 1;
      e.attack = 'turn';
      e.windup = 0.48;
      e.aimX = p.x; e.aimY = p.y;
      e.targetId = null;
      e.facing = Math.atan2(p.y - e.y, p.x - e.x);
      e.chargeX = Math.cos(e.facing); e.chargeY = Math.sin(e.facing);
      e.rushHitIds = [];
      event(s, 'enemy-windup', { enemyId: e.id, kind: e.kind, attack: 'turn' });
      return;
    }
    var attack = storyAttackName(e);
    e.phase = (e.phase || 0) + 1;
    e.attack = attack;
    e.windup = STORY_WIND[attack] || 0.85;
    e.aimX = p.x; e.aimY = p.y;
    e.targetId = p.kind === 'echo-lamp' ? p.id : null;
    e.facing = Math.atan2(p.y - e.y, p.x - e.x);
    e.chargeX = Math.cos(e.facing); e.chargeY = Math.sin(e.facing);
    if (attack === 'blink' && p.kind === 'echo-lamp') {
      // A fake lamp placed beside a barrel can remain closer to the prop
      // than the guard can fit. Land on its near side, inside crushing range.
      for (var back = 0; back <= 54; back += 6) {
        var x = p.x - e.chargeX * back, y = p.y - e.chargeY * back;
        if (collides(s, x, y, e.r, e.id, false)) continue;
        e.aimX = x; e.aimY = y; break;
      }
    } else if (attack === 'blink') {
      var side = e.phase % 2 ? 1 : -1;
      e.aimX = clamp(p.x + side * 86, 78, W - 78);
      e.aimY = clamp(p.y + (e.phase % 3 === 0 ? 48 : -36), 78, H - 78);
    }
    event(s, 'enemy-windup', { enemyId: e.id, kind: e.kind, attack: attack });
  }
  function releaseStoryAttack(s, e) {
    var attack = e.attack, targets = aliveCombatants(s);
    var lamp = s.decoys.find(function (d) { return d.id === e.targetId && d.kind === 'echo-lamp'; });
    e.windup = 0;
    if (attack !== 'lunge') e.rushHitIds = [];
    if (attack === 'lunge') {
      e.chargeTime = e.kind === 'grandfurnace' ? 0.5 : 0.42;
      e.rushHitIds = [];
      e.attackCd = 1.35;
      return;
    }
    if (attack === 'blink') {
      if (!collides(s, e.aimX, e.aimY, e.r, e.id, false)) { e.x = e.aimX; e.y = e.aimY; }
      var landed = targets.slice().sort(function (a, b) { return dist(a, e) - dist(b, e); })[0];
      if (landed) e.facing = Math.atan2(landed.y - e.y, landed.x - e.x);
    }
    if (attack === 'beam') hostileBullet(s, e, e.facing, 155, 6);
    if (attack === 'ring') {
      [-0.42, -0.2, 0, 0.2, 0.42].forEach(function (offset) { hostileBullet(s, e, e.facing + offset, 145, 6); });
    }
    targets.forEach(function (p) {
      if (s.status !== 'playing') return;
      if (attack === 'gust' && storyCone(e, p, 118, 0.7)) storyResolve(s, e, p, true);
      else if (attack === 'slash' && dist(e, p) < e.r + p.r + 30 && storyCone(e, p, 160, 0.9)) storyResolve(s, e, p, false);
      else if (attack === 'blink' && dist(e, p) < e.r + p.r + 26) storyResolve(s, e, p, false);
      else if (attack === 'slam' && dist(e, p) < (e.kind === 'grandfurnace' ? 118 : 100)) storyResolve(s, e, p, false);
      else if (attack === 'vent' && dist(p, { x: e.aimX, y: e.aimY }) < 76) storyResolve(s, e, p, false);
      else if (attack === 'hook' && dist(e, p) < 220 && storyCone(e, p, 230, 0.55)) {
        if (storyResolve(s, e, p, false) === 'hit') {
          var pull = Math.atan2(e.y - p.y, e.x - p.x);
          move(s, p, Math.cos(pull) * 68, Math.sin(pull) * 68, false);
        }
      }
    });
    if (s.status === 'playing' && (attack === 'slam' || attack === 'blink')) {
      var radius = attack === 'blink' ? e.r + 26 : e.kind === 'grandfurnace' ? 118 : 100;
      if (attack === 'blink' && lamp) s.enemies.forEach(function (other) {
        if (other === e || other.hp <= 0 || dist(e, other) > radius + other.r || !friendlyWaveClear(s, e, other)) return;
        var actual = damageEnemy(s, other, 3, null, null);
        event(s, 'environment-hit', { enemyId: other.id, playerId: null, weapon: null, source: 'quake',
          target: 'enemy', amount: actual, x: other.x, y: other.y });
      });
      impactBarrels(s, function (q) { return dist(e, q) <= radius + q.r && friendlyWaveClear(s, e, q); }, lamp);
    }
    if (lamp) s.decoys = s.decoys.filter(function (d) { return d !== lamp; });
    if (attack === 'gust' || attack === 'slash' || attack === 'slam' || attack === 'hook') strikeAllies(s, e, attack);
    e.targetId = null;
    if (e.chargeTime <= 0) e.attackCd = Math.max(e.attackCd, attack === 'beam' || attack === 'ring' ? 1.45 : 1.25);
  }
  function driveStoryCharge(s, e, dt) {
    var speed = e.kind === 'grandfurnace' ? 250 : 310;
    e.chargeTime = Math.max(0, e.chargeTime - dt);
    var dx = e.chargeX * speed * dt, dy = e.chargeY * speed * dt;
    var blocked = collides(s, e.x + dx, e.y + dy, e.r, e.id, false);
    if (!blocked) move(s, e, dx, dy, false);
    var stopped = blocked;
    aliveCombatants(s).forEach(function (p) {
      if (stopped && e.chargeTime <= 0) return;
      if (e.rushHitIds.indexOf(p.id) >= 0 || dist(e, p) > e.r + p.r + 8) return;
      e.rushHitIds.push(p.id);
      if (storyResolve(s, e, p, false) === 'parry') stopped = true;
    });
    strikeAllies(s, e, 'lunge');
    if (stopped || e.chargeTime <= 0) {
      e.chargeTime = 0; e.rushHitIds = [];
      if (e.targetId) s.decoys = s.decoys.filter(function (d) { return d.id !== e.targetId; });
      e.targetId = null;
      if (blocked) e.stun = Math.max(e.stun, 1.05);
      e.attackCd = Math.max(e.attackCd, 1.25);
    }
  }
  function updateStoryKind(s, e, p, dt) {
    e.stagger = Math.max(0, (e.stagger || 0) - dt);
    if (e.stagger > 0) { e.windup = 0; e.chargeTime = 0; return; }
    if (e.kind === 'shadeling' && s.room.dark && storyInLight(s, e)) {
      var light = storyLightOf(s);
      e.windup = 0; e.chargeTime = 0;
      if (light) {
        var awayX = e.x - light.x, awayY = e.y - light.y, span = len(awayX, awayY) || 1;
        e.facing = Math.atan2(awayY, awayX);
        move(s, e, awayX / span * e.speed * dt, awayY / span * e.speed * dt, false);
      }
      return;
    }
    if (e.storyRole === 'damp' && storyInDeepWater(s, e)) {
      e.windup = 0; e.chargeTime = 0; e.attack = '';
      e.stun = Math.max(e.stun, 0.4);
      return;
    }
    if (e.kind === 'listener' && e.storyRole === 'listen' && !s.chapter.alerted) {
      if (p) e.facing = Math.atan2(p.y - e.y, p.x - e.x);
      e.windup = 0;
      return;
    }
    if (e.kind === 'pulseling' && !storyPulseHigh(s)) {
      e.windup = 0; e.chargeTime = 0; e.attack = '';
      return;
    }
    if (!p) return;
    if (e.chargeTime > 0) { driveStoryCharge(s, e, dt); return; }
    if (e.windup > 0) {
      if (e.attack === 'turn' && e.kind === 'listener') {
        if (p) {
          e.aimX = p.x; e.aimY = p.y;
          e.facing = Math.atan2(p.y - e.y, p.x - e.x);
          e.chargeX = Math.cos(e.facing); e.chargeY = Math.sin(e.facing);
        }
        e.windup -= dt;
        if (e.windup <= 0) {
          e.attack = 'lunge';
          e.windup = STORY_WIND.lunge;
          e.rushHitIds = [];
          event(s, 'enemy-windup', { enemyId: e.id, kind: e.kind, attack: 'lunge' });
        }
        return;
      }
      var fullTell = STORY_WIND[e.attack] || 0.85;
      var committed = e.windup <= fullTell * 0.4;
      if (!committed && p && (e.attack === 'slash' || e.attack === 'gust' || e.attack === 'beam' || e.attack === 'hook')) {
        e.aimX = p.x; e.aimY = p.y;
        e.facing = Math.atan2(p.y - e.y, p.x - e.x);
        e.chargeX = Math.cos(e.facing); e.chargeY = Math.sin(e.facing);
      }
      e.windup -= dt;
      if (e.windup <= 0) releaseStoryAttack(s, e);
      return;
    }
    e.attackCd -= dt;
    var desired = e.kind === 'program' || e.kind === 'surveyor' ? 168 : 62;
    var gap = dist(e, p);
    if (gap > desired + 10) {
      var stepX = p.x - e.x, stepY = p.y - e.y, stepLen = len(stepX, stepY) || 1;
      e.facing = Math.atan2(stepY, stepX);
      move(s, e, stepX / stepLen * e.speed * dt, stepY / stepLen * e.speed * dt, false);
    } else e.facing = Math.atan2(p.y - e.y, p.x - e.x);
    var start = e.kind === 'program' || e.kind === 'surveyor' ? 300 : e.kind === 'echoguard' || e.kind === 'wardenblade' ? 210 : 168;
    if (e.attackCd <= 0 && gap < start && !storyBusy(s, e)) beginStoryWindup(s, e, p);
  }
  function updateEnemies(s, dt) {
    var targets = aliveCombatants(s);
    var cartTarget = trainCartTarget(s);
    if (cartTarget) targets.push(cartTarget);
    if (!targets.length) return;
    var readyAt = {}, dispatch = s.exploration && s.exploration.dispatch;
    var litArena = dispatch && dispatch.circuit === 'light' && s.room.index === s.bossIndex;
    if (!s.practice && dt > 0) s.enemies.forEach(function (e) { readyAt[e.id] = e.attackCd - dt; });
    s.enemies.forEach(function (e) {
      if (e.hp <= 0) return;
      if (e.stun > 0) cancelCoreIntercept(e);
      e.flash = Math.max(0, e.flash - dt);       e.stun = Math.max(0, e.stun - dt);
      if (e.stun <= 0) e.washLean = 0;
      e.weakTime = Math.max(0, (e.weakTime || 0) - dt);
      if (e.coreExposed && e.weakTime <= 0) delete e.coreExposed;
      e.shieldOpen = Math.max(0, e.shieldOpen - dt);
      if (!s.practice && dt > 0 && e.ai && e.ai.mode === 'windup' && e.windup <= 0) {
        e.ai.mode = e.kind === 'shield' ? 'guard' : 'approach'; e.ai.time = 0;
      }
      if (e.stun > 0) return;
      if (e.alertRadius && !e.alerted) {
        e.alerted = e.hp < e.maxHp || targets.concat(s.decoys.filter(function (d) {
          return d.kind === 'echo-lamp' && noticesDecoy(e, d);
        })).some(function (q) {
          return dist(e, q) <= e.alertRadius && lineClear(s, e, q, 4);
        });
        if (!e.alerted) return;
      }
      var decoyRange = activeStyles(s).indexOf('phantom') >= 0 ? 760 : 600;
      if (isStory(s) && s.room.dark && s.runBuffs && s.runBuffs.indexOf('decoy') >= 0) decoyRange = 760;
      var decoys = s.decoys.filter(function (d) { return noticesDecoy(e, d) && dist(d, e) < decoyRange && lineClear(s, e, d, 4); });
      var p = (decoys.length ? decoys : targets).slice().sort(function (a, b) { return dist(a, e) - dist(b, e); })[0];
      var human = s.players.p1;
      if ((e.railGuard || e.trainReturner) && p === s.railAlly && human && !human.downed &&
          (e.rhythmCycle === 0 || dist(e, human) < dist(e, p) + 85)) p = human;
      if (isStory(s) && e.storyRole && storyFoe(s, e, p, dt)) return;
      if (isStoryKind(e)) { updateStoryKind(s, e, p, dt); return; }
      if (e.kind === 'lamplighter') {
        e.stagger = Math.max(0, e.stagger - dt);
        if (e.stagger > 0) return;
        var ally = s.enemies.filter(function (q) { return q !== e && q.hp > 0 && q.kind !== 'lamplighter' && q.kind !== 'boss'; })
          .sort(function (a, b) { return dist(a, e) - dist(b, e); })[0];
        var follow = ally || p, desired = ally ? 95 : 60;
        if (dist(e, follow) > desired + 12) {
          e.navTime -= dt;
          if (e.navTime <= 0) { var lampWay = waypoint(s, e, follow); e.navX = lampWay.x; e.navY = lampWay.y; e.navTime = 0.4; }
          var lampDX = e.navX - e.x, lampDY = e.navY - e.y, lampLength = len(lampDX, lampDY) || 1;
          move(s, e, lampDX / lampLength * e.speed * dt, lampDY / lampLength * e.speed * dt, false);
        } else if (ally && dist(e, ally) < 65) {
          var away = Math.atan2(e.y - ally.y, e.x - ally.x);
          move(s, e, Math.cos(away) * e.speed * dt, Math.sin(away) * e.speed * dt, false);
        }
        e.facing = Math.atan2(follow.y - e.y, follow.x - e.x);
        return;
      }
      if (e.timber && isTimber(s)) { updateTimberBoss(s,e,p,dt); return; }
      if (e.kind === 'duelist' || e.kind === 'boss' || e.kind === 'brute' || e.kind === 'pyromancer' || e.kind === 'hookwarden') { updateRhythm(s, e, p, dt); return; }
      if (!s.practice && dt <= 0) return;
      var brain = !s.practice && hasOrdinaryBrain(e) ? ordinaryBrain(s, e) : null;
      var d = dist(e, p), dx = p.x - e.x, dy = p.y - e.y;
      if (litArena && e.kind === 'chaser' && e.windup <= 0 && !decoys.length && d > 96) {
        var light = dist(e, DISPATCH_LIGHTS[0]) < dist(e, DISPATCH_LIGHTS[1]) ? DISPATCH_LIGHTS[0] : DISPATCH_LIGHTS[1];
        e.facing = Math.atan2(light.y - e.y, light.x - e.x);
        if (dist(e, light) > 38) ordinaryWalk(s, e, light, dt, 1.2);
        return;
      }
      if (e.kind === 'charger' && e.chargeTime > 0) {
        e.chargeTime = Math.max(0, e.chargeTime - dt);
        var chargeBlocked = rushMove(s, e, 410 * dt, true);
        var hit = targets.find(function (q) { return dist(e, q) < e.r + q.r + 6; });
        if (hit) { damagePlayer(s, hit, 1, 'charge'); e.chargeTime = 0; }
        if (!s.practice) s.enemies.forEach(function (other) {
          if (dist(e, other) < e.r + other.r + 8) harmAlly(s, e, other, 2);
        });
        if (chargeBlocked) e.chargeTime = 0;
        if (e.chargeTime <= 0) { e.stun = 0.8; e.attackCd = 1.7; }
        particle(s, 'trail', e.x, e.y, { r: e.r, ttl: 0.18, life: 0.18, color: '#f39366' });
        return;
      }
      if (e.windup > 0) {
        e.windup -= dt;
        if (brain) { brain.mode = 'windup'; brain.time = Math.max(0, e.windup); }
        // A charger turns and coils before the lane freezes. A gunner tracks,
        // then holds the aim line, and only then fires along that line.
        if (e.kind === 'charger' && e.attack === 'turn' && e.windup > 0) {
          var turning = aimedMark(s, e, p);
          if (turning) {
            e.aimX = turning.x; e.aimY = turning.y;
            e.facing = Math.atan2(turning.y - e.y, turning.x - e.x);
          }
          if (e.windup <= 0.4) e.attack = 'charge';
        } else if ((e.kind === 'shooter' || e.kind === 'shield') && e.windup > (e.kind === 'shield' ? 0.34 : 0.24)) {
          var aiming = aimedMark(s, e, p);
          if (aiming) {
            e.aimX = aiming.x; e.aimY = aiming.y;
            if (e.kind !== 'shield') e.facing = Math.atan2(aiming.y - e.y, aiming.x - e.x);
          }
        } else if ((e.kind === 'shooter' || e.kind === 'shield') && e.attack === 'aim' && e.windup > 0) e.attack = 'lock';
        if (e.windup <= 0) {
          var angle = Math.atan2(e.aimY - e.y, e.aimX - e.x);
          s.decoys = s.decoys.filter(function (d) { return d.id !== e.targetId; });
          if (e.kind === 'chaser') {
            targets.forEach(function (q) {
              if (dist(e, q) < e.r + q.r + 27 && (s.practice || foxSight(s, e, q, 3)) &&
                  !guardBlock(s, q, e, 1, 'melee', false)) damagePlayer(s, q, 1, 'melee');
            });
            particle(s, 'slash', e.x + Math.cos(angle) * 24, e.y + Math.sin(angle) * 24,
              { r: 40, ttl: 0.2, life: 0.2, color: '#ffb095' });
            e.attackCd = 0.9;
          } else if (e.kind === 'shooter' || e.kind === 'shield') {
            hostileBullet(s, e, angle, e.kind === 'shield' ? 185 : 205); e.attackCd = e.kind === 'shield' ? 1.65 : 1.3;
            if (e.kind === 'shield') e.shieldOpen = 0.6;
          } else if (e.kind === 'charger') {
            e.chargeX = Math.cos(angle); e.chargeY = Math.sin(angle); e.chargeTime = 0.65;
            if (!s.practice) e.rushHitIds = [];
            e.facing = angle; e.attackCd = 1.7;
            event(s, 'charger-charge', { enemyId: e.id });
          } else {
            if (e.attack === 'ring') {
              var count = e.hp < e.maxHp * 0.5 ? 12 : 10;
              for (var j = 0; j < count; j += 1) hostileBullet(s, e, e.phase * 0.23 + j * TAU / count, 170, 7);
            } else {
              [-0.23, 0, 0.23].forEach(function (a) { hostileBullet(s, e, angle + a, 250, 7); });
            }
            e.phase += 1; e.attackCd = e.hp < e.maxHp * 0.5 ? 0.65 : 0.95;
            event(s, 'boss-attack', { attack: e.attack });
          }
          if (brain) {
            e.windup = 0;
            brain.mode = e.kind === 'shooter' ? 'reposition' : 'recover';
            brain.time = e.kind === 'chaser' ? 0.22 : 0.6;
          }
        }
        return;
      }
      e.attackCd -= dt;
      if (brain) { updateOrdinaryBrain(s, e, p, dt, targets, readyAt); return; }
      var inRange = e.kind === 'chaser' ? d < 64 : e.kind === 'charger' ? d < 520 && lineClear(s, e, p, e.r) :
        e.kind === 'boss' ? d < 900 : d < 460 && lineClear(s, e, p, 5);
      if (e.attackCd <= 0 && inRange && (s.practice || ordinaryPermit(s, e, p, targets, readyAt))) {
        e.windup = e.kind === 'chaser' ? 0.36 : e.kind === 'shooter' ? 0.6 : e.kind === 'shield' ? 0.85 : e.kind === 'charger' ? 0.85 : 0.78;
        e.aimX = p.x; e.aimY = p.y;
        e.targetId = p.id;
        if (e.kind !== 'shield') e.facing = Math.atan2(dy, dx);
        e.attack = e.kind === 'charger' ? 'turn' : e.kind === 'boss' && e.phase % 2 === 0 ? 'ring' : 'aim';
        event(s, 'enemy-windup', { enemyId: e.id, kind: e.kind, attack: e.attack });
        return;
      }
      var wantsMove = e.kind === 'chaser' ? d > 45 : e.kind === 'charger' ? d > 220 || !lineClear(s, e, p, e.r) :
        e.kind === 'boss' ? d > 275 : d > 275 || !lineClear(s, e, p, 5);
      if (wantsMove) {
        e.navTime -= dt;
        if (e.navTime <= 0) {
          var wp = waypoint(s, e, p); e.navX = wp.x; e.navY = wp.y; e.navTime = 0.4;
        }
        dx = e.navX - e.x; dy = e.navY - e.y;
        var l = len(dx, dy) || 1;
        if (e.kind !== 'shield') e.facing = Math.atan2(dy, dx);
        move(s, e, dx / l * e.speed * dt, dy / l * e.speed * dt, false);
      } else if (e.kind !== 'shield') e.facing = Math.atan2(dy, dx);
      if (e.kind === 'shield') {
        var delta = Math.atan2(Math.sin(Math.atan2(p.y - e.y, p.x - e.x) - e.facing),
          Math.cos(Math.atan2(p.y - e.y, p.x - e.x) - e.facing));
        e.facing += clamp(delta, -1.15 * dt, 1.15 * dt);
      }
    });
  }
  function hookPull(s, entity, anchor, limit, caster, playerId, target) {
    var distance = dist(entity, anchor), gap = Math.max(0, distance - entity.r - anchor.r - 12);
    var amount = Math.min(limit, gap), dx = (anchor.x - entity.x) / (distance || 1), dy = (anchor.y - entity.y) / (distance || 1);
    var count = Math.max(1, Math.ceil(amount / 6)), x = entity.x, y = entity.y;
    // Tension follows one straight swept path. Stop at the first solid object;
    // sliding along a wall would quietly pull someone around its corner.
    for (var i = 0; i < count; i += 1) {
      var nextX = entity.x + dx * amount / count, nextY = entity.y + dy * amount / count;
      if (collides(s, nextX, nextY, entity.r, entity.id, false)) break;
      entity.x = nextX; entity.y = nextY;
    }
    var cue = { enemyId: caster.id, playerId: playerId || null, target: target,
      amount: len(entity.x - x, entity.y - y), x: entity.x, y: entity.y };
    if (target === 'prop') cue.propId = entity.id;
    event(s, 'hook-pull', cue);
  }
  function fireballAlly(s, b, fromX, fromY) {
    var dx = b.x - fromX, dy = b.y - fromY, lengthSquared = dx * dx + dy * dy, first = null, firstTime = Infinity;
    s.enemies.forEach(function (other) {
      if (other.hp <= 0 || other.id === b.owner) return;
      var ox = fromX - other.x, oy = fromY - other.y, radius = b.r + other.r;
      var c = ox * ox + oy * oy - radius * radius, time = 0;
      if (c > 0) {
        if (lengthSquared <= 0) return;
        var projection = ox * dx + oy * dy, discriminant = projection * projection - lengthSquared * c;
        if (discriminant < 0) return;
        time = (-projection - Math.sqrt(discriminant)) / lengthSquared;
        if (time < 0 || time > 1) return;
      }
      if (!foxSight(s, { x: fromX + dx * time, y: fromY + dy * time, id: b.id }, other, 3)) return;
      if (time < firstTime || time === firstTime && (!first || other.id < first.id)) { first = other; firstTime = time; }
    });
    return first;
  }
  function updateBullets(s, dt) {
    var pushes = [];
    s.bullets.forEach(function (b) {
      if (b.dead) return;
      b.ttl -= dt;
      var hookCaster = b.hook && s.enemies.find(function (e) { return e.id === b.owner && (e.kind === 'hookwarden' || e.timber && isTimber(s)) && e.hp > 0; });
      if (b.hook && (b.ttl <= 0 || !hookCaster)) { b.dead = true; return; }
      var n = Math.max(1, Math.ceil(len(b.vx, b.vy) * dt / 10));
      for (var stepIndex = 0; stepIndex < n && !b.dead; stepIndex += 1) {
        var fromX = b.x, fromY = b.y;
        b.x += b.vx * dt / n; b.y += b.vy * dt / n;
        if (b.hook && hookCaster.timber && s.walls.some(function(w){return w.timberCart && circleRect(b,w);})) { burst(s,'spark',b.x,b.y,'#f5d194',10);jamTimber(s,hookCaster,null); b.dead=true; break; }
        if (b.hook && !lineClear(s, hookCaster, b, 3)) { b.dead = true; break; }
        if (b.x < 25 || b.x > W - 25 || b.y < 25 || b.y > H - 25 ||
            s.walls.some(function (w) { return circleRect(b, w); }) ||
            s.doors.some(function (door) { return door.locked && circleRect(b, door); })) {
          b.dead = true; burst(s, 'spark', b.x, b.y, '#c7c5a8', 2); break;
        }
        var hitProp = s.props.find(function (p) { return solidProp(p) && p.carriedBy !== b.owner &&
          dist(p, b) < p.r + b.r; });
        if (hitProp) {
          b.dead = true;
          if (b.railAlly) { burst(s, 'spark', b.x, b.y, '#d6b783', 2); break; }
          if (b.hook) {
            if (!hitProp.carriedBy && !hitProp.thrown && !hitProp.eventSeal) hookPull(s, hitProp, hookCaster, 175, hookCaster, null, 'prop');
            break;
          }
          if (hitProp.kind === 'barrel') explode(s, hitProp, b.owner, b.fireball ? 'fireball' : 'explosion');
          else {
            hitProp.hp -= b.damage;
            burst(s, 'wood', b.x, b.y, '#d6a971', 4);
            if (hitProp.hp <= 0) {
              destroyCrate(s, hitProp);
            }
          }
          break;
        }
        if (b.friendly) {
          var foe = s.enemies.find(function (e) { return e.hp > 0 && (!b.hitIds || b.hitIds.indexOf(e.id) < 0) && dist(e, b) < e.r + b.r; });
          if (foe) {
            var front = foe.kind === 'shield' && foe.stun <= 0 && foe.shieldOpen <= 0 &&
              Math.cos(Math.atan2(b.y - foe.y, b.x - foe.x) - foe.facing) > 0.5;
            if (front) { b.dead = true; burst(s, 'spark', b.x, b.y, '#a9d7ff', 3); }
            else if (b.railAlly) {
              var assist = foe.railGuard || foe.trainReturner ? Math.min(b.damage, foe.hp - 1) : Math.min(b.damage, foe.hp);
              if (assist > 0) damageEnemy(s, foe, assist, null, 'pistol');
              b.dead = true;
            }
            else {
              var weakShot = b.weapon === 'pistol' && foe.weakTime > 0 && !foe.coreExposed, amount = b.damage + (weakShot ? 2 : 0);
              var actual = damageEnemy(s, foe, amount, b.owner, b.weapon || null, weakShot);
              if (weakShot) {
                foe.weakTime = 0;
                event(s, 'weakpoint-hit', { enemyId: foe.id, playerId: partyPlayers(s)[b.owner] ? b.owner : null,
                  weapon: 'pistol', amount: actual, source: 'pistol', x: foe.x, y: foe.y });
              }
              // Tempering belongs to the volley, including a piercing shot.
              // Once its chosen pellet lands, later pierced victims get base damage.
              if ((b.weapon === 'pistol' || b.weapon === 'scatter') && b.damage > 1) b.damage -= 1;
              if (b.weapon === 'scatter' && foe.hp > 0 && len(foe.x - b.originX, foe.y - b.originY) <= 190 &&
                  (foe.scatterVolleys || []).indexOf(b.volleyId) < 0) {
                foe.lastScatterVolley = b.volleyId; foe.scatterVolleys = (foe.scatterVolleys || []).concat(b.volleyId).slice(-8);
                pushes.push({ enemy: foe, bullet: b });
              }
              b.hitIds = b.hitIds || []; b.hitIds.push(foe.id);
              b.hitsLeft = (b.hitsLeft || 1) - 1; b.dead = b.hitsLeft <= 0;
            }
          }
        } else {
          var shadow = s.decoys.find(function (d) { return dist(d, b) < d.r + b.r; });
          if (shadow) { s.decoys = s.decoys.filter(function (d) { return d.id !== shadow.id; }); b.dead = true; }
          var target = !b.dead && aliveCombatants(s).find(function (p) { return dist(p, b) < p.r + b.r + (b.fireball ? 9 : 0); });
          if (target) {
            if (b.hook) {
              if (target.guardWindow > 0 && target.guarding && target.invuln <= 0.3 && facingEnemy(target, b)) {
                var rangedHook = target.activeSlot === 'ranged';
                if (rangedHook && !guardBlock(s, target, b, b.damage, 'hook', true)) { b.dead = true; break; }
                if (!target.downed) {
                  grantCounter(s, target, hookCaster, 'parry', rangedHook);
                  if (hookCaster.timber) jamTimber(s,hookCaster,target.id);
                  else { hookPull(s, hookCaster, target, 360, hookCaster, target.id, 'enemy');
                    hookCaster.rhythm = null; hookCaster.stagger = Math.max(hookCaster.stagger, 1.3); hookCaster.attackCd = 0.8; }
                  event(s, 'hook-reflected', { enemyId: hookCaster.id, playerId: target.id, x: target.x, y: target.y });
                }
              } else if (!guardBlock(s, target, b, b.damage, 'hook', false)) {
                var protectedByWard = target.ward > 0;
                if (damagePlayer(s, target, b.damage, 'hook') && !protectedByWard && !target.downed) {
                  hookPull(s, target, hookCaster, 150, hookCaster, target.id, 'player');
                }
              }
              b.dead = true; break;
            }
            if (b.fireball && target.guardWindow > 0 && target.guarding && target.invuln <= 0.3 && facingEnemy(target, b)) {
              var rangedReflection = target.activeSlot === 'ranged';
              if (rangedReflection && !guardBlock(s, target, b, b.damage, 'fireball', true)) { b.dead = true; break; }
              if (target.downed) { b.dead = true; break; }
              var caster = s.enemies.find(function (e) { return e.id === b.owner && e.hp > 0; });
              var angle = caster ? Math.atan2(caster.y - b.y, caster.x - b.x) : Math.atan2(-b.vy, -b.vx);
              b.friendly = true; b.owner = target.id; b.vx = Math.cos(angle) * 390; b.vy = Math.sin(angle) * 390;
              b.damage = 7; b.color = '#aaffdf'; b.hitsLeft = 1; b.hitIds = []; b.ttl = 3;
              if (caster) grantCounter(s, target, caster, 'parry', rangedReflection);
              else target.guardWindow = 0;
              event(s, 'fireball-reflected', { playerId: target.id, enemyId: caster ? caster.id : null, x: b.x, y: b.y });
              break;
            }
            if (dist(target, b) < target.r + b.r) {
              if (b.fireball || !guardBlock(s, target, b, b.damage, 'bullet', false)) damagePlayer(s, target, b.damage, 'bullet');
              b.dead = true;
            }
          }
          if (!b.dead && trainCartHere(s) && s.chapter.started && !s.chapter.unloaded && circleRect(b, trainCartBody(s.chapter.cart))) {
            damageTrainCart(s, 1, 'bullet'); b.dead = true;
          }
          // Player reflection and decoy interception retain their existing
          // priority. Only an unreflected fireball can strike its own side;
          // a single swept first contact consumes it, rather than an area blast.
          if (!s.practice && s.status === 'playing' && b.fireball && !b.dead && !b.friendly) {
            var ally = fireballAlly(s, b, fromX, fromY);
            if (ally) {
              var friendlyDamage = damageEnemy(s, ally, 4, null, null);
              event(s, 'environment-hit', { enemyId: ally.id, playerId: null, weapon: null, source: 'fireball',
                target: 'enemy', amount: friendlyDamage, x: ally.x, y: ally.y });
              burst(s, 'spark', b.x, b.y, '#f1b07b', 5); b.dead = true;
            }
          }
        }
      }
      if (b.ttl <= 0) b.dead = true;
    });
    // Resolve knockback after this tick's pellet collisions, so one pellet's
    // impact does not erase damage from the rest of its simultaneous volley.
    pushes.forEach(function (entry) {
      var foe = entry.enemy, b = entry.bullet;
      if (foe.hp <= 0) return;
      var boss = foe.kind === 'boss' || foe.huntTarget, elite = foe.elite || /^(duelist|brute|pyromancer|hookwarden)$/.test(foe.kind);
      var amount = boss ? 12 : elite ? 20 : 45, angle = Math.atan2(b.vy, b.vx);
      var x = foe.x, y = foe.y;
      move(s, foe, Math.cos(angle) * amount, Math.sin(angle) * amount, false);
      if (!boss && !elite) foe.stun = Math.max(foe.stun, 0.2);
      event(s, 'scatter-push', { enemyId: foe.id, playerId: partyPlayers(s)[b.owner] ? b.owner : null, weapon: 'scatter',
        volleyId: b.volleyId, amount: len(foe.x - x, foe.y - y), x: foe.x, y: foe.y });
    });
    s.bullets = s.bullets.filter(function (b) {
      return !b.dead && (!b.hook || s.enemies.some(function (e) { return e.id === b.owner && (e.kind === 'hookwarden' || e.timber && isTimber(s)) && e.hp > 0; }));
    });
    if (s.bullets.length > 160) s.bullets.splice(0, s.bullets.length - 160);
    s.enemies = s.enemies.filter(function (e) { return e.hp > 0; });
  }
  function catchCore(s, core) {
    var catcher = alivePlayers(s).find(function (p) {
      return !p.carry && p.guarding && !(p.id === core.thrower && core.catchLock > 0) &&
        dist(p, core) < p.r + core.r + 16 && lineClear(s, p, core, 3);
    });
    if (!catcher) return false;
    var perfect = catcher.guardWindow > 0;
    catcher.carry = core.id; core.carriedBy = catcher.id;
    core.thrown = false; core.vx = 0; core.vy = 0; core.flightTime = 0; core.catchLock = 0;
    catcher.guarding = false; catcher.guardWindow = 0;
    activateRelayAlarm(s);
    s.relay.catches += 1;
    if (perfect) { s.relay.perfectCatches += 1; catcher.relayBoost = 3; }
    event(s, 'core-catch', { playerId: catcher.id, propId: core.id, x: catcher.x, y: catcher.y, perfect: perfect });
    burst(s, 'spark', catcher.x, catcher.y, perfect ? '#fff0ac' : '#9cf3df', perfect ? 12 : 6);
    updateCarries(s); return true;
  }
  function updateCore(s, core, dt) {
    core.destroyed = false; core.lit = false; core.fuse = 0;
    core.knockCd = Math.max(0, finite(core.knockCd, 0) - dt);
    core.catchLock = Math.max(0, finite(core.catchLock, 0) - dt);
    if (core.carriedBy) return;
    if (!core.thrown && core.knockCd <= 0) {
      var knocker = s.enemies.find(function (e) {
        return e.hp > 0 && e.stun <= 0 && e.stagger <= 0 && dist(e, core) < e.r + core.r + 12;
      });
      if (knocker) {
        var away = Math.atan2(core.y - knocker.y, core.x - knocker.x);
        core.vx = Math.cos(away) * 175; core.vy = Math.sin(away) * 175;
        core.thrown = true; core.flightTime = 0.7; core.knockCd = 1.2;
        core.thrower = null; core.hitIds = [knocker.id];
        event(s, 'core-knock', { enemyId: knocker.id, propId: core.id, x: core.x, y: core.y });
      }
    }
    if (!core.thrown) return;
    core.flightTime = Math.max(0, core.flightTime - dt);
    var parts = Math.max(1, Math.ceil(Math.max(Math.abs(core.vx * dt), Math.abs(core.vy * dt)) / 6));
    if (catchCore(s, core)) return;
    for (var i = 0; i < parts && core.thrown; i += 1) {
      var dx = core.vx * dt / parts, dy = core.vy * dt / parts;
      if (!collides(s, core.x + dx, core.y, core.r, core.id, false)) core.x += dx;
      else core.vx *= -0.45;
      if (!collides(s, core.x, core.y + dy, core.r, core.id, false)) core.y += dy;
      else core.vy *= -0.45;
      if (catchCore(s, core)) return;
      var foe = s.enemies.find(function (e) {
        return e.hp > 0 && core.hitIds.indexOf(e.id) < 0 && dist(e, core) < e.r + core.r;
      });
      if (foe) {
        core.hitIds.push(foe.id); foe.stun = Math.max(foe.stun, 0.8); foe.stagger = Math.max(foe.stagger, 0.8);
        foe.rhythm = null; foe.windup = 0; foe.chargeTime = 0;
        if (core.thrower) damageEnemy(s, foe, 2, core.thrower, null);
        core.vx *= -0.32; core.vy *= -0.32; core.knockCd = 1.2;
        core.flightTime = Math.min(core.flightTime, 0.5);
        event(s, 'core-knock', { enemyId: foe.id, propId: core.id, x: core.x, y: core.y });
      }
    }
    core.vx *= Math.pow(0.34, dt); core.vy *= Math.pow(0.34, dt);
    if (core.flightTime <= 0 || len(core.vx, core.vy) < 35) {
      core.thrown = false; core.flightTime = 0; core.vx = 0; core.vy = 0;
    }
  }
  function updateProps(s, dt) {
    s.props.forEach(function (p) {
      if (p.hookTrapUntil && p.hookTrapUntil <= s.time) delete p.hookTrapUntil;
      if (p.kind === 'core' && s.relay) { updateCore(s, p, dt); return; }
      if (p.destroyed || p.carriedBy) return;
      if (p.thrown) {
        var oldX = p.x, oldY = p.y;
        var fullX = p.vx * dt, fullY = p.vy * dt;
        move(s, p, fullX, fullY, true);
        var collided = Math.abs(p.x - oldX - fullX) > 0.1 || Math.abs(p.y - oldY - fullY) > 0.1;
        var hit = s.enemies.some(function (e) { return e.hp > 0 && dist(e, p) < e.r + p.r; });
        p.vx *= Math.pow(0.45, dt); p.vy *= Math.pow(0.45, dt);
        if (collided || hit) explode(s, p, p.thrower || null);
      }
      if (p.lit && !p.destroyed) {
        p.fuse -= dt;
        if (p.fuse <= 0) explode(s, p, p.thrower || null);
      }
    });
    s.props = s.props.filter(function (p) { return !p.destroyed; });
    s.switches.forEach(function (sw) {
      sw.pressed = s.props.some(function (p) {
        return p.kind === 'crate' && !p.carriedBy && !p.thrown && dist(p, sw) < sw.r + 7;
      });
      if (sw.pressed && !s.secretOpened) {
        s.secretOpened = true; s.rooms[5].discovered = true;
        s.message = '星纹暗门已开启！'; s.messageTime = 3;
        event(s, 'secret-open'); burst(s, 'secret', 814, 163, '#f9d77f', 20);
      }
    });
    if (s.mode !== 'random' && s.room.index === 4 && s.secretOpened) {
      s.portals.forEach(function (p) { if (p.secret) p.active = true; });
      s.doors.forEach(function (d) { if (d.secret) d.locked = false; });
    }
  }
  function collectPickups(s) {
    s.pickups = s.pickups.filter(function (item) {
      var p = alivePlayers(s).find(function (q) { return q.hp < q.maxHp && dist(q, item) < q.r + item.r + 8; });
      if (!p) return true;
      p.hp = Math.min(p.maxHp, p.hp + item.amount);
      event(s, 'heal', { playerId: p.id, amount: item.amount });
      burst(s, 'heal', p.x, p.y, '#8ce6b0', 9);
      return false;
    });
  }
  function getHint(s, playerId) {
    if (s.playerRooms && s.players[playerId || 'p1'] && s.playerRooms[playerId || 'p1'] !== s.room.index) {
      return getHint(viewForPlayer(s, playerId || 'p1'), playerId);
    }
    var p = s.players[playerId || 'p1'];
    if (!p) return '';
    if (p.downed) return '等待搭档靠近按 E 救援';
    var buddy = Object.keys(s.players).map(function (key) { return s.players[key]; })
      .find(function (q) { return q.downed && q.id !== p.id && dist(q, p) < 78 &&
        (!s.playerRooms || s.playerRooms[q.id] === s.room.index); });
    if (buddy) return 'E · 救起搭档';
    var held = s.props.find(function (q) { return q.id === p.carry; });
    if (held && held.kind === 'core') {
      if (s.room.index === s.relay.extractionRoom && s.interactables.some(function (q) {
        return q.kind === 'relay-extraction' && dist(p, q) < 76;
      })) return 'E · 交付炉芯';
      return 'E · 朝瞄准方向投掷炉芯';
    }
    if (held && held.kind === 'water' && held.charges < 3 &&
        s.fountains.some(function (f) { return dist(p, f) < 78; })) return 'E · 在泉眼补满水桶';
    if (held) return held.kind === 'water' ? (held.charges ? 'E · 朝瞄准方向浇水并放下' : '空桶：带回蓝色泉眼按 E 补水') :
      held.kind === 'barrel' ? 'E · 投掷炸药桶' : 'E · 放下木箱';
    var special = s.interactables.filter(function (q) { return !q.used && q.kind !== 'relay-extraction' &&
      !(q.kind === 'rescue-survivor' && s.rescue.guide === p.id) && dist(p, q) < 76; })
      .sort(function (a, b) { return dist(p, a) - dist(p, b); })[0];
    if (special) {
      if (special.kind === 'dispatch-light' || special.kind === 'dispatch-vent') {
        var dispatch = s.exploration && s.exploration.dispatch;
        var choice = special.kind === 'dispatch-light' ? 'light' : 'vent';
        if (dispatch && dispatch.circuit === choice) return choice === 'light' ? '照明线已接通' : '排风线已接通';
        if (dispatch && dispatch.circuit !== 'off' && s.time - dispatch.changedAt < DISPATCH_SWITCH_DELAY) return '线路切换中';
      }
      if (!special.active && ['chapter-sluice', 'chapter-wash', 'timber-brake', 'rail-route', 'route-winch'].indexOf(special.kind) >= 0) return special.description || '';
      if (!special.active && isTrainChapter(s) && special.kind.indexOf('train-') === 0) return special.description || '';
      if (!special.active && isStory(s) && special.kind.indexOf('story-') === 0 && special.description) return special.description;
      if (special.kind === 'rescue-extract' && (!special.active || s.rescue.guide !== p.id)) return special.active ? '让护送伤员的人确认撤离' : special.description;
      if (!special.active) return special.kind === 'refuge-relic' ? '遗物已齐全，可在另一盏灯旁歇息' : special.kind === 'chapter-fire' ? '炉心仍在暴走' :
        special.kind === 'timber-extraction' ? '先救出工人，让吊木守卫停下来' :
        special.kind === 'chapter-lamp' ? '归途灯还缺火种' : special.kind === 'cache' ? '先清理守卫，再按 E 搜索补给箱' :
        special.kind === 'extraction' ? '补给尚未齐全：返回前 3 间房搜索蓝箱' : '守住当前波次后可操作信标';
      return 'E · ' + special.label + (special.kind === 'relic' && s.mode !== 'random' ? '（同组只能选一件）' : '');
    }
    var near = s.props.filter(function (q) { return !q.destroyed && !q.carriedBy && !q.thrown && !storyFloatProp(q) &&
      dist(p, q) < 74; })
      .sort(function (a, b) { return dist(p, a) - dist(p, b); })[0];
    if (near) return 'E · 搬起' + ({ crate: '木箱', barrel: '炸药桶', water: '水桶', core: '炉芯' })[near.kind];
    if (s.mode === 'relay' && s.props.some(function (q) { return q.kind === 'core' && q.thrown && dist(p, q) < 190; })) return 'K / 右键 · 接住炉芯';
    var gate = s.portals.find(function (g) { return g.active && dist(p, g) < 85; });
    if (gate && !rescuePortalReady(s, p)) return '等伤员跟上，再过门';
    if (gate) return '踏入光门 / E · ' + gate.label;
    return ['random', 'relay', 'hunt', 'chapter', 'rescue'].indexOf(s.mode) >= 0 ? '' : s.hint;
  }
  function stepRoom(s, inputs, dt) {
    if (!s || s.status !== 'playing') return s;
    dt = clamp(finite(Number(dt), 1 / 60), 0, 0.05);
    inputs = inputs || {};
    s.events = []; s.time += dt; s.elapsed += dt;
    s.combatEvents = (s.combatEvents || []).filter(function (entry) { return s.time - entry.time <= 2; }).slice(-24);
    s.travelCd = Math.max(0, s.travelCd - dt); s.messageTime = Math.max(0, s.messageTime - dt);
    var roomBefore = s.room.index;
    updateChapterOpening(s, dt);
    if (railAllyHere(s)) {
      advanceRailStun(s.railAlly, dt);
      shockRailCombatant(s, s.railAlly);
    }
    Object.keys(s.players).forEach(function (key) {
      if (s._split) s._split.actor = key;
      var p = s.players[key], input = inputs[key] || {};
      var dashEdge = !!input.dash && !p.prevDash, interactEdge = !!input.interact && !p.prevInteract;
      var guardEdge = !!input.guardPulse || !!input.guard && !p.prevGuard, shootEdge = !!input.shoot && !p.prevShoot;
      var switchEdge = !!input.switchPulse || !!input.switchWeapon && !p.prevSwitch;
      p.prevDash = !!input.dash; p.prevInteract = !!input.interact;
      p.prevGuard = !!input.guard; p.prevShoot = !!input.shoot; p.prevSwitch = !!input.switchWeapon;
      var oldX = p.x, oldY = p.y;
      p.invuln = Math.max(0, p.invuln - dt); p.dashCd = Math.max(0, p.dashCd - dt);
      p.fireCd = Math.max(0, p.fireCd - dt);
      p.switchCd = Math.max(0, p.switchCd - dt);
      p.guardWindow = Math.max(0, p.guardWindow - dt); p.guardCd = Math.max(0, p.guardCd - dt);
      p.guardStrain = Math.max(0, p.guardStrain - dt * 0.5);
      p.guardAttackLock = Math.max(0, p.guardAttackLock - dt);
      p.dashWindow = Math.max(0, p.dashWindow - dt); p.meleeTime = Math.max(0, p.meleeTime - dt);
      p.counterTime = Math.max(0, p.counterTime - dt);
      p.relayBoost = Math.max(0, finite(p.relayBoost, 0) - dt);
      if (p.hookProp) {
        var attached = hookedProp(s, p);
        p.hookTime -= dt;
        if (!attached || p.hookTime <= 0 || p.dashTime <= 0 && dist(p, attached) > HOOK_TETHER) clearPropHook(p);
      }
      if (p.counterTime <= 0 || !s.enemies.some(function (e) { return e.id === p.counterEnemy && e.hp > 0; })) {
        p.counterTime = 0; p.counterEnemy = null; p.counterKind = '';
      }
      if (!input.guard) p.guardLoad = Math.max(0, p.guardLoad - dt * 0.7);
      var stunned = advanceRailStun(p, dt);
      if (p.downed || shockRailCombatant(s, p) || stunned) return;
      var switched = switchEdge && switchWeapon(s, p);
      var aimX = finite(Number(input.aimX), p.x + Math.cos(p.facing) * 100);
      var aimY = finite(Number(input.aimY), p.y + Math.sin(p.facing) * 100);
      if (len(aimX - p.x, aimY - p.y) > 2) p.facing = Math.atan2(aimY - p.y, aimX - p.x);
      var mx = clamp(finite(Number(input.mx), 0), -1, 1), my = clamp(finite(Number(input.my), 0), -1, 1);
      var magnitude = len(mx, my);
      if (magnitude > 1) { mx /= magnitude; my /= magnitude; }
      if (!switched && guardEdge && p.guardCd <= 0 && p.guardAttackLock <= 0 && p.dashTime <= 0 && !p.carry) {
        p.guardWindow = 0.38; p.guardStrain = 0; p.guardCd = 0.2;
      }
      if (p.guardWindow > 0) faceGuardThreat(s, p);
      p.guarding = (!!input.guard || p.guardWindow > 0) && p.guardCd < 0.5 && p.guardAttackLock <= 0 && p.dashTime <= 0 && !p.carry;
      p.sneaking = (!!input.guard || p.guardWindow > 0) && p.dashTime <= 0;
      if (dashEdge && p.dashCd <= 0) {
        var dashAngle = p.hookProp && attached ? Math.atan2(p.y - attached.y, p.x - attached.x) : p.facing;
        p.dashX = magnitude > 0.1 ? mx / (len(mx, my) || 1) : Math.cos(dashAngle);
        p.dashY = magnitude > 0.1 ? my / (len(mx, my) || 1) : Math.sin(dashAngle);
        p.dashTime = 0.17; p.dashCd = s.runBuffs.indexOf('swift') >= 0 ? 0.75 : hasPreparation(s, key, 'stride') ? 1 : 1.15; p.invuln = Math.max(p.invuln, 0.3);
        p.dashOriginX = p.x; p.dashOriginY = p.y; p.dashWindow = 0.28; p.guarding = false; p.guardWindow = 0; p.sneaking = false;
        if (p.hookProp) p.hookTime = Math.max(p.hookTime, 0.25);
        event(s, 'dash', { playerId: key, x: p.x, y: p.y });
        huntNoise(s, 2, p.x, p.y);
      }
      if (p.dashTime > 0) {
        p.dashTime = Math.max(0, p.dashTime - dt);
        var dashSpeed = s.mode === 'relay' && p.carry === s.relay.coreId ? 380 : 570;
        move(s, p, p.dashX * dashSpeed * dt, p.dashY * dashSpeed * dt, false);
        if (p.hookProp && (p.dashTime <= 0 || p.railStun > 0)) dragHookedProp(s, p);
        if (p.railStun > 0) return;
        particle(s, 'trail', p.x, p.y, { r: p.r, ttl: 0.2, life: 0.2, color: p.color });
      } else {
        var held = s.props.find(function (q) { return q.id === p.carry; });
        var speed = held ? held.kind === 'crate' ? 128 : 155 : 195;
        if (s.runBuffs.indexOf('swift') >= 0) speed *= 1.15;
        if (p.relayBoost > 0) speed *= 1.2;
        if (p.sneaking) speed *= 0.55;
        if (isStory(s) && storyInDeepWater(s, p)) speed *= 0.62;
        if (isStory(s) && s.chapter.link < 2 && s.enemies.some(function (e) { return e.storyRole === 'scan' && e.hp > 0 && dist(e, p) < 240; })) speed *= 0.72;
        if (s.mode === 'random' && s.room && s.room.mood === 'flood') speed *= 0.82;
        if (s.rescue && s.rescue.guide === key) speed *= 0.84;
        if (rescueWater(s, p)) speed *= 0.72;
        move(s, p, mx * speed * dt, my * speed * dt, false);
      }
      if (p.railStun > 0) return;
      var usedCounter = shootEdge && p.activeSlot === 'melee' && p.counterTime > 0 && !p.carry && meleeAttack(s, p, true);
      if (p.railStun > 0) return;
      if (!usedCounter && input.shoot && p.fireCd <= 0 && !p.guarding && !p.carry) {
        if (p.activeSlot === 'melee') meleeAttack(s, p, false); else shoot(s, p, aimX, aimY);
      }
      p.vx = dt > 0 ? (p.x - oldX) / dt : 0; p.vy = dt > 0 ? (p.y - oldY) / dt : 0;
      p.moving = Math.abs(p.vx) + Math.abs(p.vy) > 1;
      if (isStory(s) && s.room.listen && !s.chapter.alerted) {
        var heard = !!input.shoot || p.dashTime > 0 || (p.moving && !p.sneaking);
        var earshot = !!input.shoot || p.dashTime > 0 ? 340 : hasPreparation(s, key, 'quietSole') ? 96 : 230;
        if (heard && s.enemies.some(function (e) { return e.storyRole === 'listen' && e.hp > 0 && dist(e, p) < earshot; })) {
          s.chapter.alerted = true;
          s.message = '声音惊动了巡卫。隐藏的门不会再开。'; s.messageTime = 4;
        }
      }
      if (s.mode === 'hunt' && p.moving && !p.sneaking && p.dashTime <= 0 && s.time - (s.hunt.stepAt[key] || 0) >= 0.85) {
        s.hunt.stepAt[key] = s.time; huntNoise(s, 1, p.x, p.y);
      }
      if (interactEdge) interact(s, key);
    });
    if (s._split) delete s._split.actor;
    if (s.room.index !== roomBefore) return s;
    updateCarries(s); updateProps(s, dt);
    if (!s._split || s._split.advanceGlobals) { updateHunt(s, dt); updateTimber(s, dt); }
    else if (s.mode === 'hunt' && s.hunt.targetRoom === s.room.index) updateHunt(s, 0);
    updateRailChapter(s, dt); advanceTrainChapter(s, dt); updateStory(s, dt); updateRescue(s, dt);
    updateEnemies(s, dt); updateDispatchVent(s); updateRailAlly(s, dt); updateBullets(s, dt); updateCompanions(s, dt);
    if (s.status !== 'playing') return s;
    aliveCombatants(s).forEach(function (p) {
      if (s.fires.some(function (f) { return f.active && dist(f, p) < f.r + p.r - 5; })) damagePlayer(s, p, 1, 'fire');
    });
    s.decoys = s.decoys.filter(function (d) { d.ttl -= dt; return d.ttl > 0; });
    collectPickups(s); updateRoomEvent(s); updateHoldout(s, dt); refreshProgress(s);
    s.particles = s.particles.filter(function (fx) {
      fx.ttl -= dt; fx.x += fx.vx * dt; fx.y += fx.vy * dt; return fx.ttl > 0;
    });
    if (s.status === 'playing' && s.travelCd <= 0) {
      var traveler = null;
      var gate = s.portals.find(function (portal) {
        if (!portal.active) return false;
        traveler = alivePlayers(s).find(function (p) {
          return !(p.railStun > 0) && playerTravelReady(s, p.id) && dist(p, portal) < portal.r + 1;
        });
        return !!traveler;
      });
      if (gate) enterRoom(s, gate.target, false, traveler.id);
    }
    return s;
  }
  function step(s, inputs, dt) {
    if (!s || !s.playerRooms) return stepRoom(s, inputs, dt);
    if (s.status !== 'playing') return s;
    dt = clamp(finite(Number(dt), 1 / 60), 0, 0.05);
    var split = s._split, all = s.players, companions = s.companions;
    var originalTime = s.time, originalElapsed = s.elapsed;
    if (s.travelCd !== split.displayTravelCd && Number.isFinite(s.travelCd)) {
      Object.keys(all).forEach(function (key) {
        if (s.playerRooms[key] === s.room.index) split.cooldowns[key] = Math.max(0, s.travelCd);
      });
    }
    cacheSplitScene(s);
    split.allPlayers = all; split.allCompanions = companions;
    split.pending = {}; delete split.pendingAlly; delete split.pendingCart; split.active = true;
    Object.keys(all).forEach(function (key) {
      split.cooldowns[key] = Math.max(0, (split.cooldowns[key] || 0) - dt);
    });
    var occupied = Object.keys(all).map(function (key) { return s.playerRooms[key]; })
      .filter(function (index, i, values) { return values.indexOf(index) === i; });
    if (s.railAlly && occupied.indexOf(s.railAlly.roomIndex) < 0) occupied.push(s.railAlly.roomIndex);
    if (isTrainChapter(s) && occupied.indexOf(s.chapter.cart.roomIndex) < 0) occupied.push(s.chapter.cart.roomIndex);
    for (var i = 0; i < occupied.length && s.status === 'playing'; i += 1) {
      var index = occupied[i];
      s.players = splitPlayers(s, index);
      s.companions = companions.filter(function (fox) { return s.playerRooms[fox.ownerId] === index; });
      selectSplitScene(s, index);
      s.time = originalTime; s.elapsed = originalElapsed;
      split.advanceGlobals = i === 0;
      stepRoom(s, inputs, dt);
      cacheSplitScene(s);
    }
    s.time = originalTime + dt; s.elapsed = originalElapsed + dt;
    split.active = false; delete split.actor;
    if (s.status === 'playing') {
      var pending = split.pending;
      split.pending = {};
      Object.keys(pending).forEach(function (key) {
        moveSplitPlayer(s, key, pending[key].index, pending[key].initial);
      });
      if (split.pendingAlly !== undefined) {
        moveSplitAlly(s, split.pendingAlly); delete split.pendingAlly;
      }
      if (split.pendingCart !== undefined) {
        moveTrainCart(s, split.pendingCart); delete split.pendingCart;
      }
      // Shared switches and discoveries update both occupied views in this tick.
      occupied = Object.keys(all).map(function (key) { return s.playerRooms[key]; })
        .filter(function (index, i, values) { return values.indexOf(index) === i; });
      if (s.railAlly && occupied.indexOf(s.railAlly.roomIndex) < 0) occupied.push(s.railAlly.roomIndex);
      if (isTrainChapter(s) && occupied.indexOf(s.chapter.cart.roomIndex) < 0) occupied.push(s.chapter.cart.roomIndex);
      occupied.forEach(function (index) {
        s.players = splitPlayers(s, index);
        s.companions = companions.filter(function (fox) { return s.playerRooms[fox.ownerId] === index; });
        selectSplitScene(s, index); refreshProgress(s); cacheSplitScene(s);
      });
    }
    finishSplitViews(s, all);
    restoreSplitHost(s, all, companions);
    delete split.allPlayers; delete split.allCompanions; delete split.advanceGlobals;
    return s;
  }
  // Navigation and hit lists stay on the host. A guest only draws the result.
  var SYNC_OMIT = { navX: 1, navY: 1, navTime: 1, coreInterceptRead: 1, coreOpeningPending: 1, ventOpenUntil: 1, hitIds: 1, prevDash: 1, prevInteract: 1, prevGuard: 1, prevShoot: 1, guardStrain: 1, guardLoad: 1, railShockLatch: 1 };
  var LINK_KEYS = { walls: 1, doors: 1, portals: 1, switches: 1, fires: 1, interactables: 1, pickups: 1 };
  var SYNC_KEYS = ['time', 'elapsed', 'messageTime', 'travelCd', 'players', 'playerRooms', 'enemies', 'bullets', 'props', 'pickups', 'particles', 'events', 'combatEvents', 'companions', 'decoys', 'fires', 'interactables', 'walls', 'doors', 'portals', 'switches', 'stats', 'hint', 'objective', 'message', 'mission', 'roomEvent', 'runBuffs', 'runUpgrades', 'chapter', 'relay', 'hunt', 'rescue', 'exploration', 'foxRescue', 'secretOpened', 'secretCleared'];
  var PARTICLE_KEYS = ['id', 'kind', 'type', 'x', 'y', 'r', 'ttl', 'life', 'color', 'text', 'amount', 'size', 'angle', 'arc', 'maxLife', 'duration'];

  function quantizeNumber(n) {
    if (!Number.isFinite(n)) return 0;
    if (Object.is(n, -0)) return 0;
    if (Number.isInteger(n)) return n;
    return Math.round(n * 100) / 100;
  }
  function copySyncValue(value) {
    if (typeof value === 'number') return quantizeNumber(value);
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      var arr = new Array(value.length);
      for (var i = 0; i < value.length; i += 1) arr[i] = copySyncValue(value[i]);
      return arr;
    }
    var out = {};
    for (var key in value) {
      if (!Object.prototype.hasOwnProperty.call(value, key) || SYNC_OMIT[key] || value[key] === undefined) continue;
      out[key] = copySyncValue(value[key]);
    }
    return out;
  }
  function copyParticles(list) {
    var source = list || [];
    var start = source.length > 24 ? source.length - 24 : 0;
    var out = [];
    for (var i = start; i < source.length; i += 1) {
      var particle = source[i], item = {};
      for (var k = 0; k < PARTICLE_KEYS.length; k += 1) {
        var key = PARTICLE_KEYS[k];
        if (particle[key] !== undefined) item[key] = copySyncValue(particle[key]);
      }
      out.push(item);
    }
    return out;
  }
  function copyEnemy(enemy) {
    var out = {};
    for (var key in enemy) {
      if (!Object.prototype.hasOwnProperty.call(enemy, key) || key === 'navX' || key === 'navY' || key === 'navTime' || key === 'coreInterceptRead' || key === 'coreOpeningPending' || key === 'ventOpenUntil' || key === 'chapterWashedAt') continue;
      out[key] = enemy[key];
    }
    return out;
  }
  // Rooms and other cold fields stay out of the frequent packet. The stamp is
  // exact, so a moved cart, opened door, or searched chest always rides the
  // next incremental packet instead of waiting for a hash collision.
  function linkageStamp(s) {
    var groups = ['walls', 'doors', 'portals', 'switches', 'fires', 'interactables', 'pickups'];
    var parts = [];
    for (var g = 0; g < groups.length; g += 1) {
      var list = s[groups[g]] || [];
      parts.push(groups[g], list.length);
      for (var i = 0; i < list.length; i += 1) {
        var item = list[i];
        parts.push(item.id || '', item.x, item.y, item.w || 0, item.h || 0, item.locked ? 1 : 0, item.active === false ? 0 : 1, item.used ? 1 : 0, item.pressed ? 1 : 0, item.secret ? 1 : 0, item.timberCart ? 1 : 0, item.target || 0, item.amount || 0, item.kind || '', item.label || '');
      }
    }
    return parts.join('|');
  }
  function networkStamp(s) {
    var rooms = s.rooms || [];
    var stamp = (s.status || '') + '|' + (s.room ? s.room.index : -1) + '|' + (s.rewardGranted ? 1 : 0) + '|' + (s.secretOpened ? 1 : 0) + '|' + (s.secretCleared ? 1 : 0) + '|' + rooms.length;
    for (var i = 0; i < rooms.length; i += 1) {
      var room = rooms[i];
      stamp += (room.visited ? 'v' : '.') + (room.cleared ? 'c' : '.') + (room.discovered ? 'd' : '.');
    }
    if (s.playerRooms) stamp += '|p1:' + s.playerRooms.p1 + '|p2:' + s.playerRooms.p2;
    return stamp;
  }
  function snapshot(s, compact) {
    if (!compact) return clone(s);
    // Assemble the guest copy without cloning room caches that are stripped
    // immediately afterwards. Nested objects alias the live sim and must be
    // serialized before the next step.
    var result = {};
    for (var key in s) {
      if (!Object.prototype.hasOwnProperty.call(s, key) || key === 'roomData' || key === 'railAlly' || key === '_split' || key === '_furnaceCheckpoint') continue;
      result[key] = s[key];
    }
    if (Object.keys(s.players).some(function (key) { return s.players[key].railShockLatch; })) {
      result.players = Object.assign({}, s.players);
      Object.keys(s.players).forEach(function (key) {
        if (!s.players[key].railShockLatch) return;
        result.players[key] = Object.assign({}, s.players[key]);
        delete result.players[key].railShockLatch;
      });
    }
    result.roomData = {};
    result.particles = s.particles.length > 24 ? s.particles.slice(-24) : s.particles.slice();
    result.events = s.events.length > 12 ? s.events.slice(-12) : s.events.slice();
    var enemies = s.enemies || [];
    var copied = new Array(enemies.length);
    for (var i = 0; i < enemies.length; i += 1) copied[i] = copyEnemy(enemies[i]);
    result.enemies = copied;
    return result;
  }
  function syncPatch(s, skipLinkage) {
    var patch = {};
    for (var i = 0; i < SYNC_KEYS.length; i += 1) {
      var key = SYNC_KEYS[i];
      if (skipLinkage && LINK_KEYS[key]) continue;
      if (!Object.prototype.hasOwnProperty.call(s, key) || s[key] === undefined) continue;
      if (key === 'particles') patch.particles = copyParticles(s.particles);
      else if (key === 'events') patch.events = copySyncValue(s.events.length > 12 ? s.events.slice(-12) : s.events);
      else patch[key] = copySyncValue(s[key]);
    }
    return patch;
  }
  function sameSync(a, b) {
    if (Object.is(a, b)) return true;
    if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (var i = 0; i < a.length; i += 1) if (!sameSync(a[i], b[i])) return false;
      return true;
    }
    var aKeys = Object.keys(a), bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    for (var k = 0; k < aKeys.length; k += 1) {
      if (!Object.prototype.hasOwnProperty.call(b, aKeys[k]) || !sameSync(a[aKeys[k]], b[aKeys[k]])) return false;
    }
    return true;
  }
  function entityId(item) {
    return !!item && typeof item === 'object' && !Array.isArray(item) && (typeof item.id === 'string' || typeof item.id === 'number');
  }
  function isIdDiff(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    var keys = Object.keys(value);
    return keys.length === 2 && Object.prototype.hasOwnProperty.call(value, 'ids') && Object.prototype.hasOwnProperty.call(value, 'u') && Array.isArray(value.ids) && Array.isArray(value.u);
  }
  function isReplace(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1 && Object.prototype.hasOwnProperty.call(value, '~');
  }
  function diffObject(base, next) {
    var out = {}, changed = false, key;
    for (key in next) {
      if (!Object.prototype.hasOwnProperty.call(next, key)) continue;
      if (!Object.prototype.hasOwnProperty.call(base, key)) { out[key] = next[key]; changed = true; continue; }
      var child = diffAny(base[key], next[key]);
      if (child !== undefined) { out[key] = child; changed = true; }
    }
    for (key in base) {
      if (Object.prototype.hasOwnProperty.call(base, key) && !Object.prototype.hasOwnProperty.call(next, key)) {
        out[key] = null; changed = true;
      }
    }
    return changed ? out : undefined;
  }
  function diffList(base, next) {
    var i;
    if (!next.every(entityId) || (base.length && !base.every(entityId))) return next;
    var baseMap = Object.create(null);
    for (i = 0; i < base.length; i += 1) baseMap[base[i].id] = base[i];
    var ids = new Array(next.length), updates = [], allFull = true;
    for (i = 0; i < next.length; i += 1) {
      ids[i] = next[i].id;
      var prev = baseMap[next[i].id];
      if (!prev) { updates.push(next[i]); continue; }
      var child = diffObject(prev, next[i]);
      if (child === undefined) { allFull = false; continue; }
      if (isReplace(child)) updates.push(child['~']);
      else { child.id = next[i].id; updates.push(child); allFull = false; }
    }
    var sameIds = base.length === next.length;
    if (sameIds) for (i = 0; i < ids.length; i += 1) if (ids[i] !== base[i].id) { sameIds = false; break; }
    if (sameIds && !updates.length) return undefined;
    if (allFull && updates.length === next.length) return next;
    return { ids: ids, u: updates };
  }
  function diffAny(base, next) {
    if (sameSync(base, next)) return undefined;
    if (Array.isArray(next) || Array.isArray(base)) {
      if (!Array.isArray(next) || !Array.isArray(base)) return { '~': next };
      return diffList(base, next);
    }
    if (next && typeof next === 'object' && base && typeof base === 'object') return diffObject(base, next);
    return next;
  }
  // Hot fields since the last full snapshot. Unchanged cold data (walls, doors,
  // portals, props, mission, …) is omitted. A lost packet is harmless: the next
  // patch is still relative to that same snapshot, not to the dropped one.
  var DIFF_PARTIAL = { players: 1, enemies: 1, bullets: 1, props: 1, particles: 1, events: 1, combatEvents: 1, companions: 1, decoys: 1, pickups: 1, fires: 1, interactables: 1, portals: 1, doors: 1, switches: 1, walls: 1 };
  function syncBaseline(s) { return syncPatch(s, false); }
  function syncDiff(s, base) {
    var next = syncPatch(s, false);
    if (!base || typeof base !== 'object') return next;
    var patch = {}, i, key;
    for (i = 0; i < SYNC_KEYS.length; i += 1) {
      key = SYNC_KEYS[i];
      // Room membership rides the full snapshot. A diff must not move someone.
      if (key === 'playerRooms') continue;
      if (!Object.prototype.hasOwnProperty.call(next, key)) {
        if (Object.prototype.hasOwnProperty.call(base, key)) patch[key] = null;
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(base, key)) { patch[key] = next[key]; continue; }
      if (sameSync(base[key], next[key])) continue;
      if (DIFF_PARTIAL[key]) {
        var child = diffAny(base[key], next[key]);
        if (child !== undefined) patch[key] = child;
      } else patch[key] = next[key];
    }
    return patch;
  }
  function applyAny(base, patch) {
    if (isReplace(patch)) return clone(patch['~']);
    if (isIdDiff(patch)) return applyIdDiff(base, patch);
    if (Array.isArray(patch) || patch === null || typeof patch !== 'object') return patch && typeof patch === 'object' ? clone(patch) : patch;
    if (!base || typeof base !== 'object' || Array.isArray(base)) return clone(patch);
    var out = clone(base), key;
    for (key in patch) {
      if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
      out[key] = applyAny(out[key], patch[key]);
    }
    return out;
  }
  function applyIdDiff(base, patch) {
    var map = Object.create(null), updates = Object.create(null), list = Array.isArray(base) ? base : [], i, out = [];
    for (i = 0; i < list.length; i += 1) if (list[i] && list[i].id != null) map[list[i].id] = list[i];
    for (i = 0; i < patch.u.length; i += 1) if (patch.u[i] && patch.u[i].id != null) updates[patch.u[i].id] = patch.u[i];
    for (i = 0; i < patch.ids.length; i += 1) {
      var id = patch.ids[i], update = updates[id], prev = map[id];
      if (!update) out.push(prev ? clone(prev) : null);
      else if (!prev || isReplace(update)) out.push(clone(isReplace(update) ? update['~'] : update));
      else out.push(applyAny(prev, update));
    }
    return out;
  }
  function applySync(state, patch, base) {
    if (!state || !patch || typeof patch !== 'object') return state;
    var i, key;
    if (!base) {
      for (i = 0; i < SYNC_KEYS.length; i += 1) {
        key = SYNC_KEYS[i];
        if (Object.prototype.hasOwnProperty.call(patch, key)) state[key] = patch[key];
      }
      return state;
    }
    for (i = 0; i < SYNC_KEYS.length; i += 1) {
      key = SYNC_KEYS[i];
      var hasBase = Object.prototype.hasOwnProperty.call(base, key);
      var hasPatch = Object.prototype.hasOwnProperty.call(patch, key);
      if (!hasBase && !hasPatch) continue;
      if (!hasPatch) state[key] = clone(base[key]);
      else state[key] = applyAny(hasBase ? base[key] : undefined, patch[key]);
    }
    return state;
  }
  function expandSync(base, patch) {
    var holder = {};
    applySync(holder, patch || {}, base || {});
    return holder;
  }

  return { W: W, H: H, VERSION: 1, MISSIONS: clone(MISSIONS), CHAPTER_NOTES: clone(CHAPTER_NOTES), BUFFS: clone(BUFFS), STYLES: clone(STYLES), activeStyles: activeStyles, relicStyleHint: relicStyleHint, create: create, addPlayer: addPlayer,
    removePlayer: removePlayer, step: step, interact: interact, enterRoom: enterRoom,
    snapshot: snapshot, viewForPlayer: viewForPlayer, syncPatch: syncPatch, syncBaseline: syncBaseline, syncDiff: syncDiff, expandSync: expandSync, applySync: applySync, linkageStamp: linkageStamp, networkStamp: networkStamp, getHint: getHint, lanternSource: lanternSource, weaponCue: weaponCue, dispatchView: dispatchView, storyInspection: storyInspection, chapterOpeningView: chapterOpeningView, restoreFurnaceDoor: restoreFurnaceDoor, resolveMelee: resolveMelee, resolveRanged: resolveRanged };
});
