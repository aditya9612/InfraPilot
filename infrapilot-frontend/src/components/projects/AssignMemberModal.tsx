import React, { useState, useEffect, useCallback } from "react";
import Modal from "../common/Modal";
import { userService } from "../../services/userService";
import { labourService, isInactiveLabour } from "../../services/labourService";
import { attendanceService } from "../../services/attendanceService";
import { projectService } from "../../services/projectService";
import { getISTDateString } from "../../utils/dateUtils";
import type { ProjectMember } from "../../types/project";
import toast from "react-hot-toast";

export const isClientRole = (item: any): boolean => {
  if (!item) return false;
  let str = "";
  if (typeof item === "string") str = item;
  else if (typeof item === "object") {
    str = item.role?.name || item.role_name || item.role || item.user_role || item.user?.role?.name || item.user?.role || "";
  }
  return typeof str === "string" && str.toLowerCase().trim() === "client";
};

const isInactiveUser = (u: any): boolean => {
  if (!u) return true;
  if (
    u.is_active === false ||
    u.is_active === 0 ||
    String(u.is_active).toLowerCase().trim() === "false"
  ) {
    return true;
  }
  const st = String(u.status || "").toLowerCase().trim();
  if (["inactive", "deactivated", "suspended", "disabled"].includes(st)) {
    return true;
  }
  return false;
};

interface CheckedInConflict {
  projectId: number;
  projectName: string;
}

interface AssignMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAssign: (members: ProjectMember[]) => void;
  existingMemberIds: number[];
  existingMembers?: ProjectMember[];
  project?: any;
  projectId?: number;
}

const AssignMemberModal: React.FC<AssignMemberModalProps> = ({
  isOpen,
  onClose,
  onAssign,
  existingMemberIds,
  existingMembers = [],
  project,
  projectId,
}) => {
  const targetProjectId = Number(projectId || project?.id || project?.project_id || 0);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [checkedInConflicts, setCheckedInConflicts] = useState<Record<number, CheckedInConflict>>({});
  const [isLoading, setIsLoading] = useState(false);

  const fetchUsers = useCallback(async () => {
    try {
      setIsLoading(true);
      const todayStr = getISTDateString();

      // Fetch all users (paginated in 100-item pages), all labours, projects, and today's attendance
      const fetchAllUsersPaginated = async (): Promise<any[]> => {
        const first = await userService.getAllUsers(100, 0);
        const firstItems = Array.isArray(first) ? first : (first?.items || first?.data || []);
        const combined = [...firstItems];
        let offset = 100;
        let current = firstItems;
        while (Array.isArray(current) && current.length === 100 && offset <= 400) {
          const nextRes = await userService.getAllUsers(100, offset).catch(() => []);
          const nextItems = Array.isArray(nextRes) ? nextRes : (nextRes?.items || nextRes?.data || []);
          if (!Array.isArray(nextItems) || nextItems.length === 0) break;
          combined.push(...nextItems);
          current = nextItems;
          offset += 100;
        }
        return combined;
      };

      const [usersList, laboursRes, projectsRes, adminAttRes] = await Promise.all([
        fetchAllUsersPaginated(),
        labourService.getLabours(undefined, { limit: 500 }).catch(() => ({ items: [] })),
        projectService.getProjects(100, 0).catch(() => []),
        attendanceService.getAllAttendance({ date: todayStr, limit: 100 }).catch(() => ({ items: [] })),
      ]);

      const rawLabours = Array.isArray(laboursRes) ? laboursRes : (laboursRes?.items || (laboursRes as any)?.data || []);
      const rawProjects = Array.isArray(projectsRes) ? projectsRes : ((projectsRes as any)?.items || (projectsRes as any)?.data || []);

      const projectNameMap = new Map<number, string>();
      rawProjects.forEach((p: any) => {
        const pid = Number(p.id || p.project_id || 0);
        if (pid > 0) projectNameMap.set(pid, p.project_name || p.name || `Project #${pid}`);
      });

      const inactiveLabourUserIds = new Set<number>();
      const inactiveLabourNames = new Set<string>();
      const labourProjectByUid = new Map<number, { projectId: number; projectName: string }>();
      const labourUidByLabourId = new Map<number, number>();
      const labourUidByName = new Map<string, number>();

      rawLabours.forEach((l: any) => {
        const uid = Number(l.user_id || 0);
        const lid = Number(l.id || l.labour_id || 0);
        const normName = String(l.labour_name || l.name || l.full_name || "").toLowerCase().trim();
        if (uid > 0 && lid > 0) labourUidByLabourId.set(lid, uid);
        if (uid > 0 && normName) labourUidByName.set(normName, uid);

        if (isInactiveLabour(l)) {
          if (uid > 0) inactiveLabourUserIds.add(uid);
          if (normName) inactiveLabourNames.add(normName);
        }

        const labProjId = Number(
          l.project_id ||
          (Array.isArray(l.projects) && l.projects.length > 0 ? (l.projects[0]?.id || l.projects[0]?.project_id) : 0) ||
          0
        );
        if (uid > 0 && labProjId > 0) {
          labourProjectByUid.set(uid, {
            projectId: labProjId,
            projectName: l.project_name || projectNameMap.get(labProjId) || `Project #${labProjId}`,
          });
        }
      });

      // Also check attendance/list for all projects to ensure self check-ins & proxy check-ins are detected
      const otherProjectIds = rawProjects
        .map((p: any) => Number(p.id || p.project_id || 0))
        .filter((pid: number) => pid > 0 && pid !== targetProjectId);

      const projectAttResults = await Promise.all([
        attendanceService.getListAttendance({ page: 1, page_size: 100 }).catch(() => ({ data: [] })),
        ...otherProjectIds.map((pid: number) =>
          attendanceService.getListAttendance({ project_id: pid, page: 1, page_size: 100 })
            .then((res) => ({ pid, records: res?.data || res?.items || [] }))
            .catch(() => ({ pid, records: [] }))
        ),
      ]);

      const conflictMap: Record<number, CheckedInConflict> = {};
      const recordActiveCheckIn = (rec: any, fallbackProjectId?: number) => {
        if (!rec) return;
        const rawDate = String(rec.attendance_date || rec.in_time || rec.check_in_time || "").split("T")[0].split(" ")[0];
        if (rawDate && rawDate !== todayStr) return;

        const hasIn = Boolean(
          (rec.in_time && rec.in_time !== "--:--") ||
          (rec.check_in_time && rec.check_in_time !== "--:--") ||
          rec.is_checked_in === true
        );
        const hasOut = Boolean(
          (rec.out_time && rec.out_time !== "--:--") ||
          (rec.check_out_time && rec.check_out_time !== "--:--")
        );
        if (!hasIn || hasOut) return;

        let uid = Number(rec.user_id || 0);
        if (!uid && rec.labour_id) {
          uid = labourUidByLabourId.get(Number(rec.labour_id)) || 0;
        }
        if (!uid) {
          const recName = String(rec.full_name || rec.labour_name || rec.name || "").toLowerCase().trim();
          if (recName) {
            uid = labourUidByName.get(recName) || Number(usersList.find((u: any) => String(u.full_name || u.name || "").toLowerCase().trim() === recName)?.user_id || 0);
          }
        }
        if (!uid) return;

        const assignedInfo = labourProjectByUid.get(uid);
        const recProjId = Number(rec.project_id || fallbackProjectId || assignedInfo?.projectId || 0);
        if (recProjId > 0 && targetProjectId > 0 && recProjId !== targetProjectId) {
          conflictMap[uid] = {
            projectId: recProjId,
            projectName: rec.project_name || projectNameMap.get(recProjId) || assignedInfo?.projectName || `Project #${recProjId}`,
          };
        } else if (!recProjId && assignedInfo && targetProjectId > 0 && assignedInfo.projectId !== targetProjectId) {
          conflictMap[uid] = {
            projectId: assignedInfo.projectId,
            projectName: assignedInfo.projectName,
          };
        }
      };

      const adminAttItems = Array.isArray((adminAttRes as any)?.items) ? (adminAttRes as any).items : [];
      adminAttItems.forEach((r: any) => recordActiveCheckIn(r));

      const globalAttRes = projectAttResults[0] as any;
      const globalAttItems = Array.isArray(globalAttRes) ? globalAttRes : (globalAttRes?.data || globalAttRes?.items || []);
      globalAttItems.forEach((r: any) => recordActiveCheckIn(r));

      projectAttResults.slice(1).forEach((entry: any) => {
        const recs = Array.isArray(entry?.records) ? entry.records : [];
        recs.forEach((r: any) => recordActiveCheckIn(r, entry.pid));
      });

      // Strictly keep ONLY active users (and exclude users whose linked labour record is Inactive)
      const activeUsersOnly = usersList.filter((u: any) => {
        if (isInactiveUser(u)) return false;
        const uid = Number(u.user_id || u.id || 0);
        const uname = String(u.full_name || u.name || "").toLowerCase().trim();
        if (uid > 0 && inactiveLabourUserIds.has(uid)) return false;
        if (uname && inactiveLabourNames.has(uname) && String(u.role || "").toLowerCase() === "labour") {
          return false;
        }
        return true;
      });

      setCheckedInConflicts(conflictMap);
      setAllUsers(activeUsersOnly);
    } catch (error) {
      console.error("Failed to fetch available users:", error);
      toast.error("Failed to load user list");
    } finally {
      setIsLoading(false);
    }
  }, [targetProjectId]);

  const [reassignmentWarning, setReassignmentWarning] = useState<string | null>(null);

  const handleCancel = () => {
    setSelectedUserIds([]);
    setSearchTerm("");
    setReassignmentWarning(null);
    onClose();
  };

  useEffect(() => {
    if (isOpen) {
      setSelectedUserIds([]);
      setSearchTerm("");
      setReassignmentWarning(null);
      fetchUsers();
    } else {
      setSelectedUserIds([]);
      setSearchTerm("");
      setReassignmentWarning(null);
    }
  }, [isOpen, fetchUsers]);

  const availableUsers = allUsers.filter(
    (user) =>
      !existingMemberIds.includes(user.user_id) &&
      ((user.full_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(user.role?.name || user.role_name || user.role || "").toLowerCase().includes(searchTerm.toLowerCase())),
  );

  const hasExistingClient = Boolean(project?.client_id && Number(project.client_id) > 0) || existingMembers.some((m) => isClientRole(m));

  const selectedClientUser = allUsers.find((u) => selectedUserIds.includes(u.user_id) && isClientRole(u));

  const toggleUserSelection = (userId: number) => {
    const userToToggle = allUsers.find((u) => u.user_id === userId);
    const isClient = isClientRole(userToToggle);
    const conflict = checkedInConflicts[userId];

    if (!selectedUserIds.includes(userId)) {
      if (conflict) {
        const msg = `${userToToggle?.full_name || "This labourer"} is currently checked in on "${conflict.projectName}". Checkout must be completed before reassigning to another project.`;
        setReassignmentWarning(msg);
        toast.error(msg);
        return;
      }
      if (isClient) {
        if (hasExistingClient) {
          toast.error("A client is already assigned to this project. A project can only have one client.");
          return;
        }
        if (selectedClientUser) {
          toast.error("Only one Client can be assigned to a project.");
          return;
        }
      }
      setReassignmentWarning(null);
      setSelectedUserIds((prev) => [...prev, userId]);
    } else {
      setSelectedUserIds((prev) => prev.filter((id) => id !== userId));
    }
  };

  const handleAssignClick = () => {
    const membersToAssign: ProjectMember[] = allUsers.filter((u) =>
      selectedUserIds.includes(u.user_id),
    ).map((u) => ({
      user_id: u.user_id,
      full_name: u.full_name,
      email: u.email,
      role: u.role,
    }));

    const blockedMember = membersToAssign.find((m) => checkedInConflicts[m.user_id]);
    if (blockedMember) {
      const conflict = checkedInConflicts[blockedMember.user_id];
      const msg = `${blockedMember.full_name} is currently checked in on "${conflict.projectName}". Checkout must be completed before reassigning.`;
      setReassignmentWarning(msg);
      toast.error(msg);
      return;
    }

    const clientCount = membersToAssign.filter((m) => isClientRole(m)).length;
    if (hasExistingClient && clientCount > 0) {
      toast.error("A client is already assigned to this project. A project can only have one client.");
      return;
    }
    if (clientCount > 1) {
      toast.error("Only one Client can be assigned to a project.");
      return;
    }

    onAssign(membersToAssign);
    onClose();
    setSelectedUserIds([]);
  };

  const selectableUsers = availableUsers.filter((u) => !checkedInConflicts[u.user_id]);

  const toggleSelectAll = () => {
    if (selectedUserIds.length > 0) {
      setSelectedUserIds([]);
    } else {
      let clientIncluded = false;
      const idsToSelect: number[] = [];
      for (const u of selectableUsers) {
        const isClient = isClientRole(u);
        if (isClient) {
          if (hasExistingClient) continue;
          if (clientIncluded) continue;
          clientIncluded = true;
        }
        idsToSelect.push(u.user_id);
      }
      setSelectedUserIds(idsToSelect);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleCancel}
      title="Assign Team Members"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </span>
            <input
              type="text"
              placeholder="Search by name or role..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-inter"
            />
          </div>
          <button
            onClick={toggleSelectAll}
            className="text-[10px] font-black uppercase tracking-widest text-primary hover:text-blue-700 transition-colors whitespace-nowrap"
          >
            {selectedUserIds.length > 0 && selectedUserIds.length >= selectableUsers.length && selectableUsers.length > 0
              ? "Deselect All"
              : "Select All"}
          </button>
        </div>

        {reassignmentWarning && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-start gap-2">
            <span className="text-amber-600 font-bold shrink-0">⚠</span>
            <span>{reassignmentWarning}</span>
          </div>
        )}

        <div className="max-h-[300px] overflow-y-auto pr-2 custom-scrollbar space-y-2">
          {isLoading ? (
             <div className="flex flex-col items-center justify-center py-10 gap-3">
               <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
               <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Loading Users...</p>
             </div>
          ) : availableUsers.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-2xl mb-2">👤</p>
              <p className="text-sm font-medium text-slate-400 font-inter">
                No available users found
              </p>
            </div>
          ) : (
            availableUsers.map((user) => {
              const isSelected = selectedUserIds.includes(user.user_id);
              const isClient = isClientRole(user);
              const checkInConflict = checkedInConflicts[user.user_id];
              const isCheckInBlocked = Boolean(checkInConflict);
              const isClientBlocked = isClient && (hasExistingClient || (Boolean(selectedClientUser) && selectedClientUser?.user_id !== user.user_id));
              const isRowDisabled = isCheckInBlocked || (isClientBlocked && !isSelected);

              return (
                <div
                  key={user.user_id}
                  onClick={() => {
                    if (isCheckInBlocked) {
                      const msg = `${user.full_name} is currently checked in on "${checkInConflict.projectName}". Please complete checkout before reassigning to another project.`;
                      setReassignmentWarning(msg);
                      toast.error(msg);
                      return;
                    }
                    if (isClientBlocked && !isSelected) {
                      toast.error(hasExistingClient ? "A client is already assigned to this project. A project can only have one client." : "Only one Client can be assigned to a project.");
                      return;
                    }
                    toggleUserSelection(user.user_id);
                  }}
                  className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                    isRowDisabled
                      ? isCheckInBlocked
                        ? "bg-amber-50/40 border-amber-200/80 opacity-80 cursor-not-allowed"
                        : "bg-slate-50/50 border-slate-100 opacity-60 cursor-not-allowed"
                      : "cursor-pointer group " + (isSelected ? "bg-primary/5 border-primary/30" : "bg-slate-50 border-slate-100 hover:border-slate-200")
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-all ${
                      isSelected ? "bg-primary border-primary" : isRowDisabled ? "bg-slate-100 border-slate-300" : "bg-white border-slate-200"
                    }`}>
                      {isSelected && (
                        <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-700 font-inter">
                        {user.full_name}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider font-inter">
                          {user.role}
                        </span>
                        {isCheckInBlocked && (
                          <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">
                            Checked In ({checkInConflict.projectName}) — Checkout Required
                          </span>
                        )}
                        {isClient && hasExistingClient && (
                          <span className="text-[9px] font-bold text-rose-500 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                            Client Already Assigned
                          </span>
                        )}
                        {isClient && !hasExistingClient && selectedClientUser && selectedClientUser.user_id !== user.user_id && (
                          <span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                            1 Client Limit
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            {selectedUserIds.length} Selected
          </p>
          <div className="flex gap-2">
            <button
              onClick={handleCancel}
              className="px-4 py-2 text-sm font-bold text-slate-500 hover:text-slate-700 transition-colors font-inter"
            >
              Cancel
            </button>
            <button
              onClick={handleAssignClick}
              disabled={selectedUserIds.length === 0}
              className="px-6 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
            >
              Assign Selected
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default AssignMemberModal;
