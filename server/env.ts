import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function loadDotEnv(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

const dataDir = path.resolve(process.cwd(), process.env.DATA_DIR || './data');
fs.mkdirSync(dataDir, { recursive: true });

function resolveSessionSecret(): string {
  const configured = (process.env.SESSION_SECRET || '').trim();
  if (configured.length >= 16) {
    return configured;
  }
  const secretFile = path.join(dataDir, '.session_secret');
  if (fs.existsSync(secretFile)) {
    const existing = fs.readFileSync(secretFile, 'utf-8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

const cookieSecureRaw = (process.env.COOKIE_SECURE || 'auto').toLowerCase();
const allowRegRaw = (process.env.ALLOW_REGISTRATION ?? 'true').toLowerCase();

export const config = {
  port: Number(process.env.PORT || 3000),
  allowRegistration: allowRegRaw !== 'false' && allowRegRaw !== '0',
  inviteCode: (process.env.INVITE_CODE || '').trim(),
  sessionSecret: resolveSessionSecret(),
  cookieSecure: (
    cookieSecureRaw === 'true' || cookieSecureRaw === 'false' ? cookieSecureRaw : 'auto'
  ) as 'auto' | 'true' | 'false',
  dataDir,
  dbPath: path.join(dataDir, 'todo.db'),
};
