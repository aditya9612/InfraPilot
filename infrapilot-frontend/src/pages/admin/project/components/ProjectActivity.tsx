
// ==================== Activity Item Interface ====================

export interface ProjectActivityItem {
    user: string;
    action: string;
    rawTime: string;
    time: string;
    type: "Finance" | "Site";
    icon: string;
    color: string;
}

// ==================== Props Interface ====================

interface ProjectActivityProps {
    activities: ProjectActivityItem[];
    activeTab: "All" | "Finance" | "Site";
    onTabChange: (tab: "All" | "Finance" | "Site") => void;
}

// ==================== Project Activity Component ====================

const ProjectActivity = ({
    activities,
    activeTab,
    onTabChange,
}: ProjectActivityProps) => {

    // ==================== Activity Tabs ====================

    const tabs: ("All" | "Finance" | "Site")[] = [
        "All",
        "Finance",
        "Site",
    ];

    // ==================== Filter Activities ====================

    const filteredActivities = activities.filter(
        (activity) =>
            activeTab === "All" || activity.type === activeTab
    );

    // ==================== Render ====================

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 flex flex-col">

            {/* Header and Tabs */}
            <div className="px-6 py-5 border-b border-slate-50">
                <h2 className="font-bold text-slate-800 mb-4">
                    Project Activity
                </h2>

                {/* Activity Tab Buttons */}
                <div className="flex gap-2">
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab;

                        return (
                            <button
                                key={tab}
                                type="button"
                                onClick={() => onTabChange(tab)}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                                    isActive
                                        ? "bg-primary text-white shadow-md shadow-primary/20"
                                        : "bg-slate-50 text-slate-500 hover:bg-slate-100"
                                }`}
                            >
                                {tab.toUpperCase()}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Activity List */}
            <div className="flex-1 p-6 space-y-6 overflow-y-auto max-h-[420px]">

                {/* Empty State */}
                {filteredActivities.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 opacity-50">
                        <span className="text-2xl mb-2">✨</span>

                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            No Activities
                        </p>
                    </div>
                ) : (

                    /* Activity Items */
                    filteredActivities.map((activity, index) => (
                        <div
                            key={`${activity.type}-${activity.rawTime}-${index}`}
                            className="flex gap-4 group animate-in fade-in duration-300"
                        >
                            {/* Activity Icon */}
                            <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${activity.color}`}
                            >
                                {activity.icon}
                            </div>

                            {/* Activity Details */}
                            <div className="min-w-0">
                                <p className="text-xs text-slate-800 leading-snug">
                                    <span className="font-bold">
                                        {activity.user}
                                    </span>{" "}
                                    {activity.action}
                                </p>

                                <p className="text-[10px] text-slate-400 mt-1">
                                    {activity.time}
                                </p>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
};

export default ProjectActivity;
