import { BadgesService } from "@loyaltyos/badges";
import type { Prisma } from "@prisma/client";

/** Persist milestones with the wallet change, including before a balance falls. */
export async function recordWalletMilestones(tx: Prisma.TransactionClient, memberId: string, programId: string): Promise<void> {
  await new BadgesService(tx).evaluateForMember(memberId, programId);
}
