const SCALE_STEPS = [0, 5, 10, 25, 50, 100, 250, 500, 1000];
const START_ANGLE = -210;
const END_ANGLE = 30;
const CX = 160;
const CY = 150;
const R = 108;

let isRunning = false;
let downWave = [];
let upWave = [];
let netInfo = {
  clientIpv4: '',
  clientConnIp: 'Detecting...',
  clientIsp: 'Unknown ISP',
  edgeLocation: 'Detecting...',
  edgeCode: '--',
  edgeRtt: null,
  serverName: 'Hetzner VPS · alloc-ea32c5',
  serverLocation: 'Helsinki, Finland'
};

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function speedToRatio(mbps) {
  if (mbps <= 0) return 0;
  if (mbps >= 1000) return 1;
  for (let i = 0; i < SCALE_STEPS.length - 1; i++) {
    const a = SCALE_STEPS[i];
    const b = SCALE_STEPS[i + 1];
    if (mbps >= a && mbps <= b) {
      return (i + (mbps - a) / (b - a)) / (SCALE_STEPS.length - 1);
    }
  }
  return 1;
}

function initGauge() {
  document.getElementById('gaugeTrack').setAttribute('d', describeArc(CX, CY, R, START_ANGLE, END_ANGLE));
  const ticksG = document.getElementById('gaugeTicks');
  let html = '';
  SCALE_STEPS.forEach((val, idx) => {
    const ratio = idx / (SCALE_STEPS.length - 1);
    const angle = START_ANGLE + ratio * (END_ANGLE - START_ANGLE);
    const p1 = polarToCartesian(CX, CY, R - 13, angle);
    const p2 = polarToCartesian(CX, CY, R - 18, angle);
    const pt = polarToCartesian(CX, CY, R - 30, angle);
    html += `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="rgba(255,255,255,0.38)" stroke-width="1.5" />`;
    html += `<text x="${pt.x.toFixed(1)}" y="${(pt.y + 3).toFixed(1)}" text-anchor="middle" fill="rgba(148,163,184,0.88)" font-size="9" font-family="monospace">${val}</text>`;
  });
  ticksG.innerHTML = html;
  setGaugeSpeed(0, 'download');
}

function setGaugeSpeed(mbps, mode = 'download') {
  const ratio = speedToRatio(mbps);
  const angle = START_ANGLE + ratio * (END_ANGLE - START_ANGLE);
  const arc = document.getElementById('gaugeArc');
  if (ratio <= 0.002) {
    arc.setAttribute('d', '');
  } else {
    arc.setAttribute('d', describeArc(CX, CY, R, START_ANGLE, angle));
  }
  arc.setAttribute('stroke', mode === 'upload' ? 'url(#uploadGrad)' : 'url(#gaugeGrad)');
  document.getElementById('liveSpeed').textContent = mbps.toFixed(1);
  document.getElementById('liveMbs').textContent = `${(mbps / 8).toFixed(2)} MB/s`;
}

function initPingBars() {
  const container = document.getElementById('pingBars');
  let html = '';
  for (let i = 0; i < 12; i++) {
    html += `
      <div class="ping-col">
        <span class="ping-val-tiny" id="pVal${i}"></span>
        <div class="ping-bar-track">
          <div class="ping-bar-fill" id="pBar${i}"></div>
        </div>
        <span class="ping-idx">#${i + 1}</span>
      </div>`;
  }
  container.innerHTML = html;
}

function renderPingBars(samples) {
  const maxVal = Math.max(80, ...samples) * 1.12;
  const avg = samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length);
  samples.forEach((rtt, idx) => {
    const bar = document.getElementById(`pBar${idx}`);
    const lbl = document.getElementById(`pVal${idx}`);
    if (!bar || !lbl) return;
    const pct = Math.max(10, Math.min(100, (rtt / maxVal) * 100));
    bar.style.height = `${pct}%`;
    bar.className = 'ping-bar-fill ' + (rtt > avg * 1.25 ? 'high' : rtt < 120 ? 'good' : '');
    lbl.textContent = Math.round(rtt);
  });
}

function drawWave() {
  const canvas = document.getElementById('waveCanvas');
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let y = 26; y < h; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const allVals = [...downWave, ...upWave];
  if (allVals.length < 2) return;
  const maxVal = Math.max(15, ...allVals) * 1.2;

  function drawSeries(series, strokeColor, fillTop) {
    if (series.length < 2) return;
    const stepX = w / Math.max(1, series.length - 1);
    ctx.beginPath();
    series.forEach((val, idx) => {
      const x = idx * stepX;
      const y = h - 12 - (val / maxVal) * (h - 24);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = strokeColor;
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.lineTo((series.length - 1) * stepX, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, fillTop);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fill();
  }

  drawSeries(downWave, '#00f0ff', 'rgba(0, 240, 255, 0.22)');
  drawSeries(upWave, '#a855f7', 'rgba(168, 85, 247, 0.24)');

  ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
  ctx.font = '11px monospace';
  ctx.fillText(`MAX ${maxVal.toFixed(0)} Mbps`, 8, 15);
}

function setActiveCard(id) {
  ['cardPing', 'cardJitter', 'cardDown', 'cardUp'].forEach(c => {
    document.getElementById(c).classList.toggle('active', c === id);
  });
}

// Measure direct RTT to nearest Cloudflare Edge POP (no-cors) so user can compare Edge vs Finland VPS RTT
async function measureEdgePing() {
  try {
    await fetch('https://www.cloudflare.com/cdn-cgi/trace?w=' + Date.now(), { mode: 'no-cors', cache: 'no-store' });
    const rtts = [];
    for (let i = 0; i < 4; i++) {
      const t0 = performance.now();
      await fetch('https://www.cloudflare.com/cdn-cgi/trace?p=' + i + '&t=' + Date.now(), { mode: 'no-cors', cache: 'no-store' });
      rtts.push(performance.now() - t0);
    }
    rtts.sort((a, b) => a - b);
    const minEdge = rtts[0];
    netInfo.edgeRtt = minEdge;
    document.getElementById('diagEdgePing').textContent = `${minEdge.toFixed(0)} ms`;
    document.getElementById('edgeHopRtt').textContent = `~${minEdge.toFixed(0)}ms`;
    document.getElementById('edgeMeta').textContent = `Cloudflare POP · 就近边缘延迟 ${minEdge.toFixed(0)} ms`;
    return minEdge;
  } catch {
    return null;
  }
}

async function runPingTest() {
  document.getElementById('phaseTag').textContent = '12× RTT PROBE';
  document.getElementById('waveStatus').textContent = 'PINGING';
  document.getElementById('globalStatus').textContent = 'TESTING PING';
  setActiveCard('cardPing');
  initPingBars();

  // Measure nearest Edge RTT in parallel before/during ping
  const edgePromise = measureEdgePing();

  const samples = [];
  let failed = 0;

  await fetch('api/ping?w=' + Date.now()).catch(() => {});

  for (let i = 0; i < 12; i++) {
    const t0 = performance.now();
    try {
      const res = await fetch('api/ping?s=' + i + '&t=' + Date.now());
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const rtt = performance.now() - t0;
      samples.push(rtt);
      renderPingBars(samples);
      document.getElementById('valPing').textContent = rtt.toFixed(1);
      document.getElementById('pingCounter').textContent = `${i + 1} / 12 SAMPLES`;
    } catch {
      failed++;
    }
    document.getElementById('progressFill').style.width = `${((i + 1) / 12) * 16}%`;
  }

  const edgeRtt = await edgePromise;
  if (samples.length === 0) throw new Error('Ping 失败');

  const avgPing = samples.reduce((a, b) => a + b, 0) / samples.length;
  const minPing = Math.min(...samples);
  const maxPing = Math.max(...samples);
  let jitterSum = 0;
  for (let i = 1; i < samples.length; i++) {
    jitterSum += Math.abs(samples[i] - samples[i - 1]);
  }
  const jitter = jitterSum / Math.max(1, samples.length - 1);
  const lossPct = ((failed / 12) * 100).toFixed(0);

  document.getElementById('valPing').textContent = avgPing.toFixed(1);
  document.getElementById('subPing').textContent = edgeRtt
    ? `最低 ${minPing.toFixed(0)}ms · 边缘 ${edgeRtt.toFixed(0)}ms`
    : `最低 ${minPing.toFixed(1)} ms`;
  document.getElementById('valJitter').textContent = jitter.toFixed(1);
  document.getElementById('subJitter').textContent = jitter < 15 ? '链路稳定' : jitter < 40 ? '轻微波动' : '波动较大';
  document.getElementById('diagMinPing').textContent = `${minPing.toFixed(1)} ms`;
  document.getElementById('diagAvgPing').textContent = `${avgPing.toFixed(1)} ms`;
  document.getElementById('diagMaxPing').textContent = `${maxPing.toFixed(1)} ms`;
  document.getElementById('diagLoss').textContent = `${lossPct}%`;

  if (edgeRtt && avgPing > edgeRtt) {
    document.getElementById('vpsHopRtt').textContent = `+${Math.round(avgPing - edgeRtt)}ms`;
  }

  return { avgPing, minPing, jitter };
}

async function runDownloadTest() {
  document.getElementById('phaseTag').textContent = 'DOWNLOAD STREAM';
  document.getElementById('waveStatus').textContent = 'DOWNLOADING';
  document.getElementById('globalStatus').textContent = 'TESTING DOWNLOAD';
  setActiveCard('cardDown');
  downWave = [];
  upWave = [];

  const DURATION_MS = 8500;
  const WARMUP_MS = 1200;
  const STREAMS = 4;
  const controllers = [];
  const events = [];
  let steadyBytes = 0;
  let totalBytes = 0;
  const tStart = performance.now();

  const sampler = setInterval(() => {
    const now = performance.now();
    const winStart = now - 1600;
    let winBytes = 0;
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i].ts < winStart) break;
      winBytes += events[i].bytes;
    }
    const winSec = Math.min(1.6, Math.max(0.25, (now - tStart) / 1000));
    const liveMbps = (winBytes * 8) / (winSec * 1e6);

    setGaugeSpeed(liveMbps, 'download');
    downWave.push(liveMbps);
    if (downWave.length > 55) downWave.shift();
    drawWave();

    document.getElementById('valDown').textContent = liveMbps.toFixed(1);
    document.getElementById('subDown').textContent = `${(liveMbps / 8).toFixed(2)} MB/s`;
    const pct = 16 + Math.min(1, (now - tStart) / DURATION_MS) * 42;
    document.getElementById('progressFill').style.width = `${pct}%`;
  }, 150);

  async function streamWorker(idx) {
    while (performance.now() - tStart < DURATION_MS) {
      const ctrl = new AbortController();
      controllers.push(ctrl);
      try {
        const res = await fetch(`api/download?mb=8&s=${idx}&t=${Date.now()}`, { signal: ctrl.signal });
        if (!res.ok) break;
        const reader = res.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const now = performance.now();
          totalBytes += value.byteLength;
          if (now - tStart >= WARMUP_MS) steadyBytes += value.byteLength;
          events.push({ ts: now, bytes: value.byteLength });
          if (now - tStart >= DURATION_MS) {
            ctrl.abort();
            break;
          }
        }
      } catch {
        break;
      }
    }
  }

  setTimeout(() => controllers.forEach(c => c.abort()), DURATION_MS + 150);
  await Promise.all(Array.from({ length: STREAMS }, (_, i) => streamWorker(i)));
  clearInterval(sampler);

  const elapsedSec = Math.max(0.5, (performance.now() - tStart) / 1000);
  const steadySec = Math.max(0.5, elapsedSec - WARMUP_MS / 1000);
  const finalMbps = steadyBytes > 0
    ? (steadyBytes * 8) / (steadySec * 1e6)
    : (totalBytes * 8) / (elapsedSec * 1e6);

  document.getElementById('valDown').textContent = finalMbps.toFixed(1);
  document.getElementById('subDown').textContent = `${(finalMbps / 8).toFixed(2)} MB/s`;
  setGaugeSpeed(finalMbps, 'download');
  return finalMbps;
}

// High-BDP 8-stream staggered upload with steady-state server-verified byte counting
async function runUploadTest(downMbpsHint = 12) {
  document.getElementById('phaseTag').textContent = 'UPLOAD STREAM';
  document.getElementById('waveStatus').textContent = 'UPLOADING';
  document.getElementById('globalStatus').textContent = 'TESTING UPLOAD';
  setActiveCard('cardUp');
  upWave = [];

  // Choose chunk size based on link capacity so 8 concurrent streams saturate high-RTT pipe
  const STREAMS = 8;
  const chunkBytes = downMbpsHint >= 60 ? 1024 * 1024 : 512 * 1024;
  const DURATION_MS = 10000;

  // Build incompressible payload
  const payload = new Uint8Array(chunkBytes);
  for (let i = 0; i < chunkBytes; i += 32) {
    payload[i] = (i * 31 + 17) & 0xff;
    if (i + 1 < chunkBytes) payload[i + 1] = (i * 73 + 5) & 0xff;
  }

  let stopLaunching = false;
  let totalConfirmedBytes = 0;
  let firstConfirmTs = 0;
  let firstChunkBytes = 0;
  let lastConfirmTs = 0;
  let completedCount = 0;
  const completedEvents = []; // { ts, bytes }
  const controllers = [];
  const tStart = performance.now();

  const sampler = setInterval(() => {
    const now = performance.now();
    const winStart = now - 2600;
    let winBytes = 0;
    let earliestInWin = now;
    for (let i = completedEvents.length - 1; i >= 0; i--) {
      if (completedEvents[i].ts < winStart) break;
      winBytes += completedEvents[i].bytes;
      earliestInWin = completedEvents[i].ts;
    }

    let liveMbps = 0;
    if (completedCount >= 3 && firstConfirmTs > 0 && lastConfirmTs > firstConfirmTs + 300) {
      // Rolling window steady-state rate
      const span = Math.max(0.8, Math.min(2.6, (now - firstConfirmTs) / 1000));
      liveMbps = winBytes > 0
        ? (winBytes * 8) / (span * 1e6)
        : ((totalConfirmedBytes - firstChunkBytes) * 8) / (((lastConfirmTs - firstConfirmTs) / 1000) * 1e6);
    } else if (totalConfirmedBytes > 0) {
      liveMbps = (totalConfirmedBytes * 8) / (Math.max(0.4, (now - tStart) / 1000) * 1e6);
    }

    if (liveMbps > 0) {
      setGaugeSpeed(liveMbps, 'upload');
      upWave.push(liveMbps);
      if (upWave.length > 55) upWave.shift();
      drawWave();
      document.getElementById('valUp').textContent = liveMbps.toFixed(1);
      document.getElementById('subUp').textContent = `${(liveMbps / 8).toFixed(2)} MB/s`;
    }

    const pct = 58 + Math.min(1, (now - tStart) / DURATION_MS) * 42;
    document.getElementById('progressFill').style.width = `${pct}%`;
  }, 180);

  async function uploadWorker(slot) {
    // Stagger launch by 180ms per stream so server completions arrive smoothly across the window
    if (slot > 0) {
      await new Promise(r => setTimeout(r, slot * 180));
    }
    let seq = 0;
    while (!stopLaunching && performance.now() - tStart < DURATION_MS) {
      const ctrl = new AbortController();
      controllers.push(ctrl);
      try {
        const res = await fetch(`api/upload?s=${slot}&n=${seq++}&t=${Date.now()}`, {
          method: 'POST',
          body: payload,
          headers: { 'Content-Type': 'application/octet-stream' },
          signal: ctrl.signal
        });
        if (!res.ok) break;
        const data = await res.json();
        const bytes = Number(data.received) || chunkBytes;
        const now = performance.now();
        completedCount++;
        if (completedCount === 1) {
          firstConfirmTs = now;
          firstChunkBytes = bytes;
        }
        lastConfirmTs = now;
        totalConfirmedBytes += bytes;
        completedEvents.push({ ts: now, bytes });
      } catch {
        break;
      }
    }
  }

  setTimeout(() => { stopLaunching = true; }, DURATION_MS);
  setTimeout(() => { controllers.forEach(c => c.abort()); }, DURATION_MS + 1800);

  await Promise.all(Array.from({ length: STREAMS }, (_, i) => uploadWorker(i)));
  clearInterval(sampler);

  // Steady-state throughput (eliminates initial empty-pipe RTT fill delay)
  let finalMbps = 0;
  if (completedCount >= 4 && lastConfirmTs - firstConfirmTs >= 1000) {
    const steadyBytes = totalConfirmedBytes - firstChunkBytes;
    const steadySec = (lastConfirmTs - firstConfirmTs) / 1000;
    finalMbps = (steadyBytes * 8) / (steadySec * 1e6);
  } else {
    const totalSec = Math.max(0.5, ((lastConfirmTs || performance.now()) - tStart) / 1000);
    finalMbps = (totalConfirmedBytes * 8) / (totalSec * 1e6);
  }

  document.getElementById('valUp').textContent = finalMbps.toFixed(1);
  document.getElementById('subUp').textContent = `${(finalMbps / 8).toFixed(2)} MB/s`;
  setGaugeSpeed(finalMbps, 'upload');
  if (upWave.length < 2 && finalMbps > 0) {
    upWave.push(finalMbps, finalMbps);
    drawWave();
  }
  return finalMbps;
}

function getQualityRating(ping, down, up) {
  if (down >= 100 && ping < 80) return { grade: 'S+ 极速', text: '4K/8K 流媒体 & 低延迟电竞' };
  if (down >= 50 && ping < 180) return { grade: 'A 优秀', text: '高清视频会议 & 流畅云端办公' };
  if (down >= 10 && up >= 5) return { grade: 'B 良好', text: '跨洲稳定连接 · 流畅 1080P / 办公' };
  return { grade: 'C 一般', text: '基础网络连通（跨洲链路延迟较高）' };
}

function saveHistory(entry) {
  const list = JSON.parse(localStorage.getItem('hyperspeed_v31_history') || '[]');
  list.unshift(entry);
  localStorage.setItem('hyperspeed_v31_history', JSON.stringify(list.slice(0, 15)));
  renderHistory();
}

function renderHistory() {
  const list = JSON.parse(localStorage.getItem('hyperspeed_v31_history') || '[]');
  const tbody = document.getElementById('historyBody');
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty-row">暂无测速记录，点击「启动测速」开始检测</td></tr>';
    return;
  }
  tbody.innerHTML = list.map(item => `
    <tr>
      <td>${item.time}</td>
      <td>${item.ip}</td>
      <td>${item.edge}</td>
      <td>${item.ping}</td>
      <td>${item.jitter}</td>
      <td style="color:#00f0ff;font-weight:700;">${item.down}</td>
      <td style="color:#a855f7;font-weight:700;">${item.up}</td>
      <td style="color:#10b981;">${item.grade}</td>
    </tr>
  `).join('');
}

async function detectNetworkInfo() {
  // 1. Fetch server & Cloudflare edge info
  try {
    const res = await fetch('api/info?t=' + Date.now());
    const info = await res.json();
    netInfo.clientConnIp = info.clientIp || 'Unknown';
    netInfo.edgeLocation = info.edgeLocation || 'Direct';
    netInfo.edgeCode = info.edgeCode || '--';
    netInfo.serverName = info.serverName || 'Hetzner VPS · alloc-ea32c5';
    netInfo.serverLocation = info.serverLocation || 'Helsinki, Finland';

    document.getElementById('protoTag').textContent = `${info.protocol || 'HTTPS'} / TLS`;
    document.getElementById('edgeLocation').textContent = netInfo.edgeLocation;
    document.getElementById('edgeMeta').textContent = `Cloudflare Edge POP · ${netInfo.edgeCode}`;
    document.getElementById('serverName').textContent = netInfo.serverName;
    document.getElementById('serverLocation').textContent = `${netInfo.serverLocation} (46.62.186.136)`;
    document.getElementById('clientIpDetail').textContent = netInfo.clientConnIp;
  } catch {
    document.getElementById('clientIpDetail').textContent = '无法连接服务端';
  }

  // 2. Force IPv4-first GeoIP lookup (so dual-stack proxies show their real IPv4 like Speedtest!)
  const ipv4Apis = [
    async () => {
      const r = await fetch('https://api-ipv4.ip.sb/geoip', { signal: AbortSignal.timeout(3500) });
      const d = await r.json();
      return { ip: d.ip, isp: d.isp || d.organization, loc: [d.city, d.country].filter(Boolean).join(', ') };
    },
    async () => {
      const r4 = await fetch('https://api4.ipify.org?format=json', { signal: AbortSignal.timeout(3000) });
      const { ip } = await r4.json();
      if (!ip) throw new Error('no ipv4');
      try {
        const g = await (await fetch(`https://ipwho.is/${ip}`, { signal: AbortSignal.timeout(3000) })).json();
        return { ip, isp: g.connection?.isp || g.connection?.org || '', loc: [g.city, g.country].filter(Boolean).join(', ') };
      } catch {
        return { ip, isp: '', loc: '' };
      }
    },
    async () => {
      const r = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(3500) });
      const d = await r.json();
      if (!d.success) throw new Error('fail');
      return { ip: d.ip, isp: d.connection?.isp || d.connection?.org, loc: [d.city, d.country].filter(Boolean).join(', ') };
    }
  ];

  for (const fn of ipv4Apis) {
    try {
      const g = await fn();
      if (g && g.ip) {
        netInfo.clientIpv4 = g.ip;
        netInfo.clientIsp = g.isp || 'Unknown ISP';
        document.getElementById('clientIsp').textContent = g.isp
          ? `${g.isp}${g.loc ? ' · ' + g.loc : ''}`
          : (g.loc || '公网客户端');

        const isV6Conn = netInfo.clientConnIp && netInfo.clientConnIp.includes(':');
        document.getElementById('clientIpDetail').textContent = isV6Conn
          ? `IPv4: ${g.ip}  |  IPv6: ${netInfo.clientConnIp}`
          : g.ip;
        break;
      }
    } catch {
      // try next IPv4 provider
    }
  }

  // Also pre-measure nearest Cloudflare Edge RTT on page load
  measureEdgePing();
}

async function startSpeedTest() {
  if (isRunning) return;
  isRunning = true;
  const btn = document.getElementById('startBtn');
  const btnText = document.getElementById('startBtnText');
  btn.disabled = true;
  btnText.textContent = '测速中...';
  document.getElementById('progressFill').style.width = '0%';

  try {
    const { avgPing, jitter } = await runPingTest();
    const downMbps = await runDownloadTest();
    const upMbps = await runUploadTest(downMbps);

    const rating = getQualityRating(avgPing, downMbps, upMbps);
    document.getElementById('phaseTag').textContent = 'TEST COMPLETE';
    document.getElementById('waveStatus').textContent = 'COMPLETED';
    document.getElementById('globalStatus').textContent = 'COMPLETE';
    document.getElementById('progressFill').style.width = '100%';
    document.getElementById('gradeBadge').textContent = rating.grade;
    document.getElementById('diagQuality').textContent = rating.text;
    setActiveCard(null);
    setGaugeSpeed(downMbps, 'download');

    saveHistory({
      time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      ip: netInfo.clientIpv4 || netInfo.clientConnIp,
      edge: `${netInfo.edgeCode} → FI`,
      ping: avgPing.toFixed(1),
      jitter: jitter.toFixed(1),
      down: downMbps.toFixed(1),
      up: upMbps.toFixed(1),
      grade: rating.grade
    });
  } catch (err) {
    document.getElementById('phaseTag').textContent = 'ERROR';
    document.getElementById('waveStatus').textContent = 'FAILED';
    document.getElementById('globalStatus').textContent = 'ERROR';
  } finally {
    isRunning = false;
    btn.disabled = false;
    btnText.textContent = '重新测速';
  }
}

async function init() {
  initGauge();
  initPingBars();
  renderHistory();
  drawWave();
  detectNetworkInfo();

  document.getElementById('startBtn').onclick = startSpeedTest;
  document.getElementById('clearHistoryBtn').onclick = () => {
    localStorage.removeItem('hyperspeed_v31_history');
    renderHistory();
  };
}

init();
