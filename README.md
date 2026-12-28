# Horology Lab
A ticking tourbillon in five sheets: wind it and look inside, choose its case and dial, lift it apart, take it down to 300 metres, then lay it in a leather roll and pretend to reserve it. English and Simplified Chinese. Checkout is a pretend one: it asks for nothing and sends nothing.

 Concept by Tidewright: the brand and the watch are invented and nothing is for sale.

- `npm i && node build.mjs` writes one self-contained page, `dist/index.html`; `index.html` in this folder is a copy of it for GitHub Pages
- `src/clock.js` turns tooth counts into angles (no drawing). Every wheel turns at the speed its teeth demand; the balance beats 28,800 times an hour
- `blender/parts.py` shapes every part (needs `pip install bpy shapely fonttools numpy`) from the measurements in `src/layout.json`; `tools/check.py` checks the result
- `src/shop.js` holds prices, waiting times, water pressure and build numbers (no drawing); `src/words.js` holds every line in both languages. After adding Chinese characters, run `python3 tools/zhfonts.py NotoSansSC.ttf` again
- `src/main.js` runs the five sheets, the camera and the touch controls. Keep the bottom panel slightly see-through: with a solid one, Chromium stops drawing part of the picture
- `src/shaders.js` draws the metal, rubies, lume, loupe and drawing in plain WebGL 2. No libraries
- Checks: `node --test tests/*.mjs`, `node tools/flow.mjs phone|wide|calm|flat`, `node tools/sizes.mjs [no|flat] [en|zh]`, `node tools/sound.mjs`
- Address options: `?perf` frame rate, `?h=5` hours wound, `?t=36610` fixed time of day in seconds, `?flat` no-3D version, `?calm` reduced motion, `?hold` stop the clock, `?sheet=3` open on a sheet, `?lang=zh` Chinese, `?lite` lighter drawing
- Fonts: Archivo, Martian Mono and Noto Sans SC, SIL Open Font License
