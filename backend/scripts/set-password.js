/** Set a user's password: node scripts/set-password.js <USERNAME>
 *  Uses the database in DATABASE_URL, or the local SQLite file without it. */
import readline from 'readline';
import { hashPassword, MIN_PASSWORD_LENGTH } from '../src/auth.js';
import { closeStore, initStore, setUserPassword } from '../src/store.js';

const username = String(process.argv[2] || '').trim().toUpperCase();
if (!username) {
  console.error('Usage: node scripts/set-password.js <USERNAME>');
  process.exit(1);
}

function askHidden(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  return new Promise((resolve) => {
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
    if (process.stdin.isTTY) rl._writeToOutput = () => {};
  });
}

const password = await askHidden(`New password for ${username} (typing is hidden): `);
if (password.length < MIN_PASSWORD_LENGTH) {
  console.error(`Not saved. Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  process.exit(1);
}
await initStore();
const saved = await setUserPassword(username, await hashPassword(password));
await closeStore();
console.log(saved ? `Password saved for ${username}.` : `No user called ${username}.`);
process.exit(saved ? 0 : 1);
