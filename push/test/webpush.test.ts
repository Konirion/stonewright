// Round trip: encrypt as the server does, then decrypt as a browser would (RFC 8291), and check the VAPID signature.
// Run with: node test/webpush.test.ts
import assert from 'node:assert/strict';
import { encryptPayload, vapidAuth, b64url, unb64url } from '../src/webpush.ts';

const enc = new TextEncoder();
const concat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
const hmac = async (k: Uint8Array, d: Uint8Array) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), d));

// The "phone": its key pair and auth secret.
const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey) as ArrayBuffer);
const auth = crypto.getRandomValues(new Uint8Array(16));
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: b64url(uaPublic), auth: b64url(auth) } };

const message = JSON.stringify({ title: 'Storehouse full', body: 'Clay is full (20/20).', tag: 'pool-ore' });
const body = await encryptPayload(sub, enc.encode(message));

// Decrypt.
const salt = body.slice(0, 16);
const rs = new DataView(body.buffer, body.byteOffset).getUint32(16);
const idlen = body[20];
const asPublic = body.slice(21, 21 + idlen);
const cipher = body.slice(21 + idlen);
assert.equal(rs, 4096);
assert.equal(idlen, 65);
const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
const ikm = await hmac(await hmac(auth, secret), concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
const prk = await hmac(salt, ikm);
const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), cipher));
assert.equal(plain[plain.length - 1], 2, 'last-record delimiter');
assert.equal(new TextDecoder().decode(plain.slice(0, -1)), message);

// VAPID: the token verifies with the public key and names the push service.
const v = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
const vPub = b64url(new Uint8Array(await crypto.subtle.exportKey('raw', v.publicKey) as ArrayBuffer));
const header = await vapidAuth(sub.endpoint, await crypto.subtle.exportKey('jwk', v.privateKey), vPub, 'https://example.test/');
const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
assert.equal(k, vPub);
const [h, c, s] = t.split('.');
assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, v.publicKey, unb64url(s), enc.encode(`${h}.${c}`)));
assert.equal(JSON.parse(new TextDecoder().decode(unb64url(c))).aud, 'https://fcm.googleapis.com');
console.log('webpush round trip ok');
