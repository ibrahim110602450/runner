// Self-contained pixel-art endless runner. Draws everything via Canvas API — no sprites.
// 640x200 internal resolution, scaled via CSS to container.
// Uses fixed-timestep loop (TARGET_FPS=60) so speed is identical on all refresh rates.
import { sfx } from "./sfx";

export type GameState = {
  running: boolean;
  gameOver: boolean;
  coins: number;
  distance: number; // meters
  lives: number;
  speed: number;
};

export type GameCallbacks = {
  onUpdate?: (s: GameState) => void;
  onGameOver?: (s: GameState) => void;
};

const W = 640;
const H = 200;
const GROUND_Y = 170;
const GRAVITY = 0.32;
const JUMP_V = -8.5;
const START_SPEED = 1.5;
const MAX_SPEED = 14;
const PLAYER_W = 20;
const PLAYER_H = 38;
const PLAYER_X = 60;
const IFRAMES = 80;

// Fixed timestep: always simulate at 60 fps regardless of screen refresh rate
const TARGET_FPS = 60;
const STEP_MS = 1000 / TARGET_FPS;
// Max ticks we'll process per frame before discarding accumulator.
// Set high enough that slow mobile devices (rendering at ~10–15fps because of
// React HUD re-renders) can still catch up to real time instead of dropping
// simulation ticks (which makes the game look 2–3x slower than the HUD says).
const MAX_TICKS_PER_FRAME = 12;

type Obstacle =
  | { kind: "rock"; x: number; y: number; w: number; h: number }
  | { kind: "bird"; x: number; y: number; w: number; h: number; flap: number };
type Coin = { x: number; y: number; r: number; taken: boolean };

export class Runner {
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  cb: GameCallbacks;
  raf = 0;
  state: GameState = { running: false, gameOver: false, coins: 0, distance: 0, lives: 3, speed: START_SPEED };

  // Player physics
  py = GROUND_Y - PLAYER_H;
  vy = 0;
  onGround = true;
  jumpsLeft = 2;
  iframes = 0;
  frame = 0;
  distancePx = 0;

  obstacles: Obstacle[] = [];
  coins: Coin[] = [];
  spawnCooldown = 100;
  coinCooldown = 40;
  cloudOffset = 0;
  groundOffset = 0;
  hitFlash = 0;

  // Fixed timestep accumulator
  private lastTime = 0;
  private accumulator = 0;

  constructor(canvas: HTMLCanvasElement, cb: GameCallbacks = {}) {
    this.canvas = canvas;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No 2d ctx");
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;
    this.cb = cb;
  }

  start() {
    this.state = { running: true, gameOver: false, coins: 0, distance: 0, lives: 3, speed: START_SPEED };
    this.py = GROUND_Y - PLAYER_H;
    this.vy = 0;
    this.onGround = true;
    this.jumpsLeft = 2;
    this.iframes = 0;
    this.frame = 0;
    this.distancePx = 0;
    this.obstacles = [];
    this.coins = [];
    this.spawnCooldown = 100;
    this.coinCooldown = 40;
    this.hitFlash = 0;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.cb.onUpdate?.(this.state);
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    this.state.running = false;
    cancelAnimationFrame(this.raf);
  }

  jump() {
    if (!this.state.running || this.state.gameOver) return;
    if (this.jumpsLeft > 0) {
      this.vy = JUMP_V;
      this.onGround = false;
      this.jumpsLeft--;
      sfx.jump();
    }
  }

  private loop = (now: number) => {
    if (!this.state.running) return;

    const rawDelta = now - this.lastTime;
    this.lastTime = now;

    // Clamp delta to prevent spiral-of-death (e.g. tab was in background)
    const delta = Math.min(rawDelta, STEP_MS * MAX_TICKS_PER_FRAME);
    this.accumulator += delta;

    let steps = 0;
    while (this.accumulator >= STEP_MS && steps < MAX_TICKS_PER_FRAME) {
      this.tick();
      this.accumulator -= STEP_MS;
      steps++;
      if (!this.state.running) return;
    }

    // If we hit the cap the device is genuinely too slow to keep up.
    // Drain the accumulator so lag doesn't compound across frames.
    if (steps >= MAX_TICKS_PER_FRAME) this.accumulator = 0;

    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  private tick() {
    this.frame++;
    const s = this.state;

    // Speed up over time
    s.speed = Math.min(MAX_SPEED, START_SPEED + Math.floor(s.distance / 100) * 0.5);

    // Distance
    this.distancePx += s.speed;
    s.distance = Math.floor(this.distancePx / 10);

    // Physics
    this.vy += GRAVITY;
    this.py += this.vy;
    if (this.py >= GROUND_Y - PLAYER_H) {
      this.py = GROUND_Y - PLAYER_H;
      this.vy = 0;
      this.onGround = true;
      this.jumpsLeft = 2;
    } else {
      this.onGround = false;
    }

    if (this.iframes > 0) this.iframes--;
    if (this.hitFlash > 0) this.hitFlash--;

    // Difficulty level: +1 per 100m
    const level = Math.floor(s.distance / 100);

    // Spawn obstacles
    this.spawnCooldown--;
    if (this.spawnCooldown <= 0) {
      const birdChance = Math.min(0.6, 0.35 + level * 0.02);
      const isBird = Math.random() < birdChance;
      if (isBird) {
        const y = 90 + Math.random() * 30;
        this.obstacles.push({ kind: "bird", x: W + 10, y, w: 22, h: 14, flap: 0 });
      } else {
        const w = 14 + Math.floor(Math.random() * 16) + Math.min(10, level);
        const h = 14 + Math.floor(Math.random() * 14) + Math.min(10, level);
        this.obstacles.push({ kind: "rock", x: W + 10, y: GROUND_Y - h, w, h });
      }
      // Cooldown shrinks ~6 frames per level, min 30
      const base = Math.max(30, 150 - Math.floor(s.speed * 3) - level * 6);
      const jitter = Math.max(15, 60 - level * 3);
      this.spawnCooldown = base + Math.floor(Math.random() * jitter);

      // Chance to spawn an extra obstacle as level rises
      if (level >= 3 && Math.random() < Math.min(0.5, level * 0.04)) {
        const w = 14 + Math.floor(Math.random() * 16);
        const h = 14 + Math.floor(Math.random() * 14);
        this.obstacles.push({ kind: "rock", x: W + 60 + Math.random() * 40, y: GROUND_Y - h, w, h });
      }
    }

    this.coinCooldown--;
    if (this.coinCooldown <= 0) {
      const count = 1 + Math.floor(Math.random() * 4);
      const baseY = 110 + Math.random() * 40;
      for (let i = 0; i < count; i++) {
        this.coins.push({ x: W + 10 + i * 18, y: baseY, r: 5, taken: false });
      }
      this.coinCooldown = 50 + Math.floor(Math.random() * 80);
    }

    // Move world
    for (const o of this.obstacles) {
      o.x -= s.speed;
      if (o.kind === "bird") o.flap++;
    }
    for (const c of this.coins) c.x -= s.speed;
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -10);
    this.coins = this.coins.filter((c) => c.x + c.r > -10);
    this.cloudOffset = (this.cloudOffset + s.speed * 0.2) % 200;
    this.groundOffset = (this.groundOffset + s.speed) % 40;

    // Collisions — coins
    const px = PLAYER_X;
    const py = this.py;
    const pw = PLAYER_W;
    const ph = PLAYER_H;

    for (const c of this.coins) {
      if (c.taken) continue;
      if (c.x + c.r > px && c.x - c.r < px + pw && c.y + c.r > py && c.y - c.r < py + ph) {
        c.taken = true;
        s.coins++;
        sfx.coin();
      }
    }
    this.coins = this.coins.filter((c) => !c.taken);

    // Collisions — obstacles
    if (this.iframes === 0) {
      for (const o of this.obstacles) {
        const hx = px + 3, hy = py + 3, hw = pw - 6, hh = ph - 6;
        if (o.x < hx + hw && o.x + o.w > hx && o.y < hy + hh && o.y + o.h > hy) {
          s.lives--;
          this.iframes = IFRAMES;
          this.hitFlash = 18;
          sfx.hit();
          if (s.lives <= 0) {
            s.gameOver = true;
            s.running = false;
            this.cb.onUpdate?.({ ...s });
            this.cb.onGameOver?.({ ...s });
            cancelAnimationFrame(this.raf);
            return;
          }
          break;
        }
      }
    }

    // Throttle HUD updates to ~10Hz so React re-renders don't starve the RAF
    // loop on mobile (every 6 ticks at 60fps).
    if (this.frame % 6 === 0) this.cb.onUpdate?.({ ...s });
  }

  private draw() {
    const c = this.ctx;
    // sky
    c.fillStyle = "#1a1a2e";
    c.fillRect(0, 0, W, H);
    // stars / dots
    c.fillStyle = "#2c2c4a";
    for (let i = 0; i < 12; i++) {
      const x = (i * 73 - this.cloudOffset * 0.3) % W;
      c.fillRect((x + W) % W, 20 + ((i * 17) % 50), 2, 2);
    }
    // distant pixel "clouds"
    c.fillStyle = "#26264a";
    for (let i = 0; i < 4; i++) {
      const x = ((i * 180 - this.cloudOffset) % (W + 100)) - 50;
      c.fillRect(x, 40 + (i % 2) * 14, 40, 6);
      c.fillRect(x + 6, 36 + (i % 2) * 14, 28, 6);
    }
    // ground line
    c.fillStyle = "#0f0f1a";
    c.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    // ground stripes
    c.fillStyle = "#9945FF";
    for (let x = -this.groundOffset; x < W; x += 40) {
      c.fillRect(x, GROUND_Y, 20, 2);
    }

    // coins
    for (const co of this.coins) {
      c.fillStyle = "#14F195";
      c.fillRect(co.x - co.r, co.y - co.r, co.r * 2, co.r * 2);
      c.fillStyle = "#0a3";
      c.fillRect(co.x - 1, co.y - co.r + 1, 2, co.r * 2 - 2);
    }

    // obstacles
    for (const o of this.obstacles) {
      if (o.kind === "rock") {
        c.fillStyle = "#5a4030";
        c.fillRect(o.x, o.y, o.w, o.h);
        c.fillStyle = "#3a2820";
        c.fillRect(o.x, o.y + o.h - 3, o.w, 3);
        c.fillStyle = "#7a5840";
        c.fillRect(o.x + 2, o.y + 2, 3, 3);
      } else {
        const wingUp = Math.floor(o.flap / 8) % 2 === 0;
        c.fillStyle = "#c0c0d0";
        c.fillRect(o.x + 4, o.y + 4, 14, 6);
        c.fillRect(o.x + 14, o.y + 2, 6, 4);
        c.fillStyle = "#888";
        if (wingUp) c.fillRect(o.x + 2, o.y - 2, 12, 4);
        else c.fillRect(o.x + 2, o.y + 8, 12, 4);
        c.fillStyle = "#000";
        c.fillRect(o.x + 17, o.y + 4, 2, 2);
      }
    }

    // player (blink during iframes)
    const blink = this.iframes > 0 && Math.floor(this.iframes / 4) % 2 === 0;
    if (!blink) this.drawPlayer(PLAYER_X, this.py, this.onGround);

    // red damage flash overlay
    if (this.hitFlash > 0) {
      c.fillStyle = `rgba(255,40,40,${(this.hitFlash / 18) * 0.45})`;
      c.fillRect(0, 0, W, H);
      c.fillStyle = "#ff2828";
      c.fillRect(0, 0, W, 3);
      c.fillRect(0, H - 3, W, 3);
      c.fillRect(0, 0, 3, H);
      c.fillRect(W - 3, 0, 3, H);
    }
  }

  private drawPlayer(x: number, y: number, grounded: boolean) {
    const c = this.ctx;
    const wf = Math.floor(this.frame / 6) % 3;
    const leftLegOffset = grounded ? (wf === 1 ? 2 : wf === 2 ? -2 : 0) : -1;
    const rightLegOffset = grounded ? (wf === 1 ? -2 : wf === 2 ? 2 : 0) : 1;

    c.fillStyle = "#111111";
    c.fillRect(x + 3, y, 14, 6);
    c.fillRect(x + 1, y + 3, 3, 3);
    c.fillRect(x + 16, y + 3, 3, 3);
    c.fillRect(x + 5, y - 2, 2, 3);
    c.fillRect(x + 9, y - 3, 2, 4);
    c.fillRect(x + 13, y - 2, 2, 3);

    c.fillStyle = "#C8956C";
    c.fillRect(x + 4, y + 6, 12, 10);
    c.fillStyle = "#5a4030";
    c.fillRect(x + 6, y + 8, 1, 1);
    c.fillRect(x + 7, y + 8, 1, 1);
    c.fillRect(x + 9, y + 8, 1, 1);
    c.fillRect(x + 11, y + 8, 1, 1);
    c.fillRect(x + 12, y + 8, 1, 1);
    c.fillStyle = "#000";
    c.fillRect(x + 6, y + 12, 2, 2);
    c.fillRect(x + 12, y + 12, 2, 2);

    c.fillStyle = "#1a1a1a";
    c.fillRect(x + 2, y + 16, 16, 14);
    c.fillStyle = "#0a0a0a";
    c.fillRect(x + 2, y + 16, 16, 2);

    c.fillStyle = "#1a1a1a";
    c.fillRect(x, y + 18, 3, 10);
    c.fillRect(x + 17, y + 18, 3, 10);

    c.fillStyle = "#222";
    c.fillRect(x + 4, y + 30, 4, 6 + leftLegOffset);
    c.fillRect(x + 12, y + 30, 4, 6 + rightLegOffset);
    c.fillStyle = "#000";
    c.fillRect(x + 3, y + 34 + leftLegOffset, 6, 3);
    c.fillRect(x + 11, y + 34 + rightLegOffset, 6, 3);
  }
}