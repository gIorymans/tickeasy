import http from 'k6/http';
import { check } from 'k6';
import execution from 'k6/execution';
import { SharedArray } from 'k6/data';
import { Rate, Counter, Trend } from 'k6/metrics';

const datasetPath = __ENV.DATA_FILE;
if (!datasetPath) throw new Error('DATA_FILE must point to the seed manifest');
function readDataset() {
  return JSON.parse(open(datasetPath).replace(/^\uFEFF/, '').replace(/^\xEF\xBB\xBF/, ''));
}
const events = new SharedArray('events', () => readDataset().publicEvents);
const lists = new SharedArray('lists', () => readDataset().listCases);
const suggestions = new SharedArray('suggestions', () => readDataset().suggestions);
const prefix = readDataset().slugPrefix;
const endpoint = __ENV.ENDPOINT || 'list';
const rate = Number(__ENV.TARGET_RPS || 10);
const seconds = Number(__ENV.DURATION_SECONDS || 30);
const mode = __ENV.MODE || 'Smoke';
const distribution = __ENV.DISTRIBUTION || 'uniform';
if (!['list', 'suggestions', 'detail'].includes(endpoint)) throw new Error('Invalid endpoint');
if (!['Smoke', 'Measure'].includes(mode)) throw new Error('Invalid mode');
if (!['uniform', 'hot'].includes(distribution)) throw new Error('Invalid distribution');
if (!Number.isInteger(rate) || rate < 1 || !Number.isInteger(seconds) || seconds < 1) throw new Error('Invalid load');
if (!events.length || !lists.length || !suggestions.length) throw new Error('Empty manifest');

http.setResponseCallback(http.expectedStatuses(200));
const valid = new Rate('valid_responses');
const starts = new Counter('request_starts');
const successes = new Counter('successful_requests');
const successLatency = new Trend('successful_duration', true);
const thresholds = {
  valid_responses: ['rate==1'],
  http_req_failed: ['rate<0.001'],
  dropped_iterations: ['count==0'],
  // Arrival-rate scheduling can include one request exactly on the duration boundary.
  request_starts: [`count>=${rate * seconds}`, `count<=${rate * seconds + 1}`],
};
if (mode === 'Measure') {
  thresholds.http_req_duration = ['p(95)<200'];
  thresholds.successful_duration = ['p(95)<200'];
}
export const options = {
  scenarios: {read: {executor: 'constant-arrival-rate', rate, timeUnit: '1s', duration: `${seconds}s`,
    preAllocatedVUs: Number(__ENV.PREALLOCATED_VUS || Math.max(20, Math.ceil(rate * 0.5))),
    maxVUs: Number(__ENV.MAX_VUS || Math.max(40, rate * 2)), gracefulStop: '15s'}},
  thresholds,
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'p(99)', 'max'],
  systemTags: ['status', 'method', 'name', 'scenario', 'expected_response', 'error_code'],
  tags: {endpoint, environment: __ENV.ENVIRONMENT || 'dev', run_id: __ENV.RUN_ID || 'manual'},
  maxRedirects: 0,
};

function choose(items, iteration) {
  // A fixed arithmetic sequence makes the input mix independent of VU scheduling.
  const random = ((iteration + 1) * 1664525 + 1013904223) >>> 0;
  if (distribution === 'hot' && items.length > 1) {
    const hotSize = Math.max(1, Math.ceil(items.length * 0.2));
    if (random % 10 < 8) return items[Math.floor(random / 10) % hotSize];
    return items[hotSize + Math.floor(random / 10) % (items.length - hotSize)];
  }
  return items[Math.floor(random / 10) % items.length];
}

export default function () {
  const iteration = execution.scenario.iterationInTest;
  const base = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
  let path, selected;
  if (endpoint === 'list') {
    selected = choose(lists, iteration);
    path = `/api/v1/events?${selected.query}`;
  } else if (endpoint === 'suggestions') {
    selected = choose(suggestions, iteration);
    path = `/api/v1/events/suggestions?q=${encodeURIComponent(selected)}&limit=10`;
  } else {
    selected = choose(events, iteration);
    path = `/api/v1/events/${selected.slug}`;
  }
  starts.add(1);
  const response = http.get(base + path, {timeout: '10s', tags: {name: endpoint}});
  let correct = false;
  try {
    const body = response.json();
    correct = response.status === 200 && body.success === true;
    if (endpoint === 'detail') correct = correct && body.data.slug === selected.slug && body.data.id === selected.id;
    if (endpoint === 'suggestions') correct = correct && Array.isArray(body.data) && body.data.length > 0
      && body.data.length <= 10 && body.data.every(e => e.slug.startsWith(prefix)
        && e.name.en.toLowerCase().startsWith(selected.toLowerCase()));
    if (endpoint === 'list') correct = correct && body.data.totalElements === selected.expectedTotal
      && body.data.page === selected.page && body.data.size === selected.size
      && body.data.content.length === Math.min(selected.size, selected.expectedTotal - selected.page * selected.size)
      && body.data.content.every(e => e.slug.startsWith(prefix) && e.venue.city.code === selected.city
        && e.category.slug === selected.category && e.status === 'PUBLISHED');
    if (endpoint === 'list' && correct) {
      const descending = selected.query.includes('sort=-minPrice');
      correct = body.data.content.every((event, index, items) => index === 0
        || (descending ? items[index - 1].minPrice >= event.minPrice : items[index - 1].minPrice <= event.minPrice));
    }
  } catch (_) { correct = false; }
  valid.add(correct);
  check(response, {'response matches fixture contract': () => correct});
  if (correct) { successes.add(1); successLatency.add(response.timings.duration); }
}
