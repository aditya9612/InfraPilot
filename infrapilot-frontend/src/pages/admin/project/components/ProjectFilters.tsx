
import SortDropdown from "../../../../components/common/SortDropdown";
import type { ProjectStatus } from "../../../../types/project";

// ==================== Props Interface ====================

interface ProjectFiltersProps {
    search: string;
    filterStatus: "All" | ProjectStatus;
    sortOrder: "latest" | "oldest";
    stats: {
        total: number;
        ongoing: number;
        completed: number;
        onhold: number;
        delayed: number;
        planned: number;
    };
    onSearchChange: (value: string) => void;
    onFilterStatusChange: (value: "All" | ProjectStatus) => void;
    onSortOrderChange: (value: "latest" | "oldest") => void;
}

// ==================== Project Filters Component ====================

const ProjectFilters = ({
    search,
    filterStatus,
    sortOrder,
    stats,
    onSearchChange,
    onFilterStatusChange,
    onSortOrderChange,
}: ProjectFiltersProps) => {

    // ==================== Filter Options ====================

    const filters: {
        label: "All" | ProjectStatus;
        count: number;
    }[] = [
        { label: "All", count: stats.total },
        { label: "Ongoing", count: stats.ongoing },
        { label: "Planned", count: stats.planned },
        { label: "Delayed", count: stats.delayed },
        { label: "Completed", count: stats.completed },
        { label: "On Hold", count: stats.onhold },
    ];

    // ==================== Render ====================

    return (
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">

            <div className="flex flex-wrap gap-3 items-center">

                {/* Search Input */}
                <div className="flex items-center gap-2 bg-slate-50 rounded-lg px-3 py-2 flex-1 min-w-[200px]">
                    <svg
                        className="w-3.5 h-3.5 text-slate-400"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <circle
                            cx="11"
                            cy="11"
                            r="8"
                            strokeWidth="2"
                        />
                        <path
                            strokeLinecap="round"
                            strokeWidth="2"
                            d="M21 21l-4.35-4.35"
                        />
                    </svg>

                    <input
                        type="text"
                        placeholder="Search project name or description..."
                        value={search}
                        onChange={(event) => onSearchChange(event.target.value)}
                        className="bg-transparent text-xs text-slate-500 outline-none w-full placeholder:text-slate-400"
                    />
                </div>

                {/* Sort Dropdown */}
                <SortDropdown
                    value={sortOrder}
                    onChange={onSortOrderChange}
                />

                {/* Status Filters */}
                <div className="flex gap-2 flex-wrap">
                    {filters.map((filter) => {
                        const isActive = filterStatus === filter.label;

                        return (
                            <button
                                key={filter.label}
                                type="button"
                                onClick={() => onFilterStatusChange(filter.label)}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1.5 ${
                                    isActive
                                        ? "bg-primary text-white shadow-md shadow-primary/20"
                                        : "bg-slate-50 text-slate-500 hover:bg-slate-100"
                                }`}
                            >
                                {/* Filter Label */}
                                {filter.label.toUpperCase()}

                                {/* Filter Count */}
                                <span
                                    className={`px-1 rounded-md ${
                                        isActive
                                            ? "bg-white/20 text-white"
                                            : "bg-slate-200 text-slate-500"
                                    }`}
                                >
                                    {filter.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

            </div>
        </div>
    );
};

export default ProjectFilters;
