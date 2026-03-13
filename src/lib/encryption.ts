/**
 * AES-256-GCM client-side encryption utilities
 * Uses Web Crypto API — runs entirely in the browser
 */

export async function generateEncryptionKey(): Promise<CryptoKey> {
  return await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function exportKey(key: CryptoKey): Promise<string> {
  const exported = await crypto.subtle.exportKey('raw', key);
  return btoa(String.fromCharCode(...new Uint8Array(exported)));
}

export async function importKey(keyStr: string): Promise<CryptoKey> {
  const keyData = Uint8Array.from(atob(keyStr), c => c.charCodeAt(0));
  return await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export function generateIV(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(12));
}

export function ivToString(iv: Uint8Array): string {
  return btoa(String.fromCharCode(...iv));
}

export function ivFromString(ivStr: string): Uint8Array {
  return Uint8Array.from(atob(ivStr), c => c.charCodeAt(0));
}

export async function encryptFile(
  file: File
): Promise<{ encryptedData: ArrayBuffer; iv: string; keyStr: string }> {
  const key = await generateEncryptionKey();
  const iv = generateIV();
  const ivStr = ivToString(iv);
  const keyStr = await exportKey(key);

  const fileBuffer = await file.arrayBuffer();
  const encryptedData = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    fileBuffer
  );

  return { encryptedData, iv: ivStr, keyStr };
}

export async function decryptFile(
  encryptedBuffer: ArrayBuffer,
  keyStr: string,
  ivStr: string
): Promise<ArrayBuffer> {
  const key = await importKey(keyStr);
  const iv = ivFromString(ivStr);

  return await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    encryptedBuffer
  );
}

// Simple hash for passwords (for share link password protection)
export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(hashBuffer)));
}
