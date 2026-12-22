import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "../../components/common/Navbar";
import PageTransition from "../../components/common/PageTransition";
import StatCard from "../../components/common/StatCard";
import Pagination from "../../components/common/Pagination";
import CreateClientModal from "../../components/forms/CreateClientModal";
import toast from "react-hot-toast";
import ConfirmModal from "../../components/common/ConfirmModal";
import { Eye, Edit2, Trash2, Users, IndianRupee, FileSpreadsheet, FileText } from "lucide-react";
import SortDropdown from "../../components/common/SortDropdown";
import { userService } from "../../services/userService";
import type { User, UserRole } from "../../types/user";
import { getFullImageUrl } from "../../utils/imageUtils";
import ClientPaymentsList from "../../components/dashboard/ClientPaymentsList";
import ClientPaymentAnalyticsUI from "../../components/dashboard/ClientPaymentAnalytics";
import { clientPaymentService } from "../../services/clientPaymentService";
import ProjectSelector from "../../components/common/ProjectSelector";
import { financeService } from "../../services/financeService";
import { quotationService } from "../../services/quotationService";
import { projectService } from "../../services/projectService";
import { settingsService } from "../../services/settingsService";
import { useProject } from "../../context/ProjectContext";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";


const ClientsPage = () => {
  const navigate = useNavigate();
  const { selectedProjectId } = useProject();
  const [clients, setClients] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<any>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("latest");
  const PAGE_SIZE = 10;

  const [activeTab, setActiveTab] = useState<"clients" | "payments">("clients");
  const [isExporting, setIsExporting] = useState(false);

  const fetchClients = async () => {
    try {
      setIsLoading(true);
      const [res, allInvoices, allQuotations, allProjects] = await Promise.all([
        userService.getAllUsers(100, 0),
        financeService.getInvoices(100, 0).catch(() => []),
        quotationService.getQuotations(100, 0).catch(() => []),
        projectService.getProjects(100, 0).catch(() => ({ items: [] })),
      ]);
      const userList = Array.isArray(res) ? res : (res.items || res.data || res.users || []);
      const projectList = Array.isArray(allProjects) ? allProjects : (allProjects?.items || allProjects?.data || []);

      const invMap = new Map();
      const invProjNameMap = new Map();

      // Map projects by id and client info
      projectList.forEach((p: any) => {
        if (p && p.project_name) {
          if (p.id) invMap.set(Number(p.id), p.project_name);
          if (p.client_id) invProjNameMap.set(Number(p.client_id), p.project_name);
          if (p.client_name) invProjNameMap.set(p.client_name.toLowerCase().trim(), p.project_name);
        }
      });

      (Array.isArray(allInvoices) ? allInvoices : []).forEach((inv: any) => {
        const cid = inv.owner_id || inv.user_id || inv.client_id;
        if (cid) {
          if (inv.project_id) invMap.set(Number(cid), inv.project_id);
          if (inv.project_name) invProjNameMap.set(Number(cid), inv.project_name);
        }
      });
      (Array.isArray(allQuotations) ? allQuotations : []).forEach((quo: any) => {
        if (quo.project_name) {
          if (quo.client_user_id) invProjNameMap.set(Number(quo.client_user_id), quo.project_name);
          if (quo.client_name) {
            invProjNameMap.set(quo.client_name.toLowerCase().trim(), quo.project_name);
          }
        }
      });

      // Filter for Client role with robust check and map to UI format
      const clientList = userList
        .filter((u: any) => {
          const role = typeof u.role === "string" ? u.role : u.role?.name || "";
          return role.toLowerCase() === "client";
        })
        .map((u: User) => {
          const cName = (u.full_name || "").toLowerCase().trim();
          const projId = u.project_id || invMap.get(Number(u.user_id));
          const projName = u.project_name || invProjNameMap.get(Number(u.user_id)) || invProjNameMap.get(cName);

          return {
            id: u.user_id,
            name: u.full_name,
            company: u.designation || "N/A",
            email: u.email,
            mobile: u.mobile_number,
            project: projName || (projId ? (invMap.get(Number(projId)) || `Project #${projId}`) : null) || "—",
            status: u.is_active ? "Active" : "Inactive",
            profile_image: getFullImageUrl((u as any).profile_image || (u as any).avatar),
            pan_number: (u as any).pan_number || (u as any).pan || "—",
            aadhar_number: (u as any).aadhaar_number || (u as any).aadhar_number || (u as any).aadhar || "—",
            joining_date: (u as any).joining_date || (u as any).created_at || null,
            address: u.address || "",
          };
        });

      setClients(clientList);
    } catch (error) {
      toast.error("Failed to fetch clients");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  const filteredClients = clients.filter(
    (c) =>
      (c.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.company || "").toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const sortedClients = useMemo(() => {
    return [...filteredClients].sort((a, b) => {
      return sortOrder === "latest" ? b.id - a.id : a.id - b.id;
    });
  }, [filteredClients, sortOrder]);

  const pagedClients = sortedClients.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  // Reset to page 0 on search
  useEffect(() => {
    setCurrentPage(0);
  }, [searchTerm]);

  const handleCreateOrUpdate = async (data: any) => {
    try {
      // Strip "+91 " prefix so it doesn't corrupt the query param (+ becomes space in URL encoding)
      const rawMobile = (data.mobile_number || data.mobile || "").replace(/^\+91\s*/, "").replace(/\D/g, "");

      const userData: Partial<User> = {
        full_name: data.full_name || data.name,
        email: data.email,
        mobile_number: rawMobile,
        designation: data.designation || data.company,
        address: data.address || data.project,
        pan_number: data.pan_number,
        aadhaar_number: data.aadhaar_number,
        joining_date: data.joining_date,
        role: "Client" as UserRole,
        is_active: data.is_active,
      };

      if (!editingClient && data.password) (userData as any).password = data.password;
      if (data.profile_image instanceof File) (userData as any).profile_image = data.profile_image;

      if (editingClient) {
        await userService.updateUser(editingClient.id, userData);
        toast.success("Client profile updated.");
      } else {
        await userService.createUser(userData);
        toast.success("New client onboarded!");
      }
      setIsModalOpen(false);
      setEditingClient(null);
      fetchClients();
    } catch (error) {
      toast.error(editingClient ? "Failed to update client" : "Failed to onboard client");
      console.error(error);
    }
  };

  const handleDelete = async () => {
    if (clientToDelete) {
      try {
        const clientObj = clients.find(c => c.id === clientToDelete);
        await userService.deleteUser(clientToDelete);
        
        // Track deleted client to prevent future logins and document receipt
        const deletedList = JSON.parse(localStorage.getItem("infrapilot_deleted_clients") || "[]");
        const cleanMobile = clientObj?.mobile ? String(clientObj.mobile).replace(/\D/g, "").slice(-10) : "";
        const updatedList = [
          ...deletedList.filter((d: any) => d.id !== clientToDelete && (!cleanMobile || d.mobile !== cleanMobile)),
          {
            id: clientToDelete,
            name: clientObj?.name || "",
            mobile: cleanMobile,
            email: clientObj?.email || "",
            deletedAt: new Date().toISOString()
          }
        ];
        localStorage.setItem("infrapilot_deleted_clients", JSON.stringify(updatedList));

        // If active session belongs to this deleted client, revoke it immediately
        const curUserStr = localStorage.getItem("infrapilot_user");
        if (curUserStr) {
          try {
            const cur = JSON.parse(curUserStr);
            const curId = Number(cur.id || cur.user_id);
            const curMobile = (cur.mobile || "").replace(/\D/g, "").slice(-10);
            if (curId === clientToDelete || (cleanMobile && curMobile === cleanMobile)) {
              localStorage.removeItem("infrapilot_user");
              localStorage.removeItem("client_selected_project_id");
            }
          } catch {}
        }

        toast.success("Client removed from database.");
        setIsDeleteModalOpen(false);
        setClientToDelete(null);
        fetchClients();
      } catch (error) {
        toast.error("Failed to delete client");
        console.error(error);
      }
    }
  };

  const handleExportExcel = async () => {
    if (isExporting) return;
    setIsExporting(true);
    toast.loading("Exporting payments to Excel...", { id: "export" });
    try {
      await clientPaymentService.exportExcel();
      toast.success("Exported successfully", { id: "export" });
    } catch (error) {
      toast.error("Failed to export Excel", { id: "export" });
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf = async () => {
    if (isExporting) return;
    setIsExporting(true);
    toast.loading("Exporting payments to PDF...", { id: "export" });
    try {
      const [payments, companySettings] = await Promise.all([
        clientPaymentService.getPaymentHistory(
          selectedProjectId ? { project_id: selectedProjectId } : undefined
        ),
        settingsService.getCompanySettings().catch((error) => {
          console.error("Failed to load company settings for payment PDF:", error);
          return null;
        }),
      ]);
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const centerX = pageWidth / 2;
      const companyName = companySettings?.company_name?.trim() || "InfraPilot";
      const contactDetails = [
        companySettings?.mobile_number ? `Tel: ${companySettings.mobile_number}` : "",
        companySettings?.email ? `Email: ${companySettings.email}` : "",
        companySettings?.gst_number ? `GSTIN: ${companySettings.gst_number}` : "",
      ].filter(Boolean);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.text(companyName, centerX, 18, { align: "center" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(70, 70, 70);
      let headerY = 25;
      if (companySettings?.address) {
        const addressLines = doc.splitTextToSize(companySettings.address, pageWidth - 28);
        doc.text(addressLines, centerX, headerY, { align: "center" });
        headerY += addressLines.length * 4;
      }
      if (contactDetails.length > 0) {
        const contactLines = doc.splitTextToSize(contactDetails.join(" | "), pageWidth - 28);
        doc.text(contactLines, centerX, headerY, { align: "center" });
        headerY += contactLines.length * 4;
      }

      doc.setTextColor(20, 20, 20);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.text("Client Payments Report", 14, headerY + 9);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.text(`Generated On: ${new Date().toLocaleString("en-GB")}`, 14, headerY + 16);

      const totalAmount = payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
      autoTable(doc, {
        startY: headerY + 22,
        head: [["Payment No", "Client", "Project", "Amount", "Method", "Status", "Date"]],
        body: payments.map((payment) => {
          const date = payment.payment_date || payment.created_at || "";
          const parsedDate = date ? new Date(date) : null;
          return [
            payment.payment_no || `CP${String(payment.id).padStart(6, "0")}`,
            payment.client_name || payment.user_name || "—",
            payment.project_name || "—",
            `Rs. ${Number(payment.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            payment.payment_method || payment.method || "—",
            (payment.payment_status || "Pending").replace(/_/g, " ").toUpperCase(),
            parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toLocaleDateString("en-GB") : date || "—",
          ];
        }),
        headStyles: { fillColor: [238, 242, 120], textColor: [25, 25, 25] },
        styles: { fontSize: 8, cellPadding: 2.5 },
        margin: { left: 14, right: 14 },
      });

      const finalY = (doc as any).lastAutoTable?.finalY || headerY + 22;
      let summaryY = finalY + 12;
      if (summaryY + 34 > doc.internal.pageSize.getHeight() - 14) {
        doc.addPage();
        summaryY = 20;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(`Total Payments: ${payments.length}`, 14, summaryY);
      doc.text(`Total Amount: Rs. ${totalAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 14, summaryY + 6);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9);
      doc.text("This is a system generated report.", 14, summaryY + 22);
      doc.save(`Client_Payments_Export_${new Date().toISOString().split("T")[0]}.pdf`);
      toast.success("Exported successfully", { id: "export" });
    } catch (error) {
      console.error("Failed to export payments to PDF:", error);
      toast.error("Failed to export PDF", { id: "export" });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <Navbar title={activeTab === 'clients' ? "Client Management" : "Client Payments"} breadcrumb={["Admin", activeTab === 'clients' ? "Clients" : "Client Payments"]} />

      <PageTransition className="p-6 bg-slate-50 min-h-screen">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
              {activeTab === 'clients' ? "Client Portfolio" : "Payments Console"}
            </h1>
            <p className="text-slate-500 text-sm">
              {activeTab === 'clients'
                ? "Manage client relationships, project links, and statuses."
                : "Track financial history, verify payments, and manage invoices."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'payments' && (
              <>
                <ProjectSelector variant="page" hideAllProjects={true} />
                <button
                  onClick={handleExportExcel}
                  className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-bold shadow-sm hover:bg-slate-50 transition-all"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Export Excel
                </button>
                <button
                  onClick={handleExportPdf}
                  className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-bold shadow-sm hover:bg-slate-50 transition-all"
                >
                  <FileText className="w-4 h-4 text-rose-600" /> Export PDF
                </button>
              </>
            )}
            {activeTab === 'clients' && (
              <button
                onClick={() => {
                  setEditingClient(null);
                  setIsModalOpen(true);
                }}
                className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all"
              >
                + Add Client
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex p-1.5 bg-slate-200/50 backdrop-blur-sm rounded-2xl mb-8 w-fit border border-white/50 shadow-inner overflow-x-auto max-w-full">
          <button
            onClick={() => setActiveTab("clients")}
            className={`relative flex items-center gap-2 px-6 py-3 text-sm font-bold transition-all ${activeTab === "clients" ? "text-primary bg-white rounded-xl shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
          >
            <span className="relative z-10"><Users className="w-4 h-4" /></span>
            <span className="relative z-10 font-bold">Client Portfolio</span>
          </button>
          <button
            onClick={() => setActiveTab("payments")}
            className={`relative flex items-center gap-2 px-6 py-3 text-sm font-bold transition-all ${activeTab === "payments" ? "text-primary bg-white rounded-xl shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
          >
            <span className="relative z-10"><IndianRupee className="w-4 h-4" /></span>
            <span className="relative z-10 font-bold">Client Payments</span>
          </button>
        </div>

        {activeTab === 'clients' ? (
          <>
            {/* Stats Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
              <StatCard
                title="Total Clients"
                value={clients.length.toString()}
                sub="All registered clients"
                accent="text-primary"
              />
              <StatCard
                title="Active Clients"
                value={clients.filter(c => c.status === 'Active').length.toString()}
                sub="Currently active relationships"
                accent="text-emerald-500"
              />
              <StatCard
                title="Inactive Clients"
                value={clients.filter(c => c.status === 'Inactive').length.toString()}
                sub="Deactivated or on hold"
                accent="text-rose-500"
              />
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden min-h-[400px] flex flex-col">
              <div className="p-4 border-b border-slate-50">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="relative flex-1 max-w-md w-full">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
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
                          d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                        />
                      </svg>
                    </span>
                    <input
                      type="text"
                      placeholder="Search by name or company..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                  </div>
                  <SortDropdown value={sortOrder} onChange={setSortOrder} />
                </div>
              </div>

              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-50/50 text-slate-400 text-[10px] font-bold uppercase tracking-widest border-b border-slate-50">
                      <th className="px-6 py-4">Client & Company</th>
                      <th className="px-6 py-4">Phone Number</th>
                      <th className="px-6 py-4">Email Address</th>
                      <th className="px-6 py-4">PAN No.</th>
                      <th className="px-6 py-4">Aadhar No.</th>
                      <th className="px-6 py-4">Joining Date</th>
                      <th className="px-6 py-4">Linked Project</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {isLoading ? (
                      <tr>
                        <td colSpan={9} className="px-6 py-12 text-center text-slate-400 italic text-sm">
                          <div className="flex items-center justify-center gap-2">
                            <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                            Loading clients...
                          </div>
                        </td>
                      </tr>
                    ) : filteredClients.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-6 py-12 text-center text-slate-400 italic text-sm">
                          No clients found.
                        </td>
                      </tr>
                    ) : (
                      pagedClients.map((c) => (
                        <tr
                          key={c.id}
                          className="hover:bg-slate-50/50 transition-colors group"
                        >
                          <td className="px-6 py-4">
                            <div
                              onClick={() => navigate(`/admin/clients/${c.id}`)}
                              className="cursor-pointer group/link flex items-center gap-3"
                            >
                              {/* Avatar */}
                              <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0 overflow-hidden border border-slate-100">
                                {c.profile_image ? (
                                  <img src={c.profile_image} alt={c.name} className="w-full h-full object-cover" />
                                ) : (
                                  <span className="text-sm font-bold text-primary">{(c.name || "?")[0].toUpperCase()}</span>
                                )}
                              </div>
                              <div>
                                <p className="font-bold text-slate-700 group-hover/link:text-primary transition-colors">
                                  {c.name}
                                </p>
                                <p className="text-slate-500 text-xs font-semibold">{c.company}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-xs font-semibold text-slate-600">
                            {c.mobile || "—"}
                          </td>
                          <td className="px-6 py-4 text-xs font-semibold text-slate-600">
                            {c.email || "—"}
                          </td>
                          <td className="px-6 py-4 text-xs font-mono font-bold text-slate-700">
                            {c.pan_number}
                          </td>
                          <td className="px-6 py-4 text-xs font-mono font-bold text-slate-700">
                            {c.aadhar_number}
                          </td>
                          <td className="px-6 py-4 text-xs text-slate-600 font-semibold">
                            {c.joining_date ? new Date(c.joining_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—"}
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-600 font-bold">
                            {c.project}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-widest uppercase ${c.status === "Active"
                                ? "bg-emerald-100 text-emerald-600"
                                : "bg-amber-100 text-amber-600"
                                }`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-3">
                              <button
                                onClick={() => navigate(`/admin/clients/${c.id}`)}
                                className="p-1.5 text-slate-400 hover:text-primary transition-all duration-200"
                                title="View Profile"
                              >
                                <Eye className="w-4.5 h-4.5" strokeWidth={1.5} />
                              </button>
                              <button
                                onClick={() => {
                                  setEditingClient(c);
                                  setIsModalOpen(true);
                                }}
                                className="p-1.5 text-slate-400 hover:text-amber-500 transition-all duration-200"
                                title="Edit Client"
                              >
                                <Edit2 className="w-4.5 h-4.5" strokeWidth={1.5} />
                              </button>
                              <button
                                onClick={() => {
                                  setClientToDelete(c.id);
                                  setIsDeleteModalOpen(true);
                                }}
                                className="p-1.5 text-slate-400 hover:text-rose-500 transition-all duration-200"
                                title="Delete Client"
                              >
                                <Trash2 className="w-4.5 h-4.5" strokeWidth={1.5} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )))}
                  </tbody>
                </table>
              </div>
              {!isLoading && (
                <Pagination
                  currentPage={currentPage}
                  totalItems={sortedClients.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setCurrentPage}
                  label="Clients"
                />
              )}
            </div>
          </>
        ) : (
          <>
            <ClientPaymentAnalyticsUI />
            <ClientPaymentsList />
          </>
        )}
      </PageTransition>

      <CreateClientModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingClient(null);
        }}
        onSubmit={handleCreateOrUpdate}
        initialData={editingClient}
      />

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setClientToDelete(null);
        }}
        onConfirm={handleDelete}
        title="Delete Client Profile"
        message="Are you sure you want to remove this client? This will delete their access to the client portal and all linked financial history."
        confirmText="Delete Profile"
        type="danger"
      />
    </>
  );
};

export default ClientsPage;
