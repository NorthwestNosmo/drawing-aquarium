// Drawing Aquarium — self-hosted server. Zero dependencies: just `node server.js`.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = Number(process.env.PORT) || 8080;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || ''; // off unless set: protects deletes on /admin and Start over
// The address the big screen tells people to visit; by default the one the screen itself was opened with.
const PUBLIC_URL = (process.env.PUBLIC_URL || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
const MAX_UPLOAD = 8 * 1024 * 1024;

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data'); // drawings + settings
const FISH_DIR = path.join(DATA, 'fish');
const DB_FILE = path.join(DATA, 'fish.json');

fs.mkdirSync(FISH_DIR, { recursive: true });
let fish = [];
try { fish = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { fish = []; }
const saveDb = () => fs.writeFileSync(DB_FILE, JSON.stringify(fish, null, 2));

// Which scene the live screens show ('ocean' or 'country'); switched from the upload page.
const STATE_FILE = path.join(DATA, 'state.json');
const SCENES = ['ocean', 'country'];
let scene = 'ocean';
try { const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')).scene; if (SCENES.includes(s)) scene = s; } catch {}
const LAND = ['cow', 'sheep', 'pig', 'horse', 'prince', 'princess', 'animal']; // countryside; the rest live in the ocean
const TYPES = ['fish', 'turtle', 'crab', 'seahorse', 'jelly', 'cow', 'sheep', 'pig', 'horse', 'prince', 'princess', 'animal'];
// later sheet designs of a kind (see Creatures.DESIGNS); a drawing without one uses the kind's first design
const DESIGNS = { horse2: 'horse', prince2: 'prince', princess2: 'princess', jelly2: 'jelly', cow2: 'cow', sheep2: 'sheep', pig2: 'pig', turtle2: 'turtle', crab2: 'crab', seahorse2: 'seahorse' };

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg',
};

// ---- Server-Sent Events: push new / deleted fish to every open aquarium ----
const clients = new Set();
function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}
// "Version" of the page code: changes whenever a file in public/ is edited, so open
// aquarium screens (e.g. a projector left running) reload themselves and never run stale code.
function codeVersion() {
  let v = 0;
  for (const f of fs.readdirSync(PUBLIC)) {
    try { v = (v * 31 + fs.statSync(path.join(PUBLIC, f)).mtimeMs) % 1e15; } catch {}
  }
  return String(Math.round(v));
}
setInterval(() => {
  const msg = `event: version\ndata: ${JSON.stringify(codeVersion())}\n\n`;
  for (const res of clients) res.write(msg);
}, 10000);

function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

function serveFile(res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': file.startsWith(FISH_DIR) ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    fs.createReadStream(file).pipe(res);
  });
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a.address);
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const isAdmin = (req, url) =>
  !ADMIN_TOKEN || req.headers['x-admin-token'] === ADMIN_TOKEN || url.searchParams.get('token') === ADMIN_TOKEN;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  try {
    // Pages
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return serveFile(res, path.join(PUBLIC, 'index.html'));
    if (req.method === 'GET' && p === '/aquarium') return serveFile(res, path.join(PUBLIC, 'aquarium.html')); // + sound
    if (req.method === 'GET' && p === '/screen') return serveFile(res, path.join(PUBLIC, 'screen.html'));     // the scene itself
    if (req.method === 'GET' && p === '/upload') return serveFile(res, path.join(PUBLIC, 'upload.html'));
    if (req.method === 'GET' && p === '/admin') return serveFile(res, path.join(PUBLIC, 'admin.html'));
    if (req.method === 'GET' && p === '/template') return serveFile(res, path.join(PUBLIC, 'template.html'));

    // Live updates
    if (req.method === 'GET' && p === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache',
        Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
      });
      res.write('retry: 3000\n\n');
      res.write(`event: version\ndata: ${JSON.stringify(codeVersion())}\n\n`);
      res.write(`event: scene\ndata: ${JSON.stringify(scene)}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }

    // API
    if (p === '/api/fish' && req.method === 'GET') return sendJson(res, 200, fish);
    if (p === '/api/info' && req.method === 'GET') return sendJson(res, 200, { lan: lanAddresses(), port: PORT, protected: !!ADMIN_TOKEN, publicUrl: PUBLIC_URL });
    if (p === '/api/scene' && req.method === 'GET') return sendJson(res, 200, { scene });
    if (p === '/api/scene' && req.method === 'POST') {
      const s = JSON.parse((await readBody(req, 1000)).toString() || '{}').scene;
      if (!SCENES.includes(s)) return sendJson(res, 400, { error: 'Unknown scene' });
      scene = s;
      fs.writeFileSync(STATE_FILE, JSON.stringify({ scene }));
      broadcast('scene', scene);
      return sendJson(res, 200, { scene });
    }

    if (p === '/api/fish' && req.method === 'POST') {
      const body = await readBody(req, MAX_UPLOAD);
      if (body.length < 8 || !body.subarray(0, 8).equals(PNG_SIG)) return sendJson(res, 400, { error: 'Expected a PNG image' });
      const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
      fs.writeFileSync(path.join(FISH_DIR, id + '.png'), body);
      const name = (url.searchParams.get('name') || '').slice(0, 40).replace(/[<>]/g, '');
      const type = TYPES.includes(url.searchParams.get('type')) ? url.searchParams.get('type') : 'fish';
      const design = url.searchParams.get('design');
      const item = { id, name, type, ...(DESIGNS[design] === type ? { design } : {}), src: `/fish/${id}.png`, created: Date.now() };
      fish.push(item);
      saveDb();
      broadcast('fish', item);
      return sendJson(res, 201, item);
    }

    const del = p.match(/^\/api\/fish\/([a-z0-9]+)$/);
    if (del && req.method === 'DELETE') {
      if (!isAdmin(req, url)) return sendJson(res, 403, { error: 'Bad admin token' });
      const idx = fish.findIndex((f) => f.id === del[1]);
      if (idx < 0) return sendJson(res, 404, { error: 'Not found' });
      const [gone] = fish.splice(idx, 1);
      saveDb();
      fs.rm(path.join(FISH_DIR, gone.id + '.png'), { force: true }, () => {});
      broadcast('remove', { id: gone.id });
      return sendJson(res, 200, { ok: true });
    }

    // Start over: remove every drawing from one scene ({ scene: 'ocean' | 'country' }) or from both ('all')
    if (p === '/api/clear' && req.method === 'POST') {
      if (!isAdmin(req, url)) return sendJson(res, 403, { error: 'Bad admin token' });
      let which = 'all';
      try { which = JSON.parse((await readBody(req, 1024)).toString() || '{}').scene || 'all'; } catch {}
      if (!['ocean', 'country', 'all'].includes(which)) return sendJson(res, 400, { error: 'Unknown scene' });
      const hit = (f) => which === 'all' || (which === 'country') === LAND.includes(f.type);
      const gone = fish.filter(hit);
      fish = fish.filter((f) => !hit(f));
      saveDb();
      for (const f of gone) { fs.rm(path.join(FISH_DIR, f.id + '.png'), { force: true }, () => {}); broadcast('remove', { id: f.id }); }
      return sendJson(res, 200, { removed: gone.length });
    }

    // Static
    if (req.method === 'GET' && p.startsWith('/fish/')) {
      const f = path.basename(p);
      if (!/^[a-z0-9]+\.png$/.test(f)) { res.writeHead(404); return res.end(); }
      return serveFile(res, path.join(FISH_DIR, f));
    }
    if (req.method === 'GET') {
      const file = path.normalize(path.join(PUBLIC, decodeURIComponent(p)));
      if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
      return serveFile(res, file);
    }

    res.writeHead(405); res.end();
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJson(res, e.message === 'too large' ? 413 : 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`\n  Drawing Aquarium running on port ${PORT}\n`);
  for (const host of ['localhost', ...lanAddresses()]) {
    console.log(`  http://${host}:${PORT}/aquarium   <- show this on the projector`);
    console.log(`  http://${host}:${PORT}/upload     <- open on a phone to add drawings\n`);
  }
  if (!ADMIN_TOKEN) console.log('  (Tip: set ADMIN_TOKEN env var to password-protect deletes on /admin)\n');
});
