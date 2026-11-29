// Shared settings of the phase 7 k6 scripts (README.md). One run is one load level: RATE requests
// per second for DURATION seconds, so every level and repetition gets its own summary.
import { SharedArray } from 'k6/data';

export const BASE_URL = (__ENV.BASE_URL || 'https://api.tickeasy.io.vn').replace(/\/$/, '');
export const RATE = Number(__ENV.RATE || 10);
export const DURATION = Number(__ENV.DURATION || 60);
const manifestPath = __ENV.MANIFEST || '/work/manifest.json';
const tokensPath = __ENV.TOKENS || '/work/tokens.json';

if (!Number.isInteger(RATE) || RATE < 1 || !Number.isInteger(DURATION) || DURATION < 1) {
  throw new Error('RATE and DURATION must be positive integers');
}

export const manifest = JSON.parse(open(manifestPath));

/** Access tokens written by login.js, index n-1 belongs to account n. */
export function loadTokens() {
  return new SharedArray('tokens', () => JSON.parse(open(tokensPath)).tokens);
}

/** Access tokens of the check-in staff accounts, one per scanning device. */
export function loadStaffTokens() {
  return new SharedArray('staffTokens', () => JSON.parse(open(tokensPath)).staffTokens || []);
}

/**
 * Open model: `rate` iterations per second whatever the response time, as buyers at a sale do
 * not wait for each other. VUs grow up to maxVUs when responses slow down; a dropped iteration
 * means k6 itself ran out of VUs, which makes the run invalid.
 */
export function arrivalOptions(rate, thresholds) {
  return {
    scenarios: {
      load: {
        executor: 'constant-arrival-rate',
        rate,
        timeUnit: '1s',
        duration: `${DURATION}s`,
        preAllocatedVUs: Number(__ENV.PRE_VUS || Math.max(50, Math.ceil(rate / 2))),
        maxVUs: Number(__ENV.MAX_VUS || Math.max(200, rate * 3)),
        gracefulStop: '30s',
      },
    },
    thresholds: { ...thresholds, http_req_failed: ['rate<0.001'], dropped_iterations: ['count==0'] },
    summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
    // Traefik serves the Cloudflare origin certificate, which no public CA signs.
    insecureSkipTLSVerify: true,
    discardResponseBodies: false,
    tags: { run_id: __ENV.RUN_ID || 'manual' },
  };
}

export function jsonHeaders(token) {
  const headers = { 'Content-Type': 'application/json', 'User-Agent': 'tickeasy-loadtest-k6' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** Same input sequence on every run, independent of VU scheduling. */
export function pick(items, iteration) {
  const random = ((iteration + 1) * 1664525 + 1013904223) >>> 0;
  return items[random % items.length];
}

export function body(response) {
  try {
    return response.json();
  } catch (_) {
    return {};
  }
}
