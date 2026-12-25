import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from './api.js';
import { Avatar, ErrorText } from './ui.jsx';

export default function Join() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const path = `/invites/${encodeURIComponent(code)}`;

  useEffect(() => {
    api('GET', path)
      .then((data) => (data.alreadyJoined ? navigate(`/groups/${data.group.id}`, { replace: true }) : setInvite(data)))
      .catch((err) => setError(err.message));
  }, [path, navigate]);

  async function join(memberId) {
    setBusy(true);
    try {
      const { id } = await api('POST', `${path}/join`, { memberId });
      navigate(`/groups/${id}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="page narrow">
      {invite && (
        <>
          <h1>Join {invite.group.name}</h1>
          {invite.unclaimed.length > 0 && (
            <>
              <p>Is one of these you? Pick your name to take over its expenses.</p>
              <ul className="claim">
                {invite.unclaimed.map((m, i) => (
                  <li key={m.id}>
                    <button className="button" disabled={busy} onClick={() => join(m.id)}>
                      <Avatar name={m.name} tone={i + 1} /> I’m {m.name}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button className={invite.unclaimed.length ? 'text-button' : 'button primary'} disabled={busy} onClick={() => join()}>
            {invite.unclaimed.length ? 'I’m not listed, add me' : 'Join group'}
          </button>
        </>
      )}
      <ErrorText>{error}</ErrorText>
      {error && <Link to="/">Go to your groups</Link>}
    </main>
  );
}
