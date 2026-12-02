import { VIEW_DEPTH } from './engine.js';

export const PALETTES = {
  copper: ['#20254a', '#bd574c', '#ffc480', '#752f47', '#3e2945'],
  saffron: ['#2b3659', '#c16a46', '#ffe39c', '#844e3d', '#443647'],
  violet: ['#292044', '#864782', '#f9b0b0', '#673b6a', '#382741'],
  salt: ['#183f52', '#529195', '#efecbc', '#587a82', '#2e5363'],
  ember: ['#2a243f', '#a9484a', '#ff9e59', '#663245', '#3b243a'],
  sun: ['#283057', '#a95d67', '#fff0a4', '#855271', '#492c54'],
  frost: ['#142a4a', '#3f7fa6', '#d8f4ff', '#4a6f93', '#27405f'],
  moss: ['#16302f', '#4f8a5b', '#f1e9a3', '#3f6b52', '#243f3a'],
  neon: ['#170f33', '#7a2f9b', '#ff8fd0', '#4b2a78', '#261a4a'],
  storm: ['#141c2c', '#46566f', '#c9d6e6', '#3a475c', '#232c3c'],
  star: ['#0b0d24', '#3a2f72', '#ffd98a', '#2d2a5c', '#191a3a']
};

export function polygon(ctx, color, ...points) {
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export function ellipse(ctx, color, x, y, rx, ry) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function stroke(ctx, color, width, x, y, toX, toY) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(toX, toY);
  ctx.stroke();
}

const noise = (n) => ((Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1 + 1) % 1;

export function paintLandscape(ctx, w, h, palette) {
  const [night, dusk, sunlight, ridge, rock] = PALETTES[palette];
  const horizon = h * 0.263;
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, night);
  sky.addColorStop(0.31, dusk);
  sky.addColorStop(0.52, sunlight);
  sky.addColorStop(1, rock);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const sunX = w * 0.73;
  const sunY = horizon * 0.74;
  const sunSize = Math.min(w, h) * 0.072;
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunSize * 3.7);
  glow.addColorStop(0, sunlight + 'bd');
  glow.addColorStop(1, sunlight + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ellipse(ctx, '#ffe3af', sunX, sunY, sunSize, sunSize);

  for (let i = 0; i < 42; i++) {
    const y = noise(i + 42) * horizon * 0.86;
    const x = noise(i) * w;
    const length = w * (0.018 + noise(i + 154) * 0.15);
    const color = i % 4 === 0 ? '#ffe5c476' : '#f6bc9426';
    stroke(ctx, color, i % 4 === 0 ? 1 : 2, x, y, x + length, y);
  }

  for (let layer = 0; layer < 4; layer++) {
    const base = horizon + h * (0.05 + layer * 0.205);
    const points = [[-4, h], [-4, base]];
    for (let i = 0; i <= 18; i++) {
      const x = w * i / 18;
      const valley = Math.min(1, Math.abs(x / w - 0.5) * 2);
      const top = base - h * (0.02 + noise(i + 23 * layer) * 0.12) * (0.48 + valley);
      points.push([x, top]);
    }
    points.push([w, h]);
    polygon(ctx, [dusk, ridge, rock, '#201b32'][layer], ...points);
    for (let i = 1; i < points.length - 2; i++) {
      const [x, y] = points[i];
      const [endX, endY] = points[i + 1];
      polygon(ctx, i % 2 === 0 ? '#ffc3851c' : '#130c3022', [x, y], [endX, endY], [endX - w * 0.035, base + h * 0.2]);
    }
  }

  for (let i = 0; i < 39; i++) {
    const x = w * noise(i + 272);
    const y = horizon + noise(i + 340) * (h - horizon);
    const length = w * (0.02 + noise(i + 410) * 0.12);
    stroke(ctx, i % 3 ? '#ffc08720' : '#ffbc7055', 1, x, y, x + length, y - h * 0.008);
  }
}

export function makeProjection(w, h) {
  const width = Math.min(w, h * 1.58);
  const unit = width * 0.245;
  const flight = (width / w) ** 0.4;
  return (x, depth, height = 0) => {
    const p = 100 / (100 + Math.max(-44, depth));
    return {
      x: w / 2 + x * unit * p,
      y: h * (0.235 + 0.57 * p) - height * p * flight,
      p,
      width
    };
  };
}

export function paintTrack(ctx, project, distance) {
  const tile = 24;
  const ground = (x1, x2, front, back, color, lift = 0) => {
    const corners = [project(x1, front, lift), project(x2, front, lift), project(x2, back, lift), project(x1, back, lift)];
    polygon(ctx, color, ...corners.map(({ x, y }) => [x, y]));
  };

  const distant = VIEW_DEPTH * 6;
  ground(-1.73, 1.73, VIEW_DEPTH, distant, '#494255');
  ground(-1.73, 1.73, -44, VIEW_DEPTH, '#252839');
  ground(-1.61, 1.61, -44, VIEW_DEPTH, '#263447', 6);

  const far = Math.floor((distance + VIEW_DEPTH) / tile) * tile;
  for (let z = far; z > distance - 40; z -= tile) {
    const depth = z - distance;
    const closer = Math.max(-44, depth - tile);
    ground(-1.57, 1.57, closer, depth, (z / tile % 2) ? '#354857' : '#304252', 7);
    ground(-1.55, 1.55, depth - 1.5, depth, '#4a5d65', 7);
    for (const side of [-1, 1]) {
      const x = side * 1.64;
      const near = project(x, depth, 8);
      const top = project(x, depth, 30);
      stroke(ctx, '#8a8681', 5 * top.p, near.x, near.y, top.x, top.y);
      const next = project(x, closer, 30);
      stroke(ctx, '#b39a85', 3 * next.p, top.x, top.y, next.x, next.y);
      if (z / tile % 3 === 0) {
        const light = project(x, depth, 32);
        ellipse(ctx, '#f6bc74', light.x, light.y, 4 * light.p, 2 * light.p);
      }
      const seam = side * 0.5;
      ground(seam - 0.024, seam + 0.024, depth - 13, depth - 5, '#9fa8a268', 8);
    }
  }
}
