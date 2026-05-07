import React from "react";
import { Layout } from "@/components/layout";
import {
  useListHolidays,
  useCreateHoliday,
  useDeleteHoliday,
  getListHolidaysQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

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
        onError: () => {
          toast({ title: "Failed to add holiday", variant: "destructive" });
        }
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
        }
      }
    );
  };

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-2 bg-card border-border">
          <CardHeader className="border-b border-border flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base font-medium">Holidays ({currentYear})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-8 text-center text-muted-foreground flex items-center justify-center">
                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Loading holidays...
              </div>
            ) : (
              <div className="divide-y divide-border">
                {holidays?.map((holiday) => (
                  <div key={holiday.id} className="flex items-center justify-between p-4 hover:bg-secondary/50 transition-colors">
                    <div className="flex flex-col">
                      <span className="font-medium text-sm text-foreground">{holiday.name}</span>
                      <span className="text-xs text-muted-foreground">{format(new Date(holiday.date), "MMMM d, yyyy")}</span>
                    </div>
                    <Button 
                      variant="outline" 
                      size="icon" 
                      className="h-7 w-7 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                      onClick={() => handleDelete(holiday.id)}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                ))}
                {holidays?.length === 0 && (
                  <div className="p-8 text-center text-muted-foreground text-sm">
                    No holidays configured for {currentYear}.
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div>
          <Card className="bg-card border-border sticky top-20">
            <CardHeader className="border-b border-border">
              <CardTitle className="text-base font-medium">Add Holiday</CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <form onSubmit={handleAdd} className="flex flex-col gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-foreground">Name</label>
                  <Input 
                    placeholder="New Year's Day" 
                    value={newName} 
                    onChange={(e) => setNewName(e.target.value)} 
                    className="bg-background"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-foreground">Date</label>
                  <Input 
                    type="date" 
                    value={newDate} 
                    onChange={(e) => setNewDate(e.target.value)}
                    className="bg-background"
                  />
                </div>
                <Button 
                  type="submit" 
                  disabled={createHoliday.isPending || !newName || !newDate}
                  className="w-full mt-2"
                >
                  {createHoliday.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                  Add Holiday
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}