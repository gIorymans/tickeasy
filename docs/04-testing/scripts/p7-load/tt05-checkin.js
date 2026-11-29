// TT05 / NFR04: online QR scans from many devices on one session at RATE scans per second,
// p95 under 1 s. Each scan goes Gateway -> Ticketing, which asks Identity (staff permission) and
// Catalog (session, gate hours) over gRPC, then records the scan.
//   k6 run -e RATE=1000 -e DURATION=120 tt05-checkin.js
//
// Tickets are scanned in order, so the first pass over the 50,000 seeded tickets is ACCEPTED and
// later scans are ALREADY_CHECKED_IN, like a guest scanned twice; both are correct answers.
// The QR is the dynamic one the Scanner App reads: {ticketId}.{30 s step}.{HMAC}. Offline
// scanning happens on the device and is not measured here (the app records it).
// After the runs: `seed-job.sh checkin` must show no ticket accepted twice.
import { check } from 'k6';
import crypto from 'k6/crypto';
import exec from 'k6/execution';
import http from 'k6/http';
import { Counter } from 'k6/metrics';
import { BASE_URL, RATE, arrivalOptions, body, jsonHeaders, loadStaffTokens, manifest } from './lib.js';

const staffTokens = loadStaffTokens();
if (staffTokens.length === 0) throw new Error('No staff tokens: run k6vm.sh login after seeding');
const { eventId, sessionId, tickets, qrSalt } = manifest.checkin;
const offset = Number(__ENV.OFFSET || 0);
const STEP_SECONDS = 30;

const accepted = new Counter('tt05_accepted');
const alreadyIn = new Counter('tt05_already_checked_in');
const unexpected = new Counter('tt05_unexpected');

export const options = arrivalOptions(RATE, { 'http_req_duration{name:scan}': ['p(95)<1000'] });

function ticketId(n) {
  return `1a7e71c7-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

function uuid4() {
  const b = new Uint8Array(crypto.randomBytes(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// The QR step comes from the clock, and the server accepts one step (30 s) of drift: a load
// generator whose clock is off by more would fail scans a real device would pass. setup() reads
// the server's Date header and every scan uses that time.
export function setup() {
  const response = http.get(`${BASE_URL}/api/v1/categories`, { headers: jsonHeaders(), tags: { name: 'clock' } });
  const server = Date.parse(response.headers.Date);
  return { clockOffsetMs: Number.isNaN(server) ? 0 : server - Date.now() };
}

function dynamicQr(id, clockOffsetMs) {
  const secret = crypto.sha256(`${qrSalt}${id}`, 'hex').slice(0, 40);
  const step = Math.floor((Date.now() + clockOffsetMs) / 1000 / STEP_SECONDS);
  return `${id}.${step}.${crypto.hmac('sha256', secret, `${id}${step}`, 'base64rawurl')}`;
}

export default function (data) {
  const scan = offset + exec.scenario.iterationInTest;
  const id = ticketId((scan % tickets) + 1);
  const token = staffTokens[scan % staffTokens.length];
  const response = http.post(`${BASE_URL}/api/v1/checkin-scans`, JSON.stringify({
    scanId: uuid4(), eventId, sessionId, method: 'QR_SCAN', qrPayload: dynamicQr(id, data.clockOffsetMs),
    scannedAt: new Date(Date.now() + data.clockOffsetMs).toISOString(),
  }), { headers: jsonHeaders(token), tags: { name: 'scan' }, timeout: '10s' });

  const result = response.status === 200 ? body(response).data?.result : null;
  if (result === 'ACCEPTED') accepted.add(1);
  else if (result === 'ALREADY_CHECKED_IN') alreadyIn.add(1);
  else unexpected.add(1, { status: String(response.status), result: String(result) });
  check(response, { 'scan ACCEPTED or ALREADY_CHECKED_IN': () => result === 'ACCEPTED' || result === 'ALREADY_CHECKED_IN' });
}
