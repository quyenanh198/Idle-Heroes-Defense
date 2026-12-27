// npm run build: output both dist/site/ (for Cloudflare Assets) and dist/cong-co-tich.html (single file).
import { readFile, writeFile, mkdir, readdir, copyFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import esbuild from 'esbuild';

const root = resolve(new URL('..', import.meta.url).pathname);
const p = (rel) => resolve(root, rel);

const result = await esbuild.build({
  entryPoints: [p('js/main.js')],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  write: false,
});

const bundleJs = result.outputFiles[0].text;
const indexHtml = await readFile(p('index.html'), 'utf8');
const styleCss = await readFile(p('style.css'), 'utf8');
const iconSvg = await readFile(p('icon.svg'), 'utf8');
const artFiles = (await readdir(p('art'))).filter((f) => f.endsWith('.webp')).sort();
const animDir = p('art/anim');
const animFiles = (await readdir(animDir).catch(() => [])).filter((f) => f.endsWith('.webp')).sort();

// 1. Static directory build: dist/site/
const siteDir = p('dist/site');
await rm(siteDir, { recursive: true, force: true });
await mkdir(resolve(siteDir, 'art/anim'), { recursive: true });

await writeFile(resolve(siteDir, 'app.js'), bundleJs);
await writeFile(resolve(siteDir, 'style.css'), styleCss);
await writeFile(resolve(siteDir, 'icon.svg'), iconSvg);
await copyFile(p('manifest.webmanifest'), resolve(siteDir, 'manifest.webmanifest'));
await copyFile(p('sw.js'), resolve(siteDir, 'sw.js'));
await writeFile(
  resolve(siteDir, 'index.html'),
  indexHtml.replace('./js/main.js', './app.js'),
);
for (const file of artFiles) {
  await copyFile(p(`art/${file}`), resolve(siteDir, `art/${file}`));
}
for (const file of animFiles) {
  await copyFile(resolve(animDir, file), resolve(siteDir, `art/anim/${file}`));
}

// 2. Single-file offline build: dist/cong-co-tich.html
const iconB64 = Buffer.from(iconSvg).toString('base64');
/** @type {Record<string, string>} */
const pics = {};
for (const file of artFiles) {
  pics[file.slice(0, -5)] = `data:image/webp;base64,${(await readFile(p(`art/${file}`))).toString('base64')}`;
}
for (const file of animFiles) {
  pics[`anim/${file.slice(0, -5)}`] = `data:image/webp;base64,${(await readFile(resolve(animDir, file))).toString('base64')}`;
}

const singleHtml = indexHtml
  .replace('<link rel="manifest" href="./manifest.webmanifest">\n', '')
  .replace('<link rel="stylesheet" href="./style.css">', () => `<style>\n${styleCss}</style>`)
  .replace('href="./icon.svg"', () => `href="data:image/svg+xml;base64,${iconB64}"`)
  .replace(
    '<script type="module" src="./js/main.js"></script>',
    () =>
      `<script>globalThis.ART = ${JSON.stringify(pics)};</script>\n<script type="module">\n${bundleJs.replace(/<\/script/gi, '<\\/script')}</script>`,
  );

await mkdir(p('dist'), { recursive: true });
await writeFile(p('dist/cong-co-tich.html'), singleHtml);

console.log(`dist/site/app.js, ${(bundleJs.length / 1024).toFixed(1)} KB`);
console.log(`dist/cong-co-tich.html, ${(singleHtml.length / 1024).toFixed(0)} KB`);
