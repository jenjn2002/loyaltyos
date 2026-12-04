import type { Prisma } from "@prisma/client";
import { generateIdFromEntropySize, TimeSpan } from "lucia";

export const memberSessionExpiresIn = new TimeSpan(30, "d");

// Used by token verification so consuming the token and creating its session
// either commit together or roll back together.
export function createMemberSession(tx: Prisma.TransactionClient, memberId: string) {
  return tx.session.create({
    data: { id: generateIdFromEntropySize(25), userId: memberId, expiresAt: new Date(Date.now() + memberSessionExpiresIn.milliseconds()) },
  });
}

export async function invalidateMemberSessions(tx: Prisma.TransactionClient, memberId: string): Promise<void> {
  // Delete pending tokens first: verification holds that token's row lock until
  // its session is committed, so revocation also catches an in-flight login.
  await tx.magicLinkToken.deleteMany({ where: { memberId } });
  await tx.session.deleteMany({ where: { userId: memberId } });
}
