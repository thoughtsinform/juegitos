import { Icons } from '../icons.js';
import { sound } from '../sound.js';
import { COURSES, TYPE_LABELS, ZONE_NAMES } from './courses.js';
import {
  buyUpgrade, loadout, PULSES, rankFor, readSkyrailProfile, saveSkyrailProfile, settleRun,
  SkyrailRun, upgradeCost, upgradeLevel, UPGRADES
} from './engine.js';
import { SkyrailRenderer } from './renderer.js';

const FRAME = 1 / 60;
const DRAG_GAIN = 1.3;
const BOLT = '<span class="skyrail-bolt" aria-hidden="true">⬢</span>';
const TIPS = {
  classic: 'Shoot gates to raise their numbers. Blast crates for stronger pulses.',
  gates: 'Gates come in pairs. Charge the first, then line up the second.',
  salvage: 'Crates here hold bolts. Break as many as you can.',
  drones: 'Drones slide across the lanes. Watch where they go before you commit.',
  blockade: 'Sentries block every lane. Break through the weak one.',
  siege: 'A swarm walks at you in every lane. Thin it out before it arrives.',
  slalom: 'Laser fences cannot be shot. Find the open lane.',
  citadel: 'The zone boss changes its attacks. Watch the marked lanes.'
};
const number = (n) => n.toLocaleString('en-US');

export class SkyrailUI {
  constructor(container, { currentUser }) {
    this.player = currentUser.username;
    try {
      this.storage = window.localStorage;
    } catch {
      // The game also runs when storage is unavailable.
    }
    this.profile = readSkyrailProfile(this.storage, this.player);
    this.index = Math.min(this.profile.cleared, COURSES.length - 1);
    this.run = new SkyrailRun(this.index, loadout(this.profile));
    this.mode = 'ready';
    this.view = 'main';
    this.keys = new Set();
    this.abort = new AbortController();
    container.innerHTML = `
      <section class="skyrail" aria-label="Skyrail Rush">
        <div class="skyrail-stage">
          <canvas aria-hidden="true"></canvas>
          <header class="skyrail-header">
            <button type="button" class="skyrail-control" data-action="open-arcade-menu">
              ${Icons.menu('', 16)} Menu
            </button>
            <div class="skyrail-status">
              <span class="skyrail-course"></span>
              <span class="skyrail-location"></span>
            </div>
            <button type="button" class="skyrail-control skyrail-pause" aria-label="Pause run" hidden>Ⅱ</button>
          </header>
          <div class="skyrail-hud" hidden>
            <div class="skyrail-squad"><span>BOTS</span><strong></strong></div>
            <div class="skyrail-meter">
              <div class="skyrail-meter-label"><span></span><span></span></div>
              <progress aria-label="Course progress" max="100" value="0"></progress>
            </div>
            <div class="skyrail-squad skyrail-loot"><span>BOLTS</span><strong></strong></div>
          </div>
          <div class="skyrail-panel"></div>
          <div class="skyrail-drive" hidden>
            <button type="button" class="skyrail-control" data-steer="-1" aria-label="Move left">‹</button>
            <div><strong></strong><span>Drag to steer · Auto-fire</span></div>
            <button type="button" class="skyrail-control" data-steer="1" aria-label="Move right">›</button>
          </div>
        </div>
      </section>`;
    this.root = container.querySelector('.skyrail');
    this.canvas = this.root.querySelector('canvas');
    this.artist = new SkyrailRenderer(this.canvas);
    this.panel = this.root.querySelector('.skyrail-panel');
    this.hud = this.root.querySelector('.skyrail-hud');
    this.pauseButton = this.root.querySelector('.skyrail-pause');
    this.drive = this.root.querySelector('.skyrail-drive');
    this.progress = this.hud.querySelector('progress');
    [this.botsElement, this.lootElement] = this.hud.querySelectorAll('.skyrail-squad strong');
    this.pulseElement = this.drive.querySelector('strong');
    this.meterLabels = this.hud.querySelectorAll('.skyrail-meter-label span');

    this.wireControls();
    this.resize = new ResizeObserver(() => {
      this.artist.resize();
      this.artist.draw(this.run);
    });
    this.resize.observe(this.canvas);
    this.render(false);
  }

  wireControls() {
    const listen = (target, name, fn) => target.addEventListener(name, fn, { signal: this.abort.signal });
    listen(this.pauseButton, 'click', () => this.pause(true));
    listen(this.panel, 'click', (event) => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const { start, view, buy, course } = button.dataset;
      if (start === 'continue') {
        this.resume();
      } else if (start === 'run') {
        this.start(this.index);
      } else if (start === 'next') {
        this.start(Math.min(this.index + 1, COURSES.length - 1));
      } else if (start === 'quit') {
        this.select(this.index);
      } else if (view) {
        this.view = view;
        this.render();
      } else if (buy) {
        this.profile = readSkyrailProfile(this.storage, this.player, this.profile);
        if (buyUpgrade(this.profile, buy)) {
          this.saveProfile();
          sound.playChime();
          this.bought = buy;
        }
        this.render();
      } else if (course) {
        this.select(Number(course));
      }
    });

    listen(this.drive, 'click', (event) => {
      const direction = event.target.closest('[data-steer]')?.dataset.steer;
      if (this.mode === 'running' && direction) this.run.steer(Math.round(this.run.target) + Number(direction));
    });

    listen(this.canvas, 'pointerdown', (event) => {
      if (this.mode !== 'running' || this.drag || event.button !== 0) return;
      event.preventDefault();
      this.canvas.setPointerCapture(event.pointerId);
      this.drag = {
        id: event.pointerId, startX: event.clientX, target: this.run.target, moved: false,
        scale: this.artist.project(1, 0).x - this.artist.project(0, 0).x
      };
    });

    listen(this.canvas, 'pointermove', (event) => {
      if (this.drag?.id !== event.pointerId) return;
      const delta = event.clientX - this.drag.startX;
      if (Math.abs(delta) > 4) this.drag.moved = true;
      if (this.drag.moved) this.run.steer(this.drag.target + delta * DRAG_GAIN / this.drag.scale);
    });

    const release = (event) => {
      if (this.drag?.id !== event.pointerId) return;
      if (event.type === 'pointerup' && !this.drag.moved) {
        const bounds = this.canvas.getBoundingClientRect();
        this.run.steer(Math.round((event.clientX - bounds.left - bounds.width / 2) / this.drag.scale));
      } else if (this.mode === 'running') {
        // Settle into the nearest lane so the squad never rests on a lane line.
        this.run.steer(Math.round(this.run.target));
      }
      this.drag = null;
    };
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(this.canvas, name, release);
    listen(this.canvas, 'contextmenu', (event) => event.preventDefault());

    const steering = { ArrowLeft: -1, ArrowRight: 1, a: -1, d: 1 };
    listen(window, 'keydown', (event) => {
      if (this.mode !== 'running' || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === 'Escape' || event.key === 'p') {
        event.preventDefault();
        this.pause(true);
      } else if (Object.hasOwn(steering, event.key)) {
        event.preventDefault();
        if (this.keys.has(event.key)) return;
        this.keys.add(event.key);
        this.run.steer(Math.round(this.run.target) + steering[event.key]);
      }
    });
    listen(window, 'keyup', (event) => this.keys.delete(event.key));
    listen(window, 'pagehide', () => this.pause());
    listen(window, 'blur', () => this.pause());
    listen(document, 'visibilitychange', () => {
      if (document.hidden) this.pause();
    });
  }

  /** Shows the briefing for a course without starting it. */
  select(index) {
    this.stopFrame();
    this.index = index;
    this.run = new SkyrailRun(index, loadout(this.profile));
    this.artist.effects.length = 0;
    this.mode = 'ready';
    this.view = 'main';
    this.render();
  }

  start(index) {
    this.index = index;
    this.run = new SkyrailRun(index, loadout(this.profile));
    this.artist.effects.length = 0;
    this.view = 'main';
    this.resume();
  }

  resume() {
    if (this.mode === 'running') return;
    this.mode = 'running';
    this.lastFrame = 0;
    this.elapsed = 0;
    this.render();
    this.frame = requestAnimationFrame(this.tick);
  }

  pause(focus = false) {
    if (this.mode !== 'running') return;
    this.mode = 'paused';
    this.view = 'main';
    this.stopFrame();
    this.render(focus);
  }

  stopFrame() {
    cancelAnimationFrame(this.frame);
    this.keys.clear();
    if (this.drag && this.canvas.hasPointerCapture(this.drag.id)) {
      this.canvas.releasePointerCapture(this.drag.id);
    }
    this.drag = null;
  }

  tick = (now) => {
    this.elapsed += this.lastFrame ? Math.min(0.05, (now - this.lastFrame) / 1000) : 0;
    this.lastFrame = now;
    while (this.elapsed >= FRAME && this.run.state === 'running') {
      this.run.step(FRAME);
      this.artist.capture(this.run.events, this.run.time);
      for (const event of this.run.events) {
        if (event.type === 'gain') sound.playChime();
        if (event.type === 'bolt') sound.playPop(1.7);
        if (event.type === 'burst') sound.playPop(0.8);
        if (event.type === 'loss') {
          sound.playBlast();
          try {
            navigator.vibrate?.(35);
          } catch {
            // Vibration is a bonus.
          }
        }
      }
      this.elapsed -= FRAME;
    }

    this.artist.draw(this.run);
    this.updateHud();
    if (this.run.state === 'running') {
      this.frame = requestAnimationFrame(this.tick);
      return;
    }

    this.mode = this.run.state;
    this.stopFrame();
    this.profile = readSkyrailProfile(this.storage, this.player, this.profile);
    this.result = settleRun(this.profile, this.run);
    this.saveProfile();
    if (this.mode === 'won') sound.playFoundationClear();
    else if (this.result.rankUps) sound.playChime();
    this.render();
  };

  saveProfile() {
    // Keep the current session playable if the browser refuses a write.
    if (!saveSkyrailProfile(this.storage, this.player, this.profile)) this.storage = null;
  }

  updateHud() {
    const run = this.run;
    const inBoss = run.bossTime > 0;
    const trackValue = 100 * run.distance / run.course.stop;
    const value = Math.ceil(inBoss ? 100 * run.boss.hp / run.boss.maxHp : trackValue);
    const time = Math.ceil(Math.max(0, run.course.limit - run.bossTime));
    const key = `${this.index}|${inBoss}|${value}|${time}|${run.bots}|${run.pulse}|${run.loot}`;
    if (this.hudKey === key) return;
    this.hudKey = key;
    this.botsElement.textContent = run.bots;
    this.lootElement.textContent = run.loot;
    this.pulseElement.textContent = PULSES[run.pulse - 1];
    this.pulseElement.dataset.pulse = run.pulse;
    this.meterLabels[0].textContent = inBoss ? run.course.boss : 'Track';
    this.meterLabels[1].textContent = inBoss ? `${time}s` : `${value}%`;
    this.progress.setAttribute('aria-label', inBoss ? 'Boss health' : 'Track progress');
    this.progress.value = value;
    this.progress.classList.toggle('skyrail-boss-meter', inBoss);
    this.meterLabels[1].classList.toggle('skyrail-hurry', inBoss && time <= 5);
  }

  canBuy() {
    return UPGRADES.some(({ id }) => {
      const cost = upgradeCost(id, upgradeLevel(this.profile, id));
      return cost !== null && cost <= this.profile.bolts;
    });
  }

  pilotCard() {
    const { rank, into, need } = rankFor(this.profile.xp);
    return `
      <div class="skyrail-pilot">
        <span class="skyrail-rank">Rank ${rank}</span>
        <progress aria-label="Progress to the next rank" max="${need || 1}" value="${need ? into : 1}"></progress>
        <span class="skyrail-wallet">${BOLT} ${number(this.profile.bolts)}</span>
      </div>`;
  }

  links() {
    return `
      <div class="skyrail-links">
        <button type="button" class="skyrail-link${this.canBuy() ? ' skyrail-ping' : ''}" data-view="upgrades">Upgrades</button>
        <button type="button" class="skyrail-link" data-view="courses">Courses</button>
      </div>`;
  }

  upgradesView() {
    const rows = UPGRADES.map((upgrade) => {
      const level = upgradeLevel(this.profile, upgrade.id);
      const cost = upgradeCost(upgrade.id, level);
      const label = cost === null ? 'Max' : `${BOLT} ${number(cost)}`;
      return `
        <li class="skyrail-upgrade${this.bought === upgrade.id ? ' skyrail-bought' : ''}">
          <div>
            <strong>${upgrade.name} <em>Lv ${level}/${upgrade.max}</em></strong>
            <span>${upgrade.detail}</span>
            <progress aria-hidden="true" max="${upgrade.max}" value="${level}"></progress>
          </div>
          <button type="button" data-buy="${upgrade.id}" ${cost === null || cost > this.profile.bolts ? 'disabled' : ''}
            aria-label="${cost === null ? `${upgrade.name} is at the top level` : `Upgrade ${upgrade.name} for ${cost} bolts`}">${label}</button>
        </li>`;
    }).join('');
    return `
      <div class="skyrail-panel-inner skyrail-sheet">
        <h2>Upgrades</h2>
        ${this.pilotCard()}
        <p>Upgrades stay for good. You earn bolts in every run, win or lose. Each rank adds 2% damage.</p>
        <ul class="skyrail-upgrades">${rows}</ul>
        <button type="button" class="skyrail-start" data-view="main">Done<span aria-hidden="true">›</span></button>
      </div>`;
  }

  coursesView() {
    const zones = ZONE_NAMES.map((zone, zoneIndex) => {
      const buttons = COURSES.slice(zoneIndex * 6, zoneIndex * 6 + 6).map((course, offset) => {
        const index = zoneIndex * 6 + offset;
        const locked = index > this.profile.cleared;
        const state = locked ? 'locked' : index < this.profile.cleared ? 'cleared' : 'open';
        return `<button type="button" data-course="${index}" data-state="${state}" ${locked ? 'disabled' : ''}
          ${index === this.index ? 'aria-current="true"' : ''}
          aria-label="Course ${index + 1}, ${course.name}, ${locked ? 'locked' : state}">${index + 1}${offset === 5 ? '<i>★</i>' : ''}</button>`;
      }).join('');
      return `<section><h3>${zone}</h3><div class="skyrail-course-grid">${buttons}</div></section>`;
    }).join('');
    return `
      <div class="skyrail-panel-inner skyrail-sheet">
        <h2>Courses</h2>
        <p>${this.profile.cleared} of ${COURSES.length} cleared. A star marks a zone boss.</p>
        <div class="skyrail-zones">${zones}</div>
        <button type="button" class="skyrail-start" data-view="main">Back<span aria-hidden="true">›</span></button>
      </div>`;
  }

  mainView() {
    const { mode, run } = this;
    const course = run.course;
    const won = mode === 'won';
    const final = this.index === COURSES.length - 1;
    if (mode === 'ready') {
      return `
        <div class="skyrail-panel-inner">
          <h1>Skyrail<br>Rush</h1>
          ${this.pilotCard()}
          <div class="skyrail-brief">
            <span>${course.zone} · ${TYPE_LABELS[course.type]}</span>
            <strong>${course.name}</strong>
            <span>Boss: ${course.boss}</span>
          </div>
          <p>${TIPS[course.type]}</p>
          <button type="button" class="skyrail-start" data-start="run">Start run<span aria-hidden="true">›</span></button>
          ${this.links()}
          <small>Drag, tap a lane, or use the arrow keys</small>
        </div>`;
    }
    if (mode === 'paused') {
      return `
        <div class="skyrail-panel-inner">
          <h1>Paused</h1>
          <p>Your squad is holding position.</p>
          <button type="button" class="skyrail-start" data-start="continue">Continue run<span aria-hidden="true">›</span></button>
          <div class="skyrail-links">
            <button type="button" class="skyrail-link" data-start="run">Restart</button>
            <button type="button" class="skyrail-link" data-start="quit">Leave run</button>
          </div>
        </div>`;
    }
    const result = this.result;
    const headings = {
      lost: ['Squad down', 'Grow your squad at the gates and stay out of marked lanes. Upgrades make the next try easier.'],
      timeout: ['Time ran out', 'Line up your shots on the boss between strikes. More damage upgrades will finish it sooner.'],
      won: [final ? 'Skyrail cleared' : 'Course clear', `${course.boss} is down. ${run.bots} bots made it through.`]
    };
    const [heading, message] = headings[mode];
    return `
      <div class="skyrail-panel-inner">
        <h1>${heading}</h1>
        <p>${message}</p>
        <div class="skyrail-payout">
          <span>${BOLT} +${number(result.bolts)} bolts${result.first ? ' · first clear bonus' : ''}</span>
          <span>+${number(result.xp)} XP</span>
          ${result.rankUps ? `<strong>Rank up! Rank ${result.rank} · ${BOLT} +${result.rankBolts}</strong>` : ''}
        </div>
        ${this.pilotCard()}
        ${won && !final
          ? '<button type="button" class="skyrail-start" data-start="next">Next course<span aria-hidden="true">›</span></button>'
          : `<button type="button" class="skyrail-start" data-start="run">${won ? 'Play again' : 'Retry course'}<span aria-hidden="true">›</span></button>`}
        ${this.links()}
        ${won && !final ? '<button type="button" class="skyrail-replay" data-start="run">Replay course</button>' : ''}
      </div>`;
  }

  render(focus = true) {
    const running = this.mode === 'running';
    this.root.dataset.mode = this.mode;
    this.root.querySelector('.skyrail-course').textContent = `Course ${this.index + 1} / ${COURSES.length}`;
    this.root.querySelector('.skyrail-location').textContent = this.run.course.name;
    this.hud.hidden = this.mode === 'ready';
    this.pauseButton.hidden = !running;
    this.drive.hidden = !running;
    this.panel.hidden = running;
    this.artist.draw(this.run);
    this.updateHud();
    if (running) {
      if (focus) this.pauseButton.focus({ preventScroll: true });
      return;
    }

    const scroll = this.bought && this.panel.querySelector('.skyrail-panel-inner')?.scrollTop;
    this.panel.innerHTML = this.view === 'upgrades' ? this.upgradesView()
      : this.view === 'courses' ? this.coursesView() : this.mainView();
    if (scroll) this.panel.querySelector('.skyrail-panel-inner').scrollTop = scroll;
    if (this.view === 'courses') this.panel.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'center' });
    const target = this.bought && this.panel.querySelector(`[data-buy="${this.bought}"]:not(:disabled)`)
      || this.panel.querySelector('.skyrail-start');
    this.bought = null;
    if (focus) target.focus({ preventScroll: true });
  }

  destroy() {
    this.stopFrame();
    this.abort.abort();
    this.resize.disconnect();
  }
}
