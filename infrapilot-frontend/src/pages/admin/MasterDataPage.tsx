import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Navbar from "../../components/common/Navbar";
import PageTransition from "../../components/common/PageTransition";
import StatCard from "../../components/common/StatCard";
import Pagination from "../../components/common/Pagination";
import CreateMaterialModal from "../../components/forms/CreateMaterialModal";
import CreateLabourModal from "../../components/forms/CreateLabourModal";
import CreateActivityModal from "../../components/forms/CreateActivityModal";
import CreateUnitModal from "../../components/forms/CreateUnitModal";
import BulkMaterialMasterModal from "../../components/admin/master/BulkMaterialMasterModal";
import toast from "react-hot-toast";
import ConfirmModal from "../../components/common/ConfirmModal";
import { Download, Eye, FileJson, Loader2, Trash2, Upload, Edit2 } from "lucide-react";
import MasterDataDetailsModal from "../../components/dashboard/MasterDataDetailsModal";
import { masterService } from "../../services/masterService";
import type { MasterEntity, MasterStats } from "../../services/masterService";
import SortDropdown from "../../components/common/SortDropdown";

const getTabFromPath = (path: string) => {
  if (path.endsWith("/materials")) return "Material";
  if (path.endsWith("/labour")) return "Labour";
  if (path.endsWith("/activities")) return "Activity";
  if (path.endsWith("/units")) return "Unit";
  return "All";
};

const MasterDataPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [items, setItems] = useState<MasterEntity[]>([]);
  const [stats, setStats] = useState<MasterStats>({
    total_materials: 0,
    total_labour_types: 0,
    total_activity_types: 0,
    total_units: 0
  });
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<string>(() => getTabFromPath(location.pathname));
  const [currentPage, setCurrentPage] = useState(0);
  const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("latest");
  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "inactive">("all");
  const [unitsMap, setUnitsMap] = useState<Record<number, string>>({});
  const PAGE_SIZE = 10;
  const activeRequestRef = useRef(0);

  // Sync tab state with URL path
  useEffect(() => {
    const tab = getTabFromPath(location.pathname);
    setActiveTab(tab);
  }, [location.pathname]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBulkMaterialModalOpen, setIsBulkMaterialModalOpen] = useState(false);
  const [bulkMaterialMode, setBulkMaterialMode] = useState<"file" | "json">("file");
  const [templateFormat, setTemplateFormat] = useState<"xlsx" | "csv">("xlsx");
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [viewingItem, setViewingItem] = useState<any>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<MasterEntity | null>(null);

  // Fetch all units for mapping IDs to Names (e.g. for Activity default_unit_id)
  useEffect(() => {
    masterService.getEntities("units", "").then(units => {
      const map: Record<number, string> = {};
      units.forEach(u => {
        map[u.id] = u.name;
      });
      setUnitsMap(map);
    }).catch(err => console.error("Failed to fetch units for mapping:", err));
  }, []);

  const fetchMasterData = useCallback(async () => {
    const requestId = ++activeRequestRef.current;
    setIsLoading(true);
    try {
      const tagMap: Record<string, string> = {
        "Material": "MATERIAL",
        "Labour": "LABOR",
        "Activity": "ACTIVITY",
        "Unit": "UNIT"
      };

      const endpointMap: Record<string, "units" | "labour-types" | "activity-types" | "materials"> = {
        "Material": "materials",
        "Labour": "labour-types",
        "Activity": "activity-types",
        "Unit": "units"
      };

      const statsPromise = masterService.getMasterStats().catch(() => null);
      let data: MasterEntity[] = [];

      if (activeTab !== "All" && endpointMap[activeTab]) {
        // Fetch specific entity list & stats in parallel
        const rawData = await masterService.getEntities(endpointMap[activeTab], searchTerm);
        // Ensure system_tag is present as modal logic depends on it
        data = rawData.map(item => ({
          ...item,
          system_tag: tagMap[activeTab]
        }));
      } else {
        // Fetch from specific endpoints to ensure full details including is_active status
        try {
          const [materials, labours, activities, units] = await Promise.all([
            masterService.getEntities("materials", searchTerm).catch(() => []),
            masterService.getEntities("labour-types", searchTerm).catch(() => []),
            masterService.getEntities("activity-types", searchTerm).catch(() => []),
            masterService.getEntities("units", searchTerm).catch(() => []),
          ]);
          data = [
            ...materials.map(m => ({ ...m, system_tag: "MATERIAL" })),
            ...labours.map(l => ({ ...l, system_tag: "LABOR" })),
            ...activities.map(a => ({ ...a, system_tag: "ACTIVITY" })),
            ...units.map(u => ({ ...u, system_tag: "UNIT" })),
          ];
        } catch {
          data = await masterService.getAllMasterData(searchTerm, "");
        }
      }

      // Ignore stale response if another request has started
      if (requestId !== activeRequestRef.current) return;

      setItems(data);

      const sysStats = await statsPromise;
      if (sysStats && requestId === activeRequestRef.current) {
        setStats(sysStats);
      }
    } catch (error) {
      if (requestId === activeRequestRef.current) {
        console.error("Master Data Fetch Error:", error);
        toast.error("Failed to load master data. Individual endpoints are being checked.");
      }
    } finally {
      if (requestId === activeRequestRef.current) {
        setIsLoading(false);
      }
    }
  }, [activeTab, searchTerm]);

  useEffect(() => {
    setCurrentPage(0);
  }, [activeTab, searchTerm, sortOrder]);

  const filteredAndSortedItems = useMemo(() => {
    const tagMap: Record<string, string> = {
      "Material": "MATERIAL",
      "Labour": "LABOR",
      "Activity": "ACTIVITY",
      "Unit": "UNIT"
    };

    let result = [...items];

    // Filter by active tab (guard against stale data from previous tab)
    if (activeTab !== "All" && tagMap[activeTab]) {
      result = result.filter(item => item.system_tag === tagMap[activeTab]);
    }

    // Active/Inactive filter dropdown
    if (activeFilter === "active") {
      result = result.filter(item => (item as any).is_active !== false && (item as any).is_active !== "false");
    } else if (activeFilter === "inactive") {
      result = result.filter(item => (item as any).is_active === false || (item as any).is_active === "false");
    }

    // Client-side search
    if (searchTerm.trim()) {
      const term = searchTerm.trim().toLowerCase();
      result = result.filter(item =>
        (item.name || "").toLowerCase().includes(term) ||
        (item.unique_code || "").toLowerCase().includes(term) ||
        (item.category || "").toLowerCase().includes(term)
      );
    }

    // Sort by id:
    // "latest" = newest (highest id) first, "oldest" = oldest (lowest id) first
    result.sort((a, b) => {
      const aVal = Number(a.id) || 0;
      const bVal = Number(b.id) || 0;
      return sortOrder === "latest" ? bVal - aVal : aVal - bVal;
    });
    return result;
  }, [items, sortOrder, activeFilter, activeTab, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedItems.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages - 1);
  const pagedItems = filteredAndSortedItems.slice(
    safePage * PAGE_SIZE,
    (safePage + 1) * PAGE_SIZE
  );

  useEffect(() => {
    fetchMasterData();
  }, [fetchMasterData]);

  const handleCreateOrUpdate = async (data: any) => {
    try {
      const pluralMap: Record<string, "units" | "labour-types" | "activity-types" | "materials"> = {
        "Material": "materials",
        "Labour": "labour-types",
        "Activity": "activity-types",
        "Unit": "units"
      };

      // Generic entity mapping for PUT/DELETE - some backends expect singular or specific tags
      const entityMap: Record<string, string> = {
        "Material": "materials",
        "Labour": "labour-types",
        "Activity": "activity-types",
        "Unit": "units"
      };

      const pluralType = pluralMap[data.type] || "materials";
      const entityType = entityMap[data.type] || "materials";

      // Clean data for API - remove frontend-only fields and read-only metadata
      const { type, system_tag, id, unique_code, unit_name, created_at, updated_at, ...apiData } = data;
      if (apiData.skill_category) {
        apiData.skill_category = String(apiData.skill_category).replace(/\s+/g, '');
      }

      if (editingItem) {
        await masterService.updateEntity(entityType, editingItem.id, apiData);
        toast.success("Entity updated successfully!");
        // Retain user's current filter selection
      } else {
        await masterService.createEntity(pluralType, apiData);
        toast.success("New entity added to master data!");
        setSortOrder("latest"); // ensure new entry appears first
      }
      fetchMasterData();
      setIsModalOpen(false);
      setEditingItem(null);
    } catch (error: any) {
      let errMsg = "Failed to save master entity";
      if (error?.response?.data?.detail) {
        const detail = error.response.data.detail;
        if (Array.isArray(detail)) {
          errMsg = detail[0].msg || errMsg;
        } else if (typeof detail === "string") {
          errMsg = detail;
        }
      }
      toast.error(errMsg);
    }
  };

  const handleDelete = async () => {
    if (itemToDelete) {
      try {
        const entityMap: Record<string, string> = {
          "MATERIAL": "materials",
          "LABOR": "labour-types",
          "ACTIVITY": "activity-types",
          "UNIT": "units"
        };
        const entityType = entityMap[itemToDelete.system_tag || ""] || "materials";
        await masterService.deleteEntity(entityType, itemToDelete.id);
        toast.success("Entity removed from master data.");
        fetchMasterData();
        setIsDeleteModalOpen(false);
        setItemToDelete(null);
      } catch (error) {
        toast.error("Failed to delete master entity");
      }
    }
  };

  const downloadSchema = () => {
    const includeSystemTag = activeTab !== "Unit";
    const headers = includeSystemTag
      ? ["Entity Name", "Unique Code", "Category", "System Tag"]
      : ["Entity Name", "Unique Code", "Category"];
    const rows = items.map(item =>
      includeSystemTag
        ? [item.name, item.unique_code, item.category, item.system_tag || ""]
        : [item.name, item.unique_code, item.category]
    );

    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Master_Data_Schema_${activeTab}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Schema downloaded successfully!");
  };

  const downloadMaterialTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      const blob = await masterService.downloadMaterialBulkTemplate(templateFormat);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `material_master_template.${templateFormat}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error: unknown) {
      const candidate = error as {
        response?: { data?: { detail?: unknown } };
        message?: string;
      } | null;
      const detail = candidate?.response?.data?.detail;
      toast.error(typeof detail === "string" ? detail : candidate?.message || "Failed to download the Material Master template.");
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  if (isLoading && items.length === 0) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-50">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <>
      <Navbar
        title={`${activeTab === "All" ? "Master Data Console" : `${activeTab} Master`}`}
        breadcrumb={["Admin", "Master Data", activeTab === "All" ? "" : activeTab].filter(Boolean)}
      />

      <PageTransition key={location.pathname} className="p-6 bg-slate-50 min-h-screen">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">System Master Data</h1>
            <p className="text-slate-500 text-sm">Manage reusable data entities across the entire platform.</p>
          </div>
          <div className="flex gap-2">
            {activeTab === "Material" && (
              <>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Material template format"
                    value={templateFormat}
                    onChange={(event) => setTemplateFormat(event.target.value as "xlsx" | "csv")}
                    className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm text-slate-700"
                  >
                    <option value="xlsx">XLSX</option>
                    <option value="csv">CSV</option>
                  </select>
                  <button
                    type="button"
                    onClick={downloadMaterialTemplate}
                    disabled={isDownloadingTemplate}
                    className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50 disabled:opacity-50"
                  >
                    {isDownloadingTemplate ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    Download Template
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBulkMaterialMode("file");
                    setIsBulkMaterialModalOpen(true);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50"
                >
                  <Upload className="h-4 w-4" />
                  Upload Excel/CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkMaterialMode("json");
                    setIsBulkMaterialModalOpen(true);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50"
                >
                  <FileJson className="h-4 w-4" />
                  Bulk Create JSON
                </button>
              </>
            )}
            <button
              onClick={downloadSchema}
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 shadow-sm transition-all"
            >
              Download Schema
            </button>
            <button
              onClick={() => {
                setEditingItem(null);
                setIsModalOpen(true);
              }}
              className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all"
            >
              {activeTab === 'All' ? '+ New Entry' : activeTab === 'Material' ? '+ Create Material Master' : `+ Create ${activeTab}`}
            </button>
          </div>
        </div>

        {/* Master Data Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <StatCard title="Materials" value={(stats.total_materials || 0).toString()} sub="Active SKUs" accent="text-primary" />
          <StatCard title="Labour Types" value={(stats.total_labour_types || 0).toString()} sub="Specialized roles" accent="text-violet-500" />
          <StatCard title="Activity Types" value={(stats.total_activity_types || 0).toString()} sub="Standard procedures" accent="text-amber-500" />
          <StatCard title="Units" value={(stats.total_units || 0).toString()} sub="Measurement metrics" accent="text-emerald-500" />
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden min-h-[400px] flex flex-col relative">
          <div className="p-4 border-b border-slate-50 flex items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-4 flex-1">
              <div className="relative flex-1 max-w-sm w-full">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </span>
                <input
                  type="text"
                  placeholder="Search by name or code..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                />
              </div>
              <SortDropdown value={sortOrder} onChange={setSortOrder} />
              <select
                value={activeFilter}
                onChange={e => setActiveFilter(e.target.value as "all" | "active" | "inactive")}
                className="px-3 py-2.5 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all cursor-pointer shadow-sm hover:border-slate-300 outline-none"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="flex gap-2">
              {["All", "Material", "Labour", "Activity", "Unit"].map((tab) => (
                <button
                  key={tab}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${activeTab === tab ? "bg-primary text-white shadow-md shadow-primary/20" : "bg-slate-100 text-slate-500 hover:bg-slate-200"}`}
                  onClick={() => {
                    const paths: Record<string, string> = {
                      "All": "/admin/master-data",
                      "Material": "/admin/master-data/materials",
                      "Labour": "/admin/master-data/labour",
                      "Activity": "/admin/master-data/activities",
                      "Unit": "/admin/master-data/units"
                    };
                    navigate(paths[tab]);
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto flex-1 relative">
            {isLoading && items.length > 0 && <div className="absolute inset-0 bg-white/50 z-10 flex items-center justify-center"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>}
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-100 text-slate-800 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200">
                  <th className="px-6 py-4">Entity Name</th>
                  <th className="px-6 py-4">Unique Code</th>
                  <th className="px-6 py-4">Category</th>
                  <th className="px-6 py-4 text-center">Is Active</th>
                  {activeTab !== "Unit" && <th className="px-6 py-4">System Tag</th>}
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {pagedItems.map((item) => (
                  <tr key={`${item.system_tag}-${item.id}`} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="px-6 py-4">
                      <span className="font-bold text-slate-700 group-hover:text-primary transition-colors">{item.name}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs font-mono font-bold text-slate-500 bg-slate-50 px-2 py-1 rounded border border-slate-100">{item.unique_code}</span>
                    </td>
                    <td className="px-6 py-4 text-xs font-semibold text-slate-500">{item.category}</td>
                    <td className="px-6 py-4 text-center">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        (item as any).is_active !== false && (item as any).is_active !== "false"
                          ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                          : "bg-rose-50 text-rose-600 border border-rose-200"
                      }`}>
                        {(item as any).is_active !== false && (item as any).is_active !== "false" ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    {activeTab !== "Unit" && (
                      <td className="px-6 py-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${item.system_tag === "MATERIAL" ? "bg-blue-50 text-blue-600" :
                          item.system_tag === "LABOR" ? "bg-violet-50 text-violet-600" :
                            item.system_tag === "ACTIVITY" ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"
                          }`}>
                          {item.system_tag}
                        </span>
                      </td>
                    )}
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <button
                          onClick={() => {
                            setViewingItem(item);
                            setIsViewModalOpen(true);
                          }}
                          className="p-1.5 text-slate-400 hover:text-primary transition-all duration-200"
                          title="View Details"
                        >
                          <Eye className="w-4.5 h-4.5" strokeWidth={1.5} />
                        </button>
                        <button
                          onClick={() => {
                            setEditingItem({
                              ...item,
                              type: item.system_tag === "MATERIAL" ? "Material" :
                                item.system_tag === "LABOR" ? "Labour" :
                                  item.system_tag === "ACTIVITY" ? "Activity" : "Unit"
                            });
                            setIsModalOpen(true);
                          }}
                          className="p-1.5 text-slate-400 hover:text-amber-500 transition-all duration-200"
                          title="Edit Entity"
                        >
                          <Edit2 className="w-4.5 h-4.5" strokeWidth={1.5} />
                        </button>
                        <button
                          onClick={() => {
                            setItemToDelete(item);
                            setIsDeleteModalOpen(true);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-500 transition-all duration-200"
                          title="Delete"
                        >
                          <Trash2 className="w-4.5 h-4.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {items.length === 0 && !isLoading && (
            <div className="p-20 text-center">
              <p className="text-slate-400 font-medium">No master data matches your search.</p>
            </div>
          )}

          {/* Pagination Controls */}
          {!isLoading && (
            <Pagination
              currentPage={safePage}
              totalItems={filteredAndSortedItems.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
              label="Records"
            />
          )}
        </div>
      </PageTransition>

      {/* Specialized Modals */}
      {((editingItem?.system_tag === "MATERIAL") || (activeTab === "Material" && !editingItem) || (activeTab === "All" && !editingItem)) && (
        <CreateMaterialModal
          isOpen={isModalOpen}
          onClose={() => { setIsModalOpen(false); setEditingItem(null); }}
          onSubmit={handleCreateOrUpdate}
          initialData={editingItem}
        />
      )}

      {((editingItem?.system_tag === "LABOR") || (activeTab === "Labour" && !editingItem)) && (
        <CreateLabourModal
          isOpen={isModalOpen}
          onClose={() => { setIsModalOpen(false); setEditingItem(null); }}
          onSubmit={handleCreateOrUpdate}
          initialData={editingItem}
        />
      )}

      {((editingItem?.system_tag === "ACTIVITY") || (activeTab === "Activity" && !editingItem)) && (
        <CreateActivityModal
          isOpen={isModalOpen}
          onClose={() => { setIsModalOpen(false); setEditingItem(null); }}
          onSubmit={handleCreateOrUpdate}
          initialData={editingItem}
        />
      )}

      {((editingItem?.system_tag === "UNIT") || (activeTab === "Unit" && !editingItem)) && (
        <CreateUnitModal
          isOpen={isModalOpen}
          onClose={() => { setIsModalOpen(false); setEditingItem(null); }}
          onSubmit={handleCreateOrUpdate}
          initialData={editingItem}
        />
      )}

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setItemToDelete(null);
        }}
        onConfirm={handleDelete}
        title="Delete Master Entity"
        message="Are you sure you want to remove this entity from master data? This may affect linked projects and reports."
        confirmText="Delete Entity"
        type="danger"
      />

      <MasterDataDetailsModal
        isOpen={isViewModalOpen}
        onClose={() => {
          setIsViewModalOpen(false);
          setViewingItem(null);
        }}
        item={viewingItem}
        unitsMap={unitsMap}
      />

      <BulkMaterialMasterModal
        isOpen={isBulkMaterialModalOpen}
        onClose={() => setIsBulkMaterialModalOpen(false)}
        onImported={fetchMasterData}
        mode={bulkMaterialMode}
      />
    </>
  );
};

export default MasterDataPage;

