import { pgTable, serial, text, integer, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const activityLogTable = pgTable("activity_log", {
  id: serial("id").primaryKey(),
  action: text("action", {
    enum: [
      "swap_created",
      "swap_cancelled",
      "assignment_created",
      "assignment_deleted",
      "schedule_generated",
      "holiday_added",
      "holiday_removed",
      "member_added",
      "member_removed",
    ],
  }).notNull(),
  description: text("description").notNull(),
  memberId: integer("member_id"),
  memberName: text("member_name"),
  date: date("date"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertActivityLogSchema = createInsertSchema(activityLogTable).omit({ id: true, createdAt: true });
export type InsertActivityLog = z.infer<typeof insertActivityLogSchema>;
export type ActivityLog = typeof activityLogTable.$inferSelect;
