"""Phase 7 load-test data on production: seed, check, reconcile and remove it.

Runs inside the cluster through seed-job.sh, which passes the connection settings as environment
variables. Every record it writes carries the marker below or a fixed id prefix, so cleanup removes
exactly what this script wrote and nothing else.

    python seed.py seed        events, sessions, accounts, voucher; booking snapshots via the outbox
    python seed.py status      what exists, and whether Booking and search caught up
    python seed.py reconcile   TT04: stock of the scarce session against holds and orders
    python seed.py checkin     TT05: scans and check-ins recorded for the check-in session
    python seed.py cleanup     remove everything above, then the orders and notifications it caused

Events are written to MongoDB the way Catalog stores an approved event, and EVENT_APPROVED is
queued in Catalog's own outbox, so Booking receives the same snapshot an admin approval sends.
The approval screens are not exercised: they are not part of TT01-TT04.
"""

import hashlib
import json
import os
import secrets
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
import psycopg
import redis
from bson import Binary, ObjectId
from bson.binary import UuidRepresentation
from pymongo import MongoClient

MARKER = "p7-load-v1"
EMAIL_DOMAIN = "loadtest.invalid"  # reserved TLD: nothing is ever delivered there

READ_EVENTS = int(os.environ.get("READ_EVENTS", "1000"))  # TT01: public events to read
BOOK_EVENTS = int(os.environ.get("BOOK_EVENTS", "40"))  # TT03: first N of them are bookable
BOOK_STOCK = int(os.environ.get("BOOK_STOCK", "10000"))  # GA tickets per bookable session
SCARCE_STOCK = int(os.environ.get("SCARCE_STOCK", "50"))  # TT04
ACCOUNTS = int(os.environ.get("ACCOUNTS", "5000"))
# TT05 (check-in) is out of the measured scope since 2026-11-30; CHECKIN=1 seeds its data again.
CHECKIN = os.environ.get("CHECKIN", "0") == "1"
STAFF = int(os.environ.get("STAFF", "20"))  # TT05: check-in devices, one staff account each
CHECKIN_TICKETS = int(os.environ.get("CHECKIN_TICKETS", "50000"))  # TT05: valid tickets
VOUCHER_CODE = "LOADTEST10"

TT04_INDEX = 900001
TT02_INDEX = 900002
TT05_INDEX = 900003
SOLD_KINDS = ("book", "scarce", "room")  # sent to Booking; the check-in event sells nothing

ORG_ID = uuid.UUID("1a7e0a90-0000-4000-8000-000000000001")
CREATOR_ID = uuid.UUID("1a7e0a90-0000-4000-8000-000000000002")
VOUCHER_ID = uuid.UUID("1a7e0c0c-0000-4000-8000-000000000001")
KINDS = ["music", "sports", "tech", "art"]
CITIES = [("HCM", "Hồ Chí Minh", "Ho Chi Minh City"), ("HN", "Hà Nội", "Hanoi"),
          ("DN", "Đà Nẵng", "Da Nang"), ("DL", "Đà Lạt", "Da Lat")]


def event_id(i):
    return uuid.UUID(f"1a7e0000-0000-4000-8000-{i:012d}")


def session_id(i, n=0):
    return uuid.UUID(f"1a7e5e55-0000-4000-8000-{i * 10 + n:012d}")


def ticket_type_id(i, n=0):
    return uuid.UUID(f"1a7e7777-0000-4000-8000-{i * 10 + n:012d}")


def account_id(i):
    return uuid.UUID(f"1a7eacc0-0000-4000-8000-{i:012d}")


def staff_id(n):
    return uuid.UUID(f"1a7e5aff-0000-4000-8000-{n:012d}")


def staff_email(n):
    return f"st{n:03d}@{EMAIL_DOMAIN}"


def membership_id(n):
    return uuid.UUID(f"1a7e3e3b-0000-4000-8000-{n:012d}")


def ticket_id(n):
    return uuid.UUID(f"1a7e71c7-0000-4000-8000-{n:012d}")


def qr_secret(salt, ticket):
    """Per-ticket HMAC key of the dynamic QR; tt05 derives the same value from the salt."""
    return hashlib.sha256(f"{salt}{ticket}".encode()).hexdigest()[:40]


def category_id(k):
    return ObjectId(f"1a7e{'0' * 18}c{k}")


def account_email(i):
    return f"lt{i:05d}@{EMAIL_DOMAIN}"


def binary(u):
    return Binary.from_uuid(u, UuidRepresentation.STANDARD)


def iso(t):
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def text(vi, en=None):
    return {"vi": vi, "en": en or vi}


def log(message):
    print(f"[{datetime.now(timezone.utc).strftime('%H:%M:%S')}] {message}", flush=True)


# --- connections ------------------------------------------------------------------------------


def mongo():
    return MongoClient(os.environ["MONGO_URI"], uuidRepresentation="standard").get_default_database()


def pg(database):
    return psycopg.connect(
        host=os.environ["PG_HOST"], dbname=database, user=database,
        password=os.environ[f"PG_PASSWORD_{database.upper()}"], autocommit=False)


def redis_client():
    return redis.Redis(host=os.environ["REDIS_HOST"], password=os.environ["REDIS_PASSWORD"],
                       decode_responses=True)


# --- documents --------------------------------------------------------------------------------


class Plan:
    """Every event the seed writes, with what TT01-TT04 need to know about it."""

    def __init__(self, now):
        self.now = now
        self.sale_start = now - timedelta(days=1)
        self.sale_end = now + timedelta(days=30)
        self.events = []  # (index, kind) where kind is read, book, scarce or room
        for i in range(1, READ_EVENTS + 1):
            self.events.append((i, "book" if i <= BOOK_EVENTS else "read"))
        self.events.append((TT04_INDEX, "scarce"))
        self.events.append((TT02_INDEX, "room"))
        if CHECKIN:
            self.events.append((TT05_INDEX, "checkin"))

    def ticket_count(self, i, kind):
        return 1 if kind != "read" else 1 + i % 3

    def session_count(self, i, kind):
        return 1 if kind != "read" else 1 + i % 2

    def stock(self, kind):
        return {"book": BOOK_STOCK, "scarce": SCARCE_STOCK, "room": BOOK_STOCK,
                "checkin": CHECKIN_TICKETS}.get(kind, 1000)

    def price(self, i, n):
        return 100000 + (i % 12) * 50000 + n * 50000

    def session_start(self, i, n):
        return self.now + timedelta(days=35 + i % 60 + n, hours=12)

    def name(self, i, kind):
        label = {"scarce": "TT04 scarce", "room": "TT02 waiting room",
                 "checkin": "TT05 check-in"}.get(kind, KINDS[i % 4])
        return f"Loadtest {label} concert {i:06d}"

    def slug(self, i):
        return f"loadtest-p7-event-{i:06d}"

    def event_doc(self, i, kind):
        city = CITIES[(i // 4) % 4]
        tickets = []
        for n in range(self.ticket_count(i, kind)):
            tickets.append({
                "id": str(ticket_type_id(i, n)), "name": text(f"Vé hạng {n + 1}", f"Tier {n + 1}"),
                "price": self.price(i, n), "totalQuantity": self.stock(kind), "seatType": "GA",
                "zones": [], "maxPerOrder": 4, "saleStartAt": self.sale_start,
                "saleEndAt": self.sale_end, "priceTiers": [], "groupDiscounts": [],
            })
        prices = [t["price"] for t in tickets]
        return {
            "_id": binary(event_id(i)), "orgId": binary(ORG_ID), "categoryId": category_id(i % 4),
            "slug": self.slug(i), "name": text(self.name(i, kind)), "contentLocale": "vi",
            "venue": {
                "name": text(f"Loadtest venue {i % 20}"),
                "city": {"code": city[0], "name": text(city[1], city[2])},
                "address": text("Synthetic address"),
                "location": {"type": "Point", "coordinates": [106.7, 10.78]},
                "maxCapacity": self.stock(kind),
            },
            "description": text("<p>" + "Synthetic load-test event. " * [40, 150, 450][i % 3] + "</p>"),
            "status": "PUBLISHED", "isSalePaused": False, "isFeatured": i % 7 == 0,
            "ticketClasses": tickets, "customZones": [], "minPrice": min(prices),
            "maxPrice": max(prices), "saleStartAt": self.sale_start, "saleEndAt": self.sale_end,
            "salesPolicy": {"maxTicketsPerAccount": 4, "waitingRoomEnabled": kind == "room",
                            "recipientIdentityRequired": False},
            "refundPolicy": {"type": "NON_REFUNDABLE", "configVersion": "v1", "tiers": [],
                             "version": "refund-policy-v1"},
            "rules": None, "faqs": [],
            "approval": {"status": "APPROVED", "submittedBy": binary(CREATOR_ID),
                         "submittedAt": self.now, "reviewedAt": self.now, "reviewNote": None},
            "feeRateBp": 500, "feeSource": "PLATFORM_DEFAULT", "feeLockedAt": self.now,
            "firstApprovedAt": self.now, "createdBy": binary(CREATOR_ID), "revision": 1,
            "deletedAt": None, "cancellation": None, "createdAt": self.now, "updatedAt": self.now,
            "_class": "com.tickeasy.catalog.model.entity.Event", "loadTestFixture": MARKER,
        }

    def session_docs(self, i, kind):
        docs = []
        for n in range(self.session_count(i, kind)):
            start = self.session_start(i, n)
            opens, closes = start - timedelta(hours=2), start + timedelta(minutes=30)
            if kind == "checkin":
                # Gates open now and stay open for the whole test window.
                start = self.now + timedelta(hours=6)
                opens, closes = self.now - timedelta(minutes=10), self.now + timedelta(hours=8)
            docs.append({
                "_id": str(session_id(i, n)), "eventId": binary(event_id(i)), "sessionNo": n + 1,
                "startsAt": start, "endsAt": start + timedelta(hours=2),
                "checkinOpensAt": opens, "checkinClosesAt": closes, "seatMapId": None,
                "status": "SCHEDULED", "cancellation": None, "deletedAt": None,
                "createdAt": self.now, "updatedAt": self.now,
                "_class": "com.tickeasy.catalog.model.entity.EventSession",
                "loadTestFixture": MARKER,
            })
        return docs

    def approved_payload(self, event, sessions):
        """EVENT_APPROVED v1 as AdminEventSubmissionServiceImpl.buildApprovedPayload writes it."""
        return {
            "catalogEventId": str(event["_id"].as_uuid()), "orgId": str(ORG_ID),
            "categoryId": str(event["categoryId"]), "slug": event["slug"], "name": event["name"],
            "status": "APPROVED", "saleStartAt": iso(self.sale_start), "saleEndAt": iso(self.sale_end),
            "approvedAt": iso(self.now), "revision": 1, "feeRateBp": 500,
            "feeSource": "PLATFORM_DEFAULT", "currency": "VND", "salesPaused": False,
            "venueName": event["venue"]["name"], "venueAddress": event["venue"]["address"],
            "venueLocation": {"lat": 10.78, "lng": 106.7}, "cityName": event["venue"]["city"]["name"],
            "salesPolicy": event["salesPolicy"], "refundPolicy": event["refundPolicy"],
            "ticketTypes": [{
                "ticketTypeId": t["id"], "name": t["name"], "seatType": "GA", "price": t["price"],
                "totalQuantity": t["totalQuantity"], "maxPerOrder": t["maxPerOrder"],
                "saleStartAt": iso(self.sale_start), "saleEndAt": iso(self.sale_end), "zoneIds": [],
                "priceTiers": [], "groupDiscounts": [],
            } for t in event["ticketClasses"]],
            "sessions": [{
                "sessionId": s["_id"], "sessionNo": s["sessionNo"], "startsAt": iso(s["startsAt"]),
                "endsAt": iso(s["endsAt"]), "checkinOpensAt": iso(s["checkinOpensAt"]),
                "checkinClosesAt": iso(s["checkinClosesAt"]), "status": "SCHEDULED",
                "seatMapId": None, "zones": [], "seats": [],
            } for s in sessions],
        }

    def outbox_doc(self, event, sessions):
        return {
            "eventId": binary(uuid.uuid4()), "aggregateType": "EVENT",
            "aggregateId": str(event["_id"].as_uuid()), "topic": "event-lifecycle-events",
            "eventType": "EVENT_APPROVED", "eventVersion": 1, "producer": "catalog-service",
            "correlationId": uuid.uuid4().hex, "payload": json.dumps(self.approved_payload(event, sessions)),
            "status": "PENDING", "attemptCount": 0, "nextAttemptAt": self.now, "occurredAt": self.now,
            "_class": "com.tickeasy.catalog.outbox.CatalogOutboxRecord", "loadTestFixture": MARKER,
        }


def manifest(plan, qr_salt):
    """What the k6 scripts read: ids of everything they call, no secrets."""
    by_kind = {}
    for i, kind in plan.events:
        by_kind.setdefault(kind, []).append(i)
    readable = by_kind["read"] + by_kind["book"]
    bookable = [{"sessionId": str(session_id(i)), "ticketTypeId": str(ticket_type_id(i))}
                for i in by_kind["book"]]
    return {
        "marker": MARKER,
        "slugs": [plan.slug(i) for i in readable],
        "keywords": ["loadtest", "concert", "music", "sports", "tech", "art", "loadtest music"],
        "cities": [c[0] for c in CITIES],
        "categorySlugs": [f"loadtest-p7-{kind}" for kind in KINDS],
        "bookable": bookable,
        "scarce": {"sessionId": str(session_id(TT04_INDEX)), "ticketTypeId": str(ticket_type_id(TT04_INDEX)),
                   "stock": SCARCE_STOCK},
        "room": {"sessionId": str(session_id(TT02_INDEX)), "ticketTypeId": str(ticket_type_id(TT02_INDEX))},
        "checkin": {"eventId": str(event_id(TT05_INDEX)), "sessionId": str(session_id(TT05_INDEX)),
                    "tickets": CHECKIN_TICKETS, "qrSalt": qr_salt} if CHECKIN else None,
        "staff": STAFF if CHECKIN else 0,
        "accounts": ACCOUNTS,
        "emailPattern": f"lt{{n:05d}}@{EMAIL_DOMAIN}",
        "voucherCode": VOUCHER_CODE,
    }


# --- seed -------------------------------------------------------------------------------------


def seed():
    now = datetime.now(timezone.utc).replace(microsecond=0)
    plan = Plan(now)
    db = mongo()
    if db.events.count_documents({"_id": binary(event_id(TT04_INDEX))}, limit=1):
        sys.exit("Fixture already seeded: run cleanup first (ids are fixed, so a second seed would collide).")

    log(f"Catalog: 4 categories, {len(plan.events)} events")
    db.categories.insert_many([{
        "_id": category_id(k), "slug": f"loadtest-p7-{kind}", "name": text(f"Loadtest {kind}"),
        "displayOrder": 9000 + k, "isActive": True, "loadTestFixture": MARKER,
    } for k, kind in enumerate(KINDS)])
    outbox = []
    for start in range(0, len(plan.events), 200):
        events, sessions = [], []
        for i, kind in plan.events[start:start + 200]:
            event = plan.event_doc(i, kind)
            event_sessions = plan.session_docs(i, kind)
            events.append(event)
            sessions.extend(event_sessions)
            if kind in SOLD_KINDS:
                outbox.append(plan.outbox_doc(event, event_sessions))
        db.events.insert_many(events)
        db.event_sessions.insert_many(sessions)
    log(f"Catalog outbox: {len(outbox)} EVENT_APPROVED for Booking")
    db.catalog_outbox_messages.insert_many(outbox)

    log(f"Identity: {ACCOUNTS} buyer accounts @{EMAIL_DOMAIN}")
    password = os.environ["LOADTEST_PASSWORD"].encode()
    password_hash = bcrypt.hashpw(password, bcrypt.gensalt(10)).decode().replace("$2b$", "$2a$")
    with pg("identity") as conn, conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO accounts (id, email, password_hash, display_name, status, terms_accepted_at,"
            " terms_version, created_at, updated_at) VALUES (%s, %s, %s, %s, 'ACTIVE', now(), 'v1', now(), now())",
            [(account_id(n), account_email(n), password_hash, f"Loadtest {n:05d}") for n in range(1, ACCOUNTS + 1)])

    log(f"Booking: platform voucher {VOUCHER_CODE} on the load-test categories")
    with pg("booking") as conn, conn.cursor() as cur:
        cur.execute(
            "INSERT INTO vouchers (id, code, sponsor_type, discount_type, discount_value, max_usage, used_count,"
            " valid_from, valid_until, max_discount_amount, per_account_limit, min_order_amount, ticket_type_ids,"
            " exclude_automatic_offers, status, created_at, updated_at, version, target_type, target_ids)"
            " VALUES (%s, %s, 'PLATFORM', 'PERCENTAGE', 10, NULL, 0, %s, %s, 50000, 1000, 0, '{}', false,"
            " 'ACTIVE', now(), now(), 0, 'CATEGORY', %s)",
            (VOUCHER_ID, VOUCHER_CODE, plan.sale_start, plan.sale_end,
             [str(category_id(k)) for k in range(4)]))

    qr_salt = seed_checkin(plan, password_hash) if CHECKIN else None
    print("MANIFEST " + json.dumps(manifest(plan, qr_salt)), flush=True)
    wait_for_booking(plan)


def seed_checkin(plan, password_hash):
    """TT05: an organization whose check-in staff are assigned to the event, and issued tickets."""
    log(f"Identity: organization, {STAFF} check-in staff assigned to the TT05 event")
    with pg("identity") as conn, conn.cursor() as cur:
        cur.execute("SELECT id FROM roles WHERE code = 'CHECKIN_STAFF' AND org_id IS NULL")
        role = cur.fetchone()[0]
        cur.executemany(
            "INSERT INTO accounts (id, email, password_hash, display_name, status, terms_accepted_at,"
            " terms_version, created_at, updated_at) VALUES (%s, %s, %s, %s, 'ACTIVE', now(), 'v1', now(), now())",
            [(staff_id(n), staff_email(n), password_hash, f"Loadtest staff {n:03d}") for n in range(1, STAFF + 1)])
        cur.execute(
            "INSERT INTO organizations (id, owner_account_id, display_name, legal_name, org_type,"
            " verification_status, status, created_at, updated_at)"
            " VALUES (%s, %s, 'Loadtest organization', 'Loadtest organization', 'COMPANY', 'APPROVED',"
            " 'ACTIVE', now(), now())", (ORG_ID, staff_id(1)))
        cur.executemany(
            "INSERT INTO organization_memberships (id, org_id, account_id, role_id, is_representative,"
            " status, joined_at) VALUES (%s, %s, %s, %s, false, 'ACTIVE', now())",
            [(membership_id(n), ORG_ID, staff_id(n), role) for n in range(1, STAFF + 1)])
        cur.executemany(
            "INSERT INTO event_staff_assignments (membership_id, event_id, assigned_at) VALUES (%s, %s, now())",
            [(membership_id(n), event_id(TT05_INDEX)) for n in range(1, STAFF + 1)])

    log(f"Ticketing: {CHECKIN_TICKETS} valid tickets for the TT05 session")
    salt = secrets.token_hex(16)
    sid, eid = session_id(TT05_INDEX), event_id(TT05_INDEX)
    with pg("ticketing") as conn, conn.cursor() as cur:
        with cur.copy(
            "COPY tickets (id, order_id, order_item_id, event_id, session_id, ticket_class_name,"
            " customer_name, customer_phone, customer_email, qr_secret_hash, status, issued_at) FROM STDIN"
        ) as copy:
            for n in range(1, CHECKIN_TICKETS + 1):
                t = ticket_id(n)
                copy.write_row((t, t, t, eid, sid, "Vé hạng 1", f"Loadtest guest {n}", "0912345678",
                                f"guest{n}@{EMAIL_DOMAIN}", qr_secret(salt, t), "VALID", plan.now))
    return salt


def wait_for_booking(plan, timeout=300):
    expected = [str(session_id(i)) for i, kind in plan.events if kind in SOLD_KINDS]
    r = redis_client()
    deadline = time.time() + timeout
    while True:
        with pg("booking") as conn, conn.cursor() as cur:
            cur.execute("SELECT count(*) FROM catalog_event_sessions WHERE id = ANY(%s::uuid[])", (expected,))
            in_booking = cur.fetchone()[0]
        with_stock = sum(1 for s in expected if r.exists(f"inventory_total:{s}"))
        log(f"Booking read model {in_booking}/{len(expected)} sessions, Redis stock {with_stock}/{len(expected)}")
        if in_booking == len(expected) and with_stock == len(expected):
            return
        if time.time() > deadline:
            sys.exit("Booking did not receive every snapshot in time: check the catalog outbox and Kafka.")
        time.sleep(10)


# --- status, reconcile ------------------------------------------------------------------------


def status():
    db = mongo()
    test_events = [binary(e["_id"]) for e in db.events.find({"orgId": binary(ORG_ID)}, {"_id": 1})]
    log(f"mongo events: {len(test_events)}")
    log(f"mongo event_sessions: {db.event_sessions.count_documents({'eventId': {'$in': test_events}})}")
    ids = [str(e.as_uuid()) for e in test_events]
    outbox = {"aggregateId": {"$in": ids}}
    log(f"mongo outbox: {db.catalog_outbox_messages.count_documents(outbox)}, "
        f"not yet published: {db.catalog_outbox_messages.count_documents({**outbox, 'status': {'$ne': 'PUBLISHED'}})}")
    with pg("identity") as conn, conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM accounts WHERE email LIKE %s", (f"%@{EMAIL_DOMAIN}",))
        log(f"identity accounts (buyers + staff): {cur.fetchone()[0]}")
        cur.execute("SELECT count(*) FROM organization_memberships WHERE org_id = %s", (ORG_ID,))
        log(f"identity load-test memberships: {cur.fetchone()[0]}")
    with pg("ticketing") as conn, conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM tickets WHERE session_id = %s", (str(session_id(TT05_INDEX)),))
        log(f"ticketing TT05 tickets: {cur.fetchone()[0]}")
    with pg("booking") as conn, conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM catalog_events WHERE org_id = %s", (ORG_ID,))
        log(f"booking catalog_events: {cur.fetchone()[0]}")
        cur.execute("SELECT status, count(*) FROM orders WHERE org_id = %s GROUP BY status", (ORG_ID,))
        log(f"booking orders by status: {dict(cur.fetchall())}")
        cur.execute("SELECT used_count FROM vouchers WHERE id = %s", (VOUCHER_ID,))
        row = cur.fetchone()
        log(f"booking voucher used_count: {row[0] if row else 'missing'}")


def reconcile():
    """NFR03: sold plus held never exceeds stock, and Redis agrees with the orders."""
    sid, tid = str(session_id(TT04_INDEX)), str(ticket_type_id(TT04_INDEX))
    r = redis_client()
    left_ga = r.get(f"inventory_ga:{sid}:{tid}")
    left_total = r.get(f"inventory_total:{sid}")
    with pg("booking") as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT o.status, count(DISTINCT o.id), coalesce(sum(i.quantity), 0) FROM orders o"
            " JOIN order_items i ON i.order_id = o.id WHERE o.session_id = %s GROUP BY o.status", (sid,))
        rows = cur.fetchall()
    in_orders = sum(q for s, _, q in rows if s != "CANCELLED")
    # Taken = held by live reservations + in live orders; it can never exceed the stock.
    report = {
        "stock": SCARCE_STOCK, "redisLeftGa": left_ga, "redisLeftTotal": left_total,
        "takenPerRedis": None if left_ga is None else SCARCE_STOCK - int(left_ga),
        "ordersByStatus": {s: {"orders": n, "tickets": q} for s, n, q in rows},
        "ticketsInLiveOrders": in_orders,
        "oversold": in_orders > SCARCE_STOCK or (left_ga is not None and int(left_ga) < 0),
        # Holds past their end that the expiry worker has not released yet (stock not back).
        "expiryBacklog": r.zcount("reservation_expiry", "-inf", int(time.time() * 1000)),
        "expiryIndexSize": r.zcard("reservation_expiry"),
    }
    print("RECONCILE " + json.dumps(report), flush=True)


def checkin():
    """TT05: every valid ticket checked in at most once."""
    sid = str(session_id(TT05_INDEX))
    with pg("ticketing") as conn, conn.cursor() as cur:
        cur.execute("SELECT status, count(*) FROM tickets WHERE session_id = %s GROUP BY status", (sid,))
        tickets = dict(cur.fetchall())
        cur.execute(
            "SELECT s.result, count(*) FROM checkin_scans s JOIN tickets t ON t.id = s.ticket_id"
            " WHERE t.session_id = %s GROUP BY s.result", (sid,))
        scans = dict(cur.fetchall())
        cur.execute(
            "SELECT count(*) FROM (SELECT s.ticket_id FROM checkin_scans s JOIN tickets t ON t.id = s.ticket_id"
            " WHERE t.session_id = %s AND s.result = 'ACCEPTED' GROUP BY s.ticket_id HAVING count(*) > 1) d", (sid,))
        double = cur.fetchone()[0]
    print("CHECKIN " + json.dumps({"ticketsByStatus": tickets, "scansByResult": scans,
                                   "ticketsAcceptedTwice": double}), flush=True)


def reset_checkin():
    """TT05 again: drop the session's tickets and scans, issue fresh ones under a new QR salt."""
    sid = str(session_id(TT05_INDEX))
    with pg("ticketing") as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM checkin_scans WHERE ticket_id IN (SELECT id FROM tickets WHERE session_id = %s)",
                    (sid,))
        log(f"Ticketing: {cur.rowcount} check-in scans")
        # A join, not "aggregate_id = x OR aggregate_id IN (subquery)": the OR stops Postgres from
        # hashing the subquery and the delete ran for over 15 minutes on 420,000 tickets.
        cur.execute("DELETE FROM outbox_events WHERE status = 'PUBLISHED' AND aggregate_id = %s", (sid,))
        cur.execute("DELETE FROM outbox_events o USING tickets t WHERE o.status = 'PUBLISHED'"
                    " AND t.session_id = %s AND o.aggregate_id = t.id::text", (sid,))
        cur.execute("DELETE FROM tickets WHERE session_id = %s", (sid,))
        log(f"Ticketing: {cur.rowcount} tickets")
    with pg("analytics") as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM session_checkin_stats WHERE session_id = %s", (sid,))
    plan = Plan(datetime.now(timezone.utc).replace(microsecond=0))
    log(f"Ticketing: {CHECKIN_TICKETS} fresh tickets")
    salt = secrets.token_hex(16)
    eid = event_id(TT05_INDEX)
    with pg("ticketing") as conn, conn.cursor() as cur:
        with cur.copy(
            "COPY tickets (id, order_id, order_item_id, event_id, session_id, ticket_class_name,"
            " customer_name, customer_phone, customer_email, qr_secret_hash, status, issued_at) FROM STDIN"
        ) as copy:
            for n in range(1, CHECKIN_TICKETS + 1):
                t = ticket_id(n)
                copy.write_row((t, t, t, eid, sid, "Vé hạng 1", f"Loadtest guest {n}", "0912345678",
                                f"guest{n}@{EMAIL_DOMAIN}", qr_secret(salt, t), "VALID", plan.now))
    print("MANIFEST " + json.dumps(manifest(plan, salt)), flush=True)


# --- cleanup ----------------------------------------------------------------------------------


def cleanup():
    plan = Plan(datetime.now(timezone.utc))
    event_ids = [str(event_id(i)) for i, _ in plan.events]
    session_ids = [str(session_id(i, n)) for i, kind in plan.events for n in range(plan.session_count(i, kind))]
    account_ids = [str(account_id(n)) for n in range(1, ACCOUNTS + 1)]

    with pg("booking") as conn, conn.cursor() as cur:
        cur.execute("SELECT id FROM orders WHERE event_id = ANY(%s::uuid[])", (event_ids,))
        orders = [str(row[0]) for row in cur.fetchall()]
        log(f"Booking: removing {len(orders)} orders and the catalog read model of {len(event_ids)} events")
        cur.execute("DELETE FROM voucher_usages WHERE voucher_id = %s OR order_id = ANY(%s::uuid[])", (VOUCHER_ID, orders))
        cur.execute("DELETE FROM order_cancellations WHERE order_id = ANY(%s::uuid[])", (orders,))
        cur.execute("DELETE FROM order_items WHERE order_id = ANY(%s::uuid[])", (orders,))
        cur.execute("DELETE FROM outbox_events WHERE aggregate_id = ANY(%s) AND status = 'PUBLISHED'", (orders,))
        cur.execute("DELETE FROM orders WHERE id = ANY(%s::uuid[])", (orders,))
        cur.execute("DELETE FROM catalog_session_seats WHERE session_id = ANY(%s::uuid[])", (session_ids,))
        cur.execute("DELETE FROM catalog_event_sessions WHERE event_id = ANY(%s::uuid[])", (event_ids,))
        cur.execute("DELETE FROM catalog_ticket_types WHERE event_id = ANY(%s::uuid[])", (event_ids,))
        cur.execute("DELETE FROM catalog_events WHERE id = ANY(%s::uuid[])", (event_ids,))
        cur.execute("DELETE FROM vouchers WHERE id = %s", (VOUCHER_ID,))
        cur.execute("SELECT count(*) FROM outbox_events WHERE aggregate_id = ANY(%s)", (orders,))
        log(f"Booking: {cur.fetchone()[0]} order events still waiting for the relay (rerun cleanup later)")

    with pg("notification") as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM in_app_notifications WHERE account_id = ANY(%s::uuid[])", (account_ids,))
        log(f"Notification: {cur.rowcount} in-app notifications")
        cur.execute("DELETE FROM notifications WHERE recipient_account_id = ANY(%s::uuid[])", (account_ids,))
        log(f"Notification: {cur.rowcount} notification records")

    sid = str(session_id(TT05_INDEX))
    with pg("ticketing") as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM checkin_scans WHERE ticket_id IN (SELECT id FROM tickets WHERE session_id = %s)",
                    (sid,))
        log(f"Ticketing: {cur.rowcount} check-in scans")
        # A join, not "aggregate_id = x OR aggregate_id IN (subquery)": the OR stops Postgres from
        # hashing the subquery and the delete ran for over 15 minutes on 420,000 tickets.
        cur.execute("DELETE FROM outbox_events WHERE status = 'PUBLISHED' AND aggregate_id = %s", (sid,))
        cur.execute("DELETE FROM outbox_events o USING tickets t WHERE o.status = 'PUBLISHED'"
                    " AND t.session_id = %s AND o.aggregate_id = t.id::text", (sid,))
        log(f"Ticketing: {cur.rowcount} published check-in events")
        cur.execute("DELETE FROM tickets WHERE session_id = %s", (sid,))
        log(f"Ticketing: {cur.rowcount} tickets")
    with pg("analytics") as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM session_checkin_stats WHERE session_id = %s", (sid,))
        log(f"Analytics: {cur.rowcount} check-in stats")

    staff_ids = [str(staff_id(n)) for n in range(1, STAFF + 1)]
    with pg("identity") as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM event_staff_assignments WHERE membership_id IN"
                    " (SELECT id FROM organization_memberships WHERE org_id = %s)", (ORG_ID,))
        cur.execute("DELETE FROM organization_memberships WHERE org_id = %s", (ORG_ID,))
        cur.execute("DELETE FROM organizations WHERE id = %s", (ORG_ID,))
        log(f"Identity: organization {cur.rowcount}")
        cur.execute("DELETE FROM accounts WHERE id = ANY(%s::uuid[]) AND email LIKE %s",
                    (account_ids + staff_ids, f"%@{EMAIL_DOMAIN}"))
        log(f"Identity: {cur.rowcount} accounts")

    r = redis_client()
    keys = 0
    # One pass over the keyspace for every fixture session (ids share a prefix), not one per session:
    # Redis also holds the runs' reservation keys, and 1,500 full scans took minutes.
    for key in r.scan_iter("inventory_ga:1a7e5e55-*", count=5000):
        keys += r.delete(key)
    for sid in session_ids:
        keys += r.delete(f"inventory_total:{sid}")
    log(f"Redis: {keys} stock keys")

    # By id rather than marker: Catalog rewrites whole documents (the outbox relay marking a
    # message published, status jobs), which drops fields it does not know.
    db = mongo()
    event_binaries = [binary(event_id(i)) for i, _ in plan.events]
    removed = {
        "catalog_outbox_messages": db.catalog_outbox_messages.delete_many({"aggregateId": {"$in": event_ids}}),
        "event_sessions": db.event_sessions.delete_many({"eventId": {"$in": event_binaries}}),
        "events": db.events.delete_many({"_id": {"$in": event_binaries}}),
        "categories": db.categories.delete_many({"_id": {"$in": [category_id(k) for k in range(4)]}}),
    }
    for name, result in removed.items():
        log(f"Mongo {name}: {result.deleted_count}")
    log("Search drops the events on its next pass (30 s); public detail cache expires on its TTL.")


if __name__ == "__main__":
    action = sys.argv[1] if len(sys.argv) > 1 else ""
    actions = {"seed": seed, "status": status, "reconcile": reconcile, "checkin": checkin,
               "reset-checkin": reset_checkin, "cleanup": cleanup}
    if action not in actions:
        sys.exit("usage: seed.py seed|status|reconcile|checkin|reset-checkin|cleanup")
    actions[action]()
