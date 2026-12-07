import crypto from 'node:crypto';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { findUserById, toPublicUser } from './db.js';
import { config } from './env.js';
import type { PublicUser } from './types.js';

const COOKIE_NAME = 'qingtodo_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

interface SessionPayload {
  uid: string;
  u: string;
  exp: number;
}

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf-8').digest();
}

export function safeEqualString(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

function sign(data: string): string {
  return crypto
    .createHmac('sha256', config.sessionSecret)
    .update(data, 'utf-8')
    .digest('base64url');
}

export function createSessionToken(user: { id: string; username: string }): string {
  const payload: SessionPayload = {
    uid: user.id,
    u: user.username,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = sign(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expected = sign(encoded);
  if (!safeEqualString(signature, expected)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.u !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function shouldUseSecureCookie(c: Context): boolean {
  if (config.cookieSecure === 'true') return true;
  if (config.cookieSecure === 'false') return false;
  const forwardedProto = c.req.header('x-forwarded-proto');
  if (forwardedProto) {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return c.req.url.startsWith('https://');
}

export function setSessionCookie(c: Context, user: { id: string; username: string }): void {
  const token = createSessionToken(user);
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: shouldUseSecureCookie(c),
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, COOKIE_NAME, { path: '/' });
}

export function getAuthenticatedUser(c: Context): PublicUser | null {
  const token = getCookie(c, COOKIE_NAME);
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const user = findUserById(payload.uid);
  if (!user) return null;
  return toPublicUser(user);
}

// In-memory rate limiters per IP (15-min sliding window)
const RATE_WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const registerAttempts = new Map<string, { count: number; resetAt: number }>();

export function getClientIp(c: Context): string {
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return c.req.header('x-real-ip') || 'unknown';
}

function checkBucket(
  bucket: Map<string, { count: number; resetAt: number }>,
  ip: string,
  max: number
): { limited: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = bucket.get(ip);
  if (!entry || entry.resetAt <= now) {
    if (entry) bucket.delete(ip);
    return { limited: false, retryAfterSec: 0 };
  }
  if (entry.count >= max) {
    return { limited: true, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { limited: false, retryAfterSec: 0 };
}

function incrementBucket(bucket: Map<string, { count: number; resetAt: number }>, ip: string): void {
  const now = Date.now();
  const entry = bucket.get(ip);
  if (!entry || entry.resetAt <= now) {
    bucket.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export const isLoginRateLimited = (ip: string) => checkBucket(loginAttempts, ip, 10);
export const recordLoginFailure = (ip: string) => incrementBucket(loginAttempts, ip);
export const clearLoginFailures = (ip: string) => loginAttempts.delete(ip);

export const isRegisterRateLimited = (ip: string) => checkBucket(registerAttempts, ip, 10);
export const recordRegisterAttempt = (ip: string) => incrementBucket(registerAttempts, ip);
