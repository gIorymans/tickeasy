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

function loginAll(count, email, password) {
  const tokens = [];
  for (let start = 1; start <= count; start += BATCH) {
    const requests = [];
    for (let n = start; n < Math.min(start + BATCH, count + 1); n++) {
      requests.push(['POST', `${BASE_URL}/api/v1/sessions`, JSON.stringify({ email: email(n), password }),
        { headers: jsonHeaders(), tags: { name: 'login' } }]);
    }
    for (const response of http.batch(requests)) {
      const token = response.status === 200 ? body(response).data?.accessToken : null;
      if (!token) throw new Error(`Login failed at batch ${start}: ${response.status} ${response.body}`);
      tokens.push(token);
    }
  }
  return tokens;
}

export function setup() {
  const password = __ENV.PASSWORD;
  if (!password) throw new Error('PASSWORD of the load-test accounts is required');
  return {
    tokens: loginAll(manifest.accounts, (n) => `lt${String(n).padStart(5, '0')}@loadtest.invalid`, password),
    // TT05: one check-in device per staff account.
    staffTokens: loginAll(manifest.staff || 0, (n) => `st${String(n).padStart(3, '0')}@loadtest.invalid`, password),
  };
}

export default function () {}

export function handleSummary(data) {
  const tokens = data.setup_data ? data.setup_data.tokens : [];
  const staffTokens = data.setup_data ? data.setup_data.staffTokens : [];
  return {
    stdout: `Logged in ${tokens.length} buyers and ${staffTokens.length} check-in staff\n`,
    [__ENV.TOKENS || '/work/tokens.json']: JSON.stringify({ createdAt: new Date().toISOString(), tokens, staffTokens }),
  };
}
