import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('the build is one self-contained page', () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: root });
  const html = readFileSync(`${root}/index.html`, 'utf8');
  assert.match(html, /<div id="scene"/);
  assert.doesNotMatch(html, /<script[^>]*\ssrc=/);
  assert.doesNotMatch(html, /<link[^>]*\shref=[\"'](?!data:)/);
  assert.doesNotMatch(html, /url\(\s*['"]?https?:/);
  assert.match(html, /Copyright © .*three\.js authors/);
  assert.match(html, /Permission is hereby granted/);
  assert.equal(html.match(/<\/script/g).length, 1, 'bundled code must not close the script tag early');
});
