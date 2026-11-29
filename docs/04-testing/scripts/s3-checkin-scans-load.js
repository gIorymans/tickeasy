import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';
import { Counter, Rate, Trend } from 'k6/metrics';

/**
 * Sprint 3 — NFR04 Load Test: POST /api/v1/checkin-scans via API Gateway (50 -> 200 VU)
 *
 * Mục tiêu NFR04: Thời gian phản hồi < 1 giây (1000 ms) cho mỗi lượt quét vé online
 * với nhiều thiết bị soát vé đồng thời trong cùng một suất diễn.
 *
 * Yêu cầu biến môi trường:
 *   DATA_FILE     : Đường dẫn tới file JSON manifest gồm { eventId, sessionId, staffTokens[], tickets[{ id, qrSecretHash }] }
 *   BASE_URL      : Địa chỉ API Gateway (mặc định: http://127.0.0.1:8080)
 *   SLEEP_SECONDS : Thời gian nghỉ giữa các lượt quét của mỗi VU (mặc định: 0.5 giây)
 *
 * Lưu ý Gateway Rate Limit:
 *   Mặc định api-gateway giới hạn 50 req/s/USER (key-type: USER).
 *   Kịch bản phân bổ VU vòng tròn (round-robin) qua pool nhiều tài khoản CHECKIN_STAFF
 *   trong staffTokens để tránh chạm ngưỡng 429 của Gateway khi chạy 50 -> 200 VU.
 */

const DATA_FILE = __ENV.DATA_FILE;
if (!DATA_FILE) {
  throw new Error('DATA_FILE environment variable is required');
}

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8080').replace(/\/$/, '');
const SLEEP_SECONDS = Number(__ENV.SLEEP_SECONDS !== undefined ? __ENV.SLEEP_SECONDS : 0.5);
const QR_STEP_SECONDS = 30;

function readManifest() {
  return JSON.parse(open(DATA_FILE).replace(/^\uFEFF/, ''));
}

const manifestMeta = new SharedArray('manifest_meta', () => {
  const data = readManifest();
  return [
    {
      eventId: data.eventId,
      sessionId: data.sessionId,
      staffTokens: data.staffTokens,
    },
  ];
});

const tickets = new SharedArray('tickets', () => readManifest().tickets);

const { eventId, sessionId, staffTokens } = manifestMeta[0];
if (!eventId || !sessionId || !staffTokens || staffTokens.length === 0 || tickets.length === 0) {
  throw new Error('DATA_FILE manifest must contain eventId, sessionId, staffTokens[], and tickets[]');
}

const validCheckinRate = new Rate('valid_checkin_response');
const scanDuration = new Trend('checkin_scan_duration', true);
const acceptedCount = new Counter('checkin_accepted');
const alreadyCheckedInCount = new Counter('checkin_already_checked_in');
const rateLimitedCount = new Counter('checkin_rate_limited_429');
const otherErrorCount = new Counter('checkin_other_errors');

export const options = {
  stages: [
    { duration: '10s', target: 50 },
    { duration: '20s', target: 50 },
    { duration: '10s', target: 100 },
    { duration: '20s', target: 100 },
    { duration: '10s', target: 200 },
    { duration: '30s', target: 200 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<1000', 'p(99)<1000'],
    checkin_scan_duration: ['p(95)<1000', 'p(99)<1000'],
    http_req_failed: ['rate<0.01'],
    valid_checkin_response: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

function generateUuidV4() {
  const bytes = new Uint8Array(crypto.randomBytes(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [];
  for (let i = 0; i < 16; i += 1) {
    hex.push(bytes[i].toString(16).padStart(2, '0'));
  }
  return (
    `${hex[0]}${hex[1]}${hex[2]}${hex[3]}-` +
    `${hex[4]}${hex[5]}-` +
    `${hex[6]}${hex[7]}-` +
    `${hex[8]}${hex[9]}-` +
    `${hex[10]}${hex[11]}${hex[12]}${hex[13]}${hex[14]}${hex[15]}`
  );
}

function buildDynamicQr(ticket) {
  const step = Math.floor(Date.now() / 1000 / QR_STEP_SECONDS);
  const tid = ticket.id.toLowerCase();
  const sig = crypto.hmac('sha256', ticket.qrSecretHash, `${tid}${step}`, 'base64rawurl');
  return `${tid}.${step}.${sig}`;
}

export default function () {
  const iter = exec.scenario.iterationInTest;
  const ticket = tickets[iter % tickets.length];
  const token = staffTokens[(exec.vu.idInTest - 1) % staffTokens.length];

  const payload = JSON.stringify({
    scanId: generateUuidV4(),
    eventId,
    sessionId,
    method: 'QR_SCAN',
    qrPayload: buildDynamicQr(ticket),
    scannedAt: new Date().toISOString(),
  });

  const res = http.post(`${BASE_URL}/api/v1/checkin-scans`, payload, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    timeout: '10s',
    tags: { name: 'POST /api/v1/checkin-scans' },
  });

  scanDuration.add(res.timings.duration);

  let ok = false;
  if (res.status === 429) {
    rateLimitedCount.add(1);
  } else if (res.status === 200) {
    try {
      const body = res.json();
      if (body && body.success === true && body.data) {
        const result = body.data.result;
        if (result === 'ACCEPTED') {
          acceptedCount.add(1);
          ok = true;
        } else if (result === 'ALREADY_CHECKED_IN') {
          alreadyCheckedInCount.add(1);
          ok = true;
        } else {
          otherErrorCount.add(1);
        }
      } else {
        otherErrorCount.add(1);
      }
    } catch (_) {
      otherErrorCount.add(1);
    }
  } else {
    otherErrorCount.add(1);
  }

  validCheckinRate.add(ok);
  check(res, {
    'HTTP 200': (r) => r.status === 200,
    'business result ACCEPTED or ALREADY_CHECKED_IN': () => ok,
    'latency < 1000ms (NFR04)': (r) => r.timings.duration < 1000,
  });

  if (SLEEP_SECONDS > 0) {
    sleep(SLEEP_SECONDS);
  }
}
