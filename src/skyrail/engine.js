import { COURSES } from './courses.js';

const MAX_BOTS = 120;
const BOSS_RANGE = 115;
const SHOT_SPEED = 174;
export const TRACK_LIMIT = 1.31;
export const VIEW_DEPTH = 350;

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const lane = (x) => clamp(Math.round(x), -1, 1);
const progressKey = (player) => `juegitos_skyrail_v1_${player}`;

export function readSkyrailProgress(storage, player) {
  try {
    const saved = JSON.parse(storage?.getItem(progressKey(player)));
    const count = Number.isInteger(saved?.cleared) ? saved.cleared : 0;
    return clamp(count, 0, COURSES.length);
  } catch {
    return 0;
  }
}

export function saveSkyrailProgress(storage, player, cleared) {
  try {
    cleared = Math.max(cleared, readSkyrailProgress(storage, player));
    storage?.setItem(progressKey(player), JSON.stringify({ cleared }));
  } catch {
    // Course progression is still available during this play session.
  }
  return cleared;
}

export class SkyrailRun {
  constructor(index) {
    this.course = COURSES[index];
    this.entities = this.course.rows.flat().map((item) => {
      if (item.kind !== 'gate') return { ...item, maxHp: item.hp };
      return { ...item, amount: Number(item.value.replace('−', '-').slice(item.value.startsWith('×') ? 1 : 0)), charge: 0 };
    });
    this.boss = { kind: 'boss', z: this.course.stop + BOSS_RANGE, x: 0, hp: this.course.hp, maxHp: this.course.hp };
    this.entities.push(this.boss);
    this.entities.sort((first, second) => first.z - second.z);
    this.bots = this.course.start;
    this.pulse = 1;
    this.x = 0;
    this.target = 0;
    this.distance = 0;
    this.time = 0;
    this.volley = 0;
    this.bossTime = 0;
    this.nextAttack = 1.25;
    this.attack = null;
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

  hit(item, power) {
    if (item.kind === 'gate') {
      if (!item.value.startsWith('×')) {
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
    if (item.kind === 'cache') {
      if (item.reward === '+8 bots') {
        this.changeBots(8, item.x, item.z);
      } else {
        this.pulse = Math.max(this.pulse, item.reward === 'Arc pulse' ? 3 : 2);
        this.emit('gain', item.x, item.z, item.reward);
      }
    }
    if (item.kind === 'boss') this.state = 'won';
  }

  gateAmount(item) {
    return item.amount + Math.min(6, Math.floor(item.charge / 25));
  }

  gateLabel(item) {
    const amount = this.gateAmount(item);
    if (item.value.startsWith('×')) return item.value;
    return amount < 0 ? `−${-amount}` : `+${amount}`;
  }

  fire() {
    const count = Math.min(7, this.bots);
    const power = Math.max(1, Math.ceil(this.bots ** 0.74 * (0.58 + this.pulse * 0.25) / count));
    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.39;
      this.shots.push({ x: this.x + offset, z: this.distance + 4 + (i % 3) * 2, power });
    }
  }

  moveShots(dt) {
    this.shots = this.shots.filter((shot) => {
      const end = shot.z + SHOT_SPEED * dt;
      const target = this.entities.find((item) => !item.dead && item.z >= shot.z && item.z <= end
        && item.z - this.distance <= 220 && (item.kind === 'boss'
          ? Math.abs(shot.x - item.x) < 0.52
          : item.kind === 'gate' ? lane(shot.x) === item.x : Math.abs(shot.x - item.x) < 0.29));
      if (target) {
        this.hit(target, shot.power);
        return false;
      }
      shot.z = end;
      return end < this.distance + VIEW_DEPTH;
    });
  }

  meetTrack() {
    for (const item of this.entities) {
      if (item.dead || item.z > this.distance) continue;
      item.dead = true;
      if (lane(this.x) !== item.x) continue;
      if (item.kind === 'gate') {
        const change = item.value.startsWith('×') ? this.bots * (item.amount - 1) : this.gateAmount(item);
        this.changeBots(change, this.x, this.distance);
        if (!change) this.emit('charge', this.x, this.distance, '0');
      } else {
        const loss = item.loss ?? 3;
        this.changeBots(-Math.ceil(loss * item.hp / item.maxHp), this.x, this.distance);
      }
      if (this.state !== 'running') break;
    }
  }

  runBoss(dt) {
    this.bossTime += dt;
    if (!this.attack && this.bossTime >= this.nextAttack) {
      this.attack = { lane: lane(this.x), at: this.bossTime + 0.72 };
    }
    if (this.attack && this.bossTime >= this.attack.at) {
      const target = this.attack.lane;
      this.emit('shock', target, this.distance);
      if (lane(this.x) === target) {
        this.changeBots(-Math.max(3, Math.ceil(this.bots * 0.25)), this.x, this.distance);
      }
      this.attack = null;
      this.nextAttack = this.bossTime + 1.15;
    }
    if (this.bossTime >= 18 && this.state === 'running') this.state = 'timeout';
  }

  step(dt) {
    this.events.length = 0;
    if (this.state !== 'running') return;
    this.time += dt;
    this.x += clamp(this.target - this.x, -4.8 * dt, 4.8 * dt);
    this.distance = Math.min(this.course.stop, this.distance + this.course.speed * dt);
    this.meetTrack();
    if (this.state !== 'running') return;
    this.volley -= dt;
    if (this.volley <= 0) {
      this.fire();
      this.volley += 0.17 - (this.pulse - 1) * 0.017;
    }
    this.moveShots(dt);
    if (this.state === 'running' && this.distance === this.course.stop) this.runBoss(dt);
  }
}
