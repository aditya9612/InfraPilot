import { useState, useMemo, useEffect } from "react";
import Navbar from "../../../components/common/Navbar";
import PageTransition from "../../../components/common/PageTransition";
import toast from "react-hot-toast";
import { Search, RotateCcw, ClipboardList, Eye } from "lucide-react";
import Pagination from "../../../components/common/Pagination";
import Modal from "../../../components/common/Modal";
import { workOrderService } from "../../../services/workOrderService";
import type { WorkOrder } from "../../../services/workOrderService";
import { contractorService, type Contractor } from "../../../services/contractorService";
import { boqService } from "../../../services/boqService";
import type { BoqItem } from "../../../types/boq";
import { useProject } from "../../../context/ProjectContext";

const statusBadge: Record<string, string> = {
  "PENDING": "bg-amber-100 text-amber-700",
  "ASSIGNED": "bg-amber-100 text-amber-700",
  "IN_PROGRESS": "bg-blue-100 text-blue-700",
  "IN PROGRESS": "bg-blue-100 text-blue-700",
  "COMPLETED": "bg-emerald-100 text-emerald-700",
  "CANCELLED": "bg-rose-100 text-rose-700",
};

const WorkOrdersPage = () => {
  const { selectedProjectId, assignedProjects } = useProject();
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [boqItems, setBoqItems] = useState<BoqItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // View Modal State
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedWorkOrder, setSelectedWorkOrder] = useState<WorkOrder | null>(null);
  const [selectedBoqItem, setSelectedBoqItem] = useState<BoqItem | null>(null);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);

  const fetchWorkOrders = async () => {
    setIsLoading(true);
    try {
      // Pass project_id to fetch relevant work orders
      const data = await workOrderService.getWorkOrders({ project_id: selectedProjectId || undefined });
      setWorkOrders(data || []);
    } catch (error) {
      console.error("Failed to fetch work orders:", error);
      toast.error("Could not load work orders.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleViewClick = async (id: number) => {
    setIsFetchingDetails(true);
    try {
      const data = await workOrderService.getWorkOrder(id);
      const cachedBoq = data.boq_id
        ? boqItems.find(item => Number(item.id) === Number(data.boq_id))
        : undefined;
      setSelectedBoqItem(cachedBoq || null);
      if (data.boq_id && !cachedBoq) {
        try {
          const boqItem = await boqService.getBoqById(Number(data.boq_id));
          setSelectedBoqItem(boqItem);
          setBoqItems(current => current.some(item => Number(item.id) === Number(boqItem.id))
            ? current
            : [...current, boqItem]);
        } catch (error) {
          console.error("Failed to fetch BOQ item details:", error);
          toast.error("Work order loaded, but BOQ details could not be loaded.");
        }
      }
      setSelectedWorkOrder(data);
      setIsViewModalOpen(true);
    } catch (error) {
      toast.error("Failed to fetch work order details.");
    } finally {
      setIsFetchingDetails(false);
    }
  };

  useEffect(() => {
    fetchWorkOrders();
  }, [selectedProjectId]);

  useEffect(() => {
    let isActive = true;
    setContractors([]);
    setBoqItems([]);
    const projectIds = Array.from(new Set(
      workOrders
        .map(workOrder => Number(workOrder.project_id))
        .filter(projectId => Number.isFinite(projectId) && projectId > 0)
    ));

    if (projectIds.length === 0) {
      setContractors([]);
      setBoqItems([]);
      return () => {
        isActive = false;
      };
    }

    const loadWorkOrderLookups = async () => {
      try {
        const results = await Promise.all(projectIds.map(async projectId => {
          const [projectContractors, projectBoqs] = await Promise.all([
            contractorService.getContractorsByProject(projectId),
            boqService.getBoqsByProject(projectId),
          ]);
          return { projectContractors, projectBoqs };
        }));

        if (!isActive) return;

        const contractorMap = new Map<number, Contractor>();
        const boqMap = new Map<number, BoqItem>();
        results.forEach(({ projectContractors, projectBoqs }) => {
          projectContractors.forEach(contractor => {
            if (Number.isFinite(Number(contractor.id))) {
              contractorMap.set(Number(contractor.id), contractor);
            }
          });
          projectBoqs.forEach(item => {
            if (Number.isFinite(Number(item.id))) {
              boqMap.set(Number(item.id), item);
            }
          });
        });

        setContractors(Array.from(contractorMap.values()));
        setBoqItems(Array.from(boqMap.values()));
      } catch (error) {
        console.error("Failed to load work order contractor and BOQ details:", error);
      }
    };

    loadWorkOrderLookups();
    return () => {
      isActive = false;
    };
  }, [workOrders]);

  const availableStatuses = useMemo(() => {
    const statuses = new Set<string>();
    workOrders.forEach(w => {
      const st = w.status;
      if (st) {
        // Capitalize each word nicely for display, but here we just store the exact string
        // Actually it's better to store uppercase in Set to deduplicate, and format for display
        statuses.add(st.toUpperCase());
      }
    });
    return Array.from(statuses);
  }, [workOrders]);

  const filteredOrders = useMemo(() => {
    let list = workOrders;

    if (statusFilter !== "ALL") {
      list = list.filter((w) => w.status?.toUpperCase() === statusFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (w) =>
          w.work_order_number?.toLowerCase().includes(q) ||
          w.work_description?.toLowerCase().includes(q)
      );
    }

    return list;
  }, [workOrders, searchQuery, statusFilter]);

  // Pagination logic
  const totalItems = filteredOrders.length;
  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );
  const selectedContractorName = selectedWorkOrder
    ? selectedWorkOrder.contractor_name ||
      contractors.find(contractor => Number(contractor.id) === Number(selectedWorkOrder.contractor_id))?.name ||
      (selectedWorkOrder.contractor_id ? `Contractor #${selectedWorkOrder.contractor_id}` : "Unassigned")
    : "";
  const workOrderBoqItem = selectedBoqItem ||
    (selectedWorkOrder?.boq_id
      ? boqItems.find(item => Number(item.id) === Number(selectedWorkOrder.boq_id))
      : undefined);

  return (
    <>
      <Navbar title="Work Orders" breadcrumb={["InfraPilot", "Engineer", "Work Progress", "Work Orders"]} />

      <PageTransition className="p-4 md:p-6 bg-slate-50 min-h-[calc(100vh-64px)] pb-24">
        <div className="w-full">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                <ClipboardList className="w-7 h-7 text-primary" />
                Work Orders
              </h1>
              <p className="text-sm font-medium text-slate-500 mt-1">
                View and track all work orders for the selected project.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={fetchWorkOrders}
                className="p-2.5 text-slate-400 hover:text-blue-600 bg-white hover:bg-blue-50 border border-slate-200 rounded-xl transition-all"
                title="Refresh Work Orders"
              >
                <RotateCcw className={`w-5 h-5 ${isLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {/* Filters & Search */}
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm mb-6 flex flex-col md:flex-row gap-4 justify-between items-center">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by Work Order Name or description..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all placeholder:text-slate-400 text-ellipsis"
              />
            </div>
            <div className="flex items-center gap-3 w-full md:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full md:w-48 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-primary transition-all font-medium text-slate-600"
              >
                <option value="ALL">All Status</option>
                {availableStatuses.map(status => (
                  <option key={status} value={status}>
                    {status.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Table container */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100">
            <div className="overflow-x-auto">
              <table className="w-full text-left whitespace-nowrap">
                <thead className="bg-white text-slate-600 text-[10px] font-bold uppercase tracking-widest border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4 whitespace-nowrap font-bold">Work Order No.</th>
                    <th className="px-6 py-4 whitespace-nowrap font-bold">Project</th>
                    <th className="px-6 py-4 whitespace-nowrap font-bold">Contractor</th>
                    <th className="px-6 py-4 whitespace-nowrap font-bold">Work Description</th>
                    <th className="px-6 py-4 whitespace-nowrap text-center font-bold">Total Quantity</th>
                    <th className="px-6 py-4 whitespace-nowrap text-center font-bold">Completed Qty</th>
                    <th className="px-6 py-4 whitespace-nowrap text-center font-bold">Rate</th>
                    <th className="px-6 py-4 whitespace-nowrap text-center font-bold">Total Amount</th>
                    <th className="px-6 py-4 whitespace-nowrap text-center font-bold">Start Date</th>
                    <th className="px-6 py-4 whitespace-nowrap text-center font-bold">End Date</th>
                    <th className="px-6 py-4 whitespace-nowrap font-bold">BOQ Details</th>
                    <th className="px-6 py-4 whitespace-nowrap text-center font-bold">Status</th>
                    <th className="px-6 py-4 whitespace-nowrap text-center font-bold"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {isLoading ? (
                    <tr>
                      <td colSpan={13} className="p-12 text-center">
                        <div className="flex flex-col items-center justify-center">
                          <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin mb-3"></div>
                          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                            Loading Work Orders...
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedOrders.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="p-12 text-center">
                        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3">
                          <ClipboardList className="w-8 h-8 text-slate-300" />
                        </div>
                        <p className="text-sm font-bold text-slate-500">No Work Orders Found</p>
                        <p className="text-xs text-slate-400 mt-1">
                          Try adjusting your search or filters.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    paginatedOrders.map((wo) => {
                      const statusVal = wo.status?.toUpperCase() || "PENDING";
                      const badgeClass = statusBadge[statusVal] || "bg-slate-100 text-slate-600";

                      const projectName = assignedProjects.find(p => p.id === wo.project_id)?.project_name || "Rohan Harita";
                      const contractorName = wo.contractor_name ||
                        contractors.find(contractor => Number(contractor.id) === Number(wo.contractor_id))?.name ||
                        (wo.contractor_id ? `Contractor #${wo.contractor_id}` : "Unassigned");
                      const boqItem = boqItems.find(item => Number(item.id) === Number(wo.boq_id));
                      return (
                        <tr key={wo.id} className="hover:bg-slate-50/50 transition-colors bg-white">
                          <td className="px-6 py-4">
                            <span className="text-sm font-bold text-slate-800">
                              {wo.work_order_number || `WO-${wo.id}`}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-sm font-medium text-slate-600">
                              {projectName}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-sm font-medium text-slate-600">{contractorName}</span>
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm font-medium text-slate-600 max-w-[200px] truncate" title={wo.work_description}>
                              {wo.work_description || "—"}
                            </p>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className="text-sm font-medium text-slate-600">
                              {wo.total_quantity}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className="text-sm font-medium text-slate-600">
                              {wo.completed_quantity}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className="text-sm font-medium text-slate-600">
                              {wo.rate || 0}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className="text-sm font-medium text-slate-600">
                              {wo.total_amount || 0}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className="text-sm font-medium text-slate-600">{wo.start_date || "—"}</span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className="text-sm font-medium text-slate-600">{wo.end_date || "—"}</span>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-sm font-medium text-slate-600" title={boqItem?.description || undefined}>
                              {boqItem?.item_name || (wo.boq_id ? `BOQ #${wo.boq_id}` : "—")}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className={`px-2.5 py-1 text-[11px] font-bold rounded-md ${badgeClass}`}>
                              {wo.status?.replace(/_/g, " ")}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <button 
                              onClick={() => handleViewClick(wo.id)}
                              disabled={isFetchingDetails}
                              className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg transition-colors disabled:opacity-50"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {!isLoading && (
              <Pagination
                currentPage={Math.max(0, currentPage - 1)}
                totalItems={totalItems}
                pageSize={itemsPerPage}
                onPageChange={(page) => setCurrentPage(page + 1)}
                label="Work Orders"
              />
            )}
          </div>
        </div>
      </PageTransition>

      {/* View Work Order Modal */}
      <Modal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        title="Work Order Details"
        maxWidth="max-w-2xl"
        footer={
          <div className="flex justify-end w-full">
            <button
              onClick={() => setIsViewModalOpen(false)}
              className="px-6 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition-colors"
            >
              Close
            </button>
          </div>
        }
      >
        {selectedWorkOrder && (
          <div className="grid grid-cols-2 gap-x-8 gap-y-6">
            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Work Order Number</p>
              <p className="text-sm font-normal text-slate-700">{selectedWorkOrder.work_order_number || `WO-${selectedWorkOrder.id}`}</p>
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Project</p>
              <p className="text-sm font-normal text-slate-700">
                {assignedProjects.find(p => p.id === selectedWorkOrder.project_id)?.project_name || "Rohan Harita"}
              </p>
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Contractor</p>
              <p className="text-sm font-normal text-slate-700">{selectedContractorName}</p>
            </div>

            <div className="col-span-2">
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Work Description</p>
              <p className="text-sm font-normal text-slate-700">{selectedWorkOrder.work_description || "—"}</p>
            </div>

            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Total Quantity</p>
              <p className="text-sm font-normal text-slate-700">{selectedWorkOrder.total_quantity || 0}</p>
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Completed Quantity</p>
              <p className="text-sm font-normal text-slate-700">{selectedWorkOrder.completed_quantity || 0}</p>
            </div>

            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Rate</p>
              <p className="text-sm font-normal text-slate-700">{selectedWorkOrder.rate || 0}</p>
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Total Amount</p>
              <p className="text-sm font-normal text-slate-700">{selectedWorkOrder.total_amount || 0}</p>
            </div>

            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Status</p>
              <span className={`px-2.5 py-1 text-[11px] font-semibold rounded-md inline-block ${statusBadge[selectedWorkOrder.status?.toUpperCase() || "PENDING"] || "bg-slate-100 text-slate-600"}`}>
                {selectedWorkOrder.status?.replace(/_/g, " ") || "PENDING"}
              </span>
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Start Date</p>
              <p className="text-sm font-normal text-slate-700">{selectedWorkOrder.start_date || "—"}</p>
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">End Date</p>
              <p className="text-sm font-normal text-slate-700">{selectedWorkOrder.end_date || "—"}</p>
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1">Payment Terms</p>
              <p className="text-sm font-normal text-slate-700">{selectedWorkOrder.payment_terms || "—"}</p>
            </div>
            <div className="col-span-2 rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-2">BOQ Details</p>
              {workOrderBoqItem ? (
                <>
                  <p className="text-sm font-semibold text-slate-800">{workOrderBoqItem.item_name}</p>
                  {workOrderBoqItem.description && (
                    <p className="text-sm font-normal text-slate-600 mt-1">{workOrderBoqItem.description}</p>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 uppercase">Quantity</p>
                      <p className="text-sm font-normal text-slate-700">{workOrderBoqItem.quantity} {workOrderBoqItem.unit}</p>
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 uppercase">Unit Cost</p>
                      <p className="text-sm font-normal text-slate-700">{workOrderBoqItem.unit_cost}</p>
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 uppercase">Total Cost</p>
                      <p className="text-sm font-normal text-slate-700">{workOrderBoqItem.total_cost ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 uppercase">Status</p>
                      <p className="text-sm font-normal text-slate-700">{workOrderBoqItem.status || "—"}</p>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-sm font-normal text-slate-600">
                  {selectedWorkOrder.boq_id ? `BOQ #${selectedWorkOrder.boq_id}` : "No BOQ item assigned"}
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};

export default WorkOrdersPage;
