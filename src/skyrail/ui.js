import { Icons } from '../icons.js';
import { sound } from '../sound.js';
import { COURSES } from './courses.js';
import { readSkyrailProgress, saveSkyrailProgress, SkyrailRun } from './engine.js';
import { SkyrailRenderer } from './renderer.js';

const FRAME = 1 / 60;
const PULSES = ['Single pulse', 'Twin pulse', 'Arc pulse'];

export class SkyrailUI {
  constructor(container, { currentUser }) {
    this.player = currentUser.username;
    try {
      this.storage = window.localStorage;
    } catch {
      // The game also runs when storage is unavailable.
    }
    this.cleared = readSkyrailProgress(this.storage, this.player);
    this.index = Math.min(this.cleared, COURSES.length - 1);
    this.run = new SkyrailRun(this.index);
    this.mode = 'ready';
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
    this.botsElement = this.hud.querySelector('strong');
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
      if (!button) return;
      if (button.dataset.start === 'continue') {
        this.resume();
      } else if (button.dataset.start === 'run') {
        this.start(this.index);
      } else if (button.dataset.start === 'next') {
        this.start(this.index === COURSES.length - 1 ? 0 : this.index + 1);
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
      if (this.drag.moved) this.run.steer(this.drag.target + delta / this.drag.scale);
    });

    const release = (event) => {
      if (this.drag?.id !== event.pointerId) return;
      if (event.type === 'pointerup' && !this.drag.moved) {
        const bounds = this.canvas.getBoundingClientRect();
        this.run.steer(Math.round((event.clientX - bounds.left - bounds.width / 2) / this.drag.scale));
      }
      this.drag = null;
    };
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(this.canvas, name, release);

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

  start(index) {
    this.index = index;
    this.run = new SkyrailRun(index);
    this.artist.effects.length = 0;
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
        if (event.type === 'loss') sound.playBlast();
        if (event.type === 'burst') sound.playPop(0.8);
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
    if (this.mode === 'won') {
      this.cleared = saveSkyrailProgress(this.storage, this.player, Math.max(this.cleared, this.index + 1));
      sound.playFoundationClear();
    }
    this.render();
  };

  updateHud() {
    const run = this.run;
    const inBoss = run.bossTime > 0;
    const trackValue = 100 * run.distance / run.course.stop;
    const value = Math.ceil(inBoss ? 100 * run.boss.hp / run.boss.maxHp : trackValue);
    const time = Math.ceil(Math.max(0, 18 - run.bossTime));
    const key = `${this.index}|${inBoss}|${value}|${time}|${run.bots}|${run.pulse}`;
    if (this.hudKey === key) return;
    this.hudKey = key;
    this.botsElement.textContent = run.bots;
    this.pulseElement.textContent = PULSES[run.pulse - 1];
    this.meterLabels[0].textContent = inBoss ? run.course.boss : 'Track';
    this.meterLabels[1].textContent = inBoss ? `${time}s` : `${value}%`;
    this.progress.setAttribute('aria-label', inBoss ? 'Warden health' : 'Track progress');
    this.progress.value = value;
    this.progress.classList.toggle('skyrail-boss-meter', inBoss);
  }

  render(focus = true) {
    const running = this.mode === 'running';
    const ready = this.mode === 'ready';
    const won = this.mode === 'won';
    this.root.dataset.mode = this.mode;
    this.root.querySelector('.skyrail-course').textContent = `Course ${this.index + 1} / ${COURSES.length}`;
    this.root.querySelector('.skyrail-location').textContent = this.run.course.name;
    this.hud.hidden = ready;
    this.pauseButton.hidden = !running;
    this.drive.hidden = !running;
    this.panel.hidden = running;
    this.artist.draw(this.run);
    this.updateHud();
    if (running) {
      if (focus) this.pauseButton.focus({ preventScroll: true });
      return;
    }

    const final = this.index === COURSES.length - 1;
    const headings = {
      ready: ['Skyrail<br>Rush', 'Shoot gates to boost their numbers. Blast crates for stronger pulses and dodge the warden’s strikes.'],
      paused: ['Paused', 'Your squad is holding position.'],
      lost: ['Squad down', 'Grow your squad at the gates and steer clear of the warden’s marked lane.'],
      timeout: ['Time ran out', 'Line up your shots on the warden between strikes. Blast upgrade crates along the way.'],
      won: [final ? 'Sunline cleared' : 'Course clear', `${this.run.course.boss} is down. ${this.run.bots} bots made it through.`]
    };
    const [heading, message] = headings[this.mode];
    const label = ready ? 'Start run' : this.mode === 'paused' ? 'Continue run' : won ? final ? 'Play from course 1' : 'Next course' : 'Retry course';
    const action = this.mode === 'paused' ? 'continue' : won ? 'next' : 'run';
    this.panel.innerHTML = `
      <div class="skyrail-panel-inner">
        <h1>${heading}</h1>
        <p>${message}</p>
        <button type="button" class="skyrail-start" data-start="${action}">${label}<span aria-hidden="true">›</span></button>
        ${ready ? '<small>Drag, tap a lane, or use the arrow keys</small>' : ''}
        ${won && !final ? '<button type="button" class="skyrail-replay" data-start="run">Replay course</button>' : ''}
      </div>`;
    if (focus) this.panel.querySelector('button').focus({ preventScroll: true });
  }

  destroy() {
    this.stopFrame();
    this.abort.abort();
    this.resize.disconnect();
  }
}
