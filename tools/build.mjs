// npm run build: the whole game in one file, dist/cong-co-tich.html, to open or send anywhere.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
const at = (p) => new URL(`../${p}`, import.meta.url), read = (p) => readFile(at(p), 'utf8'), order = ['data', 'sim', 'art', 'scene', 'sound', 'main']; let js = '';
for (const id of order) {
  const names = []; let s = await read(`js/${id}.js`);
  s = s.replace(/^import \* as (\w+) from '\.\/(\w+)\.js';$/gm, 'const $1 = M.$2;').replace(/^import \{([^}]+)\} from '\.\/(\w+)\.js';$/gm, 'const {$1} = M.$2;');
  s = s.replace(/^export (const|function|let) /gm, '$1 '); const src = await read(`js/${id}.js`); for (const m of src.matchAll(/^export function (\w+)/gm)) names.push(m[1]);
  for (const m of src.matchAll(/^export const (.+)$/gm)) { let depth = 0, quote = '', word = ''; const t = m[1]; let want = true; for (let i = 0; i < t.length; i++) { const c = t[i]; if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; } if (`'"\``.includes(c)) { quote = c; continue; } if ('([{'.includes(c)) depth++; if (')]}'.includes(c)) depth--; if (!depth && want && /\w/.test(c)) { word += c; continue; } if (word) { names.push(word); word = ''; want = false; } if (!depth && c === ',') want = true; if (!depth && c === ';') break; } }
  if (/(^|;)\s*(import|export) [\w{*]/m.test(s)) throw new Error(`${id}: an import or export was not understood`); js += `M.${id} = ${id === 'main' ? 'await (async () =>' : '(() =>'} {\n${s}\nreturn { ${[...new Set(names)].join(', ')} };\n})();\n`;
}
const icon = Buffer.from(await read('icon.svg')).toString('base64');
const pics = {}; for (const f of await readdir(at('art/'))) if (f.endsWith('.webp')) pics[f.slice(0, -5)] = `data:image/webp;base64,${(await readFile(at(`art/${f}`))).toString('base64')}`;
const css = await read('style.css'), out = (await read('index.html')).replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${css}</style>`).replace('href="icon.svg"', () => `href="data:image/svg+xml;base64,${icon}"`).replace('<script type="module" src="js/main.js"></script>', () => `<script>globalThis.ART = ${JSON.stringify(pics)};</script>\n<script type="module">\nconst M = {};\n${js.replace(/<\/script/g, '<\\/script')}</script>`);
await mkdir(at('dist/'), { recursive: true }); await writeFile(at('dist/cong-co-tich.html'), out); console.log(`dist/cong-co-tich.html, ${(out.length / 1024).toFixed(0)} KB`);
