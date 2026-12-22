// Bundles the picker into one HTML string, then bundles the server with that string inside it.
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const ui = await build({
  entryPoints: ['ui/picker.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  write: false,
});

const css = await readFile('ui/picker.css', 'utf8');
const script = ui.outputFiles[0].text.replaceAll('</script', '<\\/script');
// Function replacements keep `$&` and similar sequences in the bundle literal.
const html = (await readFile('ui/picker.html', 'utf8'))
  .replace('/*STYLE*/', () => css)
  .replace('/*SCRIPT*/', () => script);

await build({
  entryPoints: ['src/server.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  outfile: 'dist/server.cjs',
  define: { __PICKER_HTML__: JSON.stringify(html) },
});
