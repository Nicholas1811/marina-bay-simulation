import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, ROAD_LINES, distanceToRoads, isLand } from '../src/scene/layout.js';

test('the bay is water and its shores are land', () => {
  assert.equal(isLand(0, 0), false);
  assert.equal(isLand(33, 5), true); // Marina Bay Sands
  assert.equal(isLand(-45, 5), true); // CBD
  assert.equal(isLand(-9, -43), true); // Esplanade
});

test('there are six roads', () => assert.equal(ROAD_LINES.length, 6));

test('buildings stand on land and clear of the roads', () => {
  assert.ok(BUILDINGS.length > 150);
  for (const b of BUILDINGS) {
    assert.ok(isLand(b.x, b.z), `building at ${b.x},${b.z} is in the water`);
    assert.ok(distanceToRoads(b.x, b.z) > Math.min(b.w, b.d) / 2 + 1.4, `building at ${b.x},${b.z} is on a road`);
  }
});
