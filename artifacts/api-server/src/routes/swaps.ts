import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, swapsTable, assignmentsTable, teamMembersTable, activityLogTable } from "@workspace/db";
import {
  CreateSwapBody,
  DeleteSwapParams,
  ListSwapsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/swaps", async (req, res): Promise<void> => {
  const rows = await db
    .select({
      id: swapsTable.id,
      assignmentId: swapsTable.assignmentId,
      fromMemberId: swapsTable.fromMemberId,
      fromMemberName: teamMembersTable.name,
      toMemberId: swapsTable.toMemberId,
      date: swapsTable.date,
      reason: swapsTable.reason,
      createdAt: swapsTable.createdAt,
    })
    .from(swapsTable)
    .innerJoin(teamMembersTable, eq(swapsTable.fromMemberId, teamMembersTable.id))
    .orderBy(swapsTable.createdAt);

  // Enrich toMemberName
  const withToName = await Promise.all(
    rows.map(async (r) => {
      const [toMember] = await db
        .select({ name: teamMembersTable.name })
        .from(teamMembersTable)
        .where(eq(teamMembersTable.id, r.toMemberId));
      return { ...r, toMemberName: toMember?.name ?? "" };
    })
  );

  res.json(ListSwapsResponse.parse(withToName));
});

router.post("/swaps", async (req, res): Promise<void> => {
  const parsed = CreateSwapBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [assignment] = await db
    .select()
    .from(assignmentsTable)
    .where(eq(assignmentsTable.id, parsed.data.assignmentId));

  if (!assignment) {
    res.status(404).json({ error: "Assignment not found" });
    return;
  }

  const [fromMember] = await db
    .select()
    .from(teamMembersTable)
    .where(eq(teamMembersTable.id, assignment.memberId));

  const [toMember] = await db
    .select()
    .from(teamMembersTable)
    .where(eq(teamMembersTable.id, parsed.data.toMemberId));

  if (!toMember) {
    res.status(404).json({ error: "Target team member not found" });
    return;
  }

  // Update the assignment
  await db
    .update(assignmentsTable)
    .set({
      memberId: parsed.data.toMemberId,
      isSwapped: true,
      swapFromId: assignment.memberId,
    })
    .where(eq(assignmentsTable.id, assignment.id));

  const [swap] = await db
    .insert(swapsTable)
    .values({
      assignmentId: assignment.id,
      fromMemberId: assignment.memberId,
      toMemberId: parsed.data.toMemberId,
      date: assignment.date,
      reason: parsed.data.reason ?? null,
    })
    .returning();

  await db.insert(activityLogTable).values({
    action: "swap_created",
    description: `${fromMember?.name ?? "Unknown"} swapped ${assignment.date} with ${toMember.name}`,
    memberId: assignment.memberId,
    memberName: fromMember?.name,
    date: assignment.date,
  });

  const result = {
    ...swap,
    fromMemberName: fromMember?.name ?? "",
    toMemberName: toMember.name,
  };

  res.status(201).json(result);
});

router.delete("/swaps/:id", async (req, res): Promise<void> => {
  const params = DeleteSwapParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [swap] = await db
    .delete(swapsTable)
    .where(eq(swapsTable.id, params.data.id))
    .returning();

  if (!swap) {
    res.status(404).json({ error: "Swap not found" });
    return;
  }

  // Revert the assignment
  const [assignment] = await db
    .select()
    .from(assignmentsTable)
    .where(eq(assignmentsTable.id, swap.assignmentId));

  if (assignment && assignment.swapFromId) {
    await db
      .update(assignmentsTable)
      .set({ memberId: swap.fromMemberId, isSwapped: false, swapFromId: null })
      .where(eq(assignmentsTable.id, swap.assignmentId));
  }

  await db.insert(activityLogTable).values({
    action: "swap_cancelled",
    description: `Swap on ${swap.date} cancelled`,
    date: swap.date,
  });

  res.sendStatus(204);
});

export default router;
