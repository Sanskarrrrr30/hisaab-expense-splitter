import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api.js';
import Auth from './Auth.jsx';
import Group from './Group.jsx';
import Groups from './Groups.jsx';
import Join from './Join.jsx';
import { Logo } from './ui.jsx';

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = still checking
  const [error, setError] = useState('');

  useEffect(() => {
    let timer;
    // The server can take a few seconds to wake up, so try a few times before giving up.
    function check(triesLeft) {
      api('GET', '/auth/me')
        .then((data) => setUser(data.user))
        .catch((err) => {
          if (err.status === 401) setUser(null);
          else if (triesLeft > 0) timer = setTimeout(check, 1000, triesLeft - 1);
          else setError(err.message);
        });
    }
    check(10);
    const signedOut = () => setUser(null);
    window.addEventListener('signed-out', signedOut);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('signed-out', signedOut);
    };
  }, []);

  if (error) {
    return (
      <main className="page narrow">
        <h1>Hisaab is not loading</h1>
        <p>{error}</p>
        <button className="button" onClick={() => location.reload()}>Try again</button>
      </main>
    );
  }
  if (user === undefined) return <p className="starting">Opening Hisaab…</p>;
  // The address stays the same, so an invite link still works after signing in.
  if (!user) return <Auth onSignIn={setUser} />;

  async function signOut() {
    try {
      await api('POST', '/auth/logout');
      setUser(null);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <header className="topbar">
        <Link to="/"><Logo /></Link>
        <div>
          <span className="who">{user.name}</span>
          <button className="text-button" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <Routes>
        <Route path="/" element={<Groups />} />
        <Route path="/groups/:groupId" element={<Group />} />
        <Route path="/join/:code" element={<Join />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
