#!/usr/bin/env node
/**
 * Update playlist M3U di KV.
 *
 * Pemakaian:
 *   WORKER_URL=https://yoyong-update-worker.<acct>.workers.dev \
 *   ADMIN_TOKEN=xxx \
 *   node scripts/update-playlist.mjs ./examples/playlist.m3u
 */
import { readFile } from "node:fs/promises";
import { argv, env, exit } from "node:process";

const WORKER_URL = env.WORKER_URL;
const ADMIN_TOKEN = env.ADMIN_TOKEN;
const filePath = argv[2];

if (!WORKER_URL || !ADMIN_TOKEN) {
  console.error("ERROR: env WORKER_URL dan ADMIN_TOKEN wajib di-set");
  exit(1);
}
if (!filePath) {
  console.error("Pemakaian: update-playlist.mjs <path-ke-playlist.m3u>");
  exit(1);
}

const buf = await readFile(filePath);
console.log(`Upload ${filePath} (${buf.byteLength} bytes) ke ${WORKER_URL}/api/admin/playlist`);

const resp = await fetch(`${WORKER_URL}/api/admin/playlist`, {
  method: "POST",
  headers: {
    "authorization": `Bearer ${ADMIN_TOKEN}`,
    "content-type": "audio/x-mpegurl",
  },
  body: buf,
});
const text = await resp.text();
console.log(resp.status, text);
if (!resp.ok) exit(1);
