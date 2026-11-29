// TT03 / NFR02: the write path of a purchase, p95 under 500 ms for each step:
// hold 1 GA ticket, set the recipient, apply the voucher, create the order (no payment: the
// payment gateway is outside the system and NFR02 does not cover it).
//   k6 run -e RATE=1000 -e DURATION=120 -e OFFSET=0 tt03-checkout.js
//
// RATE counts HTTP requests, so a run makes RATE / 4 purchases per second. Each purchase uses an
// (account, event) pair no earlier purchase used: an account may hold one reservation per event
// and at most 4 tickets of it. OFFSET is the number of purchases earlier runs made (run.sh keeps
// it); the seed has accounts x bookable events pairs in all.
import { check } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { BASE_URL, RATE, arrivalOptions, body, jsonHeaders, loadTokens, manifest } from './lib.js';

const tokens = loadTokens();
const offset = Number(__ENV.OFFSET || 0);
const pairs = tokens.length * manifest.bookable.length;

export const options = arrivalOptions(Math.max(1, Math.round(RATE / 4)), {
  'http_req_duration{name:reserve}': ['p(95)<500'],
  'http_req_duration{name:recipient}': ['p(95)<500'],
  'http_req_duration{name:voucher}': ['p(95)<500'],
  'http_req_duration{name:order}': ['p(95)<500'],
});

export default function () {
  const purchase = offset + exec.scenario.iterationInTest;
  if (purchase >= pairs) exec.test.abort(`All ${pairs} account/event pairs are used: seed again`);
  const account = purchase % tokens.length;
  const target = manifest.bookable[Math.floor(purchase / tokens.length)];
  const token = tokens[account];
  const params = (name, extra) => ({ headers: { ...jsonHeaders(token), ...extra }, tags: { name }, timeout: '10s' });

  const hold = http.post(`${BASE_URL}/api/v1/reservations`, JSON.stringify({
    sessionId: target.sessionId, gaItems: [{ ticketTypeId: target.ticketTypeId, quantity: 1 }],
  }), params('reserve'));
  const reservationId = body(hold).data?.reservationId;
  if (!check(hold, { 'reserve 201': (r) => r.status === 201 && reservationId })) return;

  const email = `lt${String(account + 1).padStart(5, '0')}@loadtest.invalid`;
  const recipient = http.put(`${BASE_URL}/api/v1/reservations/${reservationId}/recipient`,
    JSON.stringify({ fullName: 'Loadtest Buyer', email, phone: '0912345678' }), params('recipient'));
  if (!check(recipient, { 'recipient 200': (r) => r.status === 200 })) return;

  const voucher = http.put(`${BASE_URL}/api/v1/reservations/${reservationId}/voucher`,
    JSON.stringify({ code: manifest.voucherCode }), params('voucher'));
  if (!check(voucher, { 'voucher 200': (r) => r.status === 200 })) return;

  const order = http.post(`${BASE_URL}/api/v1/orders`, JSON.stringify({ reservationId }),
    params('order', { 'Idempotency-Key': `p7-${__ENV.RUN_ID || 'manual'}-${purchase}` }));
  check(order, { 'order 201': (r) => r.status === 201 && body(r).data?.status === 'PENDING_PAYMENT' });
}
