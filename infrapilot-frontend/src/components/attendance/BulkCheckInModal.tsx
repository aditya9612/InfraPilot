import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import { projectService } from '../../services/projectService';
import { labourService, isInactiveLabour } from '../../services/labourService';
import toast from 'react-hot-toast';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    initialSelectedUserIds?: number[];
    initialProjectId?: number;
    alreadyCheckedInIds?: number[];
}

const BulkCheckInModal: React.FC<Props> = ({ isOpen, onClose, onSuccess, initialSelectedUserIds = [], initialProjectId = 0, alreadyCheckedInIds = [] }) => {
    const [projectId, setProjectId] = useState<number>(initialProjectId);
    const [userIds, setUserIds] = useState<number[]>(initialSelectedUserIds);
    const [remarks, setRemarks] = useState('');
    const [projects, setProjects] = useState<any[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (isOpen) {
            // Fetch projects
            projectService.getProjects(100, 0).then((data: any) => {
                setProjects(Array.isArray(data) ? data : (data.items || data.data || []));
            }).catch(() => { });

            // Filter out already checked in users from initial selection
            const validInitialSelection = initialSelectedUserIds.map(Number).filter(id => !alreadyCheckedInIds.map(Number).includes(id));
            setUserIds(validInitialSelection);
            setRemarks('');
            if (initialProjectId) {
                setProjectId(initialProjectId);
            }
        } else {
            setUserIds([]);
            setRemarks('');
        }
    }, [isOpen, initialSelectedUserIds, initialProjectId, alreadyCheckedInIds]);

    useEffect(() => {
        if (isOpen && projectId) {
            const targetPid = Number(projectId);
            let localProjMap: Record<string, any> = {};
            try {
                const rawMap = localStorage.getItem("infrapilot_labour_projects");
                if (rawMap) localProjMap = JSON.parse(rawMap);
            } catch {}

            const belongsToProject = (l: any): boolean => {
                if (Array.isArray(l.projects) && l.projects.length > 0) {
                    return l.projects.some((p: any) => Number(p.id || p.project_id) === targetPid);
                }
                if (l.project_id != null && Number(l.project_id) !== 0) {
                    return Number(l.project_id) === targetPid;
                }
                const mapped = localProjMap[l.id] || localProjMap[`name_${(l.labour_name || "").toLowerCase().trim()}`];
                if (mapped != null && Number(mapped) !== 0) {
                    return Number(mapped) === targetPid;
                }
                return true;
            };

            // Fetch labourers AND project members — keep labour_id and user_id strictly separated
            const fetchLabours = labourService.getLabours(targetPid, { limit: 100 }).then((res: any) => {
                if (Array.isArray(res)) return res;
                if (res && Array.isArray(res.items)) return res.items;
                if (res && Array.isArray(res.data)) return res.data;
                return [];
            }).catch(() => []);

            const fetchMembers = projectService.getProjectMembers(targetPid).then((res: any) => {
                const list = Array.isArray(res) ? res : (res?.items || res?.data || res?.members || []);
                return list.map((m: any) => {
                    const actualUserId = Number(m.user_id || m.user?.id || m.user?.user_id || m.id || 0);
                    return {
                        id: actualUserId,
                        user_id: actualUserId,
                        labour_name: m.labour_name || m.name || m.full_name || m.user?.full_name || m.user?.name || m.username || `User #${actualUserId}`,
                        skill_type: m.skill_type || m.role || m.designation || "Member",
                        status: m.status || "Active",
                        is_active: m.is_active ?? m.user?.is_active,
                        _isMemberOnly: true,
                    };
                });
            }).catch(() => []);

            Promise.all([fetchLabours, fetchMembers]).then(([labours, members]) => {
                const inactiveLabourIds = new Set<number>();
                const inactiveUserIds = new Set<number>();
                labours.forEach((l: any) => {
                    if (isInactiveLabour(l)) {
                        if (l.id != null) inactiveLabourIds.add(Number(l.id));
                        if (l.labour_id != null) inactiveLabourIds.add(Number(l.labour_id));
                        if (l.user_id != null) inactiveUserIds.add(Number(l.user_id));
                    }
                });
                members.forEach((m: any) => {
                    if (isInactiveLabour(m) && m.user_id) {
                        inactiveUserIds.add(Number(m.user_id));
                    }
                });

                // Build name/id lookups from members to enrich labour user_id when missing
                const memberUserByName = new Map<string, number>();
                members.forEach((m: any) => {
                    const nm = (m.labour_name || "").toLowerCase().trim();
                    if (nm && m.user_id > 0) memberUserByName.set(nm, Number(m.user_id));
                });

                const seenLabourIds = new Set<number>();
                const seenUserIds = new Set<number>();
                const merged: any[] = [];

                labours.forEach((u: any) => {
                    if (isInactiveLabour(u)) return;
                    if (!belongsToProject(u)) return;
                    const labId = Number(u.id || u.labour_id || 0);
                    const matchedMemberUid = memberUserByName.get((u.labour_name || "").toLowerCase().trim()) || 0;
                    const realUserId = Number(u.user_id || matchedMemberUid || 0);
                    if (labId && inactiveLabourIds.has(labId)) return;
                    if (realUserId && inactiveUserIds.has(realUserId)) return;
                    if (labId && !seenLabourIds.has(labId)) {
                        seenLabourIds.add(labId);
                        if (realUserId > 0) seenUserIds.add(realUserId);
                        merged.push({
                            ...u,
                            id: labId,
                            labour_id: labId,
                            _labourId: labId,
                            _userId: realUserId,
                        });
                    }
                });

                members.forEach((m: any) => {
                    if (isInactiveLabour(m)) return;
                    const roleStr = String(m.skill_type || "").toLowerCase();
                    if (roleStr && !roleStr.includes("labour") && !roleStr.includes("worker") && !roleStr.includes("mason") && !roleStr.includes("helper") && roleStr !== "member") {
                        return;
                    }
                    const realUserId = Number(m.user_id || 0);
                    if (!realUserId || inactiveUserIds.has(realUserId) || seenUserIds.has(realUserId)) return;
                    // Avoid key collision with an existing labour.id
                    if (!seenLabourIds.has(realUserId)) {
                        seenUserIds.add(realUserId);
                        merged.push({
                            ...m,
                            id: realUserId,
                            _labourId: 0,
                            _userId: realUserId,
                        });
                    }
                });

                setUsers(merged);
                setUserIds(prev => prev.filter(id => merged.some(m => Number(m.id) === Number(id))));
            });
        } else {
            setUsers([]);
        }
    }, [isOpen, projectId]);



    const handleSubmit = async () => {
        if (!projectId) {
            toast.error("Please select a project.");
            return;
        }
        const alreadySet = new Set(alreadyCheckedInIds.map(Number));
        const selectedEntries = users.filter(u => {
            const id = Number(u.id);
            return !isInactiveLabour(u) && !alreadySet.has(id) && userIds.includes(id);
        });
        if (selectedEntries.length === 0) {
            toast.error("Please select at least one user.");
            return;
        }

        const resolvedUserIds = Array.from(
            new Set(selectedEntries.map(u => Number(u._userId || 0)).filter(id => id > 0))
        );
        const resolvedLabourIds = Array.from(
            new Set(selectedEntries.map(u => Number(u._labourId || 0)).filter(id => id > 0))
        );

        setIsSubmitting(true);
        try {
            const payload: any = {
                project_id: projectId,
                remarks: remarks || "check-in"
            };
            if (resolvedUserIds.length > 0) {
                payload.user_ids = resolvedUserIds;
            }
            if (resolvedLabourIds.length > 0) {
                payload.labour_ids = resolvedLabourIds;
            }

            await labourService.bulkCheckIn(payload);
            toast.success("Successfully Checked In!");
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error("Bulk Check-In error:", error);
            const detail = error?.response?.data?.detail || error?.response?.data?.message || error?.message;
            toast.error(typeof detail === "string" ? detail : "Failed to check in. Please try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const inputCls = "w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20 font-inter";
    const labelCls = "block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1 font-inter";

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Bulk Check-In"
            maxWidth="max-w-xl"
            footer={
                <div className="flex items-center justify-end gap-3 px-6 pb-6 font-inter">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-6 py-2.5 bg-white text-slate-600 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all font-inter"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={isSubmitting}
                        className="px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-bold uppercase tracking-widest shadow-xl shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 font-inter"
                    >
                        {isSubmitting && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                        Submit
                    </button>
                </div>
            }
        >
            <div className="space-y-6 font-inter">
                <div>
                    <label className={labelCls}>Select Project <span className="text-rose-500">*</span></label>
                    <select
                        value={projectId}
                        onChange={(e) => setProjectId(Number(e.target.value))}
                        className={inputCls}
                    >
                        <option value={0}>-- Select a project --</option>
                        {projects.map(p => (
                            <option key={p.id} value={p.id}>{p.project_name || p.name}</option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className={labelCls}>Select Users <span className="text-rose-500">*</span></label>
                    <div className="border border-slate-200 rounded-xl overflow-y-auto h-48 bg-white shadow-inner">
                        {users.length > 0 ? (
                            users.map(u => {
                                const id = u.id || u.labour_id;
                                const isSelected = userIds.includes(Number(id));
                                const isAlreadyCheckedIn = alreadyCheckedInIds.includes(Number(id));
                                return (
                                    <label key={id} className={`flex items-center gap-3 p-3 transition-colors border-b border-slate-100 last:border-0 ${isAlreadyCheckedIn ? 'bg-slate-50 cursor-not-allowed opacity-60' : 'hover:bg-slate-50 cursor-pointer'}`}>
                                        <input
                                            type="checkbox"
                                            checked={isAlreadyCheckedIn ? true : isSelected}
                                            disabled={isAlreadyCheckedIn}
                                            onChange={(e) => {
                                                if (isAlreadyCheckedIn) return;
                                                if (e.target.checked) {
                                                    setUserIds(prev => [...prev, Number(id)]);
                                                } else {
                                                    setUserIds(prev => prev.filter(uId => uId !== Number(id)));
                                                }
                                            }}
                                            className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary/20 cursor-pointer"
                                        />
                                        <span className="text-sm font-medium text-slate-700 flex-1">
                                            {u.labour_name || u.name || `User #${id}`}
                                        </span>
                                        {isAlreadyCheckedIn && (
                                            <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest bg-emerald-50 px-2 py-1 rounded-full">Checked In</span>
                                        )}
                                    </label>
                                );
                            })
                        ) : (
                            <div className="p-6 text-center text-sm text-slate-400 font-medium">
                                {projectId ? "No users found for this project." : "Please select a project first."}
                            </div>
                        )}
                    </div>
                </div>

                <div>
                    <label className={labelCls}>Remarks</label>
                    <input
                        type="text"
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Enter remarks..."
                        className={inputCls}
                    />
                </div>
            </div>
        </Modal>
    );
};

export default BulkCheckInModal;
