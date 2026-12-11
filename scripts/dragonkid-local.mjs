import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = await fs.realpath(fileURLToPath(new URL('../dist/', import.meta.url)));
const host = '127.0.0.1';
const firstPort = 5194;
const marker = 'langcore-dragonkid-local';
const reviewPath = '/?char=dragonkid&validate=1';
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
};
function inside(file) {
  const relative = path.relative(root, file);
  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}
function launch(port) {
  const url = 'http://' + host + ':' + port + reviewPath;
  console.log(url);
  if (!process.argv.includes('--no-open')) {
    const installs = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
      .filter(Boolean);
    const browser = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']
      .flatMap((application) => installs.map((directory) => path.join(directory, application)))
      .find((file) => existsSync(file));
    const fallback = () => {
      const opener = spawn('powershell.exe', ['-NoProfile', '-NonInteractive',
        '-Command', `Start-Process -FilePath '${url}' -ErrorAction Stop`], {
        stdio: 'inherit', windowsHide: true,
      });
      opener.on('error', (error) => console.error(error.message));
      opener.on('exit', (code) => {
        if (code !== 0) console.error('Open the preview address printed above in Chrome or Edge.');
      });
    };
    if (!browser) {
      fallback();
      return;
    }
    const opener = spawn(browser, ['--new-window', url], { detached: true, stdio: 'ignore' });
    opener.on('error', fallback);
    opener.unref();
  }
}

await fs.access(path.join(root, 'characters', 'dragonkid', 'rig.json'));
const server = http.createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const url = new URL(request.url, 'http://' + host);
    if (url.pathname === '/__dragonkid_health') {
      response.end(marker);
      return;
    }
    if (url.pathname === '/' && !url.searchParams.has('char')) {
      response.writeHead(302, { Location: reviewPath }).end();
      return;
    }
    const requested = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!inside(requested)) {
      response.writeHead(403).end();
      return;
    }
    const file = await fs.realpath(requested);
    if (!inside(file)) {
      response.writeHead(403).end();
      return;
    }
    const stat = await fs.stat(file);
    if (!stat.isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
      'Content-Length': stat.size, 'X-Content-Type-Options': 'nosniff'});
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    if (!response.headersSent) response.writeHead(404).end();
    else response.destroy();
  }
});
async function listen(port) {
  await new Promise((resolve, reject) => {
    function failed(error) { server.off('listening', started); reject(error); }
    function started() { server.off('error', failed); resolve(); }
    server.once('error', failed);
    server.once('listening', started);
    server.listen(port, host);
  });
}
let active = false;
for (let port = firstPort; port < firstPort + 6; port++) {
  try {
    await listen(port);
    launch(port);
    active = true;
    break;
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    try {
      const existing = await fetch('http://' + host + ':' + port + '/__dragonkid_health',
        { signal: AbortSignal.timeout(500) });
      if (await existing.text() === marker) {
        launch(port);
        active = true;
        break;
      }
    } catch { /* A different app owns this port. */ }
  }
}
if (!active) throw new Error('No local preview port is available.');
