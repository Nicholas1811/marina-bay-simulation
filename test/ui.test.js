import test from 'node:test';
import assert from 'node:assert/strict';
import { computeImpact, initialState } from '../src/model.js';
import { formatImpact } from '../src/ui.js';

test('readouts at the start', () => {
  const { co2, co2Percent, pm25, temp, oxygen } = formatImpact(computeImpact(initialState()));
  assert.deepEqual({ co2, co2Percent, pm25, temp, oxygen }, {
    co2: '0 t', co2Percent: '0.0%', pm25: '17.0 µg/m³', temp: '32.0 °C', oxygen: '0 t',
  });
});

test('readouts with everything at maximum', () => {
  const impact = computeImpact({ trees: 20000, evShare: 1, solarShare: 1, parks: Array(6).fill(true) });
  const { co2, co2Percent, pm25, temp, oxygen } = formatImpact(impact);
  assert.deepEqual({ co2, co2Percent, pm25, temp, oxygen }, {
    co2: '17,002 t', co2Percent: '13.1%', pm25: '13.4 µg/m³', temp: '28.8 °C', oxygen: '334 t',
  });
});

test('changes from the start are written out, including no change', () => {
  assert.equal(formatImpact(computeImpact(initialState())).tempChange, 'No change yet');
  assert.equal(formatImpact(computeImpact({ ...initialState(), trees: 20000 })).tempChange, '1.5 °C cooler');
  assert.equal(formatImpact(computeImpact({ ...initialState(), evShare: 1 })).pm25Change, '2.5 lower');
});
