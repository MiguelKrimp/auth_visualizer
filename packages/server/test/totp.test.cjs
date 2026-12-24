const { test } = require('node:test');
const assert = require('node:assert/strict');
const { TOTP } = require('otpauth');
Object.assign(process.env, {
  CLIENT_ORIGIN: 'http://localhost',
  DEMO_USER_USERNAME: 'test',
  DEMO_USER_PASSWORD: 'unused',
  DB_USERNAME: 'test',
  DB_PASSWORD: 'unused',
  DB_HOST: 'localhost',
  HOSTNAME: 'localhost',
  JWT_SECRET: 'unused',
});
const { matchingStep } = require('../dist/services/TotpService');
test('TOTP accepts one step of skew, preserves leading zeros and rejects malformed or stale codes', () => {
  const secret = 'JBSWY3DPEHPK3PXP';
  const otp = new TOTP({ secret });
  const now = 1730000450000;
  const code = otp.generate({ timestamp: now });
  assert.equal(code, '059198');
  const step = Math.floor(now / 30000);
  assert.equal(matchingStep(secret, code, now), step);
  assert.equal(matchingStep(secret, code, now + 30000), step);
  assert.equal(matchingStep(secret, code, now - 30000), step);
  assert.equal(matchingStep(secret, code, now + 60000), null);
  assert.equal(matchingStep(secret, '123', now), null);
});
