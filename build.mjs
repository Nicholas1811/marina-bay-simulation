// Bundles the page into one index.html that works from disk and on GitHub Pages.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const { outputFiles } = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  legalComments: 'none',
  write: false,
});
const js = outputFiles[0].text.replaceAll('</script', '<\\/script');
const css = await readFile('src/style.css', 'utf8');
const license = await readFile('node_modules/three/LICENSE', 'utf8');
const template = await readFile('src/index.html', 'utf8');

// Replacer functions keep "$" sequences in the code from being interpreted.
const html = template
  .replace('<!-- inline:license -->', () => `<!--\nThis page includes three.js.\n\n${license.trim()}\n-->`)
  .replace('/* inline:css */', () => css)
  .replace('/* inline:js */', () => js);
await writeFile('index.html', html);
await writeFile('.nojekyll', '');
console.log(`index.html: ${Math.round(html.length / 1024)} KB`);
