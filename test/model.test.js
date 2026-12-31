import test from 'node:test';
import assert from 'node:assert/strict';
import { computeImpact, initialState, roadTraffic, sanitizeState } from '../src/model.js';

const near = (actual, expected, tolerance = 0.1) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);
const exact = (actual, expected) => near(actual, expected, 0.001);
const sum = (values) => values.reduce((a, b) => a + b, 0);
const closed = (...indexes) => [0, 1, 2, 3, 4, 5].map((i) => indexes.includes(i));
const ALL = closed(0, 1, 2, 3, 4, 5);
const impactOf = (changes) => computeImpact({ ...initialState(), ...changes });

test('the starting state changes nothing', () => {
  const i = impactOf({});
  near(i.co2Avoided, 0);
  exact(i.pm25, 17);
  exact(i.tempC, 32);
  near(i.oxygenTonnes, 0);
});

test('20,000 trees absorb CO2, release oxygen and cool the street', () => {
  const i = impactOf({ trees: 20000 });
  near(i.co2Avoided, 440);
  near(i.oxygenTonnes, 320);
  exact(i.tempC, 30.5);
});

test('one park cuts traffic and adds its own trees', () => {
  const i = impactOf({ parks: closed(2) });
  near(i.breakdown.parks, 623.8);
  exact(i.tempC, 31.75);
});

test('a full electric fleet halves traffic particles', () => {
  const i = impactOf({ evShare: 1 });
  near(i.breakdown.ev, 5365.5);
  exact(i.pm25, 14.5);
});

test('full rooftop solar replaces grid electricity', () => {
  near(impactOf({ solarShare: 1 }).breakdown.solar, 9600);
});

test('everything at maximum', () => {
  const i = impactOf({ trees: 20000, evShare: 1, solarShare: 1, parks: ALL });
  near(i.co2Avoided, 17002.1);
  near(i.co2Percent, 13.15);
  exact(i.pm25, 13.425);
  exact(i.tempC, 28.8);
});

test('the breakdown sums to the total', () => {
  const i = impactOf({ trees: 7000, evShare: 0.4, solarShare: 0.3, parks: closed(0, 4) });
  near(sum(Object.values(i.breakdown)), i.co2Avoided, 1e-6);
});

test('undoing a road swap restores the earlier impact', () => {
  const before = { ...initialState(), trees: 3000, evShare: 0.5 };
  const toggle = (s, i) => ({ ...s, parks: s.parks.map((p, n) => (n === i ? !p : p)) });
  assert.notDeepEqual(computeImpact(toggle(before, 1)), computeImpact(before));
  assert.deepEqual(computeImpact(toggle(toggle(before, 1), 1)), computeImpact(before));
});

test('traffic is shared equally while every road is open', () => {
  for (const share of roadTraffic(closed())) near(share, 1 / 6, 1e-9);
});

test('closing a road moves 60% of its traffic to the others', () => {
  const shares = roadTraffic(closed(3));
  assert.equal(shares[3], 0);
  near(sum(shares), 1 - 0.4 / 6, 1e-9);
});

test('closing every road leaves no traffic and only finite numbers', () => {
  assert.deepEqual(roadTraffic(ALL), [0, 0, 0, 0, 0, 0]);
  const { breakdown, ...totals } = impactOf({ parks: ALL });
  for (const value of [...Object.values(totals), ...Object.values(breakdown)]) {
    assert.ok(Number.isFinite(value));
  }
});

test('out-of-range and broken values are made safe', () => {
  assert.deepEqual(
    sanitizeState({ trees: 99999, evShare: -1, solarShare: NaN, parks: [true] }),
    { trees: 20000, evShare: 0, solarShare: 0, parks: [true, false, false, false, false, false] },
  );
});
