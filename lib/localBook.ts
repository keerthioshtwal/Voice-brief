import { bookSchema, type Book } from "./studio";
const utf8 = new TextEncoder();
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.length < 12) throw Error("Use at least 12 characters.");
  const base = await crypto.subtle.importKey(
    "raw",
    utf8.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(book: Book, password: string) {
  const data = utf8.encode(
    JSON.stringify({
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      book: bookSchema.parse(book),
    }),
  );
  if (data.length > 3000000) throw Error("Planner exceeds the 3 MB limit.");
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(password, salt),
    data,
  );
  return new Blob(["VB01", salt, iv, ciphertext], {
    type: "application/octet-stream",
  });
}
export async function unseal(file: Blob, password: string) {
  if (file.size < 48 || file.size > 3000048)
    throw Error("Invalid planner file.");
  const data = await file.arrayBuffer();
  if (new TextDecoder().decode(data.slice(0, 4)) !== "VB01")
    throw Error("Choose a VoiceBrief planner.");
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: data.slice(20, 32) },
    await key(password, new Uint8Array(data.slice(4, 20))),
    data.slice(32),
  );
  const value = JSON.parse(new TextDecoder().decode(bytes));
  if (value.zone !== Intl.DateTimeFormat().resolvedOptions().timeZone)
    throw Error("Open in the original timezone to avoid moving deadlines.");
  return bookSchema.parse(value.book);
}
