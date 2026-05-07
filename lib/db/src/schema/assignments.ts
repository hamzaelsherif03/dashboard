import { pgTable, serial, integer, date, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { teamMembersTable } from "./teamMembers";

export const assignmentsTable = pgTable("assignments", {
  id: serial("id").primaryKey(),
  date: date("date").notNull(),
  memberId: integer("member_id").notNull().references(() => teamMembersTable.id),
  dayType: text("day_type", { enum: ["friday", "saturday", "holiday"] }).notNull(),
  isSwapped: boolean("is_swapped").notNull().default(false),
  swapFromId: integer("swap_from_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAssignmentSchema = createInsertSchema(assignmentsTable).omit({ id: true, createdAt: true });
export type InsertAssignment = z.infer<typeof insertAssignmentSchema>;
export type Assignment = typeof assignmentsTable.$inferSelect;
