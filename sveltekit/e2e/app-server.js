// Serveur statique qui imite celui de l'appli Android (Capacitor) : il sert
// build-app/ à la racine du site, et renvoie index.html pour tout chemin qui
// n'est pas un fichier (le routeur de l'appli prend le relais), comme le
// serveur local de Capacitor.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const root = resolve('build-app');
const port = Number(process.argv[2] ?? 4181);
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2'
};

createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let file = join(root, path);
  const isFile = file.startsWith(root) && existsSync(file) && statSync(file).isFile();
  if (!isFile) {
    // un fichier introuvable (image, script…) reste une erreur 404
    if (extname(path)) {
      res.writeHead(404);
      res.end();
      return;
    }
    file = join(root, 'index.html');
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(port);
