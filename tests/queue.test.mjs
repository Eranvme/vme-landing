import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanRegistration, replay } from '../netlify/lib/queue.mjs';

const form = { firstName: 'Noa', email: 'noa@example.com', ageConfirmed: true, marketingConsent: true, source: 'shira', submissionId: 'abcd-12345' };
function store(entries = {}) {
  const data = new Map(Object.entries(entries));
  return { data, list: async () => ({ blobs: [...data.keys()].map((key) => ({ key })) }), get: async (k) => data.get(k) ?? null, setJSON: async (k, v) => void data.set(k, v), delete: async (k) => void data.delete(k) };
}

test('keeps known fields only and refuses bots and junk', () => {
  const clean = cleanRegistration({ ...form, extra: 'x' });
  assert.equal(clean.extra, undefined);
  assert.equal(clean.source, 'shira');
  for (const bad of [null, 'x', { ...form, botField: 'y' }, { ...form, email: 'no' }, { ...form, ageConfirmed: false }, { ...form, submissionId: '../x' }]) assert.equal(cleanRegistration(bad), null);
});

test('delivers, sets invalid ones aside, and keeps the rest', async () => {
  const pending = store({ ok: { n: 'ok' }, bad: { n: 'bad' }, down: { n: 'down' }, busy: { n: 'busy' }, net: { n: 'net' } });
  const rejected = store();
  const status = { ok: 201, bad: 400, down: 503, busy: 429 };
  const send = async (_url, init) => {
    const { n } = JSON.parse(init.body);
    if (n === 'net') throw new Error('offline');
    return new Response('{}', { status: status[n] });
  };
  assert.deepEqual(await replay({ pending, rejected, send }), { delivered: 1, rejected: 1, waiting: 3 });
  assert.deepEqual([...pending.data.keys()], ['down', 'busy', 'net']);
  assert.deepEqual([...rejected.data.keys()], ['bad']);
});

test('stops at its time budget without dropping anything', async () => {
  const pending = store({ a: {}, b: {} });
  let t = 0;
  const result = await replay({ pending, rejected: store(), budgetMs: 5, now: () => (t += 4), send: async () => new Response('{}') });
  assert.equal(result.delivered + result.waiting, 2);
  assert.equal(pending.data.size, result.waiting);
});
