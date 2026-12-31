import test from 'node:test';
import assert from 'node:assert/strict';
import { ROAD_NAMES, carCounts, createClickTracker, isClick } from '../src/scene/streets.js';
import { clampDelta } from '../src/scene/world.js';
import { planTrees } from '../src/scene/planting.js';
import { distanceToRoads, isLand } from '../src/scene/layout.js';

const open = Array(6).fill(false);
const closed = Array(6).fill(true);

test('a small movement is a click and a drag is not', () => {
  assert.equal(isClick(3, 3), true);
  assert.equal(isClick(20, 0), false);
});

test('a drag that returns to its start is not a click', () => {
  const tracker = createClickTracker();
  tracker.press(100, 100);
  tracker.move(250, 100);
  tracker.move(100, 100);
  assert.equal(tracker.release(100, 100), false);
});

test('a steady press is a click, and only once', () => {
  const tracker = createClickTracker();
  tracker.press(100, 100);
  tracker.move(102, 101);
  assert.equal(tracker.release(102, 101), true);
  assert.equal(tracker.release(102, 101), false);
});

test('time steps are limited after the tab was in the background', () => {
  assert.equal(clampDelta(30), 0.1);
  assert.equal(clampDelta(-1), 0);
  assert.equal(clampDelta(0.016), 0.016);
});

test('cars follow the traffic model', () => {
  assert.deepEqual(carCounts(open, 120), [20, 20, 20, 20, 20, 20]);
  assert.deepEqual(carCounts(closed, 120), [0, 0, 0, 0, 0, 0]);
  const one = carCounts(open.map((_, i) => i === 2), 120);
  assert.equal(one[2], 0);
  one.forEach((count, i) => i === 2 || assert.ok(count > 20));
});

test('all six roads are named', () => assert.equal(new Set(ROAD_NAMES).size, 6));

test('trees are planted on land and off the roads, in the same places every time', () => {
  const { existing, extra } = planTrees();
  assert.equal(extra.length, 2000);
  for (const tree of [...existing, ...extra]) {
    assert.ok(isLand(tree.x, tree.z), `tree at ${tree.x},${tree.z} is in the water`);
    assert.ok(distanceToRoads(tree.x, tree.z) > 1.6, `tree at ${tree.x},${tree.z} is on a road`);
  }
  assert.deepEqual(planTrees().extra, extra);
});
