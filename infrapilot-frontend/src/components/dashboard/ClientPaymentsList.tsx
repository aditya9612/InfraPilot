import { useCallback, useEffect, useState } from "react";
import { clientPaymentService, type ClientPayment } from "../../services/clientPaymentService";
import { CheckCircle, Download, Search, RefreshCcw, XCircle, Eye } from "lucide-react";
import toast from "react-hot-toast";
import { useProject } from "../../context/ProjectContext";
import PaymentDetailsModal from "./PaymentDetailsModal";
import Pagination from "../common/Pagination";

const ClientPaymentsList = () => {
    const { selectedProjectId } = useProject();
    const [payments, setPayments] = useState<ClientPayment[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("All Status");
    const [methodFilter, setMethodFilter] = useState("All Methods");
    const [viewingPayment, setViewingPayment] = useState<ClientPayment | null>(null);

    const [currentPage, setCurrentPage] = useState(0);
    const PAGE_SIZE = 10;

    const fetchPayments = useCallback(async () => {
        if (!selectedProjectId) return;
        setLoading(true);
        try {
            const data = await clientPaymentService.listPayments({ project_id: selectedProjectId });
            const items = data.items || [];
            setPayments(items);
            window.dispatchEvent(new CustomEvent('client-payments-loaded', { detail: items }));
        } catch (err) {
            console.error("Failed to fetch payments", err);
            toast.error("Failed to load client payments");
        } finally {
            setLoading(false);
        }
    }, [selectedProjectId]);

    useEffect(() => {
        fetchPayments();
    }, [fetchPayments, methodFilter, statusFilter]);

    const handleVerify = async (id: number, action: "approve" | "reject") => {
        try {
            toast.loading(`${action === 'approve' ? 'Verifying' : 'Rejecting'}...`, { id: "action" });
            
            // Optimistic update so Rejected / Verified count changes immediately
            const targetStatus = action === 'approve' ? 'VERIFIED' : 'REJECTED';
            setPayments(prev => {
                const next = prev.map(p => p.id === id ? { ...p, payment_status: targetStatus, status: targetStatus } : p);
                window.dispatchEvent(new CustomEvent('client-payments-loaded', { detail: next }));
                return next;
            });

            await clientPaymentService.verifyPayment(id, action);
            toast.success(`Payment ${action === 'approve' ? 'verified' : 'rejected'} successfully`, { id: "action" });
            
            window.dispatchEvent(new CustomEvent('client-payment-status-changed', { detail: { id, action } }));
            window.dispatchEvent(new CustomEvent('client-payment-updated'));
            fetchPayments();
        } catch (error) {
            toast.error(`Failed to ${action}`, { id: "action" });
            fetchPayments();
        }
    };

    const handleDownloadReceipt = async (id: number) => {
        try {
            toast.loading("Downloading receipt...", { id: "receipt" });
            await clientPaymentService.downloadReceipt(id);
            toast.success("Downloaded successfully", { id: "receipt" });
        } catch (error) {
            toast.error("Failed to get receipt", { id: "receipt" });
        }
    };

    const filteredPayments = payments.filter((p) => {
        const matchesSearch = (p.user_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
            (p.payment_no || "").toLowerCase().includes(searchTerm.toLowerCase());

        let matchesStatus = true;
        if (statusFilter !== "All Status") {
            const ps = statusFilter.toUpperCase();
            const pStatus = String((p as any).status || p.payment_status || 'Pending').toUpperCase();
            if (ps === "SUCCESS") matchesStatus = pStatus.includes("COMPLETED") || pStatus.includes("VERIFIED") || pStatus.includes("SUCCESS");
            else if (ps === "REJECTED" || ps === "FAILED") matchesStatus = pStatus.includes("FAILED") || pStatus.includes("REJECTED");
            else if (ps === "PENDING" || ps === "VERIFICATION_PENDING") matchesStatus = pStatus.includes("PENDING");
            else matchesStatus = false;
        }

        let matchesMethod = true;
        if (methodFilter !== "All Methods") {
            const targetMethod = methodFilter.toUpperCase();
            const pMethod = String((p as any).method || p.payment_method || '').toUpperCase();
            matchesMethod = pMethod.includes(targetMethod);
        }

        return matchesSearch && matchesStatus && matchesMethod;
    });

    const pagedPayments = filteredPayments.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

    useEffect(() => {
        setCurrentPage(0);
    }, [searchTerm, statusFilter, methodFilter]);

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden min-h-[400px]">
            <div className="p-4 border-b border-slate-50 flex items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md w-full">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                        <Search className="w-4 h-4" />
                    </span>
                    <input
                        type="text"
                        placeholder="Search by client or payment ID..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                </div>
                <div className="flex items-center gap-2">
                    <select
                        value={methodFilter}
                        onChange={e => setMethodFilter(e.target.value)}
                        className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all cursor-pointer"
                    >
                        <option value="All Methods">Payment Method: All</option>
                        <option value="CASH">CASH</option>
                        <option value="CHEQUE">CHEQUE</option>
                        <option value="NEFT">NEFT</option>
                        <option value="RTGS">RTGS</option>
                        <option value="UPI">UPI</option>
                        <option value="ONLINE">ONLINE</option>
                    </select>
                    <select
                        value={statusFilter}
                        onChange={e => setStatusFilter(e.target.value)}
                        className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all cursor-pointer"
                    >
                        <option value="All Status">Payment Status: All</option>
                        <option value="VERIFICATION_PENDING">VERIFICATION PENDING</option>
                        <option value="PENDING">PENDING</option>
                        <option value="SUCCESS">SUCCESS</option>
                        <option value="REJECTED">REJECTED</option>
                        <option value="FAILED">FAILED</option>
                    </select>
                    <button
                        onClick={fetchPayments}
                        disabled={loading}
                        className="inline-flex items-center gap-2 px-3 py-2 border border-slate-200 text-slate-600 rounded-lg hover:bg-slate-50 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                        title="Refresh Payments"
                    >
                        <RefreshCcw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                        <span className="text-sm font-semibold">Refresh</span>
                    </button>
                </div>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-left whitespace-nowrap">
                    <thead>
                        <tr className="bg-slate-50/50 text-slate-400 text-[10px] font-bold uppercase tracking-widest border-b border-slate-50">
                            <th className="px-6 py-4">Client & Project</th>
                            <th className="px-6 py-4">Date & Amount</th>
                            <th className="px-6 py-4">Method & Bank</th>
                            <th className="px-6 py-4">Recorded By</th>
                            <th className="px-6 py-4">Status</th>
                            <th className="px-6 py-4 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {loading ? (
                            <tr>
                                <td colSpan={6} className="px-6 py-12 text-center text-slate-400 italic text-sm">
                                    <div className="flex items-center justify-center gap-2">
                                        <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                                        Loading payments...
                                    </div>
                                </td>
                            </tr>
                        ) : filteredPayments.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-6 py-12 text-center text-slate-400 italic text-sm">
                                    No payments found.
                                </td>
                            </tr>
                        ) : (
                            pagedPayments.map((p) => (
                                <tr key={p.id} className="hover:bg-slate-50/50 transition-colors group">
                                    <td className="px-6 py-4">
                                        <p className="font-bold text-slate-600">{(p as any).client_name || p.user_name || "Unknown Client"}</p>
                                        {p.project_name && <p className="text-[10px] text-slate-500 truncate max-w-[150px]" title={p.project_name}>{p.project_name}</p>}
                                    </td>
                                    <td className="px-6 py-4 font-black text-slate-700">
                                        ₹{Number(p.amount).toLocaleString()}
                                        <p className="text-[10px] text-slate-400 font-normal">{new Date(p.payment_date).toLocaleDateString()}</p>
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="text-sm font-bold text-slate-700 uppercase">{(p as any).method || p.payment_method || "N/A"}</p>
                                        {p.bank_name && <p className="text-[10px] text-slate-500">{p.bank_name}</p>}
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="text-xs font-semibold text-slate-600">
                                            {p.verified_by ? `Verifier ID: ${p.verified_by}` : (p.verified_at ? "Verified" : "Pending")}
                                        </p>
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-widest uppercase
                      ${((p as any).status || p.payment_status || '').toLowerCase().includes('completed') || ((p as any).status || p.payment_status || '').toLowerCase().includes('verified') || ((p as any).status || p.payment_status || '').toLowerCase().includes('success') ? 'bg-emerald-100 text-emerald-600' :
                                                ((p as any).status || p.payment_status || '').toLowerCase().includes('failed') || ((p as any).status || p.payment_status || '').toLowerCase().includes('rejected') ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'}`}>
                                            {((p as any).status || p.payment_status || 'Pending').replace(/_/g, ' ')}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex items-center justify-end gap-3">
                                            {((p as any).status || p.payment_status || '').toLowerCase().includes('pending') && (
                                                <>
                                                    <button
                                                        onClick={() => handleVerify(p.id, "approve")}
                                                        className="p-1.5 text-slate-400 hover:text-emerald-500 transition-all duration-200"
                                                        title="Approve Payment"
                                                    >
                                                        <CheckCircle className="w-4.5 h-4.5" strokeWidth={1.5} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleVerify(p.id, "reject")}
                                                        className="p-1.5 text-slate-400 hover:text-rose-500 transition-all duration-200"
                                                        title="Reject Payment"
                                                    >
                                                        <XCircle className="w-4.5 h-4.5" strokeWidth={1.5} />
                                                    </button>
                                                </>
                                            )}
                                            <button
                                                onClick={() => setViewingPayment(p)}
                                                className="p-1.5 text-slate-400 hover:text-blue-500 transition-all duration-200"
                                                title="View Details"
                                            >
                                                <Eye className="w-4.5 h-4.5" strokeWidth={1.5} />
                                            </button>
                                            <button
                                                onClick={() => handleDownloadReceipt(p.id)}
                                                className="p-1.5 text-slate-400 hover:text-primary transition-all duration-200"
                                                title="Download Receipt"
                                            >
                                                <Download className="w-4.5 h-4.5" strokeWidth={1.5} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <Pagination
                currentPage={currentPage}
                totalItems={filteredPayments.length}
                pageSize={PAGE_SIZE}
                onPageChange={setCurrentPage}
                label="payments"
            />

            <PaymentDetailsModal
                payment={viewingPayment}
                onClose={() => setViewingPayment(null)}
            />
        </div>
    );
};

export default ClientPaymentsList;
