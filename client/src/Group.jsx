import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from './api.js';
import ExpenseForm from './ExpenseForm.jsx';
import { dayLabel, money } from './format.js';
import { Standing } from './Groups.jsx';
import { Avatar, Dialog, ErrorText, Field, Rosette } from './ui.jsx';

export default function Group() {
  const { groupId } = useParams();
  const path = `/groups/${groupId}`;
  const [group, setGroup] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null); // 'people', 'new', or the expense being edited
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api('GET', path);
      setGroup(data.group);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [path]);

  useEffect(() => {
    load();
    // Friends may have added something while this tab was in the background.
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  useEffect(() => {
    if (group) document.title = `${group.name} · Hisaab`;
  }, [group]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!group) {
    return (
      <main className="page narrow">
        <ErrorText>{error}</ErrorText>
        {error && <Link to="/">Go to your groups</Link>}
      </main>
    );
  }

  const people = new Map(group.members.map((m, i) => [m.id, { ...m, tone: i }]));
  const label = (id) => (people.get(id).isYou ? 'You' : people.get(id).name);
  const you = group.members.find((m) => m.isYou);
  const total = group.expenses.reduce((sum, e) => sum + e.amount, 0);

  async function change(method, url, body, message) {
    setBusy(true);
    try {
      await api(method, path + url, body);
      await load();
      setNotice(message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saved(message) {
    setOpen(null);
    await load();
    setNotice(message);
  }

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>{group.name}</h1>
          <p className="standing"><Standing paise={you.balance} /></p>
        </div>
        <div className="actions">
          <button className="button" onClick={() => setOpen('people')}>Add people</button>
          <button className="button primary" onClick={() => setOpen('new')}>Add expense</button>
        </div>
      </div>
      <ErrorText>{error}</ErrorText>

      <div className="columns">
        <aside>
          <Settle group={group} people={people} label={label} busy={busy}
            onPaid={(s) => change('POST', '/payments', s, `${money(s.amount)} payment recorded`)} />
          <Balances members={group.members} />
          {group.payments.length > 0 && (
            <section>
              <h2>Payments made</h2>
              <ul className="paid-list">
                {group.payments.map((p) => (
                  <li key={p.id}>
                    <span>{label(p.from)} paid {people.get(p.to).isYou ? 'you' : label(p.to)}</span>
                    <b>{money(p.amount)}</b>
                    <button className="text-button" disabled={busy}
                      aria-label={`Undo payment of ${money(p.amount)} from ${label(p.from)}`}
                      onClick={() => change('DELETE', `/payments/${p.id}`, undefined, 'Payment undone')}>
                      Undo
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>

        <section className="expenses">
          <div className="section-head">
            <h2>Expenses</h2>
            {total > 0 && <span className="muted">{money(total)} in total</span>}
          </div>
          {group.expenses.length === 0 ? (
            <div className="empty">
              <h3>{group.members.length === 1 ? 'Who else is in this group?' : 'No expenses yet'}</h3>
              <p>
                {group.members.length === 1
                  ? 'Add the people you share costs with. They don’t need an account.'
                  : 'Add the first bill and choose who shares it.'}
              </p>
              <button className="button" onClick={() => setOpen(group.members.length === 1 ? 'people' : 'new')}>
                {group.members.length === 1 ? 'Add people' : 'Add expense'}
              </button>
            </div>
          ) : (
            <ExpenseList expenses={group.expenses} people={people} label={label} you={you} onOpen={setOpen} />
          )}
        </section>
      </div>

      {open === 'people' && <People group={group} path={path} onAdded={load} onClose={() => setOpen(null)} />}
      {open && open !== 'people' && (
        <ExpenseForm path={path} members={group.members} expense={open === 'new' ? null : open}
          onSaved={saved} onClose={() => setOpen(null)} />
      )}
      <div className="notice" role="status">{notice && <span>{notice}</span>}</div>
    </main>
  );
}

function Settle({ group, people, label, busy, onPaid }) {
  if (!group.expenses.length) return null;
  const count = group.suggestions.length;
  return (
    <section>
      <h2>{count === 0 ? 'All settled' : `Settle up in ${count} ${count === 1 ? 'payment' : 'payments'}`}</h2>
      {count === 0 && <p className="muted">Nobody owes anything right now.</p>}
      <ul className="notes">
        {group.suggestions.map((s) => (
          <li key={`${s.from}-${s.to}`} className={`note tone-${people.get(s.from).tone % 6}`}>
            <Rosette />
            <span className="note-names">
              {label(s.from)} {people.get(s.from).isYou ? 'pay' : 'pays'}{' '}
              {people.get(s.to).isYou ? 'you' : label(s.to)}
            </span>
            <span className="note-amount">{money(s.amount)}</span>
            <button className="button" disabled={busy} onClick={() => onPaid(s)}>Mark as paid</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Bars grow right for people owed money and left for people who owe.
function Balances({ members }) {
  const largest = Math.max(...members.map((m) => Math.abs(m.balance)));
  if (largest === 0) return null;
  return (
    <section>
      <h2>Balances</h2>
      <ul className="balances">
        {members.map((m) => (
          <li key={m.id} className={m.balance < 0 ? 'owes' : m.balance > 0 ? 'owed' : 'muted'}>
            <span className="balance-name">{m.isYou ? 'You' : m.name}</span>
            <span className="balance-text">
              {m.balance === 0 ? 'settled' : `${m.balance < 0 ? (m.isYou ? 'owe' : 'owes') : m.isYou ? 'get back' : 'gets back'} ${money(Math.abs(m.balance))}`}
            </span>
            <span className="beam" aria-hidden="true">
              <i style={{ width: `${(Math.abs(m.balance) / largest) * 50}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ExpenseList({ expenses, people, label, you, onOpen }) {
  const days = Map.groupBy
    ? Map.groupBy(expenses, (e) => e.date)
    : expenses.reduce((map, e) => map.set(e.date, [...(map.get(e.date) ?? []), e]), new Map());

  return [...days].map(([date, list]) => (
    <div className="day" key={date}>
      <h3>{dayLabel(date)}</h3>
      <ul>
        {list.map((e) => {
          const share = e.splits.find((s) => s.memberId === you.id)?.share ?? 0;
          const effect = (e.paidBy === you.id ? e.amount : 0) - share;
          return (
            <li key={e.id}>
              <button className="expense" onClick={() => onOpen(e)}>
                <Avatar name={people.get(e.paidBy).name} tone={people.get(e.paidBy).tone} />
                <span className="expense-main">
                  <strong>{e.description}</strong>
                  <small>{label(e.paidBy)} paid {money(e.amount)}, shared by {e.splits.length}</small>
                </span>
                <span className={`expense-effect ${effect > 0 ? 'owed' : effect < 0 ? 'owes' : 'muted'}`}>
                  <small>{effect > 0 ? 'you lent' : effect < 0 ? 'you borrowed' : 'no change'}</small>
                  {effect !== 0 && <b>{money(Math.abs(effect))}</b>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  ));
}

function People({ group, path, onAdded, onClose }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const link = `${location.origin}/join/${group.inviteCode}`;

  async function add(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await api('POST', `${path}/members`, { name });
      setName('');
      setError('');
      await onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError('Could not copy. Select the link and copy it yourself.');
    }
  }

  return (
    <Dialog title="People in this group" onClose={onClose}>
      <ul className="people">
        {group.members.map((m, i) => (
          <li key={m.id}>
            <Avatar name={m.name} tone={i} />
            <span>{m.name}{m.isYou && ' (you)'}</span>
            <small>{m.joined ? 'Has joined' : 'Name only'}</small>
          </li>
        ))}
      </ul>
      <form onSubmit={add}>
        <Field label="Add someone by name">
          <span className="inline">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required data-focus />
            <button className="button" disabled={busy}>Add</button>
          </span>
        </Field>
      </form>
      <ErrorText>{error}</ErrorText>
      <Field label="Or share this link so they can join and see the group">
        <span className="inline">
          <input value={link} readOnly onFocus={(e) => e.target.select()} />
          <button type="button" className="button" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
        </span>
      </Field>
    </Dialog>
  );
}
