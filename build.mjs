import { build } from 'esbuild'; import { readFileSync as r, writeFileSync, mkdirSync, existsSync } from 'node:fs'; import { gzipSync } from 'node:zlib';
const o = await build({ entryPoints: ['src/main.js'], bundle: true, write: false, format: 'iife', target: 'es2021', loader: { '.json': 'json' }, logLevel: 'warning', legalComments: 'none', minify: !process.argv.includes('--dev') });
if (o.warnings.length) process.exit(1);
const b64 = f => r(f).toString('base64'), gz = f => gzipSync(r(f), { level: 9 }).toString('base64');
const still = existsSync('src/still.webp') ? `src="data:image/webp;base64,${b64('src/still.webp')}"` : '';
const html = r('src/index.html', 'utf8').replace('__ARCHIVO__', () => b64('src/archivo.woff2')).replace('__MARTIAN__', () => b64('src/martian.woff2')).replace('__ZH__', () => b64('src/zh.woff2')).replace('__STILL__', () => still).replace('__JS__', () => o.outputFiles[0].text.replace('__PARTS__', () => gz('src/parts.bin')).replaceAll('</script', '<\\/script'));
mkdirSync('dist', { recursive: true }); writeFileSync('dist/index.html', html); console.log((html.length / 1024).toFixed(0) + ' KB');
