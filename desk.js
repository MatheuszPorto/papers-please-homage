/*
  Passport Generator - the inspection desk
  Turns the two panels into loose papers on a desk: grab them anywhere
  (except on fields and buttons), drag them around and throw them.
  They slide, slow down with friction, bounce off the desk edges and
  tilt a little while flying, then settle straight again.

  The left strip of the desk is the counter, like the booth counter
  in "Papers, Please". Papers start there closed (a folder and a
  passport booklet, plus a sealed secret envelope). Drag one onto
  the desk and it opens; drag it back to the counter and it closes.
  Closed papers stay on the counter, open papers stay on the desk.
  Keyboard: focus a paper with Tab and press Enter to open/close it.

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
  const COUNTER_MAX = 320;   // width of the counter strip on the left...
  const COUNTER_MIN = 210;   // ...narrower only when the window is too tight
  const WORK_MARGIN = 40;    // free space around the tallest open paper

  // Things inside a panel that must keep working normally (not start a drag)
  const INTERACTIVE = "input, select, textarea, button, label, a";

  let enabled = false;
  let topZ = 1;              // the last paper touched goes on top
  let running = false;       // is the animation loop active?
  let lastTime = 0;
  let counterW = COUNTER_MAX;// current counter width (see fitCounter)

  // The counter strip (only a picture: the papers decide where they are)
  const counter = document.createElement("div");
  counter.className = "counter";
  counter.setAttribute("aria-hidden", "true");
  counter.innerHTML = '<p class="counter-label">COUNTER</p>';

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
    lastX: 0, lastY: 0,      // position on the previous frame (for the sliding sound)
    scrape: null,            // the sliding sound, while it plays
    open: false,             // opened on the desk, or closed on the counter?
    openW: 0,                // width of the opened paper, measured at start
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

    // The desk must fit the tallest open paper
    const tallest = Math.max(...rects.map((r) => r.height));
    desk.style.height = Math.max(MIN_DESK_HEIGHT, tallest + WORK_MARGIN * 2) + "px";
    document.body.prepend(counter);   // full page height, header to footer

    // Every paper starts closed, lying on the counter one under the other
    bodies.forEach((b, i) => {
      b.openW = rects[i].width;
      b.vx = b.vy = b.angle = b.spin = 0;
      b.el.tabIndex = 0;     // reachable with Tab, opened with Enter
      setOpen(b, false, false);
      b.el.style.zIndex = ++topZ;
    });
    fitCounter();
    let y = WORK_MARGIN;
    bodies.forEach((b, i) => {
      b.x = (counterW - b.w) / 2 + (i % 2 ? 14 : -14);  // a little untidy
      b.y = y;
      y += b.h + 32;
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
      stopScrape(b);
      b.el.classList.remove("grabbed", "moving", "closed", "opening");
      b.anims?.forEach((a) => a.cancel());
      b.el.style.transformOrigin = "";
      b.el.removeAttribute("tabindex");
      b.el.removeAttribute("aria-label");
      b.el.style.transform = "";
      b.el.style.width = "";
      b.el.style.zIndex = "";
    });
    counter.remove();
    document.body.style.removeProperty("--counter-w");
  }

  function syncMode() {
    if (wideScreen.matches) enable();
    else disable();
  }

  /* =========================================================
     Opening and closing
     ========================================================= */

  /*
    The counter is as wide as COUNTER_MAX, but on a narrow window it gives
    up some room so the widest open paper still fits on the desk beside it.
  */
  function fitCounter() {
    const widest = Math.max(...bodies.map((b) => b.openW));
    counterW = clamp(desk.clientWidth - widest - 24, COUNTER_MIN, COUNTER_MAX);
    counter.style.width = counterW + "px";
    document.body.style.setProperty("--counter-w", counterW + "px");
  }

  // Is this desk point over the counter?
  function onCounter(x) {
    return x < counterW;
  }

  /*
    Opens or closes a paper. Its size changes, so the paper is re-measured.
    "animate" plays the unfold / fold animation.
  */
  function setOpen(b, open, animate, fx = 0.5, fy = 0.5) {
    const oldW = b.el.offsetWidth;
    const oldH = b.el.offsetHeight;
    b.open = open;
    b.el.classList.toggle("closed", !open);
    b.el.style.width = open ? b.openW + "px" : "";
    if (open) b.el.removeAttribute("aria-label");
    else b.el.setAttribute("aria-label", "Closed document. Press Enter to open it.");

    b.w = b.el.offsetWidth;
    b.h = b.el.offsetHeight;
    if (animate) morph(b, oldW, oldH, fx, fy);
    if (animate) open ? playOpenSound() : playCloseSound();
  }

  /*
    The change of size is animated as one smooth stretch: the paper starts
    at its old size and grows (or shrinks) to the new one around the spot
    the hand is holding. When opening, the cover stays on top for a moment
    and fades away, so the closed document seems to unfold into the paper.
  */
  const MORPH_TIME = 300;   // ms

  function morph(b, oldW, oldH, fx, fy) {
    if (!b.el.animate) return;                  // very old browser: just switch
    b.anims?.forEach((a) => a.cancel());        // a quick back-and-forth restarts it
    b.el.classList.remove("opening");

    const sx = oldW / b.w;
    const sy = oldH / b.h;
    b.el.style.transformOrigin = `${(fx * 100).toFixed(1)}% ${(fy * 100).toFixed(1)}%`;

    const grow = b.el.animate(
      [
        { scale: `${sx} ${sy}` },
        { scale: b.open ? "1.025 1.025" : "0.96 0.96", offset: 0.72 },
        { scale: "1 1" },
      ],
      { duration: MORPH_TIME, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" }
    );
    b.anims = [grow];

    const cover = b.el.querySelector(".doc-cover");
    if (b.open) {
      // The cover lies over the opening paper and fades out early
      b.el.classList.add("opening");
      const fade = cover.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: MORPH_TIME * 0.55, easing: "ease-in", fill: "forwards" }
      );
      b.anims.push(fade);
      fade.finished.then(() => b.el.classList.remove("opening"), () => {});
    } else {
      // Closing: the cover appears while the paper shrinks into it
      b.anims.push(cover.animate(
        [{ opacity: 0.35 }, { opacity: 1 }],
        { duration: MORPH_TIME * 0.6, easing: "ease-out" }
      ));
    }
  }

  bodies.forEach((b) => {
    // Keyboard: Enter or Space on the paper itself opens / closes it
    b.el.addEventListener("keydown", (event) => {
      if (!enabled || event.target !== b.el) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      const cy = b.y + b.h / 2;
      setOpen(b, !b.open, true);
      b.y = cy - b.h / 2;
      b.x = b.open
        ? counterW + (desk.clientWidth - counterW - b.w) / 2  // middle of the desk
        : (counterW - b.w) / 2;                                    // middle of the counter
      b.el.style.zIndex = ++topZ;
      keepOnDesk(b, false);
      draw(b);
    });
  });

  /*
    While dragging, the paper follows the hand across the line:
    over the counter it closes, over the desk it opens. The spot that
    was grabbed stays under the hand, in proportion to the new size.
  */
  function updateZone(b, p) {
    const wantOpen = !onCounter(p.x);
    if (wantOpen === b.open) return;
    const fx = b.grabX / b.w;
    const fy = b.grabY / b.h;
    setOpen(b, wantOpen, true, fx, fy);
    b.grabX = fx * b.w;
    b.grabY = fy * b.h;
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
      b.lastX = b.x;
      b.lastY = b.y;
      startScrape(b);   // the grab is a click, so the browser allows sound now
      start();
    });

    b.el.addEventListener("pointermove", (event) => {
      if (!b.dragging) return;
      const p = pointerOnDesk(event);

      // Remember the hand's path over the last moments to measure its speed
      b.trail.push({ x: p.x, y: p.y, t: event.timeStamp });
      handSpeed(b, event.timeStamp);

      updateZone(b, p);
      b.x = p.x - b.grabX;
      b.y = p.y - b.grabY;
      keepOnDesk(b, false);
    });

    const release = (event) => {
      if (!b.dragging) return;
      b.dragging = false;
      b.el.classList.remove("grabbed");
      stopScrape(b);   // the scrape is the hand's sound: it ends with the drag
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

  /*
    Keeps a paper inside its zone: open papers on the desk above the
    counter, closed papers on the counter. When "bounce" is on, it rebounds.
  */
  function keepOnDesk(b, bounce) {
    // Re-measure: a panel can grow (e.g. when the "Remove stamp" button appears)
    b.w = b.el.offsetWidth;
    b.h = b.el.offsetHeight;
    const minX = b.open ? counterW : 0;
    const maxX = Math.max(minX, (b.open ? desk.clientWidth : counterW) - b.w);
    const maxY = Math.max(0, desk.clientHeight - b.h);

    if (b.x < minX) { b.x = minX; if (bounce) { b.vx = -b.vx * BOUNCE; b.spin -= b.vy * 0.3; } }
    if (b.y < 0)    { b.y = 0;    if (bounce) { b.vy = -b.vy * BOUNCE; b.spin += b.vx * 0.3; } }
    if (b.x > maxX) { b.x = maxX; if (bounce) { b.vx = -b.vx * BOUNCE; b.spin += b.vy * 0.3; } }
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
      // Sliding sound: louder the more the paper moved since the last frame
      const speed = f > 0 ? Math.hypot(b.x - b.lastX, b.y - b.lastY) / f : 0;
      b.lastX = b.x;
      b.lastY = b.y;
      if (b.dragging) updateScrape(b, speed);
      else stopScrape(b);
    });

    if (enabled && bodies.some(isMoving)) {
      requestAnimationFrame(loop);
    } else {
      running = false;   // everything is still: stop until the next grab
      bodies.forEach(stopScrape);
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
     Sounds (synthesized with the Web Audio API, like the stamp
     in script.js, which also owns the audio engine: getAudio)
     ========================================================= */

  /*
    Paper fibres: white noise whose loudness wobbles a little at random,
    so the scrape sounds grainy instead of like a steady hiss.
    Made once and looped while a paper slides.
  */
  let fibreNoise = null;
  function paperNoise(context) {
    if (fibreNoise) return fibreNoise;
    const length = Math.floor(context.sampleRate * 2);
    fibreNoise = context.createBuffer(1, length, context.sampleRate);
    const data = fibreNoise.getChannelData(0);
    let grain = 0.5;
    for (let i = 0; i < length; i++) {
      if (i % 220 === 0) grain = 0.35 + Math.random() * 0.65;   // new grain ~every 5 ms
      data[i] = (Math.random() * 2 - 1) * grain;
    }
    return fibreNoise;
  }

  /*
    SLIDING: one looping scrape per dragged paper. Its volume and
    brightness follow the hand's speed, so a slow drag whispers and a
    fast one swishes. It goes quiet as soon as the hand stops or lets go.
  */
  const SCRAPE_VOLUME = 0.1;
  const SCRAPE_FULL_SPEED = 18;   // pixels per frame for full volume

  function startScrape(b) {
    if (b.scrape || typeof getAudio !== "function") return;
    const context = getAudio();
    const source = context.createBufferSource();
    source.buffer = paperNoise(context);
    source.loop = true;
    // Bandpass: keeps the papery middle, drops the rumble and the hiss
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1400;
    filter.Q.value = 0.7;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(context.destination);
    // Start the loop at a random spot so two papers never sound identical
    source.start(0, Math.random() * 2);
    b.scrape = { context, source, filter, gain };
  }

  function updateScrape(b, speed) {
    if (!b.scrape) return;
    const { context, filter, gain } = b.scrape;
    const amount = Math.min(1, speed / SCRAPE_FULL_SPEED);
    const now = context.currentTime;
    // setTargetAtTime glides to the new value, so the volume never clicks
    gain.gain.setTargetAtTime(SCRAPE_VOLUME * Math.sqrt(amount), now, 0.015);
    filter.frequency.setTargetAtTime(1000 + amount * 2400, now, 0.05);
  }

  function stopScrape(b) {
    if (!b.scrape) return;
    const { context, source, gain } = b.scrape;
    const now = context.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.02);
    source.stop(now + 0.12);
    b.scrape = null;
  }

  /*
    OPENING: the document unfolds. A "fwip" of paper (noise whose
    filter sweeps upward), a few crinkles of the fold, and a soft
    "flap" as the page lands open on the desk.
  */
  function playOpenSound() {
    if (typeof getAudio !== "function") return;
    const context = getAudio();
    const when = context.currentTime;
    const master = context.createGain();
    master.gain.value = 1.1;
    master.connect(context.destination);

    // 1. Fwip: noise through a bandpass that sweeps from low to high
    const fwip = context.createBufferSource();
    fwip.buffer = paperNoise(context);
    const sweep = context.createBiquadFilter();
    sweep.type = "bandpass";
    sweep.Q.value = 1.2;
    sweep.frequency.setValueAtTime(700, when);
    sweep.frequency.exponentialRampToValueAtTime(3800, when + 0.17);
    const fwipGain = context.createGain();
    fwipGain.gain.setValueAtTime(0.0001, when);
    fwipGain.gain.exponentialRampToValueAtTime(0.9, when + 0.06);
    fwipGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);
    fwip.connect(sweep).connect(fwipGain).connect(master);
    fwip.start(when, Math.random() * 1.5, 0.25);

    // 2. Crinkles: a few tiny bright ticks while the fold opens
    for (let i = 0; i < 3; i++) {
      const t = when + 0.03 + i * 0.045 + Math.random() * 0.02;
      const tick = context.createBufferSource();
      tick.buffer = paperNoise(context);
      const high = context.createBiquadFilter();
      high.type = "highpass";
      high.frequency.value = 3000;
      const tickGain = context.createGain();
      tickGain.gain.setValueAtTime(0.35 + Math.random() * 0.2, t);
      tickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
      tick.connect(high).connect(tickGain).connect(master);
      tick.start(t, Math.random() * 1.5, 0.03);
    }

    // 3. Flap: a soft, dull puff of air as the page lands
    const landing = when + 0.2;
    const flap = context.createBufferSource();
    flap.buffer = paperNoise(context);
    const low = context.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 600;
    const flapGain = context.createGain();
    flapGain.gain.setValueAtTime(0.0001, landing);
    flapGain.gain.exponentialRampToValueAtTime(1.2, landing + 0.008);
    flapGain.gain.exponentialRampToValueAtTime(0.0001, landing + 0.1);
    flap.connect(low).connect(flapGain).connect(master);
    flap.start(landing, Math.random() * 1.5, 0.12);
  }

  /*
    CLOSING: back on the counter the document folds shut. The mirror of
    opening: a shorter "fwup" whose filter sweeps downward, then the
    cover claps closed (a dull thud plus a small sharp snap).
  */
  function playCloseSound() {
    if (typeof getAudio !== "function") return;
    const context = getAudio();
    const when = context.currentTime;
    const master = context.createGain();
    master.gain.value = 1.1;
    master.connect(context.destination);

    // 1. Fwup: noise through a bandpass that sweeps from high to low
    const fwup = context.createBufferSource();
    fwup.buffer = paperNoise(context);
    const sweep = context.createBiquadFilter();
    sweep.type = "bandpass";
    sweep.Q.value = 1.2;
    sweep.frequency.setValueAtTime(3200, when);
    sweep.frequency.exponentialRampToValueAtTime(600, when + 0.13);
    const fwupGain = context.createGain();
    fwupGain.gain.setValueAtTime(0.0001, when);
    fwupGain.gain.exponentialRampToValueAtTime(0.7, when + 0.04);
    fwupGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.15);
    fwup.connect(sweep).connect(fwupGain).connect(master);
    fwup.start(when, Math.random() * 1.5, 0.18);

    // 2. Clap: the cover shutting, a low thud...
    const shut = when + 0.14;
    const thud = context.createBufferSource();
    thud.buffer = paperNoise(context);
    const low = context.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 450;
    const thudGain = context.createGain();
    thudGain.gain.setValueAtTime(0.0001, shut);
    thudGain.gain.exponentialRampToValueAtTime(1.5, shut + 0.004);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, shut + 0.08);
    thud.connect(low).connect(thudGain).connect(master);
    thud.start(shut, Math.random() * 1.5, 0.1);

    // ...and a small sharp snap on top
    const snap = context.createBufferSource();
    snap.buffer = paperNoise(context);
    const high = context.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 2500;
    const snapGain = context.createGain();
    snapGain.gain.setValueAtTime(0.4, shut);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, shut + 0.02);
    snap.connect(high).connect(snapGain).connect(master);
    snap.start(shut, Math.random() * 1.5, 0.03);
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
    fitCounter();
    bodies.forEach((b) => { keepOnDesk(b, false); draw(b); });
  });
})();
