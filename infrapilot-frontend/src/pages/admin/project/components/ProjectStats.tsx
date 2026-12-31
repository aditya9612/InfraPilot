
import type { ProjectStatus } from "../../../../types/project";

// ==================== Props Interface ====================

interface ProjectStatsProps {
    stats: {
        total: number;
        ongoing: number;
        completed: number;
        onhold: number;
        delayed: number;
        planned: number;
    };
    onFilter: (status: "All" | ProjectStatus) => void;
}

// ==================== Component ====================

const ProjectStats = ({ stats, onFilter }: ProjectStatsProps) => {

    // ==================== Statistics Cards ====================

    const statCards: {
        title: string;
        value: number;
        description: string;
        status: "All" | ProjectStatus;
        color: string;
        bgColor: string;
    }[] = [
        {
            title: "Total Projects",
            value: stats.total,
            description: "Across all locations",
            status: "All",
            color: "text-blue-600",
            bgColor: "bg-blue-50",
        },
        {
            title: "Ongoing Sites",
            value: stats.ongoing,
            description: "Currently in progress",
            status: "Ongoing",
            color: "text-green-600",
            bgColor: "bg-green-50",
        },
        {
            title: "Planned",
            value: stats.planned,
            description: "Scheduled sites",
            status: "Planned",
            color: "text-purple-600",
            bgColor: "bg-purple-50",
        },
        {
            title: "Completed",
            value: stats.completed,
            description: "Successfully delivered",
            status: "Completed",
            color: "text-emerald-600",
            bgColor: "bg-emerald-50",
        },
        {
            title: "Delayed",
            value: stats.delayed,
            description: "Needs urgent attention",
            status: "Delayed",
            color: "text-red-600",
            bgColor: "bg-red-50",
        },
        {
            title: "On Hold",
            value: stats.onhold,
            description: "Currently on hold",
            status: "On Hold",
            color: "text-orange-600",
            bgColor: "bg-orange-50",
        },
    ];

    // ==================== Render ====================

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 lg:gap-5 mb-8">

            {statCards.map((card) => (
                <button
                    key={card.title}
                    type="button"
                    onClick={() => onFilter(card.status)}
                    className="bg-white rounded-xl border border-gray-100 p-5 shadow-sm text-left transition-all hover:shadow-md hover:-translate-y-0.5"
                >
                    {/* Card Title */}
                    <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-gray-500">
                            {card.title}
                        </p>
                    </div>

                    {/* Card Value */}
                    <div
                        className="h-9 w-9 rounded-lg flex items-center justify-center"
                    >
                        <span className={`text-lg font-semibold ${card.color}`}>
                            {card.value}
                        </span>
                    </div>

                    {/* Card Description */}
                    <p className="text-xs text-gray-400 mt-1">
                        {card.description}
                    </p>
                </button>
            ))}

        </div>
    );
};

export default ProjectStats;
