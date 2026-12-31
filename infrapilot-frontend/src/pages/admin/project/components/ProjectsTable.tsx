import { formatDateBySettings } from "../../../../utils/dateUtils";
import Pagination from "../../../../components/common/Pagination";
import type { Project, ProjectStatus } from "../../../../types/project";

// ==================== Props Interface ====================

interface ProjectsTableProps {
  projects: Project[];
  isLoading: boolean;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onViewProject: (id: number) => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (id: number) => void;
  isProjectManager: boolean;
}

// ==================== Status Styles ====================

const statusBadge: Record<ProjectStatus, string> = {
  Planned: "bg-slate-100 text-slate-500",
  Ongoing: "bg-green-100 text-success",
  Delayed: "bg-red-100 text-red-600",
  Completed: "bg-blue-100 text-primary",
  "On Hold": "bg-amber-100 text-warning",
  "On Track": "bg-emerald-100 text-emerald-600",
};

const progressFill: Record<ProjectStatus, string> = {
  Planned: "bg-slate-300",
  Ongoing: "bg-success",
  Delayed: "bg-red-500",
  Completed: "bg-primary",
  "On Hold": "bg-warning",
  "On Track": "bg-emerald-500",
};

// ==================== Helper Functions ====================

const formatProgress = (value: number | string | undefined | null): string => {
  if (value === undefined || value === null) return "0";

  const numericValue = Number(value);

  if (isNaN(numericValue)) return "0";

  return parseFloat(numericValue.toFixed(2)).toString();
};

// ==================== Projects Table Component ====================

const ProjectsTable = (props: ProjectsTableProps) => {
  
  // props destructuring
  const { projects, isLoading, currentPage, pageSize, onPageChange, onViewProject, onEditProject, onDeleteProject, isProjectManager,
  } = props;

  // ==================== Pagination ====================

  const paginatedProjects = projects.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize,
  );

  // ==================== Render ====================

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      {/* Table Header */}
      <div className="px-6 py-5 border-b border-slate-50 flex items-center justify-between">
        <h2 className="font-bold text-slate-800">Master Projects Overview</h2>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          {/* Table Head */}
          <thead>
            <tr className="bg-blue-50 text-primary text-[10px] font-extrabold uppercase tracking-[0.2em] border-b border-blue-100">
              <th className="px-6 py-4">Project Name</th>
              <th className="px-6 py-4">Dates</th>
              <th className="px-6 py-4">Progress</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4 text-center">Action</th>
            </tr>
          </thead>

          {/* Table Body */}
          <tbody className="divide-y divide-slate-50">
            {isLoading ? (
              // Loading State
              <tr>
                <td
                  colSpan={5}
                  className="px-6 py-12 text-center text-slate-400 text-sm"
                >
                  <div className="flex items-center justify-center gap-2">
                    <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                    Loading projects...
                  </div>
                </td>
              </tr>
            ) : projects.length === 0 ? (
              // Empty State
              <tr>
                <td
                  colSpan={5}
                  className="px-6 py-12 text-center text-slate-400 italic text-sm"
                >
                  No projects found.
                </td>
              </tr>
            ) : (
              // Project Rows
              paginatedProjects.map((project) => (
                <tr
                  key={project.id}
                  className="hover:bg-slate-50/50 transition-colors group"
                >
                  {/* Project Name */}
                  <td className="px-6 py-4 font-bold text-slate-700 group-hover:text-primary transition-colors">
                    {project.project_name}
                  </td>

                  {/* Project Dates */}
                  <td className="px-6 py-4 text-slate-500 text-xs">
                    {formatDateBySettings(project.start_date)} to{" "}
                    {formatDateBySettings(project.end_date)}
                  </td>

                  {/* Project Progress */}
                  <td className="px-6 py-4 min-w-[200px]">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${
                            progressFill[project.status] || "bg-slate-300"
                          }`}
                          style={{
                            width: `${project.completion_percentage}%`,
                          }}
                        />
                      </div>

                      <span className="text-xs font-bold text-slate-400">
                        {formatProgress(project.completion_percentage)}%
                      </span>
                    </div>
                  </td>

                  {/* Project Status */}
                  <td className="px-6 py-4">
                    <span
                      className={`px-3 py-1 rounded-lg text-[10px] font-bold tracking-widest uppercase ${
                        statusBadge[project.status] ||
                        "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {project.status}
                    </span>
                  </td>

                  {/* Project Actions */}
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-center gap-2">
                      {/* View Project */}
                      <button
                        type="button"
                        onClick={() => onViewProject(project.id)}
                        className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-all"
                        title="View Details"
                      >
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
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                          />
                        </svg>
                      </button>

                      {/* Edit and Delete Actions */}
                      {!isProjectManager && (
                        <>
                          {/* Edit Project */}
                          <button
                            type="button"
                            onClick={() => onEditProject(project)}
                            className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-all"
                            title="Edit Project"
                          >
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
                                d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                              />
                            </svg>
                          </button>

                          {/* Delete Project */}
                          <button
                            type="button"
                            onClick={() => onDeleteProject(project.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                            title="Delete Project"
                          >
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
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-4v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {!isLoading && (
        <Pagination
          currentPage={currentPage}
          totalItems={projects.length}
          pageSize={pageSize}
          onPageChange={onPageChange}
          label="Projects"
        />
      )}
    </div>
  );
};

export default ProjectsTable;
