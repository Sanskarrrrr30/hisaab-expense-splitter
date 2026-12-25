-- Money is stored as whole paise (Rs 10.50 = 1050), never as decimals.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_demo       BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS groups (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  is_demo     BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A member is a name inside one group. user_id stays empty until that
-- person signs up and claims the name through the invite link.
CREATE TABLE IF NOT EXISTS members (
  id       SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id  INTEGER REFERENCES users(id),
  name     TEXT NOT NULL,
  UNIQUE (group_id, name),
  UNIQUE (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS expenses (
  id           SERIAL PRIMARY KEY,
  group_id     INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  description  TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  paid_by      INTEGER NOT NULL REFERENCES members(id),
  spent_on     DATE NOT NULL
);

-- One row per person sharing an expense. The shares add up to the amount.
CREATE TABLE IF NOT EXISTS expense_splits (
  expense_id  INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  member_id   INTEGER NOT NULL REFERENCES members(id),
  share_paise INTEGER NOT NULL CHECK (share_paise > 0),
  PRIMARY KEY (expense_id, member_id)
);

-- Money one member has paid back to another.
CREATE TABLE IF NOT EXISTS payments (
  id           SERIAL PRIMARY KEY,
  group_id     INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  from_member  INTEGER NOT NULL REFERENCES members(id),
  to_member    INTEGER NOT NULL REFERENCES members(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  paid_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_member <> to_member)
);

CREATE INDEX IF NOT EXISTS expenses_group_idx ON expenses(group_id);
CREATE INDEX IF NOT EXISTS payments_group_idx ON payments(group_id);
