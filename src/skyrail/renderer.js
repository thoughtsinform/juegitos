import { VIEW_DEPTH } from './engine.js';
import { ellipse, makeProjection, paintLandscape, paintTrack, polygon, stroke } from './scenery.js';

const AQUA = '#8cf5d8';
const PINK = '#ff9a82';
const GOLD = '#ffe194';
// Shots change color as the pulse level grows.
const SHOT_COLORS = ['#ffd665', '#c9f29a', '#7fe9ff', '#e6a8ff'];
const HOSTILE = { light: '#fba58a', front: '#b65150', side: '#733b4c', visor: '#ffd58b' };
const FRIENDLY = { light: '#e0fff1', front: '#5ac8b0', side: '#257d82', visor: '#f9d28a' };
// Each boss style has its own colors and its own outline.
const BOSS_LOOKS = {
  warden: HOSTILE,
  twin: { light: '#ffc38a', front: '#c8692f', side: '#7a3b2c', visor: '#fff1a8' },
  sweeper: { light: '#bfe8ef', front: '#3f8a9a', side: '#27505f', visor: '#ff9a82' },
  hive: { light: '#e6e58f', front: '#8f8a35', side: '#55532a', visor: '#ff8a5c' },
  drifter: { light: '#dcc2ff', front: '#8457c2', side: '#4a3378', visor: '#9af5e0' },
  crusher: { light: '#d7dbe3', front: '#7b8494', side: '#444b5a', visor: '#ff6e5c' },
  storm: { light: '#bcd4ff', front: '#4667b5', side: '#2a3a70', visor: '#fff3a0' },
  colossus: { light: '#ffe7a6', front: '#c9483f', side: '#6e2740', visor: '#ffffff' }
};

function label(ctx, text, x, y, size, color = '#fff5df') {
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#102332';
  ctx.lineWidth = Math.max(2, size * 0.19);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function robot(ctx, { x, y, p }, size, phase, colors = FRIENDLY, boss = '') {
  const unit = p * size;
  ellipse(ctx, '#111b2a77', x + unit * 0.18, y + 1, unit * 0.73, unit * 0.21);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit, unit);
  const lift = Math.sin(phase) * (boss ? 0.045 : 0.12);
  const torso = -0.95 + lift;
  for (const side of [-1, 1]) {
    const footX = side * 0.38 + Math.sin(phase * 0.7) * side * 0.08;
    const footY = -Math.max(0, side * lift) * 1.4;
    stroke(ctx, colors.side, 0.29, side * 0.29, torso + 0.31, footX, footY - 0.08);
    ellipse(ctx, colors.front, footX, footY - 0.07, 0.25, 0.14);
    polygon(ctx, colors.side, [side * 0.47, torso - 0.12], [side * 0.73, torso + 0.02],
      [side * 0.76, torso + 0.48], [side * 0.5, torso + 0.39]);
    ellipse(ctx, colors.light, side * 0.62, torso + 0.08, 0.13, 0.12);
  }
  polygon(ctx, colors.side, [-0.52, torso], [0.55, torso], [0.54, torso + 0.45],
    [0.22, torso + 0.61], [-0.4, torso + 0.53]);
  polygon(ctx, colors.front, [-0.52, torso], [-0.27, torso - 0.22], [0.38, torso - 0.22],
    [0.55, torso], [0.28, torso + 0.16], [-0.44, torso + 0.13]);
  polygon(ctx, colors.light, [-0.51, torso - 0.25], [-0.4, torso - 0.68], [0.25, torso - 0.8],
    [0.52, torso - 0.62], [0.53, torso - 0.29], [0.2, torso - 0.13], [-0.32, torso - 0.13]);
  polygon(ctx, colors.side, [-0.36, torso - 0.42], [0.37, torso - 0.47], [0.33, torso - 0.25], [-0.34, torso - 0.24]);
  stroke(ctx, colors.visor, 0.09, -0.22, torso - 0.33, 0.23, torso - 0.36);
  if (boss) bossParts(ctx, boss, colors, torso, phase);
  ctx.restore();
}

function bossParts(ctx, style, colors, torso, phase) {
  const antenna = (x, top) => {
    stroke(ctx, colors.side, 0.12, x * 0.8, torso - 0.7, x, torso - top);
    ellipse(ctx, GOLD, x, torso - top, 0.1, 0.1);
  };
  if (style === 'warden' || style === 'twin') {
    antenna(-0.45, 1.05);
    antenna(0.48, 1);
    if (style === 'twin') antenna(0.02, 1.2);
  } else if (style === 'sweeper') {
    for (const side of [-1, 1]) {
      polygon(ctx, colors.front, [side * 0.7, torso - 0.1], [side * 1.5, torso - 0.5], [side * 1.4, torso + 0.2]);
    }
  } else if (style === 'hive') {
    for (let pod = 0; pod < 5; pod++) ellipse(ctx, GOLD, -0.6 + pod * 0.3, torso - 0.95 - (pod % 2) * 0.12, 0.11, 0.11);
  } else if (style === 'drifter') {
    ctx.strokeStyle = '#9af5e0';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.ellipse(0, torso - 1.02, 0.55, 0.14, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (style === 'crusher') {
    for (const side of [-1, 1]) {
      polygon(ctx, colors.side, [side * 0.55, torso - 0.5], [side * 1.05, torso - 0.5], [side * 1.05, torso - 0.05], [side * 0.55, torso - 0.05]);
      ellipse(ctx, colors.visor, side * 0.8, torso - 0.28, 0.12, 0.12);
    }
  } else if (style === 'storm') {
    for (const side of [-1, 1]) {
      stroke(ctx, GOLD, 0.09, side * 0.3, torso - 0.75, side * 0.5, torso - 1.0);
      stroke(ctx, GOLD, 0.09, side * 0.5, torso - 1.0, side * 0.34, torso - 1.08);
      stroke(ctx, GOLD, 0.09, side * 0.34, torso - 1.08, side * 0.58, torso - 1.34);
    }
  } else {
    polygon(ctx, GOLD, [-0.42, torso - 0.72], [-0.44, torso - 1.12], [-0.2, torso - 0.9], [0.04, torso - 1.22],
      [0.28, torso - 0.9], [0.52, torso - 1.12], [0.5, torso - 0.72]);
    ellipse(ctx, colors.front, 0.04, torso - 0.88, 0.08, 0.08);
  }
  void phase;
}

export class SkyrailRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.landscape = document.createElement('canvas');
    this.effects = [];
  }

  resize() {
    const bounds = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(bounds.width));
    this.h = Math.max(1, Math.round(bounds.height));
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.w * ratio;
    this.canvas.height = this.h * ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.project = makeProjection(this.w, this.h);
    this.unit = Math.min(this.w, this.h * 1.5);
    this.palette = null;
  }

  capture(events, time) {
    for (const event of events) {
      this.effects.push({ ...event, time });
    }
  }

  gate(run, item, depth) {
    const { ctx, project, unit } = this;
    const color = run.gateAmount(item) < 0 ? PINK : item.value.startsWith('×') ? GOLD : AQUA;
    const height = unit * 0.155;
    const left = project(item.x - 0.45, depth, 10);
    const right = project(item.x + 0.45, depth, 10);
    const top = project(item.x, depth, height);
    const width = right.x - left.x;

    ctx.fillStyle = color + '28';
    ctx.fillRect(left.x, top.y, width, left.y - top.y);
    ctx.strokeStyle = color + 'bc';
    ctx.lineWidth = Math.max(1, 2 * left.p);
    ctx.strokeRect(left.x, top.y, width, left.y - top.y);
    for (const edge of [left, right]) {
      stroke(ctx, '#233541', 9 * edge.p, edge.x, edge.y + 2, edge.x, top.y - 3);
      stroke(ctx, color, 3 * edge.p, edge.x, edge.y - 2, edge.x, top.y);
      ellipse(ctx, '#fff6e5', edge.x, top.y, 3 * edge.p, 2 * edge.p);
    }
    label(ctx, run.gateLabel(item), top.x, top.y + (left.y - top.y) * 0.53,
      Math.max(10, unit * 0.076 * left.p), color);
  }

  cache(item, depth) {
    const { ctx, project, unit } = this;
    const { x, y, p } = project(item.x, depth);
    const size = unit * 0.06 * p;
    const yTop = y - size * 1.32;
    ellipse(ctx, '#111b2a77', x + size * 0.1, y, size * 1.34, size * 0.35);
    polygon(ctx, '#854b45', [x - size, yTop], [x + size, yTop], [x + size, y - size * 0.22], [x - size, y - size * 0.22]);
    polygon(ctx, '#d99457', [x - size, yTop], [x - size * 0.58, yTop - size * 0.34], [x + size * 0.62, yTop - size * 0.34], [x + size, yTop]);
    stroke(ctx, GOLD, Math.max(1, size * 0.14), x - size, yTop + size * 0.19, x + size, yTop + size * 0.19);
    label(ctx, Math.ceil(item.hp), x, yTop + size * 0.64, Math.max(9, size * 0.82), GOLD);
    if (depth < 180) label(ctx, item.reward, x, yTop - size * 0.59, Math.max(9, size * 0.66));
  }

  bolt(item, depth, time) {
    const { ctx, project, unit } = this;
    const { x, y, p } = project(item.x, depth, unit * 0.03);
    const size = unit * 0.021 * p;
    const turn = Math.abs(Math.cos(time * 4 + item.z));
    const points = [];
    for (let corner = 0; corner < 6; corner++) {
      const angle = Math.PI / 3 * corner;
      points.push([x + Math.cos(angle) * size * (0.35 + 0.65 * turn), y + Math.sin(angle) * size]);
    }
    polygon(ctx, '#b8793a', ...points.map(([px, py]) => [px, py + size * 0.22]));
    polygon(ctx, GOLD, ...points);
    ellipse(ctx, '#8a5a2c', x, y, size * 0.3 * (0.35 + 0.65 * turn), size * 0.3);
  }

  fence(item, depth, time) {
    const { ctx, project, unit } = this;
    const height = unit * 0.1;
    const left = project(item.x - 0.44, depth, 8);
    const right = project(item.x + 0.44, depth, 8);
    const top = project(item.x, depth, height);
    for (const edge of [left, right]) {
      stroke(ctx, '#2a2233', 10 * edge.p, edge.x, edge.y + 2, edge.x, top.y - 3);
      ellipse(ctx, '#ff5a6e', edge.x, top.y - 3, 4 * edge.p, 3 * edge.p);
    }
    const flicker = 0.75 + 0.25 * Math.sin(time * 22 + item.z);
    for (let bar = 0; bar < 3; bar++) {
      const y = top.y + (left.y - top.y) * (0.12 + bar * 0.32);
      ctx.globalAlpha = flicker;
      stroke(ctx, '#ff5a6e66', 8 * left.p, left.x, y, right.x, y);
      stroke(ctx, '#ffd0d6', 2.4 * left.p, left.x, y, right.x, y);
    }
    ctx.globalAlpha = 1;
    if (depth < 200) label(ctx, '✕', top.x, top.y - 9 * left.p, Math.max(10, unit * 0.05 * left.p), '#ff7d8c');
  }

  drone(item, depth, time) {
    const { ctx, project, unit } = this;
    const ground = project(item.x, depth);
    const { x, y, p } = project(item.x, depth, unit * 0.075 + Math.sin(time * 5 + item.z) * 3);
    const size = unit * 0.05 * p;
    ellipse(ctx, '#111b2a66', ground.x, ground.y, size * 0.9, size * 0.24);
    const spin = Math.cos(time * 30);
    stroke(ctx, '#ffd9c2', Math.max(1, size * 0.09), x - size * 1.15 * spin, y - size * 0.78, x + size * 1.15 * spin, y - size * 0.78);
    stroke(ctx, HOSTILE.side, Math.max(1, size * 0.14), x, y - size * 0.75, x, y - size * 0.35);
    polygon(ctx, HOSTILE.side, [x - size, y], [x, y - size * 0.55], [x + size, y], [x, y + size * 0.6]);
    polygon(ctx, HOSTILE.front, [x - size, y], [x, y - size * 0.55], [x + size, y], [x, y + size * 0.12]);
    ellipse(ctx, HOSTILE.visor, x, y - size * 0.1, size * 0.3, size * 0.2);
    if (depth < 170) label(ctx, Math.ceil(item.hp), x, y - size * 1.5, Math.max(10, size * 0.8), PINK);
  }

  squad(run) {
    const count = Math.min(46, run.bots);
    const columns = Math.min(8, Math.ceil(Math.sqrt(count * 1.46)));
    const size = this.unit * (count > 22 ? 0.028 : 0.04);
    const spacing = count > 22 ? 0.104 : 0.147;
    for (let index = 0; index < count; index += columns) {
      const row = Math.floor(index / columns);
      const botsInRow = Math.min(count - index, columns);
      for (let column = 0; column < botsInRow; column++) {
        const x = run.x + (column - (botsInRow - 1) / 2) * spacing;
        const depth = 8 - row * 3.65 + column % 2;
        robot(this.ctx, this.project(x, depth), size, run.time * 15 + column + row);
      }
    }
  }

  draw(run) {
    if (!this.project) this.resize();
    const { ctx, w, h, project, unit } = this;
    if (this.palette !== run.course.palette) {
      this.landscape.width = w;
      this.landscape.height = h;
      paintLandscape(this.landscape.getContext('2d'), w, h, run.course.palette);
      this.palette = run.course.palette;
    }
    ctx.drawImage(this.landscape, 0, 0);
    paintTrack(ctx, project, run.distance);

    for (const { lanes, at, from } of run.attacks) {
      const left = (at - run.bossTime) / (at - from);
      for (const target of lanes) {
        const bounds = [-0.49, 0.49].map(offset => target + offset);
        const corners = [project(bounds[0], -38), project(bounds[1], -38),
          project(bounds[1], 115), project(bounds[0], 115)];
        polygon(ctx, at - run.bossTime > 0.24 ? '#ff623860' : '#ff864fc7', ...corners.map(({ x, y }) => [x, y]));
        // A bar closes in from the far end. The strike lands when it reaches the squad.
        const front = 115 * left;
        const bar = [project(bounds[0], front), project(bounds[1], front), project(bounds[1], front + 9), project(bounds[0], front + 9)];
        polygon(ctx, '#ffe1c8d0', ...bar.map(({ x, y }) => [x, y]));
        const marker = project(target, 33, unit * 0.1);
        label(ctx, '!', marker.x, marker.y, Math.max(14, 30 * marker.p), PINK);
      }
    }

    const shotColor = SHOT_COLORS[run.pulse - 1];
    for (const shot of run.shots) {
      const depth = shot.z - run.distance;
      if (depth < 0 || depth > 246) continue;
      const tip = project(shot.x, depth, unit * 0.037);
      const tail = project(shot.x, depth - 10, unit * 0.037);
      stroke(ctx, shotColor + '66', (4 + run.pulse) * tip.p, tail.x, tail.y, tip.x, tip.y);
      stroke(ctx, run.pulse > 1 ? '#f4ffff' : GOLD, 2.1 * tip.p, tail.x, tail.y, tip.x, tip.y);
    }

    for (let index = run.entities.length - 1; index >= 0; index--) {
      const item = run.entities[index];
      const depth = item.z - run.distance;
      if (item.dead || depth > (item.kind === 'boss' ? 260 : VIEW_DEPTH - 35) || depth < 0) continue;
      if (item.kind === 'gate') {
        this.gate(run, item, depth);
      } else if (item.kind === 'cache') {
        this.cache(item, depth);
      } else if (item.kind === 'bolt') {
        this.bolt(item, depth, run.time);
      } else if (item.kind === 'fence') {
        this.fence(item, depth, run.time);
      } else if (item.kind === 'drone') {
        this.drone(item, depth, run.time);
      } else {
        const boss = item.kind === 'boss';
        const point = project(item.x, depth);
        const size = unit * (boss ? 0.23 : item.speed ? 0.05 : 0.063);
        if (boss && run.enraged) {
          ellipse(ctx, `rgba(255, 80, 60, ${0.2 + 0.12 * Math.sin(run.time * 12)})`,
            point.x, point.y - size * point.p, size * point.p * 1.25, size * point.p * 1.5);
        }
        robot(ctx, point, size, run.time * (item.speed ? 14 : 6), boss ? BOSS_LOOKS[run.course.style] : HOSTILE,
          boss ? run.course.style : '');
        if (boss && run.distance < run.course.stop) {
          ctx.beginPath();
          ctx.ellipse(point.x, point.y - size * point.p, size * point.p, size * point.p * 1.26, 0, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffd5988f';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        if (!boss && depth < 165) {
          label(ctx, Math.ceil(item.hp), point.x, point.y - size * point.p * 2, Math.max(10, size * point.p * 0.69), PINK);
        }
      }
    }

    this.squad(run);
    this.drawEffects(run);
  }

  drawEffects(run) {
    const { ctx, project, unit } = this;
    const life = effect => effect.type === 'banner' ? 1.7 : effect.text ? 0.9 : 0.42;
    this.effects = this.effects.filter(effect => run.time - effect.time < life(effect));
    for (const effect of this.effects) {
      const age = run.time - effect.time;
      const text = effect.text;
      const color = effect.type === 'loss' || effect.type === 'shock' ? PINK : effect.type === 'gain' ? AQUA : GOLD;
      const depth = effect.z - run.distance;
      if (depth < -30) continue;
      if (effect.type === 'banner') {
        ctx.globalAlpha = Math.min(1, age * 5, (1.7 - age) * 3);
        ctx.fillStyle = '#1a1326d9';
        ctx.fillRect(0, this.h * 0.4, this.w, unit * 0.2);
        label(ctx, 'BOSS', this.w / 2, this.h * 0.4 + unit * 0.06, unit * 0.045, PINK);
        label(ctx, text, this.w / 2, this.h * 0.4 + unit * 0.135, Math.min(unit * 0.075, this.w * 1.5 / text.length), GOLD);
        ctx.globalAlpha = 1;
        continue;
      }
      const point = project(effect.x, depth, unit * (text ? 0.11 : 0.066) + (text ? age * 45 : 0));
      ctx.globalAlpha = Math.max(0, 1 - age / (text ? 0.94 : 0.44));
      if (text) {
        label(ctx, text, point.x, point.y, Math.max(13, 22 * point.p), color);
      } else {
        const amount = effect.type === 'burst' || effect.type === 'shock' || effect.type === 'summon' ? 10 : 2;
        for (let j = 0; j < amount; j++) {
          const angle = j * 5.65;
          const travel = (2 + age * 53) * point.p;
          ellipse(ctx, color, point.x + Math.cos(angle) * travel,
            point.y + Math.sin(angle) * travel, (amount > 2 ? 3 : 2) * point.p, 2 * point.p);
        }
      }
      ctx.globalAlpha = 1;
    }
  }
}
