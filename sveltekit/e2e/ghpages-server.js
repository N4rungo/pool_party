// Serveur statique qui imite GitHub Pages pour les tests de la PWA : il sert
// build/ sous /pool_party/ (fichier, puis .html, puis dossier/index.html),
// sinon la page 404.html du site, avec le code 404, comme GitHub Pages. `vite preview` rend les pages à la volée, ce que GitHub Pages
// ne fait pas : le service worker doit être testé dans les conditions réelles.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const root = resolve('build');
const port = Number(process.argv[2] ?? 4180);
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json'
};

createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (url.startsWith('/pool_party')) {
    const path = url.slice('/pool_party'.length) || '/';
    for (const candidate of [path, `${path}.html`, join(path, 'index.html')]) {
      const file = join(root, candidate);
      if (file.startsWith(root) && existsSync(file) && statSync(file).isFile()) {
        res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
        createReadStream(file).pipe(res);
        return;
      }
    }
  }
  res.writeHead(404, { 'content-type': 'text/html' });
  const notFound = join(root, '404.html');
  if (existsSync(notFound)) createReadStream(notFound).pipe(res);
  else res.end('<h1>404</h1>');
}).listen(port);
