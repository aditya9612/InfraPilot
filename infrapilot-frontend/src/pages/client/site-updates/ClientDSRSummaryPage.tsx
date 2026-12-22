import { useEffect, useState, useCallback, useRef } from "react";
import Navbar from "../../../components/common/Navbar";
import Pagination from "../../../components/common/Pagination";
import { dsrService } from "../../../services/dsrService";
import { reportService } from "../../../services/reportService";
import { sitePhotoService } from "../../../services/sitePhotoService";
import DPRDetailModal from "../../../components/dsr/DPRDetailModal";
import Modal from "../../../components/common/Modal";
import type { DprFullReport } from "../../../types/dsr";
import { useClientProjectId } from "../../../hooks/useClientProjectId";
import { Search, ChevronDown, ChevronUp, Download, ImageIcon, Trash2, X, Maximize2, RefreshCw, Eye, FileText, FileSpreadsheet, CheckCircle2, XCircle } from "lucide-react";
import toast from "react-hot-toast";

const ClientDSRSummaryPage = () => {
  const [reports, setReports] = useState<any[]>([]);
  const [filteredReports, setFilteredReports] = useState<any[]>([]);
  const [selectedPhoto, setSelectedPhoto] = useState<{id: number, url: string} | null>(null);
  const [selectedReportForView, setSelectedReportForView] = useState<any | null>(null);
  const [selectedFullReport, setSelectedFullReport] = useState<DprFullReport | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [clientActionModal, setClientActionModal] = useState<{ type: "approve" | "reject"; report: any } | null>(null);
  const [clientActionRemarks, setClientActionRemarks] = useState("");
  const [isActing, setIsActing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL STATUS");
  const [dateFilter, setDateFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  // Export Modals State
  const [isDownloadDropdownOpen, setIsDownloadDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pdfReportDate, setPdfReportDate] = useState("");
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [excelFilters, setExcelFilters] = useState({
    start_date: "",
    end_date: "",
    contractor_name: ""
  });
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const { projectId } = useClientProjectId();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDownloadDropdownOpen(false);
      }
    };
    if (isDownloadDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDownloadDropdownOpen]);

  const fetchDsrData = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoading(true);
      const response: any = await dsrService.getDsrByProject(projectId, { limit: 100, offset: 0 });
      
      if (response.meta?.total !== undefined) {
        setTotalCount(response.meta.total);
      } else {
        setTotalCount(Array.isArray(response) ? response.length : (response.items?.length || 0));
      }

      let items: any[] = Array.isArray(response) ? response : (response.items || response.data || []);
      
      const formatted = await Promise.all(items.map(async (item: any) => {
        const resolveStaticUrl = (path: string) => {
          if (!path) return "";
          if (path.startsWith('http') || path.startsWith('data:')) return path;
          let baseUrl = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
          const cleanBase = baseUrl.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
          const cleanPath = path.startsWith('/') ? path : `/${path}`;
          return `${cleanBase}${cleanPath}`;
        };

        let gallery: any[] = [];
        try {
          const photoData = await dsrService.getDsrPhotos(item.id);
          gallery = photoData.map((p: any) => ({
            id: p.id,
            url: resolveStaticUrl(p.url)
          }));
        } catch (e) {
          gallery = (item.photos || []).map((p: any) => ({
            id: p.id,
            url: resolveStaticUrl(p.url || p.file_url || "")
          })).filter((p: any) => p.url);
        }

        return {
          ...item,
          formattedDate: item.report_date ? new Date(item.report_date).toLocaleDateString('en-GB') : "N/A", // DD/MM/YYYY
          gallery
        };
      }));
      setReports(formatted.sort((a, b) => new Date(b.report_date).getTime() - new Date(a.report_date).getTime()));
    } catch (error) {
      console.error("DSR Suite fetch failed:", error);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchDsrData();
  }, [fetchDsrData]);

  useEffect(() => {
    let result = reports;
    if (searchQuery) {
      result = result.filter(r => 
        r.work_done?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.report_date?.includes(searchQuery) ||
        (r.business_id || "").toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
    if (dateFilter) {
      result = result.filter(r => r.report_date?.startsWith(dateFilter));
    }
    if (statusFilter !== "ALL STATUS") {
      result = result.filter(r => r.status?.toUpperCase() === statusFilter);
    }
    setFilteredReports(result);
    setCurrentPage(1);
  }, [reports, searchQuery, statusFilter, dateFilter]);

  const stats = {
    total: totalCount || reports.length,
    drafts: reports.filter(r => r.status?.toLowerCase() === 'draft' || !r.status).length,
    submitted: reports.filter(r => r.status?.toLowerCase() === 'submitted').length,
    checked: reports.filter(r => r.status?.toLowerCase() === 'checked').length,
    approved: reports.filter(r => r.status?.toLowerCase() === 'approved' || r.status?.toLowerCase() === 'verified').length
  };

  const paginatedReports = filteredReports.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleDeletePhoto = async () => {
    if (!selectedPhoto) return;
    if (!window.confirm("Delete this photo from records?")) return;
    try {
      await dsrService.deleteDsrPhoto(selectedPhoto.id);
      setReports(prev => prev.map(report => ({
        ...report,
        gallery: report.gallery.filter((p: any) => p.id !== selectedPhoto.id)
      })));
      setSelectedPhoto(null);
      toast.success("Photo removed from record.");
    } catch (err) {
      console.error("Deletion failed:", err);
      toast.error("Failed to delete photo.");
    }
  };

  const handleDownloadPdf = async () => {
    if (!pdfReportDate) {
      toast.error("Please select a report date");
      return;
    }
    if (!projectId) {
      toast.error("Project ID is required");
      return;
    }
    setIsExportingPdf(true);
    const toastId = toast.loading("Generating DSR PDF report...");
    try {
      try {
        const blob = await reportService.exportDailyPDF(projectId, pdfReportDate);
        const url = window.URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", `DSR_Report_${projectId}_${pdfReportDate}.pdf`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
        toast.success("PDF report downloaded!", { id: toastId });
        setIsPdfModalOpen(false);
        return;
      } catch (apiErr) {
        console.warn("Backend Daily PDF endpoint failed, attempting fallback generation:", apiErr);
      }

      // Filter reports matching selected date
      const matchedReports = reports.filter(r => r.report_date?.startsWith(pdfReportDate));
      const reportsToExport = matchedReports.length > 0 ? matchedReports : reports;

      const { jsPDF } = await import("jspdf");
      const autoTable = (await import("jspdf-autotable")).default;
      const doc = new jsPDF({ orientation: "landscape" }) as any;

      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 297, 24, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text("DAILY SITE REPORT (DSR)", 14, 16);

      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text(`Report Date: ${pdfReportDate} | Generated: ${new Date().toLocaleDateString("en-IN")}`, 280, 16, { align: "right" });

      const tableRows = reportsToExport.map((r) => [
        r.formattedDate || r.report_date || "—",
        r.work_done || "—",
        r.contractor_name || "—",
        (r.status || "DRAFT").toUpperCase(),
        `${r.gallery?.length || 0} Photos`
      ]);

      autoTable(doc, {
        startY: 30,
        head: [["Date", "Work Summary", "Contractor", "Status", "Site Media"]],
        body: tableRows,
        theme: "striped",
        headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: "bold", fontSize: 9 },
        styles: { fontSize: 8, cellPadding: 4 },
      });

      doc.save(`DSR_Report_${projectId}_${pdfReportDate}.pdf`);
      toast.success("PDF report exported!", { id: toastId });
      setIsPdfModalOpen(false);
    } catch (err) {
      console.error("PDF export error:", err);
      toast.error("Failed to generate PDF report", { id: toastId });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadExcel = async () => {
    if (!projectId) {
      toast.error("Project ID is required");
      return;
    }
    setIsExportingExcel(true);
    const toastId = toast.loading("Generating DSR Excel report...");
    try {
      const params: { start_date?: string; end_date?: string; contractor_name?: string } = {};
      if (excelFilters.start_date) params.start_date = excelFilters.start_date;
      if (excelFilters.end_date) params.end_date = excelFilters.end_date;
      if (excelFilters.contractor_name.trim()) params.contractor_name = excelFilters.contractor_name.trim();

      try {
        await dsrService.exportDsrExcel(projectId, params);
        toast.success("Excel report downloaded!", { id: toastId });
        setIsExcelModalOpen(false);
        return;
      } catch (apiErr) {
        console.warn("dsrService.exportDsrExcel failed, trying reportService / local generation:", apiErr);
      }

      if (params.start_date) {
        try {
          const blob = await reportService.exportDailyExcel(projectId, params.start_date);
          const url = window.URL.createObjectURL(new Blob([blob]));
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `DSR_Report_${projectId}_${params.start_date}.xlsx`);
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.URL.revokeObjectURL(url);
          toast.success("Excel report downloaded!", { id: toastId });
          setIsExcelModalOpen(false);
          return;
        } catch (apiErr2) {
          console.warn("Daily excel endpoint failed, using local generation:", apiErr2);
        }
      }

      // Filter reports matching filters
      let exportList = reports;
      if (params.start_date) {
        exportList = exportList.filter(r => (r.report_date || "") >= params.start_date!);
      }
      if (params.end_date) {
        exportList = exportList.filter(r => (r.report_date || "") <= params.end_date!);
      }
      if (params.contractor_name) {
        const cName = params.contractor_name.toLowerCase();
        exportList = exportList.filter(r => (r.contractor_name || "").toLowerCase().includes(cName));
      }

      const XLSX = await import("xlsx");
      const rows = exportList.map((r, index) => ({
        "Sr. No.": index + 1,
        "Date": r.formattedDate || r.report_date || "—",
        "Work Summary": r.work_done || "—",
        "Contractor": r.contractor_name || "—",
        "Status": (r.status || "DRAFT").toUpperCase(),
        "Media Count": r.gallery?.length || 0,
        "Total Labour": r.total_labour || 0,
        "Weather": r.weather || "—",
        "Remarks": r.remarks || "—"
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "DSR Reports");
      XLSX.writeFile(wb, `DSR_Report_${projectId}_${params.start_date || "all"}_${params.end_date || "all"}.xlsx`);
      toast.success("Excel report exported!", { id: toastId });
      setIsExcelModalOpen(false);
    } catch (err) {
      console.error("Excel export error:", err);
      toast.error("Failed to generate Excel report", { id: toastId });
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleOpenFullDpr = async (report: any) => {
    setSelectedReportForView(report);
    setSelectedFullReport(null);
    setIsDetailLoading(true);
    try {
      const full = await dsrService.getDsrFull(report.id);
      setSelectedFullReport(full);
    } catch {
      try {
        const single = await dsrService.getDsrById(report.id);
        setSelectedReportForView({ ...report, ...single });
      } catch {
        // Fallback to list row item
      }
    } finally {
      setIsDetailLoading(false);
    }
  };

  const handleClientApprovalAction = async (
    type: "approve" | "reject",
    reportId: number,
    remarks?: string
  ) => {
    const tid = toast.loading(type === "approve" ? "Approving report..." : "Returning report to Draft...");
    setIsActing(true);
    try {
      if (type === "approve") {
        await dsrService.approveDsr(reportId, remarks);
        toast.success("Daily Progress Report Approved & Locked!", { id: tid });
      } else {
        await dsrService.rejectDsr(reportId, remarks);
        toast.success("Report rejected and returned to Draft", { id: tid });
      }

      setReports((prev) =>
        prev.map((r) => {
          if (r.id !== reportId) return r;
          if (type === "approve") {
            return { ...r, status: "Approved", approved_remarks: remarks?.trim() || r.approved_remarks };
          }
          return {
            ...r,
            status: "Draft",
            checked_by_id: null,
            checked_by_name: null,
            checked_at: null,
            checked_remarks: null,
            rejection_remarks: remarks?.trim() || r.rejection_remarks,
          };
        })
      );

      setClientActionModal(null);
      setClientActionRemarks("");
      fetchDsrData();

      if (selectedReportForView?.id === reportId) {
        try {
          const full = await dsrService.getDsrFull(reportId);
          setSelectedFullReport(full);
          if (full?.dsr) setSelectedReportForView({ ...selectedReportForView, ...full.dsr });
        } catch {
          // ignore
        }
      }
    } catch (err: any) {
      const raw = err?.response?.data?.detail;
      toast.error(typeof raw === "string" ? raw : "Approval action failed", { id: tid });
    } finally {
      setIsActing(false);
    }
  };

  const handleSingleDailyPdf = async (pid: number, reportDate: string) => {
    const tid = toast.loading("Generating Full DPR PDF...");
    try {
      const blob = await reportService.exportDailyPDF(pid || projectId || 0, reportDate);
      const url = window.URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `DPR_Report_${reportDate}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Full DPR PDF downloaded!", { id: tid });
    } catch {
      toast.error("Failed to download PDF", { id: tid });
    }
  };

  return (
    <>
      <Navbar title="Site Updates" breadcrumb={["InfraPilot", "Client", "Site Updates", "DSR Suite"]} />
      <div className="p-8 bg-[#f8fafc] min-h-screen font-inter pb-20">
        
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <h1 className="text-4xl font-black text-slate-800 tracking-tight">Project Daily Ledger</h1>
            <p className="text-slate-400 font-medium mt-1 text-sm tracking-tight font-inter">Historical record of activities, labour, and material movements.</p>
          </div>
          
          <div className="flex items-center gap-3">
             <button 
               onClick={fetchDsrData}
               className="p-3 bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-blue-600 hover:border-blue-100 transition-all shadow-sm active:scale-95 cursor-pointer"
               title="Refresh Data"
             >
               <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
             </button>
             
             {/* Download Dropdown */}
             <div className="relative" ref={dropdownRef}>
               <button
                 onClick={() => setIsDownloadDropdownOpen(prev => !prev)}
                 className="flex items-center gap-2.5 px-4 py-2.5 bg-white text-slate-800 hover:bg-slate-50 border border-slate-200 rounded-2xl text-sm font-semibold transition-all shadow-sm active:scale-95 cursor-pointer"
               >
                 <Download className="w-4 h-4 text-blue-600" />
                 <span>Download</span>
                 {isDownloadDropdownOpen ? (
                   <ChevronUp className="w-4 h-4 text-slate-400" />
                 ) : (
                   <ChevronDown className="w-4 h-4 text-slate-400" />
                 )}
               </button>

               {isDownloadDropdownOpen && (
                 <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-3xl shadow-2xl border border-slate-100 p-2 z-50 animate-in fade-in zoom-in-95 duration-150 font-inter">
                   {/* Option 1: Download PDF */}
                   <button
                     onClick={() => {
                       setIsDownloadDropdownOpen(false);
                       setIsPdfModalOpen(true);
                     }}
                     className="w-full flex items-center gap-3.5 p-3 rounded-2xl hover:bg-slate-50 transition-colors text-left group cursor-pointer"
                   >
                     <div className="w-10 h-10 rounded-2xl bg-rose-50 flex items-center justify-center text-rose-500 shrink-0 group-hover:scale-105 transition-transform">
                       <FileText className="w-5 h-5" />
                     </div>
                     <div>
                       <p className="text-sm font-bold text-slate-800 leading-tight">Download PDF</p>
                       <p className="text-xs text-slate-400 font-medium mt-0.5">Progress report (.pdf)</p>
                     </div>
                   </button>

                   {/* Option 2: Download Excel */}
                   <button
                     onClick={() => {
                       setIsDownloadDropdownOpen(false);
                       setIsExcelModalOpen(true);
                     }}
                     className="w-full flex items-center gap-3.5 p-3 rounded-2xl hover:bg-slate-50 transition-colors text-left group cursor-pointer mt-1"
                   >
                     <div className="w-10 h-10 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0 group-hover:scale-105 transition-transform">
                       <FileSpreadsheet className="w-5 h-5" />
                     </div>
                     <div>
                       <p className="text-sm font-bold text-slate-800 leading-tight">Download Excel</p>
                       <p className="text-xs text-slate-400 font-medium mt-0.5">Spreadsheet data (.xlsx)</p>
                     </div>
                   </button>
                 </div>
               )}
             </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5 mb-10 font-inter">
          {[
            { label: "TOTAL LOGS", value: stats.total, sub: "All Time Records", color: "text-slate-800", filter: "ALL STATUS" },
            { label: "DRAFT REPORTS", value: stats.drafts, sub: "Pending Submission", color: "text-slate-800", filter: "DRAFT" },
            { label: "SUBMITTED REPORTS", value: stats.submitted, sub: "Awaiting PM Check", color: "text-blue-600", filter: "SUBMITTED" },
            { label: "CHECKED REPORTS", value: stats.checked, sub: "PM Verified • Client Sign-off", color: "text-indigo-600", filter: "CHECKED" },
            { label: "APPROVED REPORTS", value: stats.approved, sub: "Verified & Approved", color: "text-emerald-500", filter: "APPROVED" },
          ].map((card, i) => (
            <div 
                key={i} 
                onClick={() => setStatusFilter(card.filter)}
                className={`bg-white p-8 rounded-2xl border transition-all h-full flex flex-col justify-between cursor-pointer group hover:scale-[1.02] active:scale-95 ${statusFilter === card.filter ? 'border-blue-500 shadow-xl shadow-blue-500/10 ring-1 ring-blue-500' : 'border-slate-100 shadow-sm hover:shadow-md'}`}
            >
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">{card.label}</p>
              <h3 className={`text-4xl font-black ${card.color} mb-1 tracking-tighter tracking-tighter`}>{card.value}</h3>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">{card.sub}</p>
            </div>
          ))}
        </div>

        {/* Content Card */}
        <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden min-h-[600px] flex flex-col font-inter">
          
          {/* Filter Bar */}
          <div className="p-8 border-b border-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex flex-col md:flex-row md:items-center gap-8 flex-1">
              <div className="relative flex-1 max-w-xl">
                <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input 
                  type="text"
                  placeholder="Search by activity, location or ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-50/50 border border-slate-100 rounded-full py-4 pl-14 pr-8 text-sm font-medium text-slate-600 outline-none focus:bg-white focus:border-blue-500 transition-all placeholder:text-slate-400 font-inter"
                />
              </div>

              <div className="flex items-center gap-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 font-inter">Filter By Date:</p>
                <div className="relative group">
                  <input
                    type="date"
                    value={dateFilter}
                    max={new Date().toISOString().split("T")[0]}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="bg-slate-50 border border-slate-100 rounded-xl py-3.5 px-3 w-[155px] text-[11px] font-black uppercase tracking-widest text-slate-700 outline-none hover:bg-white transition-all shadow-sm font-inter"
                  />
                  {dateFilter && (
                    <button
                      onClick={() => setDateFilter("")}
                      className="absolute -right-2 -top-2 w-5 h-5 bg-white border border-slate-200 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-500 hover:border-rose-100 transition-all shadow-sm active:scale-95"
                      title="Clear Date"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 text-slate-400">
              <p className="text-[10px] font-black uppercase tracking-widest font-inter">Status:</p>
              <div className="relative group">
                <select 
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-100 rounded-xl py-3.5 pl-6 pr-12 text-[11px] font-black uppercase tracking-widest text-slate-700 outline-none appearance-none cursor-pointer hover:bg-white transition-all shadow-sm font-inter"
                >
                  <option>ALL STATUS</option>
                  <option>DRAFT</option>
                  <option>SUBMITTED</option>
                  <option>CHECKED</option>
                  <option>APPROVED</option>
                </select>
                <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto flex-1 w-full">
            <table className="w-full text-left border-collapse" style={{ minWidth: '900px' }}>
              <colgroup>
                <col style={{ width: '14%' }} />
                <col style={{ width: '20%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '12%' }} />
              </colgroup>
              <thead>
                <tr className="bg-slate-50/50 border-b border-slate-100">
                  <th className="px-6 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.18em] text-left">Report Details</th>
                  <th className="px-6 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.18em] text-left">Work Summary</th>
                  <th className="px-6 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.18em] text-left">Site Location</th>
                  <th className="px-6 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.18em] text-left">Personnel</th>
                  <th className="px-6 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.18em] text-center">Status</th>
                  <th className="px-6 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.18em] text-center">Site Media</th>
                  <th className="px-6 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.18em] text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-inter">
                {loading && reports.length === 0 ? (
                   <tr>
                     <td colSpan={7} className="p-20 text-center">
                        <div className="w-10 h-10 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin mx-auto mb-4" />
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest font-inter">Loading Ledger Records...</p>
                     </td>
                   </tr>
                ) : paginatedReports.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-20 text-center">
                      <p className="text-sm font-medium text-slate-400">No reports found matching your criteria.</p>
                    </td>
                  </tr>
                ) : paginatedReports.map((report) => (
                  <tr key={report.id} className="group hover:bg-slate-50/60 transition-all cursor-default align-middle font-inter">
                    <td className="px-6 py-6 text-left">
                       <p className="text-sm font-black text-slate-800 tracking-tight mb-0.5">{report.formattedDate}</p>
                       <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Daily Ledger</p>
                    </td>
                    <td className="px-6 py-6 text-left">
                      <p className="text-sm font-semibold text-slate-700 leading-snug line-clamp-2">
                        {report.work_done || "No summary provided"}
                      </p>
                    </td>
                    <td className="px-6 py-6 text-left">
                      <p className="text-sm font-semibold text-slate-700 leading-snug line-clamp-2">
                        {report.site_location || "—"}
                      </p>
                    </td>
                    {/* Personnel column */}
                    <td className="px-6 py-6 text-left">
                      <div className="flex flex-col">
                        <span className="text-[11px] font-bold text-slate-700 truncate max-w-[160px]">
                          Contractor: <span className="text-blue-600">{report.contractor_name || '—'}</span>
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold truncate max-w-[160px] mt-0.5">
                          By: {report.created_by_name || report.created_by || '—'}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-6 text-center">
                      <div className="flex flex-col items-center justify-center gap-1">
                        <span className={`inline-block px-3.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-[0.15em] border ${
                          report.status?.toLowerCase() === 'submitted' 
                          ? 'bg-blue-50 text-blue-600 border-blue-100' 
                          : report.status?.toLowerCase() === 'checked'
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : report.status?.toLowerCase() === 'approved' || report.status?.toLowerCase() === 'verified'
                          ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                          : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}>
                          {report.status?.toUpperCase() || 'DRAFT'}
                        </span>
                        {report.checked_by_name && (
                          <span className="text-[10px] font-semibold text-indigo-600 truncate max-w-[130px]">
                            Checked: {report.checked_by_name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-6 text-center">
                        <div className="flex items-center justify-center gap-2">
                            {report.gallery && report.gallery.length > 0 ? (
                            report.gallery.slice(0, 3).map((img: any, idx: number) => (
                                <div 
                                    key={img.id || idx} 
                                    onClick={() => setSelectedPhoto(img)}
                                    className="w-12 h-12 rounded-xl border border-slate-200 shadow-xs overflow-hidden transition-all hover:scale-105 cursor-zoom-in group/img bg-slate-50 relative shrink-0"
                                >
                                    <img src={img.url} className="w-full h-full object-cover" alt="Site" />
                                    <div className="absolute inset-0 bg-blue-600/20 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center">
                                        <Maximize2 className="w-3.5 h-3.5 text-white shadow-sm" />
                                    </div>
                                </div>
                            ))
                            ) : (
                                <div className="w-12 h-12 rounded-xl border border-slate-100 bg-slate-50 flex items-center justify-center text-slate-300">
                                    <ImageIcon className="w-5 h-5" />
                                </div>
                            )}
                            {report.gallery?.length > 3 && (
                                <div className="w-12 h-12 rounded-xl bg-slate-900 flex items-center justify-center text-white text-[10px] font-black shrink-0">
                                    +{report.gallery.length - 3}
                                </div>
                            )}
                        </div>
                    </td>
                    <td className="px-6 py-6 text-center">
                       <div className="flex items-center justify-center gap-1.5">
                          <button 
                            onClick={() => handleOpenFullDpr(report)}
                            className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50/80 rounded-xl transition-all active:scale-95 cursor-pointer"
                            title="View Full Auto-Calculated DPR (Sections 1-11)"
                          >
                            <Eye className="w-5 h-5" />
                          </button>
                          {(report.status?.toLowerCase() === "submitted" || report.status?.toLowerCase() === "checked") && (
                            <>
                              <button
                                onClick={() => {
                                  setClientActionRemarks("");
                                  setClientActionModal({ type: "approve", report });
                                }}
                                className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all active:scale-95 cursor-pointer"
                                title="Approve DPR"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => {
                                  setClientActionRemarks("");
                                  setClientActionModal({ type: "reject", report });
                                }}
                                className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all active:scale-95 cursor-pointer"
                                title="Reject & Return to Draft"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}
                       </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <Pagination
            currentPage={Math.max(0, currentPage - 1)}
            totalItems={filteredReports.length}
            pageSize={itemsPerPage}
            onPageChange={(page) => setCurrentPage(page + 1)}
            label="records"
          />
        </div>
      </div>

      {/* Full 11-Section DPR View & Client Approve/Reject Modal */}
      <DPRDetailModal
        isOpen={selectedReportForView !== null}
        onClose={() => {
          setSelectedReportForView(null);
          setSelectedFullReport(null);
        }}
        report={selectedFullReport}
        fallbackDsr={selectedReportForView}
        isLoading={isDetailLoading}
        onApproveDsr={async (id, remarks) => {
          await handleClientApprovalAction("approve", id, remarks);
        }}
        onRejectDsr={async (id, remarks) => {
          await handleClientApprovalAction("reject", id, remarks);
        }}
        onDownloadPdf={handleSingleDailyPdf}
        onPhotoClick={(photo) => {
          const resolved = sitePhotoService.resolveUrl(photo.url) || photo.url;
          if (resolved) setSelectedPhoto({ id: photo.id, url: resolved });
        }}
      />

      {/* Client Quick Approve/Reject Remarks Dialog */}
      <Modal
        isOpen={clientActionModal !== null}
        onClose={() => !isActing && setClientActionModal(null)}
        title={clientActionModal?.type === "approve" ? "Approve Daily Progress Report" : "Reject & Return DPR to Draft"}
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={isActing}
              onClick={() => setClientActionModal(null)}
              className="h-10 px-6 bg-white text-slate-700 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap inline-flex items-center justify-center disabled:opacity-50"
            >
              Cancel
            </button>
            {clientActionModal && (
              <button
                type="button"
                disabled={isActing}
                onClick={() => handleClientApprovalAction(clientActionModal.type, clientActionModal.report.id, clientActionRemarks)}
                className={`h-10 px-6 text-sm font-bold text-white rounded-xl shadow-sm transition-all font-inter whitespace-nowrap inline-flex items-center justify-center ${
                  clientActionModal.type === "approve" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {isActing ? "Processing..." : clientActionModal.type === "approve" ? "Confirm Approval" : "Reject to Draft"}
              </button>
            )}
          </div>
        }
      >
        <div className="p-6 space-y-4">
          <p className="text-xs text-slate-600 font-semibold">
            {clientActionModal?.report.business_id || `DSR #${clientActionModal?.report.id}`} • {clientActionModal?.report.report_date}
          </p>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {clientActionModal?.type === "reject" ? "Rejection Reason (Optional)" : "Client Approval Remarks (Optional)"}
            </label>
            <textarea
              rows={3}
              value={clientActionRemarks}
              onChange={(e) => setClientActionRemarks(e.target.value)}
              placeholder={clientActionModal?.type === "reject" ? "Reason for sending back to draft..." : "Optional client feedback..."}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:border-primary resize-none"
            />
          </div>
        </div>
      </Modal>


      {/* Lightbox Modal */}
      {selectedPhoto && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/95 backdrop-blur-xl p-4 transition-all duration-300 animate-in fade-in font-inter"
          onClick={() => setSelectedPhoto(null)}
        >
          {/* Floating Controls at Top Right of Viewport */}
          <div className="absolute top-6 right-6 flex gap-4 font-inter z-[110]" onClick={e => e.stopPropagation()}>
            <button 
              onClick={handleDeletePhoto}
              className="w-12 h-12 bg-white/10 hover:bg-rose-600 rounded-full flex items-center justify-center text-white transition-all shadow-xl hover:scale-105 active:scale-95"
              title="Delete Photo"
            >
              <Trash2 className="w-5 h-5" />
            </button>
            <button 
              onClick={() => setSelectedPhoto(null)}
              className="w-12 h-12 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center text-white transition-all shadow-xl hover:scale-105 active:scale-95"
              title="Close Preview"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="relative w-full max-w-6xl flex flex-col items-center gap-4 font-inter" onClick={e => e.stopPropagation()}>
            <img 
              src={selectedPhoto.url} 
              alt="Site Record" 
              className="max-h-[80vh] w-full object-contain rounded-2xl shadow-2xl border-2 border-white/10 select-none animate-in zoom-in-95 duration-500" 
            />
            <div className="bg-white/10 backdrop-blur-md px-10 py-4 rounded-full border border-white/10 font-inter">
              <p className="text-[11px] font-black text-white uppercase tracking-[0.4em]">Official Field Documentation</p>
            </div>
          </div>
        </div>
      )}
      {/* ── Export DSR to PDF Modal (Matches Screenshot 1) ───────────────── */}
      {isPdfModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200 font-inter">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm sm:max-w-md p-7 relative">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-slate-800 tracking-tight">Export DSR to PDF</h2>
              <button
                onClick={() => setIsPdfModalOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">
                  REPORT DATE <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={pdfReportDate}
                  onChange={e => setPdfReportDate(e.target.value)}
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-sm font-semibold outline-none focus:ring-2 focus:ring-rose-100 focus:border-rose-300 transition-all font-inter text-slate-700"
                  required
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsPdfModalOpen(false)}
                className="flex-1 px-6 py-3 text-sm font-bold text-slate-600 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-all font-inter active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isExportingPdf || !pdfReportDate}
                className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-[#ff2156] hover:bg-[#e01b4c] text-white text-sm font-bold rounded-2xl transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-rose-200 font-inter"
              >
                {isExportingPdf ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
                {isExportingPdf ? "Exporting..." : "Download PDF"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Export DSR to Excel Modal (Matches Screenshot 2) ──────────────── */}
      {isExcelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200 font-inter">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-7 relative">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-bold text-slate-800 tracking-tight">Export DSR to Excel</h2>
                <p className="text-xs text-slate-400 mt-0.5 font-medium">Apply filters before downloading (all fields optional)</p>
              </div>
              <button
                onClick={() => setIsExcelModalOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">
                  START DATE
                </label>
                <input
                  type="date"
                  value={excelFilters.start_date}
                  onChange={e => setExcelFilters(f => ({ ...f, start_date: e.target.value }))}
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-sm font-semibold outline-none focus:ring-2 focus:ring-emerald-100 focus:border-emerald-300 transition-all font-inter text-slate-700"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">
                  END DATE
                </label>
                <input
                  type="date"
                  value={excelFilters.end_date}
                  onChange={e => setExcelFilters(f => ({ ...f, end_date: e.target.value }))}
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-sm font-semibold outline-none focus:ring-2 focus:ring-emerald-100 focus:border-emerald-300 transition-all font-inter text-slate-700"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">
                  CONTRACTOR NAME
                </label>
                <input
                  type="text"
                  placeholder="e.g. Shree Construction"
                  value={excelFilters.contractor_name}
                  onChange={e => setExcelFilters(f => ({ ...f, contractor_name: e.target.value }))}
                  className="w-full px-4 py-3 bg-[#f8fafc] border border-slate-200 rounded-2xl text-sm font-semibold outline-none focus:ring-2 focus:ring-emerald-100 focus:border-emerald-300 transition-all font-inter placeholder:text-slate-300 text-slate-700"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setExcelFilters({ start_date: "", end_date: "", contractor_name: "" })}
                className="flex-1 px-6 py-3 text-sm font-bold text-slate-600 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-all font-inter active:scale-95"
              >
                Clear Filters
              </button>
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={isExportingExcel}
                className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold rounded-2xl transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-emerald-200 font-inter"
              >
                {isExportingExcel ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4" />
                )}
                {isExportingExcel ? "Exporting..." : "Download Excel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ClientDSRSummaryPage;
