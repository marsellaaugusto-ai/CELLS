// Builds Cells as a single HTML page for claude.ai: everything inline, nothing to load.
// Usage: npm run build:artifact  →  dist-artifact/cells.html
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

execSync('npx vite build --mode artifact', { stdio: 'inherit' });
const dir = 'dist-artifact';
const html = readFileSync(join(dir, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g)].map((m) => m[1]);
const styles = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g)].map((m) => m[1]);
if (scripts.length !== 1) throw new Error(`Expected one script, got ${scripts.length}: the build was split`);

const js = readFileSync(join(dir, scripts[0]), 'utf8').replace(/<\/script/gi, '<\\/script')
  // Libraries spell U+FFFD literally inside strings; publishing refuses it raw, the escape means the same.
  .replace(/\uFFFD/g, '\\uFFFD');
const css = styles.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
const icon = 'data:image/svg+xml,' + encodeURIComponent(readFileSync('public/favicon.svg', 'utf8'));
// A whole document with its doctype: without it the page renders in quirks mode, where KaTeX
// (the equations in the Ecuación panel) refuses to draw.
const page = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cells</title>
<link rel="icon" href="${icon}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script type="module">${js}</script>
</body>
</html>
`;
writeFileSync(join(dir, 'cells.html'), page);
console.log(`dist-artifact/cells.html: ${(page.length / 1024 / 1024).toFixed(2)} MB`);
