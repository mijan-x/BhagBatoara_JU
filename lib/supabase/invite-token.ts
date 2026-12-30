import "server-only";
import { createHash, randomBytes } from "node:crypto";

export const createInviteToken = () => randomBytes(32).toString("base64url");

/** Only this hash is saved. The token itself exists only in the invite link. */
export const hashInviteToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
