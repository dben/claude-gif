import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PendingPicks } from '../src/pending.ts';

const pick = { gifId: 'a', title: 't', description: 'd' };
const { signal } = new AbortController();

test('a call that no picker answers ends early, so Claude can show the picker', async () => {
  const pending = new PendingPicks(10, 60_000);
  assert.deepEqual(await pending.wait('id', signal), { reason: 'not opened' });
  assert.equal(pending.pick('id', pick), false);
});

test('an open picker gets the longer limit', async () => {
  const pending = new PendingPicks(60_000, 10);
  const outcome = pending.wait('id', signal);
  assert.equal(pending.opened('id'), true);
  assert.deepEqual(await outcome, { reason: 'timed out' });
});

test('only one choice is delivered', async () => {
  const pending = new PendingPicks();
  const outcome = pending.wait('id', signal);
  assert.equal(pending.pick('other', pick), false);
  assert.equal(pending.pick('id', pick), true);
  assert.equal(pending.pick('id', pick), false);
  assert.deepEqual(await outcome, { pick });
});

test('repeated calls, dropped connections and shutdown release the wait', async () => {
  const pending = new PendingPicks();
  const controller = new AbortController();
  const first = pending.wait('id', signal);
  const second = pending.wait('id', controller.signal);
  assert.deepEqual(await first, { reason: 'replaced' });
  controller.abort();
  assert.deepEqual(await second, { reason: 'closed' });
  const third = pending.wait('id', signal);
  pending.close();
  assert.deepEqual(await third, { reason: 'closed' });
});
