// Vercel runs this file for every /api request. On your own computer, server/index.js is used.
import { createApp } from '../server/app.js';
import { openDb } from '../server/db.js';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in the Vercel project settings.');

export default createApp(await openDb({ url: process.env.DATABASE_URL }));
