import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, TYPE_LABELS, ZONE_NAMES } from '../src/skyrail/courses.js';
import {
  buyUpgrade, loadout, rankFor, readSkyrailProfile, readSkyrailProgress, saveSkyrailProfile,
  saveSkyrailProgress, settleRun, SkyrailRun, upgradeCost, upgradeLevel, UPGRADES
} from '../src/skyrail/engine.js';
import { PALETTES } from '../src/skyrail/scenery.js';
import { SkyrailRenderer } from '../src/skyrail/renderer.js';
import { autopilot } from './skyrail-pilot.js';

const FRAME = 1 / 60;
const memory = () => {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
};
const toBoss = (index, gear) => {
  const run = new SkyrailRun(index, gear);
  run.entities.forEach(item => { if (item.kind !== 'boss') item.dead = true; });
  run.distance = run.course.stop;
  run.bots = 60;
  return run;
};

test('Shots charge the gate in their path and only the gate the squad crosses changes its size', () => {
  const run = new SkyrailRun(0);
  run.steer(-1);
  for (let frame = 0; frame < 600 && run.distance < 110 && run.state === 'running'; frame++) run.step(FRAME);
  assert.ok(run.distance >= 110);
  const row = run.entities.filter(item => item.z === 110 && item.kind === 'gate');
  assert.ok(row[0].charge > 0);
  assert.equal(row[2].charge, 0);
  assert.ok(run.bots > 10);
  assert.ok(row.every(item => item.dead));
});

test('The campaign has 36 well-formed courses in six zones with every layout type', () => {
  assert.equal(COURSES.length, 36);
  assert.equal(ZONE_NAMES.length, 6);
  assert.equal(new Set(COURSES.map(course => course.name)).size, 36);
  assert.equal(new Set(COURSES.map(course => course.boss)).size, 36);
  assert.deepEqual([...new Set(COURSES.map(course => course.type))].sort(), Object.keys(TYPE_LABELS).sort());
  assert.ok(new Set(COURSES.map(course => course.style)).size >= 8);
  for (const [index, course] of COURSES.entries()) {
    assert.equal(course.zone, ZONE_NAMES[Math.floor(index / 6)], course.name);
    assert.ok(PALETTES[course.palette], course.name);
    assert.ok(course.moves.length && course.limit >= 18 && course.minion.hp > 0, course.name);
    const items = course.rows.flat();
    assert.ok(items.every(item => item.z > 60 && item.z < course.stop && Math.abs(item.x) <= 1), course.name);
    const gateRows = Map.groupBy(items.filter(item => item.kind === 'gate'), item => item.z);
    assert.ok(gateRows.size >= 4, course.name);
    for (const row of gateRows.values()) {
      assert.deepEqual(row.map(item => item.x).sort(), [-1, 0, 1], course.name);
      // Every gate row offers at least one lane that does not shrink the squad.
      assert.ok(row.some(item => /^[+×]/.test(item.value)), course.name);
    }
    // No row of fences closes all three lanes.
    const fences = Map.groupBy(items.filter(item => item.kind === 'fence'), item => item.z);
    for (const row of fences.values()) assert.ok(row.length < 3, course.name);
    if (index) assert.ok(course.hp > COURSES[index - 1].hp || index % 6 === 0, `${course.name} boss is tougher`);
  }
  assert.ok(COURSES.some(course => course.rows.flat().some(item => item.kind === 'drone')));
  assert.ok(COURSES.some(course => course.rows.flat().some(item => item.speed)));
});

test('A player who makes mistakes can finish the whole campaign by earning upgrades', () => {
  const profile = readSkyrailProfile(null, 'pilot');
  let total = 0;
  for (let index = 0; index < COURSES.length; index++) {
    let tries = 0;
    let run;
    do {
      ({ run } = autopilot(index, loadout(profile), { delay: 20, every: 30, horizon: 80, deep: false, slip: 0.3, seed: ++tries }));
      assert.equal(run.distance <= run.course.stop, true);
      settleRun(profile, run);
      // Spend like a casual player: always the cheapest upgrade on offer.
      for (;;) {
        const offer = UPGRADES.map(({ id }) => [upgradeCost(id, upgradeLevel(profile, id)), id])
          .filter(([cost]) => cost !== null && cost <= profile.bolts).sort((a, b) => a[0] - b[0])[0];
        if (!offer) break;
        buyUpgrade(profile, offer[1]);
      }
    } while (run.state !== 'won' && tries < 5);
    assert.equal(run.state, 'won', `${run.course.name} after ${tries} tries`);
    total += tries;
  }
  assert.equal(profile.cleared, 36);
  assert.ok(total <= 46, `${total} tries`);
  // The shop still has things to buy after the last course.
  assert.ok(UPGRADES.some(({ id, max }) => upgradeLevel(profile, id) < max));
});

test('Late courses need upgrades, and standing still cannot win past the tutorial', () => {
  for (const index of [23, 29, 35]) {
    const { run } = autopilot(index, loadout(), { every: 30, horizon: 100, deep: false });
    assert.notEqual(run.state, 'won', COURSES[index].name);
  }
  // The first course is a gentle tutorial. Every later course needs steering.
  for (const index of COURSES.keys()) {
    if (!index) continue;
    const run = new SkyrailRun(index);
    for (let frame = 0; frame < 4500 && run.state === 'running'; frame++) run.step(FRAME);
    assert.notEqual(run.state, 'running', run.course.name);
    assert.notEqual(run.state, 'won', run.course.name);
  }
});

test('Each boss move marks the right lanes and a marked lane costs bots', () => {
  const marks = (move, x) => {
    const run = toBoss(0);
    run.course = { ...run.course, moves: [move] };
    run.boss.hp = run.boss.maxHp = 10000;
    run.x = run.target = x;
    while (!run.attacks.length && run.bossTime < 3) run.step(FRAME);
    return run;
  };
  assert.deepEqual(marks('strike', 1).attacks.map(attack => attack.lanes), [[1]]);
  assert.deepEqual(marks('pair', 1).attacks[0].lanes, [1, 0]);
  assert.equal(marks('pair', 0).attacks[0].lanes.length, 2);
  assert.deepEqual(marks('flank', 0).attacks[0].lanes, [-1, 1]);
  const sweep = marks('sweep', 0);
  assert.deepEqual(sweep.attacks.map(attack => attack.lanes[0]).sort(), [-1, 0, 1]);
  assert.ok(sweep.attacks[2].at > sweep.attacks[0].at);

  const struck = marks('strike', 0);
  const before = struck.bots;
  for (let frame = 0; frame < 180 && struck.attacks.length && struck.state === 'running'; frame++) struck.step(FRAME);
  assert.equal(struck.attacks.length, 0);
  assert.ok(struck.bots < before);
  const dodged = marks('flank', 0);
  for (let frame = 0; frame < 180 && dodged.attacks.length && dodged.state === 'running'; frame++) dodged.step(FRAME);
  assert.equal(dodged.attacks.length, 0);
  assert.equal(dodged.bots, 60);
});

test('Summoned bots march at the squad, and a drifting boss moves off the center lane', () => {
  const hive = toBoss(4);
  while (!hive.entities.some(item => item.minion) && hive.bossTime < 3) hive.step(FRAME);
  const minions = hive.entities.filter(item => item.minion);
  assert.equal(minions.length, 2);
  const start = minions[0].z;
  hive.steer(1);
  for (let frame = 0; frame < 30; frame++) hive.step(FRAME);
  assert.ok(minions[0].z < start);

  const index = COURSES.findIndex(course => course.drift);
  const drifter = toBoss(index);
  let reach = 0;
  for (let frame = 0; frame < 240; frame++) {
    drifter.step(FRAME);
    reach = Math.max(reach, Math.abs(drifter.boss.x));
  }
  assert.ok(reach > 0.5);
});

test('Fences ignore shots, bolts pay out, and hull plating softens hits', () => {
  const slalom = COURSES.findIndex(course => course.type === 'slalom');
  const hits = (gear) => {
    const run = new SkyrailRun(slalom, gear);
    const wall = run.entities.find(item => item.kind === 'fence');
    run.entities.forEach(item => { if (item !== wall) item.dead = true; });
    run.bots = 80;
    run.steer(wall.x);
    while (!wall.dead && run.state === 'running') run.step(FRAME);
    assert.equal(wall.hp, 1);
    return 80 - run.bots;
  };
  const bare = hits(loadout());
  const plated = hits(loadout({ upgrades: { plating: 8 } }));
  assert.ok(bare > 0 && plated > 0 && plated < bare);

  const run = new SkyrailRun(0);
  const coin = run.entities.find(item => item.kind === 'bolt');
  run.entities.forEach(item => { if (item !== coin) item.dead = true; });
  run.steer(coin.x);
  for (let frame = 0; frame < 900 && !coin.dead && run.state === 'running'; frame++) run.step(FRAME);
  assert.ok(coin.dead);
  assert.equal(run.loot, coin.amount);
});

test('Upgrades cost earned bolts, raise the loadout, and stop at their top level', () => {
  const profile = readSkyrailProfile(null, 'pilot');
  assert.equal(buyUpgrade(profile, 'power'), false);
  profile.bolts = 100;
  assert.equal(buyUpgrade(profile, 'power'), true);
  assert.equal(profile.bolts, 100 - upgradeCost('power', 0));
  assert.ok(upgradeCost('power', 1) > upgradeCost('power', 0));
  assert.ok(loadout(profile).damage > loadout().damage);
  profile.bolts = 1e7;
  for (const { id, max } of UPGRADES) {
    while (buyUpgrade(profile, id));
    assert.equal(upgradeLevel(profile, id), max);
    assert.equal(upgradeCost(id, max), null);
  }
  const top = loadout(profile);
  const base = loadout();
  assert.ok(top.interval < base.interval && top.thrust > base.thrust && top.bots > base.bots
    && top.guard < base.guard && top.chargeCap > base.chargeCap && top.salvage > base.salvage);
  const strong = new SkyrailRun(0, top);
  assert.equal(strong.bots, COURSES[0].start + 10);
});

test('A finished run pays bolts and XP, pays extra for a first clear, and ranks the pilot up', () => {
  const profile = readSkyrailProfile(null, 'pilot');
  const { run } = autopilot(0, loadout(profile));
  assert.equal(run.state, 'won');
  const first = settleRun(profile, run);
  assert.equal(first.first, true);
  assert.equal(profile.cleared, 1);
  assert.ok(first.bolts > 0 && first.xp > 0 && first.rankUps > 0);
  assert.equal(profile.bolts, first.bolts + first.rankBolts);
  assert.equal(rankFor(profile.xp).rank, first.rank);
  const again = settleRun(profile, autopilot(0, loadout()).run);
  assert.equal(again.first, false);
  assert.ok(again.bolts < first.bolts);

  const lost = new SkyrailRun(1);
  lost.loot = 7;
  lost.state = 'lost';
  const wallet = profile.bolts;
  assert.equal(settleRun(profile, lost).bolts, 7);
  assert.equal(profile.bolts >= wallet + 7, true);
  assert.equal(profile.cleared, 1);
  assert.deepEqual(rankFor(0), { rank: 1, into: 0, need: 70 });
  assert.equal(rankFor(1e9).rank, 50);
});

test('Skyrail keeps unlocks per player, keeps old saves, and replaying cannot erase a later unlock', () => {
  const storage = memory();
  saveSkyrailProgress(storage, 'player-a', 3);
  saveSkyrailProgress(storage, 'player-a', 1);
  saveSkyrailProgress(storage, 'player-b', 2);
  assert.equal(readSkyrailProgress(storage, 'player-a'), 3);
  assert.equal(readSkyrailProgress(storage, 'player-b'), 2);
  assert.equal(readSkyrailProgress(storage, 'player-c'), 0);

  // A save written by the six-course version holds only the unlock count.
  storage.setItem('juegitos_skyrail_v1_veteran', JSON.stringify({ cleared: 6 }));
  const veteran = readSkyrailProfile(storage, 'veteran');
  assert.deepEqual(veteran, { cleared: 6, bolts: 0, xp: 0, upgrades: Object.fromEntries(UPGRADES.map(({ id }) => [id, 0])) });
  veteran.bolts = 40;
  veteran.cleared = 2;
  saveSkyrailProfile(storage, 'veteran', veteran);
  assert.equal(readSkyrailProfile(storage, 'veteran').cleared, 6);
  assert.equal(readSkyrailProfile(storage, 'veteran').bolts, 40);

  storage.setItem('juegitos_skyrail_v1_broken', '{"cleared":99,"bolts":-5,"upgrades":{"power":500,"rate":"x"}}');
  const repaired = readSkyrailProfile(storage, 'broken');
  assert.equal(repaired.cleared, 36);
  assert.equal(repaired.bolts, 0);
  assert.equal(repaired.upgrades.power, 20);
  assert.equal(repaired.upgrades.rate, 0);
  storage.setItem('juegitos_skyrail_v1_junk', 'not json');
  assert.equal(readSkyrailProfile(storage, 'junk').cleared, 0);
});

test('The renderer draws every course on the track and in the boss fight without errors', () => {
  const calls = { count: 0 };
  const ctx = new Proxy({}, {
    get: (target, name) => name in target ? target[name]
      : name === 'createLinearGradient' || name === 'createRadialGradient' ? () => ({ addColorStop() {} })
        : () => { calls.count++; },
    set: (target, name, value) => {
      if (typeof value === 'number') assert.ok(Number.isFinite(value), `${String(name)} is ${value}`);
      target[name] = value;
      return true;
    }
  });
  const canvas = () => ({ width: 0, height: 0, getContext: () => ctx, getBoundingClientRect: () => ({ width: 390, height: 700 }) });
  globalThis.document = { createElement: canvas };
  globalThis.window = { devicePixelRatio: 2 };
  try {
    const artist = new SkyrailRenderer(canvas());
    for (const index of COURSES.keys()) {
      const run = new SkyrailRun(index);
      run.bots = 120;
      for (let frame = 0; run.state === 'running' && frame < 6000; frame++) {
        run.steer(Math.round(Math.sin(frame / 50)));
        run.step(FRAME);
        run.bots = Math.max(run.bots, 60);
        artist.capture(run.events, run.time);
        if (frame % 20 === 0) artist.draw(run);
      }
      assert.ok(run.bossTime > 0, run.course.name);
    }
    assert.ok(calls.count > 1000);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
  }
});
