import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { computeBalances, simplifyDebts, splitEqually } from '../shared/settle.js';
import { HttpError, date, id, paise, text } from './validate.js';

// Reads one group with everything the group screen needs.
async function loadGroup(db, groupId, userId) {
  const [group, members, expenses, splits, payments] = await Promise.all([
    db.query('SELECT id, name, invite_code AS "inviteCode" FROM groups WHERE id = $1', [groupId]),
    db.query(
      `SELECT id, name, user_id IS NOT NULL AS joined, COALESCE(user_id = $2, false) AS "isYou"
       FROM members WHERE group_id = $1 ORDER BY id`,
      [groupId, userId],
    ),
    db.query(
      `SELECT id, description, amount_paise AS amount, paid_by AS "paidBy",
              to_char(spent_on, 'YYYY-MM-DD') AS date
       FROM expenses WHERE group_id = $1 ORDER BY spent_on DESC, id DESC`,
      [groupId],
    ),
    db.query(
      `SELECT s.expense_id AS "expenseId", s.member_id AS "memberId", s.share_paise AS share
       FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
       WHERE e.group_id = $1 ORDER BY s.member_id`,
      [groupId],
    ),
    db.query(
      `SELECT id, from_member AS "from", to_member AS "to", amount_paise AS amount, paid_at AS "paidAt"
       FROM payments WHERE group_id = $1 ORDER BY id DESC`,
      [groupId],
    ),
  ]);

  const splitsByExpense = new Map(expenses.rows.map((e) => [e.id, []]));
  for (const { expenseId, memberId, share } of splits.rows) {
    splitsByExpense.get(expenseId)?.push({ memberId, share });
  }
  const fullExpenses = expenses.rows.map((e) => ({ ...e, splits: splitsByExpense.get(e.id) }));
  const balance = computeBalances(members.rows.map((m) => m.id), fullExpenses, payments.rows);

  return {
    ...group.rows[0],
    members: members.rows.map((m) => ({ ...m, balance: balance.get(m.id) })),
    expenses: fullExpenses,
    payments: payments.rows,
    suggestions: simplifyDebts(balance),
  };
}

// Checks the expense form and works out each person's share.
function readExpense(body, memberIds) {
  const description = text(body.description, 'what it was for');
  const amount = paise(body.amount);
  const spentOn = date(body.date);
  if (!memberIds.has(body.paidBy)) throw new HttpError(400, 'Choose who paid.');

  const splits = Array.isArray(body.splits) ? body.splits : [];
  const people = splits.map((s) => s?.memberId);
  if (!people.length) throw new HttpError(400, 'Choose at least one person to share this.');
  if (new Set(people).size !== people.length || people.some((p) => !memberIds.has(p))) {
    throw new HttpError(400, 'The people sharing this expense are not valid.');
  }

  let shares;
  if (body.splitType === 'exact') {
    shares = splits.map((s) => paise(s.share));
    if (shares.reduce((a, b) => a + b, 0) !== amount) {
      throw new HttpError(400, 'The shares must add up to the total.');
    }
  } else {
    if (amount < people.length) throw new HttpError(400, 'That amount is too small to split.');
    shares = splitEqually(amount, people.length);
  }
  return {
    description, amount, spentOn, paidBy: body.paidBy,
    splits: people.map((memberId, i) => ({ memberId, share: shares[i] })),
  };
}

async function insertSplits(tx, expenseId, splits) {
  for (const { memberId, share } of splits) {
    await tx.query(
      'INSERT INTO expense_splits (expense_id, member_id, share_paise) VALUES ($1, $2, $3)',
      [expenseId, memberId, share],
    );
  }
}

export function groupRoutes(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    const { rows } = await db.query(
      `SELECT g.id FROM groups g JOIN members m ON m.group_id = g.id
       WHERE m.user_id = $1 ORDER BY g.id DESC`,
      [req.user.id],
    );
    const groups = await Promise.all(rows.map((g) => loadGroup(db, g.id, req.user.id)));
    res.json({
      groups: groups.map((g) => ({
        id: g.id,
        name: g.name,
        people: g.members.map((m) => m.name),
        yourBalance: g.members.find((m) => m.isYou).balance,
      })),
    });
  });

  router.post('/', async (req, res) => {
    const name = text(req.body.name, 'a group name', 60);
    const groupId = await db.transaction(async (tx) => {
      const { rows } = await tx.query(
        'INSERT INTO groups (name, invite_code) VALUES ($1, $2) RETURNING id',
        [name, randomBytes(9).toString('base64url')],
      );
      await tx.query('INSERT INTO members (group_id, user_id, name) VALUES ($1, $2, $3)', [
        rows[0].id, req.user.id, req.user.name,
      ]);
      return rows[0].id;
    });
    res.status(201).json({ id: groupId });
  });

  // Every route below needs the user to belong to the group.
  // Outsiders get 404, so they cannot even learn that the group exists.
  router.use('/:groupId', async (req, res, next) => {
    req.groupId = id(req.params.groupId);
    const { rows } = await db.query('SELECT id, user_id FROM members WHERE group_id = $1', [req.groupId]);
    if (!rows.some((m) => m.user_id === req.user.id)) throw new HttpError(404, 'Group not found.');
    req.memberIds = new Set(rows.map((m) => m.id));
    next();
  });

  router.get('/:groupId', async (req, res) => {
    res.json({ group: await loadGroup(db, req.groupId, req.user.id) });
  });

  router.post('/:groupId/members', async (req, res) => {
    const name = text(req.body.name, 'a name', 40);
    if (req.memberIds.size >= 50) throw new HttpError(400, 'A group can have up to 50 people.');
    const { rows } = await db.query(
      `INSERT INTO members (group_id, name) VALUES ($1, $2)
       ON CONFLICT (group_id, name) DO NOTHING RETURNING id`,
      [req.groupId, name],
    );
    if (!rows[0]) throw new HttpError(409, `${name} is already in this group.`);
    res.status(201).json({ id: rows[0].id });
  });

  router.post('/:groupId/expenses', async (req, res) => {
    const e = readExpense(req.body, req.memberIds);
    // A transaction saves the expense and its shares together, or not at all.
    const expenseId = await db.transaction(async (tx) => {
      const { rows } = await tx.query(
        `INSERT INTO expenses (group_id, description, amount_paise, paid_by, spent_on)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [req.groupId, e.description, e.amount, e.paidBy, e.spentOn],
      );
      await insertSplits(tx, rows[0].id, e.splits);
      return rows[0].id;
    });
    res.status(201).json({ id: expenseId });
  });

  router.put('/:groupId/expenses/:expenseId', async (req, res) => {
    const expenseId = id(req.params.expenseId);
    const e = readExpense(req.body, req.memberIds);
    await db.transaction(async (tx) => {
      const { rows } = await tx.query(
        `UPDATE expenses SET description = $3, amount_paise = $4, paid_by = $5, spent_on = $6
         WHERE id = $1 AND group_id = $2 RETURNING id`,
        [expenseId, req.groupId, e.description, e.amount, e.paidBy, e.spentOn],
      );
      if (!rows[0]) throw new HttpError(404, 'That expense no longer exists.');
      await tx.query('DELETE FROM expense_splits WHERE expense_id = $1', [expenseId]);
      await insertSplits(tx, expenseId, e.splits);
    });
    res.status(204).end();
  });

  router.delete('/:groupId/expenses/:expenseId', async (req, res) => {
    await db.query('DELETE FROM expenses WHERE id = $1 AND group_id = $2', [
      id(req.params.expenseId), req.groupId,
    ]);
    res.status(204).end();
  });

  router.post('/:groupId/payments', async (req, res) => {
    const { from, to } = req.body;
    const amount = paise(req.body.amount);
    if (!req.memberIds.has(from) || !req.memberIds.has(to) || from === to) {
      throw new HttpError(400, 'Choose two different people from this group.');
    }
    const { rows } = await db.query(
      `INSERT INTO payments (group_id, from_member, to_member, amount_paise)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [req.groupId, from, to, amount],
    );
    res.status(201).json({ id: rows[0].id });
  });

  router.delete('/:groupId/payments/:paymentId', async (req, res) => {
    await db.query('DELETE FROM payments WHERE id = $1 AND group_id = $2', [
      id(req.params.paymentId), req.groupId,
    ]);
    res.status(204).end();
  });

  return router;
}

export function inviteRoutes(db) {
  const router = Router();

  async function findInvite(code, userId) {
    const { rows } = await db.query('SELECT id, name FROM groups WHERE invite_code = $1', [code]);
    if (!rows[0]) throw new HttpError(404, 'This invite link does not work. Ask for a new one.');
    const members = await db.query('SELECT id, name, user_id FROM members WHERE group_id = $1 ORDER BY id', [rows[0].id]);
    return {
      group: rows[0],
      members: members.rows,
      alreadyJoined: members.rows.some((m) => m.user_id === userId),
    };
  }

  router.get('/:code', async (req, res) => {
    const { group, members, alreadyJoined } = await findInvite(req.params.code, req.user.id);
    res.json({
      group,
      alreadyJoined,
      unclaimed: members.filter((m) => !m.user_id).map(({ id, name }) => ({ id, name })),
    });
  });

  // With memberId: take over a name already in the group. Without: join as a new person.
  router.post('/:code/join', async (req, res) => {
    const { group, members, alreadyJoined } = await findInvite(req.params.code, req.user.id);
    if (!alreadyJoined && req.body.memberId) {
      const { rows } = await db.query(
        `UPDATE members SET user_id = $1 WHERE id = $2 AND group_id = $3 AND user_id IS NULL RETURNING id`,
        [req.user.id, id(req.body.memberId), group.id],
      );
      if (!rows[0]) throw new HttpError(409, 'Someone already took that name. Pick another.');
    } else if (!alreadyJoined) {
      const taken = new Set(members.map((m) => m.name));
      let name = req.user.name;
      for (let n = 2; taken.has(name); n++) name = `${req.user.name} ${n}`;
      await db.query('INSERT INTO members (group_id, user_id, name) VALUES ($1, $2, $3)', [
        group.id, req.user.id, name,
      ]);
    }
    res.json({ id: group.id });
  });

  return router;
}
