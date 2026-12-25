import crypto from "node:crypto";
import { env } from "../config/env";

const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function key(): Buffer {
  return Buffer.from(crypto.hkdfSync("sha256", env.JWT_SECRET, "", "user-apis", 32));
}

/** Encrypt text before saving it, so a leaked database does not expose API keys. */
export function encrypt(text: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

/** Throws if the text was changed or was encrypted with a different JWT_SECRET. */
export function decrypt(box: string): string {
  const raw = Buffer.from(box, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), raw.subarray(0, IV_LENGTH));
  decipher.setAuthTag(raw.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH));
  return decipher.update(raw.subarray(IV_LENGTH + TAG_LENGTH), undefined, "utf8") + decipher.final("utf8");
}
