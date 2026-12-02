// A simple robot player for balance checks. It plans a short way ahead on the track
// and reacts to boss marks after a human-like delay. It is not part of the game.
import { SkyrailRun } from '../src/skyrail/engine.js';

const FRAME = 1 / 60;
const lane = (x) => Math.max(-1, Math.min(1, Math.round(x)));

function copy(run) {
  const { course, gear, ...rest } = run;
  const twin = Object.assign(Object.create(SkyrailRun.prototype), structuredClone(rest));
  twin.course = course;
  twin.gear = gear;
  return twin;
}

function score(run) {
  if (run.state === 'lost') return -1e9;
  return run.bots * (0.58 + 0.25 * run.pulse) + run.loot * 0.1;
}

function planTrack(run, horizon, deep) {
  let best = -Infinity;
  let pick = 0;
  for (const first of [-1, 0, 1]) {
    for (const second of deep ? [-1, 0, 1] : [first]) {
      const trial = copy(run);
      trial.steer(first);
      for (let frame = 0; frame < horizon && trial.state === 'running' && !trial.bossTime; frame++) {
        if (frame === Math.floor(horizon / 2)) trial.steer(second);
        trial.step(FRAME);
      }
      const value = score(trial) - Math.abs(first - run.x) * 0.01;
      if (value > best) {
        best = value;
        pick = first;
      }
    }
  }
  return pick;
}

function bossAim(run) {
  const now = run.bossTime;
  const danger = new Set();
  for (const attack of run.attacks) {
    if (attack.at - now < 0.5) attack.lanes.forEach(x => danger.add(x));
  }
  for (const item of run.entities) {
    if (item.minion && !item.dead && item.z - run.distance < 26 && item.hp > item.maxHp * 0.3) danger.add(item.x);
  }
  const wanted = lane(run.boss.x);
  if (!danger.has(wanted)) return Math.max(-1, Math.min(1, run.boss.x));
  const here = lane(run.x);
  const safe = [-1, 0, 1].filter(x => !danger.has(x));
  if (!safe.length) return here;
  return safe.sort((a, b) => Math.abs(a - here) - Math.abs(b - here) || Math.abs(a - wanted) - Math.abs(b - wanted))[0];
}

/** Plays one course. A shorter `horizon` and a longer `delay` model a casual player. */
export function autopilot(index, gear, { delay = 12, every = 24, horizon = 160, deep = true, slip = 0, seed = 1 } = {}) {
  const run = new SkyrailRun(index, gear);
  const queue = [];
  let state = seed * 2654435761 + index * 40503 >>> 0;
  const chance = () => (state = Math.imul(state ^ state >>> 13, 1597334677) + 12345 >>> 0) / 4294967296;
  let botsAtBoss = 0;
  let freeze = 0;
  for (let frame = 0; frame < 9000 && run.state === 'running'; frame++) {
    if (run.distance < run.course.stop) {
      if (frame % every === 0) run.steer(chance() < slip ? Math.floor(chance() * 3) - 1 : planTrack(run, horizon, deep));
      botsAtBoss = run.bots;
    } else {
      // A slip in the boss fight means the pilot keeps its lane for a moment and misses the mark.
      queue.push(frame % every === 0 && chance() < slip ? null : bossAim(run));
      if (queue.length > delay) {
        const aim = queue.shift();
        if (aim === null) freeze = frame + 30;
        else if (frame >= freeze) run.steer(aim);
      }
    }
    run.step(FRAME);
  }
  return { run, botsAtBoss };
}
