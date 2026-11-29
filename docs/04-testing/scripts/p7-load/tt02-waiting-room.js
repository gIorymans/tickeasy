// TT02 / NFR02: buyers join the waiting room of one session at RATE requests per second, then
// read their position once. p95 under 500 ms for both.
//   k6 run -e RATE=1000 -e DURATION=120 -e WEBHOOK_SECRET=... tt02-waiting-room.js
//
// setup() switches the room on through the SigNoz alert webhook, as an alert would during a
// sale, and teardown() resolves the alert. An account that joins again gets its existing entry
// back (200 instead of 201), a cheaper path. So with JWT_SECRET every buyer is a fresh account
// with a token signed here, as the sprint 1 waiting room test did: the gateway only checks the
// signature, and the waiting room keys entries by account id. Without it the seeded tokens
// are reused once all of them joined.
// The SSE stream (/events) is not measured: k6 has no SSE client.
import { check } from 'k6';
import crypto from 'k6/crypto';
import encoding from 'k6/encoding';
import exec from 'k6/execution';
import http from 'k6/http';
import { BASE_URL, RATE, arrivalOptions, body, jsonHeaders, loadTokens, manifest } from './lib.js';

const tokens = __ENV.JWT_SECRET ? null : loadTokens();
const sessionId = manifest.room.sessionId;
const jwtHeader = encoding.b64encode(JSON.stringify({ alg: 'HS256' }), 'rawurl');

function tokenFor(iteration) {
  if (!__ENV.JWT_SECRET) return tokens[iteration % tokens.length];
  // 1a7e prefix like the seeded ids; the run id keeps runs apart.
  const runHex = (__ENV.RUN_ID || 'manual').split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16).padStart(8, '0');
  const sub = `1a7e${runHex.slice(0, 4)}-${runHex.slice(4, 8)}-4000-8000-${String(iteration).padStart(12, '0')}`;
  const claims = encoding.b64encode(JSON.stringify({
    sub, jti: `${sub}-p7`, role: 'BUYER', exp: Math.floor(Date.now() / 1000) + 3600,
  }), 'rawurl');
  const signature = crypto.hmac('sha256', __ENV.JWT_SECRET, `${jwtHeader}.${claims}`, 'base64rawurl');
  return `${jwtHeader}.${claims}.${signature}`;
}
const alertName = `loadtest-tt02-${__ENV.RUN_ID || 'manual'}`;

// Two requests per iteration, so RATE requests per second means RATE / 2 buyers per second.
export const options = arrivalOptions(Math.max(1, Math.round(RATE / 2)), {
  'http_req_duration{name:join}': ['p(95)<500'],
  'http_req_duration{name:position}': ['p(95)<500'],
});

function alert(status) {
  if (__ENV.SKIP_ALERT) return; // the room is switched by hand (admin UI or another caller)
  const secret = __ENV.WEBHOOK_SECRET;
  if (!secret) throw new Error('WEBHOOK_SECRET (waiting-room-webhook-secret) is required');
  const response = http.post(`${BASE_URL}/api/v1/internal/waiting-room/trigger`,
    JSON.stringify({ status, alert: alertName, sessionId }),
    { headers: { ...jsonHeaders(), Authorization: `Bearer ${secret}` }, tags: { name: 'alert' } });
  if (response.status !== 200) throw new Error(`Waiting room alert ${status} failed: ${response.status} ${response.body}`);
}

export function setup() {
  alert('firing');
}

export function teardown() {
  alert('resolved');
}

export default function () {
  const token = tokenFor(exec.scenario.iterationInTest);
  const join = http.post(`${BASE_URL}/api/v1/waiting-room-entries`, JSON.stringify({ sessionId }),
    { headers: jsonHeaders(token), tags: { name: 'join' }, timeout: '10s' });
  const entry = body(join).data;
  const joined = check(join, {
    'join 201 or 200': (r) => r.status === 201 || r.status === 200,
    'entry is queued or admitted': () => entry && ['WAITING', 'ADMITTED'].includes(entry.status),
  });
  if (!joined || !entry.entryId) return;
  const position = http.get(`${BASE_URL}/api/v1/waiting-room-entries/${entry.entryId}`,
    { headers: jsonHeaders(token), tags: { name: 'position' }, timeout: '10s' });
  check(position, { 'position 200': (r) => r.status === 200 });
}
