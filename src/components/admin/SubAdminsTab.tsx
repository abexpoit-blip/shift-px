import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Users,
  ShieldCheck,
  UserPlus,
  ArrowRight,
  RefreshCw,
  Search,
  CheckCircle2,
  Trash2,
  Loader2,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  adminListSubAdmins,
  adminSetSubAdminRole,
  adminAssignUserToSubAdmin,
} from "@/lib/subadmin.functions";
import { adminListUsers } from "@/lib/admin.functions";

export function SubAdminsTab() {
  const queryClient = useQueryClient();
  const listSubAdminsFn = useServerFn(adminListSubAdmins);
  const setSubAdminRoleFn = useServerFn(adminSetSubAdminRole);
  const assignUserFn = useServerFn(adminAssignUserToSubAdmin);
  const listAllUsersFn = useServerFn(adminListUsers);

  const [search, setSearch] = useState("");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedUserToPromote, setSelectedUserToPromote] = useState("");
  const [selectedUserToAssign, setSelectedUserToAssign] = useState("");
  const [selectedSubAdminTarget, setSelectedSubAdminTarget] = useState("");

  const { data: subAdmins, isLoading, refetch } = useQuery({
    queryKey: ["adminSubAdminsList"],
    queryFn: () => listSubAdminsFn(),
  });

  const { data: allUsers } = useQuery({
    queryKey: ["adminAllUsersQuickList"],
    queryFn: () => listAllUsersFn(),
  });

  const promoteMutation = useMutation({
    mutationFn: (vars: { targetUserId: string; enable: boolean }) =>
      setSubAdminRoleFn({ data: vars }),
    onSuccess: () => {
      toast.success("Sub-admin role updated successfully!");
      setAddModalOpen(false);
      setSelectedUserToPromote("");
      refetch();
    },
    onError: (err: any) => toast.error(err.message),
  });

  const assignMutation = useMutation({
    mutationFn: (vars: { targetUserId: string; subAdminId: string | null }) =>
      assignUserFn({ data: vars }),
    onSuccess: () => {
      toast.success("User successfully assigned to sub-admin!");
      setAssignModalOpen(false);
      setSelectedUserToAssign("");
      setSelectedSubAdminTarget("");
      refetch();
    },
    onError: (err: any) => toast.error(err.message),
  });

  const filtered = (subAdmins || []).filter((s: any) =>
    s.email?.toLowerCase().includes(search.toLowerCase()) ||
    s.fullName?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-500" />
            Sub-Admin & Reseller Management
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage sub-administrators, delegate user management, and enforce strict zero-leak isolation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            className="rounded-xl border-border h-9"
          >
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setAssignModalOpen(true)}
            className="rounded-xl border-indigo-500/30 text-indigo-700 dark:text-indigo-300 h-9"
          >
            <Users className="h-4 w-4 mr-1" /> Assign User
          </Button>
          <Button
            size="sm"
            onClick={() => setAddModalOpen(true)}
            className="rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold h-9"
          >
            <UserPlus className="h-4 w-4 mr-1" /> Add Sub-Admin
          </Button>
        </div>
      </div>

      {/* Sub-Admin Performance Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
          <div className="text-xs font-medium text-muted-foreground">Total Sub-Admins</div>
          <div className="text-2xl font-black mt-1 text-foreground font-mono">
            {(subAdmins || []).length}
          </div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
          <div className="text-xs font-medium text-muted-foreground">Assigned Members</div>
          <div className="text-2xl font-black mt-1 text-indigo-500 font-mono">
            {(subAdmins || []).reduce((s: number, sa: any) => s + (sa.assignedUsersCount || 0), 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
          <div className="text-xs font-medium text-muted-foreground">Upgraded Members (Premium)</div>
          <div className="text-2xl font-black mt-1 text-emerald-500 font-mono">
            {(subAdmins || []).reduce((s: number, sa: any) => s + (sa.upgradedMembersCount || 0), 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
          <div className="text-xs font-medium text-muted-foreground">Coupons Created / Used</div>
          <div className="text-2xl font-black mt-1 text-purple-500 font-mono">
            {(subAdmins || []).reduce((s: number, sa: any) => s + (sa.couponsCreatedCount || 0), 0)} / {(subAdmins || []).reduce((s: number, sa: any) => s + (sa.couponsRedeemedCount || 0), 0)}
          </div>
        </div>
      </div>

      {/* Sub-Admins Table */}
      <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search sub-admin email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 rounded-xl text-xs"
            />
          </div>
          <div className="text-xs text-muted-foreground font-mono">
            Total Sub-Admins: <span className="font-bold text-foreground">{subAdmins?.length ?? 0}</span>
          </div>
        </div>

        {isLoading ? (
          <div className="flex py-12 justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 text-xs text-muted-foreground">
            No sub-admins found. Click "Add Sub-Admin" to grant sub-admin permissions to a user.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/50 uppercase text-[10px] font-bold text-muted-foreground">
                  <th className="py-2.5 px-3">Sub-Admin</th>
                  <th className="py-2.5 px-3">Members (Total / Upgraded)</th>
                  <th className="py-2.5 px-3">Coupons (Created / Used)</th>
                  <th className="py-2.5 px-3">Member Clicks</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Last Login</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {filtered.map((sa: any) => (
                  <tr key={sa.id} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3 px-3">
                      <div className="font-bold text-foreground text-sm">{sa.email}</div>
                      {sa.fullName && <div className="text-muted-foreground text-[11px]">{sa.fullName}</div>}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-lg border border-indigo-500/20">
                          <Users className="h-3 w-3" /> {sa.assignedUsersCount} total
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-lg border border-emerald-500/20">
                          {sa.upgradedMembersCount || 0} upgraded
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono">
                      <span className="font-bold text-purple-500">{sa.couponsCreatedCount || 0}</span> created ·{" "}
                      <span className="font-bold text-amber-500">{sa.couponsRedeemedCount || 0}</span> used
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-foreground">
                      {(sa.assignedTotalClicks || 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          sa.isBanned
                            ? "bg-red-500/15 text-red-600 border border-red-500/20"
                            : "bg-emerald-500/15 text-emerald-600 border border-emerald-500/20"
                        }`}
                      >
                        {sa.isBanned ? "Banned" : "Active"}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-muted-foreground">
                      {sa.lastLoginAt ? new Date(sa.lastLoginAt).toLocaleDateString() : "Never"}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (confirm(`Revoke sub-admin role from ${sa.email}?`)) {
                            promoteMutation.mutate({ targetUserId: sa.id, enable: false });
                          }
                        }}
                        className="text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20 text-xs h-7 px-2"
                      >
                        Revoke Role
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: Promote User to Sub-Admin */}
      <Dialog open={addModalOpen} onOpenChange={setAddModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-indigo-500" />
              Promote User to Sub-Admin
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-xs text-muted-foreground">
              Select an existing user to grant Sub-Admin privileges. Sub-admins can view their assigned users, create promo coupons, and generate shortlinks via API. They will have ZERO access to system revenue or the 5% platform redirect.
            </p>
            <div>
              <Label className="text-xs">Select User</Label>
              <select
                value={selectedUserToPromote}
                onChange={(e) => setSelectedUserToPromote(e.target.value)}
                className="mt-1.5 w-full h-10 px-3 rounded-xl border border-input bg-background text-xs"
              >
                <option value="">-- Choose User --</option>
                {(allUsers || []).map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.email} ({u.plan_slug || "free"})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setAddModalOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!selectedUserToPromote) {
                    toast.error("Please select a user");
                    return;
                  }
                  promoteMutation.mutate({ targetUserId: selectedUserToPromote, enable: true });
                }}
                disabled={promoteMutation.isPending}
                className="bg-indigo-600 text-white font-semibold"
              >
                {promoteMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />}
                Grant Sub-Admin Role
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL: Assign User to Sub-Admin */}
      <Dialog open={assignModalOpen} onOpenChange={setAssignModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-500" />
              Assign User to Sub-Admin
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label className="text-xs">Select User</Label>
              <select
                value={selectedUserToAssign}
                onChange={(e) => setSelectedUserToAssign(e.target.value)}
                className="mt-1.5 w-full h-10 px-3 rounded-xl border border-input bg-background text-xs"
              >
                <option value="">-- Choose User --</option>
                {(allUsers || []).map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.email}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label className="text-xs">Assign Under Sub-Admin</Label>
              <select
                value={selectedSubAdminTarget}
                onChange={(e) => setSelectedSubAdminTarget(e.target.value)}
                className="mt-1.5 w-full h-10 px-3 rounded-xl border border-input bg-background text-xs"
              >
                <option value="">-- Choose Sub-Admin (or Unassign) --</option>
                {(subAdmins || []).map((sa: any) => (
                  <option key={sa.id} value={sa.id}>
                    {sa.email} ({sa.assignedUsersCount} users)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setAssignModalOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  if (!selectedUserToAssign) {
                    toast.error("Please select a user");
                    return;
                  }
                  assignMutation.mutate({
                    targetUserId: selectedUserToAssign,
                    subAdminId: selectedSubAdminTarget || null,
                  });
                }}
                disabled={assignMutation.isPending}
                className="bg-indigo-600 text-white font-semibold"
              >
                {assignMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />}
                Confirm Assignment
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
