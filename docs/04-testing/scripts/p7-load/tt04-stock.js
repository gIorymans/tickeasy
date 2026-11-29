// TT04 / NFR03: REQUESTS buyers (default 1000, each its own account) try to hold 1 ticket of the
// scarce session (stock 50) at the same moment. Exactly `stock` holds may succeed; every other
// answer must be a clean "sold out", never a 5xx. Run `seed-job.sh reconcile` right after: Redis
// stock and the orders must agree and nothing may be oversold.
//   k6 run -e REQUESTS=1000 tt04-stock.js
import { check } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { Counter } from 'k6/metrics';
import { BASE_URL, body, jsonHeaders, loadTokens, manifest } from './lib.js';

const tokens = loadTokens();
const requests = Number(__ENV.REQUESTS || 1000);
if (requests > tokens.length) throw new Error(`Only ${tokens.length} accounts for ${requests} buyers`);
const scarce = manifest.scarce;

const held = new Counter('tt04_held');
const soldOut = new Counter('tt04_sold_out');
const unexpected = new Counter('tt04_unexpected');

export const options = {
  scenarios: {
    burst: { executor: 'per-vu-iterations', vus: requests, iterations: 1, maxDuration: '2m' },
  },
  thresholds: {
    tt04_held: [`count==${scarce.stock}`],
    tt04_unexpected: ['count==0'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  insecureSkipTLSVerify: true,
  tags: { run_id: __ENV.RUN_ID || 'manual' },
};

export default function () {
  // Accounts from the end of the list, away from the ones TT03 starts with.
  const token = tokens[tokens.length - exec.vu.idInTest];
  const response = http.post(`${BASE_URL}/api/v1/reservations`, JSON.stringify({
    sessionId: scarce.sessionId, gaItems: [{ ticketTypeId: scarce.ticketTypeId, quantity: 1 }],
  }), { headers: jsonHeaders(token), tags: { name: 'reserve' }, timeout: '30s' });
  if (response.status === 201) held.add(1);
  else if (response.status === 409) soldOut.add(1);
  else unexpected.add(1, { status: String(response.status), code: String(body(response).code) });
  check(response, { '201 or 409': (r) => r.status === 201 || r.status === 409 });
}
