/*
  Passport Generator - behaviour
  Draws the passport on the <canvas> from the form data,
  turns the uploaded photo into a retro portrait, and generates
  the document code and expiry date.
*/

/* =========================================================
   1. CANVAS SETUP
   ========================================================= */

const canvas = document.getElementById("passport-canvas");
// The "context" is the object that actually draws on the canvas
const ctx = canvas.getContext("2d");

/*
  "Game pixels": the passport is designed on a small 270 x 180 grid,
  like an old console screen. Each game pixel is drawn as a
  2 x 2 block of real canvas pixels (PX = 2), so the canvas is 540 x 360.
*/
const PX = 2;
const W = canvas.width / PX;   // 270 game pixels wide
const H = canvas.height / PX;  // 180 game pixels tall

/* =========================================================
   2. PALETTE
   Read the colours straight from the CSS variables in style.css,
   so the page and the passport always share the same tones.
   ========================================================= */

const css = getComputedStyle(document.documentElement);
const COLORS = {
  ink:       css.getPropertyValue("--ink").trim(),
  umber:     css.getPropertyValue("--umber").trim(),
  olive:     css.getPropertyValue("--olive").trim(),
  khaki:     css.getPropertyValue("--khaki").trim(),
  parchment: css.getPropertyValue("--parchment").trim(),
  paper:     css.getPropertyValue("--paper").trim(),
  sepia:     css.getPropertyValue("--sepia").trim(),
  red:       css.getPropertyValue("--red").trim(),
};

/* =========================================================
   3. SMALL DRAWING HELPERS (all positions in game pixels)
   ========================================================= */

// Fill a rectangle
function rect(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x * PX, y * PX, w * PX, h * PX);
}

// Draw the outline of a rectangle, 1 game pixel thick
function frame(x, y, w, h, color) {
  rect(x, y, w, 1, color);          // top
  rect(x, y + h - 1, w, 1, color);  // bottom
  rect(x, y, 1, h, color);          // left
  rect(x + w - 1, y, 1, h, color);  // right
}

// Horizontal dotted line (one pixel on, one pixel off)
function dottedLine(x, y, length, color) {
  for (let i = 0; i < length; i += 2) {
    rect(x + i, y, 1, 1, color);
  }
}

/*
  Write text. "size" is in real canvas pixels; "align" can be
  "left", "center" or "right".
*/
function text(str, x, y, size, color, font = "VT323", align = "left") {
  ctx.font = `${size}px "${font}", monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "top";   // y is the top of the letters
  ctx.fillText(str, x * PX, y * PX);
}

/*
  Random numbers that are always the same (a "seeded" generator).
  Math.random() would give new paper stains on every redraw;
  with a fixed seed the paper texture never changes.
*/
function seededRandom(seed) {
  return function () {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* =========================================================
   4. COAT OF ARMS (pixel art)
   Each string is one row; each letter is one pixel:
   k = ink, o = olive, h = khaki, p = paper, . = transparent.
   A shield with a watchtower under a rising sun.
   ========================================================= */

const CREST = [
  "kkkkkkkkkkkkkkkk",
  "kooooooooooooook",
  "koooooohhooooook",
  "kooooohhhhoooook",
  "kooooooooooooook",
  "kooooppooppooook",
  "kooooppppppooook",
  "kooooppkkppooook",
  "kooooppkkppooook",
  "kooooppppppooook",
  "kooooppppppooook",
  "kooooppkkppooook",
  "khhhhppkkpphhhhk",
  "khhhhhhhhhhhhhhk",
  ".khhhhhhhhhhhhk.",
  "..khhhhhhhhhhk..",
  "...kkhhhhhhkk...",
  ".....kkkkkk.....",
];

const CREST_COLORS = { k: "ink", o: "olive", h: "khaki", p: "paper" };

/*
  Draw the crest at (x, y). "scale" enlarges each pixel.
  "ghost" draws only every other pixel in one colour (a checkerboard),
  which looks like a faint watermark without adding new colours.
*/
function drawCrest(x, y, scale = 1, ghost = false) {
  CREST.forEach((row, rowIndex) => {
    for (let col = 0; col < row.length; col++) {
      const letter = row[col];
      if (letter === ".") continue;  // transparent: skip

      if (ghost) {
        // Watermark: only the outline (k) and the tower (p), so it stays light
        if (letter !== "k" && letter !== "p") continue;
        // Checkerboard of khaki pixels inside each big pixel
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const gx = x + col * scale + dx;
            const gy = y + rowIndex * scale + dy;
            if ((gx + gy) % 2 === 0) rect(gx, gy, 1, 1, COLORS.khaki);
          }
        }
      } else {
        rect(x + col * scale, y + rowIndex * scale, scale, scale, COLORS[CREST_COLORS[letter]]);
      }
    }
  });
}

/* =========================================================
   5. AGED PAPER
   Drawn once into a hidden canvas and reused on every redraw,
   because painting ~48,000 tiny dots each time would be slow.
   ========================================================= */

const paperCanvas = document.createElement("canvas");

function buildPaper() {
  paperCanvas.width = canvas.width;
  paperCanvas.height = canvas.height;
  const p = paperCanvas.getContext("2d");
  const random = seededRandom(1984);

  // Base colour
  p.fillStyle = COLORS.parchment;
  p.fillRect(0, 0, paperCanvas.width, paperCanvas.height);

  // Two old stains (circles of khaki dots), at fixed places
  const stains = [
    { x: 228, y: 150, r: 22 },
    { x: 40,  y: 20,  r: 14 },
  ];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // How close is this pixel to the nearest edge? (0 = on the edge)
      const edge = Math.min(x, y, W - 1 - x, H - 1 - y);

      // Darker, dirtier near the edges; clean in the middle
      let dirt = edge < 8 ? (8 - edge) * 0.06 : 0.025;

      // Extra dirt inside the stains
      for (const s of stains) {
        const dist = Math.hypot(x - s.x, y - s.y);
        if (dist < s.r) dirt += 0.18 * (1 - dist / s.r);
      }

      const roll = random();
      let color = null;
      if (roll < dirt) color = COLORS.khaki;               // dirt speck
      else if (roll > 0.94) color = COLORS.paper;          // light fibre
      if (color) {
        p.fillStyle = color;
        p.fillRect(x * PX, y * PX, PX, PX);
      }
    }
  }
}

/* =========================================================
   6. PHOTO AREA
   The photo box is 40 x 48 game pixels. Until a photo is
   uploaded we draw a simple head-and-shoulders shape.
   ========================================================= */

const PHOTO = { x: 14, y: 36, w: 40, h: 48 };

/*
  The processed photo, a tiny 40 x 48 canvas (null = no photo yet).
  It is filled in by section 11 (photo processing).
*/
let photoCanvas = null;

function drawPhoto() {
  if (!photoCanvas) {
    drawPhotoPlaceholder();
    return;
  }
  /*
    Enlarge the 40 x 48 photo to fill the box (80 x 96 real pixels).
    imageSmoothingEnabled = false: copy each pixel as a hard square
    instead of blending neighbours (which would make it blurry).
  */
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(photoCanvas, PHOTO.x * PX, PHOTO.y * PX, PHOTO.w * PX, PHOTO.h * PX);
}

function drawPhotoPlaceholder() {
  rect(PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h, COLORS.khaki);
  for (let y = 0; y < PHOTO.h; y++) {
    for (let x = 0; x < PHOTO.w; x++) {
      // Is this pixel inside the head (an ellipse)?
      const head = ((x - 20) / 9) ** 2 + ((y - 19) / 11) ** 2 <= 1;
      // ...or inside the shoulders (a bigger ellipse at the bottom)?
      const shoulders = ((x - 20) / 18) ** 2 + ((y - 50) / 16) ** 2 <= 1;
      if (head || shoulders) rect(PHOTO.x + x, PHOTO.y + y, 1, 1, COLORS.umber);
    }
  }
}

/* =========================================================
   7. DATE FORMAT: "1990-03-12" -> "12 MAR 1990"
   ========================================================= */

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN",
                "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function formatDate(isoDate) {
  if (!isoDate) return "";
  const [year, month, day] = isoDate.split("-");
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
}

/* =========================================================
   8. DRAW THE WHOLE PASSPORT
   Layers are painted back to front, like a collage:
   paper -> watermark -> borders -> header -> photo -> fields -> motto.
   ========================================================= */

function drawPassport(data) {
  // Aged paper (copied from the hidden canvas)
  ctx.drawImage(paperCanvas, 0, 0);

  // Faint watermark crest behind the fields
  drawCrest(168, 38, 5, true);

  // Borders: thick outer line, thin inner line
  frame(3, 3, W - 6, H - 6, COLORS.ink);
  frame(4, 4, W - 8, H - 8, COLORS.ink);
  frame(6, 6, W - 12, H - 12, COLORS.olive);

  // Header band
  rect(7, 7, W - 14, 24, COLORS.olive);
  rect(7, 31, W - 14, 1, COLORS.ink);
  drawCrest(10, 10, 1);
  text("THE GRENVALD REPUBLIC", 32, 11, 16, COLORS.paper, "Press Start 2P");
  text("PASSPORT · MINISTRY OF BORDER AFFAIRS", 32, 21, 20, COLORS.parchment);

  // Photo with a frame around it
  frame(PHOTO.x - 1, PHOTO.y - 1, PHOTO.w + 2, PHOTO.h + 2, COLORS.ink);
  drawPhoto();

  // Document code, centred under the photo
  text(data.code, PHOTO.x + PHOTO.w / 2, PHOTO.y + PHOTO.h + 4, 20, COLORS.ink, "VT323", "center");
  text("DOC. NO.", PHOTO.x + PHOTO.w / 2, PHOTO.y + PHOTO.h + 14, 16, COLORS.olive, "VT323", "center");

  // Fields: [label, value, x, y, width]
  const col1 = 64;
  const col2 = 176;
  const fields = [
    ["SURNAME",       data.surname.toUpperCase(),   col1,  36, 190],
    ["GIVEN NAME",    data.givenName.toUpperCase(), col1,  58, 190],
    ["DATE OF BIRTH", formatDate(data.birthDate),   col1,  80, 100],
    ["SEX",           data.sex,                     col2,  80,  78],
    ["ISSUING CITY",  data.city,                    col1, 102, 100],
    ["EXPIRES",       formatDate(data.expiry),      col2, 102,  78],
  ];

  for (const [label, value, x, y, width] of fields) {
    text(label, x, y, 16, COLORS.olive);
    text(value, x, y + 8, 24, COLORS.ink);
    dottedLine(x, y + 20, width, COLORS.khaki);
  }

  // Motto at the bottom
  text("ORDER · LABOR · SILENCE", W / 2, H - 20, 18, COLORS.olive, "VT323", "center");

  // Stamp on top of everything (only if there is one: see section 12)
  drawStamp();
}

/* =========================================================
   9. AUTOMATIC VALUES: document code and expiry date
   ========================================================= */

// A whole random number from min to max (both included)
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Code in the format XXXXX-XXXXX, with capital letters and digits
function generateCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 10; i++) {
    if (i === 5) code += "-";                      // dash in the middle
    code += chars[randomInt(0, chars.length - 1)];
  }
  return code;
}

// Turns a Date into text "YYYY-MM-DD", using the local calendar
function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0"); // 3 -> "03"
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Expiry date: today + a random number of years, from 2 to 6
function generateExpiry() {
  const date = new Date();                         // today
  date.setFullYear(date.getFullYear() + randomInt(2, 6));
  return toIsoDate(date);
}

/*
  These two values are generated once and stay the same while the
  user types. Only the "Generate new code" button changes them.
*/
const generated = {
  code: generateCode(),
  expiry: generateExpiry(),
};

/* =========================================================
   10. FORM -> PASSPORT (live preview)
   ========================================================= */

const form = document.getElementById("passport-form");
const newCodeButton = document.getElementById("new-code-btn");

// Date of birth cannot be in the future
form.birthDate.max = toIsoDate(new Date());
form.birthDate.min = "1900-01-01";

// Collect what the user typed, plus the generated values, into one object
function readForm() {
  return {
    surname:   form.surname.value.trim(),   // trim() removes extra spaces
    givenName: form.givenName.value.trim(),
    birthDate: form.birthDate.value,        // "" while empty
    sex:       form.sex.value,
    city:      form.city.value,
    code:      generated.code,
    expiry:    generated.expiry,
  };
}

// Read the form and draw the passport again
function update() {
  drawPassport(readForm());
}

// Redraw on every key press or menu change
form.addEventListener("input", update);
form.addEventListener("change", update);

// "Generate new code": draw a new code and a new expiry date
newCodeButton.addEventListener("click", () => {
  generated.code = generateCode();
  generated.expiry = generateExpiry();
  update();
});

/* =========================================================
   11. PHOTO PROCESSING
   Turns any photo into a 40 x 48 retro portrait in 4 stages:
     1. crop the centre to the portrait shape
     2. shrink it to 40 x 48 pixels
     3. reduce it to 6 sepia tones (optionally with dithering)
     4. enlarge it without smoothing (done in drawPhoto, section 6)
   Everything happens inside the browser. The file is never sent anywhere.
   ========================================================= */

const photoInput = document.getElementById("photo");
const photoStatus = document.getElementById("photo-status");

/*
  The 6 photo tones, from darkest to lightest.
  Each pixel of the photo will become one of these.
*/
const PHOTO_TONES = [
  COLORS.ink, COLORS.umber, COLORS.sepia,
  COLORS.khaki, COLORS.parchment, COLORS.paper,
];

/*
  Brightness of each photo pixel, from 0 (black) to 1 (white).
  Kept so that switching dithering on/off is instant
  (no need to read the file again).
*/
let photoBrightness = null;

/*
  "Bayer matrix": a 4 x 4 grid of thresholds used for ordered dithering.
  Each pixel compares its brightness with the number at its position
  in the grid. Neighbouring pixels get different thresholds, so a
  "between two tones" area becomes a regular pattern of dots.
*/
const BAYER = [
  [ 0,  8,  2, 10],
  [12,  4, 14,  6],
  [ 3, 11,  1,  9],
  [15,  7, 13,  5],
];

// Show a message under the photo field (isError = true shows it in bold)
function setPhotoStatus(message, isError = false) {
  photoStatus.textContent = message;
  photoStatus.classList.toggle("error", isError);
}

// Stages 1 and 2: crop the centre and shrink to 40 x 48
function cropAndShrink(img) {
  const ratio = PHOTO.w / PHOTO.h;           // 40 / 48 = portrait shape
  let cropW = img.naturalWidth;
  let cropH = img.naturalHeight;

  // Too wide? Cut the sides. Too tall? Cut the top and bottom.
  if (cropW / cropH > ratio) {
    cropW = cropH * ratio;
  } else {
    cropH = cropW / ratio;
  }
  const cropX = (img.naturalWidth - cropW) / 2;   // centred
  const cropY = (img.naturalHeight - cropH) / 2;

  /*
    Shrinking a huge photo straight to 40 x 48 loses detail badly.
    So we shrink in steps, halving the size each time:
    320x384 -> 160x192 -> 80x96 -> 40x48. Each step averages pixels nicely.
  */
  let size = 8;                               // start at 8 x the final size
  let current = document.createElement("canvas");
  current.width = PHOTO.w * size;
  current.height = PHOTO.h * size;
  let c = current.getContext("2d");
  c.imageSmoothingQuality = "high";
  c.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, current.width, current.height);

  while (size > 1) {
    size /= 2;
    const next = document.createElement("canvas");
    next.width = PHOTO.w * size;
    next.height = PHOTO.h * size;
    c = next.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(current, 0, 0, next.width, next.height);
    current = next;
  }
  return current;                             // a 40 x 48 canvas
}

/*
  Read the brightness of every pixel and stretch the contrast,
  so dark photos and washed-out photos both use all 6 tones.
*/
function measureBrightness(small) {
  const pixels = small.getContext("2d").getImageData(0, 0, PHOTO.w, PHOTO.h).data;
  // "pixels" is a long list: red, green, blue, alpha, red, green, ...
  const brightness = new Float32Array(PHOTO.w * PHOTO.h);
  for (let i = 0; i < brightness.length; i++) {
    const r = pixels[i * 4];
    const g = pixels[i * 4 + 1];
    const b = pixels[i * 4 + 2];
    // Our eyes see green as brighter than red, and red brighter than blue
    brightness[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  // Find the darkest and lightest values, ignoring the extreme 2%
  const sorted = Array.from(brightness).sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * 0.02)];
  const high = sorted[Math.floor(sorted.length * 0.98)];
  const range = Math.max(high - low, 0.01);   // avoid dividing by zero

  // Stretch: "low" becomes 0 and "high" becomes 1
  for (let i = 0; i < brightness.length; i++) {
    brightness[i] = Math.min(1, Math.max(0, (brightness[i] - low) / range));
  }
  return brightness;
}

// Stage 3: paint each pixel with one of the 6 tones
function buildPhotoCanvas(brightness, dither) {
  const out = document.createElement("canvas");
  out.width = PHOTO.w;
  out.height = PHOTO.h;
  const o = out.getContext("2d");
  const last = PHOTO_TONES.length - 1;        // 5

  for (let y = 0; y < PHOTO.h; y++) {
    for (let x = 0; x < PHOTO.w; x++) {
      // Position on the tone scale: 0 = darkest tone, 5 = lightest
      const level = brightness[y * PHOTO.w + x] * last;

      let tone;
      if (dither) {
        // Threshold between 0 and 1 taken from the Bayer grid
        const threshold = (BAYER[y % 4][x % 4] + 0.5) / 16;
        // e.g. level 2.3: rounds up to 3 on 30% of the grid, down to 2 elsewhere
        tone = Math.floor(level + threshold);
      } else {
        tone = Math.round(level);               // simply the nearest tone
      }
      tone = Math.min(last, Math.max(0, tone));

      o.fillStyle = PHOTO_TONES[tone];
      o.fillRect(x, y, 1, 1);
    }
  }
  return out;
}

// Rebuild the photo with the current dithering choice, then redraw
function refreshPhoto() {
  if (photoBrightness) {
    photoCanvas = buildPhotoCanvas(photoBrightness, form.dither.checked);
  }
  update();
}

// When the user picks a file
photoInput.addEventListener("change", () => {
  const file = photoInput.files[0];
  if (!file) return;                          // dialog cancelled

  /*
    createObjectURL gives a temporary local address for the file,
    so an <img> can open it. Nothing is uploaded: the address
    only exists inside this browser tab.
  */
  const url = URL.createObjectURL(file);
  const img = new Image();

  img.onload = () => {
    photoBrightness = measureBrightness(cropAndShrink(img));
    URL.revokeObjectURL(url);                 // free the memory
    setPhotoStatus("Photo processed. It stays on your computer.");
    refreshPhoto();
  };

  img.onerror = () => {
    URL.revokeObjectURL(url);
    setPhotoStatus("Could not read this image. Try a JPG or PNG file.", true);
  };

  img.src = url;
});

// Turning dithering on/off rebuilds the photo
form.dither.addEventListener("change", refreshPhoto);

/* =========================================================
   12. STAMP: APPROVED or DENIED, chosen at random
   The stamp is pixel art too: it is drawn small (1 real pixel per
   game pixel) on its own hidden canvas, then pasted onto the
   passport enlarged and tilted, without smoothing.
   ========================================================= */

const stampButton = document.getElementById("stamp-btn");
const clearStampButton = document.getElementById("clear-stamp-btn");

const STAMP_W = 144;   // size in game pixels
const STAMP_H = 36;

/*
  Current stamp, or null when there is none.
  "progress" goes from 0 to 1 during the animation (1 = landed).
*/
let stamp = null;

// Today as "19.12.2026"
function stampDate() {
  const [y, m, d] = toIsoDate(new Date()).split("-");
  return `${d}.${m}.${y}`;
}

// Build the small stamp picture
function buildStampCanvas(word, color) {
  const s = document.createElement("canvas");
  s.width = STAMP_W;
  s.height = STAMP_H;
  const c = s.getContext("2d");

  c.fillStyle = color;

  // Thick outer border (2 pixels) and thin inner border (1 pixel)
  c.fillRect(0, 0, STAMP_W, 2);
  c.fillRect(0, STAMP_H - 2, STAMP_W, 2);
  c.fillRect(0, 0, 2, STAMP_H);
  c.fillRect(STAMP_W - 2, 0, 2, STAMP_H);
  c.fillRect(4, 4, STAMP_W - 8, 1);
  c.fillRect(4, STAMP_H - 5, STAMP_W - 8, 1);
  c.fillRect(4, 4, 1, STAMP_H - 8);
  c.fillRect(STAMP_W - 5, 4, 1, STAMP_H - 8);

  // The big word and the date underneath
  c.textAlign = "center";
  c.textBaseline = "top";
  c.font = '16px "Press Start 2P", monospace';
  c.fillText(word, STAMP_W / 2, 7);
  c.font = '8px "Press Start 2P", monospace';
  c.fillText(stampDate(), STAMP_W / 2, 24);

  /*
    Clean-up pass, pixel by pixel:
    - text drawn on a canvas has soft, half-transparent edges.
      We make every pixel either fully solid or fully empty (crisp pixel art);
    - we also remove ~15% of the solid pixels at random,
      so the ink looks worn, like a real rubber stamp.
  */
  const image = c.getImageData(0, 0, STAMP_W, STAMP_H);
  const p = image.data;   // red, green, blue, alpha, red, green, ...
  for (let i = 0; i < p.length; i += 4) {
    const solid = p[i + 3] > 110 && Math.random() > 0.15;
    p[i + 3] = solid ? 255 : 0;
  }
  c.putImageData(image, 0, 0);
  return s;
}

// Paint the stamp on the passport (called at the end of drawPassport)
function drawStamp() {
  if (!stamp) return;

  // Easing: starts fast and slows down as it lands
  const t = stamp.progress;
  const eased = 1 - (1 - t) ** 3;
  const scale = 2.2 - 1.2 * eased;   // from 2.2x bigger down to normal size

  ctx.save();                          // remember the normal drawing settings
  ctx.globalAlpha = Math.min(1, t * 2);  // fades in during the first half
  ctx.imageSmoothingEnabled = false;   // keep the pixels hard while tilting
  // Move to the stamp's centre, then tilt and scale around it
  ctx.translate(165 * PX, 141 * PX);
  ctx.rotate(stamp.angle);
  ctx.scale(scale, scale);
  ctx.drawImage(
    stamp.canvas,
    (-STAMP_W / 2) * PX, (-STAMP_H / 2) * PX,
    STAMP_W * PX, STAMP_H * PX
  );
  ctx.restore();                       // back to the normal settings
}

/*
  STAMP SOUND
  Made by the browser itself with the "Web Audio API" (no audio file
  needed). Sound is built like a small synthesizer: "sources" make
  sound, "filters" shape it, "gains" control the volume, and
  everything ends at the speakers (destination).
  Our "thunk" has three layers played together:
    1. a low "boom" whose pitch drops quickly (the weight of the hand);
    2. a burst of muffled noise (rubber hitting paper);
    3. a tiny bright click (the paper snapping).
*/

// The audio "engine". Browsers only allow sound after a click,
// so it is created the first time someone presses "Stamp".
let audio = null;

// Get the audio engine, creating it on first use (also used by desk.js)
function getAudio() {
  if (!audio) audio = new AudioContext();
  audio.resume();                        // wakes it up if the browser paused it
  return audio;
}

// Make a buffer of random values = white noise (like radio static)
function makeNoise(context, seconds) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/*
  Schedule the stamp sound on "context", starting at time "when"
  (in seconds, on the audio clock).
*/
function playStampSound(context, when) {
  // Master volume for the whole sound
  const master = context.createGain();
  master.gain.value = 0.9;
  master.connect(context.destination);

  // 1. Low boom: a sine wave falling from 140 Hz to 45 Hz
  const boom = context.createOscillator();
  boom.type = "sine";
  boom.frequency.setValueAtTime(140, when);
  boom.frequency.exponentialRampToValueAtTime(45, when + 0.12);
  const boomGain = context.createGain();
  boomGain.gain.setValueAtTime(0.0001, when);
  boomGain.gain.exponentialRampToValueAtTime(0.8, when + 0.005);  // very fast attack
  boomGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.18); // quick fade
  boom.connect(boomGain).connect(master);
  boom.start(when);
  boom.stop(when + 0.2);

  // 2. Muffled noise: static passed through a "lowpass" filter,
  //    which lets only the low (dull) part of the sound through
  const thud = context.createBufferSource();
  thud.buffer = makeNoise(context, 0.15);
  const thudFilter = context.createBiquadFilter();
  thudFilter.type = "lowpass";
  thudFilter.frequency.value = 900;
  const thudGain = context.createGain();
  thudGain.gain.setValueAtTime(0.0001, when);
  thudGain.gain.exponentialRampToValueAtTime(0.7, when + 0.003);
  thudGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
  thud.connect(thudFilter).connect(thudGain).connect(master);
  thud.start(when);

  // 3. Bright click: very short noise through a "highpass" filter
  //    (only the sharp, high part passes)
  const click = context.createBufferSource();
  click.buffer = makeNoise(context, 0.03);
  const clickFilter = context.createBiquadFilter();
  clickFilter.type = "highpass";
  clickFilter.frequency.value = 2500;
  const clickGain = context.createGain();
  clickGain.gain.setValueAtTime(0.25, when);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.025);
  click.connect(clickFilter).connect(clickGain).connect(master);
  click.start(when);
}

// Play the "falling stamp" animation
function animateStamp() {
  const duration = 260;                  // milliseconds
  const start = performance.now();

  function step(now) {
    if (!stamp) return;                  // stamp removed mid-animation
    // Keep progress between 0 and 1 (the first frame can be stamped slightly
    // before "start", which would give a small negative number)
    stamp.progress = Math.min(1, Math.max(0, (now - start) / duration));
    update();
    if (stamp.progress < 1) {
      // requestAnimationFrame: "call me again before the next screen refresh"
      requestAnimationFrame(step);
    } else {
      // Impact: restart the CSS shake animation
      canvas.classList.remove("thump");
      void canvas.offsetWidth;           // trick that lets the animation replay
      canvas.classList.add("thump");
    }
  }
  requestAnimationFrame(step);
}

stampButton.addEventListener("click", () => {
  const approved = Math.random() < 0.5;   // heads or tails
  stamp = {
    canvas: buildStampCanvas(
      approved ? "APPROVED" : "DENIED",
      approved ? COLORS.olive : COLORS.red
    ),
    // Random tilt between -7 and +3 degrees, converted to radians
    angle: ((Math.random() * 10 - 7) * Math.PI) / 180,
    progress: 0,
  };
  clearStampButton.hidden = false;

  // Sound: create the audio engine on the first click, then schedule
  // the "thunk" for the exact moment the stamp hits the paper (0.26 s)
  const context = getAudio();
  playStampSound(context, context.currentTime + 0.26);

  animateStamp();
});

clearStampButton.addEventListener("click", () => {
  stamp = null;
  clearStampButton.hidden = true;
  update();
});

/* =========================================================
   13. DOWNLOAD AS PNG
   ========================================================= */

const downloadButton = document.getElementById("download-btn");

downloadButton.addEventListener("click", () => {
  // If the stamp is still falling, finish it first
  if (stamp) stamp.progress = 1;
  update();

  /*
    Export at double size (1080 x 720) so the image looks sharp
    when shared. Smoothing off: each pixel becomes a 2 x 2 block.
  */
  const big = document.createElement("canvas");
  big.width = canvas.width * 2;
  big.height = canvas.height * 2;
  const b = big.getContext("2d");
  b.imageSmoothingEnabled = false;
  b.drawImage(canvas, 0, 0, big.width, big.height);

  // File name like "grenvald-passport-koval.png"
  const name = (form.surname.value.trim() || "citizen")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");     // anything unusual becomes "-"

  /*
    toBlob turns the canvas into a PNG file in memory. Then a hidden
    link with a "download" attribute is clicked, which makes the
    browser save the file. Again, nothing goes over the internet.
  */
  big.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `grenvald-passport-${name}.png`;
    link.click();
    // Give the browser a moment to start the download, then free memory
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
});

/* =========================================================
   14. START
   Wait for the pixel fonts to load before drawing; otherwise
   the canvas would use a plain fallback font.
   ========================================================= */

Promise.all([
  document.fonts.load('16px "Press Start 2P"'),
  document.fonts.load('24px "VT323"'),
]).finally(() => {
  buildPaper();
  update();
});
