import { VIEW_DEPTH } from './engine.js';
import { ellipse, makeProjection, paintLandscape, paintTrack, polygon, stroke } from './scenery.js';

const AQUA = '#8cf5d8';
const PINK = '#ff9a82';
const GOLD = '#ffe194';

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

function robot(ctx, { x, y, p }, size, phase, hostile = false, boss = false) {
  const unit = p * size;
  const colors = hostile
    ? { light: '#fba58a', front: '#b65150', side: '#733b4c', visor: '#ffd58b' }
    : { light: '#e0fff1', front: '#5ac8b0', side: '#257d82', visor: '#f9d28a' };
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
  if (boss) {
    stroke(ctx, colors.side, 0.12, -0.31, torso - 0.7, -0.45, torso - 1.05);
    stroke(ctx, colors.side, 0.12, 0.36, torso - 0.67, 0.48, torso - 1);
    ellipse(ctx, GOLD, -0.45, torso - 1.06, 0.1, 0.1);
    ellipse(ctx, GOLD, 0.48, torso - 1.02, 0.1, 0.1);
  }
  ctx.restore();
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

    if (run.attack) {
      const { lane: target, at } = run.attack;
      const bounds = [-0.49, 0.49].map(offset => target + offset);
      const corners = [project(bounds[0], -38), project(bounds[1], -38),
        project(bounds[1], 115), project(bounds[0], 115)];
      polygon(ctx, at - run.bossTime > 0.24 ? '#ff623875' : '#ff864fc7', ...corners.map(({ x, y }) => [x, y]));
      const marker = project(target, 33, unit * 0.1);
      label(ctx, 'CLEAR LANE', marker.x, marker.y, Math.max(10, 15 * marker.p), PINK);
    }

    for (const shot of run.shots) {
      const depth = shot.z - run.distance;
      if (depth < 0 || depth > 246) continue;
      const tip = project(shot.x, depth, unit * 0.037);
      const tail = project(shot.x, depth - 10, unit * 0.037);
      stroke(ctx, '#ffd66566', 5 * tip.p, tail.x, tail.y, tip.x, tip.y);
      stroke(ctx, GOLD, 2.1 * tip.p, tail.x, tail.y, tip.x, tip.y);
    }

    for (let index = run.entities.length - 1; index >= 0; index--) {
      const item = run.entities[index];
      const depth = item.z - run.distance;
      if (item.dead || depth > (item.kind === 'boss' ? 260 : VIEW_DEPTH - 35) || depth < 0) continue;
      if (item.kind === 'gate') {
        this.gate(run, item, depth);
      } else if (item.kind === 'cache') {
        this.cache(item, depth);
      } else {
        const boss = item.kind === 'boss';
        const point = project(item.x, depth);
        const size = unit * (boss ? 0.144 : 0.063);
        robot(ctx, point, size, run.time * 6, true, boss);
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
    this.effects = this.effects.filter(effect => run.time - effect.time < (effect.text ? 0.9 : 0.42));
    for (const effect of this.effects) {
      const age = run.time - effect.time;
      const text = effect.text;
      const color = effect.type === 'loss' || effect.type === 'shock' ? PINK : effect.type === 'gain' ? AQUA : GOLD;
      const depth = effect.z - run.distance;
      if (depth < -30) continue;
      const point = project(effect.x, depth, unit * (text ? 0.11 : 0.066) + (text ? age * 45 : 0));
      ctx.globalAlpha = Math.max(0, 1 - age / (text ? 0.94 : 0.44));
      if (text) {
        label(ctx, text, point.x, point.y, Math.max(13, 22 * point.p), color);
      } else {
        const amount = effect.type === 'burst' || effect.type === 'shock' ? 10 : 2;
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
