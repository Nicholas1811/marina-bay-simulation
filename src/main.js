import { computeImpact, initialState } from './model.js';
import { addLandmarks } from './scene/landmarks.js';
import { addStreets } from './scene/streets.js';
import { createWorld, supportsWebGL } from './scene/world.js';
import { createUI } from './ui.js';

const container = document.getElementById('scene');

if (supportsWebGL(() => document.createElement('canvas'))) {
  const world = createWorld(container);
  const landmarks = addLandmarks(world);
  const streets = addStreets(world, toggleRoad, landmarks.buildings);
  const ui = createUI(document.getElementById('ui'), {
    onChange: apply,
    onHoverRoad: streets.highlight,
    onReset() {
      apply(initialState());
      world.resetView();
    },
  });
  let state;

  function apply(next) {
    state = next;
    streets.update(state);
    landmarks.setSolar(state.solarShare);
    const impact = computeImpact(state);
    world.setHaze(impact.pm25);
    ui.render(state, impact);
  }
  function toggleRoad(index) {
    apply({ ...state, parks: state.parks.map((isPark, i) => (i === index ? !isPark : isPark)) });
  }

  // Keep the bay in the space the panel leaves free: beside it, or between it
  // and the readouts on phones.
  const narrow = window.matchMedia('(max-width: 760px)');
  const fitScene = () => {
    if (narrow.matches) world.setInset(0, ui.panel.offsetHeight - ui.readouts.offsetHeight);
    else world.setInset(ui.panel.offsetWidth + 16, 0);
  };
  narrow.addEventListener('change', fitScene);
  new ResizeObserver(fitScene).observe(ui.panel);

  apply(initialState());
  world.start();
} else {
  const message = document.createElement('p');
  message.className = 'unsupported';
  message.textContent =
    "This simulation needs WebGL, which this browser has turned off or doesn't support. Try a recent version of Chrome, Edge, Firefox or Safari.";
  container.replaceChildren(message);
}
