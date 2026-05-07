import { Router, type IRouter } from "express";
import { eq, and, inArray, sql } from "drizzle-orm";
import { db, assignmentsTable, teamMembersTable, holidaysTable, activityLogTable } from "@workspace/db";
import {
  CreateAssignmentBody,
  DeleteAssignmentParams,
  GenerateScheduleBody,
  ListAssignmentsQueryParams,
  GetScheduleSummaryQueryParams,
  ListAssignmentsResponse,
  GetScheduleSummaryResponse,
  GenerateScheduleResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

function getDayOfWeek(dateStr: string): number {
  const d = new Date(dateStr + "T12:00:00Z");
  return d.getUTCDay(); // 0=Sun, 5=Fri, 6=Sat
}

function isFriday(dateStr: string): boolean {
  return getDayOfWeek(dateStr) === 5;
}

function isSaturday(dateStr: string): boolean {
  return getDayOfWeek(dateStr) === 6;
}

function getDaysInMonth(year: number, month: number): string[] {
  const days: string[] = [];
  const d = new Date(Date.UTC(year, month - 1, 1));
  while (d.getUTCMonth() === month - 1) {
    const dateStr = d.toISOString().slice(0, 10);
    days.push(dateStr);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return days;
}

router.get("/schedule", async (req, res): Promise<void> => {
  const params = ListAssignmentsQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const { year, month } = params.data;

  let query = db
    .select({
      id: assignmentsTable.id,
      date: assignmentsTable.date,
      memberId: assignmentsTable.memberId,
      memberName: teamMembersTable.name,
      dayType: assignmentsTable.dayType,
      isSwapped: assignmentsTable.isSwapped,
      swapFromId: assignmentsTable.swapFromId,
      createdAt: assignmentsTable.createdAt,
    })
    .from(assignmentsTable)
    .innerJoin(teamMembersTable, eq(assignmentsTable.memberId, teamMembersTable.id));

  const rows = await query.orderBy(assignmentsTable.date);

  let filtered = rows;
  if (year && month) {
    const prefix = `${year}-${String(month).padStart(2, "0")}`;
    filtered = rows.filter((r) => r.date.startsWith(prefix));
  } else if (year) {
    filtered = rows.filter((r) => r.date.startsWith(`${year}-`));
  }

  // Enrich with swapFromName
  const swapFromIds = filtered.filter((r) => r.swapFromId).map((r) => r.swapFromId as number);
  let swapFromMap: Record<number, string> = {};
  if (swapFromIds.length > 0) {
    const swapFromMembers = await db
      .select({ id: teamMembersTable.id, name: teamMembersTable.name })
      .from(teamMembersTable)
      .where(inArray(teamMembersTable.id, swapFromIds));
    swapFromMap = Object.fromEntries(swapFromMembers.map((m) => [m.id, m.name]));
  }

  const result = filtered.map((r) => ({
    id: r.id,
    date: r.date,
    memberId: r.memberId,
    memberName: r.memberName,
    dayType: r.dayType as "friday" | "saturday" | "holiday",
    isSwapped: r.isSwapped,
    swapFromName: r.swapFromId ? (swapFromMap[r.swapFromId] ?? null) : null,
    createdAt: r.createdAt,
  }));

  res.json(ListAssignmentsResponse.parse(result));
});

router.post("/schedule", async (req, res): Promise<void> => {
  const parsed = CreateAssignmentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const dateStr = typeof parsed.data.date === "string"
    ? parsed.data.date
    : (parsed.data.date as Date).toISOString().slice(0, 10);

  const [assignment] = await db
    .insert(assignmentsTable)
    .values({
      date: dateStr,
      memberId: parsed.data.memberId,
      dayType: parsed.data.dayType,
    })
    .returning();

  const [member] = await db.select().from(teamMembersTable).where(eq(teamMembersTable.id, assignment.memberId));

  await db.insert(activityLogTable).values({
    action: "assignment_created",
    description: `${member?.name ?? "Unknown"} assigned to ${dateStr} (${assignment.dayType})`,
    memberId: assignment.memberId,
    memberName: member?.name,
    date: dateStr,
  });

  const result = {
    id: assignment.id,
    date: assignment.date,
    memberId: assignment.memberId,
    memberName: member?.name ?? "",
    dayType: assignment.dayType as "friday" | "saturday" | "holiday",
    isSwapped: assignment.isSwapped,
    swapFromName: null,
    createdAt: assignment.createdAt,
  };

  res.status(201).json(result);
});

router.delete("/schedule/:id", async (req, res): Promise<void> => {
  const params = DeleteAssignmentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [assignment] = await db
    .delete(assignmentsTable)
    .where(eq(assignmentsTable.id, params.data.id))
    .returning();

  if (!assignment) {
    res.status(404).json({ error: "Assignment not found" });
    return;
  }

  await db.insert(activityLogTable).values({
    action: "assignment_deleted",
    description: `Assignment on ${assignment.date} removed`,
    date: assignment.date,
  });

  res.sendStatus(204);
});

router.post("/schedule/generate", async (req, res): Promise<void> => {
  const parsed = GenerateScheduleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { year, month, overwrite } = parsed.data;

  // Get active members
  const members = await db
    .select()
    .from(teamMembersTable)
    .where(eq(teamMembersTable.active, true))
    .orderBy(teamMembersTable.name);

  if (members.length === 0) {
    res.status(400).json({ error: "No active team members to assign" });
    return;
  }

  // Get holidays for the month
  const monthStr = String(month).padStart(2, "0");
  const allHolidays = await db.select().from(holidaysTable).where(eq(holidaysTable.year, year));
  const holidayDates = new Set(
    allHolidays.filter((h) => h.date.startsWith(`${year}-${monthStr}`)).map((h) => h.date)
  );

  // Get all days in month
  const allDays = getDaysInMonth(year, month);
  const dutyDays = allDays.filter((d) => isFriday(d) || isSaturday(d) || holidayDates.has(d));

  // Clear existing if overwrite
  if (overwrite) {
    const existing = await db
      .select({ id: assignmentsTable.id })
      .from(assignmentsTable)
      .where(sql`date_trunc('month', ${assignmentsTable.date}::date) = date_trunc('month', ${`${year}-${monthStr}-01`}::date)`);

    if (existing.length > 0) {
      await db.delete(assignmentsTable).where(
        inArray(assignmentsTable.id, existing.map((e) => e.id))
      );
    }
  } else {
    // Skip already assigned
    const existingDates = await db
      .select({ date: assignmentsTable.date })
      .from(assignmentsTable)
      .where(sql`date_trunc('month', ${assignmentsTable.date}::date) = date_trunc('month', ${`${year}-${monthStr}-01`}::date)`);
    const existingSet = new Set(existingDates.map((e) => e.date));
    dutyDays.splice(0, dutyDays.length, ...dutyDays.filter((d) => !existingSet.has(d)));
  }

  // Get current burden scores for fair rotation
  const burdenMap: Record<number, number> = {};
  for (const m of members) {
    const existing = await db.select().from(assignmentsTable).where(eq(assignmentsTable.memberId, m.id));
    const fridays = existing.filter((a) => a.dayType === "friday").length;
    const saturdays = existing.filter((a) => a.dayType === "saturday").length;
    const holidays = existing.filter((a) => a.dayType === "holiday").length;
    burdenMap[m.id] = fridays * 1.5 + saturdays + holidays * 1.2;
  }

  const newAssignments: typeof assignmentsTable.$inferInsert[] = [];

  for (const dateStr of dutyDays) {
    const isHoliday = holidayDates.has(dateStr);
    const dayType: "friday" | "saturday" | "holiday" = isHoliday
      ? "holiday"
      : isFriday(dateStr)
      ? "friday"
      : "saturday";

    // Pick member with lowest burden
    const sorted = [...members].sort((a, b) => (burdenMap[a.id] ?? 0) - (burdenMap[b.id] ?? 0));
    const chosen = sorted[0];

    const weight = dayType === "friday" ? 1.5 : dayType === "holiday" ? 1.2 : 1;
    burdenMap[chosen.id] = (burdenMap[chosen.id] ?? 0) + weight;

    newAssignments.push({
      date: dateStr,
      memberId: chosen.id,
      dayType,
      isSwapped: false,
    });
  }

  if (newAssignments.length === 0) {
    res.json(GenerateScheduleResponse.parse([]));
    return;
  }

  const inserted = await db.insert(assignmentsTable).values(newAssignments).returning();

  await db.insert(activityLogTable).values({
    action: "schedule_generated",
    description: `Schedule auto-generated for ${year}-${monthStr} (${inserted.length} assignments)`,
  });

  // Enrich with member names
  const memberMap = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const result = inserted.map((a) => ({
    id: a.id,
    date: a.date,
    memberId: a.memberId,
    memberName: memberMap[a.memberId] ?? "",
    dayType: a.dayType as "friday" | "saturday" | "holiday",
    isSwapped: a.isSwapped,
    swapFromName: null,
    createdAt: a.createdAt,
  }));

  res.json(GenerateScheduleResponse.parse(result));
});

router.get("/schedule/summary", async (req, res): Promise<void> => {
  const params = GetScheduleSummaryQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const now = new Date();
  const year = params.data.year ?? now.getUTCFullYear();
  const month = params.data.month ?? now.getUTCMonth() + 1;
  const monthStr = String(month).padStart(2, "0");

  const allDays = getDaysInMonth(year, month);
  const holidays = await db.select().from(holidaysTable).where(eq(holidaysTable.year, year));
  const holidayDates = new Set(
    holidays.filter((h) => h.date.startsWith(`${year}-${monthStr}`)).map((h) => h.date)
  );

  const totalFridays = allDays.filter(isFriday).length;
  const totalSaturdays = allDays.filter(isSaturday).length;
  const totalHolidays = holidayDates.size;

  const monthAssignments = await db
    .select({ dayType: assignmentsTable.dayType, isSwapped: assignmentsTable.isSwapped })
    .from(assignmentsTable)
    .where(sql`date_trunc('month', ${assignmentsTable.date}::date) = date_trunc('month', ${`${year}-${monthStr}-01`}::date)`);

  const assignedFridays = monthAssignments.filter((a) => a.dayType === "friday").length;
  const assignedSaturdays = monthAssignments.filter((a) => a.dayType === "saturday").length;
  const assignedHolidays = monthAssignments.filter((a) => a.dayType === "holiday").length;
  const totalSwaps = monthAssignments.filter((a) => a.isSwapped).length;

  res.json(
    GetScheduleSummaryResponse.parse({
      year,
      month,
      totalFridays,
      totalSaturdays,
      totalHolidays,
      assignedFridays,
      assignedSaturdays,
      assignedHolidays,
      totalSwaps,
    })
  );
});

export default router;
