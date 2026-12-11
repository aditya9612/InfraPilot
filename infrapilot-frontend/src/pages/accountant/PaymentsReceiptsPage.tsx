import { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import Navbar from "../../components/common/Navbar";
import PageTransition from "../../components/common/PageTransition";
import Pagination from "../../components/common/Pagination";
import toast from "react-hot-toast";
import Modal from "../../components/common/Modal";
import api from "../../services/api";
import { accountingService } from "../../services/accountingService";
import { projectService } from "../../services/projectService";
import { PROJECTS } from "../../config/projectSeed";
import { materialService } from "../../services/materialService";
import { contractorService } from "../../services/contractorService";
import type { AccountantReceipt, AccountantReceiptsSummary } from "../../types/accountantReceipt";
import { formatApiError } from "../../utils/apiError";

const handleApiError = (err: any, defaultMsg: string) => {
  toast.error(formatApiError(err, defaultMsg));
};

// --- DATE HELPERS (Exact API Response String) ---
const formatDateTimeDMY = (dateStr: any): string => {
  if (!dateStr || dateStr === "-" || dateStr === "null" || dateStr === "undefined") return "-";
  return String(dateStr);
};

const formatDateOnlyDMY = (dateStr: any): string => {
  if (!dateStr || dateStr === "-" || dateStr === "null" || dateStr === "undefined") return "-";
  return String(dateStr);
};

// --- PROJECT NAME RESOLUTION COMPONENT ---
const KNOWN_PROJECT_MAP: Record<string, string> = {
  "1": "Sara City",
  "2": "Metro Heights",
  "3": "Green Gardens",
  "4": "Skyline Towers",
  "5": "Riverfront Residency",
  "6": "Emerald Park",
  "7": "City Plaza",
  "8": "Royal Palms",
  "9": "Grand Horizons",
  "10": "Ocean View Residences",
};

const resolveProjectName = (
  projectId: number | string | null | undefined,
  item?: any,
  projects?: any[]
): string => {
  // 1. Direct project name on item
  const directName =
    item?.project_name ||
    item?.project?.name ||
    item?.project?.project_name ||
    item?.projectName;
  if (directName && typeof directName === "string" && isNaN(Number(directName))) {
    return directName;
  }

  // 2. If projectId is already a text name (e.g. "Sara City")
  if (
    typeof projectId === "string" &&
    isNaN(Number(projectId)) &&
    projectId.trim() !== "" &&
    projectId !== "null" &&
    projectId !== "undefined" &&
    projectId !== "-"
  ) {
    return projectId;
  }

  if (
    projectId === null ||
    projectId === undefined ||
    projectId === "" ||
    projectId === "-" ||
    projectId === "null" ||
    projectId === "undefined" ||
    projectId === 0
  ) {
    return "—";
  }

  const strId = String(projectId).trim();

  // 3. Search in projects array passed from API
  if (Array.isArray(projects) && projects.length > 0) {
    const p = projects.find(
      (proj) => String(proj.id ?? proj.project_id) === strId
    );
    if (p && (p.name || p.project_name || p.title)) {
      return p.name || p.project_name || p.title;
    }
  }

  // 4. Search in seed PROJECTS
  const seedProj: any = PROJECTS.find((p) => String(p.id) === strId);
  if (seedProj && (seedProj.project_name || seedProj.name)) {
    return seedProj.project_name || seedProj.name;
  }

  // 5. Check static known project map
  if (KNOWN_PROJECT_MAP[strId]) {
    return KNOWN_PROJECT_MAP[strId];
  }

  return `Project #${strId}`;
};

const ProjectNameCell = ({
  projectId,
  item,
  projects,
}: {
  projectId: number | string | null | undefined;
  item?: any;
  projects?: any[];
}) => {
  const [name, setName] = useState<string>(() =>
    resolveProjectName(projectId, item, projects)
  );

  useEffect(() => {
    const resolved = resolveProjectName(projectId, item, projects);
    if (resolved && !resolved.startsWith("Project #")) {
      setName(resolved);
      return;
    }

    // Try fetching from API asynchronously
    const numId = Number(projectId);

    // Check linked invoice
    const refStr = String(item?.reference || "");
    const invId =
      item?.invoice_id ||
      item?.invoice_name ||
      (refStr.toLowerCase().startsWith("inv:")
        ? refStr.replace(/^inv:/i, "").trim()
        : null);

    if (invId && !isNaN(Number(invId))) {
      api
        .get(`/invoices/${invId}`)
        .then((res) => {
          const inv = res.data;
          const invPName =
            inv?.project_name ||
            inv?.project?.name ||
            inv?.project?.project_name ||
            inv?.client_name;
          if (invPName) setName(invPName);
        })
        .catch(() => { });
    }

    if (!isNaN(numId) && numId > 0) {
      projectService
        .getProjectById(numId)
        .then((proj) => {
          if (proj && (proj.name || proj.project_name)) {
            setName(proj.name || proj.project_name);
          } else {
            setName(resolveProjectName(projectId, item, projects));
          }
        })
        .catch(() => {
          setName(resolveProjectName(projectId, item, projects));
        });
    } else {
      setName(resolved || "—");
    }
  }, [projectId, item, projects]);

  return <>{name || resolveProjectName(projectId, item, projects)}</>;
};

// --- SECTIONS ---
// 1. Transactions removed (Moved to Fund Transfer)


// 2. Receipts Section (Receive Payment)
const ReceiptsSection = ({ initialSubTab }: { initialSubTab?: string }) => {
  const [activeSubTab, setActiveSubTab] = useState<"list" | "approval">(
    (initialSubTab as any) === "approval" ? "approval" : "list"
  );
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isReverseModalOpen, setIsReverseModalOpen] = useState(false);
  const [receiptToReverse, setReceiptToReverse] = useState<any>(null);
  const [reverseReason, setReverseReason] = useState("");

  const [receipts, setReceipts] = useState<AccountantReceipt[]>([]);
  const [summary, setSummary] = useState<AccountantReceiptsSummary | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);
  const [filterProjectId, setFilterProjectId] = useState("");
  
  const [formData, setFormData] = useState({
    project_id: "",
    amount: "",
    mode: "Cash",
    reference: ""
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const inputClasses = (error?: string) => 
    `w-full px-3 py-2 text-sm border rounded-xl outline-none transition-all ${
        error 
            ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50 focus:bg-white' 
            : 'border-slate-200 bg-slate-50 focus:border-emerald-500'
    }`;


  const [currentPage, setCurrentPage] = useState(1);
  const [recordsPerPage] = useState(10);

  useEffect(() => {
    if (initialSubTab) setActiveSubTab(initialSubTab as any);
  }, [initialSubTab]);

  useEffect(() => {
    projectService.getProjects(100).then(res => {
      const list = Array.isArray(res) ? res : (res?.items || res?.data || []);
      setProjects(list);
    }).catch(() => { });
  }, []);

  const fetchReceipts = async () => {
    try {
      const params = filterProjectId ? { project_id: filterProjectId } : undefined;
      const data = await accountingService.getReceipts(params);
      const raw = Array.isArray(data) ? data : data?.data || [];
      const sorted = [...raw].sort((a: any, b: any) => {
        const timeA = new Date(a.created_at || a.date || a.updated_at || 0).getTime() || (Number(a.id) || 0);
        const timeB = new Date(b.created_at || b.date || b.updated_at || 0).getTime() || (Number(b.id) || 0);
        return timeB - timeA;
      });
      setReceipts(filterProjectId
        ? sorted.filter((receipt: any) => String(receipt.project_id ?? "") === filterProjectId)
        : sorted);

      const sumData = await accountingService.getReceiptsSummary(params);
      setSummary(sumData);
    } catch (err) {
      toast.error("Failed to fetch receipts");
    }
  };

  useEffect(() => {
    if (activeSubTab === "list" || activeSubTab === "approval") {
      fetchReceipts();
    }
  }, [activeSubTab, filterProjectId]);



  const handleApprove = (id: string) => {
    setReceipts(prev => prev.map(r => r.id === id ? { ...r, status: "Cleared" } : r));
    toast.success("Receipt cleared!");
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: "" }));
    }
  };

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    const newErrors: Record<string, string> = {};
    if (!formData.project_id) newErrors.project_id = "Project is required";
    if (!formData.amount || Number(formData.amount) <= 0) newErrors.amount = "Valid amount is required";
    
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) {
      toast.error("Please fill in all mandatory fields");
      return;
    }

    try {
      setIsLoading(true);
      const result = await accountingService.createReceipt({
        project_id: Number(formData.project_id || 0),
        amount: Number(formData.amount || 0),
        mode: formData.mode || "Cash",
        reference: formData.reference || ""
      });
      toast.success(result?.message || "Receipt recorded!");
      fetchReceipts();
      setIsCreateModalOpen(false);
      setFormData({ project_id: "", amount: "", mode: "Cash", reference: "" });
    } catch (err: any) {
      handleApiError(err, "Failed to create receipt");
    } finally {
      setIsLoading(false);
    }
  };

  const handleReverseReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptToReverse) return;
    try {
      setIsLoading(true);
      await accountingService.reverseReceipt(receiptToReverse.id, { reason: reverseReason });
      toast.success("Receipt reversed successfully!");
      fetchReceipts();
      setIsReverseModalOpen(false);
      setReceiptToReverse(null);
      setReverseReason("");
    } catch (err: any) {
      handleApiError(err, "Failed to reverse receipt");
    } finally {
      setIsLoading(false);
    }
  };

  const filtered = [...receipts].sort((a: any, b: any) => {
    const timeA = new Date(a.created_at || a.date || a.updated_at || 0).getTime() || (Number(a.id) || 0);
    const timeB = new Date(b.created_at || b.date || b.updated_at || 0).getTime() || (Number(b.id) || 0);
    return timeB - timeA;
  });

  const paginatedItems = filtered.slice((currentPage - 1) * recordsPerPage, currentPage * recordsPerPage);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-lg font-bold text-slate-800">Receipts</h2>
        <div className="flex items-center gap-3">
          {activeSubTab === "list" && (
            <select
              aria-label="Filter receipts by project"
              value={filterProjectId}
              onChange={(e) => {
                setFilterProjectId(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700"
            >
              <option value="">All Projects</option>
              {projects.map((project) => {
                const id = project.id ?? project.project_id;
                return (
                  <option key={id} value={String(id)}>
                    {project.project_name || project.projectName || project.name || project.title || `Project #${id}`}
                  </option>
                );
              })}
            </select>
          )}
          <button onClick={() => setIsCreateModalOpen(true)} className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-sm shadow-emerald-500/20 active:scale-95 whitespace-nowrap">
            Create Receipt
          </button>
        </div>
      </div>

      {activeSubTab === "list" && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h3 className="font-bold text-slate-800">Cash & Bank Receipts</h3>
            <p className="text-xs text-slate-400 mt-0.5">Manage all incoming payments</p>
          </div>
          <div className="overflow-x-auto">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4 p-5">
              <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl">
                <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Total Amount</p>
                <p className="text-xl font-black text-emerald-600">₹ {Number(summary?.total_amount ?? summary?.total_receipts ?? 0).toLocaleString()}</p>
              </div>
              <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl">
                <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Total Count</p>
                <p className="text-xl font-black text-slate-700">{Number(summary?.total_count ?? 0).toLocaleString()}</p>
              </div>
            </div>

            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50 sticky top-0">
                <tr>
                  <th className="px-4 py-3 font-semibold text-slate-500">Type</th>
                  <th className="px-4 py-3 font-semibold text-slate-500">Mode</th>
                  <th className="px-4 py-3 font-semibold text-slate-500">Linked To</th>
                  <th className="px-4 py-3 font-semibold text-slate-500">Invoice</th>
                  <th className="px-4 py-3 font-semibold text-slate-500">Project</th>
                  <th className="px-4 py-3 font-semibold text-slate-500">Amount</th>
                  <th className="px-4 py-3 font-semibold text-slate-500">Reference</th>
                  <th className="px-4 py-3 font-semibold text-slate-500">Dates</th>
                  <th className="px-4 py-3 font-semibold text-slate-500 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedItems.map(r => (
                  <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 text-slate-700 capitalize">{r.type || '-'}</td>
                    <td className="px-4 py-3 text-slate-700">{r.mode || '-'}</td>
                    <td className="px-4 py-3 text-slate-700">{r.linked_to || '-'}</td>
                    <td className="px-4 py-3 text-slate-700">{r.invoice_name || r.invoice_id || '-'}</td>
                    <td className="px-4 py-3 text-slate-700 font-medium">
                      <ProjectNameCell projectId={r.project_id} item={r} projects={projects} />
                    </td>
                    <td className="px-4 py-3 font-bold text-emerald-600">₹ {Number(r.amount || 0).toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{r.reference || '-'}</td>
                    <td className="px-4 py-3 text-slate-700 text-xs">
                      <div><span className="text-slate-400">Cre:</span> {r.created_at ? formatDateTimeDMY(r.created_at) : '-'}</div>
                      <div className="mt-0.5"><span className="text-slate-400">Upd:</span> {r.updated_at ? formatDateTimeDMY(r.updated_at) : '-'}</div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {r.status !== "Reversed" ? (
                        <button
                          onClick={() => {
                            setReceiptToReverse(r);
                            setIsReverseModalOpen(true);
                          }}
                          className="px-3 py-1.5 bg-rose-50 text-rose-600 text-xs font-bold rounded-lg hover:bg-rose-100 transition-all whitespace-nowrap"
                        >
                          Reverse
                        </button>
                      ) : (
                         <span className="text-[10px] uppercase tracking-widest font-bold text-rose-500 bg-rose-50 px-2 py-1 rounded-md">Reversed</span>
                      )}
                    </td>
                  </tr>
                ))}
                {paginatedItems.length === 0 && (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-slate-400 text-sm">No receipts found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <Pagination
            currentPage={Math.max(0, currentPage - 1)}
            totalItems={filtered.length}
            pageSize={recordsPerPage}
            onPageChange={(page) => setCurrentPage(page + 1)}
            label="Receipts"
          />
        </div>
      )}

      <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Create New Receipt" maxWidth="max-w-2xl">
        <form onSubmit={handleFormSubmit} className="p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5 ml-1">Project <span className="text-rose-500">*</span></label>
              <select name="project_id" value={formData.project_id} onChange={handleChange} className={inputClasses(errors.project_id)}>
                <option value="">Select Project</option>
                {projects.map(p => (
                  <option key={p.id || p.project_id} value={p.id || p.project_id}>{p.project_name || p.projectName || p.name || p.title || p.project?.name || p.project?.project_name || `Project #${p.id || p.project_id}`}</option>
                ))}
              </select>
              {errors.project_id && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.project_id}</p>}
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5 ml-1">Amount <span className="text-rose-500">*</span></label>
              <input type="number" name="amount" value={formData.amount} onChange={handleChange} className={inputClasses(errors.amount)} />
              {errors.amount && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.amount}</p>}
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5 ml-1">Mode</label>
              <select name="mode" value={formData.mode} onChange={handleChange} className={inputClasses(errors.mode)}>
                <option value="Cash">Cash</option>
                <option value="BankTransfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
                <option value="UPI">UPI</option>
                <option value="Adjustment">Adjustment</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5 ml-1">Reference No</label>
              <input type="text" name="reference" value={formData.reference} onChange={handleChange} className={inputClasses(errors.reference)} />
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button type="button" onClick={() => setIsCreateModalOpen(false)} className="mr-3 px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors">Cancel</button>
            <button disabled={isLoading} type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-6 rounded-xl transition-all shadow-sm shadow-emerald-500/20 active:scale-95 disabled:opacity-50">
              {isLoading ? "Saving..." : "Save Receipt"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isReverseModalOpen} onClose={() => { setIsReverseModalOpen(false); setReceiptToReverse(null); setReverseReason(""); }} title="Reverse Receipt" maxWidth="max-w-md">
        <form onSubmit={handleReverseReceipt} className="p-6">
          <p className="text-sm text-slate-600 mb-4">
            Are you sure you want to reverse this receipt? This action will create a reversing journal entry and cannot be undone.
          </p>
          <div className="bg-slate-50 p-4 rounded-xl mb-4 text-sm border border-slate-200">
            <div className="flex justify-between mb-1"><span className="text-slate-500">Receipt ID:</span><span className="font-bold text-slate-800">{receiptToReverse?.id}</span></div>
            <div className="flex justify-between mb-1"><span className="text-slate-500">Amount:</span><span className="font-bold text-emerald-600">₹{receiptToReverse?.amount?.toLocaleString()}</span></div>
          </div>
          <div className="mb-6">
            <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5 ml-1">Reason for Reversal <span className="text-rose-500">*</span></label>
            <input type="text" value={reverseReason} onChange={e => setReverseReason(e.target.value)} required className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 bg-slate-50 focus:bg-white transition-all" placeholder="e.g. Bounced check, incorrect entry" />
          </div>
          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button type="button" onClick={() => { setIsReverseModalOpen(false); setReceiptToReverse(null); setReverseReason(""); }} className="mr-3 px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors">Cancel</button>
            <button disabled={isLoading || !reverseReason.trim()} type="submit" className="bg-rose-500 hover:bg-rose-600 text-white font-bold py-2.5 px-6 rounded-xl transition-all shadow-sm shadow-rose-500/20 active:scale-95 disabled:opacity-50">
              {isLoading ? "Reversing..." : "Confirm Reversal"}
            </button>
          </div>
        </form>
      </Modal>

      {activeSubTab === "approval" && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h3 className="font-bold text-slate-800">Clearance Queue</h3>
            <p className="text-xs text-slate-400 mt-0.5">Approve and clear pending receipts / cheques</p>
          </div>
          <div className="divide-y divide-slate-50">
            {receipts.filter(r => r.status !== "Cleared").map(r => (
              <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors">
                <div>
                  <p className="text-sm font-bold text-slate-800">{r.party} — {r.id}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{r.mode} · Date: {formatDateOnlyDMY(r.date || r.created_at)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-emerald-600">₹{r.amount?.toLocaleString("en-IN")}</span>
                  <button onClick={() => handleApprove(r.id)} className="px-3 py-1.5 bg-emerald-500 text-white text-xs font-bold rounded-lg hover:bg-emerald-600 transition-all">Clear Receipt</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// 3. Payments Section (Make Payment)
const PaymentsSection = ({ initialSubTab }: { initialSubTab?: string }) => {
  const [activeSubTab, setActiveSubTab] = useState<"list" | "approval">(
    (initialSubTab === "approval" ? "approval" : "list")
  );

  const [payments, setPayments] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [contractors, setContractors] = useState<any[]>([]);
  const [vendorBills, setVendorBills] = useState<any[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    payment_date: new Date().toISOString().slice(0, 16),
    party_type: "",
    supplier_id: "",
    contractor_id: "",
    vendor_bill_id: "",
    base_amount: "",
    gst_amount: "",
    gross_amount: "",
    tds_amount: "",
    retention_amount: "",
    net_payable_amount: "",
    payment_method: "BankTransfer",
    bank_account_id: "",
    reference_no: ""
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const inputClasses = (error?: string) => 
    `w-full px-3 py-2 text-sm border rounded-xl outline-none transition-all ${
        error 
            ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50 focus:bg-white' 
            : 'border-slate-200 bg-slate-50 focus:border-rose-500'
    }`;

  useEffect(() => {
    materialService.getSuppliers().then((res: any) => setSuppliers(res || [])).catch(() => null);
    contractorService.getContractors().then((res: any) => setContractors(res || [])).catch(() => null);
    api.get("/vendor-bills").then((res: any) => setVendorBills(Array.isArray(res.data) ? res.data : (res.data?.items || []))).catch(() => null);
    accountingService.getBankAccounts().then(res => setBankAccounts(Array.isArray(res) ? res : res?.data || [])).catch(() => { });
  }, []);

  const fetchPayments = async () => {
    try {
      const data = await accountingService.getPaymentVouchers();
      setPayments(Array.isArray(data) ? data : data?.data || data?.items || []);
    } catch (err) {
      toast.error("Failed to fetch payment vouchers");
    }
  };

  useEffect(() => {
    if (initialSubTab === "approval") setActiveSubTab("approval");
  }, [initialSubTab]);

  useEffect(() => {
    fetchPayments();
  }, [activeSubTab]);

  const handleDelete = async (id: string) => {
    try {
      await accountingService.cancelVoucher(id);
      toast.success("Payment voucher cancelled!");
      fetchPayments();
    } catch (err) {
      toast.error("Failed to cancel payment voucher");
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await accountingService.markVoucherPaid(id);
      toast.success("Payment approved!");
      fetchPayments();
    } catch (err) {
      toast.error("Failed to approve payment");
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: "" }));
    }
  };

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    const newErrors: Record<string, string> = {};
    if (!formData.payment_date) newErrors.payment_date = "Payment Date is required";
    if (!formData.party_type) newErrors.party_type = "Party Type is required";
    if (formData.party_type === "Supplier" && !formData.supplier_id) newErrors.supplier_id = "Supplier is required";
    if (formData.party_type === "Contractor" && !formData.contractor_id) newErrors.contractor_id = "Contractor is required";
    if (!formData.base_amount || Number(formData.base_amount) <= 0) newErrors.base_amount = "Valid Base Amount is required";
    if (!formData.net_payable_amount || Number(formData.net_payable_amount) <= 0) newErrors.net_payable_amount = "Valid Net Payable is required";

    const monetaryFields = ["base_amount", "gst_amount", "gross_amount", "tds_amount", "retention_amount", "net_payable_amount"] as const;
    monetaryFields.forEach(field => {
      if (formData[field] !== "" && Number(formData[field]) < 0) {
        newErrors[field] = `${field.replace(/_/g, " ")} cannot be negative`;
      }
    });

    const grossAmount = Number(formData.gross_amount || 0);
    const tdsAmount = Number(formData.tds_amount || 0);
    const retentionAmount = Number(formData.retention_amount || 0);
    if (retentionAmount > grossAmount) {
      newErrors.retention_amount = "Retention Amount cannot exceed Gross Amount";
    }
    if (tdsAmount + retentionAmount > grossAmount) {
      newErrors.tds_amount = "TDS and Retention together cannot exceed Gross Amount";
      newErrors.retention_amount = "TDS and Retention together cannot exceed Gross Amount";
    }
    
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) {
      toast.error("Please fill in all mandatory fields");
      return;
    }

    const payload = {
      payment_date: new Date(formData.payment_date).toISOString(),
      party_type: formData.party_type,
      supplier_id: formData.supplier_id ? Number(formData.supplier_id) : undefined,
      contractor_id: formData.contractor_id ? Number(formData.contractor_id) : undefined,
      vendor_bill_id: formData.vendor_bill_id ? Number(formData.vendor_bill_id) : undefined,
      base_amount: Number(formData.base_amount || 0),
      gst_amount: Number(formData.gst_amount || 0),
      gross_amount: Number(formData.gross_amount || 0),
      tds_amount: Number(formData.tds_amount || 0),
      retention_amount: Number(formData.retention_amount || 0),
      net_payable_amount: Number(formData.net_payable_amount || 0),
      payment_method: formData.payment_method || "BankTransfer",
      bank_account_id: formData.bank_account_id ? Number(formData.bank_account_id) : undefined,
      reference_no: formData.reference_no || undefined
    };

    try {
      setIsSubmitting(true);
      await accountingService.createPaymentVoucher(payload);
      toast.success("Payment voucher submitted!");
      fetchPayments();
      setIsCreateModalOpen(false);
      setFormData({
        payment_date: new Date().toISOString().slice(0, 16),
        party_type: "", supplier_id: "", contractor_id: "", vendor_bill_id: "", base_amount: "", gst_amount: "", gross_amount: "", tds_amount: "", retention_amount: "", net_payable_amount: "", payment_method: "BankTransfer", bank_account_id: "", reference_no: ""
      });
    } catch (err: any) {
      handleApiError(err, "Failed to save payment voucher");
    } finally {
      setIsSubmitting(false);
    }
  };

  const filtered = [...payments].sort((a: any, b: any) => {
    const timeA = new Date(a.date || a.created_at || 0).getTime() || (Number(String(a.id).replace(/\D/g, '')) || 0);
    const timeB = new Date(b.date || b.created_at || 0).getTime() || (Number(String(b.id).replace(/\D/g, '')) || 0);
    return timeB - timeA;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-lg font-bold text-slate-800">Payments</h2>
        <div className="flex items-center gap-3">
          <button onClick={() => setIsCreateModalOpen(true)} className="px-4 py-2 bg-rose-600 text-white text-xs font-bold rounded-xl hover:bg-rose-700 transition-all shadow-sm shadow-rose-500/20 active:scale-95 whitespace-nowrap">
            Create Payment
          </button>
        </div>
      </div>

      <div className="flex bg-white border border-slate-200 rounded-xl p-1 gap-1 w-max">
        <button onClick={() => setActiveSubTab("list")} className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${activeSubTab === "list" ? "bg-slate-800 text-white shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
          Payments List
        </button>
        <button onClick={() => setActiveSubTab("approval")} className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${activeSubTab === "approval" ? "bg-slate-800 text-white shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
          Pending Approvals
        </button>
      </div>

      {activeSubTab === "list" && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h3 className="font-bold text-slate-800">Cash & Bank Payments</h3>
            <p className="text-xs text-slate-400 mt-0.5">Manage all outgoing payments</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50/60 border-b border-slate-100">
                <tr>
                  {["Date", "Payment No", "Party", "Type", "Amount", "Mode", "Status", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-[10px] font-black text-slate-700 uppercase tracking-widest whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map(p => (
                  <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateOnlyDMY(p.date || p.created_at)}</td>
                    <td className="px-4 py-3 text-xs font-bold text-rose-600">{p.id}</td>
                    <td className="px-4 py-3 text-xs font-bold text-slate-700">{p.party}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.type}</td>
                    <td className="px-4 py-3 text-xs font-bold text-slate-800">?{p.amount?.toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{p.mode}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 text-[10px] font-black rounded-full uppercase tracking-widest bg-slate-100 text-slate-600`}>{p.status}</span></td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        <button onClick={() => handleDelete(p.id)} className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-all" title="Cancel/Delete">??</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeSubTab === "approval" && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h3 className="font-bold text-slate-800">Payment Approval Queue</h3>
            <p className="text-xs text-slate-400 mt-0.5">Approve and process outgoing payments</p>
          </div>
          <div className="divide-y divide-slate-50">
            {payments.filter(p => p.status !== "Paid" && p.status !== "Cancelled" && p.status !== "Failed").map(p => (
              <div key={p.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors">
                <div>
                  <p className="text-sm font-bold text-slate-800">{p.party} � {p.id}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{p.type} � Date: {formatDateOnlyDMY(p.date || p.created_at)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-rose-600">?{p.amount?.toLocaleString("en-IN")}</span>
                  <button onClick={() => handleApprove(p.id)} className="px-3 py-1.5 bg-emerald-500 text-white text-xs font-bold rounded-lg hover:bg-emerald-600 transition-all">Approve Payment</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Create Payment Voucher" maxWidth="max-w-3xl">
        <form id="createPaymentForm" onSubmit={handleFormSubmit} className="space-y-4 max-h-[70vh] overflow-y-auto px-1">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Payment Date <span className="text-rose-500">*</span></label>
              <input type="datetime-local" name="payment_date" value={formData.payment_date} onChange={handleChange} className={inputClasses(errors.payment_date)} />
              {errors.payment_date && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.payment_date}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Party Type <span className="text-rose-500">*</span></label>
              <select name="party_type" value={formData.party_type} onChange={handleChange} className={inputClasses(errors.party_type)}>
                <option value="">Select Type...</option>
                <option value="Supplier">Supplier</option>
                <option value="Contractor">Contractor</option>
              </select>
              {errors.party_type && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.party_type}</p>}
            </div>

            {formData.party_type === "Supplier" && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Supplier <span className="text-rose-500">*</span></label>
                <select name="supplier_id" value={formData.supplier_id} onChange={handleChange} className={inputClasses(errors.supplier_id)}>
                  <option value="">None</option>
                  {suppliers.map(s => <option key={s.id} value={s.id}>{s.name || s.supplier_name}</option>)}
                </select>
                {errors.supplier_id && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.supplier_id}</p>}
              </div>
            )}

            {formData.party_type === "Contractor" && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Contractor <span className="text-rose-500">*</span></label>
                <select name="contractor_id" value={formData.contractor_id} onChange={handleChange} className={inputClasses(errors.contractor_id)}>
                  <option value="">None</option>
                  {contractors.map(c => <option key={c.id} value={c.id}>{c.name || c.contractor_name || `Contractor #${c.id}`}</option>)}
                </select>
                {errors.contractor_id && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.contractor_id}</p>}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Vendor Bill</label>
              <select name="vendor_bill_id" value={formData.vendor_bill_id} onChange={handleChange} className={inputClasses(errors.vendor_bill_id)}>
                <option value="">None</option>
                {vendorBills.map(b => <option key={b.id} value={b.id}>{b.bill_number || `Bill #${b.id}`} - {b.vendor_name || b.supplier_name}</option>)}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Base Amount <span className="text-rose-500">*</span></label>
              <input type="number" name="base_amount" value={formData.base_amount} onChange={handleChange} className={inputClasses(errors.base_amount)} />
              {errors.base_amount && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.base_amount}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">GST Amount</label>
              <input type="number" name="gst_amount" value={formData.gst_amount} onChange={handleChange} className={inputClasses(errors.gst_amount)} />
              {errors.gst_amount && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.gst_amount}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Gross Amount</label>
              <input type="number" name="gross_amount" value={formData.gross_amount} onChange={handleChange} className={inputClasses(errors.gross_amount)} />
              {errors.gross_amount && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.gross_amount}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">TDS Amount</label>
              <input type="number" name="tds_amount" value={formData.tds_amount} onChange={handleChange} className={inputClasses(errors.tds_amount)} />
              {errors.tds_amount && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.tds_amount}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Retention Amount</label>
              <input type="number" name="retention_amount" value={formData.retention_amount} onChange={handleChange} className={inputClasses(errors.retention_amount)} />
              {errors.retention_amount && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.retention_amount}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Net Payable Amount <span className="text-rose-500">*</span></label>
              <input type="number" name="net_payable_amount" value={formData.net_payable_amount} onChange={handleChange} className={inputClasses(errors.net_payable_amount)} />
              {errors.net_payable_amount && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.net_payable_amount}</p>}
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Payment Method <span className="text-rose-500">*</span></label>
              <select name="payment_method" value={formData.payment_method} onChange={handleChange} className={inputClasses(errors.payment_method)}>
                <option value="BankTransfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Bank Account</label>
              <select name="bank_account_id" value={formData.bank_account_id} onChange={handleChange} className={inputClasses(errors.bank_account_id)}>
                <option value="">Select Bank Account...</option>
                {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.bank_name} - {b.account_type} - {b.account_number?.slice(-4)}</option>)}
              </select>
            </div>

            <div className="col-span-2 space-y-1.5">
              <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Reference No</label>
              <input type="text" name="reference_no" value={formData.reference_no} onChange={handleChange} className={inputClasses(errors.reference_no)} />
            </div>
          </div>
          
          <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6 sticky bottom-0 bg-white">
            <button type="button" onClick={() => setIsCreateModalOpen(false)} className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="px-8 py-2.5 bg-rose-600 text-white text-sm font-bold rounded-xl shadow-lg shadow-rose-600/20 hover:bg-rose-700 transition-all active:scale-95 disabled:opacity-50">
              {isSubmitting ? "Submitting..." : "Submit Payment Voucher"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// 4. Petty Cash Section
const PettyCashSection = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [pettyCashData, setPettyCashData] = useState<any[]>([]);
  const [expenseAccounts, setExpenseAccounts] = useState<any[]>([]);

  const fetchPettyCash = async () => {
    try {
      const res = await accountingService.getPettyCashLedger();
      setPettyCashData(Array.isArray(res) ? res : res?.items || res?.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    accountingService.getBankAccounts().then(res => setBankAccounts(Array.isArray(res) ? res : res?.data || [])).catch(() => { });
    accountingService.getAccounts({ limit: 100 }).then(res => {
      const accounts = Array.isArray(res) ? res : res?.items || res?.data || [];
      setExpenseAccounts(accounts);
    }).catch(() => { });
    fetchPettyCash();
  }, []);

  const [formData, setFormData] = useState({
    type: "CASH_OUT",
    transaction_date: new Date().toISOString().split("T")[0],
    category_id: 0,
    source_account_id: 0,
    amount: 0,
    paid_to_received_from: "",
    approved_by: 0,
    remarks: ""
  });
  
  const [errors, setErrors] = useState<Record<string, string>>({});

  const inputClasses = (error?: string) => 
    `w-full px-4 py-2.5 text-sm border rounded-xl outline-none transition-all ${
        error 
            ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50 focus:bg-white' 
            : 'border-slate-200 bg-slate-50 focus:border-blue-500'
    }`;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    let parsedValue: any = value;
    if (['category_id', 'source_account_id', 'approved_by', 'amount'].includes(name)) {
      parsedValue = Number(value) || 0;
    }
    setFormData(prev => ({ ...prev, [name]: parsedValue }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: "" }));
    }
  };

  const handleSaveTransaction = async () => {
    const newErrors: Record<string, string> = {};
    if (!formData.category_id) newErrors.category_id = "Category is required";
    if (!formData.source_account_id) newErrors.source_account_id = "Source Account is required";
    if (formData.amount <= 0) newErrors.amount = "Valid amount is required";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error("Please fill in all mandatory fields");
      return;
    }
    setIsSubmitting(true);
    try {
      await accountingService.createPettyCashTransaction({
        type: formData.type,
        transaction_date: formData.transaction_date,
        category_id: Number(formData.category_id),
        source_account_id: Number(formData.source_account_id),
        amount: Number(formData.amount),
        paid_to_received_from: formData.paid_to_received_from,
        approved_by: Number(formData.approved_by),
        remarks: formData.remarks
      });
      toast.success("Petty Cash transaction added successfully!");
      setIsModalOpen(false);
      setFormData({
        type: "CASH_OUT",
        transaction_date: new Date().toISOString().split("T")[0],
        category_id: 0,
        source_account_id: 0,
        amount: 0,
        paid_to_received_from: "",
        approved_by: 0,
        remarks: ""
      });
      fetchPettyCash();
    } catch (err: any) {
      handleApiError(err, "Failed to add transaction");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:justify-between sm:items-center bg-slate-50/50 gap-4">
        <div>
          <h3 className="font-bold text-slate-800">Petty Cash Management</h3>
          <p className="text-xs text-slate-500 mt-0.5">Record daily cash in / out for minor site expenses</p>
        </div>
        <div className="flex items-center gap-6">

          <button onClick={() => setIsModalOpen(true)} className="px-5 py-2.5 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700 transition-all shadow-sm shadow-indigo-500/20 active:scale-95 whitespace-nowrap">
            Create Petty Cash
          </button>
        </div>
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Record New Transaction" maxWidth="max-w-2xl">
        <div className="p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
            <div className="space-y-1.5"><label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Type</label><select name="type" value={formData.type} onChange={handleChange} className={inputClasses()}><option value="CASH_OUT">Cash Out (Expense)</option><option value="CASH_IN">Cash In (Top-up)</option></select></div>
            <div className="space-y-1.5"><label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Date</label><input type="date" name="transaction_date" value={formData.transaction_date} onChange={handleChange} className={inputClasses()} /></div>
            <div className="space-y-1.5"><label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Category <span className="text-rose-500">*</span></label><select name="category_id" value={formData.category_id} onChange={handleChange} className={inputClasses(errors.category_id)}><option value={0}>Select...</option>{expenseAccounts.filter(c => formData.type === 'CASH_OUT' ? (c.type === 'Expense' || c.account_type === 'Expense') : (c.type !== 'Expense' && c.account_type !== 'Expense')).map(c => <option key={c.id} value={c.id}>{c.account_name || c.name}</option>)}</select>{errors.category_id && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.category_id}</p>}</div>
            <div className="space-y-1.5"><label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Source Account <span className="text-rose-500">*</span></label><select name="source_account_id" value={formData.source_account_id} onChange={handleChange} className={inputClasses(errors.source_account_id)}><option value={0}>Select Source Account...</option>{bankAccounts.map(b => <option key={b.id} value={b.id}>{b.bank_name} - {b.account_number}</option>)}</select>{errors.source_account_id && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.source_account_id}</p>}</div>
            <div className="space-y-1.5"><label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Amount (₹) <span className="text-rose-500">*</span></label><input type="number" name="amount" value={formData.amount || ""} onChange={handleChange} placeholder="0" className={`${inputClasses(errors.amount)} font-bold`} />{errors.amount && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.amount}</p>}</div>
            <div className="space-y-1.5"><label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Paid To / Received From</label><input type="text" name="paid_to_received_from" value={formData.paid_to_received_from} onChange={handleChange} placeholder="Name" className={inputClasses()} /></div>
            <div className="space-y-1.5"><label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Approved By</label><select name="approved_by" value={formData.approved_by} onChange={handleChange} className={inputClasses()}><option value={0}>Select Approver...</option><option value={1}>Admin</option><option value={2}>Manager</option></select></div>
            <div className="sm:col-span-2 space-y-1.5"><label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Remarks</label><input type="text" name="remarks" value={formData.remarks} onChange={handleChange} placeholder="Description..." className={inputClasses()} /></div>
          </div>
          <div className="flex justify-end pt-4 border-t border-slate-100 gap-3">
            <button onClick={() => setIsModalOpen(false)} className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors">Cancel</button>
            <button onClick={handleSaveTransaction} disabled={isSubmitting} className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold py-2.5 px-6 rounded-xl transition-all shadow-sm shadow-indigo-500/20 active:scale-95">
              {isSubmitting ? "Saving..." : "Save Transaction"}
            </button>
          </div>
        </div>
      </Modal>
      <div className="p-5 border-b border-slate-100">
        <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl inline-block min-w-[200px]">
          <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Current Balance</p>
          <p className="text-2xl font-black text-indigo-600">₹24,500</p>
        </div>
      </div>
      <div className="overflow-x-auto p-0">
        <table className="w-full text-left">
          <thead className="bg-slate-50/60 border-b border-slate-100">
            <tr>
              {["Voucher No", "Date", "Type", "Category", "Source Account", "Remarks", "Paid To", "Approved By", "Cash In", "Cash Out", "Balance"].map(h => (
                <th key={h} className="px-4 py-3 text-[10px] font-black text-slate-700 uppercase tracking-widest whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {pettyCashData.length > 0 ? (
              pettyCashData.map((item, index) => (
                <tr key={item.id || index} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-3 text-xs font-bold text-slate-600">{item.voucher_no || item.id || '-'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{item.date ? item.date.split('T')[0] : (item.transaction_date ? item.transaction_date.split('T')[0] : '-')}</td>
                  <td className="px-4 py-3 text-xs text-slate-500"><span className={`px-2 py-1 rounded-md font-bold ${item.type === 'CASH_IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{item.type === 'CASH_IN' ? 'Cash In' : 'Cash Out'}</span></td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">{item.category?.name || item.category || expenseAccounts.find(c => c.id === item.category_id)?.account_name || item.category_id || '-'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{item.source_account?.bank_name || bankAccounts.find(b => b.id === item.source_account_id)?.bank_name || item.source_account_id || '-'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{item.remarks || item.description || '-'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{item.paid_to || item.paid_to_received_from || '-'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{item.approved_by ? (item.approved_by === 1 ? 'Admin' : 'Manager') : '-'}</td>
                  <td className="px-4 py-3 text-xs text-emerald-600 text-right">{parseFloat(item.cash_in) > 0 ? `₹${item.cash_in}` : (item.type === 'CASH_IN' ? `₹${item.amount}` : '—')}</td>
                  <td className="px-4 py-3 text-xs text-rose-600 text-right font-bold">{parseFloat(item.cash_out) > 0 ? `₹${item.cash_out}` : (item.type === 'CASH_OUT' ? `₹${item.amount}` : '—')}</td>
                  <td className="px-4 py-3 text-xs font-bold text-slate-800 text-right">₹{item.balance || '0'}</td>
                </tr>
              ))
            ) : (
              <tr><td colSpan={11} className="text-center py-8 text-xs text-slate-400">No transactions found</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};



const CreateFundTransferModal = ({ isOpen, onClose, onSuccess }: { isOpen: boolean; onClose: () => void; onSuccess: () => void }) => {
  const [formData, setFormData] = useState({
    from_account_id: 0,
    to_account_id: 0,
    amount: 0,
    transfer_date: new Date().toISOString().split('T')[0],
    reference_number: "",
    remarks: ""
  });
  const [isLoading, setIsLoading] = useState(false);
  const [accountsList, setAccountsList] = useState<any[]>([]);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const inputClasses = (error?: string) => 
    `w-full px-3 py-2 text-sm border rounded-xl outline-none transition-all ${
        error 
            ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50 focus:bg-white' 
            : 'border-slate-200 bg-slate-50 focus:border-blue-500'
    }`;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    let parsedValue: any = value;
    if (['from_account_id', 'to_account_id', 'amount'].includes(name)) {
      parsedValue = Number(value) || 0;
    }
    setFormData(prev => ({ ...prev, [name]: parsedValue }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: "" }));
    }
  };

  useEffect(() => {
    if (isOpen) {
      accountingService.getBankAccounts().then(res => setAccountsList(Array.isArray(res) ? res : res?.data || [])).catch(() => { });
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: Record<string, string> = {};
    if (!formData.from_account_id) newErrors.from_account_id = "From Account is required";
    if (!formData.to_account_id) newErrors.to_account_id = "To Account is required";
    if (formData.from_account_id && formData.to_account_id && formData.from_account_id === formData.to_account_id) {
        newErrors.to_account_id = "Cannot transfer to same account";
    }
    if (formData.amount <= 0) newErrors.amount = "Valid amount is required";
    if (!formData.transfer_date) newErrors.transfer_date = "Transfer date is required";
    if (!formData.reference_number) newErrors.reference_number = "Reference number is required";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error("Please fill in all mandatory fields");
      return;
    }

    setIsLoading(true);
    try {
      await accountingService.createFundTransfer(formData);
      toast.success("Fund Transfer Created!");
      onSuccess();
      onClose();
    } catch (err: any) {
      handleApiError(err, "Failed to create fund transfer");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create Fund Transfer" maxWidth="max-w-xl" footer={
      <>
        <button type="button" onClick={onClose} className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors">Cancel</button>
        <button onClick={handleSubmit} disabled={isLoading} className="px-8 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-xl shadow-lg shadow-blue-600/20 hover:bg-blue-700 transition-all active:scale-95 disabled:opacity-50">
          {isLoading ? "Creating..." : "Create Transfer"}
        </button>
      </>
    }>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">From Account <span className="text-rose-500">*</span></label>
          <select name="from_account_id" value={formData.from_account_id || ""} onChange={handleChange} className={inputClasses(errors.from_account_id) + " cursor-pointer"}>
            <option value="">Select From Account</option>
            {accountsList.map(acc => <option key={acc.id} value={acc.id}>{acc.bank_name} - {acc.account_number}</option>)}
          </select>
          {errors.from_account_id && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.from_account_id}</p>}
        </div>
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">To Account <span className="text-rose-500">*</span></label>
          <select name="to_account_id" value={formData.to_account_id || ""} onChange={handleChange} className={inputClasses(errors.to_account_id) + " cursor-pointer"}>
            <option value="">Select To Account</option>
            {accountsList.map(acc => <option key={acc.id} value={acc.id}>{acc.bank_name} - {acc.account_number}</option>)}
          </select>
          {errors.to_account_id && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.to_account_id}</p>}
        </div>
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Amount <span className="text-rose-500">*</span></label>
          <input type="number" name="amount" value={formData.amount || ""} onChange={handleChange} className={inputClasses(errors.amount)} />
          {errors.amount && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.amount}</p>}
        </div>
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Transfer Date <span className="text-rose-500">*</span></label>
          <input type="date" name="transfer_date" value={formData.transfer_date} onChange={handleChange} className={inputClasses(errors.transfer_date)} />
          {errors.transfer_date && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.transfer_date}</p>}
        </div>
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Reference Number <span className="text-rose-500">*</span></label>
          <input type="text" name="reference_number" value={formData.reference_number} onChange={handleChange} className={inputClasses(errors.reference_number)} />
          {errors.reference_number && <p className="text-rose-500 text-[10px] font-bold mt-1 ml-1">{errors.reference_number}</p>}
        </div>
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Remarks</label>
          <input type="text" name="remarks" value={formData.remarks} onChange={handleChange} className={inputClasses()} />
        </div>
      </form>
    </Modal>
  );
};

// 6. Bank Transactions
const BankTransactionsSection = () => {
  const [activeSubTab, setActiveSubTab] = useState("deposits");
  const [transactions, setTransactions] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);

  useEffect(() => {
    projectService.getProjects(100).then(res => {
      const list = Array.isArray(res) ? res : (res?.items || res?.data || []);
      setProjects(list);
    }).catch(() => { });
  }, []);

  const fetchTransfers = () => {
    setIsLoading(true);
    accountingService.getFundTransfers().then(res => {
      const raw = Array.isArray(res) ? res : res?.data || [];
      const sorted = [...raw].sort((a: any, b: any) => {
        const timeA = new Date(a.transfer_date || a.created_at || 0).getTime() || (Number(a.id) || 0);
        const timeB = new Date(b.transfer_date || b.created_at || 0).getTime() || (Number(b.id) || 0);
        return timeB - timeA;
      });
      setTransfers(sorted);
    }).finally(() => setIsLoading(false));
  };

  const subTabs = [
    { key: "deposits", label: "Bank Deposits" },
    { key: "withdrawals", label: "Bank Withdrawals" },
    { key: "transfers", label: "Fund Transfers" },
    { key: "history", label: "Transaction History" },
  ];

  useEffect(() => {
    if (activeSubTab === "history") {
      setIsLoading(true);
      accountingService.getTransactions().then(res => {
        const raw = Array.isArray(res) ? res : res?.data || [];
        const sorted = [...raw].sort((a: any, b: any) => {
          const timeA = new Date(a.created_at || a.date || a.transaction_date || 0).getTime() || (Number(a.id) || 0);
          const timeB = new Date(b.created_at || b.date || b.transaction_date || 0).getTime() || (Number(b.id) || 0);
          return timeB - timeA;
        });
        setTransactions(sorted);
      }).catch(() => {
        toast.error("Failed to fetch transactions");
      }).finally(() => {
        setIsLoading(false);
      });
    } else if (activeSubTab === "transfers") {
      fetchTransfers();
    }
  }, [activeSubTab]);

  return (
    <div className="space-y-5">
      <div className="flex bg-white border border-slate-200 rounded-xl p-1 gap-1 w-fit">
        {subTabs.map(t => (
          <button key={t.key} onClick={() => setActiveSubTab(t.key)}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${activeSubTab === t.key ? "bg-indigo-500 text-white shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {activeSubTab === "history" ? (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-slate-800">All Transactions</h3>
              <p className="text-xs text-slate-400 mt-0.5">List of all cash inflows and outflows</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50/60 border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3 text-[10px] font-black text-slate-700 uppercase tracking-widest whitespace-nowrap">Type</th>
                  <th className="px-4 py-3 text-[10px] font-black text-slate-700 uppercase tracking-widest whitespace-nowrap">Mode</th>
                  <th className="px-4 py-3 text-[10px] font-black text-slate-700 uppercase tracking-widest whitespace-nowrap">Project</th>
                  <th className="px-4 py-3 text-[10px] font-black text-slate-700 uppercase tracking-widest whitespace-nowrap text-right">Amount</th>
                  <th className="px-4 py-3 text-[10px] font-black text-slate-700 uppercase tracking-widest whitespace-nowrap">Reference</th>
                  <th className="px-4 py-3 text-[10px] font-black text-slate-700 uppercase tracking-widest whitespace-nowrap">Dates</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {isLoading ? (
                  <tr><td colSpan={6} className="text-center py-5 text-sm text-slate-500">Loading...</td></tr>
                ) : transactions.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-5 text-sm text-slate-500">No transactions found.</td></tr>
                ) : (
                  transactions.map(t => (
                    <tr key={t.id || t.reference || Math.random()} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-4 py-3 text-xs text-slate-500 capitalize">{t.type || '-'}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{t.mode || '-'}</td>
                      <td className="px-4 py-3 text-xs text-slate-700 font-medium">
                        <ProjectNameCell projectId={t.project_id} item={t} projects={projects} />
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-800 text-right">₹ {Number(t.amount || 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 font-mono">{t.reference || '-'}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        <div><span className="text-slate-400">Cre:</span> {t.created_at ? formatDateTimeDMY(t.created_at) : '-'}</div>
                        <div className="mt-0.5"><span className="text-slate-400">Upd:</span> {t.updated_at ? formatDateTimeDMY(t.updated_at) : '-'}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeSubTab === "transfers" ? (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-slate-800">Fund Transfers</h3>
              <p className="text-xs text-slate-400 mt-0.5">Manage fund transfers between accounts</p>
            </div>
            <button onClick={() => setIsTransferModalOpen(true)} className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm hover:bg-indigo-700 transition-all">+ New Transfer</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50/60 border-b border-slate-100">
                <tr>
                  {["Date", "Ref No", "From", "To", "Remarks", "Amount"].map(h => (
                    <th key={h} className="px-4 py-3 text-[10px] font-black text-slate-700 uppercase tracking-widest whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {isLoading ? (
                  <tr><td colSpan={6} className="text-center py-5 text-sm text-slate-500">Loading...</td></tr>
                ) : transfers.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-5 text-sm text-slate-500">No transfers found.</td></tr>
                ) : (
                  transfers.map(tr => (
                    <tr key={tr.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-4 py-3 text-xs text-slate-500">{formatDateOnlyDMY(tr.transfer_date || tr.created_at)}</td>
                      <td className="px-4 py-3 text-xs font-bold text-indigo-600">{tr.reference_number}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-700">{tr.from_account_id}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-700">{tr.to_account_id}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{tr.remarks}</td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-800">₹{tr.amount}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <CreateFundTransferModal isOpen={isTransferModalOpen} onClose={() => setIsTransferModalOpen(false)} onSuccess={fetchTransfers} />
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h3 className="font-bold text-slate-800">{subTabs.find(t => t.key === activeSubTab)?.label}</h3>
            <p className="text-xs text-slate-400 mt-0.5">Manage and record bank transactions</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50/60 border-b border-slate-100">
                <tr>
                  {["Date", "Ref No", "Description", "Amount", "Status"].map(h => (
                    <th key={h} className="px-4 py-3 text-[10px] font-black text-slate-700 uppercase tracking-widest whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                <tr className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDateOnlyDMY("2024-05-18")}</td>
                  <td className="px-4 py-3 text-xs font-bold text-indigo-600">TRX-001</td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-700">Sample {subTabs.find(t => t.key === activeSubTab)?.label}</td>
                  <td className="px-4 py-3 text-xs font-bold text-slate-800">₹1,50,000</td>
                  <td className="px-4 py-3 text-xs"><span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full font-bold">Completed</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};



// --- MAIN COMPONENT ---

type TabKey = "receipts" | "payments" | "fund-transfer" | "petty-cash";

const TABS: { key: TabKey; label: string }[] = [
  { key: "receipts", label: "Receipt" },
  { key: "payments", label: "Payment" },
  { key: "fund-transfer", label: "Fund Transfer" },
  { key: "petty-cash", label: "Petty Cash" },
];

const PaymentsReceiptsPage = () => {
  const { category } = useParams<{ category?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const subTab = searchParams.get("sub") || undefined;

  const resolveTab = (): TabKey => {
    const pathParts = location.pathname.split("/").filter(Boolean);
    const lastPart = pathParts[pathParts.length - 1];
    const currentSub = category || lastPart;

    const map: Record<string, TabKey> = {
      "receipts": "receipts",
      "payments": "payments",
      "petty-cash": "petty-cash",
      "fund-transfer": "fund-transfer",
    };
    return map[currentSub || ""] || "receipts";
  };

  const [activeTab, setActiveTab] = useState<TabKey>(resolveTab);

  useEffect(() => {
    setActiveTab(resolveTab());
  }, [category, location.pathname]);

  const handleTabChange = (key: TabKey) => {
    setActiveTab(key);
    navigate(`/accountant/payments/${key}`, { replace: true });
  };

  return (
    <>
      <Navbar title="Payments & Receipts" breadcrumb={["Accountant", "Payments & Receipts"]} />

      <PageTransition className="p-4 md:p-6 bg-slate-50 min-h-[calc(100vh-64px)] overflow-y-auto font-inter pb-8">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 md:mb-8 w-full">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Payments & Receipts</h1>
            <p className="text-slate-500 text-sm mt-1">Manage all cash inflows, outflows, petty cash, and bank transactions.</p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex gap-2 bg-slate-100/70 rounded-xl p-1.5 mb-6 overflow-x-auto w-fit border border-slate-200">
          {TABS.map(tab => (
            <button key={tab.key} onClick={() => handleTabChange(tab.key)}
              className={`px-5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-all ${activeTab === tab.key ? "bg-white text-blue-600 shadow-sm border border-slate-200 font-bold" : "text-slate-500 hover:text-slate-700"
                }`}>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Rendering */}
        {activeTab === "receipts" && <ReceiptsSection initialSubTab={subTab} key={subTab || "receive"} />}
        {activeTab === "payments" && <PaymentsSection initialSubTab={subTab} key={subTab || "vendor"} />}
        {activeTab === "fund-transfer" && <BankTransactionsSection />}
        {activeTab === "petty-cash" && <PettyCashSection />}
      </PageTransition>
    </>
  );
};

export default PaymentsReceiptsPage;

