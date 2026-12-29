/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useMemo, useState } from "react";

import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import actions from "../../../redux/features/projects/project.actions";
import { selectTaskRequests } from "../../../redux/features/projects/project.selectors";

import MilestoneTimeline from "../../../components/projects/MilestoneTimeline";
import TaskListView from "../../../components/projects/TaskListView";
import TaskRequestListView from "../../../components/projects/TaskRequestListView";
import TaskRequestModal from "../../../components/projects/TaskRequestModal";
import CreateTaskModal from "../../../components/projects/CreateTaskModal";
import EditTaskModal from "../../../components/projects/EditTaskModal";
import TaskDetailsModal from "../../../components/projects/TaskDetailsModal";
import PassTaskModal from "../../../components/projects/PassTaskModal";
import ConfirmModal from "../../../components/common/ConfirmModal";

const STATUSES = ["Planned", "In Progress", "Completed", "Cancelled"];

const BUTTON =
    "px-4 py-2 bg-primary text-white rounded-xl text-xs font-bold hover:bg-blue-600 transition-all";

type ViewType = "Milestones" | "Tasks" | "Task Requests";

type ModalType = "create" | "edit" | "view" | "pass" | "request";

interface Props {
    view: ViewType;
    project: any;
    projectId: number;
    milestones: any[];
    tasks: any[];
    members: any[];
    run: (
        request: () => Promise<unknown>,
        success: string
    ) => Promise<boolean>;
}

interface ModalState {
    type: ModalType;
    item?: any;
}

interface DeleteState {
    type: "task" | "request" | "milestone";
    id: number;
}

const normalizeList = (data: any): any[] => {
    if (Array.isArray(data)) return data;

    return (
        data?.items ||
        data?.data ||
        data?.logs ||
        []
    );
};

const Cards = ({
    list,
    statuses,
}: {
    list: any[];
    statuses: string[];
}) => (
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {["Total", ...statuses].map((label) => {
            const count =
                label === "Total"
                    ? list.length
                    : list.filter(
                        (item) =>
                            item.status?.toLowerCase() ===
                            label.toLowerCase()
                    ).length;

            return (
                <div
                    key={label}
                    className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm"
                >
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                        {label}
                    </p>

                    <p className="text-2xl font-black text-slate-800">
                        {count}
                    </p>
                </div>
            );
        })}
    </div>
);

const ProjectProgressList = ({
    view,
    project,
    projectId,
    milestones,
    tasks,
    members,
    run,
}: Props) => {
    const dispatch = useAppDispatch();

    // Redux: Task Requests
    const requestData = useAppSelector(selectTaskRequests);
    const requests = useMemo(
        () => normalizeList(requestData),
        [requestData]
    );

    // Local UI states
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("All");

    const [modal, setModal] = useState<ModalState | null>(null);

    const [toDelete, setToDelete] =
        useState<DeleteState | null>(null);

    const [isLoadingTaskRequests, setIsLoadingTaskRequests] =
        useState(false);

    const close = () => setModal(null);

    // --------------------------------------------------
    // TASK REQUESTS: FETCH
    // --------------------------------------------------

    const reloadRequests = async () => {
        await dispatch(
            actions.getTaskRequestsAction({
                project_id: projectId,
                limit: 100,
                page_size: 100,
            })
        ).unwrap();
    };

    useEffect(() => {
        if (view !== "Task Requests" || !projectId) return;

        let active = true;

        const loadRequests = async () => {
            setIsLoadingTaskRequests(true);

            try {
                await dispatch(
                    actions.getTaskRequestsAction({
                        project_id: projectId,
                        limit: 100,
                        page_size: 100,
                    })
                ).unwrap();
            } catch (error) {
                console.error(
                    "Failed to load task requests:",
                    error
                );
            } finally {
                if (active) {
                    setIsLoadingTaskRequests(false);
                }
            }
        };

        loadRequests();

        return () => {
            active = false;
        };
    }, [view, projectId, dispatch]);

    // --------------------------------------------------
    // TASK SEARCH AND FILTER
    // --------------------------------------------------

    const filteredTasks = useMemo(() => {
        const query = search.toLowerCase().trim();

        return tasks.filter((task) => {
            const matchesSearch =
                !query ||
                task.title?.toLowerCase().includes(query) ||
                task.description?.toLowerCase().includes(query);

            const matchesStatus =
                status === "All" ||
                task.status?.toLowerCase() === status.toLowerCase();

            return matchesSearch && matchesStatus;
        });
    }, [tasks, search, status]);

    // --------------------------------------------------
    // MILESTONE HANDLERS
    // --------------------------------------------------

    const createMilestone = async (milestoneData: any) => {
        const success = await run(
            () =>
                dispatch(
                    actions.createMilestoneAction({
                        projectId,
                        milestoneData,
                    })
                ).unwrap(),
            "Milestone created successfully"
        );

        if (!success) {
            throw new Error("Failed to create milestone");
        }
    };

    const editMilestone = async (updatedData: any) => {
        const { milestone_id, ...milestoneData } = updatedData;

        const success = await run(
            () =>
                dispatch(
                    actions.updateMilestoneAction({
                        projectId,
                        milestoneId: Number(milestone_id),
                        milestoneData,
                    })
                ).unwrap(),
            "Milestone updated successfully"
        );

        if (!success) {
            throw new Error("Failed to update milestone");
        }
    };

    // --------------------------------------------------
    // TASK HANDLERS
    // --------------------------------------------------

    const createTask = async (taskData: any) => {
        const success = await run(
            () =>
                dispatch(
                    actions.createTaskAction({
                        projectId,
                        taskData,
                    })
                ).unwrap(),
            "Task created successfully"
        );

        if (!success) {
            throw new Error("Failed to create task");
        }

        close();
    };

    const updateTask = async (input: any) => {
        const isForm = input instanceof FormData;

        const taskId = Number(
            isForm
                ? input.get("task_id")
                : input.task_id || input.id
        );

        if (!taskId) {
            throw new Error("Invalid task ID");
        }

        // Read percentage before preparing the payload.
        const percentage = isForm
            ? input.get("percentage")
            : input.percentage;

        let taskData: any;

        if (isForm) {
            taskData = new FormData();

            input.forEach((value, key) => {
                if (key !== "task_id" && key !== "project_id") {
                    taskData.append(key, value);
                }
            });
        } else {
            const {
                task_id,
                project_id,
                id,
                ...rest
            } = input;

            taskData = rest;
        }

        const success = await run(async () => {
            await dispatch(
                actions.updateTaskAction({
                    projectId,
                    taskId,
                    taskData,
                })
            ).unwrap();

            if (percentage !== undefined && percentage !== null) {
                const value = Number(percentage);

                await dispatch(
                    actions.updateTaskProgressAction({
                        projectId,
                        taskId,
                        progressData: {
                            task_id: taskId,
                            percentage: value,
                            completion_percentage: value,
                            remarks: "Updated via edit modal",
                            created_at: new Date().toISOString(),
                        },
                    })
                ).unwrap();
            }
        }, "Task updated successfully");

        if (!success) {
            throw new Error("Failed to update task");
        }

        close();
    };

    const updateProgress = async (
    percentage: number,
    remarks: string
) => {
    const taskId = Number(modal?.item?.id);

    if (!taskId) {
        throw new Error("Invalid task ID");
    }

    const success = await run(
        () =>
            dispatch(
                actions.updateTaskProgressAction({
                    projectId,
                    taskId,
                    progressData: {
                        percentage,
                        remarks,
                        created_at: new Date().toISOString(),
                    },
                })
            ).unwrap(),
        "Progress updated successfully"
    );

    if (!success) {
        throw new Error("Failed to update task progress");
    }
};

    const changeStatus = async (
        taskId: number,
        newStatus: string
    ) => {
        await run(
            () =>
                dispatch(
                    actions.updateTaskStatusAction({
                        projectId,
                        taskId,
                        status: newStatus,
                    })
                ).unwrap(),
            "Task status updated successfully"
        );
    };

    const passTask = async (passData: {
        new_user_id: number;
        remark: string;
    }) => {
        const taskId = Number(modal?.item?.id);

        if (!taskId) {
            throw new Error("Invalid task ID");
        }

        const success = await run(
            () =>
                dispatch(
                    actions.passTaskAction({
                        projectId,
                        taskId,
                        passData,
                    })
                ).unwrap(),
            "Task passed successfully"
        );

        if (!success) {
            throw new Error("Failed to pass task");
        }

        close();
    };

    // --------------------------------------------------
    // TASK REQUEST HANDLERS
    // --------------------------------------------------

    const saveRequest = async (payload: any) => {
        const item = modal?.item;

        const success = await run(
            () =>
                item
                    ? dispatch(
                        actions.updateTaskRequestAction({
                            arg1: item.id,
                            arg2: payload,
                        })
                    ).unwrap()
                    : dispatch(
                        actions.createTaskRequestAction({
                            projectId,
                            requestData: payload,
                        })
                    ).unwrap(),
            item
                ? "Task request updated successfully"
                : "Task request created successfully"
        );

        if (success) {
            try {
                await reloadRequests();
            } catch (error) {
                console.error("Failed to refresh task requests:", error);
            }

            close();
        } else {
            throw new Error(
                item
                    ? "Failed to update task request"
                    : "Failed to create task request"
            );
        }
    };

    // --------------------------------------------------
    // DELETE HANDLERS
    // --------------------------------------------------

    const confirmDelete = async () => {
        if (!toDelete) return;

        const { type, id } = toDelete;

        const success = await run(
            () => {
                if (type === "task") {
                    return dispatch(
                        actions.deleteTaskAction({
                            projectId,
                            taskId: id,
                        })
                    ).unwrap();
                }

                if (type === "request") {
                    return dispatch(
                        actions.deleteTaskRequestAction({
                            arg1: id,
                        })
                    ).unwrap();
                }

                return dispatch(
                    actions.deleteMilestoneAction({
                        projectId,
                        milestoneId: id,
                    })
                ).unwrap();
            },
            type === "task"
                ? "Task deleted successfully"
                : type === "request"
                    ? "Task request deleted successfully"
                    : "Milestone deleted successfully"
        );

        if (success && type === "request") {
            try {
                await reloadRequests();
            } catch (error) {
                console.error("Failed to refresh task requests:", error);
            }
        }

        if (success) {
            setToDelete(null);
        }
    };

    // --------------------------------------------------
    // COMMON HELPERS
    // --------------------------------------------------

    const getItemId = (item: any): number => {
        return Number(
            typeof item === "object" && item !== null
                ? item.id
                : item
        );
    };

    // --------------------------------------------------
    // RENDER
    // --------------------------------------------------

    return (
        <div className="space-y-6">

            {/* ==========================================
                MILESTONES
            ========================================== */}

            {view === "Milestones" && (
                <>
                    <Cards
                        list={milestones}
                        statuses={[
                            "Planned",
                            "In Progress",
                            "Completed",
                            "Delayed",
                        ]}
                    />

                    <MilestoneTimeline
                        milestones={milestones}
                        projectId={projectId}
                        tasks={tasks}
                        members={members}
                        onCreateMilestone={createMilestone}
                        onEditMilestone={editMilestone}
                        onDeleteMilestone={(id: number) =>
                            setToDelete({
                                type: "milestone",
                                id: getItemId(id),
                            })
                        }
                    />
                </>
            )}

            {/* ==========================================
                TASKS
            ========================================== */}

            {view === "Tasks" && (
                <>
                    <Cards
                        list={tasks}
                        statuses={STATUSES}
                    />

                    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">

                        {/* Task Header */}

                        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">

                            <h3 className="font-bold text-slate-800">
                                Activity Management
                            </h3>

                            <div className="flex flex-wrap gap-3">

                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) =>
                                        setSearch(e.target.value)
                                    }
                                    placeholder="Search activities..."
                                    className="px-4 py-2 bg-slate-50 rounded-xl text-xs border border-slate-200 outline-none focus:ring-2 focus:ring-primary/20"
                                />

                                <select
                                    value={status}
                                    onChange={(e) =>
                                        setStatus(e.target.value)
                                    }
                                    className="px-4 py-2 bg-slate-50 rounded-xl text-xs border border-slate-200 outline-none"
                                >
                                    <option value="All">
                                        All Statuses
                                    </option>

                                    {STATUSES.map((item) => (
                                        <option
                                            key={item}
                                            value={item}
                                        >
                                            {item}
                                        </option>
                                    ))}
                                </select>

                                <button
                                    onClick={() =>
                                        setModal({ type: "create" })
                                    }
                                    className={BUTTON}
                                >
                                    + New Task
                                </button>

                            </div>
                        </div>

                        {/* Task List */}

                        <TaskListView
                            tasks={filteredTasks}
                            members={members}
                            projectName={project?.project_name || ""}
                            onEdit={(task: any) =>
                                setModal({
                                    type: "edit",
                                    item: task,
                                })
                            }
                            onDelete={(task: any) =>
                                setToDelete({
                                    type: "task",
                                    id: getItemId(task),
                                })
                            }
                            onView={(task: any) =>
                                setModal({
                                    type: "view",
                                    item: task,
                                })
                            }
                            onStatusChange={changeStatus}
                            onPassDelegate={(task: any) =>
                                setModal({
                                    type: "pass",
                                    item: task,
                                })
                            }
                        />

                    </div>
                </>
            )}

            {/* ==========================================
                TASK REQUESTS
            ========================================== */}

            {view === "Task Requests" && (
                <>

                    <div className="flex flex-wrap items-center justify-between gap-3">

                        <div>
                            <h3 className="text-lg font-bold text-slate-800">
                                Task Requests
                            </h3>

                            <p className="text-xs text-slate-500 mt-1">
                                Manage project task requests.
                            </p>
                        </div>

                        <button
                            onClick={() =>
                                setModal({ type: "request" })
                            }
                            className={BUTTON}
                        >
                            + New Request
                        </button>

                    </div>

                    <TaskRequestListView
                        taskRequests={requests}
                        isLoading={isLoadingTaskRequests}
                        onEdit={(request: any) =>
                            setModal({
                                type: "request",
                                item: request,
                            })
                        }
                        onDelete={(request: any) =>
                            setToDelete({
                                type: "request",
                                id: getItemId(request),
                            })
                        }
                        members={members}
                    />

                </>
            )}

            {/* ==========================================
                CREATE TASK MODAL
            ========================================== */}

            <CreateTaskModal
                isOpen={modal?.type === "create"}
                onClose={close}
                projectId={projectId}
                members={members}
                onSubmit={createTask}
            />

            {/* ==========================================
                EDIT TASK MODAL
            ========================================== */}

            <EditTaskModal
                isOpen={modal?.type === "edit"}
                onClose={close}
                task={
                    modal?.type === "edit"
                        ? modal.item
                        : null
                }
                members={members}
                onSubmit={updateTask}
            />

            {/* ==========================================
                TASK DETAILS MODAL
            ========================================== */}

            {modal?.type === "view" && (
                <TaskDetailsModal
                    task={modal.item}
                    onClose={close}
                    onUpdateProgress={updateProgress}
                />
            )}

            {/* ==========================================
                PASS TASK MODAL
            ========================================== */}

            <PassTaskModal
                isOpen={modal?.type === "pass"}
                onClose={close}
                task={
                    modal?.type === "pass"
                        ? modal.item
                        : null
                }
                members={members}
                onSubmit={passTask}
            />

            {/* ==========================================
                TASK REQUEST MODAL
            ========================================== */}

            <TaskRequestModal
                isOpen={modal?.type === "request"}
                onClose={close}
                onSubmit={saveRequest}
                projectMembers={members}
                editingRequest={
                    modal?.type === "request"
                        ? modal.item
                        : null
                }
                isLoading={isLoadingTaskRequests}
                projectId={projectId}
                assignedProjects={project ? [project] : []}
            />

            {/* ==========================================
                DELETE CONFIRMATION MODAL
            ========================================== */}

            <ConfirmModal
                isOpen={!!toDelete}
                onClose={() => setToDelete(null)}
                onConfirm={confirmDelete}
                title={
                    toDelete?.type === "task"
                        ? "Delete Task"
                        : toDelete?.type === "request"
                            ? "Delete Task Request"
                            : "Delete Milestone"
                }
                message={
                    toDelete?.type === "task"
                        ? "Are you sure you want to delete this task? This action cannot be undone."
                        : toDelete?.type === "request"
                            ? "Are you sure you want to delete this task request? This action cannot be undone."
                            : "Are you sure you want to delete this milestone? This action cannot be undone."
                }
                confirmText="Delete"
                type="danger"
            />

        </div>
    );
};

export default ProjectProgressList;
