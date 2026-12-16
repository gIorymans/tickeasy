// Tải demo bảo vệ: người mua ảo dồn vào phòng chờ của một suất diễn, đủ để hàng đợi luôn có người
// trong lúc người thuyết trình mua vé thật trên giao diện. Không giữ chỗ, nên không tiêu hao vé.
//
// Mỗi lượt là một request tới Gateway (RATE lượt/giây, tăng dần trong RAMP giây đầu):
//   - vào phòng chờ (POST /waiting-room-entries) bằng một tài khoản ảo mới, khi hàng đợi còn dưới
//     MAX_QUEUE;
//   - hỏi lại vị trí của một người đang chờ (GET /waiting-room-entries/{id}); người đã được cho vào
//     mở trang chọn vé (GET booking-context kèm X-Queue-Pass), là tải duy nhất tới Booking;
//   - còn lại xem trang sự kiện (GET /events/{slug}) nếu có EVENT_SLUG.
// Hàng đợi tăng khi số lượt vào phòng chờ vượt tốc độ cho vào (mặc định 100 người / 5 giây), rồi
// dừng quanh MAX_QUEUE. Người thuyết trình vào sau sẽ chờ khoảng MAX_QUEUE / 20 giây.
//
// Token tự ký bằng JWT_SECRET của Gateway như TT02: Gateway chỉ kiểm chữ ký, phòng chờ khóa entry
// theo account id, nên không cần tạo tài khoản thật. Mỗi người mua có token riêng, nên rate limit
// theo user không chặn.
//   k6 run -e SESSION_ID=... -e EVENT_SLUG=... -e JWT_SECRET=... -e RATE=60 demo-load.js
import { check } from 'k6';
import crypto from 'k6/crypto';
import encoding from 'k6/encoding';
import exec from 'k6/execution';
import http from 'k6/http';

const BASE_URL = (__ENV.BASE_URL || 'http://api-gateway:8080').replace(/\/$/, '');
const SESSION_ID = required('SESSION_ID');
const EVENT_SLUG = __ENV.EVENT_SLUG || '';
const JWT_SECRET = required('JWT_SECRET');
const RATE = positiveInt('RATE', 60);
const MAX_QUEUE = positiveInt('MAX_QUEUE', 400);
const RAMP = positiveInt('RAMP', 60);
const DURATION = positiveInt('DURATION', 3600);
// Tỷ lệ lượt dành cho vào phòng chờ khi hàng đợi chưa đầy; phần còn lại hỏi vị trí hoặc xem trang.
const JOIN_SHARE = Number(__ENV.JOIN_SHARE || 0.6);
const RUN_ID = __ENV.RUN_ID || String(Date.now());

export const options = {
  scenarios: {
    demo: {
      executor: 'ramping-arrival-rate',
      startRate: Math.min(5, RATE),
      timeUnit: '1s',
      stages: [
        { target: RATE, duration: `${RAMP}s` },
        { target: RATE, duration: `${DURATION}s` },
      ],
      preAllocatedVUs: Math.max(20, RATE),
      maxVUs: Math.max(50, RATE * 4),
      gracefulStop: '5s',
    },
  },
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
  insecureSkipTLSVerify: true,
  tags: { run_id: RUN_ID },
};

const jwtHeader = encoding.b64encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), 'rawurl');
// 8 chữ số hex từ RUN_ID, để hai lần chạy không trùng tài khoản ảo.
const runHex = RUN_ID.split('')
  .reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  .toString(16)
  .padStart(8, '0');

// Trạng thái riêng của mỗi VU: độ dài hàng đợi thấy ở lần vào gần nhất và những người đang chờ.
let lastQueue = 0;
let lastQueueAt = 0;
const waiting = [];
const MAX_WAITING_PER_VU = 200;

export default function () {
  const iteration = exec.scenario.iterationInTest;
  const queueFull = lastQueue >= MAX_QUEUE && Date.now() - lastQueueAt < 3000;
  const wantsJoin = fraction(iteration) < JOIN_SHARE;

  if (!queueFull && (wantsJoin || waiting.length === 0)) {
    join(iteration);
  } else if (waiting.length > 0) {
    poll();
  } else if (EVENT_SLUG) {
    browse(iteration);
  } else {
    join(iteration);
  }
}

function join(iteration) {
  const token = tokenFor(iteration);
  const response = http.post(
    `${BASE_URL}/api/v1/waiting-room-entries`,
    JSON.stringify({ sessionId: SESSION_ID }),
    { headers: headers(token), tags: { name: 'join' } },
  );
  check(response, { 'join 2xx': (r) => r.status === 200 || r.status === 201 });
  const entry = data(response);
  if (!entry) return;
  lastQueueAt = Date.now();
  if (entry.status === 'WAITING') {
    lastQueue = entry.position || 0;
    waiting.push({ id: entry.entryId, token });
    if (waiting.length > MAX_WAITING_PER_VU) waiting.shift(); // người mua bỏ đi, entry vẫn ở hàng đợi
  } else {
    lastQueue = 0;
    if (entry.status === 'ADMITTED') openBooking(token, entry.passId);
  }
}

function poll() {
  const buyer = waiting.shift();
  const response = http.get(`${BASE_URL}/api/v1/waiting-room-entries/${buyer.id}`, {
    headers: headers(buyer.token),
    tags: { name: 'position' },
  });
  check(response, { 'position 200': (r) => r.status === 200 });
  const entry = data(response);
  if (!entry) return;
  if (entry.status === 'WAITING') {
    waiting.push(buyer);
  } else if (entry.status === 'ADMITTED') {
    openBooking(buyer.token, entry.passId);
  }
}

function openBooking(token, passId) {
  const response = http.get(`${BASE_URL}/api/v1/event-sessions/${SESSION_ID}/booking-context`, {
    headers: { ...headers(token), 'X-Queue-Pass': passId || '' },
    tags: { name: 'booking_context' },
  });
  check(response, { 'booking-context 200': (r) => r.status === 200 });
}

function browse(iteration) {
  const response = http.get(`${BASE_URL}/api/v1/events/${EVENT_SLUG}`, {
    headers: headers(tokenFor(iteration)),
    tags: { name: 'event_detail' },
  });
  check(response, { 'event 200': (r) => r.status === 200 });
}

function tokenFor(iteration) {
  const sub = `de30${runHex.slice(0, 4)}-${runHex.slice(4, 8)}-4000-8000-${String(iteration).padStart(12, '0')}`;
  const claims = encoding.b64encode(
    JSON.stringify({
      sub,
      jti: `${sub}-demo`,
      role: 'BUYER',
      exp: Math.floor(Date.now() / 1000) + 3 * 3600,
    }),
    'rawurl',
  );
  const signature = crypto.hmac('sha256', JWT_SECRET, `${jwtHeader}.${claims}`, 'base64rawurl');
  return `${jwtHeader}.${claims}.${signature}`;
}

function headers(token) {
  return {
    'Content-Type': 'application/json',
    'User-Agent': 'tickeasy-defense-demo-k6',
    Authorization: `Bearer ${token}`,
  };
}

function data(response) {
  try {
    return response.json('data');
  } catch (_) {
    return null;
  }
}

/** Số giả ngẫu nhiên trong [0, 1) cố định theo lượt, để tỷ lệ các loại request ổn định. */
function fraction(iteration) {
  return (((iteration + 1) * 2654435761) >>> 0) / 4294967296;
}

function required(name) {
  const value = __ENV[name];
  if (!value) throw new Error(`${name} là bắt buộc`);
  return value;
}

function positiveInt(name, fallback) {
  const value = Number(__ENV[name] || fallback);
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} phải là số nguyên dương`);
  return value;
}
