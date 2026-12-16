export interface AccessKeyPayload {
  o: string; // GitHub owner
  r: string; // GitHub repo
  t: string; // GitHub personal access token
  g: string; // Gemini API key or ''
  k: string; // Key ID (kid)
  p?: string; // Optional GitHub file path
}

export interface AccessKeyPayloadInput {
  o: string;
  r: string;
  t: string;
  g?: string;
  p?: string;
}

const APP_CONSTANT = "ARMS-ACCESS-KEY-v1";
const PREFIX = "ARMS1-";
const VERSION = 1;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4 !== 0) {
      b64 += "=";
    }
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function isAccessKey(input: string): boolean {
  if (typeof input !== "string") return false;
  const clean = input.replace(/\s+/g, "");
  return clean.startsWith(PREFIX) && clean.length > PREFIX.length;
}

export async function generateAccessKey(payloadWithoutKid: AccessKeyPayloadInput): Promise<{ accessKey: string; kid: string }> {
  if (typeof crypto === "undefined" || !crypto.subtle || !crypto.getRandomValues) {
    throw new Error("Web Cryptography API (crypto.subtle) is unavailable in this environment.");
  }

  // 16 random bytes for kid, formatted as "K1-" + 32 uppercase hex chars
  const kidBytes = new Uint8Array(16);
  crypto.getRandomValues(kidBytes);
  const hexKid = Array.from(kidBytes)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  const kid = `K1-${hexKid}`;

  const payload: AccessKeyPayload = {
    o: payloadWithoutKid.o,
    r: payloadWithoutKid.r,
    t: payloadWithoutKid.t,
    g: payloadWithoutKid.g || "",
    k: kid,
    ...(payloadWithoutKid.p ? { p: payloadWithoutKid.p } : {})
  };

  const payloadJson = JSON.stringify(payload);
  const plaintext = new TextEncoder().encode(payloadJson);

  // 12 bytes IV, 16 bytes salt
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);

  // AES-256-GCM key = SHA-256(salt + app constant "ARMS-ACCESS-KEY-v1")
  const appConstBytes = new TextEncoder().encode(APP_CONSTANT);
  const kdfInput = new Uint8Array(salt.length + appConstBytes.length);
  kdfInput.set(salt, 0);
  kdfInput.set(appConstBytes, salt.length);

  const keyMaterial = await crypto.subtle.digest("SHA-256", kdfInput);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyMaterial,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );

  const encryptedBuffer = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      tagLength: 128
    },
    cryptoKey,
    plaintext
  );

  const encryptedBytes = new Uint8Array(encryptedBuffer);

  // Packed binary: version(1 byte) | iv(12) | salt(16) | AES-GCM ciphertext+tag
  const packed = new Uint8Array(1 + 12 + 16 + encryptedBytes.length);
  packed[0] = VERSION;
  packed.set(iv, 1);
  packed.set(salt, 13);
  packed.set(encryptedBytes, 29);

  const accessKey = `${PREFIX}${toBase64Url(packed)}`;

  return { accessKey, kid };
}

export async function decodeAccessKey(input: string): Promise<AccessKeyPayload | null> {
  if (typeof input !== "string") return null;
  // Trim whitespace, newlines, spaces anywhere in the pasted text
  const clean = input.replace(/\s+/g, "");
  if (!clean.startsWith(PREFIX)) return null;

  if (typeof crypto === "undefined" || !crypto.subtle) {
    return null;
  }

  const encodedPart = clean.slice(PREFIX.length);
  const packed = fromBase64Url(encodedPart);
  if (!packed) return null;

  // Minimum length: 1 byte version + 12 bytes iv + 16 bytes salt + 16 bytes tag = 45 bytes
  if (packed.length < 45) return null;

  const version = packed[0];
  if (version !== VERSION) return null;

  const iv = packed.slice(1, 13);
  const salt = packed.slice(13, 29);
  const ciphertextAndTag = packed.slice(29);

  try {
    const appConstBytes = new TextEncoder().encode(APP_CONSTANT);
    const kdfInput = new Uint8Array(salt.length + appConstBytes.length);
    kdfInput.set(salt, 0);
    kdfInput.set(appConstBytes, salt.length);

    const keyMaterial = await crypto.subtle.digest("SHA-256", kdfInput);
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyMaterial,
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );

    const decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv,
        tagLength: 128
      },
      cryptoKey,
      ciphertextAndTag
    );

    const decryptedText = new TextDecoder().decode(decryptedBuffer);
    const payload = JSON.parse(decryptedText) as AccessKeyPayload;

    if (!payload || typeof payload !== "object" || !payload.o || !payload.r || !payload.t || !payload.k) {
      return null;
    }

    return payload;
  } catch {
    // Returns null on wrong prefix, bad base64, bad version or failed GCM tag, never throws
    return null;
  }
}

export async function getShareId(input: string): Promise<string> {
  if (!input || typeof input !== "string") return input || "";
  const trimmed = input.replace(/\s+/g, "");
  if (isAccessKey(trimmed)) {
    const decoded = await decodeAccessKey(trimmed);
    if (decoded && decoded.k) {
      return decoded.k;
    }
  }
  return input;
}
