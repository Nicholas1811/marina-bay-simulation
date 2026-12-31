import test from 'node:test';
import assert from 'node:assert/strict';
import { createSlowFrameWatcher, supportsWebGL } from '../src/scene/world.js';

const canvasReturning = (getContext) => () => ({ getContext });

test('WebGL is unsupported when no context is returned', () => {
  assert.equal(supportsWebGL(canvasReturning(() => null)), false);
});

test('WebGL is unsupported when asking for a context throws', () => {
  assert.equal(supportsWebGL(canvasReturning(() => { throw new Error('blocked'); })), false);
});

test('WebGL is supported when a context is returned', () => {
  assert.equal(supportsWebGL(canvasReturning(() => ({}))), true);
});

const feed = (watcher, seconds, times) => Array.from({ length: times }, () => watcher(seconds)).some(Boolean);

test('two seconds of slow frames ask for lower detail', () => {
  assert.equal(feed(createSlowFrameWatcher(), 0.05, 45), true);
});

test('smooth frames and one long pause do not ask for lower detail', () => {
  const watcher = createSlowFrameWatcher();
  assert.equal(feed(watcher, 0.016, 300), false);
  assert.equal(watcher(30), false);
  assert.equal(feed(watcher, 0.016, 300), false);
});
