// k6 script for the waiting room load test. See s1-waiting-room-load-case.md.
// Every iteration is a different account, so nothing is answered from an existing entry and the
// per-account rate limit on proxied routes does not hide the behaviour under test.
import crypto from 'k6/crypto';
import encoding from 'k6/encoding';
import exec from 'k6/execution';
import http from 'k6/http';
import {Rate} from 'k6/metrics';

const baseUrl = __ENV.BASE_URL;
const jwtSecret = __ENV.JWT_SECRET;
const runId = __ENV.RUN_ID;
const sessionId = __ENV.SESSION_ID;
const scenario = __ENV.SCENARIO;
const rate = Number(__ENV.RATE);
const seconds = Number(__ENV.DURATION_SECONDS);

const expected = {
  join_queued: {status: 201, field: 'WAITING'},
  join_admitted: {status: 201, field: 'ADMITTED'},
  gate_rejected: {status: 403, code: 'GATEWAY_ADMISSION_REQUIRED'},
};
const validResponses = new Rate('valid_responses');

export const options = {
  scenarios: {
    load: {
      executor: 'constant-arrival-rate',
      rate,
      timeUnit: '1s',
      duration: `${seconds}s`,
      preAllocatedVUs: Math.max(50, rate),
      maxVUs: Math.max(200, rate * 4),
      gracefulStop: '15s',
    },
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'p(99)', 'max'],
  discardResponseBodies: false,
};

const header = encoding.b64encode(JSON.stringify({alg: 'HS256'}), 'rawurl');

function tokenFor(accountId) {
  const claims = encoding.b64encode(
    JSON.stringify({
      sub: accountId,
      jti: `${runId}-${accountId}`,
      exp: Math.floor(Date.now() / 1000) + 3600,
      role: 'BUYER',
    }),
    'rawurl',
  );
  const signature = crypto.hmac('sha256', jwtSecret, `${header}.${claims}`, 'base64rawurl');
  return `${header}.${claims}.${signature}`;
}

export default function () {
  const accountId = `${runId}-${exec.scenario.iterationInTest}`;
  const headers = {Authorization: `Bearer ${tokenFor(accountId)}`, 'Content-Type': 'application/json'};
  const want = expected[scenario];
  let response;
  if (scenario === 'gate_rejected') {
    response = http.get(`${baseUrl}/api/v1/event-sessions/${sessionId}/booking-context`, {headers});
  } else {
    response = http.post(`${baseUrl}/api/v1/waiting-room-entries`, JSON.stringify({sessionId}), {headers});
  }
  let valid = response.status === want.status;
  if (valid) {
    const body = response.json();
    valid = want.code ? body.code === want.code : body.data.status === want.field;
  }
  validResponses.add(valid);
}
