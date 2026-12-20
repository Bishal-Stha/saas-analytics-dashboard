import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');
const indexPath = path.join(distDir, 'index.html');
const assetsDir = path.join(distDir, 'assets');

if (!fs.existsSync(indexPath)) {
  throw new Error('Missing dist/index.html — run vite build first.');
}

const html = fs.readFileSync(indexPath, 'utf8');
if (!html.includes('id="root"')) {
  throw new Error('dist/index.html is missing #root mount point.');
}

const assets = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
const jsFiles = assets.filter((f) => f.endsWith('.js'));
const cssFiles = assets.filter((f) => f.endsWith('.css'));

if (jsFiles.length === 0 || cssFiles.length === 0) {
  throw new Error(`Expected built JS and CSS bundles, found JS=${jsFiles.length}, CSS=${cssFiles.length}.`);
}

console.log(`Frontend smoke check passed: ${jsFiles.length} JS bundle(s), ${cssFiles.length} CSS bundle(s).`);
