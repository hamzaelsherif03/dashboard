import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, holidaysTable, activityLogTable } from "@workspace/db";
import {
  CreateHolidayBody,
  DeleteHolidayParams,
  ListHolidaysQueryParams,
  ListHolidaysResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/holidays", async (req, res): Promise<void> => {
  const params = ListHolidaysQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  let rows;
  if (params.data.year) {
    rows = await db.select().from(holidaysTable).where(eq(holidaysTable.year, params.data.year)).orderBy(holidaysTable.date);
  } else {
    rows = await db.select().from(holidaysTable).orderBy(holidaysTable.date);
  }

  res.json(ListHolidaysResponse.parse(rows));
});

router.post("/holidays", async (req, res): Promise<void> => {
  const parsed = CreateHolidayBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const dateStr = typeof parsed.data.date === "string"
    ? parsed.data.date
    : (parsed.data.date as Date).toISOString().slice(0, 10);

  const year = parseInt(dateStr.slice(0, 4), 10);

  const [holiday] = await db
    .insert(holidaysTable)
    .values({ date: dateStr, name: parsed.data.name, year })
    .returning();

  await db.insert(activityLogTable).values({
    action: "holiday_added",
    description: `Holiday added: ${holiday.name} on ${dateStr}`,
    date: dateStr,
  });

  res.status(201).json(holiday);
});

router.delete("/holidays/:id", async (req, res): Promise<void> => {
  const params = DeleteHolidayParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [holiday] = await db
    .delete(holidaysTable)
    .where(eq(holidaysTable.id, params.data.id))
    .returning();

  if (!holiday) {
    res.status(404).json({ error: "Holiday not found" });
    return;
  }

  await db.insert(activityLogTable).values({
    action: "holiday_removed",
    description: `Holiday removed: ${holiday.name} on ${holiday.date}`,
    date: holiday.date,
  });

  res.sendStatus(204);
});

export default router;
