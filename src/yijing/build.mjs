import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const read = (name) => fs.readFileSync(path.join(here, name), 'utf8');

const css = ['01-base.css', '02-board.css', '03-panel.css', '04-responsive.css']
  .map(read)
  .join('\n');
const body = read('body.html')
  .replace('/*__ENGINE__*/', () => read('engine.js').replace(/^\/\* =+[\s\S]*?=+ \*\/\n/, ''))
  .replace('/*__UI__*/', () => read('ui.js').trim());

const html = read('page.html')
  .replace('/*__CSS__*/', () => css)
  .replace('<!--__BODY__-->', () => body);

const target = path.join(root, 'pages', '弈境.html');
fs.writeFileSync(target, html, 'utf8');
console.log(`Built ${path.relative(root, target)} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
