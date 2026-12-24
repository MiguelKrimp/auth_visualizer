const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { io } = require('socket.io-client');
const { TOTP } = require('otpauth');
const { SPY_SESSION_HEADER } = require('@auth-visualizer/common');
const base = process.env.TEST_ORIGIN;
const integration = (name, fn) => test(name, { skip: !base, timeout: 30000 }, fn);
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
    if (step.name === 'LookupUserPassword') assert.ok(!('passwordHash' in step.data));
    steps++;
    if (steps > 1) socket.emit('resume', run, step.sequence);
  });
  assert.equal(await other.socket.timeout(1000).emitWithAck('begin', run, true), false);
  assert.equal(await socket.timeout(1000).emitWithAck('begin', run, true), true);
  other.socket.emit('resume', run, 1);
  await new Promise((resolve) => setTimeout(resolve, 1300));
  assert.equal(steps, 1);
  socket.emit('resume', run, 1);
  assert.equal((await result)[0].status, 200);
  assert.equal(steps, 5);
});
integration(
  'enrollment, concurrent OTP replay, limited audience and consumed challenge',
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
  assert.match(await callback(state, cookie), /"receipt":/);
  assert.doesNotMatch(await callback(state, cookie), /"receipt":/);
  assert.equal((await post('/oidc/complete', { receipt: randomUUID() })).status, 401);
});

integration('admin authorization, pagination, role protection and picture lifecycle', async (t) => {
  const { TEST_ADMIN_NAME: name, TEST_ADMIN_PASSWORD: password } = process.env;
  if (!name || !password) return t.skip('No test admin supplied');
  const account = await create();
  const auth = basic(name, password);
  const login = await post('/admin/session', {}, auth);
  assert.equal(login.status, 200);
  const bearer = 'Bearer ' + (await login.json()).token;
  const api = (path, method = 'GET', body, authorization = bearer) =>
    fetch(base + '/admin/' + path, {
      method,
      headers: {
        authorization,
        'Content-Type': 'application/json',
        [SPY_SESSION_HEADER]: 'not-a-spy-session',
      },
      body: JSON.stringify(body),
    });
  for (const [path, method] of [
    ['users', 'GET'],
    ['users', 'POST'],
    ['users/demo', 'PATCH'],
    ['users/demo', 'DELETE'],
    ['pictures', 'GET'],
    ['pictures/1', 'GET'],
    ['pictures', 'POST'],
    ['pictures/1', 'PATCH'],
    ['pictures/1', 'DELETE'],
  ]) {
    assert.equal((await api(path, method, undefined, '')).status, 401);
    assert.equal((await api(path, method, undefined, account)).status, 403);
  }
  const username = randomUUID();
  const body = { username, role: 'user', password: randomUUID() };
  assert.equal((await api('users', 'POST', body)).status, 201);
  assert.equal((await api('users', 'POST', body)).status, 409);
  const users = await (await api('users?q=' + username)).json();
  assert.equal(users.total, 1);
  assert.deepEqual(Object.keys(users.items[0]).sort(), ['createdAt', 'role', 'username']);
  assert.equal((await (await api('users?q=' + username + '&page=1')).json()).items.length, 0);
  assert.equal((await api('users/' + username, 'PATCH', { role: 'admin' })).status, 204);
  const jwt = await post('/login/jwt', {}, basic(username, body.password));
  assert.equal(jwt.status, 200);
  const oldLogin = 'Bearer ' + (await jwt.text());
  const admin = await post('/admin/session', {}, basic(username, body.password));
  assert.equal(admin.status, 200);
  const temporary = 'Bearer ' + (await admin.json()).token;
  assert.equal((await api('users/' + username, 'PATCH', { role: 'user' })).status, 204);
  assert.equal((await api('users', 'GET', undefined, temporary)).status, 403);
  assert.equal((await api('users/' + username, 'DELETE')).status, 204);
  assert.equal((await api('users/' + username, 'DELETE')).status, 404);
  assert.equal((await api('users', 'POST', { ...body, role: 'admin' })).status, 201);
  assert.equal((await api('users', 'GET', undefined, temporary)).status, 401);
  assert.equal(
    (await fetch(base + '/documents/catpics', { headers: { authorization: oldLogin } })).status,
    401,
  );
  assert.equal((await api('users/' + username, 'DELETE')).status, 204);
  assert.equal((await api('users/' + encodeURIComponent(name), 'DELETE')).status, 409);
  assert.equal(
    (await api('users/' + encodeURIComponent(name), 'PATCH', { role: 'user' })).status,
    409,
  );
  assert.equal(
    (await api('pictures', 'POST', { name: 'bad', dataUrl: 'data:image/png;base64,YnJva2Vu' }))
      .status,
    400,
  );
  const png = await require('sharp')({
    create: { width: 10, height: 10, channels: 3, background: 'blue' },
  })
    .png()
    .toBuffer();
  const picture = await api('pictures', 'POST', {
    name: username,
    dataUrl: 'data:image/png;base64,' + png.toString('base64'),
  });
  assert.equal(picture.status, 201);
  const { id } = await picture.json();
  const list = await (await api('pictures?q=' + username)).json();
  assert.equal(list.items.length, 1);
  assert.ok(!('dataUrl' in list.items[0]));
  assert.equal((await api('pictures/' + id, 'PATCH', { name: 'Updated' })).status, 204);
  const detail = await (await api('pictures/' + id)).json();
  assert.equal(detail.name, 'Updated');
  assert.match(detail.dataUrl, /^data:image\/webp/);
  assert.equal((await api('pictures/' + id, 'DELETE')).status, 204);
  assert.equal((await api('pictures/' + id)).status, 404);
});
