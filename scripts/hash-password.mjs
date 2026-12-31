// Turns an admin password into the value of ADMIN_PASSWORD_HASH.
//
// Usage: npm run admin:hash-password
//
// The password is typed at a prompt that shows nothing, so it never reaches the shell history.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

// The most backend/src/lib/password.ts accepts. About 40 ms of CPU: test login on the real Workers plan (TASKS.md).
const ITERATIONS = 100_000;
const MIN_LENGTH = 12;
const MAX_LENGTH = 256;

const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
const prompt = createInterface({ input: process.stdin, output: silent, terminal: process.stdin.isTTY });
const lines = prompt[Symbol.asyncIterator]();
async function ask(question) {
  process.stderr.write(question);
  const { value = '' } = await lines.next();
  process.stderr.write('\n');
  return value;
}

const password = await ask('New admin password: ');
const repeated = await ask('Again: ');
prompt.close();

if (password.length < MIN_LENGTH || password.length > MAX_LENGTH) {
  console.error(`Use ${MIN_LENGTH} to ${MAX_LENGTH} characters.`);
  process.exit(1);
}
if (password !== repeated) {
  console.error('The two passwords differ.');
  process.exit(1);
}

const base64 = (bytes) => Buffer.from(bytes).toString('base64');
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256);
console.log(`pbkdf2-sha256:${ITERATIONS}:${base64(salt)}:${base64(hash)}`);
