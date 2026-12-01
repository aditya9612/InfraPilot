import React, { useState, useEffect, useRef } from "react";
import { toast } from "react-hot-toast";
import { User, Settings as SettingsIcon, Bell, Globe, Upload, Trash2, ShieldAlert, ChevronDown } from "lucide-react";
import Navbar from "../../components/common/Navbar";
import { settingsService } from "../../services/settingsService";
import { projectService } from "../../services/projectService";
import type { UserSettings } from "../../types/settings";
import PageTransition from "../../components/common/PageTransition";
import Toggle from "../../components/common/Toggle";
import { useAuth } from "../../context/AuthContext";
import { useProject } from "../../context/ProjectContext";


const SectionHeader = ({ title, icon }: { title: string; icon: React.ReactNode }) => (
    <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-primary shadow-sm border border-slate-100">
            {icon}
        </div>
        <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">{title}</h2>
    </div>
);

const ManagerSettingsPage: React.FC = () => {
    const { user, refreshUser } = useAuth();
    const isAdmin = user?.role === "Admin";
    const initialJoiningDateRef = useRef<string | null>(null);
    const { assignedProjects, selectedProjectId, setSelectedProjectId, refreshProjects } = useProject();
    const [projectsList, setProjectsList] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState<"general" | "personal">("general");
    const [settings, setSettings] = useState<UserSettings | null>(null);
    const [profile, setProfile] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [profileImage, setProfileImage] = useState<string | null>(null);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Form states
    const [language, setLanguage] = useState("English");
    const [timezone, setTimezone] = useState("IST (UTC+5:30)");
    const [dateFormat, setDateFormat] = useState("DD/MM/YYYY");
    const [unitSystem, setUnitSystem] = useState("Metric");
    const [massUnit, setMassUnit] = useState("kg");
    const [lengthUnit, setLengthUnit] = useState("m");
    const [notifications, setNotifications] = useState<Record<string, boolean>>({});
    const [preferences, setPreferences] = useState<Record<string, boolean>>({});
    const [selectedProject, setSelectedProject] = useState<number | null>(null);

    useEffect(() => { fetchData(); }, []);

    const fetchData = async () => {
        setIsLoading(true);
        try {
            const [settingsData, profileData, rawProjectsRes] = await Promise.all([
                settingsService.getSettings(),
                settingsService.getProfile(),
                projectService.getProjects(100, 0).catch(() => [])
            ]);
            const rawProjectsList = Array.isArray(rawProjectsRes)
                ? rawProjectsRes
                : ((rawProjectsRes as any)?.items || (rawProjectsRes as any)?.data || []);

            setSettings(settingsData);
            // Normalize profile fields
            const normalizedProfile = {
                ...profileData,
                mobile_number: profileData.mobile_number || (profileData as any).mobile || "",
                email: profileData.email || (profileData as any).email_address || "",
            };
            setProfile(normalizedProfile);
            if (initialJoiningDateRef.current === null && profileData?.joining_date) {
                initialJoiningDateRef.current = profileData.joining_date;
            }

            if (profileData.profile_image) {
                setProfileImage(settingsService.resolveUrl(profileData.profile_image));
            }

            setLanguage(settingsData.preferences?.language || "English");
            const df = settingsData.preferences?.date_format || "DD/MM/YYYY";
            setDateFormat(df);
            localStorage.setItem("user_date_format", df);

            const savedPrefs = settingsData.preferences || {};
            setUnitSystem(savedPrefs.unitSystem || "Metric");
            setMassUnit(savedPrefs.massUnit || "kg");
            const backendUnit = typeof settingsData.unit === 'string' ? settingsData.unit : "";
            setLengthUnit(savedPrefs.lengthUnit || (backendUnit === "Feet" ? "ft" : "m"));

            const savedNotifs = savedPrefs.notifications;
            setNotifications(savedNotifs || { email: true, push: true, sms: false, dsr: true, issues: true, materials: false });
            setPreferences(savedPrefs.ui || { autoSave: true, compactView: false, showWeather: true });

            // Resolve projects assigned to this Project Manager from backend
            let authorizedProjects = rawProjectsList;
            if (!isAdmin) {
                const uid = Number((profileData as any)?.user_id || (user as any)?.user_id || user?.id || 0);
                let assignedByMembers: any[] = [];
                if (uid > 0) {
                    try {
                        assignedByMembers = await projectService.getAssignedProjects(uid, true);
                    } catch (e) {
                        console.warn("Failed to load PM assigned projects:", e);
                    }
                }

                const assignedIds = new Set<number>();
                (Array.isArray(assignedByMembers) ? assignedByMembers : []).forEach((p: any) => {
                    const pid = Number(p?.id || p?.project_id);
                    if (pid > 0) assignedIds.add(pid);
                });
                (Array.isArray(assignedProjects) ? assignedProjects : []).forEach((p: any) => {
                    const pid = Number(p?.id || p?.project_id);
                    if (pid > 0) assignedIds.add(pid);
                });
                if ((user as any)?.project_id) assignedIds.add(Number((user as any).project_id));
                if ((profileData as any)?.project_id) assignedIds.add(Number((profileData as any).project_id));
                if (Array.isArray((user as any)?.assigned_projects)) {
                    (user as any).assigned_projects.forEach((ap: any) => {
                        const pid = Number(ap?.id ?? ap?.project_id ?? ap);
                        if (pid > 0) assignedIds.add(pid);
                    });
                }
                if (Array.isArray((profileData as any)?.assigned_projects)) {
                    (profileData as any).assigned_projects.forEach((ap: any) => {
                        const pid = Number(ap?.id ?? ap?.project_id ?? ap);
                        if (pid > 0) assignedIds.add(pid);
                    });
                }

                const userAddr = ((profileData as any)?.address || (user as any)?.address || "").toLowerCase().trim();
                const addrParts = userAddr.split(/[,;\n]+/).map((part: string) => part.trim()).filter(Boolean);

                const projectMap = new Map<number, any>();
                (Array.isArray(assignedByMembers) ? assignedByMembers : []).forEach((p: any) => {
                    const pid = Number(p?.id || p?.project_id);
                    if (pid > 0) projectMap.set(pid, p);
                });
                (Array.isArray(assignedProjects) ? assignedProjects : []).forEach((p: any) => {
                    const pid = Number(p?.id || p?.project_id);
                    if (pid > 0 && !projectMap.has(pid)) projectMap.set(pid, p);
                });
                rawProjectsList.forEach((p: any) => {
                    const pid = Number(p?.id || p?.project_id);
                    if (!pid) return;
                    const pName = (p?.project_name || p?.name || "").toLowerCase().trim();
                    const directPmMatch = uid > 0 && (
                        Number(p?.project_manager_id || 0) === uid ||
                        Number(p?.manager_id || 0) === uid ||
                        Number(p?.assigned_manager_id || 0) === uid
                    );
                    const addrMatch = addrParts.some((part: string) =>
                        part === pName ||
                        (part.length >= 3 && pName.includes(part)) ||
                        (pName.length >= 3 && part.includes(pName))
                    );
                    if ((assignedIds.has(pid) || directPmMatch || addrMatch) && !projectMap.has(pid)) {
                        projectMap.set(pid, p);
                    }
                });

                authorizedProjects = Array.from(projectMap.values());
            }

            setProjectsList(authorizedProjects);

            const validIds = authorizedProjects.map((p: any) => Number(p?.id || p?.project_id)).filter((id: number) => id > 0);
            let initialSelected = settingsData.default_project_id || selectedProjectId;
            if (validIds.length > 0) {
                if (!initialSelected || !validIds.includes(Number(initialSelected))) {
                    initialSelected = validIds[0];
                }
                setSelectedProject(Number(initialSelected));
                setSelectedProjectId(Number(initialSelected));
            } else {
                setSelectedProject(settingsData.default_project_id || null);
            }
        } catch (error) {
            console.error("Fetch Settings Error:", error);
            toast.error("Failed to load settings");
        } finally {
            setIsLoading(false);
        }
    };

    const handleProfileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        if (name === "joining_date" && !isAdmin) return;
        setProfile((prev: any) => ({ ...prev, [name]: value }));
    };

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setSelectedFile(file);
            const reader = new FileReader();
            reader.onloadend = () => { setProfileImage(reader.result as string); };
            reader.readAsDataURL(file);
        }
    };

    const handleRemoveImage = () => {
        setProfileImage(null);
        setSelectedFile(null);
        if (profile) setProfile({ ...profile, profile_image: null });
    };

    const toggleNotif = (key: string) => {
        setNotifications(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const handleSave = async () => {
        if (!settings || !profile) return;
        setIsSaving(true);
        const toastId = toast.loading("Saving settings...");
        try {
            const getBackendUnit = (): string => {
                const feetValues = ["ft", "in", "feet", "Feet"];
                const meterValues = ["m", "cm", "mm", "km", "Meter", "meter"];
                if (feetValues.includes(lengthUnit)) return "Feet";
                if (meterValues.includes(lengthUnit)) return "Meter";
                return "Kg";
            };

            const settingsData = {
                ...settings,
                default_project_id: selectedProject,
                unit: getBackendUnit(),
                notifications_enabled: Object.values(notifications).some(Boolean),
                preferences: {
                    ...settings.preferences,
                    language, timezone, date_format: dateFormat,
                    unitSystem, massUnit, lengthUnit,
                    notifications, ui: preferences
                }
            };
            const profileData = {
                ...profile,
                profile_image: selectedFile || profile.profile_image,
                joining_date: !isAdmin && initialJoiningDateRef.current ? initialJoiningDateRef.current : profile.joining_date
            };
            await Promise.all([
                settingsService.updateSettings(settingsData),
                settingsService.updateProfile(profileData)
            ]);
            setSelectedProjectId(selectedProject);
            refreshProjects().catch(() => {});
            localStorage.setItem("user_date_format", dateFormat);

            if (profileData.full_name) {
                refreshUser({
                    name: profileData.full_name,
                    profile_image: profileImage || profileData.profile_image
                });
            }

            toast.success("Settings saved successfully!", { id: toastId });
            fetchData();
        } catch (error: any) {
            toast.error(error.message || "Failed to save settings", { id: toastId });
        } finally {
            setIsSaving(false);
        }
    };

    const unitOptions = {
        system: ["Metric", "Imperial"],
        mass: ["kg", "g", "lb", "oz", "ton"],
        length: ["m", "cm", "mm", "in", "ft", "km"]
    };

    const notifItems = [
        { key: "email", label: "Email Alerts", icon: "📧", desc: "Receive daily summary via email" },
        { key: "sms", label: "SMS Alerts", icon: "📱", desc: "Critical site alerts via SMS" },
        { key: "push", label: "Push Notifications", icon: "🔔", desc: "Real-time app notifications" },
        { key: "dsr", label: "DSR Reminders", icon: "📋", desc: "Daily reminder to submit DSR" },
        { key: "issues", label: "Issue Alerts", icon: "⚠️", desc: "Notify on new high-priority issues" },
        { key: "materials", label: "Material Alerts", icon: "🏗️", desc: "Low stock threshold notifications" },
    ];

    const prefItems = [
        { key: "autoSave", label: "Auto Save", desc: "Auto-save form drafts every 60s" },
        { key: "compactView", label: "Compact View", desc: "Reduce padding for denser layout" },
        { key: "showWeather", label: "Show Weather Widget", desc: "Display weather on dashboard" },
    ];

    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-slate-50">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Loading Configuration...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50">
            <Navbar title="Settings" breadcrumb={["InfraPilot", "Manager", "Settings"]} />

            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
                    <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.25em] mb-1">Preferences</p>
                        <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Settings</h1>
                        <p className="text-slate-500 text-sm font-medium">Manage your personal preferences and oversight configuration.</p>
                    </div>
                    <button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:scale-[1.02] transition-all"
                    >
                        {isSaving ? (
                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                            <SettingsIcon className="w-4 h-4" />
                        )}
                        {activeTab === "personal" ? "Save Profile" : "Save Settings"}
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-1 bg-white/80 backdrop-blur-md p-1.5 rounded-2xl w-fit mb-10 border border-slate-200 shadow-sm transition-all">
                    <button
                        onClick={() => setActiveTab("general")}
                        className={`px-8 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 ${activeTab === "general" ? "bg-primary text-white shadow-xl shadow-primary/25 scale-105" : "text-slate-400 hover:text-slate-600 hover:bg-slate-50"}`}
                    >
                        ⚙️ General Settings
                    </button>
                    <button
                        onClick={() => setActiveTab("personal")}
                        className={`px-8 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 ${activeTab === "personal" ? "bg-primary text-white shadow-xl shadow-primary/25 scale-105" : "text-slate-400 hover:text-slate-600 hover:bg-slate-50"}`}
                    >
                        👤 My Account
                    </button>
                </div>

                {/* ── General Settings Tab ── */}
                {activeTab === "general" && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        {/* Project Selection */}
                        <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-100">
                            <SectionHeader title="Project Selection" icon={<SettingsIcon className="w-4 h-4" />} />
                            <div className="flex flex-col gap-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Active Project</label>
                                <div className="relative">
                                    <select
                                        value={selectedProject || ""}
                                        onChange={(e) => {
                                            const val = e.target.value ? Number(e.target.value) : null;
                                            setSelectedProject(val);
                                            setSelectedProjectId(val);
                                        }}
                                        className="w-full px-4 py-3 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-primary transition-all appearance-none cursor-pointer"
                                    >
                                        {(projectsList.length > 0 ? projectsList : assignedProjects).length === 0 ? (
                                            <option value="">No Assigned Projects Found</option>
                                        ) : (
                                            <option value="">Select Active Project</option>
                                        )}
                                        {(projectsList.length > 0 ? projectsList : assignedProjects).map((p: any) => {
                                            const pid = p.id || p.project_id;
                                            return (
                                                <option key={pid} value={pid}>
                                                    {p.project_name || p.name || `Project #${pid}`}
                                                </option>
                                            );
                                        })}
                                    </select>
                                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                                        <ChevronDown className="w-4 h-4" />
                                    </div>
                                </div>
                                <p className="text-[10px] text-slate-400 font-medium mt-1">Select a project to set it as your default for all reporting and dashboard views.</p>
                            </div>
                        </div>

                        {/* Units & Measurement */}
                        <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-100">
                            <SectionHeader title="Units & Measurement" icon={<Globe className="w-4 h-4" />} />
                            <div className="space-y-5">
                                <div className="flex flex-col gap-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Unit System</label>
                                    <div className="grid grid-cols-2 gap-3">
                                        {unitOptions.system.map(u => (
                                            <button key={u} onClick={() => setUnitSystem(u)} className={`py-3 rounded-xl text-xs font-bold border transition-all ${unitSystem === u ? "bg-primary text-white border-primary shadow-sm" : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"}`}>{u}</button>
                                        ))}
                                    </div>
                                </div>
                                <div className="flex flex-col gap-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Mass / Weight</label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {unitOptions.mass.map(u => (
                                            <button key={u} onClick={() => setMassUnit(u)} className={`py-2.5 rounded-xl text-[10px] font-black border transition-all ${massUnit === u ? "bg-primary text-white border-primary" : "bg-slate-50 text-slate-500 border-slate-200"}`}>{u.toUpperCase()}</button>
                                        ))}
                                    </div>
                                </div>
                                <div className="flex flex-col gap-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Length / Distance</label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {unitOptions.length.map(u => (
                                            <button key={u} onClick={() => setLengthUnit(u)} className={`py-2.5 rounded-xl text-[10px] font-black border transition-all ${lengthUnit === u ? "bg-primary text-white border-primary" : "bg-slate-50 text-slate-500 border-slate-200"}`}>{u.toUpperCase()}</button>
                                        ))}
                                    </div>
                                </div>
                                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Current Units</p>
                                    <p className="text-sm font-black text-slate-800">{unitSystem} · {massUnit} · {lengthUnit}</p>
                                </div>
                            </div>
                        </div>

                        {/* Notification Settings */}
                        <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-100">
                            <SectionHeader title="Notification Settings" icon={<Bell className="w-4 h-4" />} />
                            <div className="space-y-4">
                                {notifItems.map(item => (
                                    <div key={item.key} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100 hover:border-slate-200 transition-all">
                                        <div className="flex items-center gap-3">
                                            <span className="text-xl">{item.icon}</span>
                                            <div>
                                                <p className="text-sm font-bold text-slate-700">{item.label}</p>
                                                <p className="text-[10px] text-slate-400 font-medium">{item.desc}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className={`text-[9px] font-bold uppercase tracking-widest ${notifications[item.key] ? "text-emerald-600" : "text-slate-400"}`}>
                                                {notifications[item.key] ? "On" : "Off"}
                                            </span>
                                            <Toggle enabled={!!notifications[item.key]} onChange={() => toggleNotif(item.key)} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* User Preferences */}
                        <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-100">
                            <SectionHeader title="User Preferences" icon={<User className="w-4 h-4" />} />
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 gap-4">
                                    <div className="flex flex-col gap-1.5">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Language</label>
                                        <select value={language} onChange={e => setLanguage(e.target.value)} className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-primary transition-all appearance-none">
                                            {["English", "Hindi", "Marathi", "Tamil", "Telugu"].map(l => <option key={l}>{l}</option>)}
                                        </select>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Timezone</label>
                                            <select value={timezone} onChange={e => setTimezone(e.target.value)} className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-primary transition-all appearance-none">
                                                {["IST (UTC+5:30)", "UTC", "EST (UTC-5)", "GST (UTC+4)"].map(t => <option key={t}>{t}</option>)}
                                            </select>
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Date Format</label>
                                            <select value={dateFormat} onChange={e => setDateFormat(e.target.value)} className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-primary transition-all appearance-none">
                                                {["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"].map(d => <option key={d}>{d}</option>)}
                                            </select>
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-3">
                                    {prefItems.map(item => (
                                        <div key={item.key} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100 hover:border-slate-200 transition-all">
                                            <div>
                                                <p className="text-sm font-bold text-slate-800">{item.label}</p>
                                                <p className="text-[10px] text-slate-400 font-medium">{item.desc}</p>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <span className={`text-[9px] font-bold uppercase tracking-widest ${preferences[item.key] ? "text-emerald-600" : "text-slate-400"}`}>
                                                    {preferences[item.key] ? "On" : "Off"}
                                                </span>
                                                <Toggle enabled={!!preferences[item.key]} onChange={() => setPreferences(prev => ({ ...prev, [item.key]: !prev[item.key] }))} />
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Restricted Notice */}
                                <div className="flex items-start gap-4 p-5 bg-blue-50/50 rounded-3xl border border-blue-100">
                                    <ShieldAlert className="w-6 h-6 text-blue-500 shrink-0" />
                                    <div>
                                        <p className="text-[11px] font-black text-blue-600 uppercase tracking-widest mb-1">Corporate Policy</p>
                                        <p className="text-[10px] text-slate-500 font-bold leading-relaxed">
                                            Base project configuration and tax parameters are managed by the Project Director. Contact central IT for restricted overrides.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── My Account Tab ── */}
                {activeTab === "personal" && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        {/* Profile Section */}
                        <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-100 lg:col-span-2">
                            <SectionHeader title="Profile & Account" icon={<User className="w-4 h-4" />} />
                            <div className="flex flex-col md:flex-row items-start gap-10">
                                <div className="flex flex-col items-center gap-4">
                                    <div className="relative group">
                                        <div className="w-28 h-28 rounded-full border-4 border-slate-50 bg-slate-100 overflow-hidden flex items-center justify-center text-3xl font-bold text-slate-400 shadow-inner">
                                            {profileImage ? (
                                                <img src={profileImage} alt="Profile" className="w-full h-full object-cover" />
                                            ) : (
                                                profile?.full_name?.charAt(0) || "U"
                                            )}
                                        </div>
                                        <button
                                            onClick={() => fileInputRef.current?.click()}
                                            className="absolute bottom-0 right-0 w-9 h-9 bg-primary text-white rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform border-2 border-white"
                                        >
                                            <Upload className="w-4 h-4" />
                                        </button>
                                        <input type="file" hidden ref={fileInputRef} onChange={handleImageUpload} accept="image/*" />
                                    </div>
                                    {profileImage && (
                                        <button onClick={handleRemoveImage} className="text-[10px] font-black text-rose-500 uppercase tracking-widest flex items-center gap-1.5">
                                            <Trash2 className="w-3 h-3" /> Remove
                                        </button>
                                    )}
                                </div>

                                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-6">
                                    <div className="flex flex-col gap-1.5">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Full Name</label>
                                        <input type="text" name="full_name" value={profile?.full_name || ""} onChange={handleProfileChange} className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-primary transition-all" />
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Designation</label>
                                        <input type="text" name="designation" value={profile?.designation || ""} onChange={handleProfileChange} className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-primary transition-all" />
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Email ID</label>
                                        <input type="email" name="email" value={profile?.email || ""} disabled className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-400 cursor-not-allowed transition-all" />
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Phone Number</label>
                                        <input type="tel" name="mobile_number" value={profile?.mobile_number || ""} disabled className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-400 cursor-not-allowed transition-all" />
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">PAN Number</label>
                                        <input type="text" name="pan_number" value={profile?.pan_number || ""} onChange={handleProfileChange} className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-primary transition-all" />
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Aadhaar Number</label>
                                        <input type="text" name="aadhaar_number" value={profile?.aadhaar_number || ""} onChange={handleProfileChange} className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-primary transition-all" />
                                    </div>
                                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Address</label>
                                        <input type="text" name="address" value={profile?.address || ""} onChange={handleProfileChange} className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-primary transition-all" />
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Role</label>
                                        <input type="text" value={profile?.role || ""} disabled className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-400 cursor-not-allowed transition-all" />
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                                            Joining Date {!isAdmin && <span className="text-[9px] font-medium text-slate-400 lowercase">(Admin only)</span>}
                                        </label>
                                        <input
                                            type="date"
                                            name="joining_date"
                                            disabled={!isAdmin}
                                            readOnly={!isAdmin}
                                            value={profile?.joining_date ? profile.joining_date.split("T")[0] : ""}
                                            onChange={isAdmin ? handleProfileChange : undefined}
                                            className={`px-4 py-3 border border-slate-200 rounded-xl text-sm font-semibold transition-all ${
                                                !isAdmin ? "bg-slate-100 text-slate-500 cursor-not-allowed opacity-80" : "bg-slate-50 focus:ring-2 focus:ring-primary"
                                            }`}
                                        />
                                    </div>
                                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Active Status</label>
                                        <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-semibold ${profile?.is_active ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-700"}`}>
                                            <span className={`w-2.5 h-2.5 rounded-full ${profile?.is_active ? "bg-emerald-500" : "bg-rose-500"}`} />
                                            {profile?.is_active ? "Active" : "Inactive"}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </PageTransition>
        </div>
    );
};

export default ManagerSettingsPage;
