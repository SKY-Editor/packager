/*
 * SKY password encryption ("password encryption" feature).
 *
 * Container format (SKYENC1), a self-describing byte sequence:
 *   0-6    : magic "SKYENC1" (7 bytes, ASCII)
 *   7      : version (uint8, currently 1)
 *   8-11   : salt length (uint32 LE)
 *   12-15  : PBKDF2 iteration count (uint32 LE)
 *   16-19  : nonce (IV) length (uint32 LE)
 *   20-23  : ciphertext length (uint32 LE)
 *   24...  : salt bytes | nonce bytes | ciphertext bytes (AES-GCM, tag appended)
 *
 * Algorithm:
 *   key  = PBKDF2-SHA-256(password, salt, iterations) -> 32 bytes (AES-256)
 *   data = AES-256-GCM encrypt(plaintextZipBytes, key, nonce) with 128-bit tag
 *         appended to the ciphertext.
 *
 * The password / derived key are never embedded in the output.
 * The plaintext payload is always the complete compressed project zip bytes,
 * so after decryption the result can be used exactly like a normal packaged
 * project (HTML zip loader / unpackager both just unzip it).
 */

const SKY_MAGIC = 'SKYENC1';
export const SKY_VERSION = 1;
// Deliberately high iteration count. 210000 is the well-known OWASP baseline
// for PBKDF2-SHA-256; browsers still finish this in well under a second.
export const SKY_ITERATIONS = 210000;
const PBKDF2_HASH = 'SHA-256';
const AES_ALGO = 'AES-GCM';
const AES_KEY_BITS = 256;
const NONCE_LENGTH = 12;

const textEncoder = new TextEncoder();

const getSubtle = () => {
  if (globalThis.crypto && globalThis.crypto.subtle) {
    return globalThis.crypto.subtle;
  }
  // Minimal fallback for older Node.js
  try {
    // eslint-disable-next-line global-require
    const {webcrypto} = require('crypto');
    return webcrypto.subtle;
  } catch (e) {
    throw new Error('Web Crypto (crypto.subtle) is required for SKY password encryption.');
  }
};

const getRandomValues = (array) => {
  const cryptoWhich = globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function'
    ? globalThis.crypto
    : null;
  if (cryptoWhich) {
    return cryptoWhich.getRandomValues(array);
  }
  try {
    // eslint-disable-next-line global-require
    const {webcrypto} = require('crypto');
    return webcrypto.getRandomValues(array);
  } catch (e) {
    throw new Error('crypto.getRandomValues is required for SKY password encryption.');
  }
};

/**
 * Detect whether a byte sequence starts with the SKYENC1 magic number.
 * @param {ArrayBuffer|Uint8Array} data
 * @returns {boolean}
 */
export const isSkyEncrypted = (data) => {
  const view = new Uint8Array(data);
  if (view.length < 24 || view.length < 7) {
    return false;
  }
  for (let i = 0; i < SKY_MAGIC.length; i++) {
    if (view[i] !== SKY_MAGIC.charCodeAt(i)) {
      return false;
    }
  }
  return true;
};

/**
 * Derive an AES-GCM key from a password using PBKDF2.
 * @param {string} password
 * @param {Uint8Array} salt
 * @param {number} iterations
 * @returns {Promise<CryptoKey>}
 */
const deriveKey = async (password, salt, iterations) => {
  const subtle = getSubtle();
  const passwordKey = await subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: PBKDF2_HASH
    },
    passwordKey,
    {
      name: AES_ALGO,
      length: AES_KEY_BITS
    },
    false,
    ['encrypt', 'decrypt']
  );
};

/**
 * Encrypt complete compressed project zip bytes into a SKYENC1 container.
 * @param {ArrayBuffer|Uint8Array} compressedZipBytes - complete compressed
 *   project data (the exact bytes the unpackager / HTML loader would unzip).
 * @param {string} password - non-empty password.
 * @returns {Promise<Uint8Array>} container bytes.
 */
export const encryptProject = async (compressedZipBytes, password) => {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Password must be a non-empty string.');
  }

  const salt = new Uint8Array(16);
  const nonce = new Uint8Array(NONCE_LENGTH);
  const randomBytes = new Uint8Array(16 + NONCE_LENGTH);
  getRandomValues(randomBytes);
  salt.set(randomBytes.subarray(0, 16));
  nonce.set(randomBytes.subarray(16, 16 + NONCE_LENGTH));

  const plain = compressedZipBytes instanceof Uint8Array
    ? compressedZipBytes
    : new Uint8Array(compressedZipBytes);

  const key = await deriveKey(password, salt, SKY_ITERATIONS);
  const subtle = getSubtle();
  const encrypted = await subtle.encrypt(
    {
      name: AES_ALGO,
      iv: nonce,
      tagLength: 128
    },
    key,
    plain
  );
  const ciphertext = new Uint8Array(encrypted);

  const container = new Uint8Array(24 + salt.length + nonce.length + ciphertext.length);
  const view = new DataView(container.buffer);
  for (let i = 0; i < SKY_MAGIC.length; i++) {
    container[i] = SKY_MAGIC.charCodeAt(i);
  }
  view.setUint8(7, SKY_VERSION);
  view.setUint32(8, salt.length, true);
  view.setUint32(12, SKY_ITERATIONS, true);
  view.setUint32(16, nonce.length, true);
  view.setUint32(20, ciphertext.length, true);
  let offset = 24;
  container.set(salt, offset);
  offset += salt.length;
  container.set(nonce, offset);
  offset += nonce.length;
  container.set(ciphertext, offset);
  return container;
};

/**
 * Decrypt a SKYENC1 container (pure algorithm, no DOM). Throws if the
 * password (or container) is wrong / corrupted.
 * @param {ArrayBuffer|Uint8Array} containerData
 * @param {string} password
 * @returns {Promise<Uint8Array>} original compressed project zip bytes.
 */
export const decryptProject = async (containerData, password) => {
  if (!isSkyEncrypted(containerData)) {
    throw new Error('Not a SKY encrypted container.');
  }
  const u = new Uint8Array(containerData);
  const view = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const version = view.getUint8(7);
  if (version !== SKY_VERSION) {
    throw new Error(`Unsupported SKY container version: ${version}`);
  }
  const saltLen = view.getUint32(8, true);
  const iterations = view.getUint32(12, true);
  const nonceLen = view.getUint32(16, true);
  const cipherLen = view.getUint32(20, true);
  let offset = 24;
  if (offset + saltLen + nonceLen + cipherLen > u.length) {
    throw new Error('Corrupted SKY container: length mismatch.');
  }
  const salt = u.subarray(offset, offset + saltLen);
  offset += saltLen;
  const nonce = u.subarray(offset, offset + nonceLen);
  offset += nonceLen;
  const ciphertext = u.subarray(offset, offset + cipherLen);

  const key = await deriveKey(password, salt, iterations);
  const subtle = getSubtle();
  const plain = await subtle.decrypt(
    {
      name: AES_ALGO,
      iv: nonce,
      tagLength: 128
    },
    key,
    ciphertext
  );
  return new Uint8Array(plain);
};

/**
 * Generate the runtime script that is embedded into packaged HTML files when a
 * password is set. It renders a password prompt when it detects a SKYENC1
 * container and decrypts the payload fully in memory (nothing is ever written
 * to disk). Must NOT contain backticks or "${" sequences because it is
 * injected through an encodeBigString template.
 * @returns {string}
 */
/* ============================================================================
 * SKYPLAY1 play container ("playback key" auto-decrypt layer).
 *
 * Redesigned "password encryption" mode: the packaged project must play with
 * no password, while unpacking the original project back to a usable sb3
 * still requires the SKY Editor unpackager + the password. Two containers are
 * embedded in every password-encrypted output:
 *
 *   1. SKYPLAY1 play container  - encrypts the compressed zip with a random
 *      per-project 256-bit "playback key" that is embedded (obfuscated, never
 *      in plain text) in the output together with an auto-decrypt runtime
 *      layer. The project opens and plays with no password prompt at all.
 *   2. SKYENC1 unpack container - encrypts the same zip with a key derived
 *      from the user's password (PBKDF2). The password / derived key are
 *      never written anywhere. Only the SKY Editor unpackager can restore the
 *      original project from this container, and only with the password.
 *
 * SKYPLAY1 container format:
 *   0-7    : magic "SKYPLAY1" (8 bytes, ASCII)
 *   8      : version (uint8, currently 1)
 *   9-12   : ciphertext length (uint32 LE)
 *   13-24  : nonce (12 bytes)
 *   25...  : ciphertext (AES-256-GCM, 128-bit tag appended)
 *
 * Honest security boundary: the playback key must live in the output for the
 * project to run client-side, so "plays without password" necessarily means a
 * determined user can extract the playback container + key. What the redesign
 * guarantees is behaviour: the output opens and plays with no password, while
 * the password-protected SKYENC1 unpack container is the canonical source the
 * unpackager restores from.
 * ========================================================================== */
const SKY_PLAY_MAGIC = 'SKYPLAY1';
export const SKY_PLAY_VERSION = 1;
const PLAY_KEY_BYTES = 32;
// Fixed XOR mask used to obfuscate the embedded playback key (SHA-256 of a
// constant label). The plain key never appears in the output; the runtime
// layer reverses the mask in memory.
const SKY_PLAY_KEY_MASK = [
  200, 204, 45, 0, 114, 96, 72, 110, 199, 177, 13, 25, 157, 97, 220, 251,
  182, 193, 62, 148, 232, 187, 126, 30, 178, 66, 242, 71, 84, 82, 126, 107
];

/**
 * Generate a fresh random 256-bit playback key for one password-encrypted
 * output. Called once per packaging run.
 * @returns {Uint8Array} 32 random bytes.
 */
export const generatePlayKey = () => {
  const key = new Uint8Array(PLAY_KEY_BYTES);
  getRandomValues(key);
  return key;
};

/**
 * Encrypt complete compressed project zip bytes into a SKYPLAY1 play container
 * using an explicit (random) playback key. No password involved.
 * @param {ArrayBuffer|Uint8Array} compressedZipBytes
 * @param {Uint8Array} keyBytes - 32 random bytes (PLAY_KEY_BYTES).
 * @returns {Promise<Uint8Array>} container bytes.
 */
export const encryptPlayContainer = async (compressedZipBytes, keyBytes) => {
  const plain = compressedZipBytes instanceof Uint8Array
    ? compressedZipBytes
    : new Uint8Array(compressedZipBytes);

  const nonce = new Uint8Array(NONCE_LENGTH);
  getRandomValues(nonce);

  const subtle = getSubtle();
  const key = await subtle.importKey(
    'raw',
    keyBytes,
    AES_ALGO,
    false,
    ['encrypt']
  );
  const encrypted = await subtle.encrypt(
    {
      name: AES_ALGO,
      iv: nonce,
      tagLength: 128
    },
    key,
    plain
  );
  const ciphertext = new Uint8Array(encrypted);

  const container = new Uint8Array(25 + ciphertext.length);
  const view = new DataView(container.buffer);
  for (let i = 0; i < SKY_PLAY_MAGIC.length; i++) {
    container[i] = SKY_PLAY_MAGIC.charCodeAt(i);
  }
  view.setUint8(8, SKY_PLAY_VERSION);
  view.setUint32(9, ciphertext.length, true);
  container.set(nonce, 13);
  container.set(ciphertext, 25);
  return container;
};

/**
 * Detect whether a byte sequence starts with the SKYPLAY1 magic number.
 * @param {ArrayBuffer|Uint8Array} data
 * @returns {boolean}
 */
export const isSkyPlay = (data) => {
  const view = new Uint8Array(data);
  if (view.length < 25) {
    return false;
  }
  for (let i = 0; i < SKY_PLAY_MAGIC.length; i++) {
    if (view[i] !== SKY_PLAY_MAGIC.charCodeAt(i)) {
      return false;
    }
  }
  return true;
};

/**
 * Obfuscate a 32-byte playback key into a plain-ASCII hex string. The key
 * bytes are XORed with a fixed mask before hex encoding so the raw key never
 * appears in the output. The runtime layer (getSkyCryptoScript) reverses this.
 * @param {Uint8Array} keyBytes
 * @returns {string} 64 lower-case hex characters.
 */
export const obfuscatePlayKey = (keyBytes) => {
  const hex = [];
  for (let i = 0; i < PLAY_KEY_BYTES; i++) {
    const b = keyBytes[i] ^ SKY_PLAY_KEY_MASK[i];
    hex.push(b.toString(16).padStart(2, '0'));
  }
  return hex.join('');
};

/**
 * Generate the runtime script that is embedded into packaged HTML files when
 * the "password encryption" level is selected (redesigned behaviour: play
 * freely, password only for unpacking). It transparently detects a SKYPLAY1
 * play container, restores the obfuscated playback key in memory, decrypts the
 * payload and returns the original compressed zip bytes - with NO password
 * prompt and no UI of any kind. Must NOT contain backticks or "${" sequences
 * because it is injected through an encodeBigString template.
 * @param {string} playKeyObfuscated - 64-char hex from obfuscatePlayKey().
 * @returns {string}
 */
export const getSkyCryptoScript = (playKeyObfuscated) => {
  // Note: kept intentionally free of backticks / ${}
  const lines = [];
  lines.push('(function() {');
  lines.push('  var SKY_PLAY_MAGIC_STR = "SKYPLAY1";');
  lines.push('  var SKY_PLAY_KEY_HEX = "' + playKeyObfuscated + '";');
  lines.push('  var SKY_PLAY_KEY_MASK = [' + SKY_PLAY_KEY_MASK.join(',') + '];');
  lines.push('  function skyPlayRestoreKey() {');
  lines.push('    var key = new Uint8Array(32);');
  lines.push('    for (var i = 0; i < 32; i++) {');
  lines.push('      key[i] = parseInt(SKY_PLAY_KEY_HEX.substr(i * 2, 2), 16) ^ SKY_PLAY_KEY_MASK[i];');
  lines.push('    }');
  lines.push('    return key;');
  lines.push('  }');
  lines.push('  function skyIsPlay(data) {');
  lines.push('    var u = (data instanceof Uint8Array) ? data : new Uint8Array(data);');
  lines.push('    if (u.length < 25) return false;');
  lines.push('    for (var i = 0; i < 8; i++) { if (u[i] !== SKY_PLAY_MAGIC_STR.charCodeAt(i)) return false; }');
  lines.push('    return true;');
  lines.push('  }');
  lines.push('  function skyUnpackPlay(data) {');
  lines.push('    var u = (data instanceof Uint8Array) ? data : new Uint8Array(data);');
  lines.push('    var view = new DataView(u.buffer, u.byteOffset, u.byteLength);');
  lines.push('    var version = view.getUint8(8);');
  lines.push('    if (version !== 1) { throw new Error("Unsupported SKY play container version: " + version); }');
  lines.push('    var cipherLen = view.getUint32(9, true);');
  lines.push('    var nonce = u.subarray(13, 25);');
  lines.push('    var ciphertext = u.subarray(25, 25 + cipherLen);');
  lines.push('    if (ciphertext.length !== cipherLen) { throw new Error("Corrupted SKY play container: length mismatch."); }');
  lines.push('    return crypto.subtle.importKey("raw", skyPlayRestoreKey(), "AES-GCM", false, ["decrypt"])');
  lines.push('      .then(function(key) {');
  lines.push('        return crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, key, ciphertext);');
  lines.push('      })');
  lines.push('      .then(function(plain) { return new Uint8Array(plain); });');
  lines.push('  }');
  lines.push('  window.skyMaybeDecrypt = function(data) {');
  lines.push('    if (skyIsPlay(data)) {');
  lines.push('      try { return skyUnpackPlay(data); } catch (e) { return Promise.reject(e); }');
  lines.push('    }');
  lines.push('    return Promise.resolve(data);');
  lines.push('  };');
  lines.push('  window.skyIsPlay = skyIsPlay;');
  lines.push('  window.SKY_ENCRYPTED = true;');
  lines.push('})();');

  return lines.join('\n');
};

/* ============================================================================
 * SKY permanent encryption ("permanent encryption" feature, SKYHARD1).
 *
 * Unlike SKYENC1 (password based, keyed by a user secret), SKYHARD1 is a
 * no-password self-unpacking obfuscation format. The complete compressed
 * project zip bytes are run through several *data-derived* reversible
 * transformations so that the result does not match any format the official
 * TurboWarp unpackager understands (base85 chunked / native zip / stored
 * bytes). A small runtime layer embedded in the packaged output transparently
 * un-packs the container fully in memory and plays the project with no
 * password needed.
 *
 * Container format (SKYHARD1):
 *   0-7    : magic "SKYHARD1" (8 bytes, ASCII)
 *   8      : version (uint8, currently 1)
 *   9-12   : obfuscated seed (uint32 LE) = seed XOR SKY_HARD_SEED_MASK
 *   13-16  : original payload length (uint32 LE) for round-trip validation
 *   17...  : transformed payload bytes
 *
 * The transform is a multi-layer, multi-round pipeline. Every parameter
 * (round count, block size, padding amount, permutation table, substitution
 * table) is *derived* from a single 32-bit seed, which is itself derived from
 * the plain payload and stored obfuscated (XOR with a fixed mask). No plain
 * algorithm parameter table is ever written into the output, so a generic
 * unpacker has no obvious constants to grab.
 *
 * Pipeline (encrypt):
 *   seed  = deriveSeed(plainZipBytes)            (multi-pass FNV-1a mix)
 *   rounds= 4 + seed % 3                         (4..6 structural rounds)
 *   for r = 1..rounds:
 *     rseed  = roundSeed(seed, r)                (derived per-round seed)
 *     data   = transformRound(data, rseed)       (block shuffle + noise pad)
 *   data  = substitute(data, makeSBox(seed))     (custom code-table mapping)
 *
 * Pipeline (decrypt / un-pack):
 *   reverse the substitution, then undo the rounds in reverse order
 *   (reconstruct the permutation, remove the noise padding), finally verify
 *   the restored length matches the header.
 *
 * Honest security boundary: this is not cryptographic secrecy. A packaged
 * project must run client-side, so the whole transform (and its parameters)
 * has to be embedded in the output and is therefore extractable by someone
 * determined enough. "Permanent encryption" is best effort hardening: no
 * official tool recognizes it, no plain parameter table exists, and
 * recovering the original project requires reverse-engineering the exact
 * multi-round algorithm. See the design spec for the full discussion.
 * ========================================================================== */

const SKY_HARD_MAGIC = 'SKYHARD1';
export const SKY_HARD_VERSION = 1;
const SKY_HARD_SEED_MASK = 0xa5c3f19e;

/**
 * mulberry32 - tiny deterministic PRNG used for all parameter derivation.
 * @param {number} seed - unsigned 32-bit seed.
 * @returns {() => number} function returning floats in [0, 1).
 */
const skyHardPRNG = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/**
 * Derive a 32-bit seed from the plain bytes using a multi-pass FNV-1a mix.
 * The seed is data-bound: different payloads produce different parameter
 * sets, which is why the seed must be stored (obfuscated) in the container.
 * @param {Uint8Array} bytes
 * @returns {number} unsigned 32-bit seed.
 */
const skyHardDeriveSeed = (bytes) => {
  let h = 0x811c9dc5;
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 0x01000193);
    }
    h = (h ^ (h >>> 16)) >>> 0;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
  }
  return h >>> 0;
};

/**
 * Derive a per-round sub-seed from the base seed and the round index.
 * @param {number} seed
 * @param {number} round - 1-based round index.
 * @returns {number}
 */
const skyHardRoundSeed = (seed, round) => {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  s = Math.imul(s ^ (s >>> 16), 0x21f0aaad) >>> 0;
  s = Math.imul(s ^ (s >>> 15), 0x735a2d97) >>> 0;
  s = (s ^ Math.imul(round + 1, 0x1b873593)) >>> 0;
  s = (s ^ (s >>> 13)) >>> 0;
  return s >>> 0;
};

/**
 * One structural round (encrypt direction): append derived noise padding and
 * shuffle fixed-size blocks of the padded data.
 * PRNG call order is part of the contract and MUST match skyHardUntransform.
 * @param {Uint8Array} data
 * @param {number} rseed
 * @returns {Uint8Array} transformed bytes.
 */
const skyHardTransform = (data, rseed) => {
  const prng = skyHardPRNG(rseed);
  const blockSize = 64 + Math.floor(prng() * 192); // 64..255
  const padLen = Math.floor(prng() * (blockSize * 2)); // 0..2*blockSize-1
  const passNoise = Math.floor(prng() * 251) + 5; // 5..255

  // 1) Noise padding derived from the data itself.
  const padded = new Uint8Array(data.length + padLen);
  padded.set(data, 0);
  for (let i = 0; i < padLen; i++) {
    let src = passNoise;
    if (data.length > 0) {
      const idx = ((data.length - 1 - i * 7 + padLen * 13) % data.length + data.length) % data.length;
      src = data[idx];
    }
    padded[data.length + i] = (src + passNoise + i * 31 + (i >> 3) * 17) & 0xff;
  }

  // 2) Split into blocks and shuffle with a PRNG-derived permutation.
  const total = padded.length;
  const numBlocks = Math.ceil(total / blockSize);
  const perm = [];
  for (let i = 0; i < numBlocks; i++) {
    perm.push(i);
  }
  for (let i = numBlocks - 1; i > 0; i--) {
    const j = Math.floor(prng() * (i + 1));
    const t = perm[i];
    perm[i] = perm[j];
    perm[j] = t;
  }
  const reordered = new Uint8Array(total);
  let offset = 0;
  for (const idx of perm) {
    const start = idx * blockSize;
    const end = Math.min(start + blockSize, total);
    reordered.set(padded.subarray(start, end), offset);
    offset += end - start;
  }
  return reordered;
};

/**
 * Inverse of skyHardTransform: reconstruct the permutation, restore block
 * order and strip the noise padding. PRNG call order MUST match the encrypt
 * direction exactly (including the passNoise draw that only affects padding).
 * @param {Uint8Array} reordered
 * @param {number} rseed
 * @returns {Uint8Array} restored bytes (without padding).
 */
const skyHardUntransform = (reordered, rseed) => {
  const prng = skyHardPRNG(rseed);
  const blockSize = 64 + Math.floor(prng() * 192);
  const padLen = Math.floor(prng() * (blockSize * 2));
  Math.floor(prng() * 251) + 5; // consume passNoise to keep PRNG state aligned

  const total = reordered.length;
  const numBlocks = Math.ceil(total / blockSize);
  const perm = [];
  for (let i = 0; i < numBlocks; i++) {
    perm.push(i);
  }
  for (let i = numBlocks - 1; i > 0; i--) {
    const j = Math.floor(prng() * (i + 1));
    const t = perm[i];
    perm[i] = perm[j];
    perm[j] = t;
  }

  // Rebuild the blocks in their original order. Block lengths follow the
  // same rule as the encrypt direction (index-based), because only the last
  // index may produce a short block.
  const blocks = new Array(numBlocks);
  let offset = 0;
  for (const idx of perm) {
    const start = idx * blockSize;
    const len = Math.min(blockSize, total - start);
    blocks[idx] = reordered.subarray(offset, offset + len);
    offset += len;
  }
  const restored = new Uint8Array(total);
  let o = 0;
  for (const b of blocks) {
    restored.set(b, o);
    o += b.length;
  }
  return restored.subarray(0, total - padLen);
};

/**
 * Build a 256-entry substitution table (custom code table) from a seed.
 * @param {number} seed
 * @returns {Uint8Array} sbox, sbox[i] = encoded byte for input i.
 */
const skyHardMakeSBox = (seed) => {
  const sbox = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    sbox[i] = i;
  }
  const prng = skyHardPRNG(seed ^ 0x6d2b79f5);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(prng() * (i + 1));
    const t = sbox[i];
    sbox[i] = sbox[j];
    sbox[j] = t;
  }
  return sbox;
};

/**
 * Invert a substitution table.
 * @param {Uint8Array} sbox
 * @returns {Uint8Array}
 */
const skyHardInvertSBox = (sbox) => {
  const inv = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    inv[sbox[i]] = i;
  }
  return inv;
};

/**
 * Detect whether a byte sequence starts with the SKYHARD1 magic number.
 * @param {ArrayBuffer|Uint8Array} data
 * @returns {boolean}
 */
export const isSkyHard = (data) => {
  const view = new Uint8Array(data);
  if (view.length < 17) {
    return false;
  }
  for (let i = 0; i < SKY_HARD_MAGIC.length; i++) {
    if (view[i] !== SKY_HARD_MAGIC.charCodeAt(i)) {
      return false;
    }
  }
  return true;
};

/**
 * Permanently obfuscate complete compressed project zip bytes into a SKYHARD1
 * container. No password involved. Synchronous.
 * @param {ArrayBuffer|Uint8Array} compressedZipBytes - complete compressed
 *   project data (the exact bytes the unpackager / HTML loader would unzip).
 * @returns {Uint8Array} container bytes.
 */
export const permanentEncryptProject = (compressedZipBytes) => {
  const plain = compressedZipBytes instanceof Uint8Array
    ? compressedZipBytes
    : new Uint8Array(compressedZipBytes);
  if (plain.length === 0) {
    throw new Error('Cannot permanently encrypt an empty project.');
  }

  const seed = skyHardDeriveSeed(plain);
  const rounds = 4 + (seed % 3);

  let data = plain;
  for (let r = 1; r <= rounds; r++) {
    data = skyHardTransform(data, skyHardRoundSeed(seed, r));
  }
  const sbox = skyHardMakeSBox(seed);
  for (let i = 0; i < data.length; i++) {
    data[i] = sbox[data[i]];
  }

  const container = new Uint8Array(17 + data.length);
  const view = new DataView(container.buffer);
  for (let i = 0; i < SKY_HARD_MAGIC.length; i++) {
    container[i] = SKY_HARD_MAGIC.charCodeAt(i);
  }
  view.setUint8(8, SKY_HARD_VERSION);
  view.setUint32(9, seed ^ SKY_HARD_SEED_MASK, true);
  view.setUint32(13, plain.length, true);
  container.set(data, 17);
  return container;
};

/**
 * Un-pack a SKYHARD1 container back into the original compressed project zip
 * bytes (pure algorithm, no DOM, no password). Throws on corrupted input.
 * @param {ArrayBuffer|Uint8Array} containerData
 * @returns {Uint8Array} original compressed project zip bytes.
 */
export const permanentDecryptContainer = (containerData) => {
  if (!isSkyHard(containerData)) {
    throw new Error('Not a SKY hard-obfuscated container.');
  }
  const u = new Uint8Array(containerData);
  const view = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const version = view.getUint8(8);
  if (version !== SKY_HARD_VERSION) {
    throw new Error(`Unsupported SKY container version: ${version}`);
  }
  const seed = (view.getUint32(9, true) ^ SKY_HARD_SEED_MASK) >>> 0;
  const originalLength = view.getUint32(13, true);
  const payload = u.subarray(17);
  if (payload.length < originalLength) {
    throw new Error('Corrupted SKYHARD1 container: payload too short.');
  }

  const sbox = skyHardMakeSBox(seed);
  const inv = skyHardInvertSBox(sbox);
  for (let i = 0; i < payload.length; i++) {
    payload[i] = inv[payload[i]];
  }

  const rounds = 4 + (seed % 3);
  let data = payload;
  for (let r = rounds; r >= 1; r--) {
    data = skyHardUntransform(data, skyHardRoundSeed(seed, r));
  }
  if (data.length !== originalLength) {
    throw new Error('Corrupted SKYHARD1 container: length mismatch after un-pack.');
  }
  return data;
};

/**
 * Generate the runtime script embedded into packaged HTML files when the
 * "permanent encryption" level is selected. It transparently detects a
 * SKYHARD1 container and un-packs it fully in memory so the project plays
 * without any password. Must NOT contain backticks or "${" sequences because
 * it is injected through an encodeBigString template.
 * @returns {string}
 */
export const getSkyHardScript = () => {
  // Note: kept intentionally free of backticks / ${}
  const lines = [];
  lines.push('(function() {');
  lines.push('  var SKY_HARD_MAGIC_STR = "SKYHARD1";');
  lines.push('  var SKY_HARD_SEED_MASK = 2781082014;');
  lines.push('  function skyHardPRNG(seed) {');
  lines.push('    var a = seed >>> 0;');
  lines.push('    return function() {');
  lines.push('      a = (a + 0x6D2B79F5) | 0;');
  lines.push('      var t = Math.imul(a ^ (a >>> 15), 1 | a);');
  lines.push('      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;');
  lines.push('      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;');
  lines.push('    };');
  lines.push('  }');
  lines.push('  function skyHardRoundSeed(seed, round) {');
  lines.push('    var s = (seed ^ 0x9e3779b9) >>> 0;');
  lines.push('    s = Math.imul(s ^ (s >>> 16), 0x21f0aaad) >>> 0;');
  lines.push('    s = Math.imul(s ^ (s >>> 15), 0x735a2d97) >>> 0;');
  lines.push('    s = (s ^ Math.imul(round + 1, 0x1b873593)) >>> 0;');
  lines.push('    s = (s ^ (s >>> 13)) >>> 0;');
  lines.push('    return s >>> 0;');
  lines.push('  }');
  lines.push('  function skyHardMakeSBox(seed) {');
  lines.push('    var sbox = new Uint8Array(256);');
  lines.push('    for (var i = 0; i < 256; i++) sbox[i] = i;');
  lines.push('    var prng = skyHardPRNG(seed ^ 0x6d2b79f5);');
  lines.push('    for (var n = 255; n > 0; n--) {');
  lines.push('      var j = Math.floor(prng() * (n + 1));');
  lines.push('      var t = sbox[n]; sbox[n] = sbox[j]; sbox[j] = t;');
  lines.push('    }');
  lines.push('    var inv = new Uint8Array(256);');
  lines.push('    for (var k = 0; k < 256; k++) inv[sbox[k]] = k;');
  lines.push('    return inv;');
  lines.push('  }');
  lines.push('  function skyHardUntransform(reordered, rseed) {');
  lines.push('    var prng = skyHardPRNG(rseed);');
  lines.push('    var blockSize = 64 + Math.floor(prng() * 192);');
  lines.push('    var padLen = Math.floor(prng() * (blockSize * 2));');
  lines.push('    Math.floor(prng() * 251) + 5;');
  lines.push('    var total = reordered.length;');
  lines.push('    var numBlocks = Math.ceil(total / blockSize);');
  lines.push('    var perm = [];');
  lines.push('    for (var i = 0; i < numBlocks; i++) perm.push(i);');
  lines.push('    for (var n = numBlocks - 1; n > 0; n--) {');
  lines.push('      var j = Math.floor(prng() * (n + 1));');
  lines.push('      var t = perm[n]; perm[n] = perm[j]; perm[j] = t;');
  lines.push('    }');
  lines.push('    var blocks = new Array(numBlocks);');
  lines.push('    var offset = 0;');
  lines.push('    for (var p = 0; p < perm.length; p++) {');
  lines.push('      var start = perm[p] * blockSize;');
  lines.push('      var len = Math.min(blockSize, total - start);');
  lines.push('      blocks[perm[p]] = reordered.subarray(offset, offset + len);');
  lines.push('      offset += len;');
  lines.push('    }');
  lines.push('    var restored = new Uint8Array(total);');
  lines.push('    var o = 0;');
  lines.push('    for (var b = 0; b < blocks.length; b++) {');
  lines.push('      restored.set(blocks[b], o);');
  lines.push('      o += blocks[b].length;');
  lines.push('    }');
  lines.push('    return restored.subarray(0, total - padLen);');
  lines.push('  }');
  lines.push('  function skyHardIsHard(data) {');
  lines.push('    var u = (data instanceof Uint8Array) ? data : new Uint8Array(data);');
  lines.push('    if (u.length < 17) return false;');
  lines.push('    for (var i = 0; i < 8; i++) { if (u[i] !== SKY_HARD_MAGIC_STR.charCodeAt(i)) return false; }');
  lines.push('    return true;');
  lines.push('  }');
  lines.push('  function skyHardUnpack(data) {');
  lines.push('    var u = (data instanceof Uint8Array) ? data : new Uint8Array(data);');
  lines.push('    var view = new DataView(u.buffer, u.byteOffset, u.byteLength);');
  lines.push('    var version = view.getUint8(8);');
  lines.push('    if (version !== 1) { throw new Error("Unsupported SKY container version: " + version); }');
  lines.push('    var seed = (view.getUint32(9, true) ^ SKY_HARD_SEED_MASK) >>> 0;');
  lines.push('    var originalLength = view.getUint32(13, true);');
  lines.push('    var payload = u.subarray(17);');
  lines.push('    if (payload.length < originalLength) { throw new Error("Corrupted SKYHARD1 container: payload too short."); }');
  lines.push('    var inv = skyHardMakeSBox(seed);');
  lines.push('    for (var i = 0; i < payload.length; i++) payload[i] = inv[payload[i]];');
  lines.push('    var rounds = 4 + (seed % 3);');
  lines.push('    var data = payload;');
  lines.push('    for (var r = rounds; r >= 1; r--) data = skyHardUntransform(data, skyHardRoundSeed(seed, r));');
  lines.push('    if (data.length !== originalLength) { throw new Error("Corrupted SKYHARD1 container: length mismatch."); }');
  lines.push('    return data;');
  lines.push('  }');
  lines.push('  window.skyMaybeDecrypt = function(data) {');
  lines.push('    if (skyHardIsHard(data)) {');
  lines.push('      try { return Promise.resolve(skyHardUnpack(data)); } catch (e) { return Promise.reject(e); }');
  lines.push('    }');
  lines.push('    return Promise.resolve(data);');
  lines.push('  };');
  lines.push('  window.skyIsHard = skyHardIsHard;');
  lines.push('  window.SKY_HARD = true;');
  lines.push('})();');

  return lines.join('\n');
};
