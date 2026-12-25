// The "Try the demo" button. Every visitor gets their own sample trip,
// so there is no shared password and nobody can spoil it for others.
import { randomBytes } from 'node:crypto';
import { splitEqually } from '../shared/settle.js';

const names = ['Aarav', 'Priya', 'Kabir', 'Neha', 'Rohan'];
const everyone = [0, 1, 2, 3, 4];

// [what, paise, who paid, days ago, who shares it]. People are positions in "names".
const expenses = [
  ['Train tickets', 615000, 1, 7, everyone],
  ['Guest house, 3 nights', 1350000, 0, 6, everyone],
  ['Scooter rental', 240000, 2, 6, [0, 2, 3, 4]],
  ['Fish thali lunch', 178000, 3, 5, everyone],
  ['Petrol', 64050, 4, 5, [0, 2, 3, 4]],
  ['Dinner at the shack', 392500, 2, 4, everyone],
];

export function startDemo(db) {
  return db.transaction(async (tx) => {
    // Clear demos older than a day. Expenses and payments go first because they point to
    // members, then groups (which remove their members), then users.
    const old = "SELECT id FROM groups WHERE is_demo AND created_at < now() - interval '1 day'";
    await tx.query(`DELETE FROM expenses WHERE group_id IN (${old})`);
    await tx.query(`DELETE FROM payments WHERE group_id IN (${old})`);
    await tx.query(`DELETE FROM groups WHERE id IN (${old})`);
    await tx.query(
      `DELETE FROM users u WHERE is_demo AND created_at < now() - interval '1 day'
       AND NOT EXISTS (SELECT 1 FROM members m WHERE m.user_id = u.id)`,
    );

    const code = randomBytes(9).toString('base64url');
    const { rows: [user] } = await tx.query(
      `INSERT INTO users (name, email, password_hash, is_demo) VALUES ($1, $2, 'none', true)
       RETURNING id, name, email`,
      [names[0], `demo-${code.toLowerCase()}@example.invalid`],
    );
    const { rows: [group] } = await tx.query(
      "INSERT INTO groups (name, invite_code, is_demo) VALUES ('Goa with friends', $1, true) RETURNING id",
      [code],
    );
    const members = [];
    for (const [i, name] of names.entries()) {
      const { rows } = await tx.query(
        'INSERT INTO members (group_id, user_id, name) VALUES ($1, $2, $3) RETURNING id',
        [group.id, i === 0 ? user.id : null, name],
      );
      members.push(rows[0].id);
    }
    for (const [description, amount, payer, daysAgo, people] of expenses) {
      const { rows } = await tx.query(
        `INSERT INTO expenses (group_id, description, amount_paise, paid_by, spent_on)
         VALUES ($1, $2, $3, $4, CURRENT_DATE - $5::int) RETURNING id`,
        [group.id, description, amount, members[payer], daysAgo],
      );
      const shares = splitEqually(amount, people.length);
      for (const [i, person] of people.entries()) {
        await tx.query(
          'INSERT INTO expense_splits (expense_id, member_id, share_paise) VALUES ($1, $2, $3)',
          [rows[0].id, members[person], shares[i]],
        );
      }
    }
    return user;
  });
}
