import { build } from 'esbuild'; import fs from 'fs';
const dev = process.argv.includes('--dev');
const common = { bundle: true, format: 'iife', target: 'es2022', loader: { '.jpg': 'dataurl', '.json': 'json', '.css': 'text' }, minify: !dev, legalComments: 'none' };
const F = (p, f, w) => `@font-face{font-family:'${f}';font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(`node_modules/@fontsource/${p}-latin-${w}-normal.woff2`).toString('base64')}) format('woff2')}`;
const css = [700, 800, 900].map(w => F('saira-extra-condensed/files/saira-extra-condensed', 'Saira Extra Condensed', w)).join('') + [400, 500, 600].map(w => F('saira-condensed/files/saira-condensed', 'Saira Condensed', w)).join('') + fs.readFileSync('src/ui/style.css', 'utf8');
fs.mkdirSync('dist', { recursive: true });
for (const e of (process.argv.find(a => a.startsWith('--entry='))?.slice(8) ?? 'src/main.ts').split(',')) {
  const r = await build({ ...common, entryPoints: [e], write: false }); const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  const html = fs.readFileSync(e.includes('main') ? 'index.src.html' : 'tools/view.html', 'utf8').replace('/*JS*/', () => js).replace('/*CSS*/', () => css);
  const out = e.includes('main') ? 'dist/index.html' : 'dist/' + e.split('/').pop().replace('.ts', '.html'); fs.writeFileSync(out, html); console.log(out, (html.length / 1e6).toFixed(2) + ' MB');
}
