
// ==================== Props Interface ====================

interface ProjectsHeaderProps {
    onCreateProject: () => void;
    onConvertQuotation: () => void;
}

// ==================== Projects Header Component ====================

const ProjectsHeader = (props : ProjectsHeaderProps) => {

    // props destructuring
    const { onCreateProject, onConvertQuotation,} = props

    // ==================== Render ====================

    return (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">

            {/* Page Title and Description */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900">
                    Projects
                </h1>

                <p className="mt-1 text-sm text-gray-500">
                    Manage and track all your projects in one place.
                </p>
            </div>

            {/* Header Actions */}
            <div className="flex flex-wrap items-center gap-3">

                {/* Convert Quotation */}
                <button
                    type="button"
                    onClick={onConvertQuotation}
                    className="px-4 py-2.5 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                    Convert Quotation
                </button>

                {/* Create Project */}
                <button
                    type="button"
                    onClick={onCreateProject}
                    className="px-4 py-2.5 rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                >
                    + New Project
                </button>

            </div>
        </div>
    );
};

export default ProjectsHeader;
