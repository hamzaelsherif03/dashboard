import { pgTable, serial, integer, date, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { teamMembersTable } from "./teamMembers";
import { assignmentsTable } from "./assignments";

export const swapsTable = pgTable("swaps", {
  id: serial("id").primaryKey(),
  assignmentId: integer("assignment_id").notNull().references(() => assignmentsTable.id),
  fromMemberId: integer("from_member_id").notNull().references(() => teamMembersTable.id),
  toMemberId: integer("to_member_id").notNull().references(() => teamMembersTable.id),
  date: date("date").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSwapSchema = createInsertSchema(swapsTable).omit({ id: true, createdAt: true });
export type InsertSwap = z.infer<typeof insertSwapSchema>;
export type Swap = typeof swapsTable.$inferSelect;
