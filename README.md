# Horology Lab (phase 1 prototype)
A ticking tourbillon you can look into, wind, slow down and see in the dark. Concept by Tidewright: the brand and the watch are invented and nothing is for sale.

- `npm i && node build.mjs` writes one self-contained page, `dist/index.html`; `index.html` in this folder is a copy of it for GitHub Pages
- `src/clock.js` turns tooth counts into angles (no drawing). Every wheel turns at the speed its teeth demand; the balance beats 28,800 times an hour
- `blender/parts.py` shapes every part (needs `pip install bpy shapely fonttools numpy`) from the measurements in `src/layout.json`; `tools/check.py` checks the result
- `src/shaders.js` draws the metal, rubies, lume, loupe and drawing in plain WebGL 2. No libraries
- Checks: `node --test tests/*.mjs`, `node tools/flow.mjs phone|wide|calm|flat`, `node tools/sizes.mjs`, `node tools/sound.mjs`
- Address options: `?perf` frame rate, `?h=5` hours wound, `?t=36610` fixed time of day in seconds, `?flat` no-3D version, `?calm` reduced motion, `?hold` stop the clock
- Fonts: Archivo and Martian Mono, SIL Open Font License
