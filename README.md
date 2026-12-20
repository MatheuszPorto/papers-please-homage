# Passport Generator

**Fill in a form, upload a photo, and get a pixel-art passport from a cold, bureaucratic 1980s republic that never existed.**

The Grenvald Republic issues your papers in 16-bit style: sepia tones, aged paper, a pixelated portrait, and an optional `APPROVED` or `DENIED` stamp. Everything happens in your browser. Your photo never leaves your computer.

---

## Features

- **Live preview**: the passport redraws as you type.
- **Retro portrait**: your photo is cropped, shrunk to 40 × 48 pixels, reduced to 6 sepia tones, and enlarged with hard pixel edges.
- **Optional dithering**: a classic dot pattern (ordered Bayer dithering) for an old-console texture.
- **Automatic values**: a random document code (`XXXXX-XXXXX`) and an expiry date between 2 and 6 years from today.
- **Generate new code**: draws a new code and a new expiry date.
- **Stamp**: a random `APPROVED` or `DENIED` stamp, with a drop animation and a synthesized "thunk" sound.
- **Download passport**: saves the passport as a 1080 × 720 PNG.
- **Inspection desk**: on wide screens the form and the passport become loose papers on a desk (see below).
- **Responsive**: works on phones as well as computers.
- **Private**: no server, no uploads, no tracking. Your photo is processed only in your browser.

## The inspection desk

On screens at least 700 px wide, the page turns into an inspector's booth.

- **Draggable papers**: grab a paper anywhere except on a field or a button, and drag it around the desk.
- **Throwable**: let go while moving and the paper slides on, slows down with friction, bounces off the desk edges, and tilts while it flies before it settles straight again.
- **The counter**: a dark strip on the left of the desk. Every document starts there closed: the application is a khaki folder and the passport is an olive booklet.
- **Open and close**: drag a closed document onto the desk and it unfolds. Drag it back to the counter and it folds shut. With the keyboard, focus a document with **Tab** and press **Enter** to open or close it.
- **Paper sounds**: a grainy scrape while you drag (louder when you move faster), a "fwip" when a document opens, and a clap when it closes.
- **A secret**: there is a third document on the counter, a sealed envelope stamped **DO NOT OPEN**. You know what to do.

On phones the papers simply stay stacked, already open.

## How to use

1. Type your **surname** and **given name**.
2. Choose a **photo**. A face centred on a plain background works best.
3. Pick your **date of birth**, **sex** and **issuing city**.
4. Optional: turn **dithering** on or off, click **Stamp**, or click **Generate new code**.
5. Click **Download passport** to save the image.

## Run it locally

This project is plain HTML, CSS and JavaScript. There is nothing to install and nothing to build.

**Option 1: open the file**

Download or clone this repository, then double-click `index.html`. It opens in your browser.

**Option 2: use a small local server**

If you have Python installed, run this inside the project folder:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000> in your browser.

> The pixel fonts load from Google Fonts. Without an internet connection the page still works, but it falls back to a plain monospace font.

## Project structure

```
index.html   page structure: the form, the canvas, the buttons and the secret memo
style.css    retro look: palette, pixel fonts, desk, counter, document covers, phones
script.js    drawing, photo processing, stamp, sound and download
desk.js      inspection desk: dragging, throwing, counter, opening and paper sounds
README.md    this file
LICENSE      MIT licence
```

## How the photo effect works

1. **Crop**: the centre of the photo is cut to the portrait shape (40:48).
2. **Shrink**: the photo is halved step by step down to 40 × 48 pixels, which keeps more detail than one big jump.
3. **Contrast**: the brightness of each pixel is measured and stretched, so dark and washed-out photos both use the full range.
4. **Palette**: each pixel becomes one of 6 sepia tones. With dithering on, a 4 × 4 Bayer matrix decides which tone each pixel gets, creating a regular dot pattern.
5. **Enlarge**: the tiny image is scaled up with smoothing turned off, so every pixel stays a crisp square.

## The Grenvald Republic

A fictional country created for this project.

- **Motto**: *Order. Labor. Silence.*
- **Coat of arms**: a watchtower under a rising sun, drawn pixel by pixel in code.
- **Cities**: Halbek, Dunmora, Vostrin, Tarrow, Ebenmark, Solvetz, Ironreach, Kalm.

## Inspiration

This project is inspired by **[Papers, Please](https://papersplea.se/)**, the "dystopian document thriller" created by **Lucas Pope** and published by **3909 LLC**. It is a game we deeply admire.

**This is an original, unofficial fan project.** It is not affiliated with, endorsed by, or connected to Lucas Pope or 3909 LLC in any way. It uses none of the game's art, layouts, fonts, music, characters, country names or city names. The Grenvald Republic, its coat of arms, its cities and the document design were all created from scratch for this project.

If you have never played Papers, Please, go play it.

## Credits

- **Fonts**: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) by CodeMan38 and [VT323](https://fonts.google.com/specimen/VT323) by Peter Hull, both under the [SIL Open Font License](https://openfontlicense.org/), served by Google Fonts.
- **Sound**: the stamp and every paper sound are synthesized in the browser with the Web Audio API. No audio files are used.
- **Made by**: Matheus Mendonça, a fan of Papers, Please, with the help of Claude.

## License

Released under the [MIT License](LICENSE). You are free to use, copy, modify and share this code.
