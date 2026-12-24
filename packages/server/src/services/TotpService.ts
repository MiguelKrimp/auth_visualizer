import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from 'node:crypto';

import type { TotpPrompt } from '@auth-visualizer/common';
import { Secret, TOTP } from 'otpauth';
import { toDataURL } from 'qrcode';

import DataSource from '../database/DataSource';
import { TotpFactor } from '../database/entities/TotpFactor';
import { User } from '../database/entities/User';
import { EnvironmentVars } from '../Environment';
import { ExpiringStore } from './ExpiringStore';

const encodedKey = process.env.TOTP_ENCRYPTION_KEY;
if (encodedKey && !/^[a-f0-9]{64}$/i.test(encodedKey))
  throw new Error('TOTP_ENCRYPTION_KEY must be 32 bytes encoded as hex');
const key = encodedKey
  ? Buffer.from(encodedKey, 'hex')
  : EnvironmentVars.development
    ? Buffer.from(hkdfSync('sha256', EnvironmentVars.jwtSecret, '', 'demo-totp-v1', 32))
    : undefined;
export const totpEnabled = !!key;

function encrypt(username: string, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key!, iv);
  cipher.setAAD(Buffer.from(username));
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}
function decrypt(username: string, encrypted: string) {
  const bytes = Buffer.from(encrypted, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', key!, bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(username));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8');
}
const period = 30;
function otp(label: string, secret: string) {
  return new TOTP({ issuer: 'Auth Visualizer', label, secret, period, digits: 6 });
}
export function matchingStep(secret: string, code: string, timestamp = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  const delta = otp('demo', secret).validate({ token: code, window: 1, timestamp });
  return delta === null ? null : Math.floor(timestamp / (period * 1000)) + delta;
}
type Pending = { username: string; createdAt: number; registration: string; enrollment?: string };
const challenges = new ExpiringStore<Pending>(180000);
const attempts = new ExpiringStore<number>(180000);
export async function beginTotp(user: User): Promise<TotpPrompt> {
  const { username } = user;
  const factor = await DataSource.getRepository(TotpFactor).findOneBy({ username });
  const challenge = randomUUID();
  const pending: Pending = {
    username,
    createdAt: user.createdAt.getTime(),
    registration: factor?.registration ?? randomUUID(),
  };
  if (factor) {
    challenges.set(challenge, pending);
    return { challenge };
  }
  const setupKey = new Secret({ size: 20 }).base32;
  pending.enrollment = encrypt(username, setupKey);
  const qr = await toDataURL(otp(username, setupKey).toString(), { margin: 2, width: 220 });
  challenges.set(challenge, pending);
  return { challenge, setupKey, qr };
}

export async function verifyTotp(challenge: string, code: string) {
  const pending = challenges.take(challenge);
  if (!pending) return;
  const { username, registration, enrollment } = pending;
  const count = attempts.get(username) ?? 0;
  if (count >= 5) return;
  attempts.set(username, count + 1);
  // The user lock covers first-time registration as well as two concurrent submissions.
  return DataSource.transaction(async (manager) => {
    const user = await manager.findOne(User, {
      where: { username },
      lock: { mode: 'pessimistic_write' },
    });
    if (!user || user.createdAt.getTime() !== pending.createdAt) return;
    const factor = await manager.findOneBy(TotpFactor, { username });
    if (factor && (factor.registration !== registration || enrollment)) return;
    const encrypted = factor?.encrypted ?? enrollment;
    if (!encrypted) return;
    const step = matchingStep(decrypt(username, encrypted), code);
    if (step === null || (factor && step <= factor.lastStep)) return;
    await manager.save(TotpFactor, { username, encrypted, lastStep: step, registration });
    attempts.take(username);
    return { username, registration };
  });
}
