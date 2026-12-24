const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { io } = require('socket.io-client');
const { TOTP } = require('otpauth');
const { SPY_SESSION_HEADER } = require('@auth-visualizer/common');
const base = process.env.TEST_ORIGIN;
const integration = (name, fn) => test(name, { skip: !base, timeout: 15000 }, fn);
const basic = (user, password) => 'Basic ' + Buffer.from(user + ':' + password).toString('base64');
async function create() {
  const username = randomUUID(),
    password = randomUUID();
  const result = await post('/users', { username, password });
  assert.equal(result.status, 201);
  return basic(username, password);
}
function post(path, body, authorization) {
  return fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(authorization ? { authorization } : {}) },
    body: JSON.stringify(body),
  });
}
integration('HTTP 202 completes before pauses; other sockets cannot advance the run', async (t) => {
  const authorization = await create();
  const connect = async () => {
    const socket = io(base + '/spy', { transports: ['websocket'], forceNew: true });
    t.after(() => socket.disconnect());
    const [session] = await once(socket, 'sessionId');
    return { socket, session };
  };
  const { socket, session } = await connect();
  const other = await connect();
  const request = (id) =>
    fetch(base + '/login/jwt', {
      method: 'POST',
      headers: { authorization, [SPY_SESSION_HEADER]: id },
      signal: AbortSignal.timeout(1000),
    });
  assert.equal((await request('unknown')).status, 409);
  const response = await request(session);
  assert.equal(response.status, 202);
  const { run } = await response.json();
  assert.equal((await request(session)).status, 409);
  const result = once(socket, 'result');
  let steps = 0;
  socket.on('pause', (step) => {
    assert.equal(step.run, run);
    steps++;
    if (steps > 1) socket.emit('resume', run, step.sequence);
  });
  socket.emit('begin', run, true);
  other.socket.emit('resume', run, 1);
  await new Promise((resolve) => setTimeout(resolve, 1300));
  assert.equal(steps, 1);
  socket.emit('resume', run, 1);
  assert.equal((await result)[0].status, 200);
  assert.equal(steps, 5);
});
integration(
  'enrollment, concurrent OTP replay, limited audience and expired challenge',
  async () => {
    const authorization = await create();
    const begin = async () => (await post('/login/totp/start', {}, authorization)).json();
    const verify = (challenge, code) => post('/login/totp/verify', { challenge, code });
    const doc = (authorization) => fetch(base + '/documents/totp', { headers: { authorization } });
    const { setupKey, challenge, qr } = await begin();
    assert.match(qr, /^data:image\/png/);
    const otp = new TOTP({ secret: setupKey });
    const code = otp.generate();
    const response = await verify(challenge, code);
    assert.equal(response.status, 200);
    assert.equal((await doc('Bearer ' + (await response.text()))).status, 200);
    assert.equal((await doc(authorization)).status, 401);
    const login = await post('/login/jwt', {}, authorization);
    assert.equal((await doc('Bearer ' + (await login.text()))).status, 401);
    assert.equal((await verify(challenge, code)).status, 401);
    const again = await begin();
    assert.equal(again.setupKey, undefined);
    assert.equal((await verify(again.challenge, code)).status, 401);
    const a = await begin(),
      b = await begin();
    const next = otp.generate({ timestamp: Date.now() + 30000 });
    const results = await Promise.all([verify(a.challenge, next), verify(b.challenge, next)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 401]);
  },
);

integration('OIDC rejects an unbound callback and stale receipts', async (t) => {
  const features = await (await fetch(base + '/features')).json();
  if (!features.oidc) return t.skip('No OIDC provider configured');
  const start = await fetch(base + '/oidc/start', { redirect: 'manual' });
  assert.equal(start.status, 302);
  const target = new URL(start.headers.get('location'));
  assert.equal(target.searchParams.get('code_challenge_method'), 'S256');
  const state = target.searchParams.get('state');
  assert.ok(state && target.searchParams.get('nonce'));
  const cookie = start.headers.get('set-cookie').split(';')[0];
  const callback = async (state, cookie) =>
    (
      await fetch(base + '/oidc/callback?code=unused&state=' + state, { headers: { cookie } })
    ).text();
  assert.doesNotMatch(await callback('invalid', cookie), /"receipt":/);
  assert.doesNotMatch(await callback(state, ''), /"receipt":/);
  assert.equal((await post('/oidc/complete', { receipt: randomUUID() })).status, 401);
});
