// Trang điều khiển và dashboard realtime cho buổi demo bảo vệ (README.md). Chạy trên laptop:
//   node docs/04-testing/scripts/defense-demo/server.mjs   rồi mở http://localhost:4000
// Không cần cài gói nào (Node 18+). Cấu hình qua biến môi trường, xem README.md.
//
// Nguồn số liệu:
//   - Endpoint Prometheus của các pod Gateway và Booking, đọc qua API server của Kubernetes khoảng
//     2 giây một lần: cùng bộ đếm Micrometer mà SigNoz nhận qua OTLP. Không đọc từ SigNoz vì SigNoz
//     gộp metric thành điểm 60 giây và trễ khoảng 100 giây, không dùng được cho biểu đồ realtime.
//     Dashboard SigNoz "Phòng chờ Metric" là bằng chứng lưu lại, theo phút.
//   - API admin phòng chờ của Gateway, mỗi giây: độ dài hàng đợi và chế độ (ON/OFF/AUTO).
//   - Sơ đồ ghế của suất (GET /event-sessions/{id}/seats), khi dashboard ở chế độ Giành ghế.
//   - kubectl: tạo và xóa Job k6 sinh tải trong cluster.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = (name, fallback = '') => process.env[name] || fallback;

const config = {
  port: Number(env('PORT', '4000')),
  apiUrl: env('API_URL', 'https://api.tickeasy.io.vn').replace(/\/$/, ''),
  adminEmail: env('ADMIN_EMAIL'),
  adminPassword: env('ADMIN_PASSWORD'),
  kubectl: env('KUBECTL', 'kubectl'),
  namespace: env('NAMESPACE', 'tickeasy'),
  k6Image: env('K6_IMAGE', 'grafana/k6:1.0.0'),
  // Gateway trong cluster: tải không đi qua Cloudflare, không bị chặn như bot.
  loadBaseUrl: env('LOAD_BASE_URL', 'http://api-gateway:8080'),
};
const JOB = 'defense-demo-load';
// Bộ thu số liệu trực tiếp: chu kỳ đọc, cửa sổ tính tốc độ, thời gian giữ lịch sử.
const POLL_MS = 2000;
// Request đều nên 10 giây là đủ mượt; phòng chờ cho vào theo đợt 100 người mỗi 5 giây, nên số
// người vào và được cho vào tính trên 30 giây (khoảng 6 đợt) để đường không nhảy theo từng đợt.
const HTTP_WINDOW_MS = 10_000;
const ROOM_WINDOW_MS = 30_000;
const HISTORY_MS = 35 * 60_000;
const SCRAPED = { 'api-gateway': 8080, booking: 8083 };

// ---------- HTTP server ----------

const routes = {
  'GET /': () => file('dashboard.html', 'text/html; charset=utf-8'),
  'GET /api/config': async () => ({
    apiUrl: config.apiUrl,
    admin: Boolean(config.adminEmail && config.adminPassword),
    namespace: config.namespace,
  }),
  'GET /api/events': () => listEvents(),
  'GET /api/event': ({ query }) => findEvent(query.get('slug') || ''),
  'GET /api/load': () => loadStatus(),
  'POST /api/load/start': ({ body }) => startLoad(body),
  'POST /api/load/stop': () => stopLoad(),
  'GET /api/room': ({ query }) => roomState(requireSession(query.get('sessionId'))),
  'POST /api/room/mode': ({ body }) => setRoomMode(requireSession(body.sessionId), body.mode),
  'GET /api/live': ({ query }) =>
    liveSeries(requireSession(query.get('sessionId')), Number(query.get('minutes') || 10)),
  'GET /api/seats': ({ query }) => seatMap(requireSession(query.get('sessionId'))),
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const handler = routes[`${req.method} ${url.pathname}`];
    if (!handler) return send(res, 404, { error: 'Không có đường dẫn này' });
    try {
      const body = req.method === 'POST' ? await readJson(req) : {};
      const result = await handler({ query: url.searchParams, body });
      if (result instanceof RawResponse) {
        res.writeHead(200, { 'Content-Type': result.type, 'Cache-Control': 'no-store' });
        return res.end(result.content);
      }
      send(res, 200, result);
    } catch (e) {
      send(res, e.status || 500, { error: e.message });
    }
  })
  // Chỉ nghe trên máy này: trang có quyền tạo Job trong cluster prod.
  .listen(config.port, '127.0.0.1', () => {
    console.log(`Demo bảo vệ: http://localhost:${config.port}`);
    pollLoop();
    if (!config.adminEmail) console.warn('Chưa có ADMIN_EMAIL/ADMIN_PASSWORD: không đọc được hàng đợi theo giây.');
  });

class RawResponse {
  constructor(content, type) {
    this.content = content;
    this.type = type;
  }
}

async function file(name, type) {
  return new RawResponse(await readFile(path.join(here, name)), type);
}

function send(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  let text = '';
  for await (const chunk of req) text += chunk;
  return text ? JSON.parse(text) : {};
}

function fail(status, message) {
  return Object.assign(new Error(message), { status });
}

function requireSession(sessionId) {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(sessionId || '')) throw fail(400, 'Session id không hợp lệ');
  return sessionId;
}

// ---------- Sự kiện ----------

/** Sự kiện công khai để chọn trong dashboard, sắp theo tên. */
async function listEvents() {
  const events = [];
  for (let page = 0; page < 10; page++) {
    const response = await fetch(`${config.apiUrl}/api/v1/events?size=50&page=${page}`);
    if (!response.ok) throw fail(502, `Catalog trả ${response.status}`);
    const content = (await response.json()).data?.content || [];
    events.push(...content.map((e) => ({ slug: e.slug, name: e.name?.vi || e.name?.en || e.slug })));
    if (content.length < 50) break;
  }
  return events.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

/** Nhận slug hoặc cả đường dẫn trang sự kiện, trả về các suất diễn. */
async function findEvent(input) {
  const slug = input.trim().replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw fail(400, 'Nhập slug hoặc link trang sự kiện');
  const response = await fetch(`${config.apiUrl}/api/v1/events/${slug}`);
  if (response.status === 404) throw fail(404, `Không có sự kiện công khai với slug ${slug}`);
  if (!response.ok) throw fail(502, `Catalog trả ${response.status}`);
  const event = (await response.json()).data;
  return {
    id: event.id,
    slug: event.slug,
    name: event.name?.vi || event.name?.en || event.slug,
    sessions: (event.sessions || []).map((s) => ({
      id: s.id,
      sessionNo: s.sessionNo,
      startsAt: s.startsAt,
      status: s.status,
    })),
  };
}

// ---------- Job k6 ----------

function kubectl(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(config.kubectl, ['-n', config.namespace, ...args], { windowsHide: true });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => reject(fail(500, `Không chạy được kubectl: ${e.message}`)));
    child.on('close', (code) =>
      code === 0 ? resolve(out) : reject(fail(500, `kubectl ${args[0]}: ${err.trim() || out.trim()}`)),
    );
    child.stdin.end(input || '');
  });
}

/**
 * Chạy Job k6 của một chế độ demo: `room` (demo-load.js, phòng chờ) hoặc `seats` (demo-seats.js,
 * giành ghế). Thông số được chặn trong khoảng an toàn cho profile small.
 */
async function startLoad({ mode, sessionId, slug, rate, maxQueue, crowd, holdShare, maxFill }) {
  requireSession(sessionId);
  const seats = mode === 'seats';
  const params = seats
    ? {
        mode: 'seats',
        rate: clampNumber(rate, 0.5, 10, 3), // người mua/giây
        crowd: clampInt(crowd, 0, 150, 25), // lượt/giây chỉ vào phòng chờ
        holdShare: clampInt(holdShare, 0, 100, 30),
        maxFill: clampInt(maxFill, 10, 95, 60),
        maxQueue: clampInt(maxQueue, 50, 5000, 300),
      }
    : { mode: 'room', rate: clampInt(rate, 5, 300, 60), maxQueue: clampInt(maxQueue, 50, 5000, 400) };
  const scriptName = seats ? 'demo-seats.js' : 'demo-load.js';
  const script = await readFile(path.join(here, scriptName), 'utf8');
  const runId = `demo-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}`;
  await kubectl(['delete', 'job', JOB, '--ignore-not-found', '--wait=true']);
  const configMap = {
    apiVersion: 'v1',
    kind: 'ConfigMap',
    metadata: { name: JOB, labels: { app: JOB } },
    data: { [scriptName]: script },
  };
  const envVars = {
    BASE_URL: config.loadBaseUrl,
    SESSION_ID: sessionId,
    EVENT_SLUG: slug || '',
    MAX_QUEUE: String(params.maxQueue),
    RUN_ID: runId,
    K6_NO_USAGE_REPORT: 'true',
    ...(seats
      ? {
          BUYER_RATE: String(params.rate),
          CROWD_RATE: String(params.crowd),
          HOLD_SHARE: String(params.holdShare),
          MAX_FILL: String(params.maxFill),
        }
      : { RATE: String(params.rate) }),
  };
  const job = {
    apiVersion: 'batch/v1',
    kind: 'Job',
    metadata: {
      name: JOB,
      labels: { app: JOB },
      annotations: {
        'tickeasy.io/session-id': sessionId,
        'tickeasy.io/event-slug': slug || '',
        'tickeasy.io/params': JSON.stringify(params),
        'tickeasy.io/run-id': runId,
      },
    },
    spec: {
      backoffLimit: 0,
      // Quên bấm Dừng thì tải tự tắt sau 65 phút; Job tự xóa 10 phút sau khi xong.
      activeDeadlineSeconds: 3900,
      ttlSecondsAfterFinished: 600,
      template: {
        metadata: { labels: { app: JOB } },
        spec: {
          restartPolicy: 'Never',
          containers: [
            {
              name: 'k6',
              image: config.k6Image,
              args: ['run', '--no-color', `/scripts/${scriptName}`],
              env: [
                ...Object.entries(envVars).map(([name, value]) => ({ name, value })),
                {
                  name: 'JWT_SECRET',
                  valueFrom: { secretKeyRef: { name: 'api-gateway-secrets', key: 'JWT_SECRET' } },
                },
              ],
              // Profile small đã đặt trước khoảng 95% CPU mỗi node nhưng chỉ dùng thật khoảng 15%:
              // xin ít để pod được xếp lịch, không đặt trần CPU để k6 dùng phần còn trống. Demo giành
              // ghế giữ vài trăm VU sống lâu (đợi, giữ ghế) nên cần nhiều bộ nhớ hơn.
              resources: { requests: { cpu: '50m', memory: '128Mi' }, limits: { memory: seats ? '1Gi' : '512Mi' } },
              volumeMounts: [{ name: 'scripts', mountPath: '/scripts' }],
            },
          ],
          volumes: [{ name: 'scripts', configMap: { name: JOB } }],
        },
      },
    },
  };
  await kubectl(['apply', '-f', '-'], JSON.stringify({ apiVersion: 'v1', kind: 'List', items: [configMap, job] }));
  return { started: true, runId, ...params };
}

async function stopLoad() {
  await kubectl(['delete', 'job', JOB, '--ignore-not-found', '--wait=false', '--cascade=foreground']);
  return { stopped: true };
}

async function loadStatus() {
  const [jobs, pods] = await Promise.all([
    kubectl(['get', 'job', '-l', `app=${JOB}`, '-o', 'json']),
    kubectl(['get', 'pod', '-l', `app=${JOB}`, '-o', 'json']),
  ]);
  const job = JSON.parse(jobs).items[0];
  if (!job) return { state: 'idle' };
  const pod = JSON.parse(pods).items.sort((a, b) =>
    b.metadata.creationTimestamp.localeCompare(a.metadata.creationTimestamp),
  )[0];
  const a = job.metadata.annotations || {};
  const s = job.status || {};
  let params = {};
  try {
    params = JSON.parse(a['tickeasy.io/params'] || '{}');
  } catch (_) {
    params = {};
  }
  let state = 'starting';
  if (job.metadata.deletionTimestamp) state = 'stopping';
  else if (s.succeeded) state = 'done';
  else if (s.failed) state = 'failed';
  else if (pod?.status?.phase === 'Running') state = 'running';
  const waiting = pod?.status?.containerStatuses?.[0]?.state?.waiting;
  return {
    state,
    detail: waiting ? `${waiting.reason}${waiting.message ? `: ${waiting.message}` : ''}` : pod?.status?.phase || '',
    startedAt: pod?.status?.startTime || s.startTime || null,
    sessionId: a['tickeasy.io/session-id'],
    slug: a['tickeasy.io/event-slug'],
    mode: params.mode || 'room',
    ...params,
    runId: a['tickeasy.io/run-id'],
  };
}

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function clampNumber(value, min, max, fallback) {
  const n = Math.round(Number(value) * 10) / 10;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

// ---------- Phòng chờ (API admin của Gateway) ----------

let adminToken = null;

async function adminFetch(pathname, init = {}, retried = false) {
  if (!config.adminEmail || !config.adminPassword) {
    throw fail(400, 'Đặt ADMIN_EMAIL và ADMIN_PASSWORD (tài khoản PLATFORM_ADMIN) rồi chạy lại server');
  }
  if (!adminToken) adminToken = await login();
  const response = await fetch(`${config.apiUrl}${pathname}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}`, ...init.headers },
  });
  if (response.status === 401 && !retried) {
    adminToken = null; // token hết hạn (15 phút): đăng nhập lại một lần
    return adminFetch(pathname, init, true);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw fail(response.status, payload?.error?.message || payload?.message || `Gateway trả ${response.status}`);
  return payload.data;
}

async function login() {
  const response = await fetch(`${config.apiUrl}/api/v1/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: config.adminEmail, password: config.adminPassword }),
  });
  const payload = await response.json().catch(() => ({}));
  const token = payload?.data?.accessToken;
  if (!token) throw fail(502, `Đăng nhập admin thất bại (${response.status})`);
  return token;
}

function roomState(sessionId) {
  return adminFetch(`/api/v1/admin/waiting-room/sessions/${sessionId}`);
}

/**
 * Sơ đồ ghế của suất với trạng thái hiện tại, gọn cho dashboard: [id, khu, hàng, cột, nhãn, x, y,
 * trạng thái], trạng thái là 0 trống, 1 đang giữ, 2 đã bán.
 */
async function seatMap(sessionId) {
  const seats = await adminFetch(`/api/v1/event-sessions/${sessionId}/seats`);
  const code = { AVAILABLE: 0, HELD: 1, SOLD: 2 };
  return {
    at: Date.now(),
    seats: (seats || []).map((s) => [s.seatId, s.zoneId, s.rowLabel, s.colNumber, s.label, s.x, s.y, code[s.status] ?? 1]),
  };
}

function setRoomMode(sessionId, mode) {
  if (!['ON', 'OFF', 'AUTO'].includes(mode)) throw fail(400, 'mode phải là ON, OFF hoặc AUTO');
  return adminFetch(`/api/v1/admin/waiting-room/sessions/${sessionId}/toggle`, {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
}

// ---------- Số liệu trực tiếp từ pod ----------

const samples = []; // { t, pods: { [pod]: { app, http, holdOk, holdTaken, joins: {session: n}, admitted: {...}, direct: {...}, queue: {...} } } }
let pods = [];
let podsAt = 0;
let liveError = '';

async function pollLoop() {
  for (;;) {
    const started = Date.now();
    try {
      await pollOnce();
      liveError = '';
    } catch (e) {
      liveError = e.message;
    }
    await new Promise((r) => setTimeout(r, Math.max(200, POLL_MS - (Date.now() - started))));
  }
}

async function pollOnce() {
  if (Date.now() - podsAt > 15_000) {
    const selector = `app.kubernetes.io/name in (${Object.keys(SCRAPED).join(',')})`;
    const list = JSON.parse(await kubectl(['get', 'pods', '-l', selector, '-o', 'json']));
    pods = list.items
      .filter((p) => p.status?.phase === 'Running' && !p.metadata.deletionTimestamp)
      .map((p) => ({ name: p.metadata.name, app: p.metadata.labels['app.kubernetes.io/name'] }));
    podsAt = Date.now();
  }
  const results = await Promise.allSettled(
    pods.map(async (p) => {
      const text = await kubectl([
        'get',
        '--raw',
        `/api/v1/namespaces/${config.namespace}/pods/${p.name}:${SCRAPED[p.app]}/proxy/actuator/prometheus`,
      ]);
      return [p.name, { app: p.app, ...parsePrometheus(text) }];
    }),
  );
  const ok = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (!ok.length) {
    podsAt = 0; // pod đã đổi (deploy, HPA): đọc lại danh sách ở vòng sau
    throw new Error(results.find((r) => r.status === 'rejected')?.reason?.message || 'Không đọc được pod nào');
  }
  if (ok.length < results.length) podsAt = 0;
  samples.push({ t: Date.now(), pods: Object.fromEntries(ok) });
  while (samples.length && samples[0].t < Date.now() - HISTORY_MS) samples.shift();
}

/** Lấy các bộ đếm cần dùng từ định dạng text của Prometheus. */
function parsePrometheus(text) {
  // admitted: cho vào theo đợt từ hàng đợi; direct: vào thẳng vì hàng đợi trống lúc vào. Cả hai đều
  // nhận vé vào và mở trang chọn vé, nên "được cho vào" là tổng của hai bộ đếm.
  // holdOk / holdTaken: POST /api/v1/reservations của Booking trả 201 (giữ được) / 409 (ghế vừa bị
  // người khác giữ, hoặc hết vé). Bộ đếm tính mọi suất, không lọc được theo suất.
  const out = { http: 0, holdOk: 0, holdTaken: 0, joins: {}, admitted: {}, direct: {}, queue: {} };
  for (const line of text.split('\n')) {
    if (!line || line[0] === '#') continue;
    const m = line.match(/^([a-zA-Z_:][\w:]*)(?:\{(.*)\})?\s+(\S+)/);
    if (!m) continue;
    const [, name, rawLabels = '', rawValue] = m;
    const value = Number(rawValue);
    if (!Number.isFinite(value)) continue;
    const labels = Object.fromEntries([...rawLabels.matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/g)].map((x) => [x[1], x[2]]));
    if (name === 'http_server_requests_seconds_count' && !(labels.uri || '').startsWith('/actuator')) {
      out.http += value;
      if (labels.uri === '/api/v1/reservations' && labels.method === 'POST') {
        if (labels.status === '201') out.holdOk += value;
        else if (labels.status === '409') out.holdTaken += value;
      }
    }
    else if (name === 'tickeasy_waitingroom_joins_total' && labels.result === 'queued') out.joins[labels.session] = value;
    else if (name === 'tickeasy_waitingroom_joins_total' && labels.result === 'admitted') out.direct[labels.session] = value;
    else if (name === 'tickeasy_waitingroom_admitted_total') out.admitted[labels.session] = value;
    // Prometheus thêm đơn vị vào tên gauge: tickeasy.waitingroom.queue (buyers) thành ..._queue_buyers.
    else if (name.startsWith('tickeasy_waitingroom_queue')) out.queue[labels.session] = value;
  }
  return out;
}

/**
 * Chuỗi số liệu của một suất trong `minutes` phút gần nhất: [t, gateway req/s, booking req/s,
 * vào hàng đợi người/s, được cho vào người/s, số người chờ, rồi cộng dồn: được cho vào, request
 * Gateway, request Booking, vào phòng chờ (xếp hàng và vào thẳng); rồi giữ chỗ được/phút, bị giành/phút,
 * cộng dồn giữ được, cộng dồn bị giành]. Tốc độ tính từ
 * bộ đếm của từng pod giữa mẫu hiện tại và mẫu cách nó ít nhất một cửa sổ; số cộng dồn tính từ mẫu
 * cũ nhất còn giữ. Pod khởi động lại (bộ đếm về 0) bị bỏ qua ở đoạn đó.
 */
function liveSeries(sessionId, minutes) {
  const from = Date.now() - Math.min(35, Math.max(1, minutes)) * 60_000;
  const admittedOf = (p) => (p.admitted[sessionId] || 0) + (p.direct[sessionId] || 0);
  const delta = (cur, prev, app, pick) => {
    let sum = 0;
    for (const [pod, now] of Object.entries(cur.pods)) {
      const before = prev.pods[pod];
      if (now.app !== app || !before) continue;
      const d = pick(now) - pick(before);
      if (d >= 0) sum += d;
    }
    return sum;
  };
  const joinedOf = (p) => (p.joins[sessionId] || 0) + (p.direct[sessionId] || 0);
  const points = [];
  let admittedTotal = 0;
  let gatewayTotal = 0;
  let bookingTotal = 0;
  let joinedTotal = 0;
  let holdOkTotal = 0;
  let holdTakenTotal = 0;
  for (let i = 0; i < samples.length; i++) {
    const cur = samples[i];
    if (i > 0) {
      const prev = samples[i - 1];
      admittedTotal += delta(cur, prev, 'api-gateway', admittedOf);
      gatewayTotal += delta(cur, prev, 'api-gateway', (p) => p.http);
      bookingTotal += delta(cur, prev, 'booking', (p) => p.http);
      joinedTotal += delta(cur, prev, 'api-gateway', joinedOf);
      holdOkTotal += delta(cur, prev, 'booking', (p) => p.holdOk);
      holdTakenTotal += delta(cur, prev, 'booking', (p) => p.holdTaken);
    }
    if (cur.t < from) continue;
    const rate = (app, pick, windowMs) => {
      let k = i - 1;
      while (k > 0 && cur.t - samples[k].t < windowMs) k--;
      if (k < 0 || cur.t - samples[k].t < windowMs / 2) return null;
      return delta(cur, samples[k], app, pick) / ((cur.t - samples[k].t) / 1000);
    };
    let queue = 0;
    for (const p of Object.values(cur.pods)) if (p.app === 'api-gateway') queue = Math.max(queue, p.queue[sessionId] || 0);
    points.push([
      cur.t,
      rate('api-gateway', (p) => p.http, HTTP_WINDOW_MS),
      rate('booking', (p) => p.http, HTTP_WINDOW_MS),
      rate('api-gateway', (p) => p.joins[sessionId] || 0, ROOM_WINDOW_MS),
      rate('api-gateway', admittedOf, ROOM_WINDOW_MS),
      queue,
      admittedTotal,
      gatewayTotal,
      bookingTotal,
      joinedTotal,
      // Giữ chỗ chỉ khoảng một lượt mỗi giây: tính trên 30 giây, đổi ra lượt/phút cho dễ đọc.
      perMinute(rate('booking', (p) => p.holdOk, ROOM_WINDOW_MS)),
      perMinute(rate('booking', (p) => p.holdTaken, ROOM_WINDOW_MS)),
      holdOkTotal,
      holdTakenTotal,
    ]);
  }
  return { now: Date.now(), error: liveError, pods: pods.map((p) => p.name), points };
}

function perMinute(perSecond) {
  return perSecond == null ? null : perSecond * 60;
}
