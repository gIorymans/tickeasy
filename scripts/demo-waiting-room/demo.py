#!/usr/bin/env python3
"""Dữ liệu và công cụ demo phòng chờ ảo trên môi trường local (hạ tầng infra/compose).

    demo.py seed                       tài khoản test, 2 sự kiện bật phòng chờ, chờ Booking nhận tồn kho
    demo.py status                     chế độ, độ dài hàng đợi, vé còn lại của các suất demo
    demo.py mode ON|OFF|AUTO [-e flash] admin bật/tắt phòng chờ (ON ghi đè cảnh báo SigNoz)
    demo.py alert firing|resolved [-e flash]   giả lập webhook cảnh báo SigNoz (chế độ AUTO)
    demo.py crowd 30 [-e flash] [--buy] đám đông ảo xếp hàng; --buy: được vào thì giữ vé luôn
    demo.py reset [-e flash]           xóa hàng đợi và trạng thái phòng chờ của suất (giữ nguyên tồn kho)
    demo.py cleanup                    xóa toàn bộ dữ liệu demo (chạy lại seed để có tồn kho mới)

Chỉ dùng thư viện chuẩn: ghi DB qua `docker exec` vào các container tickeasy-infra-*, gọi API qua
Gateway. Mọi bản ghi demo có id tiền tố de30… và trường demoFixture, nên cleanup chỉ xóa đúng chúng.
Người mua ảo dùng JWT tự ký bằng JWT_SECRET (Gateway chỉ kiểm chữ ký), không có tài khoản thật.
"""

import argparse
import base64
import hashlib
import hmac
import json
import random
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
import warnings
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MARKER = "waiting-room-demo-v1"
PASSWORD = "P@ssw0rd"
ORG_ID = "de30a900-0000-4000-8000-000000000001"
PG, MONGO, REDIS = "tickeasy-infra-postgres-1", "tickeasy-infra-mongodb-1", "tickeasy-infra-redis-1"

ADMIN_ID = "de300000-0000-4000-8000-0000000000a1"
ACCOUNTS = [  # id, email, họ tên, số điện thoại, admin
    (ADMIN_ID, "admin@tickeasy.test", "Quản trị Tickeasy", "0900000001", True),
    ("de300000-0000-4000-8000-0000000000b1", "user@tickeasy.test", "Nguyễn Văn An", "0901234567", False),
    ("de300000-0000-4000-8000-0000000000b2", "test@tickeasy.test", "Trần Thị Bình", "0912345678", False),
    ("de300000-0000-4000-8000-0000000000b3", "other-user@tickeasy.test", "Lê Minh Châu", "0923456789", False),
]

EVENTS = {
    "flash": {
        "eventId": "de300000-0000-4000-8000-000000000e01",
        "sessionId": "de305e55-0000-4000-8000-000000000001",
        "slug": "tickeasy-flash-sale-live-2026",
        "name": ("Tickeasy Flash Sale Live 2026", "Tickeasy Flash Sale Live 2026"),
        "venue": ("Sân vận động Quân khu 7", "Military Zone 7 Stadium", "202 Hoàng Văn Thụ, Phú Nhuận"),
        "tickets": [
            ("de307777-0000-4000-8000-000000000001", "Vé VIP", "VIP", 1200000, 30),
            ("de307777-0000-4000-8000-000000000002", "Vé Thường", "Standard", 450000, 120),
        ],
        "days": 21,
    },
    "small": {
        "eventId": "de300000-0000-4000-8000-000000000e02",
        "sessionId": "de305e55-0000-4000-8000-000000000002",
        "slug": "dem-nhac-acoustic-suat-gioi-han",
        "name": ("Đêm nhạc Acoustic - Suất giới hạn", "Acoustic Night - Limited Seats"),
        "venue": ("Nhà hát Bến Thành", "Ben Thanh Theatre", "6 Mạc Đĩnh Chi, Quận 1"),
        "tickets": [("de307777-0000-4000-8000-000000000003", "Vé đồng giá", "General", 350000, 20)],
        "days": 28,
    },
}


# --- môi trường -------------------------------------------------------------------------------


def load_env():
    env = {}
    for name in (".env", ".env.local"):
        path = ROOT / name
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                env[key.strip()] = value.strip()
    return env


ENV = load_env()
GATEWAY = f"http://localhost:{ENV.get('GATEWAY_PORT', '8080')}"


def log(message):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}", flush=True)


def docker(*args, stdin=None):
    result = subprocess.run(["docker", *args], input=stdin, capture_output=True, text=True)
    if result.returncode != 0:
        sys.exit(f"docker {' '.join(args[:3])} lỗi:\n{result.stderr or result.stdout}")
    return result.stdout.strip()


def psql(database, sql):
    return docker("exec", "-i", PG, "psql", "-U", ENV.get("POSTGRES_USER", "tickeasy"), "-d", database,
                  "-v", "ON_ERROR_STOP=1", "-Atq", stdin=sql)


def mongo(script):
    return docker("exec", "-i", MONGO, "sh", "-c",
                  'cat > /tmp/demo.js && mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" '
                  '-p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin catalog /tmp/demo.js',
                  stdin=script)


def redis(*args):
    return docker("exec", REDIS, "redis-cli", "--no-auth-warning", *args)


def sql_text(value):
    return "'" + str(value).replace("'", "''") + "'"


def bcrypt_hash(password):
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", DeprecationWarning)
            import crypt  # Python <= 3.12; libxcrypt sinh bcrypt $2b$
        hashed = crypt.crypt(password, crypt.mksalt(crypt.METHOD_BLOWFISH, rounds=1 << 10))
    except ImportError:
        try:
            import bcrypt
        except ImportError:
            sys.exit("Cần module crypt (Python <= 3.12) hoặc bcrypt (pip install bcrypt) để băm mật khẩu.")
        hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt(10)).decode()
    if not hashed or not hashed.startswith("$2"):
        sys.exit("Không băm được mật khẩu bằng bcrypt.")
    return "$2a$" + hashed[4:]  # Spring Security đọc $2a$ ở mọi phiên bản


# --- HTTP qua Gateway ---------------------------------------------------------------------------


def b64(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=")


def jwt_for(account_id, role):
    secret = ENV.get("JWT_SECRET")
    if not secret:
        sys.exit("Thiếu JWT_SECRET trong .env")
    head = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    claims = {"sub": account_id, "jti": uuid.uuid4().hex, "iat": int(time.time()),
              "exp": int(time.time()) + 3600, "role": role, "roles": [role]}
    body = b64(json.dumps(claims).encode())
    signature = b64(hmac.new(secret.encode(), head + b"." + body, hashlib.sha256).digest())
    return (head + b"." + body + b"." + signature).decode()


def call(method, path, token=None, body=None, headers=None):
    request = urllib.request.Request(GATEWAY + path, method=method,
                                     data=json.dumps(body).encode() if body is not None else None)
    request.add_header("Content-Type", "application/json")
    if token:
        request.add_header("Authorization", "Bearer " + token)
    for key, value in (headers or {}).items():
        request.add_header(key, value)
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return response.status, json.loads(response.read() or b"{}")
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            return error.code, json.loads(raw or b"{}")
        except ValueError:
            return error.code, {"message": raw.decode(errors="replace")[:200]}
    except urllib.error.URLError as error:
        sys.exit(f"Không gọi được Gateway {GATEWAY}: {error.reason}. Đã chạy scripts/local/run-local.sh start?")


def admin_token():
    return jwt_for(ADMIN_ID, "PLATFORM_ADMIN")


# --- seed ---------------------------------------------------------------------------------------


def iso(t):
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def event_plan(key, now, sale_in=None):
    spec = EVENTS[key]
    sale_start = now - timedelta(hours=1) if sale_in is None else now + timedelta(minutes=sale_in)
    start = (now + timedelta(days=spec["days"])).replace(hour=12, minute=30, second=0)  # 19:30 giờ VN
    return {
        **spec,
        "saleStartAt": iso(sale_start),
        "saleEndAt": iso(start - timedelta(days=1)),
        "startsAt": iso(start),
        "endsAt": iso(start + timedelta(hours=3)),
        "checkinOpensAt": iso(start - timedelta(hours=2)),
        "checkinClosesAt": iso(start + timedelta(minutes=30)),
        "now": iso(now),
    }


def seed_accounts():
    password_hash = bcrypt_hash(PASSWORD)
    statements = []
    for account_id, email, name, phone, _ in ACCOUNTS:
        statements.append(
            "INSERT INTO accounts (id, email, password_hash, display_name, full_name, phone, status,"
            " terms_accepted_at, terms_version, created_at, updated_at)"
            f" SELECT {sql_text(account_id)}, {sql_text(email)}, {sql_text(password_hash)}, {sql_text(name)},"
            f" {sql_text(name)}, {sql_text(phone)}, 'ACTIVE', now(), 'v1.0', now(), now()"
            f" WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE lower(email) = {sql_text(email)});")
        # Tài khoản đã có sẵn (tạo tay trước đó) cũng được đặt lại mật khẩu chung để demo.
        statements.append(f"UPDATE accounts SET password_hash = {sql_text(password_hash)}, status = 'ACTIVE',"
                          f" deleted_at = NULL WHERE lower(email) = {sql_text(email)};")
    admin_email = next(a[1] for a in ACCOUNTS if a[4])
    statements.append(
        "INSERT INTO platform_staff_roles (account_id, role_id, assigned_at)"
        f" SELECT a.id, r.id, now() FROM accounts a, roles r WHERE lower(a.email) = {sql_text(admin_email)}"
        " AND r.code = 'PLATFORM_ADMIN' ON CONFLICT DO NOTHING;")
    psql("identity", "BEGIN;\n" + "\n".join(statements) + "\nCOMMIT;")
    rows = psql("identity", "SELECT a.email, coalesce(string_agg(r.code, ','), 'BUYER') FROM accounts a"
                " LEFT JOIN platform_staff_roles p ON p.account_id = a.id LEFT JOIN roles r ON r.id = p.role_id"
                " WHERE a.email IN (" + ",".join(sql_text(a[1]) for a in ACCOUNTS) + ") GROUP BY a.email ORDER BY 1;")
    for row in rows.splitlines():
        email, roles = row.split("|")
        log(f"  {email:<28} {roles}  (mật khẩu {PASSWORD})")


MONGO_SEED = r"""
const plans = %(plans)s;
const orgId = UUID('%(org)s');
const marker = '%(marker)s';
const now = new Date();
let category = db.categories.findOne({ 'name.vi': 'Âm nhạc', isActive: true });
if (!category) {
  db.categories.insertOne({ _id: ObjectId('de3000000000000000000c01'), slug: 'am-nhac-demo',
    name: { vi: 'Âm nhạc', en: 'Music' }, displayOrder: 1, isActive: true, demoFixture: marker });
  category = db.categories.findOne({ _id: ObjectId('de3000000000000000000c01') });
}
const html = (vi, en) => ({ vi: vi, en: en });
for (const p of plans) {
  if (db.events.findOne({ _id: UUID(p.eventId) })) { print('exists ' + p.slug); continue; }
  const tickets = p.tickets.map(t => ({ id: t[0], name: { vi: t[1], en: t[2] }, price: NumberLong(String(t[3])),
    totalQuantity: t[4], seatType: 'GA', zones: [], maxPerOrder: 4, saleStartAt: new Date(p.saleStartAt),
    saleEndAt: new Date(p.saleEndAt), priceTiers: [], groupDiscounts: [] }));
  const prices = p.tickets.map(t => t[3]);
  const capacity = p.tickets.reduce((s, t) => s + t[4], 0);
  const event = { _id: UUID(p.eventId), orgId: orgId, categoryId: category._id, slug: p.slug,
    name: { vi: p.name[0], en: p.name[1] }, contentLocale: 'vi',
    venue: { name: { vi: p.venue[0], en: p.venue[1] },
      city: { code: 'HCM', name: { vi: 'Hồ Chí Minh', en: 'Ho Chi Minh City' } },
      address: { vi: p.venue[2], en: p.venue[2] },
      location: { type: 'Point', coordinates: [106.6602, 10.7957] }, maxCapacity: capacity },
    description: html('<p>Sự kiện demo phòng chờ ảo: mở bán giới hạn ' + capacity + ' vé, lượng người mua lớn '
      + 'được xếp hàng công bằng theo thứ tự vào phòng chờ.</p>',
      '<p>Virtual waiting room demo: ' + capacity + ' tickets, buyers queue fairly in arrival order.</p>'),
    bannerUrl: null, status: 'PUBLISHED', isSalePaused: false, isFeatured: true, ticketClasses: tickets,
    customZones: [], minPrice: NumberLong(String(Math.min(...prices))), maxPrice: NumberLong(String(Math.max(...prices))),
    saleStartAt: new Date(p.saleStartAt), saleEndAt: new Date(p.saleEndAt),
    salesPolicy: { maxTicketsPerAccount: 4, waitingRoomEnabled: true, recipientIdentityRequired: false },
    refundPolicy: { type: 'NON_REFUNDABLE', configVersion: 'v1', tiers: [], version: 'refund-policy-v1' },
    rules: null, faqs: [],
    approval: { status: 'APPROVED', submittedBy: UUID('%(admin)s'), submittedAt: now, reviewedAt: now, reviewNote: null },
    feeRateBp: 500, feeSource: 'PLATFORM_DEFAULT', feeLockedAt: now, firstApprovedAt: now,
    createdBy: UUID('%(admin)s'), revision: NumberLong("1"), deletedAt: null, cancellation: null,
    createdAt: now, updatedAt: now, _class: 'com.tickeasy.catalog.model.entity.Event', demoFixture: marker };
  const session = { _id: p.sessionId, eventId: UUID(p.eventId), sessionNo: 1, startsAt: new Date(p.startsAt),
    endsAt: new Date(p.endsAt), checkinOpensAt: new Date(p.checkinOpensAt), checkinClosesAt: new Date(p.checkinClosesAt),
    seatMapId: null, status: 'SCHEDULED', cancellation: null, deletedAt: null, createdAt: now, updatedAt: now,
    _class: 'com.tickeasy.catalog.model.entity.EventSession', demoFixture: marker };
  // EVENT_APPROVED v1 như AdminEventSubmissionServiceImpl.buildApprovedPayload: Booking nhận snapshot
  // qua outbox của Catalog giống hệt lúc admin duyệt sự kiện.
  const payload = { catalogEventId: p.eventId, orgId: '%(org)s', categoryId: category._id.toHexString(),
    slug: p.slug, name: event.name, status: 'APPROVED', saleStartAt: p.saleStartAt, saleEndAt: p.saleEndAt,
    approvedAt: p.now, revision: 1, feeRateBp: 500, feeSource: 'PLATFORM_DEFAULT', currency: 'VND',
    salesPaused: false, venueName: event.venue.name, venueAddress: event.venue.address,
    venueLocation: { lat: 10.7957, lng: 106.6602 }, cityName: event.venue.city.name,
    salesPolicy: event.salesPolicy, refundPolicy: event.refundPolicy,
    ticketTypes: p.tickets.map(t => ({ ticketTypeId: t[0], name: { vi: t[1], en: t[2] }, seatType: 'GA',
      price: t[3], totalQuantity: t[4], maxPerOrder: 4, saleStartAt: p.saleStartAt, saleEndAt: p.saleEndAt,
      zoneIds: [], priceTiers: [], groupDiscounts: [] })),
    sessions: [{ sessionId: p.sessionId, sessionNo: 1, startsAt: p.startsAt, endsAt: p.endsAt,
      checkinOpensAt: p.checkinOpensAt, checkinClosesAt: p.checkinClosesAt, status: 'SCHEDULED',
      seatMapId: null, zones: [], seats: [] }] };
  db.events.insertOne(event);
  db.event_sessions.insertOne(session);
  db.catalog_outbox_messages.insertOne({ eventId: UUID(), aggregateType: 'EVENT', aggregateId: p.eventId,
    topic: 'event-lifecycle-events', eventType: 'EVENT_APPROVED', eventVersion: 1, producer: 'catalog-service',
    correlationId: UUID().toString('hex'), payload: JSON.stringify(payload), status: 'PENDING', attemptCount: 0,
    nextAttemptAt: now, occurredAt: now, _class: 'com.tickeasy.catalog.outbox.CatalogOutboxRecord',
    demoFixture: marker });
  print('created ' + p.slug);
}
"""


def seed(args):
    log("Identity: tài khoản test")
    seed_accounts()

    now = datetime.now(timezone.utc).replace(microsecond=0)
    plans = [event_plan(key, now, args.sale_in) for key in EVENTS]
    if args.sale_in is not None:
        log(f"Mở bán sau {args.sale_in} phút, lúc {(now + timedelta(minutes=args.sale_in)).astimezone():%H:%M:%S}")
    log("Catalog: 2 sự kiện bật phòng chờ, EVENT_APPROVED qua outbox cho Booking")
    output = mongo(MONGO_SEED % {"plans": json.dumps(plans, ensure_ascii=False), "org": ORG_ID,
                                 "admin": ADMIN_ID, "marker": MARKER})
    for line in output.splitlines():
        log("  " + line)

    sessions = [EVENTS[k]["sessionId"] for k in EVENTS]
    deadline = time.time() + 120
    while True:
        in_booking = int(psql("booking", "SELECT count(*) FROM catalog_event_sessions WHERE id IN ("
                              + ",".join(sql_text(s) for s in sessions) + ");") or 0)
        stock = [redis("GET", f"inventory_total:{s}") for s in sessions]
        ready = sum(1 for s in stock if s)
        if in_booking == len(sessions) and ready == len(sessions):
            break
        if time.time() > deadline:
            sys.exit(f"Booking chưa nhận đủ snapshot sau 2 phút (read model {in_booking}/{len(sessions)}, "
                     f"tồn kho Redis {ready}/{len(sessions)}). Kiểm tra catalog và booking đang chạy, "
                     "log .tools/run-logs/{catalog,booking}.log.")
        log(f"  chờ Booking: read model {in_booking}/{len(sessions)}, tồn kho Redis {ready}/{len(sessions)}")
        time.sleep(3)
    log("Booking đã có tồn kho. Trang chủ hiện sự kiện sau lượt đồng bộ tìm kiếm kế tiếp (~30 giây).")
    print()
    for key, spec in EVENTS.items():
        print(f"  {key:<6} http://localhost:3000/events/{spec['slug']}  (sessionId {spec['sessionId']})")
    print()
    status(None)


# --- điều khiển phòng chờ -----------------------------------------------------------------------


def session_of(args):
    return EVENTS[args.event]["sessionId"]


def show_state(key):
    sid = EVENTS[key]["sessionId"]
    code, body = call("GET", f"/api/v1/admin/waiting-room/sessions/{sid}", admin_token())
    if code != 200:
        log(f"{key}: HTTP {code} {body.get('code') or body.get('message')}")
        return
    d = body["data"]
    log(f"{key:<6} mode={d['mode']:<4} đang bật={'CÓ' if d['enabled'] else 'không':<5} "
        f"hàng đợi={d['queueLength']:<4} vé còn={d['remainingTickets']}  "
        f"cảnh báo suất/toàn cục={d['activeSessionAlerts']}/{d['activeGlobalAlerts']}")


def status(_args):
    for key in EVENTS:
        show_state(key)


def mode(args):
    sid = session_of(args)
    code, body = call("POST", f"/api/v1/admin/waiting-room/sessions/{sid}/toggle", admin_token(),
                      {"mode": args.mode})
    if code != 200:
        sys.exit(f"HTTP {code}: {body}")
    show_state(args.event)


def alert(args):
    secret = ENV.get("WAITING_ROOM_WEBHOOK_SECRET")
    if not secret:
        sys.exit("Thiếu WAITING_ROOM_WEBHOOK_SECRET trong .env.local")
    sid = session_of(args)
    body = {"status": args.state, "alerts": [{
        "status": args.state, "fingerprint": f"demo-{sid}",
        "labels": {"alertname": "HIGH_LOAD_OR_LATENCY", "sessionId": sid}}]}
    code, response = call("POST", "/api/v1/internal/waiting-room/trigger", secret, body)
    if code != 200:
        sys.exit(f"HTTP {code}: {response}")
    log(f"Đã gửi cảnh báo {args.state} cho suất {args.event}")
    show_state(args.event)


def reset(args):
    sid = session_of(args)
    keys = [f"waiting_room:queue:{sid}", f"waiting_room:prequeue:{sid}", f"waiting_room:state:{sid}",
            f"waiting_room:alerts:{sid}"]
    keys += [k for k in redis("--scan", "--pattern", f"waiting_room:user_entry:{sid}:*").splitlines() if k]
    redis("DEL", *keys)
    redis("SREM", "waiting_room:active_sessions", sid)
    log(f"Đã xóa hàng đợi và trạng thái phòng chờ của {args.event} (mode về AUTO).")
    show_state(args.event)


# --- đám đông ảo --------------------------------------------------------------------------------


class Crowd:
    def __init__(self, args):
        self.args = args
        self.spec = EVENTS[args.event]
        self.lock = threading.Lock()
        self.counts = {"PRE_QUEUE": 0, "WAITING": 0, "ADMITTED": 0, "SOLD_OUT": 0, "CANCELLED": 0, "EXPIRED": 0,
                       "ERROR": 0, "HELD": 0, "HOLD_FAIL": 0}
        self.admitted_at = []    # (giây epoch, thứ tự vào phòng) của mỗi người được vào
        self.drawn = {}          # thứ tự vào phòng -> vị trí đầu tiên thấy sau khi bốc thăm
        self.tickets_held = 0
        self.last_error = None

    def bump(self, key, n=1):
        with self.lock:
            self.counts[key] += n

    def buyer(self, index):
        account = str(uuid.uuid4())
        token = jwt_for(account, "BUYER")
        code, body = call("POST", "/api/v1/waiting-room-entries", token, {"sessionId": self.spec["sessionId"]})
        if code not in (200, 201):
            self.bump("ERROR")
            self.last_error = f"join HTTP {code} {body.get('code')}"
            return
        entry = body["data"]
        self.bump(entry["status"])
        if entry["status"] == "ADMITTED":
            with self.lock:
                self.admitted_at.append((time.time(), index))
        if not (self.args.buy or self.args.stay):
            return
        # Hỏi trạng thái mỗi 2 giây: vừa theo dõi vừa giữ tín hiệu có mặt (mất quá 2 phút là mất lượt).
        while entry["status"] in ("WAITING", "PRE_QUEUE"):
            time.sleep(2)
            code, body = call("GET", f"/api/v1/waiting-room-entries/{entry['entryId']}", token)
            if code != 200:
                self.bump("ERROR")
                return
            new = body["data"]
            if new["status"] == "WAITING" and new.get("position") and index not in self.drawn \
                    and entry["status"] == "PRE_QUEUE":
                with self.lock:
                    self.drawn[index] = new["position"]
            if new["status"] != entry["status"]:
                self.bump(entry["status"], -1)
                self.bump(new["status"])
                if new["status"] == "ADMITTED":
                    with self.lock:
                        self.admitted_at.append((time.time(), index))
            entry = new
        if entry["status"] != "ADMITTED" or not self.args.buy:
            return
        time.sleep(random.uniform(1, 4))  # người mua chọn vé
        ticket = random.choice(self.spec["tickets"])
        quantity = random.randint(1, 4)
        code, body = call("POST", "/api/v1/reservations", token,
                          {"sessionId": self.spec["sessionId"],
                           "gaItems": [{"ticketTypeId": ticket[0], "quantity": quantity}]},
                          {"X-Queue-Pass": entry["passId"]})
        if code == 201:
            self.bump("HELD")
            with self.lock:
                self.tickets_held += quantity
        else:
            self.bump("HOLD_FAIL")
            self.last_error = f"giữ vé HTTP {code} {body.get('code')}"

    def run(self):
        threads = []
        log(f"{self.args.count} người mua ảo vào phòng chờ {self.args.event}"
            f"{' và giữ vé khi được vào' if self.args.buy else ''}")
        for i in range(self.args.count):
            thread = threading.Thread(target=self.buyer, args=(i,), daemon=True)
            thread.start()
            threads.append(thread)
            if self.args.spread:
                time.sleep(self.args.spread / self.args.count)
        while any(t.is_alive() for t in threads):
            time.sleep(5)
            self.report()
        self.report()
        if self.last_error:
            log(f"Lỗi gần nhất: {self.last_error}")
        self.summary()

    def summary(self):
        times = sorted(t for t, _ in self.admitted_at)
        if times:
            width = float(ENV.get("WAITING_ROOM_ADMISSION_INTERVAL", "5s").rstrip("s"))
            best, j = 0, 0
            for i, t in enumerate(times):
                while t - times[j] >= width:
                    j += 1
                best = max(best, i - j + 1)
            log(f"Được vào {len(times)} người trong {times[-1] - times[0]:.0f}s; nhiều nhất {best} người"
                f" trong {width:.0f}s bất kỳ (giới hạn {ENV.get('WAITING_ROOM_ADMISSION_BATCH_SIZE', '?')})")
        if self.drawn:
            order = [i for i, _ in sorted(self.drawn.items(), key=lambda kv: kv[1])]
            log(f"Bốc thăm {len(order)} người. Thứ tự vào phòng theo vị trí sau bốc thăm: {order}")

    def report(self):
        c = self.counts
        line = (f"trước giờ mở bán={c['PRE_QUEUE']} đang chờ={c['WAITING']} đã vào={c['ADMITTED']}"
                f" hết vé={c['SOLD_OUT']} mất lượt={c['EXPIRED']} lỗi={c['ERROR']}")
        if self.args.buy:
            line += f" | giữ vé thành công={c['HELD']} ({self.tickets_held} vé) thất bại={c['HOLD_FAIL']}"
        log(line)


def crowd(args):
    Crowd(args).run()
    show_state(args.event)


# --- dọn dữ liệu ----------------------------------------------------------------------------------


def cleanup(_args):
    event_ids = [s["eventId"] for s in EVENTS.values()]
    session_ids = [s["sessionId"] for s in EVENTS.values()]
    ids = ",".join(sql_text(i) for i in event_ids)
    sids = ",".join(sql_text(i) for i in session_ids)
    log("Booking: đơn hàng và read model của sự kiện demo")
    psql("booking", f"""BEGIN;
CREATE TEMP TABLE demo_orders AS SELECT id FROM orders WHERE event_id IN ({ids});
DELETE FROM voucher_usages WHERE order_id IN (SELECT id FROM demo_orders);
DELETE FROM order_cancellations WHERE order_id IN (SELECT id FROM demo_orders);
DELETE FROM order_items WHERE order_id IN (SELECT id FROM demo_orders);
DELETE FROM outbox_events WHERE status = 'PUBLISHED' AND aggregate_id IN (SELECT id::text FROM demo_orders);
DELETE FROM orders WHERE id IN (SELECT id FROM demo_orders);
DELETE FROM catalog_session_seats WHERE session_id IN ({sids});
DELETE FROM catalog_event_sessions WHERE event_id IN ({ids});
DELETE FROM catalog_ticket_types WHERE event_id IN ({ids});
DELETE FROM catalog_events WHERE id IN ({ids});
COMMIT;""")
    log("Redis: tồn kho, giữ chỗ đang mở và phòng chờ")
    keys = []
    for sid in session_ids:
        keys += [f"inventory_total:{sid}", f"waiting_room:queue:{sid}", f"waiting_room:prequeue:{sid}",
                 f"waiting_room:state:{sid}", f"waiting_room:alerts:{sid}", f"event_waiting_room:{sid}"]
        for pattern in (f"inventory_ga:{sid}:*", f"waiting_room:user_entry:{sid}:*"):
            keys += [k for k in redis("--scan", "--pattern", pattern).splitlines() if k]
        redis("SREM", "waiting_room:active_sessions", sid)
    # Giữ chỗ còn mở: xóa luôn, nếu không lúc hết hạn Booking sẽ cộng vé trả vào tồn kho của lần seed sau.
    for eid in event_ids:
        for active in [k for k in redis("--scan", "--pattern", f"reservation_active:{eid}:*").splitlines() if k]:
            reservation = redis("GET", active)
            keys.append(active)
            if reservation:
                keys.append(f"reservation:{reservation}")
                redis("ZREM", "reservation_expiry", reservation)
    for i in range(0, len(keys), 500):
        redis("DEL", *keys[i:i + 500])
    log("Catalog: sự kiện, suất diễn, outbox và danh mục demo")
    out = mongo(f"""
const ids = {json.dumps(event_ids)};
print('events ' + db.events.deleteMany({{ _id: {{ $in: ids.map(i => UUID(i)) }} }}).deletedCount);
print('sessions ' + db.event_sessions.deleteMany({{ eventId: {{ $in: ids.map(i => UUID(i)) }} }}).deletedCount);
print('outbox ' + db.catalog_outbox_messages.deleteMany({{ aggregateId: {{ $in: ids }} }}).deletedCount);
print('categories ' + db.categories.deleteMany({{ demoFixture: '{MARKER}' }}).deletedCount);
""")
    for line in out.splitlines():
        log("  " + line)
    log("Giữ nguyên tài khoản test. Tìm kiếm bỏ sự kiện ở lượt đồng bộ kế tiếp (~30 giây).")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="action", required=True)
    p = sub.add_parser("seed")
    p.add_argument("--sale-in", type=float, help="mở bán sau bấy nhiêu phút (mặc định: đã mở từ 1 giờ trước)")
    p.set_defaults(func=seed)
    sub.add_parser("status").set_defaults(func=status)
    sub.add_parser("cleanup").set_defaults(func=cleanup)

    def with_event(p):
        p.add_argument("-e", "--event", choices=EVENTS, default="flash")
        return p

    p = with_event(sub.add_parser("mode"))
    p.add_argument("mode", choices=["ON", "OFF", "AUTO"])
    p.set_defaults(func=mode)
    p = with_event(sub.add_parser("alert"))
    p.add_argument("state", choices=["firing", "resolved"])
    p.set_defaults(func=alert)
    p = with_event(sub.add_parser("crowd"))
    p.add_argument("count", type=int)
    p.add_argument("--buy", action="store_true", help="được vào thì giữ 1-4 vé (giảm tồn kho thật)")
    p.add_argument("--stay", action="store_true", help="ở lại phòng chờ đến khi được vào, không giữ vé")
    p.add_argument("--spread", type=float, default=0, help="rải lượt vào trong bấy nhiêu giây")
    p.set_defaults(func=crowd)
    with_event(sub.add_parser("reset")).set_defaults(func=reset)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
