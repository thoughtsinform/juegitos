const gates = (z, ...values) => values.map((value, index) => ({
  kind: 'gate', z, x: index - 1, value
}));
const cache = (z, x, hp, reward) => ({ kind: 'cache', z, x, hp, reward });
const sentry = (z, x, hp, loss) => ({ kind: 'sentry', z, x, hp, loss });
const marcher = (z, x, hp, loss) => ({ kind: 'sentry', z, x, hp, loss, speed: 17, wake: 215 });
const fence = (z, x, loss) => ({ kind: 'fence', z, x, hp: 1, loss });
const bolt = (z, x, amount) => ({ kind: 'bolt', z, x, hp: 1, amount });
const drone = (z, home, hp, loss, sway, rate, phase) => ({
  kind: 'drone', z, x: home, home, hp, loss, sway, rate, phase
});

// How each boss fights. `moves` repeat in order. See SkyrailRun.launch for what each move does.
const STYLES = {
  warden: { moves: ['strike'] },
  twin: { moves: ['strike', 'pair'] },
  sweeper: { moves: ['sweep', 'strike'] },
  hive: { moves: ['summon', 'strike', 'strike'] },
  drifter: { moves: ['strike', 'flank'], drift: { reach: 0.85, rate: 0.9 } },
  crusher: { moves: ['pair', 'flank', 'strike'] },
  storm: { moves: ['sweep', 'summon', 'sweep'], rage: true },
  colossus: { moves: ['strike', 'sweep', 'pair'], rage: true }
};

/** Fills in the boss fight for a course. `tier` is the course number from 0. */
function fight(tier, style, extra = {}) {
  return {
    style,
    ...STYLES[style],
    warn: Math.max(0.56, 0.74 - tier * 0.005),
    gap: Math.max(0.74, 1.15 - tier * 0.011),
    bite: 0.25 + tier * 0.003,
    limit: 18 + Math.floor(tier / 6),
    prize: 30 + tier * 9,
    ...extra
  };
}

const FIRST_ZONE = [
  {
    name: 'Copper Canyon', boss: 'Track Warden', hp: 700, speed: 21,
    start: 5, stop: 575, palette: 'copper', ...fight(0, 'warden'),
    rows: [
      gates(110, '+5', '−3', '+3'),
      [cache(180, 0, 44, 'Twin pulse'), sentry(185, -1, 50, 4), bolt(150, 1, 2), bolt(160, 1, 2)],
      gates(255, '−4', '+6', '×2'),
      [cache(329, -1, 85, '+8 bots'), sentry(323, 1, 90, 6), bolt(300, 0, 2)],
      gates(394, '×2', '−6', '+8'),
      [sentry(470, -1, 130, 10), cache(458, 0, 120, 'Arc pulse'), bolt(440, 1, 3)],
      gates(519, '−8', '×2', '+7')
    ]
  },
  {
    name: 'Saffron Switchback', boss: 'Railbreaker', hp: 845, speed: 23,
    start: 5, stop: 590, palette: 'saffron', ...fight(1, 'warden'),
    rows: [
      gates(96, '−3', '+4', '+6'),
      [cache(162, 1, 56, 'Twin pulse'), sentry(168, 0, 52, 5), bolt(140, -1, 2)],
      gates(226, '×2', '+3', '−8'),
      [sentry(283, -1, 105, 10), cache(302, 1, 82, '+8 bots'), bolt(270, 0, 2), bolt(280, 0, 2)],
      gates(349, '×2', '−10', '+6'),
      [cache(422, -1, 128, 'Arc pulse'), sentry(436, 1, 132, 12), bolt(410, 0, 3)],
      gates(477, '−12', '−8', '×2'),
      [sentry(535, 0, 245, 16)]
    ]
  },
  {
    name: 'Violet Basin', boss: 'Basin Sentinel', hp: 870, speed: 24,
    start: 6, stop: 605, palette: 'violet', ...fight(2, 'twin'),
    rows: [
      gates(91, '+5', '−5', '+4'),
      [cache(156, -1, 60, 'Twin pulse'), sentry(161, 0, 75, 6), bolt(135, 1, 2), bolt(145, 1, 2)],
      gates(224, '−10', '+5', '×2'),
      [sentry(287, 1, 130, 11), cache(305, -1, 96, '+8 bots'), bolt(262, 0, 3)],
      gates(366, '×2', '+8', '−13'),
      [cache(430, 0, 145, 'Arc pulse'), sentry(410, -1, 174, 15), sentry(435, 1, 130, 13)],
      gates(511, '+6', '−16', '×2'),
      [sentry(566, 0, 280, 18)]
    ]
  },
  {
    name: 'Saltglass Flats', boss: 'Glass Guardian', hp: 1015, speed: 25,
    start: 6, stop: 625, palette: 'salt', ...fight(3, 'sweeper'),
    rows: [
      gates(86, '+3', '+7', '−6'),
      [cache(155, 0, 72, 'Twin pulse'), sentry(149, -1, 100, 7), bolt(125, 1, 3)],
      gates(220, '×2', '−11', '+7'),
      [cache(281, 1, 125, '+8 bots'), sentry(276, -1, 160, 15), bolt(250, 0, 3), bolt(260, 0, 3)],
      gates(344, '−16', '×2', '+8'),
      [sentry(403, 0, 190, 16), cache(415, -1, 160, 'Arc pulse'), bolt(385, 1, 3)],
      gates(500, '+9', '−19', '×2'),
      [sentry(553, 1, 260, 20), sentry(566, -1, 195, 15)]
    ]
  },
  {
    name: 'Ember Pass', boss: 'Furnace Engine', hp: 1140, speed: 26,
    start: 7, stop: 644, palette: 'ember', ...fight(4, 'hive', { minion: { hp: 70, loss: 5 } }),
    rows: [
      gates(90, '−7', '+4', '+6'),
      [cache(151, 1, 83, 'Twin pulse'), sentry(145, 0, 95, 8), bolt(125, -1, 3)],
      gates(215, '+7', '×2', '−12'),
      [sentry(278, 0, 165, 14), cache(294, -1, 120, '+8 bots'), bolt(250, 1, 3), bolt(260, 1, 3)],
      gates(349, '×2', '+10', '−17'),
      [sentry(405, -1, 215, 17), cache(426, 1, 190, 'Arc pulse'), sentry(432, 0, 240, 19)],
      gates(503, '+8', '−14', '×2'),
      [sentry(571, 0, 360, 22), sentry(585, -1, 245, 18)]
    ]
  },
  {
    name: 'The Sunline', boss: 'Solar Colossus', hp: 1240, speed: 27,
    start: 7, stop: 662, palette: 'sun', ...fight(5, 'colossus'),
    rows: [
      gates(96, '+8', '−9', '+6'),
      [cache(159, -1, 95, 'Twin pulse'), sentry(162, 1, 125, 10), bolt(135, 0, 3)],
      gates(223, '−15', '+7', '×2'),
      [cache(287, 1, 145, '+8 bots'), sentry(305, 0, 200, 17), bolt(262, -1, 4)],
      gates(355, '×2', '−20', '+10'),
      [sentry(421, -1, 265, 21), cache(439, 0, 218, 'Arc pulse'), sentry(447, 1, 280, 19)],
      gates(515, '+10', '×2', '−26'),
      [sentry(584, 0, 440, 25), sentry(598, 1, 300, 20)]
    ]
  }
];

// Five more zones of six courses each. Every course in a zone has its own layout type.
const ZONES = [
  {
    name: 'Frostwire Ridge', palette: 'frost',
    courses: ['Frostwire Gates', 'Icebox Depot', 'Sleet Drone Run', 'Glacier Lockline', 'Shiver Slalom', 'Frostwire Keep'],
    bosses: ['Rime Warden', 'Cold Stacker', 'Sleet Marshal', 'Glacier Ram', 'Icicle Skater', 'Frost Monarch'],
    final: { moves: ['sweep', 'pair', 'strike'], drift: { reach: 0.7, rate: 0.8 }, rage: true }
  },
  {
    name: 'Mossgear Hollow', palette: 'moss',
    courses: ['Fernline Gates', 'Rootvault Yard', 'Sporewing Alley', 'Thicket Blockade', 'Vine Slalom', 'Mossgear Citadel'],
    bosses: ['Bramble Warden', 'Root Hauler', 'Spore Queen', 'Thicket Crusher', 'Vine Lasher', 'Hollow Titan'],
    final: { moves: ['summon', 'flank', 'sweep'], rage: true }
  },
  {
    name: 'Neon Foundry', palette: 'neon',
    courses: ['Sparkline Gates', 'Chrome Stockyard', 'Buzzlight Alley', 'Pressline Siege', 'Laser Slalom', 'Foundry Core'],
    bosses: ['Spark Warden', 'Chrome Baron', 'Buzz Commander', 'Press Golem', 'Prism Dancer', 'Forge Overseer'],
    final: { moves: ['pair', 'summon', 'sweep', 'flank'], drift: { reach: 0.85, rate: 1 }, rage: true }
  },
  {
    name: 'Stormglass Reach', palette: 'storm',
    courses: ['Gale Gates', 'Thunder Depot', 'Squall Alley', 'Stormwall Siege', 'Lightning Slalom', 'Stormglass Spire'],
    bosses: ['Gale Warden', 'Thunder Broker', 'Squall Captain', 'Stormwall Brute', 'Bolt Skater', 'Tempest Regent'],
    final: { moves: ['sweep', 'sweep', 'summon', 'pair'], drift: { reach: 0.9, rate: 1.1 }, rage: true }
  },
  {
    name: 'Starforge Crown', palette: 'star',
    courses: ['Comet Gates', 'Meteor Vault', 'Satellite Alley', 'Orbit Siege', 'Nebula Slalom', 'Starforge Crown'],
    bosses: ['Comet Warden', 'Meteor Miser', 'Orbit Marshal', 'Gravity Maul', 'Nebula Phantom', 'Star Sovereign'],
    final: { moves: ['sweep', 'summon', 'pair', 'flank', 'strike'], drift: { reach: 1, rate: 1.25 }, rage: true }
  }
];

const TYPES = ['gates', 'salvage', 'drones', 'blockade', 'slalom', 'citadel'];
const BOSS_STYLES = [
  ['twin', 'hive', 'drifter', 'crusher', 'sweeper'],
  ['crusher', 'hive', 'drifter', 'twin', 'sweeper'],
  ['twin', 'hive', 'drifter', 'storm', 'sweeper'],
  ['crusher', 'storm', 'drifter', 'hive', 'sweeper'],
  ['crusher', 'storm', 'drifter', 'hive', 'sweeper']
];
export const TYPE_LABELS = {
  classic: 'Mixed run', gates: 'Gate rush', salvage: 'Salvage yard', drones: 'Drone alley',
  blockade: 'Blockade', siege: 'Swarm siege', slalom: 'Laser slalom', citadel: 'Zone boss'
};

// Small seeded generator. A course is the same on every device and every visit.
function dice(seed) {
  let state = seed >>> 0;
  return () => {
    state = state + 0x6d2b79f5 >>> 0;
    let mixed = Math.imul(state ^ state >>> 15, 1 | state);
    mixed = mixed + Math.imul(mixed ^ mixed >>> 7, 61 | mixed) ^ mixed;
    return ((mixed ^ mixed >>> 14) >>> 0) / 4294967296;
  };
}

function build(tier) {
  const zoneIndex = Math.floor(tier / 6) - 1;
  const zone = ZONES[zoneIndex];
  const slot = tier % 6;
  let type = TYPES[slot];
  if (type === 'blockade' && zoneIndex >= 2) type = 'siege';
  const roll = dice(tier * 7919 + 101);
  const whole = (low, high) => low + Math.floor(roll() * (high - low + 1));
  const lanes = () => [-1, 0, 1].map(x => [roll(), x]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);
  const round5 = (n) => Math.max(5, Math.round(n / 5) * 5);

  // Toughness grows with the course number. Permanent upgrades are meant to keep pace with it.
  const tough = 1 + (tier - 5) * 0.17;
  const sections = type === 'citadel' ? 6 : type === 'gates' ? 4 : 5;
  const rows = [];
  const pulses = ['Twin pulse', '+8 bots', 'Arc pulse', zoneIndex >= 1 ? 'Nova pulse' : '+10 bots', '+10 bots', '+12 bots'];
  let z = 88;

  const gateRow = (at, depth, harsh = 1) => {
    const plus = whole(3, 6) + Math.floor(tier / 6);
    const minus = Math.round((7 + tier * 0.7 + depth * 6) * harsh);
    const third = roll();
    const values = [`+${plus}`, `−${minus}`];
    if (third < 0.28) values.push('×2');
    else if (third < 0.38 && tier >= 14 && depth >= 2) values.push('×3');
    else if (third < 0.8) values.push(tier >= 9 ? '÷2' : `−${Math.round(minus * 0.6)}`);
    else values.push(`+${Math.max(2, plus - 3)}`);
    const order = lanes();
    const row = [];
    order.forEach((x, index) => row.push({ kind: 'gate', z: at, x, value: values[index] }));
    return row;
  };
  const coins = (at, x, count) => {
    for (let index = 0; index < count; index++) rows.push([bolt(at + index * 9, x, 2 + Math.floor(tier / 7))]);
  };

  for (let section = 0; section < sections; section++) {
    const depth = section / (sections - 1) * 4;
    const hp = (base) => round5(base * tough * (0.75 + depth * 0.5));
    const loss = (base) => Math.round(base + tier * 0.4 + depth * 3);
    rows.push(gateRow(z, depth));
    if (type === 'gates') {
      // Two gate rows close together. One sentry stands between them.
      const guard = whole(-1, 1);
      rows.push([sentry(z + 34, guard, hp(70), loss(5)), bolt(z + 26, guard === 1 ? 0 : guard + 1, 3 + Math.floor(tier / 7))]);
      rows.push(gateRow(z + 56, depth, 0.8));
      z += 56;
    }
    const [first, second, third] = lanes();
    const reward = section === 0 || section === 2 || section === 3 && pulses[3] === 'Nova pulse'
      ? pulses[section] : roll() < 0.5 ? `${6 + Math.floor(tier / 3) + section * 2} bolts` : pulses[section];
    const at = z + whole(58, 66);
    let extra = 0;

    if (type === 'gates') {
      rows.push([cache(at, first, hp(60), reward), sentry(at + 6, second, hp(95), loss(6))]);
      coins(at - 26, third, 2);
    } else if (type === 'salvage') {
      rows.push([cache(at, first, hp(62), reward), cache(at + 10, second, hp(80), `${8 + Math.floor(tier / 2) + section * 3} bolts`),
        sentry(at - 6, third, hp(105), loss(7))]);
      coins(at - 30, second, 3);
    } else if (type === 'drones') {
      rows.push([cache(at + 8, first, hp(66), reward),
        drone(at, second, hp(75), loss(7), 1, 1.25 + roll() * 0.5, roll() * 6),
        ...(section > 1 ? [drone(at + 22, third, hp(60), loss(6), 0.9, 1.5 + roll() * 0.4, roll() * 6)] : [])]);
      coins(at - 28, third, 2);
    } else if (type === 'blockade') {
      // A full wall. One sentry is weaker, and the reward waits behind it.
      rows.push([sentry(at, first, hp(60), loss(6)), sentry(at, second, hp(135), loss(9)), sentry(at, third, hp(175), loss(11)),
        cache(at + 20, first, hp(58), reward)]);
      coins(at + 30, first, 2);
    } else if (type === 'siege') {
      // A front of small bots walks at the squad in every lane. Thin it out or get overrun.
      const waves = 3 + Math.floor(section / 2);
      for (let wave = 0; wave < waves; wave++) {
        rows.push([-1, 0, 1].map(x => marcher(at + wave * 15 + (x ? 0 : 5), x, hp(26 + wave * 5), Math.round(3 + tier * 0.15))));
      }
      rows.push([cache(at + waves * 15 + 14, first, hp(64), reward)]);
      extra = waves * 15 - 12;
    } else if (type === 'slalom') {
      // Fences cannot be shot. Each row leaves one lane open, and the open lane moves.
      const open = [first, second, third][section % 3];
      const next = open === 0 ? first || second : 0;
      rows.push([-1, 0, 1].filter(x => x !== open).map(x => fence(at, x, loss(6))));
      rows.push([-1, 0, 1].filter(x => x !== next).map(x => fence(at + 40, x, loss(6))));
      rows.push([cache(at + 16, open, hp(48), reward)]);
      coins(at + 46, next, 2);
      extra = 34;
    } else {
      // Citadel: a mix of everything in the zone.
      const twist = section % 3;
      rows.push([cache(at, first, hp(70), reward), sentry(at + 8, second, hp(120), loss(8)),
        twist === 0 ? drone(at + 24, third, hp(70), loss(7), 1, 1.4, roll() * 6)
          : twist === 1 ? fence(at + 26, third, loss(6)) : sentry(at + 22, third, hp(150), loss(10))]);
      coins(at - 28, third, 2);
    }
    z = at + extra + whole(58, 66);
  }
  // A last guard before the boss, in the lane that lines up the shot.
  rows.push([sentry(z, 0, round5(210 * tough), Math.round(12 + tier * 0.35))]);

  const hp = round5(2200 * tough * (slot === 5 ? 1.3 : 1));
  const style = slot === 5 ? 'colossus' : BOSS_STYLES[zoneIndex][slot];
  return {
    name: zone.courses[slot], boss: zone.bosses[slot], zone: zone.name, type, hp,
    speed: Math.min(31, 25 + zoneIndex * 0.7 + (type === 'slalom' ? 2.5 : type === 'siege' ? -5 : 0)),
    start: 7, stop: z + 62, palette: zone.palette,
    ...fight(tier, style, {
      ...(slot === 5 ? zone.final : {}),
      minion: { hp: round5(hp * 0.055), loss: Math.round(5 + tier * 0.25) }
    }),
    rows
  };
}

export const COURSES = [
  ...FIRST_ZONE.map(course => ({ zone: 'Sunset Mesa', type: 'classic', minion: { hp: 70, loss: 5 }, ...course })),
  ...Array.from({ length: 30 }, (_, index) => build(index + 6))
];
COURSES[5].type = 'citadel';

export const ZONE_NAMES = ['Sunset Mesa', ...ZONES.map(zone => zone.name)];
