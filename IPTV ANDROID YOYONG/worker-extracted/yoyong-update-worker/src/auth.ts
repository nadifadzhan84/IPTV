/**
 * Cookie session helpers untuk admin dashboard.
 *
 * Format cookie value: "<expiryUnixSeconds>.<base64UrlHmacSignature>"
 * HMAC dihitung dari ADMIN_TOKEN sebagai key. Token tidak pernah disimpan
 * di cookie itu sendiri — cookie cuma carrier of authenticated state.
 */

export const SESSION_COOKIE_NAME = "yoyong_admin_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 jam

function base64UrlEncode(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(s: string): Uint8Array {
  const padded = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacSign(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return new Uint8Array(sig);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function createSessionCookie(adminToken: string, now = Date.now()): Promise<string> {
  const expiry = Math.floor(now / 1000) + SESSION_TTL_SECONDS;
  const sig = await hmacSign(adminToken, String(expiry));
  return `${expiry}.${base64UrlEncode(sig)}`;
}

export async function verifySessionCookie(
  adminToken: string,
  cookieValue: string,
  now = Date.now()
): Promise<boolean> {
  const dot = cookieValue.indexOf(".");
  if (dot < 0) return false;
  const expiryStr = cookieValue.slice(0, dot);
  const sigPart = cookieValue.slice(dot + 1);
  const expiry = Number(expiryStr);
  if (!Number.isInteger(expiry) || expiry <= 0) return false;
  if (expiry < Math.floor(now / 1000)) return false;
  let providedSig: Uint8Array;
  try {
    providedSig = base64UrlDecode(sigPart);
  } catch {
    return false;
  }
  const expectedSig = await hmacSign(adminToken, expiryStr);
  return constantTimeEqual(providedSig, expectedSig);
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function buildSessionSetCookie(value: string, secure = true): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearSessionCookie(secure = true): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=0",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export async function isAdminAuthenticated(request: Request, adminToken: string): Promise<boolean> {
  // 1) Bearer token (untuk script / curl)
  const auth = request.headers.get("authorization") ?? "";
  if (adminToken && auth === `Bearer ${adminToken}`) return true;

  // 2) Session cookie (untuk browser dashboard)
  const cookies = parseCookies(request.headers.get("cookie"));
  const session = cookies[SESSION_COOKIE_NAME];
  if (session) return verifySessionCookie(adminToken, session);

  return false;
}
