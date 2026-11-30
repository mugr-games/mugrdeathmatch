// Makes the value for OWNER_PASSWORD_HASH, so the host keeps only a hash of the owner password, not the
// password itself. Run it on your own computer:
//   node tools/hash_password.mjs
// type the password twice (nothing shows while you type), then copy the line it prints (scrypt$...) into
// OWNER_PASSWORD_HASH on the host and delete OWNER_PASSWORD there.
// (It also reads one line from a pipe, for scripts: ... | node tools/hash_password.mjs)
import crypto from 'node:crypto';
import readline from 'node:readline';

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.startsWith(question)) process.stdout.write(question); }; // don't show what's typed
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}
async function piped() {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  return text.split(/\r?\n/)[0];
}

let password;
if (process.stdin.isTTY) {
  password = await ask('Owner password: ');
  if ((await ask('Again: ')) !== password) { console.error('The two passwords are different. Nothing was made.'); process.exit(1); }
} else password = await piped();
if (password.length < 6 || password.length > 100) { console.error('Use 6 to 100 characters.'); process.exit(1); }

// the same scrypt settings the server uses for every account (profiles.js)
const salt = crypto.randomBytes(16).toString('hex');
const hash = await new Promise((res, rej) => crypto.scrypt(password, salt, 64, (e, k) => (e ? rej(e) : res(k))));
console.log(`scrypt$${salt}$${hash.toString('hex')}`);
