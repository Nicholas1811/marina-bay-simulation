# Marina Bay Simulation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A 3D Marina Bay where planting trees, swapping roads for parks, electric cars and rooftop solar visibly change the scene and its environmental numbers, hosted on GitHub Pages.

**Architecture:** A pure model (`model.js`) turns the control state into impact figures. The UI owns the state; on each change it recomputes and hands state and impact to the scene. esbuild bundles everything into one root `index.html`, which GitHub Pages serves from `main`.

**Tech Stack:** JavaScript modules, Three.js 0.188.0, esbuild 0.28.2, Node's built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-31-marina-bay-simulation-design.md`

## Global Constraints
- The built `index.html` opens by double-click, makes no network requests, and loads no remote fonts or images.
- Numbers come only from `src/model.js`; the page labels them as estimates.
- Text says CO2 absorbed and oxygen produced, never "natural gas produced".
- Haze follows PM2.5, and the page says it is exaggerated.
- No scoring, budget, saving or night mode.
- Every commit uses `62144989+Nicholas1811@users.noreply.github.com`, set in this repo only.

## Review Focus
1. Orbiting the camera with a drag that ends on a road must not toggle it (Task 3).
2. Returning to a tab left in the background must not make cars jump (Task 3).
3. A browser without WebGL shows a plain message, not a blank page (Task 2).
4. Closing all six roads leaves no cars, no divide-by-zero and no `NaN` (Task 1).
5. A narrow or resized window keeps the scene undistorted and the controls reachable (Task 4).

## Files
| File | Responsibility |
|---|---|
| `src/model.js` | Assumptions and impact calculation |
| `src/scene/world.js` | Renderer, camera, light, water, haze, frame loop |
| `src/scene/landmarks.js` | Landmarks, CBD towers, solar panels |
| `src/scene/streets.js` | Roads, parks, cars, trees, road picking |
| `src/ui.js`, `src/style.css`, `src/index.html` | Panel, readouts, layout |
| `src/main.js` | Connects state, model, scene and UI |
| `build.mjs` | Produces root `index.html` |
| `test/*.test.js` | Unit tests |

---

### Task 1: Impact model

**Files:** Create `package.json` (`type: module`; scripts `test`: `node --test`, `build`: `node build.mjs`), `.gitignore` (`node_modules`, `.DS_Store`), `src/model.js`, `test/model.test.js`

**Interfaces:**
- State: `{ trees: 0..20000, evShare: 0..1, solarShare: 0..1, parks: boolean[6] }`
- Produces: `ASSUMPTIONS`; `initialState(): State`; `sanitizeState(s): State` (clamps to range, non-finite becomes 0); `roadTraffic(parks): number[6]` (share of original district traffic per road); `computeImpact(state): { co2Avoided, co2Percent, breakdown: {trees, parks, ev, solar}, pm25, tempC, oxygenTonnes }` with CO2 in tonnes/year

- [ ] **Step 1:** Run `git init -b main` and set the repo-local name `Nicholas1811` and the no-reply email.
- [ ] **Step 2: Write failing tests** (`near` = within 0.1; temperature and PM2.5 within 0.001)

```js
// start
near(i.co2Avoided, 0); near(i.pm25, 17); near(i.tempC, 32); near(i.oxygenTonnes, 0)
// 20,000 trees only
near(i.co2Avoided, 440); near(i.oxygenTonnes, 320); near(i.tempC, 30.5)
// one park: 620.5 traffic + 3.3 from its 150 trees
near(i.breakdown.parks, 623.8); near(i.tempC, 31.75)
// EVs only, then solar only
near(i.breakdown.ev, 5365.5); near(i.pm25, 14.5); near(i.breakdown.solar, 9600)
// everything at maximum
near(i.co2Avoided, 17002.1); near(i.co2Percent, 13.15); near(i.pm25, 13.425); near(i.tempC, 28.8)
// breakdown always sums to co2Avoided
// undo: toggling a park on then off deepEquals the earlier impact
// roadTraffic: none closed -> each 1/6; one closed -> 0 there, others sum to 1 - 0.4/6;
//   all closed -> six zeros, and computeImpact has only finite numbers
// sanitizeState({trees: 99999, evShare: -1, solarShare: NaN, parks: [true]})
//   deepEquals {trees: 20000, evShare: 0, solarShare: 0, parks: [true,false,false,false,false,false]}
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, module not found.
- [ ] **Step 4: Implement `src/model.js`** with the spec's values. Closures always act on each road's original 1/6 share, so order does not matter. EV savings apply to the traffic left after closures. The 5% tree effect on PM2.5 scales with the tree slider only.
- [ ] **Step 5:** Run `npm test`. Expected: PASS.
- [ ] **Step 6:** Commit `feat: add environmental impact model` (includes `docs/`).

### Task 2: Marina Bay scene and single-file build

**Files:** Create `build.mjs`, `src/index.html`, `src/style.css`, `src/main.js`, `src/scene/world.js`, `src/scene/landmarks.js`, `test/world.test.js`, `test/build.test.js`

**Interfaces:**
- `supportsWebGL(makeCanvas): boolean`
- `createWorld(container): { scene, camera, domElement, onFrame(fn: (dt) => void), setHaze(pm25), start() }`
- `addLandmarks(scene): { setSolar(share) }`

- [ ] **Step 1: Write failing tests:** `supportsWebGL` is false when `getContext` returns null and when it throws, and true when it returns an object. After a build, `index.html` contains `<canvas` or the scene container, and has no `<script src`, no `<link` and no remote `url(`.
- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement the build.** Bundle `src/main.js` minified with esbuild, then inline JS and CSS into `src/index.html`. Escape `</script` in the JS and insert with a replacer function, so `$` sequences survive. Add `.nojekyll`.
- [ ] **Step 4: Implement `world.js`.** Warm late-afternoon sun, soft shadows, sky gradient, reflective animated water, and fog that `setHaze` maps from 13.425 (clear) to 17 (hazy). Orbit limits keep the camera above ground and near the bay. Cap pixel ratio at 2, and lower it to 1 with shadows off when frames average over 40 ms for 2 seconds.
- [ ] **Step 5: Implement `landmarks.js`.** Every landmark listed in the spec, at approximate positions around the bay, plus varied CBD towers with lit-window textures drawn on canvas. `setSolar` reveals roof panels in proportion.
- [ ] **Step 6:** Without WebGL, show: "This simulation needs WebGL, which this browser has turned off or doesn't support. Try a recent version of Chrome, Edge, Firefox or Safari."
- [ ] **Step 7:** Run `npm test && npm run build`. Expected: PASS. In a browser, check that each landmark is recognisable and the console has no errors.
- [ ] **Step 8:** Commit `feat: add Marina Bay scene`.

### Task 3: Roads, parks, cars and trees

**Files:** Create `src/scene/streets.js`, `test/streets.test.js`; modify `src/main.js`, `src/scene/world.js`

**Interfaces:**
- Consumes: `roadTraffic`, `createWorld`
- `ROAD_NAMES: string[6]`: Bayfront Avenue, Raffles Avenue, Esplanade Drive, Fullerton Road, Marina Boulevard, Sheares Avenue
- `isClick(dx, dy): boolean` (true up to 5 px of movement); `clampDelta(seconds): number` (0 to 0.1); `carCounts(parks, total): number[6]`
- `addStreets(world, onToggleRoad: (index) => void): { update(state), highlight(index | null) }`

- [ ] **Step 1: Write failing tests**

```js
isClick(3, 3) === true;  isClick(20, 0) === false
clampDelta(30) === 0.1;  clampDelta(-1) === 0
carCounts(allOpen, 120)   // [20,20,20,20,20,20]
carCounts(allClosed, 120) // [0,0,0,0,0,0]
carCounts(oneClosed, 120) // 0 on the closed road, more than 20 on each open one
```

- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement `streets.js`.** Use instanced meshes for cars and trees. A closed road becomes lawn, path and trees. The EV share sets how many cars use the EV colour. Tree positions are fixed by a seed, so moving the slider adds or removes trees without reshuffling them.
- [ ] **Step 4:** Use `clampDelta` in the frame loop and `isClick` for road picking. Hover highlights a road.
- [ ] **Step 5:** Run `npm test && npm run build`. Expected: PASS. In a browser: clicking a road swaps it and clicking again restores it; dragging across a road only orbits.
- [ ] **Step 6:** Commit `feat: add streets, parks and trees`.

### Task 4: Controls and readouts

**Files:** Create `src/ui.js`, `test/ui.test.js`; modify `src/main.js`, `src/index.html`, `src/style.css`

**Interfaces:**
- Consumes: `State`, `computeImpact`, `ROAD_NAMES`
- `formatImpact(impact): { co2, co2Percent, pm25, temp, oxygen }` (strings); `createUI(root, { onChange(state), onHoverRoad(index | null) }): { render(state, impact) }`

- [ ] **Step 1: Write failing tests**

```js
// at start:   co2 "0 t", co2Percent "0.0%", pm25 "17.0 µg/m³", temp "32.0 °C", oxygen "0 t"
// at maximum: co2 "17,002 t", co2Percent "13.1%", pm25 "13.4 µg/m³", temp "28.8 °C", oxygen "334 t"
```

- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement the panel.** Three labelled sliders, six road toggle buttons with `aria-pressed`, Reset, and four readouts showing the change from the start, plus the CO2 breakdown per control. Below 760 px wide, the panel becomes a scrollable sheet at the bottom.
- [ ] **Step 4: Add "About these numbers"** with the assumptions, read from `ASSUMPTIONS`, and this copy: "These are rough estimates for an illustrative district, not measurements. Buildings produce most of the CO2 here, so solar and less traffic cut more carbon than trees do. Trees and parks do the most for heat. Haze is exaggerated so you can see air quality change; CO2 itself is invisible."
- [ ] **Step 5:** Run `npm test && npm run build`. Expected: PASS. In a browser: every control changes scene and numbers, Reset restores both, roads work by keyboard, and nothing overlaps or stretches at 1440x900 and 390x844.
- [ ] **Step 6:** Commit `feat: add controls and readouts`.

### Task 5: Publish to GitHub Pages

**Files:** Create `README.md` (what it is, live link, estimates note, how to build); commit the built `index.html` and `.nojekyll`

- [ ] **Step 1:** Run `npm test && npm run build`, then open `index.html` from disk. Expected: PASS, and the scene loads with no network requests.
- [ ] **Step 2:** Run `git log --format='%ae %ce' | sort -u`. Expected: only the no-reply address.
- [ ] **Step 3:** Commit `docs: add README and site build`. Run `gh repo create marina-bay-simulation --public --source=. --push`.
- [ ] **Step 4:** Enable Pages: `gh api -X POST repos/Nicholas1811/marina-bay-simulation/pages -f 'source[branch]=main' -f 'source[path]=/'`.
- [ ] **Step 5:** When the Pages build reports `built`, open the live URL. Expected: the scene loads, a road swap changes the numbers, and there are no console errors.
