
import { formatDateBySettings } from "../../../../utils/dateUtils";
import type { Project, ProjectStatus } from "../../../../types/project";
import Pagination from "../../../../components/common/Pagination";

// ==================== Constants ====================

const PROGRESS_PER_PAGE = 6;

// ==================== Props Interface ====================

interface ProjectProgressProps {
    projects: Project[];
    totalProjects: number;
    isLoading: boolean;
    currentPage: number;
    onPageChange: (page: number) => void;
    onViewProject: (id: number) => void;
}

// ==================== Status Styles ====================

const progressFill: Record<ProjectStatus, string> = {
    Planned: "bg-slate-300",
    Ongoing: "bg-success",
    Delayed: "bg-red-500",
    Completed: "bg-primary",
    "On Hold": "bg-warning",
    "On Track": "bg-emerald-500",
};

const statusDot: Record<ProjectStatus, string> = {
    Planned: "bg-slate-400",
    Ongoing: "bg-success",
    Delayed: "bg-red-500",
    Completed: "bg-primary",
    "On Hold": "bg-warning",
    "On Track": "bg-emerald-500",
};

// ==================== Helper Functions ====================

const formatProgress = (
    value: number | string | undefined | null
): string => {
    if (value === undefined || value === null) return "0";

    const numericValue = Number(value);

    if (isNaN(numericValue)) return "0";

    return parseFloat(numericValue.toFixed(2)).toString();
};

// ==================== Project Progress Component ====================

const ProjectProgress = ({
    projects,
    totalProjects,
    isLoading,
    currentPage,
    onPageChange,
    onViewProject,
}: ProjectProgressProps) => {

    // ==================== Pagination ====================

    const progressItems = projects.slice(
        currentPage * PROGRESS_PER_PAGE,
        (currentPage + 1) * PROGRESS_PER_PAGE
    );

    // ==================== Render ====================

    return (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">

            {/* Section Header */}
            <div className="flex items-center justify-between mb-6">
                <h2 className="font-bold text-slate-800">
                    Project Progress
                </h2>

                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    {projects.length} of {totalProjects} Projects
                </span>
            </div>

            {/* Loading State */}
            {isLoading ? (
                <div className="flex flex-col items-center justify-center py-12 text-slate-400 italic text-sm">
                    <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin mb-3" />
                    Loading project progress...
                </div>

            ) : projects.length === 0 ? (

                // Empty State
                <div className="text-center py-8">
                    <p className="text-3xl mb-2">🏗️</p>

                    <p className="font-bold text-slate-500 text-sm">
                        No projects found
                    </p>
                </div>

            ) : (

                // Project Progress List
                <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                        {progressItems.map((project) => {
                            const progress = Number(
                                project.completion_percentage ?? 0
                            );

                            return (
                                <button
                                    key={project.id}
                                    type="button"
                                    onClick={() => onViewProject(project.id)}
                                    className="group cursor-pointer text-left w-full bg-slate-50/50 rounded-xl p-4 hover:bg-slate-50 transition-all border border-slate-50 hover:border-primary/20 hover:shadow-md"
                                >

                                    {/* Project Name and Progress Percentage */}
                                    <div className="flex justify-between items-start mb-1">
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-slate-700 group-hover:text-primary transition-colors truncate max-w-[150px]">
                                                {project.project_name}
                                            </p>
                                        </div>

                                        <span className="text-[10px] font-bold text-slate-400">
                                            {formatProgress(project.completion_percentage)}%
                                        </span>
                                    </div>

                                    {/* Progress Bar */}
                                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-3 mb-2">
                                        <div
                                            className={`h-full ${
                                                progressFill[project.status] || "bg-slate-300"
                                            } transition-all duration-1000`}
                                            style={{
                                                width: `${progress}%`,
                                            }}
                                        />
                                    </div>

                                    {/* Project Status and Start Date */}
                                    <div className="flex items-center justify-between">

                                        {/* Status Indicator */}
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`w-1.5 h-1.5 rounded-full ${
                                                    statusDot[project.status] || "bg-slate-400"
                                                }`}
                                            />

                                            <span className="text-[9px] font-bold text-slate-400 uppercase translate-y-px">
                                                {project.status}
                                            </span>
                                        </div>

                                        {/* Start Date */}
                                        <span className="text-[9px] font-bold text-slate-500">
                                            {formatDateBySettings(project.start_date)}
                                        </span>

                                    </div>
                                </button>
                            );
                        })}

                    </div>

                    {/* Pagination */}
                    <div className="mt-6 -mx-6 -mb-6">
                        <Pagination
                            currentPage={currentPage}
                            totalItems={projects.length}
                            pageSize={PROGRESS_PER_PAGE}
                            onPageChange={onPageChange}
                            label="Projects"
                        />
                    </div>
                </>
            )}

        </div>
    );
};

export default ProjectProgress;
