
import React from "react";

interface ProjectsHeaderProps {
    onCreateProject: () => void;
    onConvertQuotation: () => void;
}

const ProjectsHeader: React.FC<ProjectsHeaderProps> = ({
    onCreateProject,
    onConvertQuotation,
}) => {
    return (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
                <h1 className="text-2xl font-bold text-gray-900">
                    Projects
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                    Manage and track all your projects in one place.
                </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <button
                    type="button"
                    onClick={onConvertQuotation}
                    className="px-4 py-2.5 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                    Convert Quotation
                </button>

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
