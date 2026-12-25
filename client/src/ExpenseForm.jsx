import { useState } from 'react';
import { splitEqually } from '../../shared/settle.js';
import { api } from './api.js';
import { money, today, toInput, toPaise } from './format.js';
import { Dialog, ErrorText, Field } from './ui.jsx';

// True when the saved shares are what an equal split would give.
function wasEqual(expense) {
  const expected = splitEqually(expense.amount, expense.splits.length);
  return expense.splits.every((s, i) => s.share === expected[i]);
}

export default function ExpenseForm({ path, members, expense, onSaved, onClose }) {
  const [description, setDescription] = useState(expense?.description ?? '');
  const [amount, setAmount] = useState(expense ? toInput(expense.amount) : '');
  const [paidBy, setPaidBy] = useState(expense?.paidBy ?? members.find((m) => m.isYou).id);
  const [date, setDate] = useState(expense?.date ?? today());
  const [splitType, setSplitType] = useState(expense && !wasEqual(expense) ? 'exact' : 'equal');
  const [included, setIncluded] = useState(
    () => new Set(expense ? expense.splits.map((s) => s.memberId) : members.map((m) => m.id)),
  );
  const [exact, setExact] = useState(
    () => Object.fromEntries(expense?.splits.map((s) => [s.memberId, toInput(s.share)]) ?? []),
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const total = toPaise(amount) ?? 0;
  const sharing = members.filter((m) => included.has(m.id));
  const equalShares = splitEqually(total, sharing.length || 1);
  const assigned = members.reduce((sum, m) => sum + (toPaise(exact[m.id] ?? '') ?? 0), 0);
  const left = total - assigned;

  function toggle(id) {
    const next = new Set(included);
    next.has(id) ? next.delete(id) : next.add(id);
    setIncluded(next);
  }

  async function send(method, body, message) {
    setBusy(true);
    setError('');
    try {
      await api(method, `${path}/expenses${expense ? `/${expense.id}` : ''}`, body);
      await onSaved(message);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (!total) return setError('Enter an amount in rupees, like 1250 or 99.50.');
    if (splitType === 'exact') {
      const wrong = members.find((m) => exact[m.id]?.trim() && toPaise(exact[m.id]) === null);
      if (wrong) return setError(`Check the amount for ${wrong.name}. Use numbers like 250 or 99.50.`);
      if (left !== 0) {
        return setError(left > 0 ? `${money(left)} still needs to be shared out.` : `The shares are ${money(-left)} over the total.`);
      }
    }
    const splits = splitType === 'equal'
      ? sharing.map((m) => ({ memberId: m.id }))
      : members
          .map((m) => ({ memberId: m.id, share: toPaise(exact[m.id] ?? '') ?? 0 }))
          .filter((s) => s.share > 0);
    send(expense ? 'PUT' : 'POST', { description, amount: total, paidBy, date, splitType, splits },
      expense ? 'Expense updated' : 'Expense added');
  }

  return (
    <Dialog title={expense ? 'Edit expense' : 'Add expense'} onClose={onClose}>
      <form onSubmit={submit} onChange={() => setError('')}>
        <label className="amount-field">
          <span>Amount</span>
          <span className="amount-box">
            <i aria-hidden="true">₹</i>
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)}
              placeholder="0" maxLength={12} autoComplete="off" required data-focus />
          </span>
        </label>
        <Field label="What was it for?">
          <input value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder="Dinner at the shack" maxLength={80} required />
        </Field>
        <div className="pair">
          <Field label="Paid by">
            <select value={paidBy} onChange={(e) => setPaidBy(Number(e.target.value))}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.isYou ? 'You' : m.name}</option>)}
            </select>
          </Field>
          <Field label="Date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
        </div>

        <fieldset>
          <legend>Shared</legend>
          <div className="switch">
            {[['equal', 'Equally'], ['exact', 'By amount']].map(([value, text]) => (
              <label key={value}>
                <input type="radio" name="split" checked={splitType === value} onChange={() => setSplitType(value)} />
                <span>{text}</span>
              </label>
            ))}
          </div>
          <ul className="shares">
            {members.map((m) => {
              const name = m.isYou ? 'You' : m.name;
              const position = sharing.indexOf(m);
              return (
                <li key={m.id}>
                  {splitType === 'equal' ? (
                    <label>
                      <input type="checkbox" checked={included.has(m.id)} onChange={() => toggle(m.id)} />
                      <span>{name}</span>
                      <b>{position >= 0 && total > 0 ? money(equalShares[position]) : '–'}</b>
                    </label>
                  ) : (
                    <label>
                      <span>{name}</span>
                      <input inputMode="decimal" value={exact[m.id] ?? ''} placeholder="0" maxLength={12}
                        autoComplete="off" onChange={(e) => setExact({ ...exact, [m.id]: e.target.value })} />
                    </label>
                  )}
                </li>
              );
            })}
          </ul>
          {splitType === 'exact' && total > 0 && (
            <p className={left === 0 ? 'owed' : 'muted'} role="status">
              {left === 0 ? 'Shares match the total' : left > 0 ? `${money(left)} left to share out` : `${money(-left)} too much`}
            </p>
          )}
        </fieldset>

        <ErrorText>{error}</ErrorText>
        <div className="form-actions">
          <button className="button primary" disabled={busy}>{expense ? 'Save changes' : 'Add expense'}</button>
          {expense && (
            <button type="button" className="button danger" disabled={busy}
              onClick={() => (confirming ? send('DELETE', undefined, 'Expense deleted') : setConfirming(true))}>
              {confirming ? 'Yes, delete it' : 'Delete'}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
