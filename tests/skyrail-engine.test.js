import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSES } from '../src/skyrail/courses.js';
import { readSkyrailProgress, saveSkyrailProgress, SkyrailRun } from '../src/skyrail/engine.js';

test('Shots charge the gate in their path and only the gate the squad crosses changes its size', () => {
  const run = new SkyrailRun(0);
  run.steer(-1);
  while (run.distance < 110) run.step(1 / 60);
  const row = run.entities.filter(item => item.z === 110);
  assert.ok(row[0].charge > 0);
  assert.equal(row[2].charge, 0);
  assert.ok(run.bots > 10);
  assert.ok(row.every(item => item.dead));
});

test('Every Skyrail course has a route that reaches the boss, dodges its attacks, and wins', () => {
  const routes = [
    [[0, -1], [118, 0], [201, 1], [266, -1], [404, 0]],
    [[0, 1], [175, -1], [240, 1], [308, -1], [447, 1], [540, 0]],
    [[0, -1], [175, 1], [235, -1], [381, 0], [473, 1], [519, -1], [577, 0]],
    [[0, 0], [170, -1], [231, 1], [313, 0], [350, -1], [460, 1], [515, 0]],
    [[0, 1], [165, 0], [230, -1], [366, 1], [443, 1], [515, 0]],
    [[0, -1], [175, 1], [321, -1], [368, 0], [530, -1], [615, 0]]
  ];
  assert.equal(routes.length, COURSES.length);
  for (const [index, route] of routes.entries()) {
    const run = new SkyrailRun(index);
    let step = 0;
    let warning = false;
    for (let frame = 0; frame < 3000 && run.state === 'running'; frame++) {
      if (step < route.length && run.distance >= route[step][0]) run.steer(route[step++][1]);
      if (run.bossTime) run.steer(run.attack?.lane === 0 ? 1 : 0);
      run.step(1 / 60);
      warning ||= Boolean(run.attack);
      if (run.distance < run.course.stop) assert.equal(run.boss.hp, run.boss.maxHp);
    }
    assert.equal(run.distance, run.course.stop);
    assert.equal(warning, true, run.course.name);
    assert.equal(run.state, 'won', run.course.name);
  }
});

test('Staying in a marked lane costs bots and the last course cannot be won by idling', () => {
  const run = new SkyrailRun(0);
  while (!run.attack && run.state === 'running') run.step(1 / 60);
  assert.ok(run.attack);
  const before = run.bots;
  while (run.attack && run.state === 'running') run.step(1 / 60);
  assert.ok(run.bots < before);

  const last = new SkyrailRun(COURSES.length - 1);
  while (last.state === 'running') last.step(1 / 60);
  assert.equal(last.state, 'lost');
});

test('Skyrail keeps unlocks per player and replaying cannot erase a later unlock', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  saveSkyrailProgress(storage, 'player-a', 3);
  saveSkyrailProgress(storage, 'player-a', 1);
  saveSkyrailProgress(storage, 'player-b', 2);
  assert.equal(readSkyrailProgress(storage, 'player-a'), 3);
  assert.equal(readSkyrailProgress(storage, 'player-b'), 2);
  assert.equal(readSkyrailProgress(storage, 'player-c'), 0);
});
