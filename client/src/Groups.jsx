import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { money, nameList } from './format.js';
import { Dialog, ErrorText, Field } from './ui.jsx';

export function Standing({ paise }) {
  if (paise === 0) return <span className="muted">Settled up</span>;
  return paise > 0
    ? <span className="owed">You get back <b>{money(paise)}</b></span>
    : <span className="owes">You owe <b>{money(-paise)}</b></span>;
}

export default function Groups() {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    document.title = 'Your groups · Hisaab';
    api('GET', '/groups').then((d) => setGroups(d.groups)).catch((e) => setError(e.message));
  }, []);

  if (!groups) return <main className="page narrow"><ErrorText>{error}</ErrorText></main>;

  return (
    <main className="page narrow">
      <div className="page-head">
        <h1>Your groups</h1>
        {groups.length > 0 && (
          <button className="button primary" onClick={() => setAdding(true)}>New group</button>
        )}
      </div>
      {groups.length === 0 ? (
        <div className="empty">
          <h2>Start with a trip, a flat or a dinner</h2>
          <p>Make a group, add the people in it, then write down the first expense.</p>
          <button className="button primary" onClick={() => setAdding(true)}>New group</button>
        </div>
      ) : (
        <ul className="group-list">
          {groups.map((group) => (
            <li key={group.id}>
              <Link to={`/groups/${group.id}`}>
                <span>
                  <strong>{group.name}</strong>
                  <small>{nameList(group.people)}</small>
                </span>
                <Standing paise={group.yourBalance} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {adding && <NewGroup onClose={() => setAdding(false)} />}
    </main>
  );
}

function NewGroup({ onClose }) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get('name');
    setBusy(true);
    try {
      const { id } = await api('POST', '/groups', { name });
      navigate(`/groups/${id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog title="New group" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Group name">
          <input name="name" placeholder="Goa, December" maxLength={60} required data-focus />
        </Field>
        <ErrorText>{error}</ErrorText>
        <button className="button primary" disabled={busy}>Create group</button>
      </form>
    </Dialog>
  );
}
