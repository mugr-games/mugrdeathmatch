// Makes a PASSWORD_KEY: the secret that encrypts every saved password hash. Run it on your own computer:
//   node tools/make_key.mjs
// put the line it prints into PASSWORD_KEY on the host, and keep a copy somewhere safe (a password manager).
// If the key is lost or changed, nobody can sign in until it's put back.
import crypto from 'node:crypto';
console.log(crypto.randomBytes(32).toString('hex'));
