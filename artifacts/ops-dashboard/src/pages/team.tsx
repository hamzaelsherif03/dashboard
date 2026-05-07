import React from "react";
import { Layout } from "@/components/layout";
import { 
  useListTeamMembers, 
  useCreateTeamMember, 
  useDeleteTeamMember,
  useUpdateTeamMember,
  getListTeamMembersQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { Loader2, Plus, Trash2, CheckCircle2, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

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
          toast({ title: "Team member added" });
        },
        onError: (err) => {
          toast({ title: "Failed to add member", variant: "destructive" });
        }
      }
    );
  };

  const handleDelete = (id: number) => {
    deleteTeamMember.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() });
          toast({ title: "Team member removed" });
        }
      }
    );
  };
  
  const toggleActive = (id: number, currentStatus: boolean) => {
    updateTeamMember.mutate(
      { id, data: { active: !currentStatus } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() });
        }
      }
    )
  }

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Team Management</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-2 bg-card border-border">
          <CardHeader className="border-b border-border">
            <CardTitle className="text-base font-medium">Team Members</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-8 text-center text-muted-foreground flex items-center justify-center">
                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Loading team...
              </div>
            ) : (
              <div className="divide-y divide-border">
                {teamMembers?.map((member) => (
                  <div key={member.id} className="flex items-center justify-between p-4 hover:bg-secondary/50 transition-colors">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-foreground">{member.name}</span>
                        {member.active ? (
                          <CheckCircle2 className="w-3 h-3 text-green-500" />
                        ) : (
                          <XCircle className="w-3 h-3 text-muted-foreground" />
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground">{member.email}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="text-xs h-7"
                        onClick={() => toggleActive(member.id, member.active)}
                      >
                        {member.active ? "Deactivate" : "Activate"}
                      </Button>
                      <Button 
                        variant="outline" 
                        size="icon" 
                        className="h-7 w-7 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                        onClick={() => handleDelete(member.id)}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                ))}
                {teamMembers?.length === 0 && (
                  <div className="p-8 text-center text-muted-foreground text-sm">
                    No team members found. Add one below.
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div>
          <Card className="bg-card border-border sticky top-20">
            <CardHeader className="border-b border-border">
              <CardTitle className="text-base font-medium">Add Member</CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <form onSubmit={handleAdd} className="flex flex-col gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-foreground">Name</label>
                  <Input 
                    placeholder="Jane Doe" 
                    value={newName} 
                    onChange={(e) => setNewName(e.target.value)} 
                    className="bg-background"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-foreground">Email</label>
                  <Input 
                    type="email" 
                    placeholder="jane@example.com" 
                    value={newEmail} 
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="bg-background"
                  />
                </div>
                <Button 
                  type="submit" 
                  disabled={createTeamMember.isPending || !newName || !newEmail}
                  className="w-full mt-2"
                >
                  {createTeamMember.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                  Add Member
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}