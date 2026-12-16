import { useState, useEffect, useMemo } from "react";
import Navbar from "../../../components/common/Navbar";
import PageTransition from "../../../components/common/PageTransition";
import ConfirmModal from "../../../components/common/ConfirmModal";
import Pagination from "../../../components/common/Pagination";
import toast from "react-hot-toast";
import { Plus, Edit2, Trash2, Eye, Search } from "lucide-react";
import { useAuth } from "../../../context/AuthContext";
import { workOrderService, type WorkOrder } from "../../../services/workOrderService";
import { projectService } from "../../../services/projectService";
import { useProject } from "../../../context/ProjectContext";
import { contractorService } from "../../../services/contractorService";
import { boqService } from "../../../services/boqService";
import { CustomSelect } from "../../../components/common/CustomDropdown";
import { formatApiError } from "../../../utils/apiError";

const WorkOrdersPage = () => {
  const { user } = useAuth();
  const { selectedProjectId: projectId } = useProject();

  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [contractors, setContractors] = useState<any[]>([]);
  const [modalContractors, setModalContractors] = useState<any[]>([]);
  const [modalBoqs, setModalBoqs] = useState<any[]>([]);
  const [boqMap, setBoqMap] = useState<Record<number, string>>({});
  const [boqCacheByProject, setBoqCacheByProject] = useState<Record<number, any[]>>({});

  const [isLoading, setIsLoading] = useState(true);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedViewOrder, setSelectedViewOrder] = useState<WorkOrder | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const handleWorkOrderMutationError = (error: unknown, fallback: string) => {
    const apiError = error as { response?: { data?: { detail_raw?: unknown; detail?: unknown } } };
    const detail = apiError?.response?.data?.detail_raw ?? apiError?.response?.data?.detail;
    if (Array.isArray(detail)) {
      const backendErrors: Record<string, string> = {};
      detail.forEach((item: unknown) => {
        const validationError = item && typeof item === "object"
          ? item as { loc?: unknown; msg?: unknown; message?: unknown }
          : null;
        const path = Array.isArray(validationError?.loc)
          ? validationError.loc.filter((part) => part !== "body").map(String)
          : [];
        const field = path[path.length - 1];
        const message = validationError?.msg || validationError?.message;
        if (field && message) backendErrors[field] = String(message);
      });
      if (Object.keys(backendErrors).length > 0) {
        setFormErrors((prev) => ({ ...prev, ...backendErrors }));
      }
    }
    toast.error(formatApiError(error, fallback));
  };

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const filteredWorkOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return workOrders.filter((order) => {
      const matchesStatus = statusFilter === "ALL" ||
        (order.status || "").replace(/_/g, " ").toUpperCase() === statusFilter;
      const matchesSearch = !query ||
        order.work_order_number?.toLowerCase().includes(query) ||
        order.work_description?.toLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [workOrders, searchQuery, statusFilter]);
  const paginatedWorkOrders = filteredWorkOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const [selectedOrder, setSelectedOrder] = useState<WorkOrder | null>(null);
  const [formData, setFormData] = useState<any>({
    project_id: "",
    contractor_id: "",
    boq_id: "",
    start_date: "",
    end_date: "",
    payment_terms: "",
    work_description: "",
    total_quantity: 0,
    completed_quantity: 0,
    rate: 0,
    status: "Pending"
  });


  const fetchProjects = async () => {
    try {
      const assigned = await projectService.getAssignedProjects(Number(user?.id) || 1);
      setProjects(assigned);
    } catch (err) {
      console.error("Error fetching projects", err);
    }
  };

  const extractFlatBoqs = (list: any[]): any[] => {
    const out: any[] = [];
    list.forEach((b) => {
      if (!b) return;
      out.push(b);
      if (Array.isArray(b.items)) out.push(...extractFlatBoqs(b.items));
      if (Array.isArray(b.boq_items)) out.push(...extractFlatBoqs(b.boq_items));
    });
    return out;
  };

  const getResolvedBoqLabel = (b: any): string =>
    b?.item_name || b?.item_description || b?.boq_name || b?.boq_item_name || b?.name || b?.description || b?.title || "";

  const loadBoqsForProjects = async (projectIds: number[], boqIds: number[] = []) => {
    const uniquePids = Array.from(new Set(projectIds.filter((pid) => pid > 0 && !boqCacheByProject[pid])));
    const nextEntries: Record<number, string> = {};

    if (uniquePids.length > 0) {
      try {
        const results = await Promise.all(
          uniquePids.map((pid) =>
            boqService.getBoqsByProject(pid).then((items) => ({ pid, items: extractFlatBoqs(Array.isArray(items) ? items : []) })).catch(() => ({ pid, items: [] }))
          )
        );
        setBoqCacheByProject((prev) => {
          const next = { ...prev };
          results.forEach(({ pid, items }) => { next[pid] = items; });
          return next;
        });
        results.forEach(({ items }) => {
          items.forEach((b: any) => {
            const bid = Number(b.id ?? b.boq_id ?? 0);
            const bName = getResolvedBoqLabel(b);
            if (bid > 0 && bName) nextEntries[bid] = bName;
          });
        });
      } catch {
        // ignore non-blocking BOQ lookup error
      }
    }

    const missingBoqIds = Array.from(
      new Set(boqIds.filter((bid) => bid > 0 && !boqMap[bid] && !nextEntries[bid]))
    );
    if (missingBoqIds.length > 0) {
      try {
        const singleResults = await Promise.all(
          missingBoqIds.map((bid) => boqService.getBoqById(bid).catch(() => null))
        );
        singleResults.forEach((b: any, idx) => {
          if (!b) return;
          const bid = Number(b.id ?? b.boq_id ?? missingBoqIds[idx] ?? 0);
          const bName = getResolvedBoqLabel(b);
          if (bid > 0 && bName) nextEntries[bid] = bName;
        });
      } catch {
        // ignore non-blocking single BOQ lookup error
      }
    }

    if (Object.keys(nextEntries).length > 0) {
      setBoqMap((prev) => ({ ...prev, ...nextEntries }));
    }
  };

  const loadWorkOrders = async () => {
    try {
      const data = await workOrderService.getWorkOrders({ project_id: projectId || undefined });
      setWorkOrders(data);
      const pids = (Array.isArray(data) ? data : []).map((w: WorkOrder) => Number(w.project_id)).filter((pid: number) => pid > 0);
      if (projectId) pids.push(Number(projectId));
      const bids = (Array.isArray(data) ? data : []).map((w: WorkOrder) => Number(w.boq_id)).filter((bid: number) => bid > 0);
      loadBoqsForProjects(pids, bids);
    } catch (error) {
      toast.error("Failed to load work orders");
    } finally {
      setIsLoading(false);
    }
  };

  const loadContractors = async (projId: number | 'all') => {
    try {
      const data = projId === 'all' ? await contractorService.getContractors() : await contractorService.getContractorsByProject(projId as number);
      setContractors(data);
    } catch (error) {
      console.error("Failed to fetch contractors", error);
    }
  };

  const loadModalContractors = async (projId: number) => {
    try {
      if (!projId || String(projId) === 'all') {
        setModalContractors([]);
        return;
      }
      const data = await contractorService.getContractorsByProject(projId);
      setModalContractors(data);
    } catch (error) {
      setModalContractors([]);
      console.error("Failed to fetch modal contractors", error);
    }
  };

  useEffect(() => {
    fetchProjects();
    loadWorkOrders();
    if (projectId) {
      loadContractors(projectId as any);
    }
  }, [projectId]);

  // Load modal contractors & BOQ items when modal project_id changes globally or locally
  useEffect(() => {
    if (formData.project_id && (isCreateModalOpen || isEditModalOpen)) {
      const pid = Number(formData.project_id);
      loadModalContractors(pid);
      if (boqCacheByProject[pid]) {
        setModalBoqs(boqCacheByProject[pid]);
      } else {
        boqService.getBoqsByProject(pid)
          .then((res) => {
            const list = Array.isArray(res) ? res : [];
            setModalBoqs(list);
            setBoqCacheByProject((prev) => ({ ...prev, [pid]: list }));
            setBoqMap((prev) => {
              const next = { ...prev };
              list.forEach((b: any) => {
                const bid = Number(b.id ?? b.boq_id ?? 0);
                const bName = b.item_name || b.name || b.description || "";
                if (bid > 0 && bName) next[bid] = bName;
              });
              return next;
            });
          })
          .catch(() => setModalBoqs([]));
      }
    }
  }, [formData.project_id, isCreateModalOpen, isEditModalOpen]);

  const handleView = async (id: number) => {
    const cachedOrder = workOrders.find((w) => Number(w.id) === Number(id));
    if (cachedOrder) {
      setSelectedViewOrder(cachedOrder);
      setIsViewModalOpen(true);
      // Silently refresh details in background without blocking modal render
      workOrderService.getWorkOrder(id)
        .then((freshOrder) => {
          setSelectedViewOrder((prev) => (prev && Number(prev.id) === Number(id) ? freshOrder : prev));
        })
        .catch(() => { });
      return;
    }

    const toastId = toast.loading("Loading details...");
    try {
      const freshOrder = await workOrderService.getWorkOrder(id);
      setSelectedViewOrder(freshOrder);
      setIsViewModalOpen(true);
      toast.dismiss(toastId);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load work order details", { id: toastId });
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev: any) => ({
      ...prev,
      [name]: ["project_id", "contractor_id", "boq_id", "total_quantity", "completed_quantity", "rate"].includes(name) ? (value === "" ? "" : Number(value)) : value,
      ...(name === "project_id" ? { contractor_id: "", boq_id: "" } : {}),
    }));
    if (formErrors[name]) {
      setFormErrors(prev => {
        const updated = { ...prev };
        delete updated[name];
        return updated;
      });
    }
  };

  const validateWorkOrder = (requireDates: boolean = false) => {
    const errors: Record<string, string> = {};
    if (!formData.project_id) {
      errors.project_id = "Project is required";
    }
    if (requireDates) {
      if (!formData.start_date) {
        errors.start_date = "Start Date is required";
      }
      if (!formData.end_date) {
        errors.end_date = "End Date is required";
      }
    }
    if (!formData.work_description || !String(formData.work_description).trim()) {
      errors.work_description = "Work Description is required";
    }
    const totalQty = Number(formData.total_quantity);
    if (formData.total_quantity === "" || formData.total_quantity === null || formData.total_quantity === undefined || isNaN(totalQty) || totalQty <= 0) {
      errors.total_quantity = "Total Qty: Must be greater than 0.";
    }
    const rateVal = Number(formData.rate);
    if (formData.rate === "" || formData.rate === null || formData.rate === undefined || isNaN(rateVal) || rateVal <= 0) {
      errors.rate = "Rate (₹): Must be greater than 0.";
    }
    if (formData.start_date && formData.end_date && formData.end_date < formData.start_date) {
      errors.end_date = "End Date cannot be earlier than Start Date.";
    }
    const completedQty = Number(formData.completed_quantity);
    if (!Number.isFinite(completedQty) || completedQty < 0) {
      errors.completed_quantity = "Completed Qty must be zero or greater.";
    }
    const normalizedStatus = String(formData.status || "").trim().toLowerCase().replace(/_/g, " ");
    const validStatuses = ["pending", "assigned", "in progress", "completed", "on hold", "cancelled"];
    if (!validStatuses.includes(normalizedStatus)) {
      errors.status = "Choose a valid work order status.";
    } else if (normalizedStatus === "completed" && completedQty < totalQty) {
      errors.status = `Completed Qty (${completedQty}) must be at least Total Qty (${totalQty}) before completing the work order.`;
    } else if (normalizedStatus === "assigned" && completedQty > 0) {
      errors.status = "A work order with completed quantity cannot be set to Assigned.";
    }
    setFormErrors(errors);
    return { isValid: Object.keys(errors).length === 0, errors };
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const { isValid, errors } = validateWorkOrder(true);
    if (!isValid) {
      const messages = Object.values(errors).filter(Boolean);
      toast.error(messages.length > 0 ? messages.join(" | ") : "Please resolve the validation errors");
      return;
    }
    try {
      const payload = {
        ...formData,
        contractor_id: formData.contractor_id ? Number(formData.contractor_id) : null,
        boq_id: formData.boq_id ? Number(formData.boq_id) : null,
        start_date: formData.start_date || null,
        end_date: formData.end_date || null,
        payment_terms: formData.payment_terms?.trim() || null,
      };
      await workOrderService.createWorkOrder(payload);
      toast.success("Work order created successfully");
      setIsCreateModalOpen(false);
      loadWorkOrders();
    } catch (error: any) {
      handleWorkOrderMutationError(error, "Failed to create work order");
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { isValid, errors } = validateWorkOrder();
    if (!isValid) {
      const messages: string[] = [];
      if (errors.total_quantity) messages.push(errors.total_quantity);
      if (errors.rate) messages.push(errors.rate);
      toast.error(messages.length > 0 ? messages.join(" | ") : "Please resolve the validation errors");
      return;
    }
    try {
      if (!selectedOrder) return;
      const payload = {
        ...formData,
        contractor_id: formData.contractor_id ? Number(formData.contractor_id) : null,
        boq_id: formData.boq_id ? Number(formData.boq_id) : null,
        start_date: formData.start_date || null,
        end_date: formData.end_date || null,
        payment_terms: formData.payment_terms?.trim() || null,
      };
      await workOrderService.updateWorkOrder(selectedOrder.id, payload);
      toast.success("Work order updated successfully");
      setIsEditModalOpen(false);
      loadWorkOrders();
    } catch (error: any) {
      handleWorkOrderMutationError(error, "Failed to update work order");
    }
  };

  const handleDelete = async () => {
    if (!selectedOrder) return;
    try {
      await workOrderService.deleteWorkOrder(selectedOrder.id);
      toast.success("Work order deleted");
      setIsDeleteModalOpen(false);
      loadWorkOrders();
    } catch (error) {
      toast.error("Failed to delete work order");
    }
  };

  const openEdit = (order: WorkOrder) => {
    setSelectedOrder(order);
    setFormErrors({});
    setFormData({
      project_id: order.project_id,
      contractor_id: order.contractor_id || "",
      boq_id: order.boq_id || "",
      start_date: order.start_date || "",
      end_date: order.end_date || "",
      payment_terms: order.payment_terms || "",
      work_description: order.work_description,
      total_quantity: order.total_quantity,
      completed_quantity: order.completed_quantity || 0,
      rate: order.rate,
      status: order.status || "Pending"
    });
    setIsEditModalOpen(true);
  };

  const openDelete = (order: WorkOrder) => {
    setSelectedOrder(order);
    setIsDeleteModalOpen(true);
  };

  return (
    <div className="flex-1 bg-slate-50 min-h-screen">
      <Navbar title="Work Orders" />
      <PageTransition>
        <div className="p-6 w-full mx-auto space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 font-outfit">Work Orders</h1>
              <p className="text-sm text-slate-500 font-inter mt-1">
                Manage and track contractor work assignments.
              </p>
            </div>
            <button
              onClick={() => {
                setFormErrors({});
                setFormData({
                  project_id: "",
                  contractor_id: "",
                  boq_id: "",
                  start_date: "",
                  end_date: "",
                  payment_terms: "",
                  work_description: "",
                  total_quantity: "",
                  completed_quantity: 0,
                  rate: "",
                  status: "Pending"
                });
                setIsCreateModalOpen(true);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-sm font-medium font-inter transition-colors flex items-center gap-2 shadow-sm shadow-blue-200"
            >
              <Plus className="w-4 h-4" />
              Create Work Order
            </button>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search by Work Order Name or description..."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all placeholder:text-slate-400"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter work orders by status"
              className="w-full sm:w-48 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-blue-500 transition-all font-medium text-slate-600"
            >
              <option value="ALL">All Status</option>
              <option value="IN PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="ASSIGNED">Assigned</option>
            </select>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left font-inter">
                <thead>
                  <tr className="bg-slate-50/50 text-slate-600 text-[10px] font-bold uppercase tracking-widest border-b border-slate-50">
                    <th className="px-4 py-3 whitespace-nowrap font-bold">Project</th>
                    <th className="px-4 py-3 whitespace-nowrap font-bold">Contractor</th>
                    <th className="px-4 py-3 min-w-[200px] font-bold">Work Description</th>
                    <th className="px-4 py-3 whitespace-nowrap font-bold">Total Quantity</th>
                    <th className="px-4 py-3 whitespace-nowrap font-bold">Completed Qty</th>
                    <th className="px-4 py-3 whitespace-nowrap font-bold">Rate</th>
                    <th className="px-4 py-3 whitespace-nowrap font-bold">Total Amount</th>
                    <th className="px-4 py-3 whitespace-nowrap font-bold">Start Date</th>
                    <th className="px-4 py-3 whitespace-nowrap font-bold">End Date</th>
                    <th className="px-4 py-3 whitespace-nowrap font-bold">BOQ</th>
                    <th className="px-4 py-3 whitespace-nowrap font-bold">Status</th>
                    <th className="px-4 py-3 whitespace-nowrap text-right font-bold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {isLoading ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-12 text-center text-slate-400 text-sm">Loading work orders...</td>
                    </tr>
                  ) : filteredWorkOrders.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-4 py-12 text-center text-slate-400 text-sm">
                        {workOrders.length === 0 ? "No work orders found. Create one to get started." : "No work orders match your search or status filter."}
                      </td>
                    </tr>
                  ) : (
                    paginatedWorkOrders.map((order) => {
                      const projectName = projects.find(p => p.id === order.project_id)?.name || `Project #${order.project_id}`;
                      const contractorName = order.contractor_id ? (contractors.find(c => c.id === order.contractor_id)?.name || `Contractor #${order.contractor_id}`) : <span className="text-slate-400 italic">Unassigned</span>;
                      const boqName = order.boq_id ? ((order as any).boq_name || (order as any).boq_item_name || boqMap[Number(order.boq_id)] || "") : "";
                      return (
                        <tr key={order.id} className="hover:bg-slate-50/50 transition-colors group">
                          <td className="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">{projectName}</td>
                          <td className="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">{contractorName}</td>
                          <td className="px-4 py-3 text-sm text-slate-700">{order.work_description}</td>
                          <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">{order.total_quantity}</td>
                          <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">{order.completed_quantity || 0}</td>
                          <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">{order.rate}</td>
                          <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">{order.total_amount || (order.total_quantity * order.rate)}</td>
                          <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">{order.start_date || "—"}</td>
                          <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">{order.end_date || "—"}</td>
                          <td className="px-4 py-3 text-sm text-slate-700 whitespace-nowrap">
                            {boqName ? (
                              <span className="inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-semibold">
                                {boqName}
                              </span>
                            ) : "—"}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${order.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' :
                              order.status === 'In Progress' ? 'bg-blue-100 text-blue-700' :
                                'bg-amber-100 text-amber-700'
                              }`}>
                              {order.status || 'Pending'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2">
                              <button onClick={() => handleView(order.id)} className="p-1.5 text-slate-600 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors" title="View">
                                <Eye className="w-4 h-4" />
                              </button>
                              <button onClick={() => openEdit(order)} className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors" title="Edit">
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button onClick={() => openDelete(order)} className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* ── Pagination Controls ── */}
            {!isLoading && (
              <Pagination
                currentPage={Math.max(0, currentPage - 1)}
                totalItems={filteredWorkOrders.length}
                pageSize={itemsPerPage}
                onPageChange={(page) => setCurrentPage(page + 1)}
                label="Work Orders"
              />
            )}
          </div>
        </div>
      </PageTransition>

      {/* CREATE MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm" onClick={() => setIsCreateModalOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto flex flex-col font-inter" onClick={e => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-lg font-bold text-slate-900 font-outfit">Create Work Order</h3>
              <button onClick={() => setIsCreateModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleCreate} noValidate className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Project <span className="text-rose-500">*</span></label>
                <select name="project_id" required value={formData.project_id} onChange={(e) => handleInputChange(e)} className={`w-full h-[42px] bg-slate-50 border ${formErrors.project_id ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl px-4 text-sm outline-none focus:border-blue-500 transition-colors`}>
                  <option value="">Select Project</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                {formErrors.project_id && <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.project_id}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Contractor</label>
                  <select name="contractor_id" value={formData.contractor_id} onChange={handleInputChange} className="w-full h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-4 text-sm outline-none focus:border-blue-500 transition-colors">
                    <option value="">Unassigned (Optional)</option>
                    {modalContractors.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">BOQ Item (Optional)</label>
                  <CustomSelect
                    value={formData.boq_id}
                    onChange={(val) => setFormData((prev: any) => ({ ...prev, boq_id: val === "" || val === null || val === undefined ? "" : String(val) }))}
                    options={[
                      { id: "", label: "-- None --" },
                      ...modalBoqs.map((b: any) => ({
                        id: String(b.id),
                        label: `${getResolvedBoqLabel(b) || "BOQ Item"}${b.unit ? ` (${b.unit})` : ""}`,
                      })),
                    ]}
                    placeholder="-- None --"
                    searchable={modalBoqs.length > 6}
                    placement="bottom"
                    maxHeight="max-h-48"
                    portal
                    triggerClassName="!h-[42px] !py-0 !px-4 !text-sm !rounded-xl !bg-slate-50 !border-slate-200"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Start Date <span className="text-rose-500">*</span></label>
                  <input type="date" name="start_date" required value={formData.start_date} onChange={handleInputChange} className={`w-full h-[42px] bg-slate-50 border ${formErrors.start_date ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl px-4 text-sm outline-none focus:border-blue-500 transition-colors`} />
                  {formErrors.start_date && <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.start_date}</p>}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">End Date <span className="text-rose-500">*</span></label>
                  <input type="date" name="end_date" required min={formData.start_date || undefined} value={formData.end_date} onChange={handleInputChange} className={`w-full h-[42px] bg-slate-50 border ${formErrors.end_date ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl px-4 text-sm outline-none focus:border-blue-500 transition-colors`} />
                  {formErrors.end_date && <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.end_date}</p>}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Payment Terms</label>
                <input type="text" name="payment_terms" value={formData.payment_terms} onChange={handleInputChange} placeholder="e.g. Net 30 Days / Milestone-based" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Work Description <span className="text-rose-500">*</span></label>
                <textarea name="work_description" required value={formData.work_description} onChange={handleInputChange} className={`w-full bg-slate-50 border ${formErrors.work_description ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors`} rows={2} placeholder="Describe the scope of work..." />
                {formErrors.work_description && <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.work_description}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Total Qty <span className="text-rose-500">*</span></label>
                  <input
                    type="number"
                    name="total_quantity"
                    min="0.01"
                    step="any"
                    required
                    value={formData.total_quantity}
                    onChange={handleInputChange}
                    className={`w-full bg-slate-50 border ${formErrors.total_quantity ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors`}
                    placeholder="e.g. 100"
                  />
                  {formErrors.total_quantity && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.total_quantity}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Rate (₹) <span className="text-rose-500">*</span></label>
                  <input
                    type="number"
                    name="rate"
                    min="0.01"
                    step="any"
                    required
                    value={formData.rate}
                    onChange={handleInputChange}
                    className={`w-full bg-slate-50 border ${formErrors.rate ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors`}
                    placeholder="e.g. 500"
                  />
                  {formErrors.rate && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.rate}</p>
                  )}
                </div>
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setIsCreateModalOpen(false)} className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 rounded-xl transition-colors">Cancel</button>
                <button type="submit" className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-sm shadow-blue-200">Create Work Order</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm" onClick={() => setIsEditModalOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] overflow-visible flex flex-col font-inter" onClick={e => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-lg font-bold text-slate-900 font-outfit">Update Work Order</h3>
              <button onClick={() => setIsEditModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleEdit} noValidate className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Contractor</label>
                  <select name="contractor_id" value={formData.contractor_id} onChange={handleInputChange} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors">
                    <option value="">Unassigned (Optional)</option>
                    {modalContractors.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">BOQ Item (Optional)</label>
                  <CustomSelect
                    value={formData.boq_id}
                    onChange={(val) => setFormData((prev: any) => ({ ...prev, boq_id: val === "" || val === null || val === undefined ? "" : String(val) }))}
                    options={[
                      { id: "", label: "-- None --" },
                      ...modalBoqs.map((b: any) => ({
                        id: String(b.id),
                        label: `${getResolvedBoqLabel(b) || "BOQ Item"}${b.unit ? ` (${b.unit})` : ""}`,
                      })),
                    ]}
                    placeholder="-- None --"
                    searchable={modalBoqs.length > 6}
                    placement="bottom"
                    maxHeight="max-h-48"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Start Date</label>
                  <input type="date" name="start_date" value={formData.start_date} onChange={handleInputChange} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">End Date</label>
                  <input type="date" name="end_date" min={formData.start_date || undefined} value={formData.end_date} onChange={handleInputChange} className={`w-full bg-slate-50 border ${formErrors.end_date ? 'border-rose-500' : 'border-slate-200'} rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors`} />
                  {formErrors.end_date && <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.end_date}</p>}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Payment Terms</label>
                <input type="text" name="payment_terms" value={formData.payment_terms} onChange={handleInputChange} placeholder="e.g. Net 30 Days" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Work Description <span className="text-rose-500">*</span></label>
                <textarea name="work_description" required value={formData.work_description} onChange={handleInputChange} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors" rows={2} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Total Qty <span className="text-rose-500">*</span></label>
                  <input
                    type="number"
                    name="total_quantity"
                    min="0.01"
                    step="any"
                    required
                    value={formData.total_quantity}
                    onChange={handleInputChange}
                    className={`w-full bg-slate-50 border ${formErrors.total_quantity ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors`}
                  />
                  {formErrors.total_quantity && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.total_quantity}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Completed Qty</label>
                  <input type="number" name="completed_quantity" min="0" step="any" value={formData.completed_quantity} onChange={handleInputChange} className={`w-full bg-slate-50 border ${formErrors.completed_quantity ? "border-rose-500 bg-rose-50/20" : "border-slate-200"} rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors`} />
                  {formErrors.completed_quantity && <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.completed_quantity}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Rate (₹) <span className="text-rose-500">*</span></label>
                  <input
                    type="number"
                    name="rate"
                    min="0.01"
                    step="any"
                    required
                    value={formData.rate}
                    onChange={handleInputChange}
                    className={`w-full bg-slate-50 border ${formErrors.rate ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors`}
                  />
                  {formErrors.rate && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.rate}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Status</label>
                  <select name="status" value={formData.status} onChange={handleInputChange} className={`w-full bg-slate-50 border ${formErrors.status ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition-colors`}>
                    <option value="Pending">Pending</option>
                    <option value="Assigned">Assigned</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                  {formErrors.status && <p className="mt-1 text-[11px] font-semibold text-rose-500">{formErrors.status}</p>}
                </div>
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setIsEditModalOpen(false)} className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 rounded-xl transition-colors">Cancel</button>
                <button type="submit" className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-sm shadow-blue-200">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDelete}
        title="Delete Work Order"
        message="Are you sure you want to delete this work order? This action cannot be undone."
        confirmText="Delete Work Order"
        cancelText="Cancel"
        type="danger"
      />

      {/* VIEW MODAL */}
      {isViewModalOpen && selectedViewOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm" onClick={() => setIsViewModalOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col font-inter" onClick={e => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 font-outfit">Work Order Details</h3>
              <button onClick={() => setIsViewModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-y-4 gap-x-6 text-sm">
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">WORK ORDER NUMBER</p>
                  <p className="font-normal text-slate-700">{selectedViewOrder.work_order_number || `WO-${selectedViewOrder.id.toString().padStart(4, '0')}`}</p>
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">PROJECT</p>
                  <p className="font-normal text-slate-700">{projects.find(p => p.id === selectedViewOrder.project_id)?.name || `Project #${selectedViewOrder.project_id}`}</p>
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">CONTRACTOR</p>
                  <p className="font-normal text-slate-700">{contractors.find(c => c.id === selectedViewOrder.contractor_id)?.name || `Contractor #${selectedViewOrder.contractor_id}`}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">WORK DESCRIPTION</p>
                  <p className="font-normal text-slate-700 whitespace-pre-wrap">{selectedViewOrder.work_description}</p>
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">TOTAL QUANTITY</p>
                  <p className="font-normal text-slate-700">{selectedViewOrder.total_quantity}</p>
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">COMPLETED QUANTITY</p>
                  <p className="font-normal text-slate-700">{selectedViewOrder.completed_quantity || 0}</p>
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">RATE</p>
                  <p className="font-normal text-slate-700">{selectedViewOrder.rate}</p>
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">TOTAL AMOUNT</p>
                  <p className="font-normal text-slate-700">{selectedViewOrder.total_amount || (selectedViewOrder.total_quantity * selectedViewOrder.rate)}</p>
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">STATUS</p>
                  <p className="font-normal text-slate-700">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${selectedViewOrder.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' :
                      selectedViewOrder.status === 'In Progress' ? 'bg-blue-100 text-blue-700' :
                        'bg-amber-100 text-amber-700'
                      }`}>
                      {selectedViewOrder.status || 'Pending'}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">BOQ ITEM</p>
                  <p className="font-normal text-slate-700">
                    {selectedViewOrder.boq_id
                      ? ((selectedViewOrder as any).boq_name || (selectedViewOrder as any).boq_item_name || boqMap[Number(selectedViewOrder.boq_id)] || '—')
                      : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">START DATE</p>
                  <p className="font-normal text-slate-700">{selectedViewOrder.start_date || '—'}</p>
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">END DATE</p>
                  <p className="font-normal text-slate-700">{selectedViewOrder.end_date || '—'}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs font-extrabold text-slate-900 uppercase mb-1">PAYMENT TERMS</p>
                  <p className="font-normal text-slate-700">{selectedViewOrder.payment_terms || '—'}</p>
                </div>
              </div>

              {/* Material Recovery Summary (Phase 1 & 2) */}
            </div>
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end items-center">
              <button onClick={() => setIsViewModalOpen(false)} className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-sm shadow-blue-200">Close</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default WorkOrdersPage;
