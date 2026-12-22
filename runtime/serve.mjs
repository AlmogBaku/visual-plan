#!/usr/bin/env node
// Serves a packed page on this machine and takes the response the person sends from it.
// Needs only node. For a URL on another machine (a tailnet, a tunnel), use a sharing skill instead.
//
//   node serve.mjs <plan.html>   serve the page's folder on 127.0.0.1; prints the URL. Run it in the background.
//   node serve.mjs wait <port>   block until the person sends a response; print it and exit. Run it again at once.
//   node serve.mjs stop <port>   stop the server.
//
// The page calls GET _respond to learn that it can send, and POST _respond to send.
// The server stops by itself an hour after the last request, so a closed tab does not leave it running.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_BYTES = 256 * 1024; // a response is text: far above any real one, and it bounds what reaches the agent
const IDLE_MS = 60 * 60 * 1000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const tokenFile = (port) => path.join(os.tmpdir(), `visual-plan-${port}.token`);
const die = (msg) => { console.error(msg); process.exit(2); };

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'wait' || cmd === 'stop') control(cmd, arg);
else if (cmd && fs.existsSync(cmd)) serve(path.resolve(cmd));
else die('usage: serve.mjs <plan.html> | wait <port> | stop <port>');

function control(action, port) {
  let token;
  try { token = fs.readFileSync(tokenFile(port), 'utf8'); } catch { die(`no server on port ${port}`); }
  const req = http.request({ host: '127.0.0.1', port, path: `/_${action}`, method: 'POST', headers: { 'X-Token': token } }, (res) => {
    let body = '';
    res.setEncoding('utf8').on('data', (d) => { body += d; }).on('end', () => {
      if (res.statusCode !== 200) die(`the server answered ${res.statusCode}`);
      if (body) console.log(body);
    });
  });
  req.on('error', () => die(`no server on port ${port}`));
  req.end();
}

function serve(file) {
  const root = path.dirname(file);
  const token = crypto.randomBytes(16).toString('hex');
  const responses = []; // sent by the person, not yet read by a waiter
  const waiters = new Set();
  let origin = '';
  let idle;
  const touch = () => { clearTimeout(idle); idle = setTimeout(() => { if (waiters.size) touch(); else quit(); }, IDLE_MS); };
  const quit = () => { fs.rmSync(tokenFile(server.address().port), { force: true }); process.exit(0); };
  const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const flush = () => {
    if (!responses.length || !waiters.size) return;
    const body = responses.splice(0).join('\n\n');
    for (const res of waiters) { res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8' }); res.end(body); }
    waiters.clear();
  };

  const server = http.createServer((req, res) => {
    touch();
    const url = new URL(req.url, origin);
    const name = url.pathname.split('/').pop();
    // Only this page, at the address it is served on, may talk to the server: another site open in the
    // person's browser, under any name that resolves here, must not put text in front of the agent.
    if (req.headers.host !== origin.slice('http://'.length)) return json(res, 403, {});

    if (name === '_wait' || name === '_stop') {
      if (req.method !== 'POST' || req.headers['x-token'] !== token) return json(res, 403, {});
      if (name === '_stop') { res.end(); return quit(); }
      waiters.add(res);
      res.on('close', () => waiters.delete(res));
      return flush();
    }
    if (name === '_respond' && req.method === 'GET') return json(res, 200, { listening: waiters.size > 0 });
    if (name === '_respond' && req.method === 'POST') {
      if (req.headers.origin !== origin) return json(res, 403, {});
      const chunks = []; let size = 0;
      req.on('data', (d) => { size += d.length; if (size <= MAX_BYTES) chunks.push(d); });
      req.on('end', () => {
        if (!size || size > MAX_BYTES) return json(res, 413, {});
        const listening = waiters.size > 0; // read before the hand-over: a waiter takes the response and leaves
        responses.push(Buffer.concat(chunks).toString('utf8'));
        flush();
        json(res, 200, { ok: true, listening });
      });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, {});

    const target = path.join(root, decodeURIComponent(url.pathname));
    if (target !== root && !target.startsWith(root + path.sep)) return json(res, 403, {});
    fs.stat(target, (err, stat) => {
      if (err || !stat.isFile()) return json(res, 404, {});
      // no-store, so a page packed again is the page the person gets; Last-Modified, so the open page sees it
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(target)] || 'application/octet-stream', 'Content-Length': stat.size, 'Last-Modified': stat.mtime.toUTCString(), 'Cache-Control': 'no-store' });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(target).pipe(res);
    });
  });

  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    origin = `http://127.0.0.1:${port}`;
    fs.writeFileSync(tokenFile(port), token, { mode: 0o600 });
    touch();
    console.log(`${origin}/${encodeURIComponent(path.basename(file))}`);
    console.log(`responses: node ${process.argv[1]} wait ${port}`);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, quit);
}
