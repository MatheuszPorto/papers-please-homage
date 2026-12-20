/*
  Passport Generator - the inspection desk
  Turns the two panels into loose papers on a desk: grab them anywhere
  (except on fields and buttons), drag them around and throw them.
  They slide, slow down with friction, bounce off the desk edges and
  tilt a little while flying, then settle straight again.

  Only on wide screens: on phones the panels stay stacked as before.
*/

(() => {
  const desk = document.querySelector(".layout");
  const panels = Array.from(desk.querySelectorAll(".panel"));

  // The desk mode is turned on only when there is room for it
  const wideScreen = window.matchMedia("(min-width: 700px)");

  /* ---------- Tuning knobs ---------- */
  const FRICTION = 0.95;     // speed kept each frame (lower = stops sooner)
  const BOUNCE = 0.45;       // speed kept after hitting an edge
  const MAX_TILT = 9;        // degrees
  const TILT_PER_SPEED = 0.7;// how much horizontal speed tilts the paper
  const MIN_DESK_HEIGHT = 760;
  const MAX_SPEED = 35;      // pixels per frame
  const SPEED_WINDOW = 100;  // ms of hand movement used to measure the throw

  // Things inside a panel that must keep working normally (not start a drag)
  const INTERACTIVE = "input, select, textarea, button, label, a";

  let enabled = false;
  let topZ = 1;              // the last paper touched goes on top
  let running = false;       // is the animation loop active?
  let lastTime = 0;

  // One "body" per panel: its position, speed and tilt
  const bodies = panels.map((el) => ({
    el,
    x: 0, y: 0,              // top-left corner, in desk pixels
    vx: 0, vy: 0,            // speed, in pixels per frame (60 fps)
    angle: 0, spin: 0,       // tilt in degrees and its speed
    w: 0, h: 0,
    dragging: false,
    grabX: 0, grabY: 0,      // where on the paper it was grabbed
    trail: [],               // recent pointer positions, to measure the throw
  }));

  /* =========================================================
     Switching the desk on and off
     ========================================================= */

  function enable() {
    if (enabled) return;
    enabled = true;

    // 1. Measure where the panels sit in the normal layout...
    const oldHeight = desk.getBoundingClientRect().height;
    const rects = bodies.map((b) => b.el.getBoundingClientRect());

    // 2. ...then lift them off the layout and put them back in the same spot
    // on screen, so turning the desk on does not make anything jump.
    desk.classList.add("desk-mode");

    // Safety check: if an old cached style.css without the desk styles was
    // loaded, moving the panels would break the page, so keep the normal layout.
    if (getComputedStyle(bodies[0].el).position !== "absolute") {
      desk.classList.remove("desk-mode");
      enabled = false;
      return;
    }

    desk.style.height = Math.max(MIN_DESK_HEIGHT, oldHeight + 160) + "px";
    const deskRect = desk.getBoundingClientRect();
    const starts = rects.map((r) => (
      { x: r.left - deskRect.left, y: r.top - deskRect.top, w: r.width, h: r.height }
    ));

    bodies.forEach((b, i) => {
      const s = starts[i];
      b.w = s.w;
      b.h = s.h;
      b.el.style.width = s.w + "px";
      b.x = s.x;
      b.y = s.y + 24;        // a small gap under the header
      b.vx = b.vy = b.angle = b.spin = 0;
      b.el.style.zIndex = ++topZ;
      draw(b);
    });
  }

  function disable() {
    if (!enabled) return;
    enabled = false;
    desk.classList.remove("desk-mode");
    desk.style.height = "";
    bodies.forEach((b) => {
      b.dragging = false;
      b.el.classList.remove("grabbed", "moving");
      b.el.style.transform = "";
      b.el.style.width = "";
      b.el.style.zIndex = "";
    });
  }

  function syncMode() {
    if (wideScreen.matches) enable();
    else disable();
  }

  /* =========================================================
     Dragging
     ========================================================= */

  bodies.forEach((b) => {
    b.el.addEventListener("pointerdown", (event) => {
      if (!enabled || event.button !== 0) return;
      if (event.target.closest(INTERACTIVE)) return;   // let fields work

      event.preventDefault();             // no text selection while dragging
      // Keep receiving the moves even if the pointer leaves the paper
      try { b.el.setPointerCapture(event.pointerId); } catch (_) { /* pointer already gone */ }

      const p = pointerOnDesk(event);
      b.dragging = true;
      b.grabX = p.x - b.x;
      b.grabY = p.y - b.y;
      b.vx = b.vy = 0;
      b.trail = [{ x: p.x, y: p.y, t: event.timeStamp }];

      b.el.style.zIndex = ++topZ;         // bring it to the top of the pile
      b.el.classList.add("grabbed");
      start();
    });

    b.el.addEventListener("pointermove", (event) => {
      if (!b.dragging) return;
      const p = pointerOnDesk(event);

      // Remember the hand's path over the last moments to measure its speed
      b.trail.push({ x: p.x, y: p.y, t: event.timeStamp });
      handSpeed(b, event.timeStamp);

      b.x = p.x - b.grabX;
      b.y = p.y - b.grabY;
      keepOnDesk(b, false);
    });

    const release = (event) => {
      if (!b.dragging) return;
      b.dragging = false;
      b.el.classList.remove("grabbed");
      // Speed at the moment of letting go (zero if the hand had stopped)
      handSpeed(b, event.timeStamp);
      start();
    };
    b.el.addEventListener("pointerup", release);
    b.el.addEventListener("pointercancel", release);
  });

  /*
    Hand speed = distance covered in the last ~100 ms / time taken.
    Measuring over a short window (not between two single events) keeps
    it stable: some mice send events 1 ms apart, which would otherwise
    give absurd speeds and fling the paper across the desk.
  */
  function handSpeed(b, now) {
    b.trail = b.trail.filter((s) => now - s.t <= SPEED_WINDOW);
    const first = b.trail[0];
    const last = b.trail[b.trail.length - 1];
    const elapsed = first ? last.t - first.t : 0;
    if (!first || elapsed < 8) {
      b.vx = b.vy = 0;
      return;
    }
    const frames = elapsed / (1000 / 60);
    b.vx = (last.x - first.x) / frames;
    b.vy = (last.y - first.y) / frames;
    // Speed limit, so even a wild flick stays on the desk
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > MAX_SPEED) {
      b.vx *= MAX_SPEED / speed;
      b.vy *= MAX_SPEED / speed;
    }
  }

  function pointerOnDesk(event) {
    const r = desk.getBoundingClientRect();
    return { x: event.clientX - r.left, y: event.clientY - r.top };
  }

  /* =========================================================
     Physics
     ========================================================= */

  // Keeps a paper inside the desk; when "bounce" is on, it rebounds
  function keepOnDesk(b, bounce) {
    // Re-measure: a panel can grow (e.g. when the "Remove stamp" button appears)
    b.w = b.el.offsetWidth;
    b.h = b.el.offsetHeight;
    const maxX = Math.max(0, desk.clientWidth - b.w);
    const maxY = Math.max(0, desk.clientHeight - b.h);

    if (b.x < 0)    { b.x = 0;    if (bounce) { b.vx = -b.vx * BOUNCE; b.spin -= b.vy * 0.3; } }
    if (b.x > maxX) { b.x = maxX; if (bounce) { b.vx = -b.vx * BOUNCE; b.spin += b.vy * 0.3; } }
    if (b.y < 0)    { b.y = 0;    if (bounce) { b.vy = -b.vy * BOUNCE; b.spin += b.vx * 0.3; } }
    if (b.y > maxY) { b.y = maxY; if (bounce) { b.vy = -b.vy * BOUNCE; b.spin -= b.vx * 0.3; } }
  }

  function step(b, f) {
    if (!b.dragging) {
      b.x += b.vx * f;
      b.y += b.vy * f;
      const keep = Math.pow(FRICTION, f);
      b.vx *= keep;
      b.vy *= keep;
      if (Math.abs(b.vx) < 0.05) b.vx = 0;
      if (Math.abs(b.vy) < 0.05) b.vy = 0;
      keepOnDesk(b, true);
    }

    // Tilt follows the sideways speed like a spring, so it leans while
    // moving and wobbles back to straight when it stops
    const target = clamp(b.vx * TILT_PER_SPEED, -MAX_TILT, MAX_TILT);
    b.spin += (target - b.angle) * 0.18 * f;
    b.spin *= Math.pow(0.72, f);
    b.angle += b.spin * f;
    if (!b.dragging && Math.abs(b.angle) < 0.05 && Math.abs(b.spin) < 0.05) {
      b.angle = b.spin = 0;
    }
  }

  function draw(b) {
    if (isMoving(b)) {
      // In motion: smooth sub-pixel position and tilt
      b.el.classList.add("moving");
      b.el.style.transform =
        `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px) rotate(${b.angle.toFixed(2)}deg)`;
    } else {
      // At rest: snap to whole pixels with no rotation, so the text is sharp.
      // (Half-pixel positions or a tiny leftover angle make the browser blur it.)
      b.x = Math.round(b.x);
      b.y = Math.round(b.y);
      b.el.classList.remove("moving");
      b.el.style.transform = `translate(${b.x}px, ${b.y}px)`;
    }
  }

  function isMoving(b) {
    return b.dragging || b.vx || b.vy || b.angle || b.spin;
  }

  function loop(time) {
    // "f" = how many 60 fps frames passed, so speed is the same on any screen
    const f = Math.min(3, (time - lastTime) / (1000 / 60));
    lastTime = time;

    bodies.forEach((b) => {
      step(b, f);
      draw(b);
    });

    if (enabled && bodies.some(isMoving)) {
      requestAnimationFrame(loop);
    } else {
      running = false;   // everything is still: stop until the next grab
    }
  }

  function start() {
    if (running) return;
    running = true;
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  /* =========================================================
     Start up
     ========================================================= */

  // Wait for the fonts, otherwise the panels are measured at the wrong size
  document.fonts.ready.then(syncMode);
  wideScreen.addEventListener("change", syncMode);

  // If the window shrinks, push the papers back onto the desk
  window.addEventListener("resize", () => {
    if (!enabled) return;
    bodies.forEach((b) => { keepOnDesk(b, false); draw(b); });
  });
})();
