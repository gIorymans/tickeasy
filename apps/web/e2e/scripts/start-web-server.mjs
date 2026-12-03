#!/usr/bin/env node
/**
 * Starts `next dev` for Playwright's webServer and tees stdout/stderr into
 * `test-results/next-server.log` synchronously so the E2E guard can scan
 * server-side errors immediately after each test finishes.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(SCRIPT_DIR, "..", "..");
const TEST_RESULTS_DIR = path.join(WEB_ROOT, "test-results");
const ARCHIVE_LOG_PATH = path.join(TEST_RESULTS_DIR, "next-server.log");
// Write live logs outside `apps/web` so Next.js 16 Turbopack's file watcher
// does not detect log writes and trigger infinite HMR recompiles/page reloads.
const LOG_PATH = path.join(os.tmpdir(), "tickeasy-e2e-next-server.log");
const NEXT_BIN = path.join(WEB_ROOT, "node_modules", "next", "dist", "bin", "next");

const port = process.env.PORT || "3000";

fs.writeFileSync(LOG_PATH, "", "utf8");
// Clear stale `.next` dev cache so Next.js 16 Turbopack never enters an infinite
// `✓ Compiled` HMR reload loop when Playwright starts a fresh `next dev` server.
try {
  fs.rmSync(path.join(WEB_ROOT, ".next"), { recursive: true, force: true });
} catch {
  // Ignore if `.next` is absent or partially locked.
}

function appendLog(chunk) {
  try {
    fs.appendFileSync(LOG_PATH, chunk);
  } catch {
    // Ignore transient log write errors during shutdown.
  }
}

const child = spawn(process.execPath, [NEXT_BIN, "dev", "--port", port], {
  cwd: WEB_ROOT,
  env: {
    ...process.env,
    NO_COLOR: "1",
    FORCE_COLOR: "0",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

child.stdout.on("data", (chunk) => {
  appendLog(chunk);
  process.stdout.write(chunk);
});

child.stderr.on("data", (chunk) => {
  appendLog(chunk);
  process.stderr.write(chunk);
});

function archiveLog() {
  try {
    fs.mkdirSync(TEST_RESULTS_DIR, { recursive: true });
    fs.copyFileSync(LOG_PATH, ARCHIVE_LOG_PATH);
  } catch {
    // Ignore transient archive errors during shutdown.
  }
}

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  archiveLog();
  if (!child.killed) {
    child.kill(signal);
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

child.on("exit", (code, signal) => {
  archiveLog();
  if (signal) {
    process.exit(1);
  }
  process.exit(code ?? 0);
});
