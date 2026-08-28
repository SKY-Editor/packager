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
export const getSkyCryptoScript = () => {
  // Note: kept intentionally free of backticks / ${} 
  const lines = [];
  lines.push('(function() {');
  lines.push('  var SKY_MAGIC_STR = "SKYENC1";');
  lines.push('  var SKY_ENCRYPTED = true;');
  lines.push('  function skyIsEncrypted(data) {');
  lines.push('    var u = (data instanceof Uint8Array) ? data : new Uint8Array(data);');
  lines.push('    if (u.length < 24) return false;');
  lines.push('    for (var i = 0; i < 7; i++) { if (u[i] !== SKY_MAGIC_STR.charCodeAt(i)) return false; }');
  lines.push('    return true;');
  lines.push('  }');
  lines.push('  function skyCreatePasswordUI() {');
  lines.push('    var overlay = document.createElement("div");');
  lines.push('    overlay.id = "sky-password-overlay";');
  lines.push('    var style = overlay.style;');
  lines.push('    style.position = "absolute"; style.top = "0"; style.left = "0";');
  lines.push('    style.width = "100%"; style.height = "100%"; style.zIndex = "2147483647";');
  lines.push('    style.boxSizing = "border-box";');
  lines.push('    style.display = "flex"; style.flexDirection = "column";');
  lines.push('    style.alignItems = "center"; style.justifyContent = "center";');
  lines.push('    style.textAlign = "center"; style.fontFamily = "sans-serif";');
  lines.push('    style.background = "linear-gradient(160deg, #10101c 0%, #1c1c30 60%, #232340 100%)";');
  lines.push('    style.color = "#fff";');
  lines.push('    var card = document.createElement("div");');
  lines.push('    card.style.background = "rgba(255,255,255,0.06)";');
  lines.push('    card.style.border = "1px solid rgba(255,255,255,0.18)";');
  lines.push('    card.style.borderRadius = "14px";');
  lines.push('    card.style.padding = "28px 34px";');
  lines.push('    card.style.width = "min(90%, 380px)";');
  lines.push('    card.style.boxShadow = "0 12px 40px rgba(0,0,0,0.45)";');
  lines.push('    card.style.boxSizing = "border-box";');
  lines.push('    var title = document.createElement("div");');
  lines.push('    title.textContent = "This project is password protected";');
  lines.push('    title.style.fontSize = "19px"; title.style.fontWeight = "bold";');
  lines.push('    title.style.marginBottom = "14px";');
  lines.push('    var lock = document.createElement("div");');
  lines.push('    lock.textContent = "SKYENC1";');
  lines.push('    lock.style.fontSize = "11px"; lock.style.letterSpacing = "3px";');
  lines.push('    lock.style.opacity = "0.55"; lock.style.marginBottom = "10px";');
  lines.push('    lock.style.fontWeight = "bold";');
  lines.push('    var sub = document.createElement("div");');
  lines.push('    sub.textContent = "Enter the password to decrypt and play this project.");');
  lines.push('    sub.style.fontSize = "14px"; sub.style.opacity = "0.8"; sub.style.marginBottom = "18px";');
  lines.push('    var input = document.createElement("input");');
  lines.push('    input.type = "password"; input.autocomplete = "off";');
  lines.push('    input.placeholder = "Password";');
  lines.push('    input.style.width = "100%"; input.style.padding = "10px 12px";');
  lines.push('    input.style.fontSize = "15px"; input.style.borderRadius = "8px";');
  lines.push('    input.style.border = "1px solid rgba(255,255,255,0.35)";');
  lines.push('    input.style.background = "rgba(0,0,0,0.35)"; input.style.color = "#fff";');
  lines.push('    input.style.boxSizing = "border-box"; input.style.outline = "none";');
  lines.push('    var error = document.createElement("div");');
  lines.push('    error.textContent = "Wrong password. Please try again.";');
  lines.push('    error.style.color = "#ff6b6b"; error.style.fontSize = "13px";');
  lines.push('    error.style.marginTop = "10px"; error.style.minHeight = "16px";');
  lines.push('    error.style.display = "none";');
  lines.push('    var buttons = document.createElement("div");');
  lines.push('    buttons.style.marginTop = "16px"; buttons.style.display = "flex";');
  lines.push('    buttons.style.gap = "10px"; buttons.style.justifyContent = "center";');
  lines.push('    var ok = document.createElement("button");');
  lines.push('    ok.textContent = "Unlock";');
  lines.push('    ok.style.padding = "9px 22px"; ok.style.borderRadius = "8px";');
  lines.push('    ok.style.border = "0"; ok.style.cursor = "pointer";');
  lines.push('    ok.style.background = "#4cbf56"; ok.style.color = "#fff";');
  lines.push('    ok.style.fontSize = "14px"; ok.style.fontWeight = "bold";');
  lines.push('    var cancel = document.createElement("button");');
  lines.push('    cancel.textContent = "Cancel";');
  lines.push('    cancel.style.padding = "9px 18px"; cancel.style.borderRadius = "8px";');
  lines.push('    cancel.style.border = "0"; cancel.style.cursor = "pointer";');
  lines.push('    cancel.style.background = "rgba(255,255,255,0.12)"; cancel.style.color = "#fff";');
  lines.push('    cancel.style.fontSize = "14px";');
  lines.push('    buttons.appendChild(ok);');
  lines.push('    buttons.appendChild(cancel);');
  lines.push('    card.appendChild(lock); card.appendChild(title); card.appendChild(sub);');
  lines.push('    card.appendChild(input); card.appendChild(error); card.appendChild(buttons);');
  lines.push('    overlay.appendChild(card);');
  lines.push('    document.body.appendChild(overlay);');
  lines.push('    input.focus();');
  lines.push('    var resolveWait = null;');
  lines.push('    function submit() { var v = input.value; if (!v) { input.focus(); return; } if (resolveWait) { var r = resolveWait; resolveWait = null; r(v); } }');
  lines.push('    ok.addEventListener("click", submit);');
  lines.push('    cancel.addEventListener("click", function() { if (resolveWait) { var r = resolveWait; resolveWait = null; r(null); } });');
  lines.push('    input.addEventListener("keydown", function(e) { if (e.key === "Enter") { e.preventDefault(); submit(); } });');
  lines.push('    overlay.showError = function() { error.style.display = "block"; input.value = ""; input.focus(); };');
  lines.push('    overlay.waitForPassword = function() { return new Promise(function(resolve) { resolveWait = resolve; }); };');
  lines.push('    overlay.remove = function() { if (overlay.parentNode) { overlay.parentNode.removeChild(overlay); } };');
  lines.push('    return overlay;');
  lines.push('  }');
  lines.push('  async function skyMaybeDecrypt(data) {');
  lines.push('    if (!skyIsEncrypted(data)) return data;');
  lines.push('    var u = (data instanceof Uint8Array) ? data : new Uint8Array(data);');
  lines.push('    var view = new DataView(u.buffer, u.byteOffset, u.byteLength);');
  lines.push('    var version = view.getUint8(7);');
  lines.push('    if (version !== 1) { throw new Error("Unsupported SKY container version: " + version); }');
  lines.push('    var saltLen = view.getUint32(8, true);');
  lines.push('    var iterations = view.getUint32(12, true);');
  lines.push('    var nonceLen = view.getUint32(16, true);');
  lines.push('    var cipherLen = view.getUint32(20, true);');
  lines.push('    var offset = 24;');
  lines.push('    var salt = u.subarray(offset, offset + saltLen); offset += saltLen;');
  lines.push('    var nonce = u.subarray(offset, offset + nonceLen); offset += nonceLen;');
  lines.push('    var ciphertext = u.subarray(offset, offset + cipherLen);');
  lines.push('    var overlay = skyCreatePasswordUI();');
  lines.push('    for (;;) {');
  lines.push('      var password = await overlay.waitForPassword();');
  lines.push('      if (password === null) {');
  lines.push('        overlay.remove();');
  lines.push('        throw new Error("Password required to open this project.");');
  lines.push('      }');
  lines.push('      try {');
  lines.push('        var keyMaterial = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);');
  lines.push('        var key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: iterations, hash: "SHA-256" }, keyMaterial, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);');
  lines.push('        var plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, key, ciphertext);');
  lines.push('        overlay.remove();');
  lines.push('        return new Uint8Array(plain);');
  lines.push('      } catch (e) {');
  lines.push('        overlay.showError();');
  lines.push('      }');
  lines.push('    }');
  lines.push('  }');
  lines.push('  window.skyMaybeDecrypt = skyMaybeDecrypt;');
  lines.push('  window.skyIsEncrypted = skyIsEncrypted;');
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
