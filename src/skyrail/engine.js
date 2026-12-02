import { COURSES } from './courses.js';

const MAX_BOTS = 120;
const BOSS_RANGE = 115;
const SHOT_SPEED = 174;
const MAX_RANK = 50;
export const TRACK_LIMIT = 1.31;
export const VIEW_DEPTH = 350;
export const PULSES = ['Single pulse', 'Twin pulse', 'Arc pulse', 'Nova pulse'];

// Permanent upgrades. Players buy them with bolts they earn in runs. Nothing is for sale.
export const UPGRADES = [
  { id: 'power', name: 'Blaster cores', detail: '+12% shot damage', max: 20, cost: 30, growth: 1.36 },
  { id: 'rate', name: 'Rapid coils', detail: 'Bots fire 5% faster', max: 12, cost: 45, growth: 1.48 },
  { id: 'thrust', name: 'Side thrusters', detail: 'Quicker lane changes', max: 8, cost: 40, growth: 1.5 },
  { id: 'squad', name: 'Bot bay', detail: '+1 bot at the start', max: 10, cost: 50, growth: 1.5 },
  { id: 'plating', name: 'Hull plating', detail: 'Hits cost 6% fewer bots', max: 8, cost: 60, growth: 1.5 },
  { id: 'charger', name: 'Gate charger', detail: 'Gates charge faster and higher', max: 8, cost: 45, growth: 1.48 },
  { id: 'salvage', name: 'Salvage magnet', detail: '+10% bolts from every run', max: 10, cost: 60, growth: 1.5 }
];

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const lane = (x) => clamp(Math.round(x), -1, 1);
const progressKey = (player) => `juegitos_skyrail_v1_${player}`;
const whole = (n, low, high) => Number.isFinite(n) ? clamp(Math.floor(n), low, high) : low;

export function upgradeLevel(profile, id) {
  const upgrade = UPGRADES.find(item => item.id === id);
  return upgrade ? whole(profile?.upgrades?.[id], 0, upgrade.max) : 0;
}

export function upgradeCost(id, level) {
  const upgrade = UPGRADES.find(item => item.id === id);
  if (!upgrade || level >= upgrade.max) return null;
  return Math.round(upgrade.cost * upgrade.growth ** level / 5) * 5;
}

const rankStep = (rank) => 70 + 35 * (rank - 1);

/** Pilot rank from total XP. `into` and `need` describe progress toward the next rank. */
export function rankFor(xp) {
  let rank = 1;
  let into = Math.max(0, Math.floor(xp) || 0);
  while (rank < MAX_RANK && into >= rankStep(rank)) into -= rankStep(rank++);
  return { rank, into: rank === MAX_RANK ? 0 : into, need: rank === MAX_RANK ? 0 : rankStep(rank) };
}

/** Turns a saved profile into the numbers a run uses. */
export function loadout(profile) {
  const level = (id) => upgradeLevel(profile, id);
  const { rank } = rankFor(profile?.xp);
  return {
    damage: (1 + 0.12 * level('power')) * (1 + 0.02 * (rank - 1)),
    interval: 0.95 ** level('rate'),
    thrust: 4.8 + 0.55 * level('thrust'),
    bots: level('squad'),
    guard: 1 - 0.06 * level('plating'),
    chargeStep: 25 / (1 + 0.18 * level('charger')),
    chargeCap: 6 + level('charger'),
    salvage: 1 + 0.1 * level('salvage')
  };
}

export function readSkyrailProfile(storage, player, fallback = null) {
  let saved = null;
  try {
    saved = JSON.parse(storage?.getItem(progressKey(player)));
  } catch {
    // A damaged save starts fresh.
  }
  saved ??= fallback;
  const upgrades = {};
  for (const { id } of UPGRADES) upgrades[id] = upgradeLevel(saved, id);
  return {
    cleared: whole(saved?.cleared, 0, COURSES.length),
    bolts: whole(saved?.bolts, 0, 9999999),
    xp: whole(saved?.xp, 0, 99999999),
    upgrades
  };
}

export function saveSkyrailProfile(storage, player, profile) {
  // Another tab or an older build may hold a later unlock. Never move it backward.
  profile.cleared = Math.max(profile.cleared, readSkyrailProfile(storage, player).cleared);
  try {
    if (!storage) return false;
    storage.setItem(progressKey(player), JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export const readSkyrailProgress = (storage, player) => readSkyrailProfile(storage, player).cleared;

export function saveSkyrailProgress(storage, player, cleared) {
  const profile = readSkyrailProfile(storage, player);
  profile.cleared = Math.max(profile.cleared, clamp(cleared, 0, COURSES.length));
  saveSkyrailProfile(storage, player, profile);
  return profile.cleared;
}

export function buyUpgrade(profile, id) {
  const level = upgradeLevel(profile, id);
  const cost = upgradeCost(id, level);
  if (cost === null || profile.bolts < cost) return false;
  profile.bolts -= cost;
  profile.upgrades[id] = level + 1;
  return true;
}

/** Pays a finished run into the profile. Returns what the result screen shows. */
export function settleRun(profile, run) {
  const won = run.state === 'won';
  const first = won && run.index >= profile.cleared;
  const prize = won ? run.course.prize * (first ? 2 : 1) + Math.floor(run.bots / 3) : 0;
  const bolts = Math.round((run.loot + prize) * run.gear.salvage);
  const xp = Math.floor(run.distance / 12) + run.kills * 3 + (won ? 30 + run.index * 6 : 0);
  const before = rankFor(profile.xp).rank;
  profile.xp += xp;
  const rank = rankFor(profile.xp).rank;
  let rankBolts = 0;
  for (let step = before + 1; step <= rank; step++) rankBolts += 20 + 10 * step;
  profile.bolts += bolts + rankBolts;
  if (won) profile.cleared = Math.max(profile.cleared, run.index + 1);
  return { bolts, xp, first, rank, rankUps: rank - before, rankBolts };
}

export class SkyrailRun {
  constructor(index, gear = loadout()) {
    this.index = index;
    this.course = COURSES[index];
    this.gear = gear;
    this.entities = this.course.rows.flat().map((item) => {
      if (item.kind !== 'gate') return { ...item, maxHp: item.hp };
      const mark = item.value[0];
      const op = mark === '×' ? 'times' : mark === '÷' ? 'split' : 'add';
      return { ...item, op, amount: Number(item.value.replace('−', '-').slice(op === 'add' ? 0 : 1)), charge: 0 };
    });
    this.boss = { kind: 'boss', z: this.course.stop + BOSS_RANGE, x: 0, hp: this.course.hp, maxHp: this.course.hp };
    this.entities.push(this.boss);
    this.entities.sort((first, second) => first.z - second.z);
    this.bots = this.course.start + gear.bots;
    this.pulse = 1;
    this.x = 0;
    this.target = 0;
    this.distance = 0;
    this.time = 0;
    this.volley = 0;
    this.loot = 0;
    this.kills = 0;
    this.bossTime = 0;
    this.nextAttack = 1.25;
    this.moveIndex = 0;
    this.flip = 1;
    this.attacks = [];
    this.shots = [];
    this.events = [];
    this.state = 'running';
  }

  steer(x) {
    this.target = clamp(x, -TRACK_LIMIT, TRACK_LIMIT);
  }

  emit(type, x, z, text = '') {
    this.events.push({ type, x, z, text });
  }

  changeBots(amount, x, z) {
    const previous = this.bots;
    this.bots = clamp(previous + amount, 0, MAX_BOTS);
    const change = this.bots - previous;
    if (change) this.emit(change > 0 ? 'gain' : 'loss', x, z, change > 0 ? `+${change}` : `−${-change}`);
    if (!this.bots) this.state = 'lost';
  }

  /** A hit from a hazard. Hull plating softens it. Gates are a choice, so they do not use this. */
  takeHit(raw, x, z) {
    this.changeBots(-Math.max(1, Math.ceil(raw * this.gear.guard)), x, z);
  }

  collect(amount, x, z) {
    this.loot += amount;
    this.emit('bolt', x, z, `+${amount}⬢`);
  }

  hit(item, power) {
    if (item.kind === 'gate') {
      if (item.op === 'add') {
        const previous = this.gateAmount(item);
        item.charge += power;
        if (this.gateAmount(item) !== previous) this.emit('charge', item.x, item.z);
      }
      return;
    }

    if (item.kind === 'boss' && this.distance < this.course.stop) return;
    item.hp = Math.max(0, item.hp - power);
    if (item.hp) {
      this.emit('hit', item.x, item.z);
      return;
    }
    item.dead = true;
    this.emit('burst', item.x, item.z);
    if (item.kind === 'boss') {
      this.state = 'won';
      return;
    }
    this.kills++;
    if (item.kind !== 'cache') {
      this.collect(1 + Math.floor(this.index / 6), item.x, item.z);
    } else if (item.reward.endsWith('bots')) {
      this.changeBots(parseInt(item.reward, 10), item.x, item.z);
    } else if (item.reward.endsWith('bolts')) {
      this.collect(parseInt(item.reward, 10), item.x, item.z);
    } else {
      this.pulse = Math.max(this.pulse, PULSES.indexOf(item.reward) + 1);
      this.emit('gain', item.x, item.z, item.reward);
    }
  }

  gateAmount(item) {
    return item.amount + Math.min(this.gear.chargeCap, Math.floor(item.charge / this.gear.chargeStep));
  }

  gateLabel(item) {
    const amount = this.gateAmount(item);
    if (item.op !== 'add') return item.value;
    return amount < 0 ? `−${-amount}` : `+${amount}`;
  }

  fire() {
    const count = Math.min(7, this.bots);
    const base = Math.max(1, Math.ceil(this.bots ** 0.74 * (0.58 + this.pulse * 0.25) / count));
    const power = base * this.gear.damage;
    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.39;
      this.shots.push({ x: this.x + offset, z: this.distance + 4 + (i % 3) * 2, power });
    }
  }

  blocks(item, shot) {
    if (item.kind === 'boss') return Math.abs(shot.x - item.x) < 0.52;
    if (item.kind === 'gate') return lane(shot.x) === item.x;
    if (item.kind === 'bolt' || item.kind === 'fence') return false;
    return Math.abs(shot.x - item.x) < 0.29;
  }

  moveShots(dt) {
    this.shots = this.shots.filter((shot) => {
      const end = shot.z + SHOT_SPEED * dt;
      let target = null;
      for (const item of this.entities) {
        if (item.dead || item.z < shot.z || item.z > end || item.z - this.distance > 220) continue;
        if ((!target || item.z < target.z) && this.blocks(item, shot)) target = item;
      }
      if (target) {
        this.hit(target, shot.power);
        return false;
      }
      shot.z = end;
      return end < this.distance + VIEW_DEPTH;
    });
  }

  moveHazards(dt) {
    for (const item of this.entities) {
      if (item.dead) continue;
      if (item.kind === 'drone') {
        item.x = clamp(item.home + item.sway * Math.sin(item.rate * this.time + item.phase), -1, 1);
      } else if (item.speed && !(item.z - this.distance > item.wake)) {
        item.z -= item.speed * dt;
      }
    }
  }

  meetTrack() {
    for (const item of this.entities) {
      if (item.dead || item.z > this.distance) continue;
      item.dead = true;
      if (lane(this.x) !== lane(item.x)) continue;
      if (item.kind === 'gate') {
        const change = item.op === 'times' ? this.bots * (item.amount - 1)
          : item.op === 'split' ? Math.ceil(this.bots / item.amount) - this.bots
            : this.gateAmount(item);
        this.changeBots(change, this.x, this.distance);
        if (!change) this.emit('charge', this.x, this.distance, '0');
      } else if (item.kind === 'bolt') {
        this.collect(item.amount, this.x, this.distance);
      } else if (item.kind === 'fence') {
        this.takeHit(item.loss, this.x, this.distance);
      } else {
        this.takeHit((item.loss ?? 3) * item.hp / item.maxHp, this.x, this.distance);
      }
      if (this.state !== 'running') break;
    }
  }

  launch(move, pace) {
    const { warn, gap, minion } = this.course;
    const now = this.bossTime;
    const here = lane(this.x);
    const mark = (lanes, delay) => this.attacks.push({ lanes, at: now + delay, from: now });
    this.flip = -this.flip;
    if (move === 'pair') {
      mark([here, here ? 0 : this.flip], warn * pace * 1.2);
    } else if (move === 'flank') {
      mark([-1, 1], warn * pace * 1.1);
    } else if (move === 'sweep') {
      for (let step = 0; step < 3; step++) mark([(step - 1) * this.flip + 0], warn * pace * 1.15 + step * 0.52);
    } else if (move === 'summon') {
      for (const x of [here, here ? 0 : this.flip]) {
        this.entities.push({
          kind: 'sentry', x, z: this.distance + 150, speed: 58, minion: true,
          hp: minion.hp, maxHp: minion.hp, loss: minion.loss
        });
      }
      this.emit('summon', this.boss.x, this.boss.z);
      this.nextAttack = now + gap * pace + 0.5;
    } else {
      mark([here], warn * pace);
    }
  }

  runBoss(dt) {
    const { moves, gap, bite, drift, rage, limit } = this.course;
    if (!this.bossTime) this.emit('banner', 0, this.distance + 30, this.course.boss);
    this.bossTime += dt;
    const pace = rage && this.boss.hp < this.boss.maxHp / 2 ? 0.8 : 1;
    this.enraged = pace < 1;
    if (drift) this.boss.x = drift.reach * Math.sin(this.bossTime * drift.rate);
    if (!this.attacks.length && this.bossTime >= this.nextAttack) {
      this.launch(moves[this.moveIndex++ % moves.length], pace);
    }
    if (!this.attacks.length) return this.checkClock(limit);

    this.attacks = this.attacks.filter((attack) => {
      if (this.bossTime < attack.at || this.state !== 'running') return true;
      for (const target of attack.lanes) this.emit('shock', target, this.distance);
      if (attack.lanes.includes(lane(this.x))) {
        this.takeHit(Math.max(3, this.bots * bite), this.x, this.distance);
      }
      return false;
    });
    if (!this.attacks.length) this.nextAttack = this.bossTime + gap * pace;
    this.checkClock(limit);
  }

  checkClock(limit) {
    if (this.bossTime >= limit && this.state === 'running') this.state = 'timeout';
  }

  step(dt) {
    this.events.length = 0;
    if (this.state !== 'running') return;
    this.time += dt;
    this.x += clamp(this.target - this.x, -this.gear.thrust * dt, this.gear.thrust * dt);
    this.distance = Math.min(this.course.stop, this.distance + this.course.speed * dt);
    this.moveHazards(dt);
    this.meetTrack();
    if (this.state !== 'running') return;
    this.volley -= dt;
    if (this.volley <= 0) {
      this.fire();
      this.volley += (0.17 - (this.pulse - 1) * 0.017) * this.gear.interval;
    }
    this.moveShots(dt);
    if (this.state === 'running' && this.distance === this.course.stop) this.runBoss(dt);
  }
}
