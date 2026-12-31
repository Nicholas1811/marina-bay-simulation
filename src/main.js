import { computeImpact, initialState } from './model.js';
import { addLandmarks } from './scene/landmarks.js';
import { addStreets } from './scene/streets.js';
import { createWorld, supportsWebGL } from './scene/world.js';

const container = document.getElementById('scene');

if (supportsWebGL(() => document.createElement('canvas'))) {
  const world = createWorld(container);
  const landmarks = addLandmarks(world);
  const streets = addStreets(world, toggleRoad, landmarks.buildings);
  let state;

  function apply(next) {
    state = next;
    streets.update(state);
    landmarks.setSolar(state.solarShare);
    world.setHaze(computeImpact(state).pm25);
  }
  function toggleRoad(index) {
    apply({ ...state, parks: state.parks.map((isPark, i) => (i === index ? !isPark : isPark)) });
  }

  apply(initialState());
  world.start();
} else {
  const message = document.createElement('p');
  message.className = 'unsupported';
  message.textContent =
    "This simulation needs WebGL, which this browser has turned off or doesn't support. Try a recent version of Chrome, Edge, Firefox or Safari.";
  container.replaceChildren(message);
}
