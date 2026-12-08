import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";
const derive = (password, salt) =>
  new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N: 16384, r: 8, p: 5, maxmem: 33554432 },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt);
  return `scrypt$16384$8$5$${salt}$${key.toString("hex")}`;
}
export async function verifyPassword(password, hash) {
  if (/^\$2[aby]\$/.test(String(hash))) {
    const { default: bcrypt } = await import("bcryptjs");
    return bcrypt.compare(
      password,
      String(hash).replace(/^\$2y\$/, () => "$2b$"),
    );
  }
  const parts = String(hash).split("$");
  if (parts.length !== 6 || parts.slice(0, 4).join("$") !== "scrypt$16384$8$5")
    return false;
  const key = await derive(password, parts[4]);
  const expected = Buffer.from(parts[5], "hex");
  return key.length === expected.length && timingSafeEqual(key, expected);
}
