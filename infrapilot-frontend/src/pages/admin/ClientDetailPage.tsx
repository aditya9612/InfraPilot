import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Navbar from "../../components/common/Navbar";
import PageTransition from "../../components/common/PageTransition";
import Pagination from "../../components/common/Pagination";
import {
    User, Mail, Phone, Briefcase, FileText, MessageCircle,
    Send, Upload, Trash2, ArrowLeft,
    ClipboardList, CreditCard, Download
} from "lucide-react";
import toast from "react-hot-toast";
import { userService } from "../../services/userService";
import { documentService } from "../../services/documentService";
import { sitePhotoService } from "../../services/sitePhotoService";
import { financeService } from "../../services/financeService";
import { quotationService } from "../../services/quotationService";
import type { Document } from "../../types/document";
import type { SitePhoto } from "../../types/sitePhoto";
import { getFullImageUrl } from "../../utils/imageUtils";


// ─── Mocked data (to be replaced with API) ───────────────────────────────────

// ─── Tabs ─────────────────────────────────────────────────────────────────────
const TABS = [
    { id: "overview", label: "Overview", icon: User },
    { id: "ledger", label: "Financial Ledger", icon: CreditCard },
    { id: "documents", label: "Documents", icon: FileText },
    { id: "comms", label: "Communication", icon: MessageCircle },
];

// ─── Overview Tab ─────────────────────────────────────────────────────────────
function OverviewTab({ client, onSaveNotes }: any) {
    const [notes, setNotes] = useState(client.notes ?? "");
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
                <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">Contact Information</h3>
                <InfoRow icon={<Mail className="w-4 h-4" />} label="Email" value={client.email} />
                <InfoRow icon={<Phone className="w-4 h-4" />} label="Mobile" value={client.mobile} />
                <InfoRow icon={<User className="w-4 h-4" />} label="Address" value={client.address} />

                <InfoRow icon={<CreditCard className="w-4 h-4" />} label="PAN Number" value={client.pan_number || "—"} />
                <InfoRow icon={<ClipboardList className="w-4 h-4" />} label="Aadhar Number" value={client.aadhar_number || "—"} />
                <InfoRow
                    icon={<Briefcase className="w-4 h-4" />}
                    label="Joining Date"
                    value={client.joining_date ? new Date(client.joining_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—"}
                />
            </div>
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
                <div className="flex items-center gap-3 pt-1">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</span>
                    <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${client.status === "Active" ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"
                        }`}>{client.status}</span>
                </div>
                <div className="space-y-2 pt-2">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Internal Notes</p>
                    <textarea
                        rows={4}
                        value={notes}
                        onChange={e => setNotes(e.target.value)}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                        placeholder="Add internal notes about this client..."
                    />
                    <button
                        onClick={() => { onSaveNotes(notes); toast.success("Notes saved!"); }}
                        className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-bold hover:bg-blue-600 transition-all"
                    >Save Notes</button>
                </div>
            </div>
        </div>
    );
}

// ─── Financial Ledger Tab ─────────────────────────────────────────────────────
function LedgerTab({ client }: { client: any }) {
    const [invoices, setInvoices] = useState(client.invoices ?? []);
    const [currentPage, setCurrentPage] = useState(0);
    const PAGE_SIZE = 10;
    const totalBilled = invoices.reduce((s: number, i: any) => s + i.amount, 0);
    const totalReceived = invoices.filter((i: any) => i.status === "Paid" || i.status === "Approved").reduce((s: number, i: any) => s + i.amount, 0);
    const outstanding = totalBilled - totalReceived;
    const paginatedInvoices = invoices.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

    const handleMarkPaid = (id: string) => {
        setInvoices((prev: any[]) => prev.map(i => i.id === id ? { ...i, status: "Paid" } : i));
        toast.success("Invoice marked as paid.");
    };

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-3 gap-4">
                <SummaryCard label="Total Billed" value={`₹${totalBilled.toLocaleString()}`} color="text-slate-800" />
                <SummaryCard label="Received" value={`₹${totalReceived.toLocaleString()}`} color="text-emerald-600" />
                <SummaryCard label="Outstanding" value={`₹${outstanding.toLocaleString()}`} color="text-rose-500" />
            </div>
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-50 flex items-center justify-between">
                    <h3 className="text-sm font-black text-slate-700">Invoice History</h3>
                </div>
                <table className="w-full text-sm text-left">
                    <thead>
                        <tr className="bg-slate-50/50 text-slate-600 text-[10px] font-black uppercase tracking-widest border-b border-slate-100">
                            <th className="px-6 py-3 font-black">Invoice No</th>
                            <th className="px-6 py-3 font-black">Date</th>
                            <th className="px-6 py-3 font-black">Amount</th>
                            <th className="px-6 py-3 font-black">Status</th>
                            <th className="px-6 py-3 text-right font-black">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {paginatedInvoices.map((inv: any) => (
                            <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                                <td className="px-6 py-3 font-bold text-slate-700">
                                    {inv.id} <span className="ml-1 text-[9px] font-medium text-slate-400 capitalize">({inv.type || "Invoice"})</span>
                                </td>
                                <td className="px-6 py-3 text-slate-500 text-xs">{inv.date}</td>
                                <td className="px-6 py-3 font-bold text-slate-800">₹{inv.amount.toLocaleString()}</td>
                                <td className="px-6 py-3">
                                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${inv.status === "Paid" ? "bg-emerald-100 text-emerald-600" :
                                        inv.status === "Approved" ? "bg-blue-100 text-blue-600" :
                                            inv.status === "Overdue" ? "bg-rose-100 text-rose-600" :
                                                "bg-amber-100 text-amber-600"
                                        }`}>{inv.status}</span>
                                </td>
                                <td className="px-6 py-3 text-right">
                                    {inv.status !== "Paid" && (
                                        <button
                                            onClick={() => handleMarkPaid(inv.id)}
                                            className="text-xs font-bold text-emerald-600 hover:underline"
                                        >Mark Paid</button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {invoices.length === 0 ? (
                    <div className="p-12 text-center text-slate-400 text-sm">No invoices yet.</div>
                ) : (
                    <Pagination
                        currentPage={currentPage}
                        totalItems={invoices.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setCurrentPage}
                        label="invoices"
                    />
                )}
            </div>
        </div>
    );
}

// ─── Documents Tab ────────────────────────────────────────────────────────────
const DOC_CATEGORIES = ["Contract", "Agreement", "Invoice", "Site Photo", "Other"];

type ClientPortfolioDocument = Document & { source?: "site-photo" };

function DocumentsTab({ client }: { client: any }) {
    const [docs, setDocs] = useState<ClientPortfolioDocument[]>([]);
    const [category, setCategory] = useState("Contract");
    const [isLoading, setIsLoading] = useState(true);
    const [folderId, setFolderId] = useState<number | null>(null);
    const [currentPage, setCurrentPage] = useState(0);
    const PAGE_SIZE = 10;
    const syncLock = useRef(false);

    useEffect(() => {
        const maxPage = Math.max(0, Math.ceil(docs.length / PAGE_SIZE) - 1);
        if (currentPage > maxPage) {
            setCurrentPage(maxPage);
        }
    }, [docs.length, currentPage]);

    const paginatedDocs = docs.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

    const fetchFolderAndDocs = async (clientId: number) => {
        if (syncLock.current) return;
        syncLock.current = true;
        setIsLoading(true);
        try {
            // 1. Get or create a "Clients" root folder
            // Increase limit to 100 to avoid missing folder due to pagination
            const repoRes = await documentService.listDocuments({ parent_id: null, project_id: client.project_id || 1, limit: 100 });
            let clientsFolder = (repoRes.items || []).find(i => i.is_folder && i.title === "Clients");

            if (!clientsFolder) {
                clientsFolder = await documentService.createFolder({
                    project_id: client.project_id || 1,
                    title: "Clients",
                    parent_id: null
                });
            }

            // 2. Get or create specific client folder
            const clientFolderName = `Client_${client.name.replace(/\s+/g, '_')}_${clientId}`;
            const clientsContent = await documentService.listDocuments({ parent_id: clientsFolder.id, project_id: client.project_id || 1, limit: 100 });
            let specificFolder = (clientsContent.items || []).find(i => i.is_folder && (i.title === clientFolderName || i.title === `Client_${client.name.replace(/\s+/g, '_')}_${clientId}`));

            if (!specificFolder) {
                specificFolder = await documentService.createFolder({
                    project_id: client.project_id || 1,
                    title: clientFolderName,
                    parent_id: clientsFolder.id
                });
            }

            setFolderId(specificFolder.id);

            // 3. Merge folder documents with site photos, which are stored by the site-photo service.
            const projectId = client.project_id || 1;
            const [docsRes, photosRes] = await Promise.all([
                documentService.listDocuments({ parent_id: specificFolder.id, project_id: projectId }),
                sitePhotoService.getPhotos({ project_id: projectId, activity_tag: "Site Photo" }),
            ]);
            const sitePhotoDocs: ClientPortfolioDocument[] = photosRes.items
                .filter((photo) =>
                    photo.activity_tag?.toLowerCase() === "site photo" &&
                    (!photo.project_id || Number(photo.project_id) === Number(projectId))
                )
                .map((photo) => {
                    const extendedPhoto = photo as SitePhoto & { file_name?: string; uploaded_at?: string };
                    return {
                        id: photo.id,
                        project_id: photo.project_id || projectId,
                        title: extendedPhoto.file_name || photo.description?.replace(/^Client site photo:\s*/i, "") || `Site Photo ${photo.id}`,
                        document_type: "Site Photo",
                        file_url: photo.url || photo.photo_url || null,
                        file_size: null,
                        version: "1.0",
                        status: "APPROVED",
                        is_folder: false,
                        parent_id: specificFolder.id,
                        uploaded_by_user_id: client.id,
                        uploaded_at: extendedPhoto.uploaded_at || photo.date || new Date().toISOString(),
                        remarks: photo.description || "Site Photo",
                        source: "site-photo" as const,
                    };
                });
            setDocs([...(docsRes.items || []), ...sitePhotoDocs]);
        } catch (err) {
            console.error("Failed to sync client documents", err);
            toast.error("Failed to sync documents");
        } finally {
            setIsLoading(false);
            syncLock.current = false;
        }
    };

    useEffect(() => {
        if (client?.id) fetchFolderAndDocs(client.id);
    }, [client?.id]);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !folderId) return;

        // Check file size (5MB limit)
        if (file.size > 5 * 1024 * 1024) {
            toast.error("File is too large. Max size is 5MB.");
            e.target.value = "";
            return;
        }

        const fileExt = file.name.split('.').pop()?.toLowerCase() || '';

        // Validate supported file format per category
        if (category === "Site Photo") {
            const allowedPhotoExts = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];
            if (!allowedPhotoExts.includes(fileExt)) {
                toast.error("Unsupported file format. Please upload JPG, PNG, WEBP, or PDF.");
                e.target.value = "";
                return;
            }
        } else {
            // Other document categories: Backend strictly requires PDF
            if (fileExt !== 'pdf') {
                toast.error("Only PDF files allowed.");
                e.target.value = "";
                return;
            }
        }

        const toastId = toast.loading("Uploading...");
        try {
            if (category === "Site Photo" && fileExt !== 'pdf') {
                // Upload via sitePhotoService
                const photoData = new FormData();
                photoData.append("file", file);
                photoData.append("project_id", String(client.project_id || 1));
                photoData.append("description", `Client site photo: ${file.name}`);
                photoData.append("activity_tag", "Site Photo");
                photoData.append("date", new Date().toISOString().split("T")[0]);

                const uploadedPhoto = await sitePhotoService.uploadPhoto(photoData);

                // Add to document view list
                const newDocItem: ClientPortfolioDocument = {
                    id: uploadedPhoto.id || Date.now(),
                    project_id: client.project_id || 1,
                    title: file.name,
                    document_type: "Site Photo",
                    file_url: uploadedPhoto.url || uploadedPhoto.photo_url || null,
                    file_size: file.size,
                    version: "1.0",
                    status: "APPROVED",
                    is_folder: false,
                    parent_id: folderId,
                    uploaded_by_user_id: client.id,
                    uploaded_at: new Date().toISOString(),
                    remarks: "Site Photo",
                    source: "site-photo"
                };
                setDocs(prev => [newDocItem, ...prev]);
                toast.success("Uploaded successfully", { id: toastId });
            } else {
                await documentService.uploadDocument({
                    project_id: client.project_id || 1,
                    title: file.name,
                    document_type: category,
                    parent_id: folderId,
                    file: file
                });
                toast.success("Uploaded successfully", { id: toastId });
                // Refresh list
                const docsRes = await documentService.listDocuments({ parent_id: folderId, project_id: client.project_id || 1 });
                setDocs(docsRes.items);
            }
        } catch (err: any) {
            const errorMsg = err.response?.data?.detail || err.message || "Upload failed";
            toast.error(typeof errorMsg === 'string' ? errorMsg : "Only PDF files allowed.", { id: toastId });
        }
        e.target.value = "";
    };

    const handleDelete = async (doc: ClientPortfolioDocument) => {
        const toastId = toast.loading("Removing...");
        try {
            if (doc.source === "site-photo") {
                await sitePhotoService.deletePhoto(doc.id);
            } else {
                await documentService.deleteDocument(doc.id);
            }
            setDocs(prev => prev.filter(d => d.id !== doc.id || d.source !== doc.source));
            toast.success("Removed", { id: toastId });
        } catch (err) {
            toast.error("Deletion failed", { id: toastId });
        }
    };

    const handleDownload = async (doc: Document) => {
        const toastId = toast.loading(`Preparing ${doc.title}...`);
        try {
            if (doc.file_url && (doc.document_type === "Site Photo" || !doc.id || doc.id > 1000000)) {
                const resolvedUrl = sitePhotoService.resolveUrl(doc.file_url) || doc.file_url;
                window.open(resolvedUrl, "_blank");
                toast.success("Download started", { id: toastId });
                return;
            }
            await documentService.downloadDocument(doc.id, doc.title);
            toast.success("Download started", { id: toastId });
        } catch (err: any) {
            toast.error(`Download failed: ${err.message}`, { id: toastId });
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
                <h3 className="text-sm font-black text-slate-700 mb-4">Upload Document</h3>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    <select
                        value={category}
                        onChange={e => setCategory(e.target.value)}
                        className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none"
                    >
                        {DOC_CATEGORIES.map(c => <option key={c}>{c}</option>)}
                    </select>
                    <label className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold cursor-pointer hover:bg-blue-600 transition-all">
                        <Upload className="w-4 h-4" /> Choose File
                        <input
                            type="file"
                            className="hidden"
                            accept={category === "Site Photo" ? ".jpg,.jpeg,.png,.webp,.pdf,image/*" : ".pdf"}
                            onChange={handleFileUpload}
                        />
                    </label>
                </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden min-h-[300px] relative flex flex-col">
                <div className="p-4 border-b border-slate-50">
                    <h3 className="text-sm font-black text-slate-700">Uploaded Documents ({docs.length})</h3>
                </div>
                {isLoading ? (
                    <div className="p-12 text-center text-slate-400 text-sm flex-1 flex flex-col items-center justify-center">
                        <div className="w-6 h-6 border-2 border-primary/20 border-t-primary rounded-full animate-spin mx-auto mb-2"></div>
                        Syncing repository...
                    </div>
                ) : docs.length === 0 ? (
                    <div className="p-12 text-center text-slate-400 text-sm flex-1 flex items-center justify-center">No documents uploaded yet.</div>
                ) : (
                    <div className="overflow-x-auto flex-1">
                    <table className="w-full text-sm text-left">
                        <thead>
                            <tr className="bg-slate-50/50 text-slate-600 text-[10px] font-black uppercase tracking-widest border-b border-slate-100">
                                <th className="px-6 py-3 font-black">File Name</th>
                                <th className="px-6 py-3 font-black">Category</th>
                                <th className="px-6 py-3 font-black">Date</th>
                                <th className="px-6 py-3 text-right font-black">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {paginatedDocs.map((d) => (
                                <tr key={`${d.source || "document"}-${d.id}`} className="hover:bg-slate-50/50 transition-colors">
                                    <td className="px-6 py-3 font-semibold text-slate-700 flex items-center gap-2">
                                        <FileText className="w-4 h-4 text-primary" /> {d.title}
                                    </td>
                                    <td className="px-6 py-3">
                                        <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg text-[10px] font-bold uppercase tracking-widest">{d.document_type}</span>
                                    </td>
                                    <td className="px-6 py-3 text-slate-400 text-xs">
                                        {new Date(d.uploaded_at).toLocaleDateString()}
                                    </td>
                                    <td className="px-6 py-3 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <button
                                                onClick={() => handleDownload(d)}
                                                className="p-1.5 text-slate-400 hover:text-emerald-500 transition-colors"
                                                title="Download"
                                            >
                                                <Download className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(d)}
                                                className="p-1.5 text-slate-400 hover:text-rose-500 transition-colors"
                                                title="Delete"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>
                )}
                {!isLoading && docs.length > 0 && (
                    <Pagination
                        currentPage={currentPage}
                        totalItems={docs.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setCurrentPage}
                        label="documents"
                    />
                )}
            </div>
        </div>
    );
}

// ─── Communication Tab ────────────────────────────────────────────────────────
function CommunicationTab({ client }: any) {
    const [log, setLog] = useState(client.communications ?? []);

    const handleWhatsApp = () => {
        const msg = `*Hello ${client.name}*,\n\nThis is a message from InfraPilot regarding your project *${client.project}*.\n\nFor any queries, please feel free to reach out.\n\nRegards,\nInfraPilot Team`;
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
        setLog((prev: any[]) => [{
            id: `c${Date.now()}`, type: "WhatsApp",
            date: new Date().toLocaleString(), preview: "General message sent.",
        }, ...prev]);
        toast.success("WhatsApp opened.");
    };

    const handleEmail = () => {
        const subject = `Message from InfraPilot — ${client.project}`;
        const body = `Dear ${client.name},\n\nThis is a message from InfraPilot regarding your project ${client.project}.\n\nRegards,\nInfraPilot Team`;
        window.location.href = `mailto:${client.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        setLog((prev: any[]) => [{
            id: `c${Date.now()}`, type: "Email",
            date: new Date().toLocaleString(), preview: subject,
        }, ...prev]);
        toast.success("Email client opened.");
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 flex flex-col sm:flex-row gap-4">
                <button onClick={handleWhatsApp} className="flex items-center gap-2 px-5 py-2.5 bg-emerald-500 text-white rounded-xl text-sm font-bold hover:bg-emerald-600 transition-all">
                    <MessageCircle className="w-4 h-4" /> Send WhatsApp
                </button>
                <button onClick={handleEmail} className="flex items-center gap-2 px-5 py-2.5 bg-blue-500 text-white rounded-xl text-sm font-bold hover:bg-blue-600 transition-all">
                    <Send className="w-4 h-4" /> Send Email
                </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-50">
                    <h3 className="text-sm font-black text-slate-700">Communication History</h3>
                </div>
                {log.length === 0 ? (
                    <div className="p-12 text-center text-slate-400 text-sm">No communications logged yet.</div>
                ) : (
                    <div className="divide-y divide-slate-50">
                        {log.map((c: any) => (
                            <div key={c.id} className="px-6 py-4 flex items-start gap-4 hover:bg-slate-50/50 transition-colors">
                                <span className={`mt-0.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest shrink-0 ${c.type === "WhatsApp" ? "bg-emerald-100 text-emerald-600" : "bg-blue-100 text-blue-600"
                                    }`}>{c.type}</span>
                                <div>
                                    <p className="text-sm font-semibold text-slate-700">{c.preview}</p>
                                    <p className="text-xs text-slate-400 mt-0.5">{c.date}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}


// ─── Shared helpers ───────────────────────────────────────────────────────────
function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
    return (
        <div className="flex items-start gap-3">
            <div className="mt-0.5 text-primary">{icon}</div>
            <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{label}</p>
                <p className="text-sm font-semibold text-slate-700">{value || "—"}</p>
            </div>
        </div>
    );
}

function SummaryCard({ label, value, color }: { label: string; value: string; color: string }) {
    return (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 text-center">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{label}</p>
            <p className={`text-2xl font-black ${color}`}>{value}</p>
        </div>
    );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
const ClientDetailPage = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState("overview");
    const [client, setClient] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchClientData = async () => {
            if (!id) return;
            try {
                setIsLoading(true);
                const clientId = parseInt(id);
                const u = await userService.getUserById(clientId);
                const clientNameLower = (u.full_name || "").toLowerCase().trim();

                const [allInvoices, allQuotations] = await Promise.all([
                    financeService.getInvoices(100, 0, clientId).catch(() => [] as any[]),
                    quotationService.getQuotations(100, 0).catch(() => [] as any[])
                ]);

                const matchingQuotations = allQuotations.filter((q: any) => {
                    const qName = (q.client_name || "").toLowerCase().trim();
                    return qName && clientNameLower && (
                        qName === clientNameLower
                    );
                });

                // Filter finance invoices by owner_id or name match
                const clientInvoices = allInvoices.filter((inv: any) => {
                    const invOwnerId = inv.owner_id || inv.user_id || inv.client_id;
                    const matchesId = invOwnerId && Number(invOwnerId) === clientId;
                    const invClientName = (inv.client_name || inv.owner_name || inv.user_name || inv.full_name || "").toLowerCase().trim();
                    const matchesName = invClientName && clientNameLower && (
                        invClientName === clientNameLower
                    );
                    return matchesId || matchesName;
                });

                // Map finance invoices
                const mappedFinanceInvoices = clientInvoices.map((inv: any) => ({
                    id: inv.invoice_number || `INV-${inv.id}`,
                    actualId: inv.id,
                    type: "invoice",
                    date: new Date(inv.created_at || inv.invoice_date).toLocaleDateString(),
                    amount: inv.total_amount || inv.amount || 0,
                    status: inv.status === 'paid' ? 'Paid' : inv.status === 'overdue' ? 'Overdue' : 'Pending'
                }));

                // Map quotations as invoice-like records
                const mappedQuotations = matchingQuotations.map((q: any) => ({
                    id: q.quotation_no || `QUO-${q.id}`,
                    actualId: q.id,
                    type: "quotation",
                    date: new Date(q.created_at || Date.now()).toLocaleDateString(),
                    amount: q.grand_total || q.subtotal || 0,
                    status: q.status === 'approved' ? 'Approved' : q.status === 'sent' ? 'Sent' : 'Pending'
                }));

                // Deduplicate by actualId+type and merge
                const allLedgerRows = [...mappedFinanceInvoices, ...mappedQuotations];
                console.log(`[ClientDetail] Finance invoices: ${mappedFinanceInvoices.length}, Quotations: ${mappedQuotations.length}, Total: ${allLedgerRows.length}`);

                let inferredProjectId = u.project_id;
                let inferredProjectName = u.project_name;

                if ((!inferredProjectId || !inferredProjectName) && clientInvoices.length > 0) {
                    const invWithProject = clientInvoices.find((i: any) => i.project_id || i.project_name);
                    if (invWithProject) {
                        if (!inferredProjectId && invWithProject.project_id) inferredProjectId = invWithProject.project_id;
                        if (!inferredProjectName && invWithProject.project_name) inferredProjectName = invWithProject.project_name;
                    }
                }
                if ((!inferredProjectId || !inferredProjectName) && matchingQuotations.length > 0) {
                    const quoWithProject = matchingQuotations.find((q: any) => q.project_id || q.project_name);
                    if (quoWithProject) {
                        if (!inferredProjectId && quoWithProject.project_id) inferredProjectId = quoWithProject.project_id;
                        if (!inferredProjectName && quoWithProject.project_name) inferredProjectName = quoWithProject.project_name;
                    }
                }
                if (!inferredProjectId) inferredProjectId = 1;

                const mappedClient = {
                    id: u.user_id,
                    project_id: inferredProjectId,
                    name: u.full_name,
                    company: u.designation || "N/A",
                    role: typeof u.role === "string" ? u.role : (u.role?.name || "Client"),
                    email: u.email,
                    mobile: u.mobile_number,
                    project: (inferredProjectName && inferredProjectName.trim() !== "")
                        ? inferredProjectName
                        : (inferredProjectId && inferredProjectId !== 1)
                            ? `Project #${inferredProjectId}`
                            : "No Project Linked",
                    status: u.is_active ? "Active" : "Inactive",
                    address: u.address || "No Address Provided",

                    profile_image: u.profile_image || null,
                    notes: "VIP client. Prefers WhatsApp updates.",
                    portalEnabled: u.is_active,
                    pan_number: (u as any).pan_number || (u as any).pan || "—",
                    aadhar_number: (u as any).aadhaar_number || (u as any).aadhaar_number || (u as any).aadhaar || (u as any).aadhar || "—",
                    joining_date: (u as any).joining_date || (u as any).created_at || null,
                    invoices: allLedgerRows,
                    documents: [],
                    communications: [],
                };

                setClient(mappedClient);
            } catch (error) {
                console.error("Failed to fetch client:", error);
                toast.error("Failed to load client details");
            } finally {
                setIsLoading(false);
            }
        };

        fetchClientData();
    }, [id]);

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-screen gap-4">
                <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                <p className="text-slate-500 font-medium">Loading client intelligence...</p>
            </div>
        );
    }

    if (!client) {
        return (
            <div className="flex flex-col items-center justify-center h-screen gap-4">
                <p className="text-slate-500 text-lg font-semibold">Client not found.</p>
                <button onClick={() => navigate("/admin/clients")} className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold hover:bg-blue-600 transition-all">
                    Back to Clients
                </button>
            </div>
        );
    }

    const handleSaveNotes = (notes: string) => {
        setClient((prev: any) => ({ ...prev, notes }));
    };

    return (
        <>
            <Navbar title="Client Profile" breadcrumb={["Admin", "Clients", client.name]} />
            <PageTransition className="p-6 bg-slate-50 min-h-screen">

                {/* Back button + Hero Header */}
                <div className="mb-6">
                    <button onClick={() => navigate("/admin/clients")} className="flex items-center gap-2 text-sm text-slate-500 hover:text-primary transition-colors mb-4 font-semibold">
                        <ArrowLeft className="w-4 h-4" /> Back to Clients
                    </button>

                    <div className="relative overflow-hidden bg-gradient-to-br from-primary to-blue-700 rounded-3xl p-8 text-white shadow-2xl">
                        <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -mr-32 -mt-32" />
                        <div className="absolute bottom-0 left-0 w-32 h-32 bg-blue-400/10 rounded-full blur-2xl -ml-16 -mb-16" />
                        <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-start gap-6">
                            <div className="w-20 h-20 rounded-2xl bg-white/20 backdrop-blur-sm border border-white/30 flex items-center justify-center text-3xl font-black shrink-0 overflow-hidden">
                                {client.profile_image ? (
                                    <img src={getFullImageUrl(client.profile_image)} alt={client.name} className="w-full h-full object-cover" />
                                ) : (
                                    client.name.charAt(0)
                                )}
                            </div>
                            <div className="text-center sm:text-left">
                                <div className="flex flex-col sm:flex-row items-center gap-3 mb-1">
                                    <h1 className="text-2xl font-black tracking-tight">{client.name}</h1>
                                    <span className={`px-3 py-1 bg-white/20 backdrop-blur-md border border-white/20 rounded-lg text-[10px] font-black uppercase tracking-widest text-white`}>
                                        {client.status}
                                    </span>
                                </div>
                                <p className="text-white/90 text-sm font-semibold">{client.role || "Client"}</p>
                                {client.address && client.address !== "No Address Provided" && (
                                    <p className="text-white/60 text-xs mt-1">{client.address}</p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-1 bg-white border border-slate-100 rounded-2xl p-1.5 shadow-sm mb-6 overflow-x-auto">
                    {TABS.map(tab => {
                        const Icon = tab.icon;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${activeTab === tab.id
                                    ? "bg-primary text-white shadow-lg shadow-primary/20"
                                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                                    }`}
                            >
                                <Icon className="w-3.5 h-3.5" /> {tab.label}
                            </button>
                        );
                    })}
                </div>

                {/* Tab Content */}
                {activeTab === "overview" && <OverviewTab client={client} onSaveNotes={handleSaveNotes} />}
                {activeTab === "ledger" && <LedgerTab client={client} />}
                {activeTab === "documents" && <DocumentsTab client={client} />}
                {activeTab === "comms" && <CommunicationTab client={client} />}

            </PageTransition>
        </>
    );
};

export default ClientDetailPage;
