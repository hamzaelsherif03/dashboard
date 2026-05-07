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

  // Build initial burden scores from ALL historical assignments (not just this month)
  const burdenMap: Record<number, number> = {};
  const lastAssignedDate: Record<number, string | null> = {};
  for (const m of members) {
    burdenMap[m.id] = 0;
    lastAssignedDate[m.id] = null;
  }

  const allExisting = await db
    .select()
    .from(assignmentsTable)
    .where(inArray(assignmentsTable.memberId, members.map((m) => m.id)))
    .orderBy(assignmentsTable.date);

  for (const a of allExisting) {
    const w = a.dayType === "friday" ? 1.5 : a.dayType === "holiday" ? 1.2 : 1.0;
    burdenMap[a.memberId] = (burdenMap[a.memberId] ?? 0) + w;
    // Track latest assigned date per member (for adjacency check)
    if (!lastAssignedDate[a.memberId] || a.date > lastAssignedDate[a.memberId]!) {
      lastAssignedDate[a.memberId] = a.date;
    }
  }

  // Hard cap: no member can receive more than ceil(slots / members) + 1 shifts in this run
  const slotsToFill = dutyDays.length;
  const hardCap = Math.ceil(slotsToFill / members.length) + 1;
  const assignedThisRun: Record<number, number> = {};
  for (const m of members) assignedThisRun[m.id] = 0;

  // Helper: calendar days between two YYYY-MM-DD strings
  function daysBetween(a: string, b: string): number {
    const ta = new Date(a + "T12:00:00Z").getTime();
    const tb = new Date(b + "T12:00:00Z").getTime();
    return Math.round(Math.abs(ta - tb) / 86_400_000);
  }

  const newAssignments: typeof assignmentsTable.$inferInsert[] = [];

  for (const dateStr of dutyDays) {
    const isHolidayDay = holidayDates.has(dateStr);
    const dayType: "friday" | "saturday" | "holiday" = isHolidayDay
      ? "holiday"
      : isFriday(dateStr)
      ? "friday"
      : "saturday";
    const weight = dayType === "friday" ? 1.5 : dayType === "holiday" ? 1.2 : 1.0;

    // Score each eligible member (lower = preferred)
    const scored = members
      .filter((m) => (assignedThisRun[m.id] ?? 0) < hardCap)
      .map((m) => {
        let score = burdenMap[m.id] ?? 0;
        const last = lastAssignedDate[m.id];

        if (last) {
          const gap = daysBetween(last, dateStr);
          if (gap === 0) {
            // Same day — should never happen, but block it
            score += 99999;
          } else if (gap === 1) {
            // Literally adjacent days — hard block
            score += 9999;
          } else if (gap <= 6) {
            // Within the same week — heavy penalty so others are strongly preferred
            score += 10;
          } else if (gap <= 13) {
            // Within two weeks — mild penalty to encourage spreading
            score += 2;
          }
        }

        return { member: m, score };
      });

    if (scored.length === 0) {
      // All members hit cap — fall back without cap restriction
      members.forEach((m) => {
        const last = lastAssignedDate[m.id];
        let score = burdenMap[m.id] ?? 0;
        if (last) {
          const gap = daysBetween(last, dateStr);
          if (gap <= 1) score += 9999;
          else if (gap <= 6) score += 10;
        }
        scored.push({ member: m, score });
      });
    }

    scored.sort((a, b) => a.score - b.score);
    const chosen = scored[0].member;

    burdenMap[chosen.id] = (burdenMap[chosen.id] ?? 0) + weight;
    lastAssignedDate[chosen.id] = dateStr;
    assignedThisRun[chosen.id] = (assignedThisRun[chosen.id] ?? 0) + 1;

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
