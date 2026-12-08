/** Team invite links: a random token in the link, only its SHA-256 hash in the database. */
import { createHash, randomBytes } from 'node:crypto';

export const INVITE_DAYS = 7;
export const newInviteToken = () => randomBytes(32).toString('base64url');
export const hashInviteToken = (token: string) => createHash('sha256').update(token).digest('hex');
