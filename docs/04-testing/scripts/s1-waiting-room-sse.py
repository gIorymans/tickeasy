"""Holds many SSE connections to the waiting room and reports what they received.

Standard library only. Joins N accounts while the room is on, opens one stream per entry and follows
each until ADMITTED or, with --hold-seconds, keeps them all open for that long once every stream has
been attempted. Prints one JSON line. See s1-waiting-room-load-case.md.
"""
import argparse
import asyncio
import base64
import hashlib
import hmac
import json
import time
import urllib.parse
import uuid


def b64(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=")


def token(secret, sub):
    head = b64(json.dumps({"alg": "HS256"}).encode())
    claims = {"sub": sub, "jti": uuid.uuid4().hex, "exp": int(time.time()) + 3600, "role": "BUYER"}
    body = b64(json.dumps(claims).encode())
    return (head + b"." + body + b"." + b64(hmac.new(secret, head + b"." + body, hashlib.sha256).digest())).decode()


async def http_call(host, port, method, path, auth, body=None):
    reader, writer = await asyncio.open_connection(host, port)
    payload = json.dumps(body).encode() if body is not None else b""
    writer.write(
        (
            f"{method} {path} HTTP/1.1\r\nHost: {host}\r\nAuthorization: Bearer {auth}\r\n"
            f"Content-Type: application/json\r\nContent-Length: {len(payload)}\r\nConnection: close\r\n\r\n"
        ).encode()
        + payload
    )
    await writer.drain()
    raw = await reader.read()
    writer.close()
    head, _, rest = raw.partition(b"\r\n\r\n")
    status = int(head.split(b" ", 2)[1])
    if b"chunked" in head.lower():
        decoded, pos = b"", 0
        while True:
            end = rest.find(b"\r\n", pos)
            size = int(rest[pos:end], 16)
            if size == 0:
                break
            decoded += rest[end + 2 : end + 2 + size]
            pos = end + 2 + size + 2
        rest = decoded
    return status, json.loads(rest) if rest else None


class Stats:
    def __init__(self):
        self.joined = self.join_failed = 0
        self.connected = self.connect_failed = self.dropped = 0
        self.open_now = self.open_peak = 0
        self.events = self.admitted = 0
        self.errors = {}
        self.first_event_ms = []
        self.event_gaps_ms = []


async def follow(args, stats, account, semaphore):
    auth = token(args.secret, account)
    async with semaphore:
        try:
            status, res = await http_call(args.host, args.port, "POST", "/api/v1/waiting-room-entries", auth, {"sessionId": args.session})
            if status != 201 or res["data"]["status"] != "WAITING":
                stats.join_failed += 1
                return
            entry_id = res["data"]["entryId"]
            stats.joined += 1
            reader, writer = await asyncio.open_connection(args.host, args.port, limit=1 << 16)
            start = time.monotonic()
            writer.write(
                (
                    f"GET /api/v1/waiting-room-entries/{urllib.parse.quote(entry_id)}/events HTTP/1.1\r\nHost: {args.host}\r\n"
                    f"Authorization: Bearer {auth}\r\nAccept: text/event-stream\r\n\r\n"
                ).encode()
            )
            await writer.drain()
            line = await asyncio.wait_for(reader.readline(), 30)
            if b" 200 " not in line:
                stats.connect_failed += 1
                writer.close()
                return
        except (OSError, asyncio.TimeoutError, ValueError, KeyError, IndexError) as e:
            stats.connect_failed += 1
            name = type(e).__name__
            stats.errors[name] = stats.errors.get(name, 0) + 1
            return
    stats.connected += 1
    stats.open_now += 1
    stats.open_peak = max(stats.open_peak, stats.open_now)
    last = None
    finished = False
    try:
        while True:
            line = await asyncio.wait_for(reader.readline(), args.idle_timeout)
            if not line:
                break
            if line.startswith(b"event:"):
                now = time.monotonic()
                if last is None:
                    stats.first_event_ms.append((now - start) * 1000)
                else:
                    stats.event_gaps_ms.append((now - last) * 1000)
                last = now
                stats.events += 1
                if b"ADMITTED" in line:
                    stats.admitted += 1
                    finished = True
                    break
    except (OSError, asyncio.TimeoutError):
        pass
    if not finished:
        stats.dropped += 1
    stats.open_now -= 1
    writer.close()


def pct(values, q):
    if not values:
        return None
    ordered = sorted(values)
    return round(ordered[min(len(ordered) - 1, int(len(ordered) * q))], 1)


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="localhost")
    parser.add_argument("--port", type=int, default=18080)
    parser.add_argument("--connections", type=int, required=True)
    parser.add_argument("--session", required=True)
    parser.add_argument("--jwt-secret", dest="secret", type=lambda v: v.encode(), required=True)
    parser.add_argument("--idle-timeout", type=float, default=30)
    parser.add_argument("--open-concurrency", type=int, default=100)
    parser.add_argument("--hold-seconds", type=int, default=0)
    args = parser.parse_args()

    stats = Stats()
    semaphore = asyncio.Semaphore(args.open_concurrency)
    start = time.monotonic()
    prefix = uuid.uuid4().hex[:8]
    tasks = [asyncio.create_task(follow(args, stats, f"sse-{prefix}-{i}", semaphore)) for i in range(args.connections)]
    opened_seconds = open_at_end = None
    if args.hold_seconds:
        while stats.connected + stats.connect_failed + stats.join_failed < args.connections:
            await asyncio.sleep(0.5)
        opened_seconds = round(time.monotonic() - start, 1)
        await asyncio.sleep(args.hold_seconds)
        open_at_end = stats.open_now
        for task in tasks:
            task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)
    print(
        json.dumps(
            {
                "connections": args.connections,
                "joined": stats.joined,
                "join_failed": stats.join_failed,
                "connected": stats.connected,
                "connect_failed": stats.connect_failed,
                "errors": stats.errors,
                "opened_seconds": opened_seconds,
                "open_peak": stats.open_peak,
                "open_at_end": open_at_end,
                "dropped": stats.dropped,
                "admitted": stats.admitted,
                "events": stats.events,
                "first_event_p95_ms": pct(stats.first_event_ms, 0.95),
                "event_gap_p50_ms": pct(stats.event_gaps_ms, 0.5),
                "event_gap_p95_ms": pct(stats.event_gaps_ms, 0.95),
                "event_gap_max_ms": round(max(stats.event_gaps_ms), 1) if stats.event_gaps_ms else None,
                "seconds": round(time.monotonic() - start, 1),
            }
        )
    )


asyncio.run(main())
