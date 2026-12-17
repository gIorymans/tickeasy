// Tải demo giành ghế: người mua ảo qua phòng chờ rồi tranh nhau giữ ghế của một suất có sơ đồ ghế
// (khoảng 200 ghế), trong lúc người thuyết trình chọn ghế trên Web App và có thể bị giành mất.
// Không ai thanh toán: mỗi chỗ giữ được trả lại sau HOLD_MIN-HOLD_MAX giây, nên ghế liên tục bị chiếm
// rồi nhả ra và không ghế nào bị bán bởi tải ảo. Giữ chỗ chỉ nằm trong Redis của Booking.
//
// Hai kịch bản chạy song song:
//   - buyers (BUYER_RATE người/giây): mỗi lượt là một người mua đi trọn luồng thật: vào phòng chờ, đợi
//     tới lượt, mở trang chọn vé (booking-context kèm X-Queue-Pass), xem sơ đồ ghế. HOLD_SHARE % trong
//     số đó giành ghế: chọn 1-2 ghế liền nhau còn trống, nghiêng về vùng ghế đẹp (HOT_SHARE % lượt nhắm
//     vào HOT_SEATS ghế gần sân khấu, giữa hàng), POST /reservations; bị giành (409) thì đọc lại sơ đồ
//     và thử ghế khác, tối đa RETRIES lần. Giữ được thì vừa giữ vừa xem sơ đồ như Web App rồi trả ghế
//     (DELETE). Khi số ghế đang giữ và đã bán chạm MAX_FILL % sức chứa, người mua chỉ xem rồi đi, để
//     người thuyết trình luôn còn ghế để giành. Những người còn lại xem sơ đồ vài lần rồi bỏ đi.
//   - crowd (CROWD_RATE lượt/giây, 0 để tắt): đám đông chỉ vào phòng chờ rồi bỏ đi, như demo phòng chờ,
//     để hàng đợi luôn có người (phòng chờ cho vào 100 người mỗi 5 giây). Hàng đợi chạm MAX_QUEUE thì
//     đám đông xem trang sự kiện thay vì vào thêm.
//
// Token tự ký bằng JWT_SECRET của Gateway như demo-load.js: mỗi người mua là một tài khoản ảo riêng, nên
// luật một chỗ giữ cho mỗi tài khoản trong một sự kiện không chặn tải.
//   k6 run -e SESSION_ID=... -e EVENT_SLUG=... -e JWT_SECRET=... demo-seats.js
import { check, sleep } from 'k6';
import crypto from 'k6/crypto';
import encoding from 'k6/encoding';
import exec from 'k6/execution';
import http from 'k6/http';
import { Counter } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://api-gateway:8080').replace(/\/$/, '');
const SESSION_ID = required('SESSION_ID');
const EVENT_SLUG = __ENV.EVENT_SLUG || '';
const JWT_SECRET = required('JWT_SECRET');
// Người mua mỗi phút (số nguyên), từ BUYER_RATE người/giây để chỉnh được 0,5 người/giây.
const BUYERS_PER_MINUTE = Math.max(1, Math.round(Number(__ENV.BUYER_RATE || 3) * 60));
const CROWD_RATE = Math.max(0, Math.round(Number(__ENV.CROWD_RATE || 25)));
const HOLD_SHARE = percent('HOLD_SHARE', 30);
const MAX_FILL = percent('MAX_FILL', 60);
const HOT_SHARE = percent('HOT_SHARE', 70);
const HOT_SEATS = positiveInt('HOT_SEATS', 40);
const HOLD_MIN = positiveInt('HOLD_MIN', 20);
const HOLD_MAX = Math.max(HOLD_MIN, positiveInt('HOLD_MAX', 60));
const RETRIES = positiveInt('RETRIES', 2);
const MAX_QUEUE = positiveInt('MAX_QUEUE', 300);
const MAX_WAIT = positiveInt('MAX_WAIT', 180);
const RAMP = positiveInt('RAMP', 30);
const DURATION = positiveInt('DURATION', 3600);
const RUN_ID = __ENV.RUN_ID || String(Date.now());

const scenarios = {
  buyers: {
    executor: 'constant-arrival-rate',
    exec: 'buyer',
    rate: BUYERS_PER_MINUTE,
    timeUnit: '1m',
    duration: `${DURATION}s`,
    // Một người mua sống 20-90 giây (đợi, xem, giữ ghế), nên cần khoảng 60 VU cho mỗi người/giây.
    preAllocatedVUs: Math.min(300, Math.ceil(BUYERS_PER_MINUTE / 60) * 40),
    maxVUs: Math.min(600, Math.ceil(BUYERS_PER_MINUTE / 60) * 120),
    gracefulStop: '0s',
  },
};
if (CROWD_RATE > 0) {
  scenarios.crowd = {
    executor: 'ramping-arrival-rate',
    exec: 'crowd',
    startRate: Math.min(5, CROWD_RATE),
    timeUnit: '1s',
    stages: [
      { target: CROWD_RATE, duration: `${RAMP}s` },
      { target: CROWD_RATE, duration: `${DURATION}s` },
    ],
    preAllocatedVUs: Math.max(10, CROWD_RATE),
    maxVUs: Math.max(30, CROWD_RATE * 3),
    gracefulStop: '0s',
  };
}

export const options = {
  scenarios,
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
  insecureSkipTLSVerify: true,
  tags: { run_id: RUN_ID },
};

const holdsOk = new Counter('demo_holds_ok');
const holdsTaken = new Counter('demo_holds_taken');
const holdsOther = new Counter('demo_holds_other');

const jwtHeader = encoding.b64encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), 'rawurl');
// 8 chữ số hex từ RUN_ID, để hai lần chạy không trùng tài khoản ảo.
const runHex = RUN_ID.split('')
  .reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  .toString(16)
  .padStart(8, '0');

// ---------- người mua ----------

/** Vùng ghế đẹp của suất, tính một lần cho mỗi VU vì sơ đồ ghế không đổi. */
let hotSeatIds = null;

export function buyer() {
  const token = tokenFor('b', exec.scenario.iterationInTest);
  const passId = waitForAdmission(token);
  if (passId === null) return;

  const context = http.get(`${BASE_URL}/api/v1/event-sessions/${SESSION_ID}/booking-context`, {
    headers: { ...headers(token), 'X-Queue-Pass': passId },
    tags: { name: 'booking_context' },
  });
  check(context, { 'booking-context 200': (r) => r.status === 200 });
  if (context.status !== 200) return;

  let seats = loadSeats(token);
  if (!seats) return;
  if (Math.random() * 100 >= HOLD_SHARE) {
    browse(token);
    return;
  }

  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    const chosen = pickSeats(seats);
    if (!chosen) {
      browse(token); // sơ đồ đã đủ người giữ (MAX_FILL) hoặc không còn ghế hợp lệ: chỉ xem rồi đi
      return;
    }
    sleep(1 + Math.random() * 2); // thời gian người thật nhìn sơ đồ và bấm chọn
    const response = http.post(
      `${BASE_URL}/api/v1/reservations`,
      JSON.stringify({ sessionId: SESSION_ID, seatIds: chosen }),
      { headers: { ...headers(token), 'X-Queue-Pass': passId }, tags: { name: 'hold' } },
    );
    if (response.status === 201) {
      holdsOk.add(1);
      keepThenRelease(token, data(response)?.reservationId);
      return;
    }
    if (response.status === 409) {
      holdsTaken.add(1); // ghế vừa bị người khác giữ: đọc lại sơ đồ rồi chọn ghế khác
    } else {
      holdsOther.add(1); // 400 ghế lẻ, 403 hết lượt phòng chờ...: thử lại với sơ đồ mới
      if (response.status === 403) return;
    }
    seats = loadSeats(token);
    if (!seats) return;
  }
}

/** Vào phòng chờ rồi đợi tới lượt; trả về vé vào (passId), chuỗi rỗng nếu phòng chờ tắt, null nếu bỏ cuộc. */
function waitForAdmission(token) {
  const joined = http.post(
    `${BASE_URL}/api/v1/waiting-room-entries`,
    JSON.stringify({ sessionId: SESSION_ID }),
    { headers: headers(token), tags: { name: 'join' } },
  );
  check(joined, { 'join 2xx': (r) => r.status === 200 || r.status === 201 });
  let entry = data(joined);
  if (!entry) return null;
  const deadline = Date.now() + MAX_WAIT * 1000;
  while (entry.status === 'WAITING') {
    if (Date.now() > deadline) return null;
    sleep(2);
    const response = http.get(`${BASE_URL}/api/v1/waiting-room-entries/${entry.entryId}`, {
      headers: headers(token),
      tags: { name: 'position' },
    });
    entry = data(response);
    if (!entry) return null;
  }
  return entry.status === 'ADMITTED' ? entry.passId || '' : null;
}

function loadSeats(token) {
  const response = http.get(`${BASE_URL}/api/v1/event-sessions/${SESSION_ID}/seats`, {
    headers: headers(token),
    tags: { name: 'seats' },
  });
  check(response, { 'seats 200': (r) => r.status === 200 });
  const seats = data(response);
  return Array.isArray(seats) && seats.length ? seats : null;
}

/** Người chỉ xem: nhìn sơ đồ thêm một hai lần (Web App làm mới sơ đồ) rồi bỏ đi. */
function browse(token) {
  const looks = 1 + Math.floor(Math.random() * 2);
  for (let i = 0; i < looks; i++) {
    sleep(3 + Math.random() * 3);
    loadSeats(token);
  }
}

/** Giữ ghế HOLD_MIN-HOLD_MAX giây, làm mới sơ đồ mỗi 5 giây như Web App, rồi trả ghế. */
function keepThenRelease(token, reservationId) {
  const until = Date.now() + (HOLD_MIN + Math.random() * (HOLD_MAX - HOLD_MIN)) * 1000;
  while (Date.now() < until) {
    sleep(Math.min(5, Math.max(0.1, (until - Date.now()) / 1000)));
    if (Date.now() < until) loadSeats(token);
  }
  if (!reservationId) return;
  const response = http.del(`${BASE_URL}/api/v1/reservations/${reservationId}`, null, {
    headers: headers(token),
    tags: { name: 'release' },
  });
  check(response, { 'release 200': (r) => r.status === 200 });
}

/**
 * Chọn 1-2 ghế liền nhau còn trống, không để lại một ghế trống lẻ giữa ghế đã có người hoặc sát mép
 * hàng (Booking từ chối 400 BOOKING_ORPHAN_SEAT). Trả null khi sơ đồ đã đủ người giữ.
 */
function pickSeats(seats) {
  const taken = seats.filter((s) => s.status !== 'AVAILABLE').length;
  if (taken * 100 >= seats.length * MAX_FILL) return null;

  const rows = {};
  for (const s of seats) {
    if (s.rowLabel == null || s.colNumber == null) continue;
    const key = `${s.zoneId}|${s.rowLabel}`;
    (rows[key] = rows[key] || {})[s.colNumber] = s;
  }
  if (!hotSeatIds) hotSeatIds = hotSeats(seats, rows);

  const available = seats.filter((s) => s.status === 'AVAILABLE');
  const hot = available.filter((s) => hotSeatIds[s.seatId]);
  const pool = hot.length && Math.random() * 100 < HOT_SHARE ? hot : available;
  if (!pool.length) return null;

  for (let tries = 0; tries < 10; tries++) {
    const first = pool[Math.floor(Math.random() * pool.length)];
    const row = rows[`${first.zoneId}|${first.rowLabel}`];
    if (!row) return [first.seatId]; // ghế không có hàng/cột: Booking không xét ghế lẻ
    const free = (col) => row[col] && row[col].status === 'AVAILABLE';
    let cols = [first.colNumber];
    if (Math.random() < 0.5) {
      if (free(first.colNumber + 1)) cols.push(first.colNumber + 1);
      else if (free(first.colNumber - 1)) cols.unshift(first.colNumber - 1);
    }
    // Chừa một ghế lẻ ở bên nào thì lấy luôn ghế đó (tối đa 3 ghế), không được thì chọn chỗ khác.
    for (let fix = 0; fix < 2; fix++) {
      const lo = cols[0];
      const hi = cols[cols.length - 1];
      if (free(lo - 1) && !free(lo - 2)) cols.unshift(lo - 1);
      else if (free(hi + 1) && !free(hi + 2)) cols.push(hi + 1);
      else break;
    }
    const lo = cols[0];
    const hi = cols[cols.length - 1];
    const orphan = (free(lo - 1) && !free(lo - 2)) || (free(hi + 1) && !free(hi + 2));
    if (!orphan && cols.length <= 3) return cols.map((c) => row[c].seatId);
  }
  return null;
}

/**
 * HOT_SEATS ghế đẹp nhất: hàng đầu (thứ tự nhãn hàng trong khu) và gần giữa hàng. Hàng đầu được coi là
 * gần sân khấu nhất.
 */
function hotSeats(seats, rows) {
  const rowOrder = {};
  const byZone = {};
  for (const key of Object.keys(rows)) {
    const [zone, label] = key.split('|');
    (byZone[zone] = byZone[zone] || []).push(label);
  }
  for (const zone of Object.keys(byZone)) {
    byZone[zone]
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .forEach((label, i) => (rowOrder[`${zone}|${label}`] = i));
  }
  const scored = [];
  for (const [key, row] of Object.entries(rows)) {
    const cols = Object.keys(row).map(Number);
    const center = (Math.min(...cols) + Math.max(...cols)) / 2;
    for (const col of cols) scored.push([rowOrder[key] * 3 + Math.abs(col - center), row[col].seatId]);
  }
  scored.sort((a, b) => a[0] - b[0]);
  const result = {};
  for (const [, id] of scored.slice(0, HOT_SEATS)) result[id] = true;
  return result;
}

// ---------- đám đông ----------

// Trạng thái riêng của mỗi VU đám đông: độ dài hàng đợi thấy ở lần vào gần nhất.
let lastQueue = 0;
let lastQueueAt = 0;

export function crowd() {
  const iteration = exec.scenario.iterationInTest;
  const queueFull = lastQueue >= MAX_QUEUE && Date.now() - lastQueueAt < 3000;
  if (queueFull && EVENT_SLUG) {
    const response = http.get(`${BASE_URL}/api/v1/events/${EVENT_SLUG}`, {
      headers: headers(tokenFor('c', iteration)),
      tags: { name: 'event_detail' },
    });
    check(response, { 'event 200': (r) => r.status === 200 });
    return;
  }
  const response = http.post(
    `${BASE_URL}/api/v1/waiting-room-entries`,
    JSON.stringify({ sessionId: SESSION_ID }),
    { headers: headers(tokenFor('c', iteration)), tags: { name: 'crowd_join' } },
  );
  check(response, { 'crowd join 2xx': (r) => r.status === 200 || r.status === 201 });
  const entry = data(response);
  if (!entry) return;
  lastQueueAt = Date.now();
  lastQueue = entry.status === 'WAITING' ? entry.position || 0 : 0;
}

// ---------- tiện ích ----------

/** Tài khoản ảo: kind 'b' người mua, 'c' đám đông, để hai kịch bản không trùng id. */
function tokenFor(kind, iteration) {
  const prefix = kind === 'b' ? 'de31' : 'de32';
  const sub = `${prefix}${runHex.slice(0, 4)}-${runHex.slice(4, 8)}-4000-8000-${String(iteration).padStart(12, '0')}`;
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

function percent(name, fallback) {
  const value = Number(__ENV[name] ?? fallback);
  if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error(`${name} phải từ 0 tới 100`);
  return value;
}
