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
