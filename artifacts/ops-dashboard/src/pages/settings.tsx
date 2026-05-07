import React from "react";
import { Layout } from "@/components/layout";
import {
  useListHolidays,
  useCreateHoliday,
  useDeleteHoliday,
  getListHolidaysQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Plus, Trash2, Sun } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";

export default function Settings() {
  const currentYear = new Date().getFullYear();
  const { data: holidays, isLoading } = useListHolidays({ year: currentYear });
  const createHoliday = useCreateHoliday();
  const deleteHoliday = useDeleteHoliday();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [newDate, setNewDate] = React.useState("");
  const [newName, setNewName] = React.useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDate || !newName) return;
    createHoliday.mutate(
      { data: { date: newDate, name: newName } },
      {
        onSuccess: () => {
          setNewDate("");
          setNewName("");
          queryClient.invalidateQueries({ queryKey: getListHolidaysQueryKey({ year: currentYear }) });
          toast({ title: "Holiday added" });
        },
        onError: () => toast({ title: "Failed to add holiday", variant: "destructive" }),
      }
    );
  };

  const handleDelete = (id: number) => {
    deleteHoliday.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListHolidaysQueryKey({ year: currentYear }) });
          toast({ title: "Holiday removed" });
        },
      }
    );
  };

  // Group holidays by quarter
  const grouped = React.useMemo(() => {
    const quarters: Record<string, typeof holidays> = { Q1: [], Q2: [], Q3: [], Q4: [] };
    holidays?.forEach((h) => {
      const m = parseInt(h.date.slice(5, 7));
      if (m <= 3) quarters.Q1!.push(h);
      else if (m <= 6) quarters.Q2!.push(h);
      else if (m <= 9) quarters.Q3!.push(h);
      else quarters.Q4!.push(h);
    });
    return quarters;
  }, [holidays]);

  return (
    <Layout>
      <div className="mb-5">
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <p className="text-xs text-muted-foreground mt-0.5">Configure government holidays for {currentYear}.</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-5">
        {/* Holiday list */}
        <div className="flex-1 min-w-0">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sun className="w-3.5 h-3.5 text-yellow-500/60" />
                <span className="text-xs font-semibold text-foreground/80 tracking-wide uppercase">
                  Holidays {currentYear}
                </span>
              </div>
              <span className="text-[11px] text-muted-foreground/50 tabular-nums">
                {holidays?.length ?? 0} configured
              </span>
            </div>

            {isLoading ? (
              <div className="p-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…
              </div>
            ) : holidays?.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground/50">
                No holidays configured for {currentYear}.
              </div>
            ) : (
              <div>
                {Object.entries(grouped).map(([q, hs]) =>
                  hs && hs.length > 0 ? (
                    <div key={q}>
                      <div className="px-4 py-2 bg-background/30 border-b border-border">
                        <span className="text-[10px] font-semibold text-muted-foreground/50 tracking-widest uppercase">
                          {q}
                        </span>
                      </div>
                      <div className="divide-y divide-border">
                        {hs.map((holiday) => (
                          <div
                            key={holiday.id}
                            className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/20 transition-colors"
                            data-testid={`holiday-row-${holiday.id}`}
                          >
                            <div className="w-8 h-8 rounded-lg bg-yellow-950/30 border border-yellow-900/30 flex items-center justify-center shrink-0">
                              <Sun className="w-3.5 h-3.5 text-yellow-500/60" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-foreground leading-tight">{holiday.name}</div>
                              <div className="text-xs text-muted-foreground/50">
                                {format(parseISO(holiday.date), "EEEE, MMMM d")}
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10"
                              onClick={() => handleDelete(holiday.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null
                )}
              </div>
            )}
          </div>
        </div>

        {/* Add form */}
        <div className="w-full lg:w-[280px] shrink-0">
          <div className="rounded-xl border border-border bg-card overflow-hidden sticky top-16">
            <div className="px-4 py-3 border-b border-border">
              <span className="text-xs font-semibold text-foreground/80 tracking-wide uppercase">Add Holiday</span>
            </div>
            <form onSubmit={handleAdd} className="p-4 flex flex-col gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">Holiday name</label>
                <Input
                  placeholder="Independence Day"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="bg-background h-8 text-sm"
                  data-testid="input-holiday-name"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">Date</label>
                <Input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="bg-background h-8 text-sm"
                  data-testid="input-holiday-date"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={createHoliday.isPending || !newName || !newDate}
                className="w-full mt-1 gap-1.5"
                data-testid="button-add-holiday"
              >
                {createHoliday.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                Add Holiday
              </Button>
            </form>
          </div>
        </div>
      </div>
    </Layout>
  );
}
