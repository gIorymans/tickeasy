// Trang điều khiển và dashboard realtime cho buổi demo bảo vệ (README.md). Chạy trên laptop:
//   node docs/04-testing/scripts/defense-demo/server.mjs   rồi mở http://localhost:4000
// Không cần cài gói nào (Node 18+). Cấu hình qua biến môi trường, xem README.md.
//
// Nguồn số liệu:
//   - SigNoz /api/v5/query_range: mọi biểu đồ, cùng truy vấn với dashboard "Tickeasy - Demo bảo vệ"
//     trong SigNoz, nên số trên trang này và trong SigNoz là một.
//   - API admin phòng chờ của Gateway, mỗi giây: độ dài hàng đợi và chế độ (ON/OFF/AUTO).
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
  signozUrl: env('SIGNOZ_URL', 'http://tickeasy-prod-signoz:8080').replace(/\/$/, ''),
  signozKey: env('SIGNOZ_API_KEY'),
  adminEmail: env('ADMIN_EMAIL'),
  adminPassword: env('ADMIN_PASSWORD'),
  kubectl: env('KUBECTL', 'kubectl'),
  namespace: env('NAMESPACE', 'tickeasy'),
  k6Image: env('K6_IMAGE', 'grafana/k6:1.0.0'),
  // Gateway trong cluster: tải không đi qua Cloudflare, không bị chặn như bot.
  loadBaseUrl: env('LOAD_BASE_URL', 'http://api-gateway:8080'),
};
const JOB = 'defense-demo-load';
const STEP_SECONDS = 5;

// ---------- HTTP server ----------

const routes = {
  'GET /': () => file('dashboard.html', 'text/html; charset=utf-8'),
  'GET /api/config': async () => ({
    apiUrl: config.apiUrl,
    signoz: Boolean(config.signozKey),
    signozUrl: config.signozUrl,
    admin: Boolean(config.adminEmail && config.adminPassword),
    namespace: config.namespace,
  }),
  'GET /api/event': ({ query }) => findEvent(query.get('slug') || ''),
  'GET /api/load': () => loadStatus(),
  'POST /api/load/start': ({ body }) => startLoad(body),
  'POST /api/load/stop': () => stopLoad(),
  'GET /api/room': ({ query }) => roomState(requireSession(query.get('sessionId'))),
  'POST /api/room/mode': ({ body }) => setRoomMode(requireSession(body.sessionId), body.mode),
  'GET /api/metrics': ({ query }) =>
    metrics(requireSession(query.get('sessionId')), Number(query.get('minutes') || 10)),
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
    if (!config.signozKey) console.warn('Chưa có SIGNOZ_API_KEY: biểu đồ sẽ trống.');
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

async function startLoad({ sessionId, slug, rate, maxQueue }) {
  requireSession(sessionId);
  const params = {
    rate: clampInt(rate, 5, 300, 60),
    maxQueue: clampInt(maxQueue, 50, 5000, 400),
  };
  const script = await readFile(path.join(here, 'demo-load.js'), 'utf8');
  const runId = `demo-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}`;
  await kubectl(['delete', 'job', JOB, '--ignore-not-found', '--wait=true']);
  const configMap = {
    apiVersion: 'v1',
    kind: 'ConfigMap',
    metadata: { name: JOB, labels: { app: JOB } },
    data: { 'demo-load.js': script },
  };
  const envVars = {
    BASE_URL: config.loadBaseUrl,
    SESSION_ID: sessionId,
    EVENT_SLUG: slug || '',
    RATE: String(params.rate),
    MAX_QUEUE: String(params.maxQueue),
    RUN_ID: runId,
    K6_NO_USAGE_REPORT: 'true',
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
        'tickeasy.io/rate': String(params.rate),
        'tickeasy.io/max-queue': String(params.maxQueue),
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
              args: ['run', '--no-color', '/scripts/demo-load.js'],
              env: [
                ...Object.entries(envVars).map(([name, value]) => ({ name, value })),
                {
                  name: 'JWT_SECRET',
                  valueFrom: { secretKeyRef: { name: 'api-gateway-secrets', key: 'JWT_SECRET' } },
                },
              ],
              // Profile small đã đặt trước khoảng 95% CPU mỗi node nhưng chỉ dùng thật khoảng 15%:
              // xin ít để pod được xếp lịch, không đặt trần CPU để k6 dùng phần còn trống.
              resources: { requests: { cpu: '50m', memory: '128Mi' }, limits: { memory: '512Mi' } },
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
    rate: Number(a['tickeasy.io/rate']),
    maxQueue: Number(a['tickeasy.io/max-queue']),
    runId: a['tickeasy.io/run-id'],
  };
}

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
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

function setRoomMode(sessionId, mode) {
  if (!['ON', 'OFF', 'AUTO'].includes(mode)) throw fail(400, 'mode phải là ON, OFF hoặc AUTO');
  return adminFetch(`/api/v1/admin/waiting-room/sessions/${sessionId}/toggle`, {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
}

// ---------- SigNoz ----------
// Giữ các truy vấn này trùng với infra/signoz/dashboards/defense-demo.json.

const NOT_ACTUATOR = "uri NOT LIKE '/actuator%'";
const SERVICES = "service.name IN ('api-gateway', 'booking-service')";

function rate(metricName, filter, groupBy = [], legend = '') {
  return { metricName, timeAggregation: 'rate', spaceAggregation: 'sum', filter, groupBy, legend };
}

function panels(sessionId) {
  const session = `session = '${sessionId}'`;
  return {
    traffic: [
      rate('http.server.requests.count', `service.name = 'api-gateway' AND ${NOT_ACTUATOR}`, [], 'Gateway'),
      rate('http.server.requests.count', `service.name = 'booking-service' AND ${NOT_ACTUATOR}`, [], 'Booking'),
    ],
    queue: [
      {
        metricName: 'tickeasy.waitingroom.queue',
        timeAggregation: 'max',
        spaceAggregation: 'max',
        filter: session,
        legend: 'Đang chờ',
      },
    ],
    flow: [
      rate('tickeasy.waitingroom.joins', `${session} AND result = 'queued'`, [], 'Vào hàng đợi'),
      rate('tickeasy.waitingroom.admitted', session, [], 'Được cho vào'),
      rate('tickeasy.waitingroom.passes.used', session, [], 'Giữ chỗ bằng vé vào'),
    ],
    latency: [
      {
        metricName: 'http.server.requests.bucket',
        timeAggregation: '',
        spaceAggregation: 'p95',
        filter: `service.name = 'api-gateway' AND ${NOT_ACTUATOR}`,
        legend: 'Gateway',
      },
      {
        metricName: 'http.server.requests.bucket',
        timeAggregation: '',
        spaceAggregation: 'p95',
        filter: `service.name = 'booking-service' AND ${NOT_ACTUATOR}`,
        legend: 'Booking',
      },
    ],
    errors: [
      rate(
        'http.server.requests.count',
        `${SERVICES} AND outcome = 'SERVER_ERROR' AND ${NOT_ACTUATOR}`,
        ['service.name'],
      ),
    ],
    cpu: [
      {
        metricName: 'process.cpu.usage',
        timeAggregation: 'avg',
        spaceAggregation: 'max',
        filter: "service.name IN ('api-gateway', 'booking-service', 'catalog-service')",
        groupBy: ['service.name'],
      },
    ],
  };
}

const SERVICE_LABELS = { 'api-gateway': 'Gateway', 'booking-service': 'Booking', 'catalog-service': 'Catalog' };

async function metrics(sessionId, minutes) {
  if (!config.signozKey) throw fail(400, 'Đặt SIGNOZ_API_KEY (tạo trong SigNoz: Settings > API Keys)');
  const end = Date.now();
  const start = end - Math.min(60, Math.max(2, minutes)) * 60_000;
  const entries = Object.entries(panels(sessionId));
  const results = await Promise.all(
    entries.map(async ([key, queries]) => {
      try {
        const series = (await Promise.all(queries.map((q) => queryRange(q, start, end)))).flat();
        return [key, { series }];
      } catch (e) {
        return [key, { series: [], error: e.message }];
      }
    }),
  );
  return { start, end, step: STEP_SECONDS, panels: Object.fromEntries(results) };
}

async function queryRange(q, start, end) {
  const body = {
    schemaVersion: 'v1',
    start,
    end,
    requestType: 'time_series',
    compositeQuery: {
      queries: [
        {
          type: 'builder_query',
          spec: {
            name: 'A',
            signal: 'metrics',
            stepInterval: STEP_SECONDS,
            aggregations: [
              {
                metricName: q.metricName,
                temporality: '',
                timeAggregation: q.timeAggregation,
                spaceAggregation: q.spaceAggregation,
              },
            ],
            filter: { expression: q.filter },
            groupBy: (q.groupBy || []).map((name) => ({ name, fieldContext: '', fieldDataType: '' })),
            disabled: false,
          },
        },
      ],
    },
    formatOptions: { formatTableResultForUI: false, fillGaps: false },
  };
  const response = await fetch(`${config.signozUrl}/api/v5/query_range`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'SIGNOZ-API-KEY': config.signozKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error?.message || `SigNoz trả ${response.status}`);
  return toSeries(payload, q);
}

/** Đổi kết quả SigNoz v5 thành [{ label, points: [[ms, value]] }]. */
function toSeries(payload, q) {
  const results = payload?.data?.data?.results || payload?.data?.results || [];
  const series = results.flatMap((r) => (r.aggregations || [{ series: r.series || [] }]).flatMap((a) => a.series || []));
  return series.map((s) => {
    const labels = Array.isArray(s.labels)
      ? Object.fromEntries(s.labels.map((l) => [l.key?.name ?? l.key, l.value]))
      : s.labels || {};
    const service = labels['service.name'];
    return {
      label: q.legend || SERVICE_LABELS[service] || service || q.metricName,
      points: (s.values || [])
        .map((v) => [Number(v.timestamp), Number(v.value)])
        .filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v))
        .sort((a, b) => a[0] - b[0]),
    };
  });
}
