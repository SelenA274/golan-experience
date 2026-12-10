// Start the API (and the built client from /dist, if present) on http://localhost:3000
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { createApp } from './app.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = openDb();
const app = createApp({ db, now: () => new Date() }, { staticDir: path.join(root, 'dist') });
const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
  console.log(`Golan Experience running at http://localhost:${port}`);
});
