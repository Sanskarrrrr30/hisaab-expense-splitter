import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDb } from './db.js';

// Settings can go in a .env file (see .env.example).
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const db = await openDb({
  url: process.env.DATABASE_URL || undefined,
  folder: fileURLToPath(new URL('../data/pg', import.meta.url)),
});
// "npm run dev" passes 3001 here. Hosting services set PORT instead.
const port = process.argv[2] ?? process.env.PORT ?? 3001;
const server = createApp(db).listen(port, () => console.log(`Server ready on http://localhost:${port}`));

// Close the database cleanly when the app is stopped.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    server.close();
    await db.close();
    process.exit(0);
  });
}
