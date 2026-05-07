import React from "react";
import { Layout } from "@/components/layout";
import { useQueryClient } from "@tanstack/react-query";
import { format, addMonths, subMonths, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, getDay, isFriday, isSaturday } from "date-fns";
import {
  useListAssignments,
  useGetTeamFairness,
  useListActivity,
  useGenerateSchedule,
  useListHolidays,
  useGetScheduleSummary,
  useListTeamMembers,
  useCreateAssignment,
  useDeleteAssignment,
  useCreateSwap,
  getListAssignmentsQueryKey,
  getGetTeamFairnessQueryKey,
  getListActivityQueryKey,
  getGetScheduleSummaryQueryKey,
  CreateAssignmentBodyDayType
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChevronLeft, ChevronRight, Loader2, ArrowRightLeft, Plus, Trash2, CalendarDays } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

export default function Dashboard() {
  const [currentDate, setCurrentDate] = React.useState(new Date());
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth() + 1; // API expects 1-12
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: assignments, isLoading: isLoadingAssignments } = useListAssignments({ year, month });
  const { data: fairnessScores, isLoading: isLoadingFairness } = useGetTeamFairness();
  const { data: activities, isLoading: isLoadingActivity } = useListActivity({ limit: 10 });
  const { data: holidays } = useListHolidays({ year });
  const { data: summary } = useGetScheduleSummary({ year, month });
  const { data: teamMembers } = useListTeamMembers();

  const generateSchedule = useGenerateSchedule();
  const createAssignment = useCreateAssignment();
  const deleteAssignment = useDeleteAssignment();
  const createSwap = useCreateSwap();

  const [selectedDate, setSelectedDate] = React.useState<Date | null>(null);
  const [isAssignDialogOpen, setIsAssignDialogOpen] = React.useState(false);
  const [assignMemberId, setAssignMemberId] = React.useState<string>("");

  const [selectedAssignment, setSelectedAssignment] = React.useState<any>(null);
  const [isSwapDialogOpen, setIsSwapDialogOpen] = React.useState(false);
  const [swapToMemberId, setSwapToMemberId] = React.useState<string>("");
  const [swapReason, setSwapReason] = React.useState("");

  const handleGenerate = () => {
    generateSchedule.mutate(
      { data: { year, month, overwrite: false } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListAssignmentsQueryKey({ year, month }) });
          queryClient.invalidateQueries({ queryKey: getGetTeamFairnessQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListActivityQueryKey({ limit: 10 }) });
          queryClient.invalidateQueries({ queryKey: getGetScheduleSummaryQueryKey({ year, month }) });
          toast({ title: "Schedule generated" });
        }
      }
    );
  };

  const daysInMonth = eachDayOfInterval({
    start: startOfMonth(currentDate),
    end: endOfMonth(currentDate),
  });

  const startDay = getDay(startOfMonth(currentDate));
  const paddingDays = startDay === 0 ? 6 : startDay - 1;

  const isHoliday = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return holidays?.some((h) => h.date.startsWith(dateStr));
  };

  const isDutyDay = (date: Date) => {
    return isFriday(date) || isSaturday(date) || isHoliday(date);
  };

  const getAssignment = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return assignments?.find((a) => a.date.startsWith(dateStr));
  };

  const handleDateClick = (date: Date, assignment: any) => {
    if (!isDutyDay(date)) return;
    if (assignment) {
      setSelectedAssignment(assignment);
      setIsSwapDialogOpen(true);
    } else {
      setSelectedDate(date);
      setIsAssignDialogOpen(true);
    }
  };

  const handleAssign = () => {
    if (!selectedDate || !assignMemberId) return;
    const dateStr = format(selectedDate, "yyyy-MM-dd");
    
    let dayType: CreateAssignmentBodyDayType = CreateAssignmentBodyDayType.friday;
    if (isSaturday(selectedDate)) dayType = CreateAssignmentBodyDayType.saturday;
    if (isHoliday(selectedDate)) dayType = CreateAssignmentBodyDayType.holiday;

    createAssignment.mutate(
      { data: { date: dateStr, memberId: Number(assignMemberId), dayType } },
      {
        onSuccess: () => {
          setIsAssignDialogOpen(false);
          setAssignMemberId("");
          queryClient.invalidateQueries({ queryKey: getListAssignmentsQueryKey({ year, month }) });
          queryClient.invalidateQueries({ queryKey: getGetTeamFairnessQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetScheduleSummaryQueryKey({ year, month }) });
          toast({ title: "Assignment created" });
        }
      }
    );
  };

  const handleSwap = () => {
    if (!selectedAssignment || !swapToMemberId) return;

    createSwap.mutate(
      { data: { assignmentId: selectedAssignment.id, toMemberId: Number(swapToMemberId), reason: swapReason } },
      {
        onSuccess: () => {
          setIsSwapDialogOpen(false);
          setSwapToMemberId("");
          setSwapReason("");
          queryClient.invalidateQueries({ queryKey: getListAssignmentsQueryKey({ year, month }) });
          queryClient.invalidateQueries({ queryKey: getGetTeamFairnessQueryKey() });
          toast({ title: "Swap created" });
        }
      }
    );
  };

  const handleDeleteAssignment = () => {
    if (!selectedAssignment) return;
    deleteAssignment.mutate(
      { id: selectedAssignment.id },
      {
        onSuccess: () => {
          setIsSwapDialogOpen(false);
          queryClient.invalidateQueries({ queryKey: getListAssignmentsQueryKey({ year, month }) });
          queryClient.invalidateQueries({ queryKey: getGetTeamFairnessQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetScheduleSummaryQueryKey({ year, month }) });
          toast({ title: "Assignment removed" });
        }
      }
    );
  };

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Schedule</h1>
        <Button 
          onClick={handleGenerate} 
          disabled={generateSchedule.isPending}
          className="bg-foreground text-background hover:bg-foreground/90"
          data-testid="button-generate-schedule"
        >
          {generateSchedule.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          Generate Schedule
        </Button>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Calendar Main Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <Card className="flex-1 flex flex-col overflow-hidden bg-card border-border">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h2 className="text-lg font-medium">{format(currentDate, "MMMM yyyy")}</h2>
              <div className="flex gap-1">
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentDate(subMonths(currentDate, 1))}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentDate(addMonths(currentDate, 1))}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
            
            <div className="grid grid-cols-7 gap-px bg-border flex-1">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <div key={day} className="bg-card p-2 text-xs font-medium text-muted-foreground text-center">
                  {day}
                </div>
              ))}
              
              {Array.from({ length: paddingDays }).map((_, i) => (
                <div key={`pad-${i}`} className="bg-card/50 p-2 min-h-[100px]" />
              ))}
              
              {daysInMonth.map((date) => {
                const dutyDay = isDutyDay(date);
                const assignment = getAssignment(date);
                const holiday = isHoliday(date);
                
                let cellBg = "bg-card";
                let hoverState = "";
                
                if (dutyDay) {
                  hoverState = "cursor-pointer hover:bg-secondary/80 ring-1 ring-transparent hover:ring-border transition-all";
                  if (isFriday(date)) cellBg = "bg-red-950/20";
                  if (isSaturday(date)) cellBg = "bg-blue-950/20";
                  if (holiday) cellBg = "bg-yellow-950/20";
                }

                return (
                  <div 
                    key={date.toISOString()} 
                    className={`${cellBg} p-2 min-h-[100px] border-t border-border flex flex-col gap-1 ${hoverState}`}
                    onClick={() => handleDateClick(date, assignment)}
                    data-testid={`calendar-cell-${format(date, "yyyy-MM-dd")}`}
                  >
                    <div className={`text-xs font-medium w-6 h-6 flex items-center justify-center rounded-full ${isSameDay(date, new Date()) ? "text-primary bg-primary/10" : "text-muted-foreground"}`}>
                      {format(date, "d")}
                    </div>
                    
                    {dutyDay && (
                      <div className="flex-1 flex flex-col justify-center">
                        {assignment ? (
                          <div className="text-xs bg-background/80 border border-border rounded p-1.5 flex flex-col gap-1 shadow-sm">
                            <span className="font-medium text-foreground truncate">{assignment.memberName}</span>
                            {assignment.isSwapped && (
                              <div className="flex items-center text-[10px] text-muted-foreground gap-1">
                                <ArrowRightLeft className="w-3 h-3 shrink-0" />
                                <span className="truncate">from {assignment.swapFromName}</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-xs text-muted-foreground/50 border border-dashed border-border rounded p-1.5 flex items-center justify-center italic h-[38px]">
                            <Plus className="w-3 h-3 mr-1 opacity-50" />
                            Unassigned
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="w-full lg:w-[350px] flex flex-col gap-6 shrink-0">
          {summary && (
            <Card className="bg-card border-border">
              <CardHeader className="pb-3 border-b border-border">
                <CardTitle className="text-sm font-medium flex items-center">
                  <CalendarDays className="w-4 h-4 mr-2 text-muted-foreground" />
                  Month Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 flex flex-col gap-3 text-sm">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Coverage</span>
                  <span className="font-medium">
                    {summary.assignedFridays + summary.assignedSaturdays + summary.assignedHolidays} / {summary.totalFridays + summary.totalSaturdays + summary.totalHolidays}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Swaps</span>
                  <span className="font-medium">{summary.totalSwaps}</span>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="bg-card border-border">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-medium">Fairness Scores</CardTitle>
            </CardHeader>
            <CardContent className="p-0 max-h-[300px] overflow-auto">
              {isLoadingFairness ? (
                <div className="p-4 text-center text-sm text-muted-foreground">Loading scores...</div>
              ) : (
                <div className="flex flex-col">
                  {fairnessScores?.map((score) => (
                    <div key={score.memberId} className="flex items-center justify-between p-3 border-b border-border last:border-0 text-sm hover:bg-secondary/30">
                      <span className="font-medium">{score.memberName}</span>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1" title="Fridays">
                          <div className="w-2 h-2 rounded-full bg-red-900/80" />
                          {score.fridayCount}
                        </div>
                        <div className="flex items-center gap-1" title="Saturdays">
                          <div className="w-2 h-2 rounded-full bg-blue-900/80" />
                          {score.saturdayCount}
                        </div>
                        <Badge variant="secondary" className="font-mono bg-background text-muted-foreground border-border">{score.burdenScore.toFixed(1)}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-card border-border flex-1">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-medium">Recent Activity</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-auto max-h-[400px]">
               {isLoadingActivity ? (
                <div className="p-4 text-center text-sm text-muted-foreground">Loading activity...</div>
              ) : (
                <div className="flex flex-col">
                  {activities?.map((activity) => (
                    <div key={activity.id} className="p-3 border-b border-border last:border-0 text-xs flex flex-col gap-1 hover:bg-secondary/30">
                      <span className="text-foreground leading-snug">{activity.description}</span>
                      <span className="text-muted-foreground opacity-80">{format(new Date(activity.createdAt), "MMM d, HH:mm")}</span>
                    </div>
                  ))}
                  {activities?.length === 0 && (
                    <div className="p-4 text-center text-muted-foreground text-sm">No recent activity</div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Assign Dialog */}
      <Dialog open={isAssignDialogOpen} onOpenChange={setIsAssignDialogOpen}>
        <DialogContent className="sm:max-w-[425px] border-border bg-card">
          <DialogHeader>
            <DialogTitle>Assign Duty</DialogTitle>
            <DialogDescription>
              Assign a team member to duty on {selectedDate ? format(selectedDate, "MMM d, yyyy") : ""}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Team Member</label>
              <Select value={assignMemberId} onValueChange={setAssignMemberId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select member" />
                </SelectTrigger>
                <SelectContent>
                  {teamMembers?.filter(m => m.active).map(member => (
                    <SelectItem key={member.id} value={member.id.toString()}>
                      {member.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAssignDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleAssign} disabled={!assignMemberId || createAssignment.isPending}>
              {createAssignment.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Swap/Manage Dialog */}
      <Dialog open={isSwapDialogOpen} onOpenChange={setIsSwapDialogOpen}>
        <DialogContent className="sm:max-w-[425px] border-border bg-card">
          <DialogHeader>
            <DialogTitle>Manage Assignment</DialogTitle>
            <DialogDescription>
              Duty on {selectedAssignment ? format(new Date(selectedAssignment.date), "MMM d, yyyy") : ""} is currently assigned to {selectedAssignment?.memberName}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Swap With</label>
              <Select value={swapToMemberId} onValueChange={setSwapToMemberId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select replacement member" />
                </SelectTrigger>
                <SelectContent>
                  {teamMembers?.filter(m => m.active && m.id !== selectedAssignment?.memberId).map(member => (
                    <SelectItem key={member.id} value={member.id.toString()}>
                      {member.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Reason (Optional)</label>
              <Input 
                placeholder="e.g. PTO" 
                value={swapReason} 
                onChange={(e) => setSwapReason(e.target.value)} 
              />
            </div>
          </div>
          <DialogFooter className="flex justify-between items-center sm:justify-between">
            <Button 
              variant="destructive" 
              onClick={handleDeleteAssignment}
              disabled={deleteAssignment.isPending}
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Remove
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setIsSwapDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleSwap} disabled={!swapToMemberId || createSwap.isPending}>
                {createSwap.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Swap
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}