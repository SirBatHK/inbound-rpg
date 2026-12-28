import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { RoomManager, type PeerSocket } from './roomManager';
import type { ClientMsg, ServerMsg } from '../src/net/protocol';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 8080);

function readProjectId(): string {
  if (process.env.GOOGLE_CLOUD_PROJECT) return process.env.GOOGLE_CLOUD_PROJECT;
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-applet-config.json'), 'utf8')) as { projectId?: string };
    if (cfg.projectId) return cfg.projectId;
  } catch {}
  return 'reflecting-indexer-gvg3r';
}

const projectId = readProjectId();
if (!getApps().length) {
  initializeApp({ projectId });
}
const adminAuth = getAuth();

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.map': 'application/json',
};

const manager = new RoomManager();

const VALID_CLASSES = new Set(['swordsman', 'elementalist', 'cleric', 'necromancer', 'chef', 'merchant', 'starknight']);
interface ServerTowerRecord {
  id: string;
  heroName: string;
  classId: string;
  heroLevel: number;
  hellLevel: number;
  clearMs: number;
  partySize: number;
  clearedAt: number;
}
const towerRecords = new Map<string, ServerTowerRecord>();

function sanitizeServerTowerRecord(raw: unknown): ServerTowerRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(r.id) ? r.id : `tw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const heroName = typeof r.heroName === 'string' ? r.heroName.trim().slice(0, 24) : '';
  const classId = typeof r.classId === 'string' && VALID_CLASSES.has(r.classId) ? r.classId : '';
  const heroLevel = Math.round(Number(r.heroLevel));
  const hellLevel = Math.round(Number(r.hellLevel));
  const clearMs = Math.round(Number(r.clearMs));
  const partySize = Math.round(Number(r.partySize));
  const clearedAt = Math.round(Number(r.clearedAt)) || Date.now();
  if (!heroName || !classId) return null;
  if (!Number.isFinite(heroLevel) || heroLevel < 1 || heroLevel > 1_000_000) return null;
  if (!Number.isFinite(hellLevel) || hellLevel < 10 || hellLevel > 100_000 || hellLevel % 10 !== 0) return null;
  if (!Number.isFinite(clearMs) || clearMs < 1000 || clearMs > 86_400_000) return null;
  if (!Number.isFinite(partySize) || partySize < 1 || partySize > 20) return null;
  return { id, heroName, classId, heroLevel, hellLevel, clearMs, partySize, clearedAt };
}

function sortedServerTowerRecords(): ServerTowerRecord[] {
  return [...towerRecords.values()]
    .sort((a, b) => (b.hellLevel !== a.hellLevel ? b.hellLevel - a.hellLevel : a.clearMs - b.clearMs))
    .slice(0, 150);
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: manager.rooms.size, towerRecords: towerRecords.size }));
    return;
  }

  if (urlPath === '/api/tower-records') {
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ records: sortedServerTowerRecords() }));
      return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 4096) req.destroy();
      });
      req.on('end', () => {
        try {
          const rec = sanitizeServerTowerRecord(JSON.parse(body));
          if (!rec) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Invalid tower record' }));
            return;
          }
          towerRecords.set(rec.id, rec);
          if (towerRecords.size > 240) {
            const keep = new Set(sortedServerTowerRecords().map((x) => x.id));
            for (const k of towerRecords.keys()) if (!keep.has(k)) towerRecords.delete(k);
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, record: rec }));
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Bad JSON' }));
        }
      });
      return;
    }
    res.writeHead(405);
    res.end('Method Not Allowed');
    return;
  }

  let rel = decodeURIComponent(urlPath);
  if (rel === '/') rel = '/index.html';
  const safePath = path.normalize(path.join(DIST, rel));
  if (!safePath.startsWith(DIST)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const serveFile = (filePath: string) => {
    const ext = path.extname(filePath).toLowerCase();
    const isHashedAsset = filePath.includes(`${path.sep}assets${path.sep}`);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    fs.createReadStream(filePath).pipe(res);
  };

  fs.stat(safePath, (err, st) => {
    if (!err && st.isFile()) {
      serveFile(safePath);
      return;
    }
    const indexHtml = path.join(DIST, 'index.html');
    if (fs.existsSync(indexHtml)) {
      serveFile(indexHtml);
    } else {
      res.writeHead(404);
      res.end('Not found (run npm run build first)');
    }
  });
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });

server.on('upgrade', (req, socket, head) => {
  const urlPath = (req.url || '').split('?')[0];
  if (urlPath !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

function sendJson(ws: WebSocket, msg: ServerMsg): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

wss.on('connection', (ws) => {
  let peer: PeerSocket | null = null;
  let alive = true;

  ws.on('pong', () => { alive = true; });

  ws.on('message', async (raw) => {
    let msg: ClientMsg;
    try {
      msg = JSON.parse(raw.toString()) as ClientMsg;
    } catch {
      sendJson(ws, { t: 'error', code: 'BAD_JSON', message: 'Invalid JSON payload.' });
      return;
    }

    if (msg.t === 'auth') {
      try {
        const decoded = await adminAuth.verifyIdToken(msg.token);
        const displayName = (decoded.name || decoded.email?.split('@')[0] || 'Traveler').slice(0, 32);
        peer = {
          uid: decoded.uid,
          displayName,
          send: (m) => sendJson(ws, m),
        };
        sendJson(ws, { t: 'authed', uid: peer.uid, displayName: peer.displayName });
      } catch {
        sendJson(ws, { t: 'error', code: 'UNAUTHENTICATED', message: 'Google sign-in token invalid or expired.' });
        ws.close(4001, 'Unauthenticated');
      }
      return;
    }

    if (!peer) {
      sendJson(ws, { t: 'error', code: 'AUTH_REQUIRED', message: 'Please sign in with Google first.' });
      return;
    }

    manager.handleMessage(peer, msg);
  });

  ws.on('close', () => {
    if (peer) manager.leaveRoom(peer.uid);
  });

  const keepalive = setInterval(() => {
    if (!alive) { ws.terminate(); return; }
    alive = false;
    if (ws.readyState === WebSocket.OPEN) ws.ping();
  }, 25000);

  ws.on('close', () => clearInterval(keepalive));
});

// 15Hz room state broadcast loop
setInterval(() => manager.tick(), 66);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Pencil Forest server listening on http://0.0.0.0:${PORT} (project=${projectId})`);
});
