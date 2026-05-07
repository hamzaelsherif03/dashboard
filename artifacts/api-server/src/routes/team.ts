import { Router, type IRouter } from "express";
import { eq, and, count, sql } from "drizzle-orm";
import { db, teamMembersTable, assignmentsTable, activityLogTable } from "@workspace/db";
import {
  CreateTeamMemberBody,
  UpdateTeamMemberBody,
  GetTeamMemberParams,
  UpdateTeamMemberParams,
  DeleteTeamMemberParams,
  ListTeamMembersResponse,
  GetTeamMemberResponse,
  UpdateTeamMemberResponse,
  GetTeamFairnessResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/team", async (req, res): Promise<void> => {
  const members = await db.select().from(teamMembersTable).orderBy(teamMembersTable.name);
  res.json(ListTeamMembersResponse.parse(members));
});

router.post("/team", async (req, res): Promise<void> => {
  const parsed = CreateTeamMemberBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [member] = await db.insert(teamMembersTable).values(parsed.data).returning();

  await db.insert(activityLogTable).values({
    action: "member_added",
    description: `${member.name} joined the team`,
    memberId: member.id,
    memberName: member.name,
  });

  res.status(201).json(GetTeamMemberResponse.parse(member));
});

router.get("/team/fairness", async (req, res): Promise<void> => {
  const members = await db.select().from(teamMembersTable).where(eq(teamMembersTable.active, true));

  const fairness = await Promise.all(
    members.map(async (m) => {
      const [fridayResult] = await db
        .select({ cnt: count() })
        .from(assignmentsTable)
        .where(and(eq(assignmentsTable.memberId, m.id), eq(assignmentsTable.dayType, "friday")));

      const [saturdayResult] = await db
        .select({ cnt: count() })
        .from(assignmentsTable)
        .where(and(eq(assignmentsTable.memberId, m.id), eq(assignmentsTable.dayType, "saturday")));

      const [holidayResult] = await db
        .select({ cnt: count() })
        .from(assignmentsTable)
        .where(and(eq(assignmentsTable.memberId, m.id), eq(assignmentsTable.dayType, "holiday")));

      const fridayCount = Number(fridayResult?.cnt ?? 0);
      const saturdayCount = Number(saturdayResult?.cnt ?? 0);
      const holidayCount = Number(holidayResult?.cnt ?? 0);
      // Fridays are heavier, weighted 1.5x
      const burdenScore = fridayCount * 1.5 + saturdayCount + holidayCount * 1.2;

      return {
        memberId: m.id,
        memberName: m.name,
        fridayCount,
        saturdayCount,
        holidayCount,
        burdenScore: Math.round(burdenScore * 10) / 10,
      };
    })
  );

  // Sort by burdenScore descending
  fairness.sort((a, b) => b.burdenScore - a.burdenScore);

  res.json(GetTeamFairnessResponse.parse(fairness));
});

router.get("/team/:id", async (req, res): Promise<void> => {
  const params = GetTeamMemberParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [member] = await db.select().from(teamMembersTable).where(eq(teamMembersTable.id, params.data.id));
  if (!member) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }
  res.json(GetTeamMemberResponse.parse(member));
});

router.patch("/team/:id", async (req, res): Promise<void> => {
  const params = UpdateTeamMemberParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateTeamMemberBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [member] = await db
    .update(teamMembersTable)
    .set(parsed.data)
    .where(eq(teamMembersTable.id, params.data.id))
    .returning();

  if (!member) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }
  res.json(UpdateTeamMemberResponse.parse(member));
});

router.delete("/team/:id", async (req, res): Promise<void> => {
  const params = DeleteTeamMemberParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [member] = await db
    .update(teamMembersTable)
    .set({ active: false })
    .where(eq(teamMembersTable.id, params.data.id))
    .returning();

  if (!member) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }

  await db.insert(activityLogTable).values({
    action: "member_removed",
    description: `${member.name} was removed from the team`,
    memberId: member.id,
    memberName: member.name,
  });

  res.sendStatus(204);
});

export default router;
