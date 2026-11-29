// Logs every seeded account in once and writes /work/tokens.json for tt02/tt03/tt04 (README.md
// step 4). Run it while the load-test overrides are on: rate limit off, tokens valid for 4 hours.
//   k6 run -e PASSWORD=... login.js
import http from 'k6/http';
import { BASE_URL, body, jsonHeaders, manifest } from './lib.js';

const BATCH = Number(__ENV.BATCH || 40);

export const options = {
  setupTimeout: '30m',
  vus: 1,
  iterations: 1,
  insecureSkipTLSVerify: true,
};

export function setup() {
  const password = __ENV.PASSWORD;
  if (!password) throw new Error('PASSWORD of the load-test accounts is required');
  const tokens = [];
  for (let start = 1; start <= manifest.accounts; start += BATCH) {
    const requests = [];
    for (let n = start; n < Math.min(start + BATCH, manifest.accounts + 1); n++) {
      const email = `lt${String(n).padStart(5, '0')}@loadtest.invalid`;
      requests.push(['POST', `${BASE_URL}/api/v1/sessions`, JSON.stringify({ email, password }),
        { headers: jsonHeaders(), tags: { name: 'login' } }]);
    }
    for (const response of http.batch(requests)) {
      const token = response.status === 200 ? body(response).data?.accessToken : null;
      if (!token) throw new Error(`Login failed at batch ${start}: ${response.status} ${response.body}`);
      tokens.push(token);
    }
  }
  return { tokens };
}

export default function () {}

export function handleSummary(data) {
  const tokens = data.setup_data ? data.setup_data.tokens : [];
  return {
    stdout: `Logged in ${tokens.length} accounts\n`,
    [__ENV.TOKENS || '/work/tokens.json']: JSON.stringify({ createdAt: new Date().toISOString(), tokens }),
  };
}
