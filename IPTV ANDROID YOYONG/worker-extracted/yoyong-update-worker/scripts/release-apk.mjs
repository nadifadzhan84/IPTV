#!/usr/bin/env node
/**
 * Release APK baru ke worker.
 *
 * Pemakaian:
 *   WORKER_URL=https://yoyong-update-worker.<acct>.workers.dev \
 *   ADMIN_TOKEN=xxx \
 *   node scripts/release-apk.mjs \
 *     --file ./Yoyong-Masamba-TV_v5.apk \
 *     --version 5 \
 *     --versionName 5.0.0 \
 *     --changelog "Tambah channel + fix buffering"
 *
 * Untuk APK > 95 MB, script ini otomatis switch ke upload langsung via
 * `wrangler r2 object put` lalu memanggil endpoint admin untuk meta-only update.
 */

import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { argv, env, exit } from "node:process";

function parseArgs() {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith("--")) {
      const key = k.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        out[key] = true;
      } else {
        out[key] = next;
        i++;
      }
    }
  }
  return out;
}

const args = parseArgs();
const WORKER_URL = env.WORKER_URL;
const ADMIN_TOKEN = env.ADMIN_TOKEN;

if (!WORKER_URL || !ADMIN_TOKEN) {
  console.error("ERROR: env WORKER_URL dan ADMIN_TOKEN wajib di-set");
  exit(1);
}
if (!args.file || !args.version || !args.versionName) {
  console.error(
    "Pemakaian: release-apk.mjs --file <apk> --version <code> --versionName <name> [--changelog <text>] [--r2-bucket <name>]"
  );
  exit(1);
}

const filePath = args.file;
const versionCode = String(args.version);
const versionName = String(args.versionName);
const changelog = args.changelog ? String(args.changelog) : "";
const r2Bucket = args["r2-bucket"] || "yoyong-apks";

const info = await stat(filePath);
console.log(`APK: ${filePath} (${(info.size / 1024 / 1024).toFixed(2)} MB)`);

const buf = await readFile(filePath);
const sha256 = createHash("sha256").update(buf).digest("hex");
console.log(`sha256: ${sha256}`);

const WORKER_BODY_LIMIT = 95 * 1024 * 1024;

if (info.size <= WORKER_BODY_LIMIT) {
  console.log("→ Upload via worker /api/admin/release ...");
  const resp = await fetch(`${WORKER_URL}/api/admin/release`, {
    method: "POST",
    headers: {
      "authorization": `Bearer ${ADMIN_TOKEN}`,
      "content-type": "application/vnd.android.package-archive",
      "x-version-code": versionCode,
      "x-version-name": versionName,
      "x-changelog": changelog,
    },
    body: buf,
  });
  const text = await resp.text();
  console.log(resp.status, text);
  if (!resp.ok) exit(1);
} else {
  console.log("→ APK > 95 MB, upload langsung ke R2 via wrangler ...");
  const key = `apks/yoyong-v${versionCode}.apk`;
  const r2Res = spawnSync(
    "npx",
    ["wrangler", "r2", "object", "put", `${r2Bucket}/${key}`, "--file", filePath],
    { stdio: "inherit" }
  );
  if (r2Res.status !== 0) {
    console.error("wrangler r2 object put gagal");
    exit(1);
  }
  // Bikin endpoint admin yang menerima meta only? Untuk kesederhanaan,
  // kalau APK > 95 MB, tulis version.json langsung ke KV lewat wrangler kv.
  const meta = {
    versionCode: Number(versionCode),
    versionName,
    apkKey: key,
    url: `/api/download?v=${versionCode}`,
    changelog,
    sha256,
    sizeBytes: info.size,
    releasedAt: new Date().toISOString(),
  };
  const kvRes = spawnSync(
    "npx",
    [
      "wrangler",
      "kv",
      "key",
      "put",
      "--binding=YOYONG_KV",
      "version:current",
      JSON.stringify(meta),
      "--remote",
    ],
    { stdio: "inherit" }
  );
  if (kvRes.status !== 0) {
    console.error("wrangler kv key put gagal");
    exit(1);
  }
  console.log("Selesai. version:current di KV sudah ter-update.");
}

console.log("\nVerifikasi:");
console.log(`  curl ${WORKER_URL}/api/version`);
