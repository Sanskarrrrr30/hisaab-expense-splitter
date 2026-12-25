# Hisaab: a group expense splitter

[![Tests](https://github.com/Sanskarrrrr30/hisaab-expense-splitter/actions/workflows/test.yml/badge.svg)](https://github.com/Sanskarrrrr30/hisaab-expense-splitter/actions/workflows/test.yml)

Write down who paid for what. Hisaab works out each person's share and a short list of payments that clears every debt.

### [Open the live demo](https://hisaab-settle.vercel.app)

Press **Try the demo** for a private sample trip. No sign-up needed.

![A group with its expenses, suggested payments and balances](docs/group.png)

| Add an expense | On a phone |
|---|---|
| ![The form for adding an expense, split equally between five people](docs/add-expense.png) | <img src="docs/phone.png" alt="The same group on a phone" width="260"> |

![The sign-in page](docs/sign-in.png)

## What it does

- Make groups and add friends by name, even if they have no account
- Send an invite link, so a friend can join later and take over their name and history
- Split a bill equally or by exact amounts, and edit or delete it
- See who owes whom in a few payments, mark them as paid, and undo mistakes
- Works on phones, tablets and computers

**Built with:** React, Vite, Node.js, Express, PostgreSQL. Hosted on Vercel with a Neon database.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer and [Git](https://git-scm.com). You do **not** need to install a database.

1. Download the code and open its folder:

   ```
   git clone https://github.com/Sanskarrrrr30/hisaab-expense-splitter.git
   cd hisaab-expense-splitter
   ```

2. Install the packages:

   ```
   npm install
   ```

3. Start the app:

   ```
   npm run dev
   ```

4. Open http://localhost:5173 and press **Try the demo**, or create an account.

Press `Ctrl + C` in the terminal to stop it. Your data is saved in the `data` folder; delete that folder to start fresh.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app for development |
| `npm test` | Runs the tests |
| `npm run build` | Prepares the React app for hosting |
| `npm start` | Runs the built app at http://localhost:3001 (run `npm run build` first) |

### Use your own PostgreSQL (optional)

Without any settings, the app uses [PGlite](https://pglite.dev), which is PostgreSQL running inside Node. To use a PostgreSQL server instead:

1. Create an empty database, for example `createdb hisaab`.
2. Copy `.env.example` to a new file named `.env`.
3. Set `DATABASE_URL` in it, for example `postgres://user:password@localhost:5432/hisaab`.

The tables are created when the app starts. Git ignores `.env`, so your password stays on your computer.

### If something goes wrong

| Problem | Fix |
|---|---|
| `Port 5173 is already in use` | Close the other app using it, or stop an earlier copy of Hisaab |
| `EADDRINUSE` for port 3001 | Same as above, for port 3001 |
| Syntax or `loadEnvFile` errors at start | Check `node -v`. It must be 22 or newer |

## Host your own copy

The project is ready for [Vercel](https://vercel.com):

1. Fork this repository and import it in Vercel. Keep the default settings.
2. In the project, open **Storage** and add a Neon PostgreSQL database. This sets `DATABASE_URL` for you.
3. Redeploy.

Any Node.js host also works: run `npm install`, `npm run build` and `npm start`, with `NODE_ENV=production` and `DATABASE_URL` set. It must use HTTPS, or sign-in will not work.

## How the code is arranged

| Place | Job |
|---|---|
| `shared/settle.js` | The money logic: splitting, balances, fewer payments |
| `server/schema.sql` | The database tables |
| `server/auth.js` | Accounts and sessions |
| `server/groups.js` | Groups, expenses, payments, invites |
| `server/demo.js` | The sample trip for demo visitors |
| `client/src` | The React screens |
| `api/index.js`, `vercel.json` | Hosting on Vercel |
| `tests` | Tests for the money logic and the API |

## Decisions worth knowing

- **Money is stored as whole paise.** Decimals such as 0.1 + 0.2 are not exact in JavaScript.
- **Splits never lose a paisa.** ₹100 between 3 people is 33.34 + 33.33 + 33.33. The extra paisa goes to the people listed first.
- **Balances are calculated, not stored**, so they cannot drift away from the expenses.
- **An expense and its shares are saved in one transaction**, so half an expense can never exist.
- **Settling up uses a greedy method.** The person who owes most pays the person owed most, and this repeats. A group of n people needs at most n - 1 payments. It is not always the fewest possible: `tests/settle.test.js` has a case where it takes 4 payments and 3 would do.
- **Security:** passwords are salted and hashed with scrypt, page scripts cannot read the session cookie, every query uses parameters, and people outside a group cannot see that it exists.

## Limits

- No password reset or email verification
- No way to remove a person, leave a group or delete a group
- Every member can edit every expense, and there is no history of changes
- On Vercel, the limit on sign-in attempts is counted separately by each running copy of the server
- Rupees only
- It records payments; it does not move money
