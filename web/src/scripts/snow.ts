// Falling snow over the hero scene, drawn on a canvas so it never loops back to a start
// frame: each flake falls, drifts, and wraps to the top on its own. A mouse pointer stirs
// the flakes near it like a gust of wind, and so does a finger dragged across the scene,
// a little more gently. Touch listeners are passive and never cancel, so scrolling works.
//
// The canvas is decoration only: aria-hidden, pointer-events none, sized by CSS so the page
// doesn't move. It runs only while the hero is on screen and the tab is visible. With
// reduced motion it draws one still frame. Without JavaScript the SVG's still flakes stay.

interface Flake { x: number; y: number; r: number; depth: number; phase: number; wx: number; wy: number; drop: boolean }

/** What falls, how much (0 to 1) and how hard the wind blows (m/s). The front page uses the defaults. */
export interface PrecipOptions { kind?: "snow" | "rain" | "sleet"; amount?: number; windMs?: number }

const WIND_RADIUS = 110;
const MAX_FLAKES = 260;

export function startSnow(canvas: HTMLCanvasElement, area: HTMLElement, opts: PrecipOptions = {}) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const kind = opts.kind ?? "snow";
  const amount = Math.max(0.1, Math.min(1, opts.amount ?? 1));
  // 3 m/s is the front page's gentle drift; a storm lays the flakes almost flat.
  const gust = 0.4 + Math.min(25, opts.windMs ?? 3) / 5;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0;
  let h = 0;
  let flakes: Flake[] = [];
  const pointer = { x: -1e4, y: -1e4, vx: 0, vy: 0, at: 0, strength: 1 };

  const flake = (y = Math.random() * h): Flake => {
    const depth = Math.random();
    const drop = kind === "rain" || (kind === "sleet" && Math.random() < 0.5);
    return { x: Math.random() * w, y, r: 0.8 + depth * 2.2, depth, phase: Math.random() * Math.PI * 2, wx: 0, wy: 0, drop };
  };

  const resize = () => {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = box.width;
    h = box.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // About one flake per 1,600 square pixels: a phone gets a few dozen, a wide screen a few hundred.
    const count = Math.min(MAX_FLAKES, Math.round(((w * h) / 1600) * amount));
    flakes = flakes.filter((f) => f.x <= w && f.y <= h).slice(0, count);
    while (flakes.length < count) flakes.push(flake());
  };

  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#e7f1fb";
    ctx.lineCap = "round";
    for (const f of flakes) {
      ctx.globalAlpha = 0.55 + f.depth * 0.4;
      ctx.beginPath();
      if (f.drop) {
        // A raindrop is a short streak along its path.
        const len = 6 + f.depth * 10;
        const lean = (-(8 + f.depth * 10) * gust * 3 + f.wx) / (260 + f.depth * 200);
        ctx.globalAlpha = 0.3 + f.depth * 0.35;
        ctx.lineWidth = 0.8 + f.depth * 0.8;
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x - lean * len, f.y - len);
        ctx.stroke();
        continue;
      }
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  const step = (dt: number, t: number) => {
    const windOn = t - pointer.at < 400;
    const calm = Math.exp(-dt * 1.6);
    for (const f of flakes) {
      if (windOn) {
        const dx = f.x - pointer.x;
        const dy = f.y - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < WIND_RADIUS) {
          const k = (1 - d / WIND_RADIUS) * dt;
          // Carried along with the pointer, and pushed a little away from it.
          const s = pointer.strength;
          f.wx += (pointer.vx * 0.9 + (dx / (d || 1)) * 60) * k * s;
          f.wy += (pointer.vy * 0.9 + (dy / (d || 1)) * 60) * k * s;
        }
      }
      f.wx *= calm;
      f.wy *= calm;
      const fall = f.drop ? 260 + f.depth * 200 : 14 + f.depth * 34;
      const drift = (-8 - f.depth * 10) * gust * (f.drop ? 3 : 1);
      f.x += (drift + (f.drop ? 0 : Math.sin(t / 1000 + f.phase) * 6) + f.wx) * dt;
      f.y += (fall + f.wy) * dt;
      if (f.y > h + 4) Object.assign(f, flake(-4));
      else if (f.y < -40) f.y = h + 4;
      if (f.x < -4) f.x += w + 8;
      else if (f.x > w + 4) f.x -= w + 8;
    }
  };

  resize();
  new ResizeObserver(resize).observe(canvas);
  canvas.dataset.ready = "";
  if (still) return draw();

  // Moves the wind to (clientX, clientY). A new touch starts with no speed, so a tap
  // doesn't fling the flakes from wherever the last touch ended.
  const blow = (clientX: number, clientY: number, strength: number, fresh = false) => {
    const box = canvas.getBoundingClientRect();
    const now = performance.now();
    const x = clientX - box.left;
    const y = clientY - box.top;
    const dt = Math.max((now - pointer.at) / 1000, 0.016);
    if (!fresh && now - pointer.at < 200) {
      pointer.vx = Math.max(-600, Math.min(600, (x - pointer.x) / dt));
      pointer.vy = Math.max(-600, Math.min(600, (y - pointer.y) / dt));
    } else {
      pointer.vx = pointer.vy = 0;
    }
    Object.assign(pointer, { x, y, at: now, strength });
  };

  area.addEventListener(
    "pointermove",
    (e) => {
      // Touch is handled below: pointer events stop once the page starts to scroll.
      if (e.pointerType === "touch") return;
      blow(e.clientX, e.clientY, 1);
    },
    { passive: true },
  );
  const touch = (fresh: boolean) => (e: TouchEvent) => {
    const t = e.touches[0];
    if (t) blow(t.clientX, t.clientY, 0.6, fresh);
  };
  area.addEventListener("touchstart", touch(true), { passive: true });
  area.addEventListener("touchmove", touch(false), { passive: true });

  let running = false;
  let onScreen = true;
  let last = 0;
  const frame = (t: number) => {
    if (!running) return;
    step(Math.min((t - last) / 1000, 0.05), t);
    last = t;
    draw();
    requestAnimationFrame(frame);
  };
  const update = () => {
    const go = onScreen && document.visibilityState === "visible";
    if (go && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    } else if (!go) running = false;
  };
  new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    update();
  }).observe(canvas);
  document.addEventListener("visibilitychange", update);
  update();
}
