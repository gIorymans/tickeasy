// TT01 / NFR01: one public read API at RATE requests per second, p95 under 200 ms.
//   k6 run -e ENDPOINT=list|suggestions|detail -e RATE=1000 -e DURATION=120 tt01-read.js
import { check } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { BASE_URL, RATE, arrivalOptions, body, jsonHeaders, manifest, pick } from './lib.js';

const endpoint = __ENV.ENDPOINT || 'list';
if (!['list', 'suggestions', 'detail'].includes(endpoint)) throw new Error('ENDPOINT: list, suggestions or detail');

// Every filter combination the web app sends from the home and search pages.
const listQueries = [];
for (const city of manifest.cities) {
  for (const category of manifest.categorySlugs) {
    for (const sort of ['minPrice', '-minPrice', 'nextSessionStartsAt']) {
      for (const page of [0, 1]) listQueries.push(`city=${city}&category=${category}&sort=${sort}&page=${page}&size=12`);
    }
  }
}
listQueries.push('upcoming=true&page=0&size=12', 'featured=true&page=0&size=12', 'q=loadtest&page=0&size=12');

export const options = arrivalOptions(RATE, { [`http_req_duration{name:${endpoint}}`]: ['p(95)<200'] });

export default function () {
  const iteration = exec.scenario.iterationInTest;
  let path;
  if (endpoint === 'list') path = `/api/v1/events?${pick(listQueries, iteration)}`;
  else if (endpoint === 'suggestions') path = `/api/v1/events/suggestions?q=${encodeURIComponent(pick(manifest.keywords, iteration))}`;
  else path = `/api/v1/events/${pick(manifest.slugs, iteration)}`;

  const response = http.get(BASE_URL + path, { headers: jsonHeaders(), tags: { name: endpoint }, timeout: '10s' });
  check(response, { 'status 200 and success': (r) => r.status === 200 && body(r).success === true });
}
