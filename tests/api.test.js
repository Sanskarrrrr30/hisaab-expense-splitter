import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../server/app.js';
import { openDb } from '../server/db.js';

let db, server, base;

before(async () => {
  db = await openDb(); // in memory
  server = createApp(db).listen(0);
  await new Promise((done) => server.once('listening', done));
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await db.close();
});

// A tiny browser: remembers its own cookie.
function browser() {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', cookie },
      body: body && JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const raw = await res.text();
    return { status: res.status, body: raw ? JSON.parse(raw) : null };
  };
}

async function signUp(name) {
  const call = browser();
  const email = `${name.toLowerCase()}@example.test`;
  assert.equal((await call('POST', '/auth/register', { name, email, password: `pass-for-${name}` })).status, 201);
  return call;
}

async function groupWith(call, ...names) {
  const { body } = await call('POST', '/groups', { name: 'Goa trip' });
  for (const name of names) await call('POST', `/groups/${body.id}/members`, { name });
  const { body: full } = await call('GET', `/groups/${body.id}`);
  return { path: `/groups/${body.id}`, group: full.group, ids: full.group.members.map((m) => m.id) };
}

const equal = (ids) => ids.map((memberId) => ({ memberId }));

test('sign up, sign out and sign in', async () => {
  const call = await signUp('Asha');
  assert.equal((await call('GET', '/auth/me')).body.user.name, 'Asha');
  await call('POST', '/auth/logout');
  assert.equal((await call('GET', '/auth/me')).status, 401);
  const login = (password) => call('POST', '/auth/login', { email: 'ASHA@example.test', password });
  assert.equal((await login('wrong')).status, 401);
  assert.equal((await login('pass-for-Asha')).status, 200);
  const again = await browser()('POST', '/auth/register', { name: 'X', email: 'asha@example.test', password: 'long-enough' });
  assert.equal(again.status, 409);
});

test('add, edit, settle and delete an expense', async () => {
  const call = await signUp('Bina');
  const { path, ids } = await groupWith(call, 'Ravi', 'Meera');
  const expense = { description: 'Hotel', amount: 90000, date: '2026-12-25', paidBy: ids[0], splits: equal(ids) };
  const created = await call('POST', `${path}/expenses`, expense);
  assert.equal(created.status, 201);

  const read = async () => (await call('GET', path)).body.group;
  const balances = async () => (await read()).members.map((m) => m.balance);
  assert.deepEqual(await balances(), [60000, -30000, -30000]);
  assert.equal((await read()).expenses[0].date, '2026-12-25');

  const edit = await call('PUT', `${path}/expenses/${created.body.id}`, {
    ...expense, splitType: 'exact',
    splits: [{ memberId: ids[1], share: 50000 }, { memberId: ids[2], share: 40000 }],
  });
  assert.equal(edit.status, 204);
  assert.deepEqual(await balances(), [90000, -50000, -40000]);

  for (const s of (await read()).suggestions) {
    assert.equal((await call('POST', `${path}/payments`, s)).status, 201);
  }
  assert.deepEqual(await balances(), [0, 0, 0]);
  assert.deepEqual((await read()).suggestions, []);

  const [payment] = (await read()).payments;
  await call('DELETE', `${path}/payments/${payment.id}`);
  assert.notDeepEqual(await balances(), [0, 0, 0]);
  await call('DELETE', `${path}/expenses/${created.body.id}`);
  assert.equal((await read()).expenses.length, 0);
});

test('bad expenses are refused', async () => {
  const call = await signUp('Chetan');
  const { path, ids } = await groupWith(call, 'Ravi');
  const good = { description: 'Tea', amount: 100, date: '2026-12-25', paidBy: ids[0], splits: equal(ids) };
  const bad = [
    { amount: 0 }, { amount: 10.5 }, { amount: '100' }, { amount: 100_000_001 }, { amount: 1 },
    { description: '  ' }, { date: '2026-02-31' }, { paidBy: 999999 },
    { splits: [] }, { splits: equal([ids[0], ids[0]]) }, { splits: equal([999999]) }, { splits: [null] },
    { splitType: 'exact', splits: [{ memberId: ids[0], share: 99 }] },
  ];
  for (const change of bad) {
    const res = await call('POST', `${path}/expenses`, { ...good, ...change });
    assert.equal(res.status, 400, JSON.stringify(change));
  }
  assert.equal((await call('GET', path)).body.group.expenses.length, 0);
});

test('outsiders cannot see or change a group', async () => {
  const owner = await signUp('Divya');
  const stranger = await signUp('Farhan');
  const { path, ids } = await groupWith(owner, 'Ravi');
  assert.equal((await stranger('GET', path)).status, 404);
  assert.equal((await stranger('POST', `${path}/members`, { name: 'Me' })).status, 404);
  assert.equal((await stranger('POST', `${path}/payments`, { from: ids[0], to: ids[1], amount: 1 })).status, 404);
  assert.equal((await browser()('GET', path)).status, 401);

  // Someone else's expense cannot be changed through your own group.
  const mine = await groupWith(stranger, 'Ravi');
  const body = { description: 'Cab', amount: 200, date: '2026-12-25', paidBy: ids[0], splits: equal(ids) };
  const { body: expense } = await owner('POST', `${path}/expenses`, body);
  await stranger('DELETE', `${mine.path}/expenses/${expense.id}`);
  const res = await stranger('PUT', `${mine.path}/expenses/${expense.id}`, { ...body, paidBy: mine.ids[0], splits: equal(mine.ids) });
  assert.equal(res.status, 404);
  assert.equal((await owner('GET', path)).body.group.expenses.length, 1);
});

test('each demo visitor gets a private trip, and old demos are deleted', async () => {
  const first = browser();
  const second = browser();
  assert.equal((await first('POST', '/auth/demo')).status, 201);
  assert.equal((await second('POST', '/auth/demo')).status, 201);
  const [trip] = (await first('GET', '/groups')).body.groups;
  assert.equal(trip.yourBalance, 766887);
  assert.equal((await second('GET', `/groups/${trip.id}`)).status, 404);

  const keep = await signUp('Jaya');
  await groupWith(keep, 'Ravi');
  await db.query("UPDATE groups SET created_at = now() - interval '2 days' WHERE id = $1", [trip.id]);
  await db.query("UPDATE users SET created_at = now() - interval '2 days' WHERE name IN ('Aarav', 'Jaya')");
  await browser()('POST', '/auth/demo');
  assert.equal((await first('GET', '/auth/me')).status, 401);
  assert.equal((await keep('GET', '/groups')).body.groups.length, 1);
});

test('a demo account cannot be opened with a password', async () => {
  const { body } = await browser()('POST', '/auth/demo');
  const res = await browser()('POST', '/auth/login', { email: body.user.email, password: 'none' });
  assert.equal(res.status, 401);
});

test('a friend claims their name with the invite link', async () => {
  const owner = await signUp('Gita');
  const { path, group, ids } = await groupWith(owner, 'Harsh');
  const link = `/invites/${group.inviteCode}`;
  const friend = await signUp('Harshvardhan');
  const { body } = await friend('GET', link);
  assert.deepEqual(body.unclaimed, [{ id: ids[1], name: 'Harsh' }]);
  assert.equal((await friend('POST', `${link}/join`, { memberId: ids[1] })).status, 200);
  assert.equal((await friend('GET', path)).body.group.members[1].isYou, true);

  const late = await signUp('Isha');
  assert.equal((await late('POST', `${link}/join`, { memberId: ids[1] })).status, 409);
  assert.equal((await late('POST', `${link}/join`)).status, 200);
  await late('POST', `${link}/join`); // joining twice changes nothing
  assert.equal((await owner('GET', path)).body.group.members.length, 3);
});
