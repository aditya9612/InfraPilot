import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { projectService } from '../services/projectService';
import type { Project } from '../types/project';

interface ProjectContextType {
    selectedProjectId: number | null;
    selectedProject: Project | null;
    assignedProjects: Project[];
    isLoading: boolean;
    setSelectedProjectId: (id: number | null) => void;
    refreshProjects: () => Promise<void>;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

export const ProjectProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, isAuthenticated } = useAuth();
    const [selectedProjectId, setSelectedProjectIdState] = useState<number | null>(() => {
        const saved = localStorage.getItem('infrapilot_selected_project_id');
        return saved ? Number(saved) : null;
    });
    const [assignedProjects, setAssignedProjects] = useState<Project[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const refreshProjects = useCallback(async (force = false) => {
        if (!isAuthenticated || !user) {
            setAssignedProjects([]);
            return;
        }

        setIsLoading(true);
        try {
            if (user.role === 'ProjectManager' || user.role === 'SiteEngineer' || (user.role as string) === 'Manager') {
                let localProjects: Project[] = [];
                const userStr = localStorage.getItem('infrapilot_user');
                if (userStr) {
                    try {
                        const parsedUser = JSON.parse(userStr);
                        localProjects = parsedUser?.assigned_projects || parsedUser?.user?.assigned_projects || [];
                    } catch (e) { }
                }

                try {
                    const projects = await projectService.getAssignedProjects(Number(user.id), force);
                    let finalProjects = projects.length > 0 ? projects : localProjects;

                    if (finalProjects.length === 0 && user.project_id) {
                        finalProjects = [{
                            id: user.project_id,
                            project_name: user.project_name || `Project ${user.project_id}`,
                            owner_id: 0,
                            description: "",
                            type: "RESIDENTIAL",
                            location_type: "URBAN",
                            site_address: "",
                            city: "",
                            state: "",
                            country: "",
                            pincode: "",
                            latitude: 0,
                            longitude: 0,
                            start_date: new Date().toISOString().split('T')[0],
                            end_date: new Date().toISOString().split('T')[0],
                            status: "Ongoing",
                            completion_percentage: 0
                        } as Project];
                    }

                    setAssignedProjects(finalProjects);

                    // Validate selected/saved project against actual accessible projects
                    if (finalProjects.length > 0) {
                        const savedId = localStorage.getItem('infrapilot_selected_project_id');
                        const candidateId = selectedProjectId || (savedId ? Number(savedId) : null);
                        if (candidateId && finalProjects.some(p => Number(p.id) === Number(candidateId))) {
                            setSelectedProjectIdState(Number(candidateId));
                        } else {
                            const firstId = Number(finalProjects[0].id);
                            setSelectedProjectIdState(firstId);
                            localStorage.setItem('infrapilot_selected_project_id', String(firstId));
                        }
                    } else {
                        setSelectedProjectIdState(null);
                        localStorage.removeItem('infrapilot_selected_project_id');
                    }
                } catch (error) {
                    console.error('Failed to fetch assigned projects:', error);
                    const fallbackProjects = localProjects.length > 0 ? localProjects : (user.project_id ? [{
                        id: user.project_id,
                        project_name: user.project_name || `Project ${user.project_id}`,
                        owner_id: 0,
                        description: "",
                        type: "RESIDENTIAL",
                        location_type: "URBAN",
                        site_address: "",
                        city: "",
                        state: "",
                        country: "",
                        pincode: "",
                        latitude: 0,
                        longitude: 0,
                        start_date: new Date().toISOString().split('T')[0],
                        end_date: new Date().toISOString().split('T')[0],
                        status: "Ongoing",
                        completion_percentage: 0
                    } as Project] : []);
                    setAssignedProjects(fallbackProjects);
                    if (fallbackProjects.length > 0 && !selectedProjectId) {
                        setSelectedProjectIdState(fallbackProjects[0].id);
                    }
                }
            } else if (user.role === 'Admin') {
                try {
                    const res = await projectService.getProjects(100, undefined, "", "", 0);
                    const adminProjects = (res as any)?.items || (Array.isArray(res) ? res : []);
                    setAssignedProjects(adminProjects);

                    // Restore saved project for Admin only if it still exists on the backend
                    const savedId = localStorage.getItem('infrapilot_selected_project_id');
                    const candidateId = selectedProjectId || (savedId ? Number(savedId) : null);
                    if (candidateId && adminProjects.some((p: any) => Number(p.id) === Number(candidateId))) {
                        setSelectedProjectIdState(Number(candidateId));
                    } else if (adminProjects.length > 0) {
                        const firstId = Number(adminProjects[0].id);
                        setSelectedProjectIdState(firstId);
                        localStorage.setItem('infrapilot_selected_project_id', String(firstId));
                    } else {
                        setSelectedProjectIdState(null);
                        localStorage.removeItem('infrapilot_selected_project_id');
                        localStorage.removeItem('client_selected_project_id');
                    }
                } catch (e) {
                    console.error("ProjectContext: Failed to fetch admin projects", e);
                }
            } else if (user.role === 'Client' || (user.role as string)?.toLowerCase() === 'client') {
                try {
                    const clientProjects = await projectService.getAssignedProjects(Number(user.id), force);
                    let finalProjects = clientProjects;
                    if (finalProjects.length === 0 && user.project_id) {
                        finalProjects = [{
                            id: user.project_id,
                            project_name: user.project_name || `Project ${user.project_id}`,
                            owner_id: 0,
                            description: "",
                            type: "RESIDENTIAL",
                            location_type: "URBAN",
                            site_address: "",
                            city: "",
                            state: "",
                            country: "",
                            pincode: "",
                            latitude: 0,
                            longitude: 0,
                            start_date: new Date().toISOString().split('T')[0],
                            end_date: new Date().toISOString().split('T')[0],
                            status: "Ongoing",
                            completion_percentage: 0
                        } as Project];
                    }
                    setAssignedProjects(finalProjects);
                    if (finalProjects.length > 0) {
                        const savedId = localStorage.getItem('client_selected_project_id') || localStorage.getItem('infrapilot_selected_project_id');
                        const candidateId = selectedProjectId || (savedId ? Number(savedId) : null);
                        if (candidateId && finalProjects.some(p => Number(p.id) === Number(candidateId))) {
                            setSelectedProjectIdState(Number(candidateId));
                        } else {
                            const firstId = Number(finalProjects[0].id);
                            setSelectedProjectIdState(firstId);
                            localStorage.setItem('client_selected_project_id', String(firstId));
                            localStorage.setItem('infrapilot_selected_project_id', String(firstId));
                        }
                    } else {
                        setSelectedProjectIdState(null);
                        localStorage.removeItem('client_selected_project_id');
                        localStorage.removeItem('infrapilot_selected_project_id');
                    }
                } catch (e) {
                    console.warn("ProjectContext: Failed to fetch client assigned projects", e);
                }
            } else {
                try {
                    let roleProjects = await projectService.getAssignedProjects(Number(user.id), force).catch(() => []);
                    if (!roleProjects || roleProjects.length === 0) {
                        const res = await projectService.getProjects(50, undefined, "", "", 0).catch(() => []);
                        roleProjects = (res as any)?.items || (Array.isArray(res) ? res : []);
                    }
                    if ((!roleProjects || roleProjects.length === 0) && user.project_id) {
                        roleProjects = [{
                            id: user.project_id,
                            project_name: user.project_name || `Project ${user.project_id}`,
                            owner_id: 0,
                            description: "",
                            type: "RESIDENTIAL",
                            location_type: "URBAN",
                            site_address: "",
                            city: "",
                            state: "",
                            country: "",
                            pincode: "",
                            latitude: 0,
                            longitude: 0,
                            start_date: new Date().toISOString().split('T')[0],
                            end_date: new Date().toISOString().split('T')[0],
                            status: "Ongoing",
                            completion_percentage: 0
                        } as Project];
                    }
                    setAssignedProjects(roleProjects);
                    if (roleProjects.length > 0) {
                        const savedId = localStorage.getItem('infrapilot_selected_project_id');
                        const candidateId = selectedProjectId || (savedId ? Number(savedId) : null);
                        if (candidateId && roleProjects.some((p: any) => Number(p.id) === Number(candidateId))) {
                            setSelectedProjectIdState(Number(candidateId));
                        } else {
                            const firstId = Number(roleProjects[0].id);
                            setSelectedProjectIdState(firstId);
                            localStorage.setItem('infrapilot_selected_project_id', String(firstId));
                        }
                    }
                } catch (e) {
                    console.warn("ProjectContext: Failed to fetch projects for role", user.role, e);
                }
            }
        } catch (error) {
            console.error('Failed to fetch assigned projects:', error);
        } finally {
            setIsLoading(false);
        }
    }, [user, isAuthenticated, selectedProjectId]);

    useEffect(() => {
        refreshProjects();
    }, [isAuthenticated, user?.id]);

    const setSelectedProjectId = (id: number | null) => {
        setSelectedProjectIdState(id);
        if (id) {
            localStorage.setItem('infrapilot_selected_project_id', String(id));
        } else {
            localStorage.removeItem('infrapilot_selected_project_id');
        }
    };

    const selectedProject = assignedProjects.find(p => Number(p.id) === Number(selectedProjectId)) || null;

    return (
        <ProjectContext.Provider
            value={{
                selectedProjectId,
                selectedProject,
                assignedProjects,
                isLoading,
                setSelectedProjectId,
                refreshProjects
            }}
        >
            {children}
        </ProjectContext.Provider>
    );
};

export const useProject = () => {
    const context = useContext(ProjectContext);
    if (context === undefined) {
        throw new Error('useProject must be used within a ProjectProvider');
    }
    return context;
};
