const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const { SpySession } = require('../dist/api/spySession/SpySession.js');

function fixture(timeout = 1000) {
  const socket = Object.assign(new EventEmitter(), { connected: true });
  const session = new SpySession(socket, timeout);
  const task = async (spy) => {
    await spy.step('VerifyPassword', { valid: true });
    await spy.step('VerifyPassword', { valid: true });
    return { status: 200, body: 'ok' };
  };
  return { socket, session, task };
}
test('only the matching run and step may advance, with exactly one result', async () => {
  const { session, socket, task } = fixture();
  const run = session.reserve(task);
  assert.equal(session.reserve(task), undefined);
  const result = once(socket, 'result');
  const seen = [];
  socket.on('pause', (step) => seen.push(step.sequence));
  socket.emit('begin', run, true);
  socket.emit('resume', 'other', 1);
  socket.emit('resume', run, 3);
  socket.emit('begin', run, true);
  assert.deepEqual(seen, [1]);
  socket.emit('resume', run, 1);
  await new Promise((resolve) => setImmediate(resolve));
  socket.emit('resume', run, 1);
  assert.deepEqual(seen, [1, 2]);
  socket.emit('resume', run, 2);
  assert.deepEqual(await result, [{ run, status: 200, body: 'ok' }]);
  assert.ok(session.reserve(task));
  socket.emit('disconnect');
});
test('timeout, cancel and disconnect release the session without accumulating listeners', async () => {
  const { session, socket, task } = fixture(25);
  for (const action of ['timeout', 'abort', 'disconnect']) {
    const run = session.reserve(task);
    const result = once(socket, 'result');
    socket.emit('begin', run, true);
    if (action !== 'timeout') socket.emit(action, run);
    assert.equal((await result)[0].status, 408);
  }
  const run = session.reserve(task);
  const result = once(socket, 'result');
  socket.emit('begin', run, false);
  assert.equal((await result)[0].status, 200);
  assert.equal(socket.listenerCount('resume'), 1);
});
test('a late begin is rejected even if the original timeout result was missed', async () => {
  const { session, socket, task } = fixture(25);
  const run = session.reserve(task);
  const [expired] = await once(socket, 'result');
  assert.equal(expired.status, 408);
  const ack = await new Promise((resolve) => socket.emit('begin', run, true, resolve));
  assert.equal(ack, false);
});
