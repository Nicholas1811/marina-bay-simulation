import { addLandmarks } from './scene/landmarks.js';
import { createWorld, supportsWebGL } from './scene/world.js';

const container = document.getElementById('scene');

if (supportsWebGL(() => document.createElement('canvas'))) {
  const world = createWorld(container);
  addLandmarks(world);
  world.start();
} else {
  const message = document.createElement('p');
  message.className = 'unsupported';
  message.textContent =
    "This simulation needs WebGL, which this browser has turned off or doesn't support. Try a recent version of Chrome, Edge, Firefox or Safari.";
  container.replaceChildren(message);
}
