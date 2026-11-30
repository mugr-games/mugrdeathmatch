// Headless test for passwords kept only as hashes: a game's password lets the right people in and nobody
// else, and the owner signs in with a password the server only has as OWNER_PASSWORD_HASH.
// Usage: node tools/smoke_passwords.mjs <port> [owner password] [accounts file]
// (run it against a local server started with OWNER_PASSWORD_HASH, not the live one)
import WebSocket from 'ws';
import fs from 'node:fs';
const [port = 8096, ownerPass, accountsFile] = process.argv.slice(2);
const base = `http://localhost:${port}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const post = (route, body) => fetch(base + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());

function client() {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const c = { ws, got: [] };
  ws.on('message', (d) => c.got.push(JSON.parse(d)));
  c.send = (o) => ws.send(JSON.stringify(o));
  c.wait = async (pred, ms = 4000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const m = c.got.find(pred); if (m) return m; await sleep(30); }
    return null;
  };
  return new Promise((r) => ws.on('open', () => r(c)));
}
const joined = (m) => m.t === 'welcome' && !m.watch;
const failed = (m) => m.t === 'error' || m.t === 'fail' || (typeof m.error === 'string');

// a game with a password
const host = await client();
host.send({ t: 'create', name: 'host', color: 0, model: 0, settings: { name: 'locked test', mode: 'dm', bots: 0, password: 'open sesame' } });
const w = await host.wait(joined);
check(!!w?.room?.code, `the game was made (code ${w?.room?.code})`);
check(!JSON.stringify(host.got).includes('open sesame'), 'the password is never sent back to players');
const list = await fetch(base + '/api/info').then((r) => r.json()).catch(() => ({}));
check(!JSON.stringify(list).includes('open sesame') && !JSON.stringify(list).includes('"salt"'), 'the game list shows neither the password nor its hash');

const wrong = await client();
wrong.send({ t: 'join', room: w.room.code, password: 'open sesam', name: 'x', color: 1, model: 0 });
const bad = await wrong.wait((m) => joined(m) || failed(m));
check(bad && !joined(bad) && /password/i.test(JSON.stringify(bad)), `a wrong password is refused: ${JSON.stringify(bad)?.slice(0, 80)}`);
const none = await client();
none.send({ t: 'join', room: w.room.code, name: 'y', color: 1, model: 0 });
const bad2 = await none.wait((m) => joined(m) || failed(m));
check(bad2 && !joined(bad2), 'no password is refused');
const right = await client();
right.send({ t: 'join', room: w.room.code, password: 'open sesame', name: 'z', color: 1, model: 0 });
check(!!(await right.wait(joined)), 'the right password gets in');

// the owner, from OWNER_PASSWORD_HASH
if (ownerPass) {
  check(!!(await post('/api/login', { name: 'watermelon', password: ownerPass })).token, 'the owner signs in with the password behind OWNER_PASSWORD_HASH');
  check(!(await post('/api/login', { name: 'watermelon', password: ownerPass + 'x' })).token, 'a wrong owner password is refused');
}
if (accountsFile) {
  await sleep(2600);
  const text = fs.readFileSync(accountsFile, 'utf8');
  const enc = /"pw":"aes1\./.test(text), plain = /"hash":"[a-f0-9]{128}"/.test(text);
  check(!!ownerPass && !text.includes(ownerPass) && (enc || plain), `saved accounts hold only salted hashes (${enc && !plain ? 'all encrypted' : plain && !enc ? 'not encrypted: no PASSWORD_KEY' : 'some encrypted'})`);
  if (process.env.EXPECT_ENCRYPTED) check(enc && !plain, 'with a PASSWORD_KEY every hash is encrypted');
}
for (const c of [host, wrong, none, right]) c.ws.close();
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall passed');
process.exit(fails.length ? 1 : 0);
