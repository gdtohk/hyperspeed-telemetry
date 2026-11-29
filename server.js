const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// Pre-allocate 1MB incompressible random buffer so CPU is never a bottleneck
const CHUNK_SIZE = 1024 * 1024;
const RANDOM_CHUNK = crypto.randomBytes(CHUNK_SIZE);

const CF_COLO_MAP = {
  ATL: 'Atlanta, US', ORD: 'Chicago, US', LAX: 'Los Angeles, US', SJC: 'San Jose, US',
  DFW: 'Dallas, US', IAD: 'Ashburn, US', EWR: 'Newark, US', JFK: 'New York, US',
  SEA: 'Seattle, US', MIA: 'Miami, US', DEN: 'Denver, US', PHX: 'Phoenix, US',
  BOS: 'Boston, US', IAH: 'Houston, US', YYZ: 'Toronto, CA', YVR: 'Vancouver, CA',
  YUL: 'Montreal, CA', YWG: 'Winnipeg, CA',
  LHR: 'London, UK', FRA: 'Frankfurt, DE', AMS: 'Amsterdam, NL', CDG: 'Paris, FR',
  HEL: 'Helsinki, FI', ARN: 'Stockholm, SE', WAW: 'Warsaw, PL', MAD: 'Madrid, ES',
  MXP: 'Milan, IT', ZRH: 'Zurich, CH', VIE: 'Vienna, AT', DUB: 'Dublin, IE',
  HKG: 'Hong Kong', SIN: 'Singapore', NRT: 'Tokyo, JP', KIX: 'Osaka, JP',
  ICN: 'Seoul, KR', TPE: 'Taipei, TW', MFM: 'Macau', BKK: 'Bangkok, TH',
  KUL: 'Kuala Lumpur, MY', MNL: 'Manila, PH', SGN: 'Ho Chi Minh, VN',
  SYD: 'Sydney, AU', MEL: 'Melbourne, AU', AKL: 'Auckland, NZ',
  DXB: 'Dubai, AE', BOM: 'Mumbai, IN', DEL: 'New Delhi, IN', GRU: 'Sao Paulo, BR'
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (pathname.includes('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }

  // 1. Ping endpoint
  if (pathname.endsWith('/api/ping')) {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ ok: true, ts: Date.now() }));
  }

  // 2. Client & Server telemetry info
  if (pathname.endsWith('/api/info')) {
    const clientIp =
      req.headers['cf-connecting-ip'] ||
      (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'Unknown';
    const clientCountry = req.headers['cf-ipcountry'] || '';
    const cfRay = req.headers['cf-ray'] || '';
    const edgeCode = cfRay.includes('-') ? cfRay.split('-')[1] : 'DIRECT';
    const edgeCity = CF_COLO_MAP[edgeCode] || edgeCode;

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(
      JSON.stringify({
        clientIp,
        clientCountry,
        edgeCode,
        edgeLocation: edgeCode === 'DIRECT' ? 'Direct Connection' : `${edgeCity} (${edgeCode})`,
        serverName: 'Hetzner VPS · alloc-ea32c5',
        serverLocation: 'Helsinki, Finland',
        serverHost: req.headers.host || '3000-ea32c509a8a5.environment.sh',
        protocol: (req.headers['x-forwarded-proto'] || 'http').toUpperCase()
      })
    );
  }

  // 3. Download speed test endpoint
  if (pathname.endsWith('/api/download') && req.method === 'GET') {
    const kbParam = parseInt(url.searchParams.get('kb') || '0', 10);
    const mbParam = parseInt(url.searchParams.get('mb') || '0', 10);
    let totalBytes = 8 * CHUNK_SIZE;
    if (kbParam > 0) {
      totalBytes = Math.max(64 * 1024, Math.min(32 * CHUNK_SIZE, kbParam * 1024));
    } else if (mbParam > 0) {
      totalBytes = Math.max(CHUNK_SIZE, Math.min(32 * CHUNK_SIZE, mbParam * CHUNK_SIZE));
    }

    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': totalBytes,
      'Content-Encoding': 'identity',
      'X-Content-Type-Options': 'nosniff'
    });

    let sent = 0;
    function pushChunk() {
      let ok = true;
      while (sent < totalBytes && ok) {
        const remaining = totalBytes - sent;
        const buf = remaining >= CHUNK_SIZE ? RANDOM_CHUNK : RANDOM_CHUNK.subarray(0, remaining);
        sent += buf.length;
        ok = res.write(buf);
      }
      if (sent >= totalBytes) {
        res.end();
      } else {
        res.once('drain', pushChunk);
      }
    }

    req.on('close', () => {
      sent = totalBytes;
    });

    return pushChunk();
  }

  // 4. Upload speed test endpoint (counts exact received bytes)
  if (pathname.endsWith('/api/upload') && req.method === 'POST') {
    const startMs = Date.now();
    let received = 0;
    req.on('data', chunk => {
      received += chunk.length;
    });
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ received, serverMs: Date.now() - startMs }));
    });
    req.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(400);
        res.end();
      }
    });
    return;
  }

  // Static files
  let safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  if (safePath === '/' || safePath === '\\') safePath = '/index.html';
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('404 Not Found');
      }
      res.writeHead(500);
      return res.end('Server Error');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`HyperSpeed Telemetry v3.0 server running at http://0.0.0.0:${PORT}`);
});
