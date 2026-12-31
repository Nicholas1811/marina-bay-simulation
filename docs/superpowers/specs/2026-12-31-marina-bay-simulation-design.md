# Marina Bay environment simulation: design

Status: approved 2026-12-31

## Intent
Let someone play city planner in Marina Bay: change something ("replace this road
with a park", "plant more trees") and see how much better the environment gets.
Realistic and detailed to look at, simple to use.

Decided by the user: Singapore skyline setting; environmental theme; trees and
road-to-park choices; Marina Bay district scale; 3D; simple and good-looking.

Assumed, not confirmed: casual exploration, not a graded or cited piece of work.

## Goals
- The scene is recognisably Marina Bay at first glance.
- Every control causes a visible change in the scene and a change in the numbers.
- Usable without instructions.

## Non-goals
Whole-of-Singapore modelling, budgets or scoring, accounts, saving, phone-first
layout, exact building surveys, day/night switching.

## Anti-goals
- Looking like plain grey boxes.
- Implying trees make natural gas, or that trees alone cancel a city's emissions.
- Presenting estimates as measurements.

## Approaches considered
1. **3D orbitable scene (picked by the user).** Choices happen in the place itself.
   Looks like a polished model, not a photograph; needs a reasonably modern laptop.
2. Illustrated 2D skyline. Simplest, but roads and parks are barely visible.
3. Photo with effects. Realistic at first, but added parks would look pasted on.

## The scene
- Marina Bay Sands (three towers and SkyPark), ArtScience Museum, Supertrees,
  Flower Dome and Cloud Forest, Esplanade, Singapore Flyer, Merlion, CBD towers.
  Simplified shapes, approximate positions.
- Reflective animated water, warm late-afternoon light, soft shadows, lit windows.
- Six road segments with moving cars. Drag to orbit, scroll to zoom; the camera is
  limited so it cannot go underground or lose the bay.

## Controls
| Control | Range | Change in the scene |
|---|---|---|
| Extra trees | 0 to 20,000 | Trees fill in (one drawn tree stands for many) |
| Road to park | click any of 6 roads, click again to undo | Road becomes lawn, paths, trees |
| Electric vehicles | 0 to 100% | Share of cars drawn in the EV colour; less haze |
| Rooftop solar | 0 to 100% | Panels appear on roofs |

Plus a Reset button. Roads highlight on hover and are also listed as buttons in the
panel, so swaps work by keyboard.

## Readouts
CO2 avoided (tonnes/year, with % of district total and a per-control breakdown),
fine-particle air pollution (PM2.5), street temperature, oxygen from added trees.
Each shows its change from the starting state.

Haze follows PM2.5, not CO2, because CO2 is invisible. Haze is exaggerated so it can
be seen, and the page says so.

## Model
Starting assumptions for an illustrative district. All are rough estimates and live
in one file so they can be replaced with sourced figures.

- Tree: 22 kg CO2 absorbed/year; oxygen = CO2 x 32/44, about 16 kg/year.
- Each new park also adds 150 trees.
- Traffic: 150,000 vehicle-km/day, shared equally by the 6 roads.
- Closing a road removes 40% of its traffic; 60% moves to the remaining roads.
  If all 6 close, the remainder counts as leaving via roads outside the scene, and
  its emissions still count.
- Petrol car 0.17 kg CO2/km; EV 0.18 kWh/km at 0.40 kg CO2/kWh = 0.072 kg/km.
- Buildings: 300 GWh/year. Full solar: 24 GWh/year.
- PM2.5: 12 background + 5 from traffic, in ug/m3. The traffic part scales with
  traffic volume; a full EV fleet halves it, since tyre and brake dust remain.
  Trees remove up to 5% of the traffic part.
- Street temperature: 32 C, minus up to 1.5 C for trees, 0.25 C per park,
  and up to 0.2 C for EVs.

Consequence worth showing: buildings dominate CO2, so solar and traffic cuts beat
trees on carbon, while trees and parks win on heat. An "About these numbers" panel
says this and states that the figures are estimates.

## Constraints
- One HTML file that opens by double-click and works offline.
- Aim for smooth motion on a typical recent laptop; lower detail if frames drop.
- If WebGL is unavailable, show a plain message.

## Builder's calls
Three.js, bundled into the single file. Model kept separate from the scene and
unit-tested. Exact shapes, colours, typography and panel layout.

## Done when
- Model tests pass, including: zero change at start, all roads closed, all controls
  at maximum, undoing a swap returns to the earlier values.
- Checked in a real browser: landmarks recognisable, all controls work, no console
  errors, opens from disk with no network.

## Hosting (added at the user's request, 2026-12-31)
Hosted on GitHub Pages from a public repository, `Nicholas1811/marina-bay-simulation`,
at https://nicholas1811.github.io/marina-bay-simulation/. The same single file still
opens by double-click. Commits use GitHub's no-reply address, not a personal email.
