import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

export const digest = (value) => createHash('sha256').update(value).digest('hex');
export function hashPassword(value, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + scryptSync(value, salt, 64).toString('hex');
}
export function verifyPassword(value, hash) {
  return timingSafeEqual(Buffer.from(hash), Buffer.from(hashPassword(value, hash.split(':')[0])));
}
