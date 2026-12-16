import { useState, useEffect, useRef } from "react";
import { Paperclip, Trash2 } from "lucide-react";
import Modal from "../common/Modal";
import { CustomSelect } from "../common/CustomDropdown";
import toast from "react-hot-toast";
import { projectService } from "../../services/projectService";
import { filterActiveAssignees, getMergedProjectLabours } from "../../services/labourService";

interface TaskRequestModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: any) => Promise<void>;
    projectMembers: any[];
    editingRequest?: any | null;
    isLoading?: boolean;
    projectId?: number;
    assignedProjects?: any[];
}

const TaskRequestModal = ({
    isOpen,
    onClose,
    onSubmit,
    editingRequest,
    isLoading = false,
    projectId,
    assignedProjects = [],
}: TaskRequestModalProps) => {
    const [formData, setFormData] = useState({
        title: "",
        category: "",
        priority: "",
        status: "PENDING",
        description: "",
        attachment_url: "",
        attachment_file: null as File | null,
        assigned_to: "",
        assigned_project: "",
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);
    const [projectMembersForSelectedProject, setProjectMembersForSelectedProject] = useState<any[]>([]);
    const [loadingMembers, setLoadingMembers] = useState(false);
    const attachmentInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (editingRequest) {
            setFormData({
                title: editingRequest.title || "",
                category: editingRequest.category || "",
                priority: editingRequest.priority || "",
                status: editingRequest.status || "PENDING",
                description: editingRequest.description || "",
                attachment_url: editingRequest.attachment_url || "",
                attachment_file: null,
                assigned_to: editingRequest.assigned_to ? String(editingRequest.assigned_to) : "",
                assigned_project: editingRequest.assigned_project ? String(editingRequest.assigned_project) : (projectId ? String(projectId) : ""),
            });
            setErrors({});
        } else {
            setFormData({
                title: "",
                category: "",
                priority: "",
                status: "PENDING",
                description: "",
                attachment_url: "",
                attachment_file: null,
                assigned_to: "",
                assigned_project: projectId ? String(projectId) : "",
            });
            setErrors({});
            if (attachmentInputRef.current) attachmentInputRef.current.value = "";
        }
    }, [editingRequest, isOpen, projectId]);

    // Fetch members when assigned project changes
    useEffect(() => {
        if (formData.assigned_project) {
            const fetchMembers = async () => {
                setLoadingMembers(true);
                try {
                    const [members, { mergedLabours }] = await Promise.all([
                        projectService.getProjectMembers(Number(formData.assigned_project)),
                        getMergedProjectLabours(Number(formData.assigned_project))
                    ]);
                    const membersList = Array.isArray(members) ? members : (members?.items || members?.data || []);
                    setProjectMembersForSelectedProject(filterActiveAssignees(membersList, mergedLabours));
                    // Reset assigned_to when project changes
                    setFormData(prev => ({ ...prev, assigned_to: "" }));
                } catch (error) {
                    console.error("Failed to fetch project members:", error);
                    setProjectMembersForSelectedProject([]);
                    toast.error("Failed to load project members");
                } finally {
                    setLoadingMembers(false);
                }
            };
            fetchMembers();
        } else {
            setProjectMembersForSelectedProject([]);
        }
    }, [formData.assigned_project]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        if (value && errors[name]) {
            setErrors(prev => ({ ...prev, [name]: "" }));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const hasProject = Boolean(formData.assigned_project || projectId);
        const newErrors: Record<string, string> = {};

        if (!hasProject) {
            newErrors.assigned_project = "Assigned Project is required";
        }
        if (!formData.title?.trim()) {
            newErrors.title = "Title is required";
        }
        if (!formData.category?.trim()) {
            newErrors.category = "Category is required";
        }
        if (!formData.priority) {
            newErrors.priority = "Priority is required";
        }

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            const totalRequired = 4;
            if (Object.keys(newErrors).length === totalRequired) {
                toast.error("Please fill in all required fields.");
            }
            return;
        }

        setErrors({});
        setSubmitting(true);
        try {
            const targetProjectId = formData.assigned_project ? Number(formData.assigned_project) : projectId;
            const submitData = {
                ...formData,
                assigned_to: formData.assigned_to ? Number(formData.assigned_to) : null,
                assigned_project: targetProjectId,
                project_id: targetProjectId,
            };
            await onSubmit(submitData);
            setFormData({
                title: "",
                category: "",
                priority: "",
                status: "PENDING",
                description: "",
                attachment_url: "",
                attachment_file: null,
                assigned_to: "",
                assigned_project: "",
            });
            onClose();
        } finally {
            setSubmitting(false);
        }
    };

    const hasSelectedProject = Boolean(formData.assigned_project || projectId);

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={editingRequest ? "Edit Task Request" : "Create Task Request"}
            maxWidth="max-w-3xl"
            footer={
                <>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="task-request-form"
                        disabled={submitting || isLoading || !hasSelectedProject}
                        className="px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {submitting ? "Saving..." : editingRequest ? "Update" : "Create"}
                    </button>
                </>
            }
        >
            <form id="task-request-form" onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-bold text-slate-800 mb-2">
                        Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                        required
                        type="text"
                        name="title"
                        value={formData.title}
                        onChange={handleChange}
                        placeholder="Enter task request title"
                        className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-2 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all"
                    />
                </div>

                <div>
                    <label className="block text-sm font-bold text-slate-800 mb-2">Category <span className="text-rose-500">*</span></label>
                    <input
                        required
                        type="text"
                        name="category"
                        value={formData.category}
                        onChange={handleChange}
                        placeholder="e.g. Documentation, Testing, Design"
                        className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-2 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all"
                    />
                </div>

                <div>
                    <label className="block text-sm font-bold text-slate-800 mb-2">Description</label>
                    <textarea
                        name="description"
                        value={formData.description}
                        onChange={handleChange}
                        placeholder="Enter task description"
                        rows={3}
                        className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-2 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all resize-none"
                    />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-bold text-slate-800 mb-2">Priority <span className="text-rose-500">*</span></label>
                        <select
                            required
                            name="priority"
                            value={formData.priority}
                            onChange={handleChange}
                            className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-2 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all cursor-pointer"
                        >
                            <option value="" disabled>Select Priority</option>
                            <option value="LOW">Low</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="HIGH">High</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-bold text-slate-800 mb-2">Status</label>
                        <select
                            name="status"
                            value={formData.status}
                            onChange={handleChange}
                            className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-2 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all cursor-pointer"
                        >
                            <option value="PENDING">Pending</option>
                            <option value="APPROVED">Approved</option>
                            <option value="REJECTED">Rejected</option>
                        </select>
                    </div>

                    <div className="col-span-2">
                        <label className="block text-sm font-bold text-slate-800 mb-2">
                            Assigned Project <span className="text-rose-500">*</span>
                        </label>
                        <select
                            required
                            name="assigned_project"
                            value={formData.assigned_project}
                            onChange={(e) => {
                                handleChange(e);
                                if (e.target.value) {
                                    setErrors(prev => ({ ...prev, assigned_project: "" }));
                                }
                            }}
                            className={`w-full px-4 py-2.5 bg-white border ${errors.assigned_project ? 'border-rose-400 ring-2 ring-rose-100 focus:border-rose-500' : 'border-slate-200 focus:ring-primary/20 focus:border-primary'} focus:ring-2 rounded-xl text-sm outline-none transition-all cursor-pointer`}
                        >
                            <option value="">Select Project</option>
                            {assignedProjects.map(p => (
                                <option key={p.id || p.project_id} value={p.id || p.project_id}>
                                    {p.name || p.project_name}
                                </option>
                            ))}
                        </select>
                        {errors.assigned_project && (
                            <p className="mt-1 text-xs text-rose-500 font-semibold">{errors.assigned_project}</p>
                        )}
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-bold text-slate-800 mb-2">Assign To</label>
                    <CustomSelect
                        value={formData.assigned_to ? String(formData.assigned_to) : ""}
                        onChange={(val) =>
                            setFormData(prev => ({
                                ...prev,
                                assigned_to: val ? String(val) : "",
                            }))
                        }
                        disabled={!formData.assigned_project || loadingMembers}
                        placeholder={
                            loadingMembers
                                ? "Loading members..."
                                : !formData.assigned_project
                                    ? "Select a project first"
                                    : "Select Team Member"
                        }
                        options={[
                            { id: "", label: "Select Team Member" },
                            ...projectMembersForSelectedProject.map(m => ({
                                id: String(m.user_id),
                                label: `${m.full_name} (${m.role})`,
                            })),
                        ]}
                        searchable={false}
                        placement="top"
                        maxHeight="max-h-48"
                        portal
                        triggerClassName="!h-[42px] !py-0 !px-4 !text-sm !font-medium !rounded-xl !bg-white !border-slate-200"
                    />
                </div>

                <div>
                    <label className="block text-sm font-bold text-slate-800 mb-2">Attachment</label>
                    <input
                        ref={attachmentInputRef}
                        type="file"
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                                setFormData(prev => ({ ...prev, attachment_file: file as any }));
                            }
                        }}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm outline-none transition-all file:mr-4 file:py-1.5 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer"
                    />
                    {formData.attachment_file && (
                        <div className="mt-2 flex items-center justify-between gap-3 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                            <div className="flex items-center gap-2 min-w-0">
                                <Paperclip className="w-3.5 h-3.5 text-primary shrink-0" />
                                <span className="text-xs font-semibold text-slate-700 truncate">{formData.attachment_file.name}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setFormData(prev => ({ ...prev, attachment_file: null }));
                                    if (attachmentInputRef.current) attachmentInputRef.current.value = "";
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold transition-colors shrink-0"
                                title="Remove attachment"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remove
                            </button>
                        </div>
                    )}
                </div>
            </form>
        </Modal>
    );
};

export default TaskRequestModal;
