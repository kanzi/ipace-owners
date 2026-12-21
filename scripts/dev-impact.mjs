import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

// Only serve the two member pages and their static dependencies. Never write
// the simulated identity into Eleventy's output or enable it via a site flag.
const pages = new Set(['/member/account/', '/member/dashboard/']);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2'
};
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
  if (req.headers.host !== `127.0.0.1:${server.address().port}` || req.method !== 'GET') {
    return res.writeHead(403).end();
  }
  const path = req.url.split('?')[0];
  if (pages.has(path + '/')) return res.writeHead(302, {Location: path + '/'}).end();
  if (path === '/') return res.writeHead(302, {Location: '/member/dashboard/#h572'}).end();
  if (path === '/sample.csv') {
    return res.writeHead(200, {'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="sample.csv"'}).end([
      '1000000000001,01/02/2025,08:00,01/02/2025,10:00,Start,Stop',
      '1000000000002,01/02/2025,15:00,01/02/2025,16:50,Stop,Start',
      '1000000000003,02/02/2025,09:00,02/02/2025,09:30,Start,Stop'
    ].join('\n'));
  }
  let file = '_site' + path;
  if (pages.has(path)) file += 'index.html';
  else if (path === '/assets/js/identity.js') file = 'scripts/dev-impact-browser.js';
  else if (path !== '/favicon.png' && !/^\/assets\/(?:[\w-]+\/)*[\w.-]+\.(?:css|js|json|png|svg|webp|jpg|woff2)$/.test(path)) {
    return res.writeHead(404).end('Local preview only. Go back to the calculator.');
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {'Content-Type': types[extname(file)]}).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(Number(process.env.IMPACT_PORT || 8090), '127.0.0.1', () => {
  console.log('Local H572 calculator http://127.0.0.1:' + server.address().port + '/member/dashboard/#h572');
});
