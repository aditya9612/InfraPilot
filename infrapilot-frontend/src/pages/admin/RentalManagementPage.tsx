import { useState, useEffect, useMemo } from 'react';
import Navbar from '../../components/common/Navbar';
import PageTransition from '../../components/common/PageTransition';
import StatCard from '../../components/common/StatCard';
import { equipmentService } from '../../services/equipmentService';
import type { EquipmentItem as Equipment, CreateRentalRequest, ReturnInspectionRequest, RentalItem } from '../../services/equipmentService';
import toast from 'react-hot-toast';
import {
    Search, Plus, RotateCcw, CheckCircle, FileText, FilePlus, ClipboardList,
    Activity, CheckCircle2, IndianRupee, RefreshCcw, Eye, Inbox, Printer, Undo2, Receipt, Download
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useProject } from '../../context/ProjectContext';
import CreateRentalModal from '../../components/forms/CreateRentalModal';
import CreatePurchaseModal from '../../components/forms/CreatePurchaseModal';
import CreateReturnInspectionModal from '../../components/forms/CreateReturnInspectionModal';
import ViewRentalModal from '../../components/forms/ViewRentalModal';
import ReceiveRentalModal from '../../components/forms/ReceiveRentalModal';
import Modal from '../../components/common/Modal';

interface BillingDocumentPreview {
    kind: 'OUT_INVOICE' | 'IN_VENDOR_BILL';
    title: string;
    subtitle: string;
    data: any;
}

const RentalManagementPage = () => {
    const { selectedProjectId, assignedProjects } = useProject();
    const [activeSection, setActiveSection] = useState<'OUT' | 'IN'>('OUT');

    const [rentals, setRentals] = useState<RentalItem[]>([]);
    const [rentalInPurchases, setRentalInPurchases] = useState<any[]>([]);
    const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');

    // Modals
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isCreatePurchaseModalOpen, setIsCreatePurchaseModalOpen] = useState(false);
    const [isInspectionModalOpen, setIsInspectionModalOpen] = useState(false);
    const [isViewModalOpen, setIsViewModalOpen] = useState(false);
    const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
    const [confirmCompleteRentalId, setConfirmCompleteRentalId] = useState<number | null>(null);
    const [confirmReturnPurchase, setConfirmReturnPurchase] = useState<any | null>(null);
    const [billingPreview, setBillingPreview] = useState<BillingDocumentPreview | null>(null);

    // Track selected items
    const [selectedRental, setSelectedRental] = useState<RentalItem | null>(null);
    const [selectedPurchaseId, setSelectedPurchaseId] = useState<number | null>(null);
    const [viewedEqName, setViewedEqName] = useState<string>('');
    const [viewedProjName, setViewedProjName] = useState<string>('');

    // Pagination
    const [currentPage, setCurrentPage] = useState(0);
    const PAGE_SIZE = 10;

    const getErrorMessage = (error: any, fallback: string): string => {
        const data = error?.response?.data;
        if (data) {
            if (typeof data === 'string') return data;
            if (typeof data.detail === 'string') return data.detail;
            if (Array.isArray(data.detail)) {
                return data.detail.map((d: any) => d.msg || d.message || (typeof d === 'string' ? d : JSON.stringify(d))).join(', ');
            }
            if (typeof data.detail === 'object' && data.detail !== null) {
                return data.detail.msg || data.detail.message || JSON.stringify(data.detail);
            }
            if (typeof data.message === 'string') return data.message;
            if (typeof data.error === 'string') return data.error;
        }
        if (typeof error?.message === 'string') return error.message;
        return fallback;
    };

    const fetchRentals = async () => {
        setIsLoading(true);
        try {
            const [rentalsData, purchaseRes, eqRes] = await Promise.all([
                equipmentService.getAllRentals({ project_id: selectedProjectId || undefined }),
                equipmentService.listPurchase({ purchase_type: 'RENT', limit: 200 }).catch(() => ({ items: [] })),
                equipmentService.listEquipment({ limit: 100, offset: 0 }).catch(() => ({ items: [] }))
            ]);

            setRentals(Array.isArray(rentalsData) ? rentalsData : []);

            const pItems = Array.isArray(purchaseRes?.items)
                ? purchaseRes.items
                : (Array.isArray(purchaseRes) ? purchaseRes : []);
            const sortedPurchases = [...pItems].sort(
                (a: any, b: any) => new Date(b.created_at || b.purchase_date || 0).getTime() - new Date(a.created_at || a.purchase_date || 0).getTime()
            );
            setRentalInPurchases(sortedPurchases);
            setEquipmentList(eqRes?.items || []);
        } catch (error) {
            toast.error('Failed to load rental data');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchRentals();
    }, [selectedProjectId]);

    // API #1: Create Rental (OUT)
    const handleCreateRental = async (equipmentId: number, data: CreateRentalRequest) => {
        try {
            await equipmentService.createRental(equipmentId, data);
            toast.success("Rental-OUT created successfully!");
            setIsCreateModalOpen(false);
            fetchRentals();
        } catch (error: any) {
            toast.error(getErrorMessage(error, "Failed to create rental"));
            throw error;
        }
    };

    // API #6: Create Return Inspection (OUT)
    const handleCreateInspection = async (equipmentId: number, data: ReturnInspectionRequest) => {
        try {
            await equipmentService.createReturnInspection(equipmentId, data);
            toast.success("Return inspection submitted successfully!");
            setIsInspectionModalOpen(false);
            setSelectedRental(null);
            fetchRentals();
        } catch (error: any) {
            toast.error(getErrorMessage(error, "Failed to submit return inspection"));
            throw error;
        }
    };

    // API #5: Complete Rental (OUT)
    const handleCompleteRental = async () => {
        if (!confirmCompleteRentalId) return;
        setActionLoadingId(`complete-${confirmCompleteRentalId}`);
        try {
            await equipmentService.completeRental(confirmCompleteRentalId);
            toast.success("Rental marked as completed!");
            setConfirmCompleteRentalId(null);
            fetchRentals();
        } catch (error: any) {
            toast.error(getErrorMessage(error, "Failed to complete rental"));
        } finally {
            setActionLoadingId(null);
        }
    };

    // API #9: Generate Rental-OUT Invoice
    const handleGenerateOutInvoice = async (rental: RentalItem, eqName: string) => {
        setActionLoadingId(`gen-inv-${rental.id}`);
        try {
            const result = await equipmentService.generateRentalOutInvoice(rental.equipment_id, rental.id);
            toast.success("Rental-OUT invoice generated!");
            fetchRentals();
            setBillingPreview({
                kind: 'OUT_INVOICE',
                title: 'Rental-OUT Invoice',
                subtitle: `${eqName} • Rental #${rental.id}`,
                data: result
            });
        } catch (error: any) {
            toast.error(getErrorMessage(error, "Failed to generate rental-out invoice"));
        } finally {
            setActionLoadingId(null);
        }
    };

    // API #10: Get Rental-OUT Invoice
    const handleViewOutInvoice = async (rental: RentalItem, eqName: string) => {
        setActionLoadingId(`view-inv-${rental.id}`);
        try {
            const result = await equipmentService.getRentalOutInvoice(rental.equipment_id, rental.id);
            setBillingPreview({
                kind: 'OUT_INVOICE',
                title: 'Rental-OUT Invoice',
                subtitle: `${eqName} • Rental #${rental.id}`,
                data: result
            });
        } catch (error: any) {
            toast.error(getErrorMessage(error, "Invoice not found or failed to load. Generate the invoice first."));
        } finally {
            setActionLoadingId(null);
        }
    };

    // API #3: Receive Rental-IN (Primary / Auto-Create Equipment)
    const handleReceiveRentalInNew = async (data: { equipment_name: string; equipment_code: string; condition: string }) => {
        if (!selectedPurchaseId) return;
        try {
            await equipmentService.receiveRentalIn(selectedPurchaseId, data);
            toast.success("Rental-IN equipment created and received!");
            setIsReceiveModalOpen(false);
            setSelectedPurchaseId(null);
            fetchRentals();
        } catch (error: any) {
            toast.error(getErrorMessage(error, "Failed to receive new rental-in equipment"));
            throw error;
        }
    };

    // API #4: Receive Rental-IN (Legacy / Link Existing Equipment)
    const handleReceiveRentalInLegacy = async (equipmentId: number) => {
        if (!selectedPurchaseId) return;
        try {
            await equipmentService.receiveRentalInLegacy(equipmentId, selectedPurchaseId);
            toast.success("Existing equipment linked and received!");
            setIsReceiveModalOpen(false);
            setSelectedPurchaseId(null);
            fetchRentals();
        } catch (error: any) {
            toast.error(getErrorMessage(error, "Failed to link and receive equipment"));
            throw error;
        }
    };

    // API #7: Return Rental-IN
    const handleReturnRentalIn = async () => {
        if (!confirmReturnPurchase) return;
        const equipmentId = Number(confirmReturnPurchase.asset_id || confirmReturnPurchase.equipment_id);
        if (!equipmentId) {
            toast.error("No linked equipment found for this Rental-IN record.");
            return;
        }
        setActionLoadingId(`return-in-${confirmReturnPurchase.id}`);
        try {
            await equipmentService.returnRentalIn(equipmentId, confirmReturnPurchase.id);
            toast.success("Rental-IN equipment marked as returned to vendor!");
            setConfirmReturnPurchase(null);
            fetchRentals();
        } catch (error: any) {
            toast.error(getErrorMessage(error, "Failed to return rental-in equipment"));
        } finally {
            setActionLoadingId(null);
        }
    };

    // API #8: Generate Rental-IN Vendor Bill
    const handleVendorBill = async (purchase: any, eqName: string) => {
        const equipmentId = Number(purchase.asset_id || purchase.equipment_id);
        if (!equipmentId) {
            toast.error("Receive or link the physical equipment before generating a vendor bill.");
            return;
        }
        setActionLoadingId(`vendor-bill-${purchase.id}`);
        try {
            const result = await equipmentService.generateRentalInVendorBill(equipmentId, purchase.id);
            toast.success("Rental-IN vendor bill generated!");
            fetchRentals();
            setBillingPreview({
                kind: 'IN_VENDOR_BILL',
                title: 'Rental-IN Vendor Bill',
                subtitle: `${eqName} • PO-${purchase.id}`,
                data: result
            });
        } catch (error: any) {
            toast.error(getErrorMessage(error, "Failed to generate vendor bill"));
        } finally {
            setActionLoadingId(null);
        }
    };

    const filteredRentals = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        if (!term) return rentals;
        return rentals.filter(r => {
            const eq = equipmentList.find(e => e.id === r.equipment_id);
            const eqName = (eq?.equipment_name || (r as any).equipment_name || (r as any).equipment?.equipment_name || '').toLowerCase();
            const eqCode = (eq?.equipment_code || (r as any).equipment_code || '').toLowerCase();
            const clientName = (r.client_name || '').toLowerCase();
            const notes = (r.notes || '').toLowerCase();
            const proj = r.project_id ? assignedProjects.find((p: any) => p.id === r.project_id) : null;
            const projName = (proj?.project_name || '').toLowerCase();
            const idStr = r.equipment_id?.toString() || '';
            const rentalIdStr = r.id?.toString() || '';

            return (
                eqName.includes(term) ||
                eqCode.includes(term) ||
                clientName.includes(term) ||
                projName.includes(term) ||
                notes.includes(term) ||
                idStr.includes(term) ||
                rentalIdStr.includes(term)
            );
        });
    }, [rentals, searchTerm, equipmentList, assignedProjects]);

    const filteredPurchases = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        const base = selectedProjectId
            ? rentalInPurchases.filter((p: any) => !p.project_id || Number(p.project_id) === Number(selectedProjectId))
            : rentalInPurchases;
        if (!term) return base;
        return base.filter((p: any) => {
            const eq = equipmentList.find(e => e.id === (p.asset_id || p.equipment_id));
            const eqName = (eq?.equipment_name || p.asset_name || p.equipment_name || '').toLowerCase();
            const eqCode = (eq?.equipment_code || p.equipment_code || '').toLowerCase();
            const vendor = (p.vendor_name || '').toLowerCase();
            const inv = (p.invoice_number || '').toLowerCase();
            const poStr = `po-${p.id}`;
            return (
                eqName.includes(term) ||
                eqCode.includes(term) ||
                vendor.includes(term) ||
                inv.includes(term) ||
                poStr.includes(term)
            );
        });
    }, [rentalInPurchases, searchTerm, equipmentList, selectedProjectId]);

    useEffect(() => {
        setCurrentPage(0);
    }, [searchTerm, activeSection]);

    const currentList = activeSection === 'OUT' ? filteredRentals : filteredPurchases;
    const totalPages = Math.max(1, Math.ceil(currentList.length / PAGE_SIZE));
    const pagedList = currentList.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

    const activeOutCount = rentals.filter(r => r.status !== 'COMPLETED' && !r.is_completed).length;
    const pendingReceiveCount = rentalInPurchases.filter((p: any) => !p.is_received).length;
    const onSiteInCount = rentalInPurchases.filter((p: any) => p.is_received && !p.is_returned && String(p.status || '').toUpperCase() !== 'RETURNED').length;
    const totalOutSpend = rentals.reduce((sum, r) => sum + (Number(r.rental_cost) || 0), 0);

    const handleDownloadBillingDocument = (preview: BillingDocumentPreview) => {
        try {
            const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
            const isOut = preview.kind === 'OUT_INVOICE';
            doc.setFillColor(30, 58, 138);
            doc.rect(0, 0, 210, 28, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(16);
            doc.setFont('helvetica', 'bold');
            doc.text(preview.title || (isOut ? 'Rental-OUT Invoice' : 'Rental-IN Vendor Bill'), 14, 13);
            doc.setFontSize(9.5);
            doc.setFont('helvetica', 'normal');
            doc.text(preview.subtitle || '', 14, 21);

            const rows = formatPreviewRows(preview.data).map((r) => [r.label, r.value]);
            autoTable(doc, {
                startY: 36,
                head: [['Field', 'Details']],
                body: rows.length > 0 ? rows : [['Summary', 'Generated document']],
                theme: 'grid',
                headStyles: { fillColor: [30, 64, 175], textColor: 255, fontStyle: 'bold', fontSize: 10 },
                bodyStyles: { fontSize: 9.5, textColor: [30, 41, 59] },
                columnStyles: {
                    0: { fontStyle: 'bold', cellWidth: 62, fillColor: [248, 250, 252] },
                    1: { cellWidth: 120 },
                },
                margin: { left: 14, right: 14 },
            });

            const safeRef = (preview.subtitle || preview.title || 'rental-invoice')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '');
            doc.save(`${safeRef}.pdf`);
            toast.success(`${isOut ? 'Invoice' : 'Vendor bill'} downloaded successfully!`);
        } catch (err) {
            toast.error('Failed to download PDF document');
        }
    };

    const formatPreviewRows = (data: any): Array<{ label: string; value: string }> => {
        if (!data || typeof data !== 'object') return [];
        const src = data.invoice || data.vendor_bill || data.data || data;
        if (typeof src !== 'object' || src === null) return [{ label: 'Details', value: String(src) }];

        const priorityKeys = [
            ['invoice_number', 'Invoice Number'],
            ['bill_number', 'Bill Number'],
            ['invoice_id', 'Invoice ID'],
            ['bill_id', 'Bill ID'],
            ['id', 'Record ID'],
            ['rental_id', 'Rental ID'],
            ['purchase_id', 'Purchase ID'],
            ['equipment_id', 'Equipment ID'],
            ['equipment_name', 'Equipment Name'],
            ['equipment_code', 'Equipment Code'],
            ['client_name', 'Client Name'],
            ['vendor_name', 'Vendor Name'],
            ['start_date', 'Start Date'],
            ['end_date', 'End Date'],
            ['duration', 'Duration (Days)'],
            ['duration_days', 'Duration (Days)'],
            ['per_day_cost', 'Per Day Cost'],
            ['rental_cost', 'Rental Cost'],
            ['repair_cost', 'Repair Cost'],
            ['base_amount', 'Base Amount'],
            ['tax_amount', 'Tax Amount'],
            ['total_amount', 'Total Amount'],
            ['amount', 'Amount'],
            ['status', 'Status'],
            ['created_at', 'Created At'],
            ['message', 'Summary']
        ];

        const used = new Set<string>();
        const rows: Array<{ label: string; value: string }> = [];
        for (const [key, label] of priorityKeys) {
            if (src[key] !== undefined && src[key] !== null && src[key] !== '') {
                used.add(key);
                const val = src[key];
                const isMoney = /cost|amount|price/i.test(key) && typeof val === 'number';
                rows.push({
                    label,
                    value: isMoney ? `₹${Number(val).toLocaleString('en-IN')}` : String(val)
                });
            }
        }
        for (const key of Object.keys(src)) {
            if (!used.has(key) && src[key] !== undefined && src[key] !== null && src[key] !== '' && typeof src[key] !== 'object') {
                rows.push({
                    label: key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
                    value: String(src[key])
                });
            }
        }
        return rows;
    };

    return (
        <>
            <Navbar title="Rental Management" breadcrumb={["Admin", "Material & Inventory", "Equipment Management", "Rental Management"]} />

            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter flex flex-col">
                {/* Page Header */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Rental Management</h1>
                        <p className="text-slate-500 text-sm">Manage Rental-OUT client hires, return inspections, invoices, and Rental-IN vendor lifecycles.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <button
                            onClick={fetchRentals}
                            disabled={isLoading}
                            className="px-4 py-2 bg-white border border-slate-200 text-slate-600 rounded-xl text-sm font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50 inline-flex items-center gap-2 hover:bg-slate-50"
                        >
                            <RefreshCcw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
                        </button>
                        <button
                            onClick={() => setIsCreatePurchaseModalOpen(true)}
                            className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg shadow-indigo-500/20 transition-all active:scale-95 hover:bg-indigo-700"
                        >
                            <Plus className="w-4 h-4" /> New Rental-In (Purchase)
                        </button>
                        <button
                            onClick={() => setIsCreateModalOpen(true)}
                            className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg shadow-primary/20 transition-all active:scale-95 hover:bg-blue-600"
                        >
                            <Plus className="w-4 h-4" /> New Rental (Out)
                        </button>
                    </div>
                </div>

                {/* Dashboard Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
                    <StatCard title="Rental-OUT Contracts" value={rentals.length.toString()} sub="Client equipment hires" accent="text-blue-500" icon={<ClipboardList className="w-5 h-5" />} />
                    <StatCard title="Active Client Rentals" value={activeOutCount.toString()} sub="Currently rented out" accent="text-amber-500" icon={<Activity className="w-5 h-5" />} />
                    <StatCard title="Rental-IN Agreements" value={rentalInPurchases.length.toString()} sub={`${pendingReceiveCount} pending receive • ${onSiteInCount} on site`} accent="text-emerald-500" icon={<CheckCircle2 className="w-5 h-5" />} />
                    <StatCard title="Rental-OUT Revenue" value={`₹${totalOutSpend.toLocaleString('en-IN')}`} sub="Cumulative billed value" accent="text-indigo-500" icon={<IndianRupee className="w-5 h-5" />} />
                </div>

                {/* Pending Receive Quick Banner */}
                {pendingReceiveCount > 0 && activeSection === 'OUT' && (
                    <div className="mb-5 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200/80 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-sm text-amber-900 font-semibold">
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0"></span>
                            <span>
                                {pendingReceiveCount} Rental-IN purchase agreement{pendingReceiveCount > 1 ? 's' : ''} awaiting physical equipment reception.
                            </span>
                        </div>
                        <button
                            onClick={() => setActiveSection('IN')}
                            className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors"
                        >
                            Go to Rental-IN ({pendingReceiveCount})
                        </button>
                    </div>
                )}

                {/* Section Tabs + Search */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col flex-1 min-h-[480px] w-full">
                    <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        {/* 2-Flow Switcher */}
                        <div className="inline-flex bg-slate-200/70 p-1 rounded-xl self-start">
                            <button
                                onClick={() => setActiveSection('OUT')}
                                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                                    activeSection === 'OUT'
                                        ? 'bg-white text-slate-900 shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Rental-OUT (Client Hires)
                                <span className={`px-2 py-0.5 rounded-full text-[10px] ${activeSection === 'OUT' ? 'bg-blue-100 text-blue-700' : 'bg-slate-300/70 text-slate-700'}`}>
                                    {filteredRentals.length}
                                </span>
                            </button>
                            <button
                                onClick={() => setActiveSection('IN')}
                                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                                    activeSection === 'IN'
                                        ? 'bg-white text-slate-900 shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Rental-IN (Vendor Hires)
                                <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                                    pendingReceiveCount > 0
                                        ? 'bg-amber-100 text-amber-800'
                                        : activeSection === 'IN' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-300/70 text-slate-700'
                                }`}>
                                    {filteredPurchases.length}
                                </span>
                            </button>
                        </div>

                        {/* Search Bar */}
                        <div className="relative max-w-sm w-full">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder={activeSection === 'OUT' ? "Search Rental-OUT by ID, equipment, client..." : "Search Rental-IN by PO #, vendor, invoice, equipment..."}
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:border-primary transition-colors"
                            />
                        </div>
                    </div>

                    {/* Table Container */}
                    <div className="flex-1 w-full overflow-x-auto">
                        {activeSection === 'OUT' ? (
                            <table className="w-full text-left whitespace-nowrap">
                                <thead className="bg-slate-50 text-slate-400 text-[10px] font-bold uppercase tracking-widest border-b">
                                    <tr>
                                        <th className="px-4 py-3.5">Equipment</th>
                                        <th className="px-4 py-3.5">Project</th>
                                        <th className="px-4 py-3.5">Client Info</th>
                                        <th className="px-4 py-3.5">Duration</th>
                                        <th className="px-4 py-3.5">Dates</th>
                                        <th className="px-4 py-3.5">Financials</th>
                                        <th className="px-4 py-3.5">Notes</th>
                                        <th className="px-4 py-3.5">Status</th>
                                        <th className="px-4 py-3.5 text-right sticky right-0 bg-slate-50 shadow-[-8px_0_12px_-8px_rgba(15,23,42,0.08)]">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm">
                                    {isLoading ? (
                                        <tr><td colSpan={9} className="p-10 text-center text-slate-400">Loading Rental-OUT records...</td></tr>
                                    ) : pagedList.length > 0 ? pagedList.map((rental: RentalItem) => {
                                        const eq = equipmentList.find(e => e.id === rental.equipment_id);
                                        const eqName = eq?.equipment_name || (rental as any).equipment_name || `Equipment #${rental.equipment_id}`;
                                        const proj = rental.project_id ? assignedProjects.find((p: any) => p.id === rental.project_id) : null;
                                        const projName = proj ? (proj.project_name || `Project #${rental.project_id}`) : 'N/A';
                                        const isCompleted = rental.status === 'COMPLETED' || Boolean(rental.is_completed);

                                        return (
                                            <tr key={rental.id} className="hover:bg-slate-50/70 transition-colors group">
                                                <td className="px-4 py-3.5">
                                                    <div className="font-bold text-slate-800">{eqName}</div>
                                                    <div className="text-[10px] font-mono text-slate-400">Rental #{rental.id}</div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="font-semibold text-slate-700">{projName}</div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="font-bold text-slate-800">{rental.client_name || 'N/A'}</div>
                                                    {rental.client_id && <div className="text-[10px] text-slate-500 mt-0.5 font-bold">Client ID: #{rental.client_id}</div>}
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="text-xs font-bold text-slate-700">{rental.duration} {rental.duration === 1 ? 'Day' : 'Days'}</div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="text-[11px] text-slate-600">{rental.start_date} → <br /> {rental.end_date}</div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="font-bold text-emerald-600">₹{Number(rental.rental_cost || 0).toLocaleString('en-IN')} Total</div>
                                                    <div className="text-[10px] text-emerald-600/80 mt-0.5 font-semibold">₹{Number(rental.per_day_cost || 0).toLocaleString('en-IN')}/day</div>
                                                    {rental.invoice_id && <div className="text-[10px] text-indigo-600 mt-0.5 font-bold">INV-{rental.invoice_id}</div>}
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="text-xs text-slate-600 max-w-[140px] truncate" title={rental.notes !== 'null' ? rental.notes : ''}>
                                                        {rental.notes && rental.notes !== 'null' ? rental.notes : 'N/A'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase ${isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                                        {rental.status || (isCompleted ? 'COMPLETED' : 'ACTIVE')}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5 text-right sticky right-0 bg-white group-hover:bg-slate-50 shadow-[-8px_0_12px_-8px_rgba(15,23,42,0.08)]">
                                                    <div className="flex justify-end items-center gap-1">
                                                        <button
                                                            onClick={() => { setSelectedRental(rental); setViewedEqName(eqName); setViewedProjName(projName); setIsViewModalOpen(true); }}
                                                            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                                                            title="View Details"
                                                        >
                                                            <Eye className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => { setSelectedRental(rental); setViewedEqName(eqName); setIsInspectionModalOpen(true); }}
                                                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                            title="Create Return Inspection"
                                                        >
                                                            <RotateCcw className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => setConfirmCompleteRentalId(rental.id)}
                                                            disabled={isCompleted || actionLoadingId === `complete-${rental.id}`}
                                                            className={`p-1.5 rounded-lg transition-colors ${isCompleted ? 'text-slate-300 cursor-not-allowed' : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'}`}
                                                            title={isCompleted ? "Already Completed" : "Complete Rental"}
                                                        >
                                                            <CheckCircle className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => handleGenerateOutInvoice(rental, eqName)}
                                                            disabled={actionLoadingId === `gen-inv-${rental.id}`}
                                                            className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors disabled:opacity-40"
                                                            title="Generate Rental-OUT Invoice"
                                                        >
                                                            <FilePlus className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => handleViewOutInvoice(rental, eqName)}
                                                            disabled={actionLoadingId === `view-inv-${rental.id}`}
                                                            className={`p-1.5 rounded-lg transition-colors disabled:opacity-40 ${rental.invoice_id ? 'text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50' : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'}`}
                                                            title="View Rental-OUT Invoice"
                                                        >
                                                            <FileText className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    }) : (
                                        <tr><td colSpan={9} className="p-10 text-center text-slate-400">No Rental-OUT records found</td></tr>
                                    )}
                                </tbody>
                            </table>
                        ) : (
                            <table className="w-full text-left whitespace-nowrap">
                                <thead className="bg-slate-50 text-slate-400 text-[10px] font-bold uppercase tracking-widest border-b">
                                    <tr>
                                        <th className="px-4 py-3.5">PO / INV #</th>
                                        <th className="px-4 py-3.5">Vendor</th>
                                        <th className="px-4 py-3.5">Linked Equipment</th>
                                        <th className="px-4 py-3.5">Project</th>
                                        <th className="px-4 py-3.5">Dates</th>
                                        <th className="px-4 py-3.5">Unit Price / Qty</th>
                                        <th className="px-4 py-3.5">Total Cost</th>
                                        <th className="px-4 py-3.5">Stage</th>
                                        <th className="px-4 py-3.5 text-right sticky right-0 bg-slate-50 shadow-[-8px_0_12px_-8px_rgba(15,23,42,0.08)]">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm">
                                    {isLoading ? (
                                        <tr><td colSpan={9} className="p-10 text-center text-slate-400">Loading Rental-IN records...</td></tr>
                                    ) : pagedList.length > 0 ? pagedList.map((p: any) => {
                                        const linkedEqId = p.asset_id || p.equipment_id || null;
                                        const linkedEq = linkedEqId ? equipmentList.find(e => Number(e.id) === Number(linkedEqId)) : null;
                                        const eqName = linkedEq?.equipment_name || p.asset_name || p.equipment_name || (linkedEqId ? `Equipment #${linkedEqId}` : 'Pending Assignment');
                                        const eqCode = linkedEq?.equipment_code || p.equipment_code || '';
                                        const proj = p.project_id ? assignedProjects.find((pr: any) => Number(pr.id) === Number(p.project_id)) : null;
                                        const projName = p.project_name || proj?.project_name || (p.project_id ? `Project #${p.project_id}` : 'N/A');

                                        const isReceived = Boolean(p.is_received);
                                        const isReturned = Boolean(p.is_returned || p.actual_return_date || String(p.status || '').toUpperCase() === 'RETURNED');
                                        const stageLabel = isReturned ? 'RETURNED' : isReceived ? 'ON SITE (RECEIVED)' : 'PENDING RECEIVE';
                                        const stageCls = isReturned
                                            ? 'bg-slate-100 text-slate-700'
                                            : isReceived
                                                ? 'bg-emerald-100 text-emerald-700'
                                                : 'bg-amber-100 text-amber-800';

                                        return (
                                            <tr key={p.id} className="hover:bg-slate-50/70 transition-colors group">
                                                <td className="px-4 py-3.5">
                                                    <div className="font-bold text-slate-800">PO-{p.id}</div>
                                                    <div className="text-[10px] text-slate-500 mt-0.5 font-mono font-bold">INV: {p.invoice_number || 'N/A'}</div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="font-bold text-slate-800">{p.vendor_name || 'N/A'}</div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className={`font-bold ${linkedEqId ? 'text-slate-800' : 'text-amber-600 italic'}`}>{eqName}</div>
                                                    {eqCode && <div className="text-[10px] text-slate-500 font-mono">{eqCode}</div>}
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="font-semibold text-slate-700">{projName}</div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="text-xs font-semibold text-slate-700">{p.start_date || p.purchase_date || '—'}</div>
                                                    {p.expected_end_date && <div className="text-[10px] text-slate-500">Due: {p.expected_end_date}</div>}
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="font-bold text-slate-800">₹{Number(p.unit_price || 0).toLocaleString('en-IN')}</div>
                                                    <div className="text-[10px] text-slate-500 font-semibold">Qty: {p.quantity || 1}</div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="font-bold text-emerald-600">₹{Number(p.total_amount || 0).toLocaleString('en-IN')}</div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${stageCls}`}>
                                                        {stageLabel}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5 text-right sticky right-0 bg-white group-hover:bg-slate-50 shadow-[-8px_0_12px_-8px_rgba(15,23,42,0.08)]">
                                                    <div className="flex justify-end items-center gap-1.5">
                                                        {!isReceived ? (
                                                            <button
                                                                onClick={() => { setSelectedPurchaseId(p.id); setIsReceiveModalOpen(true); }}
                                                                className="px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary hover:text-white rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                                                                title="Receive Rental-IN Equipment (Primary / Legacy)"
                                                            >
                                                                <Inbox className="w-3.5 h-3.5" /> Receive
                                                            </button>
                                                        ) : (
                                                            <>
                                                                {!isReturned && (
                                                                    <button
                                                                        onClick={() => setConfirmReturnPurchase(p)}
                                                                        disabled={!linkedEqId || actionLoadingId === `return-in-${p.id}`}
                                                                        className="px-2.5 py-1.5 bg-amber-50 text-amber-700 hover:bg-amber-600 hover:text-white rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1 disabled:opacity-40"
                                                                        title="Return Rental-IN Equipment to Vendor"
                                                                    >
                                                                        <Undo2 className="w-3.5 h-3.5" /> Return
                                                                    </button>
                                                                )}
                                                                <button
                                                                    onClick={() => handleVendorBill(p, eqName)}
                                                                    disabled={!linkedEqId || actionLoadingId === `vendor-bill-${p.id}`}
                                                                    className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1 disabled:opacity-40"
                                                                    title="Generate Rental-IN Vendor Bill"
                                                                >
                                                                    <Receipt className="w-3.5 h-3.5" /> Vendor Bill
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    }) : (
                                        <tr><td colSpan={9} className="p-10 text-center text-slate-400">No Rental-IN purchase agreements found</td></tr>
                                    )}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Pagination Footer */}
                    <div className="p-4 border-t border-slate-100 bg-slate-50/40 flex items-center justify-between">
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                            {currentList.length === 0
                                ? `Showing 0 of 0 ${activeSection === 'OUT' ? 'Rental-OUT' : 'Rental-IN'} records`
                                : `Showing ${currentPage * PAGE_SIZE + 1}–${Math.min((currentPage + 1) * PAGE_SIZE, currentList.length)} of ${currentList.length} ${activeSection === 'OUT' ? 'Rental-OUT' : 'Rental-IN'} records`}
                        </p>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                                disabled={currentPage === 0}
                                className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
                            </button>
                            <div className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-xs font-bold text-slate-700 font-inter">
                                {currentPage + 1}
                            </div>
                            <button
                                onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
                                disabled={currentPage >= totalPages - 1}
                                className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
                            </button>
                        </div>
                    </div>
                </div>
            </PageTransition>

            {/* API #1: Create Rental-OUT Modal */}
            <CreateRentalModal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                onSubmit={handleCreateRental}
                equipmentList={equipmentList}
                projects={assignedProjects}
            />

            {/* API #2: Create Rental-IN Purchase Modal */}
            <CreatePurchaseModal
                isOpen={isCreatePurchaseModalOpen}
                onClose={() => setIsCreatePurchaseModalOpen(false)}
                projectId={selectedProjectId || 0}
                projectName={assignedProjects.find((p: any) => p.id === selectedProjectId)?.project_name || ''}
                projects={assignedProjects}
                defaultPurchaseType="RENT"
                onSuccess={fetchRentals}
            />

            {/* API #6: Create Return Inspection Modal */}
            <CreateReturnInspectionModal
                isOpen={isInspectionModalOpen}
                onClose={() => { setIsInspectionModalOpen(false); setSelectedRental(null); }}
                onSubmit={handleCreateInspection}
                rentalItem={selectedRental}
                equipmentName={viewedEqName}
            />

            {/* View Rental-OUT Details Modal */}
            <ViewRentalModal
                isOpen={isViewModalOpen}
                onClose={() => { setIsViewModalOpen(false); setSelectedRental(null); }}
                rentalId={selectedRental?.id || null}
                rentalItem={selectedRental}
                equipmentName={viewedEqName}
                projectName={viewedProjName}
            />

            {/* API #3 (Primary) & #4 (Legacy): Receive Rental-IN Modal */}
            <ReceiveRentalModal
                isOpen={isReceiveModalOpen}
                onClose={() => { setIsReceiveModalOpen(false); setSelectedPurchaseId(null); }}
                onSubmitLegacy={handleReceiveRentalInLegacy}
                onSubmitNew={handleReceiveRentalInNew}
                equipmentList={equipmentList}
                selectedPurchase={rentalInPurchases.find((p: any) => p.id === selectedPurchaseId)}
            />

            {/* API #5: Confirm Complete Rental-OUT Modal */}
            <Modal
                isOpen={!!confirmCompleteRentalId}
                onClose={() => setConfirmCompleteRentalId(null)}
                title="Confirm Rental Completion"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setConfirmCompleteRentalId(null)}
                            className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleCompleteRental}
                            disabled={!!actionLoadingId}
                            className="px-8 py-2.5 bg-emerald-500 text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-500/20 hover:bg-emerald-600 transition-all active:scale-95 disabled:opacity-50"
                        >
                            {actionLoadingId ? 'Completing...' : 'Confirm & Complete'}
                        </button>
                    </>
                }
                maxWidth="max-w-sm"
            >
                <div className="p-2 space-y-3">
                    <p className="text-slate-600 text-sm leading-relaxed font-medium">
                        Are you sure you want to mark Rental #{confirmCompleteRentalId} as completed? This formally closes the rental-out period.
                    </p>
                </div>
            </Modal>

            {/* API #7: Confirm Return Rental-IN Modal */}
            <Modal
                isOpen={!!confirmReturnPurchase}
                onClose={() => setConfirmReturnPurchase(null)}
                title="Confirm Rental-IN Return"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setConfirmReturnPurchase(null)}
                            className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleReturnRentalIn}
                            disabled={!!actionLoadingId}
                            className="px-8 py-2.5 bg-amber-600 text-white text-sm font-bold rounded-xl shadow-lg shadow-amber-600/20 hover:bg-amber-700 transition-all active:scale-95 disabled:opacity-50"
                        >
                            {actionLoadingId ? 'Returning...' : 'Confirm Return'}
                        </button>
                    </>
                }
                maxWidth="max-w-sm"
            >
                <div className="p-2 space-y-3">
                    <p className="text-slate-600 text-sm leading-relaxed font-medium">
                        Confirm returning rented equipment for <span className="font-bold text-slate-800">PO-{confirmReturnPurchase?.id}</span> ({confirmReturnPurchase?.vendor_name || 'Vendor'}) back to the vendor?
                    </p>
                </div>
            </Modal>

            {/* API #8, #9, #10: Invoice & Vendor Bill Preview Modal */}
            <Modal
                isOpen={!!billingPreview}
                onClose={() => setBillingPreview(null)}
                title={billingPreview?.title || 'Billing Document'}
                footer={
                    <div className="flex items-center justify-end gap-3 w-full">
                        {billingPreview && (
                            <button
                                type="button"
                                onClick={() => handleDownloadBillingDocument(billingPreview)}
                                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition-colors inline-flex items-center gap-2 shadow-sm"
                            >
                                <Download className="w-4 h-4" /> Download PDF
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-xl transition-colors inline-flex items-center gap-2"
                        >
                            <Printer className="w-4 h-4" /> Print
                        </button>
                        <button
                            type="button"
                            onClick={() => setBillingPreview(null)}
                            className="px-7 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all"
                        >
                            Close
                        </button>
                    </div>
                }
                maxWidth="max-w-xl"
            >
                {billingPreview && (
                    <div className="space-y-4">
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Document Reference</p>
                                <p className="text-sm font-bold text-slate-800">{billingPreview.subtitle}</p>
                            </div>
                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase ${billingPreview.kind === 'OUT_INVOICE' ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                {billingPreview.kind === 'OUT_INVOICE' ? 'Rental-OUT Invoice' : 'Vendor Bill (IN)'}
                            </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {formatPreviewRows(billingPreview.data).map((row, idx) => (
                                <div key={`${row.label}-${idx}`} className="p-3 rounded-xl border border-slate-100 bg-white">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{row.label}</p>
                                    <p className="text-sm font-bold text-slate-800 mt-0.5 break-words">{row.value}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </Modal>
        </>
    );
};

export default RentalManagementPage;
