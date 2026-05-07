import React from "react";
import { Layout } from "@/components/layout";
import {
  useListTeamMembers,
  useCreateTeamMember,
  useDeleteTeamMember,
  useUpdateTeamMember,
  getListTeamMembersQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Plus, Trash2, UserCheck, UserX } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getMemberColor, getInitials } from "@/lib/member-colors";

export default function Team() {
  const { data: teamMembers, isLoading } = useListTeamMembers();
  const createTeamMember = useCreateTeamMember();
  const deleteTeamMember = useDeleteTeamMember();
  const updateTeamMember = useUpdateTeamMember();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [newName, setNewName] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newEmail) return;
    createTeamMember.mutate(
      { data: { name: newName, email: newEmail } },
      {
        onSuccess: () => {
          setNewName("");
          setNewEmail("");
          queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() });
          toast({ title: "Member added" });
        },
        onError: () => toast({ title: "Failed to add member", variant: "destructive" }),
      }
    );
  };

  const handleDelete = (id: number) => {
    deleteTeamMember.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() });
          toast({ title: "Member removed" });
        },
      }
    );
  };

  const toggleActive = (id: number, current: boolean) => {
    updateTeamMember.mutate(
      { id, data: { active: !current } },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() }) }
    );
  };

  const active = teamMembers?.filter((m) => m.active) ?? [];
  const inactive = teamMembers?.filter((m) => !m.active) ?? [];

  return (
    <Layout>
      <div className="mb-5">
        <h1 className="text-xl font-semibold tracking-tight">Team</h1>
        <p className="text-xs text-muted-foreground mt-0.5">Manage who is eligible for duty scheduling.</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-5">
        {/* Member list */}
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          {/* Active */}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground/80 tracking-wide uppercase">Active</span>
              <span className="text-[11px] text-muted-foreground/50 tabular-nums">{active.length} members</span>
            </div>
            {isLoading ? (
              <div className="p-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading team…
              </div>
            ) : active.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground/50">
                No active members. Add one to get started.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {active.map((member) => {
                  const color = getMemberColor(member.id);
                  return (
                    <div
                      key={member.id}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/20 transition-colors"
                      data-testid={`member-row-${member.id}`}
                    >
                      {/* Avatar */}
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
                        style={{ background: color.bg, color: color.text, border: `1px solid ${color.border}` }}
                      >
                        {getInitials(member.name)}
                      </div>
                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-foreground leading-tight">{member.name}</div>
                        <div className="text-xs text-muted-foreground/60 truncate">{member.email}</div>
                      </div>
                      {/* Color swatch */}
                      <div
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: color.dot }}
                        title="Member color"
                      />
                      {/* Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-muted-foreground hover:text-foreground px-2"
                          onClick={() => toggleActive(member.id, member.active)}
                        >
                          <UserX className="w-3 h-3 mr-1" />
                          Deactivate
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleDelete(member.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Inactive */}
          {inactive.length > 0 && (
            <div className="rounded-xl border border-border bg-card overflow-hidden opacity-60">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground/60 tracking-wide uppercase">Inactive</span>
                <span className="text-[11px] text-muted-foreground/40 tabular-nums">{inactive.length}</span>
              </div>
              <div className="divide-y divide-border">
                {inactive.map((member) => {
                  const color = getMemberColor(member.id);
                  return (
                    <div
                      key={member.id}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/10 transition-colors"
                    >
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 grayscale opacity-50"
                        style={{ background: color.bg, color: color.text, border: `1px solid ${color.border}` }}
                      >
                        {getInitials(member.name)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-foreground/60 leading-tight">{member.name}</div>
                        <div className="text-xs text-muted-foreground/40 truncate">{member.email}</div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-muted-foreground hover:text-foreground px-2"
                        onClick={() => toggleActive(member.id, member.active)}
                      >
                        <UserCheck className="w-3 h-3 mr-1" />
                        Activate
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Add member form */}
        <div className="w-full lg:w-[280px] shrink-0">
          <div className="rounded-xl border border-border bg-card overflow-hidden sticky top-16">
            <div className="px-4 py-3 border-b border-border">
              <span className="text-xs font-semibold text-foreground/80 tracking-wide uppercase">Add Member</span>
            </div>
            <form onSubmit={handleAdd} className="p-4 flex flex-col gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">Full name</label>
                <Input
                  placeholder="Jane Doe"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="bg-background h-8 text-sm"
                  data-testid="input-member-name"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">Email</label>
                <Input
                  type="email"
                  placeholder="jane@example.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="bg-background h-8 text-sm"
                  data-testid="input-member-email"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={createTeamMember.isPending || !newName || !newEmail}
                className="w-full mt-1 gap-1.5"
                data-testid="button-add-member"
              >
                {createTeamMember.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                Add Member
              </Button>
            </form>
          </div>
        </div>
      </div>
    </Layout>
  );
}
