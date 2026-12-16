import { useState, useEffect, useMemo } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useProject } from "../../context/ProjectContext";
import { useInventoryPermissions } from "../../hooks/useInventoryPermissions";
import Navbar from "../../components/common/Navbar";
import PageTransition from "../../components/common/PageTransition";
import StatCard from "../../components/common/StatCard";
import Pagination from "../../components/common/Pagination";
import { CustomSelect } from "../../components/common/CustomDropdown";

import SupplierModal from "../../components/inventory/SupplierModal";
import TransferMaterialModal from "../../components/inventory/TransferMaterialModal";
import AddMaterialModal from "../../components/inventory/AddMaterialModal";
import UpdateTransferStatusModal from "../../components/inventory/UpdateTransferStatusModal";
import PurchaseActionModal from "../../components/inventory/PurchaseActionModal";
import MaterialCostReportModal from "../../components/inventory/MaterialCostReportModal";
import toast from "react-hot-toast";
import ConfirmModal from "../../components/common/ConfirmModal";
import SortDropdown from "../../components/common/SortDropdown";
import { materialService } from "../../services/materialService";
import { projectService } from "../../services/projectService";
import { masterService } from "../../services/masterService";
import { workOrderService, type WorkOrder } from "../../services/workOrderService";
import { computeMaterialValuation, formatValuationCurrency } from "../../utils/stockValuationUtils";
import {
  PlusCircle,
  FileText,
  History,
  ShoppingCart,
  Truck,
  LayoutDashboard,
  Upload,
  PackagePlus,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  BarChart3,
  ShieldAlert,
  Eye,
  EyeOff,
  CheckCircle2,
  Sparkles,
  FileDown,
  RotateCcw,
  Download,
  RefreshCw,
  KeyRound,
  Layers,
} from "lucide-react";
import type {
  Material,
  Supplier,
  PurchaseOrder,
  Transfer,
  InventoryLog,
  InventorySummary,
  InwardReceipt,
  OutwardIssue,
  DailyStockRecord,
  StockLedgerEntry,
  OTPCancellationRequest,
  ValuationMethod,
  BulkMaterialRow,
  CreateInwardPayload,
  CreateOutwardPayload,
  OutwardReturnPayload,
  PurchaseOrderBulkCreatePayload,
} from "../../types/material";

// Modular components
import InventoryTable from "../../components/admin/inventory/InventoryTable";
import SupplierTable from "../../components/admin/inventory/SupplierTable";
import PurchaseOrderTable from "../../components/admin/inventory/PurchaseOrderTable";
import TransferTable from "../../components/admin/inventory/TransferTable";
import ViewTransferModal from "../../components/admin/inventory/ViewTransferModal";
import InventoryLogsTable from "../../components/admin/inventory/InventoryLogsTable";
import TransactionTable from "../../components/admin/inventory/TransactionTable";
import EditPOModal from "../../components/admin/inventory/EditPOModal";
import CreatePOModal from "../../components/admin/inventory/CreatePOModal";
import BulkCreatePOModal from "../../components/admin/inventory/BulkCreatePOModal";
import ViewPOModal from "../../components/admin/inventory/ViewPOModal";
import ViewMaterialModal from "../../components/admin/inventory/ViewMaterialModal";
import ViewSupplierModal from "../../components/admin/inventory/ViewSupplierModal";
import MaterialTransactionsModal from "../../components/admin/inventory/MaterialTransactionsModal";
import PriceHistoryModal from "../../components/admin/inventory/PriceHistoryModal";

// Newly added Admin Material v1.0 components
import BulkMaterialUploadModal from "../../components/admin/inventory/BulkMaterialUploadModal";
import MaterialThresholdConfigModal from "../../components/admin/inventory/MaterialThresholdConfigModal";
import DailyStockTable from "../../components/admin/inventory/DailyStockTable";
import CreateDailyStockModal from "../../components/admin/inventory/CreateDailyStockModal";
import BulkDailyStockUploadModal from "../../components/admin/inventory/BulkDailyStockUploadModal";
import CreateInwardModal from "../../components/admin/inventory/CreateInwardModal";
import ViewInwardModal from "../../components/admin/inventory/ViewInwardModal";
import CreateOutwardModal from "../../components/admin/inventory/CreateOutwardModal";
import BulkOutwardModal from "../../components/admin/inventory/BulkOutwardModal";
import ReturnMaterialModal from "../../components/admin/inventory/ReturnMaterialModal";
import StockLedgerTable from "../../components/admin/inventory/StockLedgerTable";
import AdminOTPCancellationModal from "../../components/admin/inventory/AdminOTPCancellationModal";
import VerifyOTPCancellationModal, { type VerifyOTPTargetContext } from "../../components/admin/inventory/VerifyOTPCancellationModal";
import AdminMaterialReportsModal, { type AdminReportKey } from "../../components/admin/inventory/AdminMaterialReportsModal";
import AdminQRCodeModal from "../../components/admin/inventory/AdminQRCodeModal";
import AdminUsageReverseModal from "../../components/admin/inventory/AdminUsageReverseModal";
import AdminProcurementAIModal from "../../components/admin/inventory/AdminProcurementAIModal";

interface Project {
  id: number;
  name: string;
}

type AdminTab =
  | "overview"
  | "inventory"
  | "daily_stock"
  | "pos"
  | "inward"
  | "outward"
  | "ledger"
  | "transfers"
  | "suppliers"
  | "transactions"
  | "logs"
  | "reports";

const VALID_ADMIN_TABS: AdminTab[] = [
  "overview",
  "inventory",
  "daily_stock",
  "pos",
  "inward",
  "outward",
  "ledger",
  "transfers",
  "suppliers",
  "transactions",
  "logs",
  "reports",
];

const InventoryPage = () => {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { assignedProjects, selectedProjectId } = useProject();
  const perms = useInventoryPermissions();

  const roleLabel =
    user?.role === "ProjectManager"
      ? "Project Manager"
      : user?.role === "SiteEngineer"
      ? "Site Engineer"
      : user?.role === "SuperAdmin"
      ? "Super Admin"
      : "Admin";
  const actorName = user?.name || roleLabel;

  const isMaster =
    location.pathname.includes("/master") ||
    location.pathname === "/admin/inventory";
  const queryTab = searchParams.get("tab") as AdminTab | null;
  const routeDefaultTab: AdminTab =
    queryTab && VALID_ADMIN_TABS.includes(queryTab)
      ? queryTab
      : isMaster
      ? "inventory"
      : location.pathname.includes("/receipt")
      ? "inward"
      : location.pathname.includes("/consumption")
      ? "outward"
      : "overview";

  const [inventory, setInventory] = useState<Material[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [inwards, setInwards] = useState<InwardReceipt[]>([]);
  const [outwards, setOutwards] = useState<OutwardIssue[]>([]);
  const [dailyStocks, setDailyStocks] = useState<DailyStockRecord[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<StockLedgerEntry[]>([]);
  const [otpRequests, setOtpRequests] = useState<OTPCancellationRequest[]>([]);
  const [pendingQueue, setPendingQueue] = useState<OTPCancellationRequest[]>([]);
  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [masterMaterials, setMasterMaterials] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>(routeDefaultTab);
  const [searchTerm, setSearchTerm] = useState("");
  const [valuationMethod, setValuationMethod] = useState<ValuationMethod>(() => materialService.getValuationMethod());
  const [maskPrices, setMaskPrices] = useState(false);

  const [isSupplierModalOpen, setSupplierModalOpen] = useState(false);
  const [isViewSupplierModalOpen, setViewSupplierModalOpen] = useState(false);
  const [selectedViewSupplier, setSelectedViewSupplier] = useState<any>(null);
  const [selectedTransfer, setSelectedTransfer] = useState<Transfer | null>(null);
  const [supplierApiErrors, setSupplierApiErrors] = useState<Record<string, string>>({});
  const [supplierPage, setSupplierPage] = useState(0);
  const [logsPage, setLogsPage] = useState(0);
  const [transactionsPage, setTransactionsPage] = useState(0);
  const [materialPage, setMaterialPage] = useState(0);
  const [dailyStockPage, setDailyStockPage] = useState(0);
  const [poPage, setPoPage] = useState(0);
  const [inwardPage, setInwardPage] = useState(0);
  const [outwardPage, setOutwardPage] = useState(0);
  const [ledgerPage, setLedgerPage] = useState(0);
  const [ledgerViewMode, setLedgerViewMode] = useState<"chronological" | "consolidated">("chronological");
  const [ledgerConsolidatedCount, setLedgerConsolidatedCount] = useState(0);
  const [transferPage, setTransferPage] = useState(0);
  const [selectedUpdateTransfer, setSelectedUpdateTransfer] = useState<Transfer | null>(null);
  const [isUpdateTransferModalOpen, setIsUpdateTransferModalOpen] = useState(false);
  const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("latest");
  const PAGE_SIZE = 10;

  const [isTransferModalOpen, setTransferModalOpen] = useState(false);
  const [isMaterialFormOpen, setMaterialFormOpen] = useState(false);
  const [materialApiErrors, setMaterialApiErrors] = useState<Record<string, string>>({});
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isCreatePOModalOpen, setIsCreatePOModalOpen] = useState(false);
  const [isBulkCreatePOModalOpen, setIsBulkCreatePOModalOpen] = useState(false);
  const [isViewMaterialModalOpen, setIsViewMaterialModalOpen] = useState(false);
  const [isTransactionsModalOpen, setIsTransactionsModalOpen] = useState(false);
  const [isPriceHistoryModalOpen, setIsPriceHistoryModalOpen] = useState(false);

  // New Modal States for v1.0 Admin Workflows
  const [isBulkMaterialOpen, setIsBulkMaterialOpen] = useState(false);
  const [thresholdMaterial, setThresholdMaterial] = useState<Material | null>(null);
  const [isCreateDailyStockOpen, setIsCreateDailyStockOpen] = useState(false);
  const [isBulkDailyStockOpen, setIsBulkDailyStockOpen] = useState(false);
  const [bulkDailyStep, setBulkDailyStep] = useState<"preview" | "commit">("preview");
  const [bulkDailyToken, setBulkDailyToken] = useState<string>("");
  const [dailyStatusFilter, setDailyStatusFilter] = useState<string>("all");
  const [isDownloadingDailyTpl, setIsDownloadingDailyTpl] = useState<boolean>(false);
  const [isCreateInwardOpen, setIsCreateInwardOpen] = useState(false);
  const [inwardTargetPO, setInwardTargetPO] = useState<PurchaseOrder | null>(null);
  const [viewingInward, setViewingInward] = useState<InwardReceipt | null>(null);
  const [viewingInwardQcMode, setViewingInwardQcMode] = useState(false);
  const [viewingOutward, setViewingOutward] = useState<OutwardIssue | null>(null);
  const [isCreateOutwardOpen, setIsCreateOutwardOpen] = useState(false);
  const [isBulkOutwardOpen, setIsBulkOutwardOpen] = useState(false);
  const [bulkOutwardStep, setBulkOutwardStep] = useState<"preview" | "commit">("preview");
  const [bulkOutwardToken, setBulkOutwardToken] = useState<string>("");
  const [outwardWorkOrderId, setOutwardWorkOrderId] = useState<number | "all">("all");
  const [outwardMaterialId, setOutwardMaterialId] = useState<number | "all">("all");
  const [outwardIssueType, setOutwardIssueType] = useState<string>("all");
  const [outwardWorkOrders, setOutwardWorkOrders] = useState<WorkOrder[]>([]);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [returnTargetOutward, setReturnTargetOutward] = useState<OutwardIssue | null>(null);
  const [isDownloadingOutwardTpl, setIsDownloadingOutwardTpl] = useState(false);
  const [isOutwardRefreshing, setIsOutwardRefreshing] = useState(false);
  const [isAdminReportsModalOpen, setIsAdminReportsModalOpen] = useState(false);
  const [initialAdminReport, setInitialAdminReport] = useState<AdminReportKey>("overall_stock");
  const [isProcurementAIModalOpen, setIsProcurementAIModalOpen] = useState(false);
  const [isVerifyOtpModalOpen, setIsVerifyOtpModalOpen] = useState(false);
  const [verifyOtpContext, setVerifyOtpContext] = useState<VerifyOTPTargetContext | null>(null);
  const [reverseUsageTarget, setReverseUsageTarget] = useState<InventoryLog | null>(null);
  const [transactionsRefreshTrigger, setTransactionsRefreshTrigger] = useState(0);
  const [qrModalConfig, setQrModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    subtitle?: string;
    fileName: string;
    qrBlob: Blob | null;
    isLoading: boolean;
    error: string | null;
  }>({
    isOpen: false,
    title: "",
    fileName: "qr-code.png",
    qrBlob: null,
    isLoading: false,
    error: null,
  });
  const [otpCancelConfig, setOtpCancelConfig] = useState<{
    isOpen: boolean;
    entityType: "PO" | "INWARD" | "OUTWARD" | "DAILY_STOCK";
    entityId: number;
    entityRef: string;
    projectId?: number;
    companyId?: number;
    hasLinkedInwards?: boolean;
    existingRequest?: OTPCancellationRequest | null;
  }>({
    isOpen: false,
    entityType: "PO",
    entityId: 0,
    entityRef: "",
  });

  const [purchaseActionConfig, setPurchaseActionConfig] = useState<{
    isOpen: boolean;
    type: "purchase" | "usage";
    material: any | null;
  }>({
    isOpen: false,
    type: "purchase",
    material: null,
  });

  const [selectedMaterial, setSelectedMaterial] = useState<any>(null);
  const [selectedSupplier, setSelectedSupplier] = useState<any>(null);
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);
  const [isEditPOModalOpen, setIsEditPOModalOpen] = useState(false);
  const [isViewPOModalOpen, setIsViewPOModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [projectList, setProjectList] = useState<Project[]>([]);
  const [projectMap, setProjectMap] = useState<Record<number, string>>({});
  const [itemToDelete, setItemToDelete] = useState<{
    id: any;
    type: "material" | "supplier" | "po";
  } | null>(null);

  const [logProjectId, setLogProjectId] = useState<number | "all">("all");
  const [logType, setLogType] = useState<string>("all");
  const [inventoryProjectId, setInventoryProjectId] = useState<number | "all">("all");
  const [dailyDateFilter, setDailyDateFilter] = useState<string>("");
  const [isLogsRefreshing, setIsLogsRefreshing] = useState(false);
  const [apiLowStockAlerts, setApiLowStockAlerts] = useState<any[]>([]);
  const [apiDailyVariance, setApiDailyVariance] = useState<any[]>([]);
  const [apiSupplierStock, setApiSupplierStock] = useState<any[]>([]);

  const handleOpenMaterialQR = async (m: Material) => {
    setQrModalConfig({
      isOpen: true,
      title: `Material QR: ${m.material_name}`,
      subtitle: `${m.material_code || `MAT-${m.id}`} • ${projectMap[m.project_id] || `Site #${m.project_id}`}`,
      fileName: `material_qr_${m.material_code || m.id}.png`,
      qrBlob: null,
      isLoading: true,
      error: null,
    });
    try {
      const blob = await materialService.getMaterialQR(m.id);
      setQrModalConfig((prev) => ({ ...prev, qrBlob: blob, isLoading: false }));
    } catch (err: any) {
      setQrModalConfig((prev) => ({
        ...prev,
        isLoading: false,
        error: err?.response?.data?.detail || err?.message || "Failed to load Material QR code.",
      }));
    }
  };

  const handleOpenSupplierQR = async (s: Supplier) => {
    setQrModalConfig({
      isOpen: true,
      title: `Supplier QR: ${s.name}`,
      subtitle: s.gst ? `GST: ${s.gst}` : s.phone || "Vendor QR Code",
      fileName: `supplier_qr_${s.id}.png`,
      qrBlob: null,
      isLoading: true,
      error: null,
    });
    try {
      const blob = await materialService.getSupplierQR(s.id);
      setQrModalConfig((prev) => ({ ...prev, qrBlob: blob, isLoading: false }));
    } catch (err: any) {
      setQrModalConfig((prev) => ({
        ...prev,
        isLoading: false,
        error: err?.response?.data?.detail || err?.message || "Failed to load Supplier QR code.",
      }));
    }
  };

  const extractListPayload = (raw: any): any[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    return raw.items || raw.data || raw.rows || raw.records || raw.alerts || raw.materials || [];
  };

  const fetchExtendedModules = async (
    projFilter?: number,
    woFilter?: number | "all",
    matFilter?: number | "all",
    issueTypeFilter?: string,
    dsrDateFilter?: string,
    dsrStatusFilter?: string
  ) => {
    const effectiveProjectId = projFilter && Number(projFilter) > 0 ? Number(projFilter) : undefined;
    const resolvedWo = woFilter !== undefined ? woFilter : outwardWorkOrderId;
    const resolvedMat = matFilter !== undefined ? matFilter : outwardMaterialId;
    const resolvedType = issueTypeFilter !== undefined ? issueTypeFilter : outwardIssueType;
    const resolvedDsrDate = dsrDateFilter !== undefined ? dsrDateFilter : dailyDateFilter;
    const resolvedDsrStatus = dsrStatusFilter !== undefined ? dsrStatusFilter : dailyStatusFilter;
    const effectiveWoId = resolvedWo === "all" ? undefined : Number(resolvedWo);
    const effectiveMatId = resolvedMat === "all" ? undefined : Number(resolvedMat);
    const effectiveType = resolvedType === "all" ? undefined : resolvedType;
    const effectiveDsrDate = resolvedDsrDate || undefined;
    const effectiveDsrStatus = resolvedDsrStatus === "all" ? undefined : resolvedDsrStatus;
    const [inwData, outData, dailyData, ledgData, otpData, activeQueueData, stockSumRes, lowAlertsRes, dailyVarRes, supStockRes, woList] = await Promise.all([
      materialService.listInwards(effectiveProjectId).catch(() => []),
      materialService.listOutwards(effectiveProjectId, effectiveMatId, effectiveType, effectiveWoId).catch(() => []),
      materialService.listDailyStocks(effectiveProjectId, effectiveDsrDate, effectiveDsrStatus).catch(() => []),
      effectiveProjectId
        ? materialService.getStockLedger(effectiveProjectId).catch(() => [])
        : projectList.length > 0
          ? Promise.all(projectList.map((p) => materialService.getStockLedger(p.id).catch(() => []))).then((res) => res.flat())
          : Promise.resolve([]),
      materialService.listCancellationRequests().catch(() => []),
      materialService.listCancellationRequests({ pending_only: true }).catch(() => []),
      materialService.getInventoryStockSummaryReport(effectiveProjectId ? { project_id: effectiveProjectId } : { project_id: "all" }).catch(() => null),
      materialService.getInventoryLowStockAlertsReport(effectiveProjectId ? { project_id: effectiveProjectId } : { project_id: "all" }).catch(() => null),
      materialService.getInventoryDailyStockVarianceReport(effectiveProjectId ? { project_id: effectiveProjectId } : { project_id: "all" }).catch(() => null),
      materialService.getInventorySupplierStockReport(effectiveProjectId ? { project_id: effectiveProjectId } : { project_id: "all" }).catch(() => null),
      workOrderService.getWorkOrders(effectiveProjectId ? { project_id: effectiveProjectId } : {}).catch(() => []),
    ]);
    setOutwardWorkOrders(Array.isArray(woList) ? woList : []);
    const movRegRes: any = null;
    setInwards(inwData);
    setOutwards(outData);
    setDailyStocks(dailyData);

    const apiMovRows = extractListPayload(movRegRes);
    if (ledgData.length === 0 && apiMovRows.length > 0) {
      setLedgerEntries(
        apiMovRows.map((r: any, idx: number) => ({
          id: r.id || Date.now() + idx,
          created_at: r.created_at || r.date || new Date().toISOString(),
          project_id: Number(r.project_id || projFilter || 0),
          material_id: Number(r.material_id || 0),
          material_name: r.material_name || r.material?.name || "Material",
          material_code: r.material_code,
          unit: r.unit || r.unit_name || "Units",
          tx_type: (r.tx_type || r.type || "INWARD").toUpperCase() as any,
          ref_no: r.ref_no || r.reference_no || `MOV-${r.id || idx + 1}`,
          in_qty: Number(r.in_qty ?? (r.type === "INWARD" ? r.quantity : 0) ?? 0),
          out_qty: Number(r.out_qty ?? (r.type === "OUTWARD" ? r.quantity : 0) ?? 0),
          running_balance: Number(r.running_balance ?? r.balance ?? 0),
          rate: Number(r.rate ?? 0),
          value: Number(r.value ?? r.total_value ?? 0),
          user_name: r.user_name || r.created_by || actorName,
          notes: r.notes || "",
        }))
      );
    } else {
      setLedgerEntries(ledgData);
    }

    setOtpRequests(otpData);
    setPendingQueue(activeQueueData);
    setApiLowStockAlerts(extractListPayload(lowAlertsRes));
    setApiDailyVariance(extractListPayload(dailyVarRes));
    setApiSupplierStock(extractListPayload(supStockRes));

    if (stockSumRes && typeof stockSumRes === "object") {
      const sObj = (stockSumRes as any).summary || stockSumRes;
      if (sObj.total_stock_value !== undefined || sObj.total_materials !== undefined) {
        setSummary((prev: any) => ({
          ...(prev || {}),
          ...sObj,
        }));
      }
    }
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [invData, supData, transferData, logsData, allMaterials, projectsResponse] = await Promise.all([
        materialService.listMaterials().catch(() => []),
        materialService.getSuppliers().catch(() => []),
        materialService.listTransfers().catch(() => []),
        materialService.getLogs(inventoryProjectId !== "all" ? { project_id: Number(inventoryProjectId) } : {}).catch(() => []),
        masterService.getEntities("materials").catch(() => []),
        projectService.getProjects(100).catch(() => []),
      ]);

      setInventory(invData);
      setMasterMaterials(allMaterials);
      setSuppliers(supData);
      const transferItems = Array.isArray(transferData) ? transferData : (transferData?.data || []);
      setTransfers(transferItems);
      setLogs(Array.isArray(logsData) ? logsData : []);

      const fetchedProjects = Array.isArray(projectsResponse) ? projectsResponse : (projectsResponse.items || projectsResponse.data || []);
      const projects = fetchedProjects.length > 0 ? fetchedProjects : (assignedProjects || []);
      setProjectList(projects);
      const map: Record<number, string> = {};
      projects.forEach((p: any) => {
        map[p.id] = p.name || p.project_name;
      });
      setProjectMap(map);
    } catch (error) {
      console.error("Failed to fetch inventory data:", error);
      toast.error("Failed to sync inventory data.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    const qTab = searchParams.get("tab") as AdminTab | null;
    const qSearch = searchParams.get("search");
    const qMaterialId = searchParams.get("materialId");
    if (qTab && VALID_ADMIN_TABS.includes(qTab)) {
      setActiveTab(qTab);
    } else if (isMaster) {
      setActiveTab("inventory");
    } else if (location.pathname.includes("/receipt")) {
      setActiveTab("inward");
    } else if (location.pathname.includes("/consumption")) {
      setActiveTab("outward");
    } else {
      setActiveTab("overview");
    }
    if (qSearch !== null) {
      setSearchTerm(qSearch);
      setMaterialPage(0);
    }
    if ((qTab === "inventory" || qMaterialId) && (qSearch || qMaterialId)) {
      // Ensure cross-site alert targets aren't hidden by a single-project filter
      setInventoryProjectId("all");
    }
  }, [isMaster, location.pathname, searchParams]);

  useEffect(() => {
    const qMaterialId = searchParams.get("materialId");
    if (!qMaterialId || inventory.length === 0) return;
    const matchedMat = inventory.find(
      (m) => Number(m.id) === Number(qMaterialId) || Number(m.material_master_id) === Number(qMaterialId)
    );
    if (matchedMat) {
      if (!searchParams.get("search") && matchedMat.material_name) {
        setSearchTerm(matchedMat.material_name);
      }
      setMaterialPage(0);
    }
  }, [inventory, searchParams]);

  useEffect(() => {
    if (!perms.canViewPrices) {
      setMaskPrices(true);
    }
  }, [perms.canViewPrices]);

  useEffect(() => {
    setLogProjectId(inventoryProjectId);
    const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
    fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter);
    if (inventoryProjectId === "all") {
      materialService.getMaterialSummary().then((sum) => setSummary(sum)).catch(() => setSummary(null));
      return;
    }
    materialService
      .getMaterialSummary(inventoryProjectId)
      .then((sum) => setSummary(sum))
      .catch(() => setSummary(null));
  }, [inventoryProjectId, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter, projectList.length]);

  useEffect(() => {
    let isMounted = true;
    if (projectList.length === 0) return;

    const extPOs = materialService.getExtendedPOs();

    if (inventoryProjectId !== "all") {
      materialService
        .listPurchaseOrders(inventoryProjectId as number, 0, 500)
        .then((res) => {
          if (!isMounted) return;
          const backendList = Array.isArray(res) ? res : [];
          const merged = [
            ...extPOs.filter((ep) => Number(ep.project_id) === Number(inventoryProjectId)),
            ...backendList.filter((bp) => !extPOs.some((ep) => ep.id === bp.id)),
          ];
          setPos(merged);
        })
        .catch(() => {
          if (isMounted) setPos(extPOs.filter((ep) => Number(ep.project_id) === Number(inventoryProjectId)));
        });
    } else {
      materialService.listPurchaseOrders(undefined, 0, 500)
        .then((results) => {
          if (!isMounted) return;
          const allPOs = Array.isArray(results) ? results : [];
          const merged = [...extPOs, ...allPOs.filter((bp) => !extPOs.some((ep) => ep.id === bp.id))];
          merged.sort((a, b) => (b.id || 0) - (a.id || 0));
          setPos(merged);
        })
        .catch(() => {
          if (isMounted) setPos(extPOs);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [inventoryProjectId, projectList]);

  // Filters & Derived Sets
  const filteredInventory = inventory.filter((i) => {
    const q = searchTerm.trim().toLowerCase();
    const qMaterialId = searchParams.get("materialId");
    return (
      (inventoryProjectId === "all" || Number(i.project_id) === Number(inventoryProjectId)) &&
      ((!q && (!qMaterialId || Number(i.id) === Number(qMaterialId) || Number(i.material_master_id) === Number(qMaterialId))) ||
        (Boolean(q) && (
          (i.material_name || "").toLowerCase().includes(q) ||
          (i.material_code || "").toLowerCase().includes(q) ||
          (i.category || "").toLowerCase().includes(q) ||
          (i.supplier_name || "").toLowerCase().includes(q) ||
          (projectMap[i.project_id] || "").toLowerCase().includes(q)
        )))
    );
  });

  const projectLinkedSupplierIds = useMemo(() => {
    if (inventoryProjectId === "all") return null;
    const pid = Number(inventoryProjectId);
    const ids = new Set<number>();
    inventory.forEach((m) => {
      if (Number(m.project_id) === pid && m.supplier_id) ids.add(Number(m.supplier_id));
    });
    pos.forEach((p) => {
      if (Number(p.project_id) === pid && p.supplier_id) ids.add(Number(p.supplier_id));
    });
    inwards.forEach((r) => {
      if (Number(r.receiving_project_id) === pid && r.supplier_id) ids.add(Number(r.supplier_id));
    });
    return ids;
  }, [inventoryProjectId, inventory, pos, inwards]);

  const filteredSuppliers = suppliers.filter((s: any) => {
    const sId = Number(s.id ?? s.supplier_id ?? 0);
    const matchesProject =
      inventoryProjectId === "all" ||
      Number(s.project_id || 0) === Number(inventoryProjectId) ||
      Boolean(projectLinkedSupplierIds?.has(sId));
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (s.name || "").toLowerCase().includes(q) ||
      (s.contactPerson || "").toLowerCase().includes(q) ||
      (s.contact || "").toLowerCase().includes(q) ||
      (s.gst || "").toLowerCase().includes(q) ||
      (s.address || "").toLowerCase().includes(q);
    return matchesProject && matchesSearch;
  });

  const sortedInventory = useMemo(() => {
    return [...filteredInventory].sort((a, b) => (sortOrder === "latest" ? b.id - a.id : a.id - b.id));
  }, [filteredInventory, sortOrder]);

  const sortedSuppliers = useMemo(() => {
    return [...filteredSuppliers].sort((a, b) => (sortOrder === "latest" ? b.id - a.id : a.id - b.id));
  }, [filteredSuppliers, sortOrder]);

  const supplierMap = useMemo(() => {
    const map: Record<number, string> = {};
    suppliers.forEach((s: any) => {
      const sId = s.id ?? s.supplier_id;
      if (sId) {
        map[sId] = s.name || s.supplier_name || s.contactPerson || "—";
      }
    });
    return map;
  }, [suppliers]);

  const materialMap = useMemo(() => {
    const map: Record<number, string> = {};
    masterMaterials.forEach((mm: any) => {
      const mid = Number(mm?.id);
      const name = mm?.title || mm?.name || mm?.material_name;
      if (mid > 0 && name) map[mid] = name;
    });
    inventory.forEach((m) => {
      if (m.id && m.material_name) map[Number(m.id)] = m.material_name;
    });
    return map;
  }, [inventory, masterMaterials]);

  const filteredApiSupplierStock = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return apiSupplierStock.filter((row: any) => {
      const rowPid = Number(row.project_id ?? row.site_id ?? 0);
      const matchesProj =
        inventoryProjectId === "all" || !rowPid || rowPid === Number(inventoryProjectId);
      const sName = String(
        row.supplier_name || row.vendor_name || supplierMap[Number(row.supplier_id || 0)] || ""
      ).toLowerCase();
      const mName = String(row.material_name || "").toLowerCase();
      const mCode = String(row.material_code || "").toLowerCase();
      const matchesQ = !q || sName.includes(q) || mName.includes(q) || mCode.includes(q);
      return matchesProj && matchesQ;
    });
  }, [apiSupplierStock, inventoryProjectId, searchTerm, supplierMap]);

  const sortedPOs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = pos.filter((p) => {
      const matchesSearch =
        !q ||
        (p.material_name || "").toLowerCase().includes(q) ||
        (p.po_number || "").toLowerCase().includes(q) ||
        (p.supplier_name || supplierMap[p.supplier_id] || "").toLowerCase().includes(q);
      const matchesProject =
        inventoryProjectId === "all" || Number(p.project_id) === Number(inventoryProjectId);
      return matchesSearch && matchesProject;
    });
    return [...filtered].sort((a, b) => (sortOrder === "latest" ? b.id - a.id : a.id - b.id));
  }, [pos, searchTerm, inventoryProjectId, sortOrder, supplierMap]);

  const sortedTransfers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = transfers.filter((t) => {
      const matchesSearch =
        !q ||
        (t.material?.name || "").toLowerCase().includes(q) ||
        (t.from_project?.name || "").toLowerCase().includes(q) ||
        (t.to_project?.name || "").toLowerCase().includes(q);
      const fromPid = Number(t.from_project?.id ?? (t as any).from_project_id ?? 0);
      const toPid = Number(t.to_project?.id ?? (t as any).to_project_id ?? 0);
      const matchesProject = inventoryProjectId === "all" || fromPid === Number(inventoryProjectId) || toPid === Number(inventoryProjectId);
      return matchesSearch && matchesProject;
    });
    return [...filtered].sort((a, b) => (sortOrder === "latest" ? b.id - a.id : a.id - b.id));
  }, [transfers, searchTerm, inventoryProjectId, sortOrder]);

  const sortedLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = !q
      ? logs
      : logs.filter((l) => {
          const matName =
            (l as any).material_name ||
            (l as any).material?.material_name ||
            (l as any).material?.name ||
            (l.material_id ? materialMap[Number(l.material_id)] : "") ||
            "";
          const projName = l.project_id ? projectMap[l.project_id] || "" : "";
          return (
            String(matName).toLowerCase().includes(q) ||
            String(projName).toLowerCase().includes(q) ||
            String(l.type || "").toLowerCase().includes(q) ||
            String(l.issue_type || "").toLowerCase().includes(q)
          );
        });
    return [...filtered].sort((a, b) => {
      const aTime = new Date(a.created_at || 0).getTime();
      const bTime = new Date(b.created_at || 0).getTime();
      return sortOrder === "latest" ? bTime - aTime : aTime - bTime;
    });
  }, [logs, sortOrder, searchTerm, materialMap, projectMap]);

  const filteredInwards = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return inwards
      .map((r) => ({
        ...r,
        items: (r.items || []).map((it) => {
          const matchedMat = inventory.find((m) => m.id === it.material_id);
          return {
            ...it,
            material_name:
              it.material_name && !it.material_name.startsWith("Material #")
                ? it.material_name
                : matchedMat?.material_name || it.material_name || `Material #${it.material_id}`,
            unit: it.unit || matchedMat?.unit_name || matchedMat?.unit,
          };
        }),
      }))
      .filter((r) => {
        const rPid = Number(r.receiving_project_id || (r as any).project_id || 0);
        const matchesProject = inventoryProjectId === "all" || rPid === Number(inventoryProjectId);
        const matchesSearch =
          !q ||
          (r.receipt_no || "").toLowerCase().includes(q) ||
          (r.challan_no || "").toLowerCase().includes(q) ||
          r.items.some((it) => (it.material_name || "").toLowerCase().includes(q));
        return matchesProject && matchesSearch;
      });
  }, [inwards, inventory, searchTerm, inventoryProjectId]);

  const filteredOutwards = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return outwards
      .map((o) => {
        const enrichedItems = (o.items || []).map((it) => {
          const matchedMat = inventory.find((m) => m.id === it.material_id);
          const rate = Number(it.rate || matchedMat?.purchase_rate || matchedMat?.avg_rate || 0);
          return {
            ...it,
            material_name:
              it.material_name && !it.material_name.startsWith("Material #")
                ? it.material_name
                : matchedMat?.material_name || it.material_name || `Material #${it.material_id}`,
            unit: it.unit || matchedMat?.unit_name || matchedMat?.unit,
            rate,
          };
        });
        const totalValue =
          Number(o.total_value || 0) > 0
            ? Number(o.total_value)
            : enrichedItems.reduce((s, it) => s + Number(it.issue_qty || 0) * Number(it.rate || 0), 0);
        return { ...o, items: enrichedItems, total_value: totalValue };
      })
      .filter((o) => {
        const matchProject = inventoryProjectId === "all" || Number(o.project_id) === Number(inventoryProjectId);
        const matchWo = outwardWorkOrderId === "all" || o.work_order_id === outwardWorkOrderId;
        const matchSearch =
          !q ||
          (o.issue_slip_no || "").toLowerCase().includes(q) ||
          (o.issued_to || "").toLowerCase().includes(q) ||
          (o.purpose || "").toLowerCase().includes(q) ||
          o.items.some((it) => (it.material_name || "").toLowerCase().includes(q));
        return matchProject && matchWo && matchSearch;
      });
  }, [outwards, inventory, searchTerm, outwardWorkOrderId, inventoryProjectId]);

  const filteredDailyStocks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const movementsByDate = new Map<string, { inward: number; outward: number }>();
    ledgerEntries.forEach((entry) => {
      const date = String(entry.created_at || "").slice(0, 10);
      if (!date || entry.tx_type === "ADJUSTMENT") return;
      const key = `${entry.project_id}:${entry.material_id}:${date}`;
      const movements = movementsByDate.get(key) || { inward: 0, outward: 0 };
      movements.inward += Math.max(0, Number(entry.in_qty) || 0);
      movements.outward += Math.max(0, Number(entry.out_qty) || 0);
      movementsByDate.set(key, movements);
    });

    return dailyStocks
      .map((d) => {
        const matchedMat = inventory.find((m) => m.id === d.material_id);
        const recordDate = String(d.date || d.reconciliation_date || "").slice(0, 10);
        const movements = movementsByDate.get(`${d.project_id}:${d.material_id}:${recordDate}`);
        const physCount = Number(d.physical_count ?? d.closing_stock ?? 0);
        const unitRate = Number(d.rate || matchedMat?.purchase_rate || matchedMat?.avg_rate || 0);
        return {
          ...d,
          inward_qty: Number(d.inward_qty) || movements?.inward || 0,
          outward_qty: Number(d.outward_qty) || movements?.outward || 0,
          material_name:
            d.material_name && !d.material_name.startsWith("Material #")
              ? d.material_name
              : matchedMat?.material_name || d.material_name || `Material #${d.material_id}`,
          material_code: d.material_code || matchedMat?.material_code,
          unit: d.unit || matchedMat?.unit_name || matchedMat?.unit,
          rate: unitRate,
          closing_value: Number(d.closing_value || physCount * unitRate),
        };
      })
      .filter((d) => {
        const matchesProject = inventoryProjectId === "all" || Number(d.project_id) === Number(inventoryProjectId);
        const recordDate = d.date || d.reconciliation_date || "";
        const matchesDate = !dailyDateFilter || recordDate === dailyDateFilter;
        const normalizeDsrStatus = (val: any) =>
          String(val || "").trim().toUpperCase().replace(/\s+/g, "_");
        const targetStatus = normalizeDsrStatus(dailyStatusFilter);
        const matchesStatus =
          dailyStatusFilter === "all" ||
          normalizeDsrStatus(d.status) === targetStatus ||
          normalizeDsrStatus(d.review_outcome) === targetStatus;
        const matchesSearch =
          !q ||
          (d.material_name || "").toLowerCase().includes(q) ||
          (d.reconciliation_number || "").toLowerCase().includes(q);
        return matchesProject && matchesDate && matchesStatus && matchesSearch;
      });
  }, [dailyStocks, inventory, ledgerEntries, dailyDateFilter, dailyStatusFilter, searchTerm, inventoryProjectId]);

  const filteredDailyVarianceCount = useMemo(() => {
    const tableVariance = filteredDailyStocks.filter(
      (d) => Math.abs(Number(d.variance ?? d.adjustment_qty ?? 0)) > 0
    ).length;
    if (dailyStocks.length > 0 || searchTerm || inventoryProjectId !== "all" || dailyDateFilter || dailyStatusFilter !== "all") {
      return tableVariance;
    }
    return apiDailyVariance.length;
  }, [filteredDailyStocks, dailyStocks.length, apiDailyVariance.length, searchTerm, inventoryProjectId, dailyDateFilter, dailyStatusFilter]);

  const filteredLedgerEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const entries = ledgerEntries.filter((l) => {
      const matchesProject = inventoryProjectId === "all" || Number(l.project_id) === Number(inventoryProjectId);
      if (!matchesProject) return false;
      if (!q) return true;
      const siteName = projectMap[l.project_id] || l.project_name || "";
      return (
        (l.material_name || "").toLowerCase().includes(q) ||
        (l.material_code || "").toLowerCase().includes(q) ||
        (l.ref_no || "").toLowerCase().includes(q) ||
        (l.tx_type || "").toLowerCase().includes(q) ||
        (l.user_name || "").toLowerCase().includes(q) ||
        (l.notes || "").toLowerCase().includes(q) ||
        siteName.toLowerCase().includes(q)
      );
    });
    return [...entries].sort((a, b) => {
      const diff = new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      return sortOrder === "latest" ? diff : -diff;
    });
  }, [ledgerEntries, inventoryProjectId, searchTerm, projectMap, sortOrder]);

  const filteredOtpRequests = useMemo(() => {
    if (inventoryProjectId === "all") return otpRequests;
    return otpRequests.filter((r) => !r.project_id || Number(r.project_id) === Number(inventoryProjectId));
  }, [otpRequests, inventoryProjectId]);

  const pendingPOApprovalsCount = useMemo(
    () => sortedPOs.filter((p) => p.status === "DRAFT" || p.status === "SUBMITTED" || p.status === "PENDING").length,
    [sortedPOs]
  );
  const activeQueue = useMemo(() => {
    return pendingQueue.length > 0
      ? pendingQueue
      : filteredOtpRequests.filter((r) => r.status === "PENDING_OTP" && !r.is_expired);
  }, [pendingQueue, filteredOtpRequests]);

  const pendingOtpCount = activeQueue.length;

  const refreshLogs = async () => {
    setIsLogsRefreshing(true);
    try {
      const params: any = {};
      if (logType !== "all") params.type = logType;
      let allLogs: any[] = [];
      if (logProjectId !== "all") {
        params.project_id = logProjectId;
        const [logsData, auditRes] = await Promise.all([
          materialService.getLogs(params).catch(() => []),
          materialService.getInventoryAuditTrailReport(params).catch(() => null),
        ]);
        const baseLogs = Array.isArray(logsData) ? logsData : [];
        const auditRows = extractListPayload(auditRes);
        allLogs = baseLogs.length > 0 ? baseLogs : auditRows;
      } else {
        const [results, auditRes] = await Promise.all([
          Promise.all(projectList.map((p) => materialService.getLogs({ ...params, project_id: p.id }).catch(() => []))),
          materialService.getInventoryAuditTrailReport(params).catch(() => null),
        ]);
        const flatLogs = results.flat().filter((l) => l);
        const auditRows = extractListPayload(auditRes);
        allLogs = flatLogs.length > 0 ? flatLogs : auditRows;
      }
      setLogs(allLogs);
      setLogsPage(0);
    } catch {
      toast.error("Failed to filter logs");
    } finally {
      setIsLogsRefreshing(false);
    }
  };

  useEffect(() => {
    if (activeTab === "logs") refreshLogs();
  }, [logProjectId, logType, activeTab, projectList.length]);

  useEffect(() => {
    let isMounted = true;
    if (activeTab === "transactions") {
      if (inventoryProjectId !== "all") {
        materialService
          .getProjectTransactions(inventoryProjectId as number)
          .then((res) => {
            if (isMounted) setTransactions(Array.isArray(res) ? res : []);
          })
          .catch(() => {
            if (isMounted) setTransactions([]);
          });
      } else {
        Promise.all(projectList.map((p) => materialService.getProjectTransactions(p.id).catch(() => [])))
          .then((results) => {
            if (!isMounted) return;
            const allTxns = results.flat().filter((t) => t);
            allTxns.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
            setTransactions(allTxns);
          })
          .catch(() => {
            if (isMounted) setTransactions([]);
          });
      }
    }
    return () => {
      isMounted = false;
    };
  }, [activeTab, inventoryProjectId, projectList]);

  // Handlers
  const handleSupplierSubmit = async (data: any) => {
    setSupplierApiErrors({});
    try {
      const payload = {
        supplier_name: data.supplier_name ?? data.name,
        contact_person: data.contact_person ?? data.contactPerson ?? null,
        phone_email:
          data.phone_email ??
          (data.phone || data.email ? `${data.phone || ""} ${data.email || ""}`.trim() : null),
        gst_number: data.gst_number ?? data.gst ?? null,
        address: data.address ?? null,
        material_master_ids: Array.isArray(data.material_master_ids) ? data.material_master_ids : [],
      };
      if (selectedSupplier) {
        const updated = await materialService.updateSupplier(selectedSupplier.id, payload);
        setSuppliers((prev) => prev.map((s) => (s.id === selectedSupplier.id ? { ...s, ...updated } : s)));
        toast.success("Supplier updated successfully!");
      } else {
        const newSupplier = await materialService.createSupplier(payload);
        setSuppliers((prev) => [newSupplier, ...prev]);
        setActiveTab("suppliers");
        setSupplierPage(0);
        setSearchTerm("");
        toast.success("Supplier added successfully!");
      }
      setSupplierModalOpen(false);
      setSelectedSupplier(null);
    } catch (error: any) {
      const detail = error?.response?.data?.detail;
      if (Array.isArray(detail)) {
        const fieldErrors: Record<string, string> = {};
        detail.forEach((err: any) => {
          const field = err?.loc?.[err.loc.length - 1];
          if (field === "gst_number") fieldErrors.gst_number = err.msg || "Invalid GST number format";
          else if (field) fieldErrors[field] = err.msg;
        });
        if (Object.keys(fieldErrors).length > 0) {
          setSupplierApiErrors(fieldErrors);
          return;
        }
      }
      toast.error(typeof detail === "string" ? detail : "Failed to save supplier");
    }
  };

  const handleCreatePOSubmit = async (data: any) => {
    try {
      const newPO = await materialService.createExtendedPurchaseOrder(data);
      const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
      const refreshedPOs = await materialService.listPurchaseOrders(projFilter, 0, 500);
      const extPOs = materialService.getExtendedPOs();
      const scopedExtPOs = projFilter
        ? extPOs.filter((po) => Number(po.project_id) === projFilter)
        : extPOs;
      setPos((prev) => {
        const byId = new Map<number, PurchaseOrder>();
        prev.forEach((po) => byId.set(po.id, po));
        [newPO, ...scopedExtPOs, ...refreshedPOs].forEach((po) => byId.set(po.id, po));
        return Array.from(byId.values()).sort((a, b) => (b.id || 0) - (a.id || 0));
      });
      setActiveTab("pos");
      setPoPage(0);
      setSortOrder("latest");
      setSearchTerm("");
      toast.success("Purchase Order created successfully!");
    } catch (error: any) {
      console.error("Failed to create PO:", error);
      const detail = error?.response?.data?.detail;
      const msg =
        typeof detail === "string"
          ? detail
          : Array.isArray(detail)
          ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(", ")
          : "Failed to create Purchase Order.";
      toast.error(msg);
      throw error;
    }
  };

  const handleBulkCreatePOSubmit = async (data: PurchaseOrderBulkCreatePayload) => {
    try {
      const result = await materialService.createBulkPurchaseOrders(data);
      const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
      const refreshedPOs = await materialService.listPurchaseOrders(projFilter, 0, 500);
      const extPOs = materialService.getExtendedPOs();
      const scopedExtPOs = projFilter
        ? extPOs.filter((po) => Number(po.project_id) === projFilter)
        : extPOs;
      setPos((prev) => {
        const byId = new Map<number, PurchaseOrder>();
        prev.forEach((po) => byId.set(po.id, po));
        [...(result.purchase_orders || []), ...scopedExtPOs, ...refreshedPOs].forEach((po) =>
          byId.set(po.id, po)
        );
        return Array.from(byId.values()).sort((a, b) => (b.id || 0) - (a.id || 0));
      });
      setActiveTab("pos");
      setPoPage(0);
      setSortOrder("latest");
      setSearchTerm("");
      const count = result.created_count || result.purchase_orders?.length || 0;
      toast.success(
        count > 0
          ? `Created ${count} atomic Purchase Order${count === 1 ? "" : "s"} across suppliers!`
          : "Bulk Purchase Orders created successfully!"
      );
      return result;
    } catch (error: any) {
      console.error("Failed to create Bulk POs:", error);
      const detail = error?.response?.data?.detail;
      const msg =
        typeof detail === "string"
          ? detail
          : Array.isArray(detail)
          ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(", ")
          : "Failed to create Bulk Purchase Orders.";
      toast.error(msg);
      throw error;
    }
  };

  const handleApprovePO = async (po: PurchaseOrder) => {
    try {
      const updated = await materialService.approvePurchaseOrder(po.id, actorName);
      setPos((prev) =>
        prev.map((p) => (p.id === po.id ? { ...p, ...(updated || {}), status: updated?.status || "APPROVED", approved_by: actorName } : p))
      );
      toast.success(`PO ${po.po_number || `#${po.id}`} approved!`);
    } catch (error: any) {
      const detail = error?.response?.data?.detail;
      toast.error(typeof detail === "string" ? detail : "Failed to approve Purchase Order.");
    }
  };

  const handleCreateInward = async (payload: CreateInwardPayload) => {
    const enrichedPayload: CreateInwardPayload = {
      ...payload,
      items: payload.items.map((it) => {
        const matchedMat = inventory.find((m) => m.id === it.material_id);
        return {
          ...it,
          material_master_id: Number(it.material_master_id || (matchedMat as any)?.material_master_id || it.material_id),
        };
      }),
    };
    const receipt = await materialService.createInwardReceipt(enrichedPayload, actorName);
    setInwards((prev) => [receipt, ...prev]);
    setActiveTab("inward");
    setInwardPage(0);
    setSearchTerm("");
    toast.success(`Inward GRN ${receipt.receipt_no} created (${receipt.status})!`);
    const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
    await Promise.all([
      fetchData(),
      fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter),
    ]);
  };

  const openReturnModal = (out: OutwardIssue | null = null) => {
    setReturnTargetOutward(out);
    setIsReturnModalOpen(true);
  };

  const handleReturnSubmit = async (payload: OutwardReturnPayload) => {
    const mrn = await materialService.createOutwardReturn(payload);
    setOutwards((prev) => [mrn, ...prev]);
    setActiveTab("outward");
    setOutwardPage(0);
    setSearchTerm("");
    toast.success("Material Return (MRN) recorded & stock restored!");
    await fetchData();
    const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
    await fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType);
  };

  const handleCreateOutward = async (payload: CreateOutwardPayload) => {
    const issue = await materialService.createOutwardIssue(payload, actorName);
    setOutwards((prev) => [issue, ...prev]);
    setActiveTab("outward");
    setOutwardPage(0);
    setSearchTerm("");
    toast.success(`Outward Issue ${issue.issue_slip_no} posted & stock updated!`);
    const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
    await Promise.all([
      fetchData(),
      fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter),
    ]);
  };

  const handleBulkMaterialImport = async (
    rows: BulkMaterialRow[],
    fileName: string,
    projectId: number,
    supplierId: number,
    importToken?: string | null
  ) => {
    const res = await materialService.bulkUploadMaterials(rows, fileName, projectId, supplierId, importToken);
    setActiveTab("inventory");
    setMaterialPage(0);
    setSortOrder("latest");
    setSearchTerm("");
    toast.success(`Bulk import complete (${res.logId}): ${res.created} added, ${res.updated} updated.`);
    await fetchData();
  };

  const handleConfigureThreshold = async (materialId: number, newThreshold: number) => {
    const updated = await materialService.configureThreshold(materialId, newThreshold);
    setInventory((prev) => prev.map((m) => (m.id === materialId ? { ...m, ...updated, minimum_stock_level: newThreshold } : m)));
    toast.success(`Minimum stock threshold updated to ${newThreshold}`);
  };

  const handleCreateOrUpdateMaterial = async (data: any) => {
    try {
      if (selectedMaterial) {
        const payload = {
          material_master_id: Number(data.material_master_id),
          supplier_id: Number(data.supplier_id || selectedMaterial.supplier_id),
          purchase_rate: Number(data.purchase_rate),
          minimum_stock_level: Number(data.minimum_stock_level),
          rate_type: data.rate_type,
        };
        const updatedMaterial = await materialService.updateMaterial(selectedMaterial.id, payload);
        setInventory((prev) => prev.map((m) => (m.id === selectedMaterial.id ? { ...m, ...updatedMaterial } : m)));
        toast.success("Material updated successfully!");
      } else {
        const supplier = suppliers.find((s: any) => s.name === data.supplier_name || s.supplier_name === data.supplier_name || s.contactPerson === data.supplier_name || s.phone === data.supplier_name);
        const payload = {
          project_id: Number(data.project_id || 1),
          material_master_id: Number(data.material_master_id),
          supplier_id: supplier?.id || 0,
          purchase_rate: Number(data.purchase_rate),
          rate_type: data.rate_type || "FIXED",
          quantity_purchased: Number(data.quantity_purchased),
          payment_given: Number(data.payment_given || 0),
          minimum_stock_level: Number(data.minimum_stock_level || 200),
        };
        const createdMaterial = await materialService.createMaterial(payload as any);
        const newMaterial: Material = {
          ...createdMaterial,
          supplier_name: data.supplier_name,
          alert_type: (createdMaterial as any).alert_type || "IN_STOCK",
        };
        setInventory((prev) => [newMaterial, ...prev]);
        setActiveTab("inventory");
        setMaterialPage(0);
        setSortOrder("latest");
        setSearchTerm("");
        toast.success("Material created successfully!");
      }
      setMaterialFormOpen(false);
      setMaterialApiErrors({});
    } catch (error: any) {
      const detail = error?.response?.data?.detail;
      const errMessage = typeof detail === "string" ? detail : error?.response?.data?.message;
      if (Array.isArray(detail)) {
        const fieldErrors: Record<string, string> = {};
        detail.forEach((err: any) => {
          const field = err?.loc?.[err.loc.length - 1];
          if (field) fieldErrors[field] = err.msg;
        });
        setMaterialApiErrors(fieldErrors);
        toast.error("Please fix the highlighted validation errors.");
      } else if (typeof errMessage === "string" && errMessage.trim()) {
        toast.error(errMessage);
        if (errMessage.toLowerCase().includes("already exists")) {
          setMaterialApiErrors({ duplicate: errMessage, material_master_id: errMessage, supplier_name: errMessage });
        }
      } else {
        toast.error("Failed to save material");
      }
    }
  };

  const handlePurchaseAction = async (data: any) => {
    try {
      const material = purchaseActionConfig.material;
      if (data.actionType === "usage") {
        if (!data.quantity || Number(data.quantity) <= 0) {
          toast.error("Please enter a valid quantity greater than 0");
          return;
        }
        const payload: any = {
          quantity: Number(data.quantity),
          project_id: Number(data.project_id || material.project_id),
          issue_type: data.issue_type || "SITE",
        };
        if (data.task_id && Number(data.task_id) > 0) payload.task_id = Number(data.task_id);
        if (data.boq_item_id && Number(data.boq_item_id) > 0) payload.boq_item_id = Number(data.boq_item_id);
        const updatedMaterial = await materialService.recordUsage(material.id, payload);
        setInventory((prev) => [{ ...material, ...updatedMaterial }, ...prev.filter((m) => m.id !== material.id)]);
        toast.success("Usage logged successfully!");
      } else {
        const payload: any = {
          quantity: Number(data.quantity),
          rate: Number(data.rate) || material.purchase_rate || 0,
          amount_paid: Number(data.amount_paid) || 0,
          project_id: Number(data.project_id || material.project_id),
          issue_type: data.issue_type || "PURCHASE",
        };
        if (data.boq_item_id && Number(data.boq_item_id) > 0) payload.boq_item_id = Number(data.boq_item_id);
        const updatedMaterial = await materialService.recordPurchase(material.id, payload);
        setInventory((prev) => prev.map((m) => (m.id === material.id ? { ...m, ...updatedMaterial } : m)));
        toast.success("Purchase added successfully!");
      }

      setPurchaseActionConfig({ isOpen: false, type: "purchase", material: null });
      if (data.actionType === "usage") {
        const projectId = Number(data.project_id || purchaseActionConfig.material?.project_id || 0);
        materialService
          .getInventoryLowStockAlertsReport(projectId ? { project_id: projectId } : { project_id: "all" })
          .then((response) => setApiLowStockAlerts(extractListPayload(response)))
          .catch((error) => console.error("Failed to refresh low-stock alerts after usage:", error));
      }
    } catch (error: any) {
      const detail = error.response?.data?.detail || error.response?.data?.message;
      toast.error(typeof detail === "string" ? detail : "Failed to log action");
    }
  };

  const handleTransferSubmit = async (data: any) => {
    try {
      const materialId = Number(data.materialId || data.material_id);
      const fromProjectId = Number(data.fromProjectId || data.from_project_id);
      const toProjectId = Number(data.toProjectId || data.to_project_id);
      const quantity = Number(data.quantity);
      const material = inventory.find((i) => i.id === materialId);
      if (!material) {
        toast.error("Material not found in inventory");
        return;
      }
      setInventory((prev) =>
        prev.map((m) => (m.id === materialId ? { ...m, remaining_stock: m.remaining_stock - quantity } : m))
      );
      const newTransfer = await materialService.createTransfer({
        material_id: material.id,
        from_project_id: fromProjectId,
        to_project_id: toProjectId,
        quantity,
      });
      setTransfers((prev) => [newTransfer, ...prev]);
      setTransferModalOpen(false);
      setActiveTab("transfers");
      setTransferPage(0);
      setSearchTerm("");
      toast.success("Material transfer recorded!");
    } catch {
      toast.error("Failed to transfer material");
    }
  };

  const handleDeleteClick = (id: any, type: "material" | "supplier" | "po") => {
    setItemToDelete({ id, type });
    setIsDeleteModalOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return;
    try {
      if (itemToDelete.type === "material") {
        await materialService.deleteMaterial(itemToDelete.id);
        setInventory((prev) => prev.filter((m) => m.id !== itemToDelete.id));
        toast.success("Material deleted successfully!");
      } else if (itemToDelete.type === "po") {
        await materialService.deletePurchaseOrder(itemToDelete.id);
        setPos((prev) => prev.filter((p) => p.id !== itemToDelete.id));
        toast.success("Purchase Order deleted successfully!");
      } else {
        await materialService.deleteSupplier(itemToDelete.id);
        setSuppliers((prev) => prev.filter((s) => s.id !== itemToDelete.id));
        toast.success("Supplier deleted successfully!");
      }
      setIsDeleteModalOpen(false);
      setItemToDelete(null);
    } catch (error: any) {
      const detail = error?.response?.data?.detail;
      toast.error(typeof detail === "string" ? detail : "Failed to delete item");
    }
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: any }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "inventory", label: "Materials", icon: FileText },
    { id: "daily_stock", label: "Daily Stock", icon: CalendarDays },
    { id: "pos", label: "Purchase Orders", icon: ShoppingCart },
    { id: "inward", label: "Inward", icon: PackagePlus },
    { id: "outward", label: "Outward", icon: ArrowUpRight },
    { id: "ledger", label: "Stock Ledger", icon: BookOpen },
    { id: "transfers", label: "Transfers", icon: Truck },
    { id: "suppliers", label: "Suppliers", icon: Truck },
    { id: "reports", label: "Reports (12)", icon: BarChart3 },
    { id: "logs", label: "Audit Logs", icon: History },
  ];

  const activeStockAlerts = useMemo(() => {
    const localAlerts = inventory
      .filter((material) =>
        (inventoryProjectId === "all" || Number(material.project_id) === Number(inventoryProjectId)) &&
        Number(material.remaining_stock) <= Number(material.minimum_stock_level)
      )
      .map((material) => ({ ...material, material_id: material.id }));
    const localKeys = new Set(localAlerts.map((item) => `${item.project_id}:${item.material_id}`));
    const serverAlerts = apiLowStockAlerts.filter((alert: any) => {
      if (inventoryProjectId !== "all" && alert.project_id && Number(alert.project_id) !== Number(inventoryProjectId)) {
        return false;
      }
      const materialId = Number(alert.material_id || alert.id || 0);
      const materialName = String(alert.material_name || alert.name || "").trim().toLowerCase();
      const match = inventory.find((material) =>
        (Number(material.id) === materialId ||
          Number(material.material_master_id) === materialId ||
          (materialName && String(material.material_name || "").trim().toLowerCase() === materialName)) &&
        (!alert.project_id || Number(material.project_id) === Number(alert.project_id))
      );
      if (!match) return true;
      return Number(match.remaining_stock) <= Number(match.minimum_stock_level) &&
        !localKeys.has(`${match.project_id}:${match.id}`);
    });
    return [...localAlerts, ...serverAlerts];
  }, [inventory, apiLowStockAlerts, inventoryProjectId]);

  return (
    <>
      <Navbar
        title={isMaster ? "Material & Inventory Management" : "Material, PO & Inventory Control"}
        breadcrumb={[roleLabel, "Materials", isMaster ? "Master Data" : "Inventory Registry"]}
      />

      <PageTransition key={location.pathname} className="w-full min-w-0 px-3 pt-4 pb-28 sm:px-4 xl:px-6 xl:pt-6 bg-slate-50 min-h-screen font-inter">
        {isMaster ? (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8 mt-2">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-primary text-white flex items-center justify-center shadow-md shadow-primary/20 shrink-0 mt-0.5">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    Material Master
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-blue-100 text-blue-700 border border-blue-200">
                    Material Master
                  </span>
                </div>
                <p className="text-slate-600 text-sm font-medium mt-1">
                  Manage your materials, stock levels, and material records.
                </p>
              </div>
            </div>
            {perms.canCreateMaterial && (
              <button
                onClick={() => {
                  setSelectedMaterial(null);
                  setMaterialFormOpen(true);
                }}
                className="px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all"
              >
                Add Material
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Header & Top Bar Quick Controls */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {user?.role === "Admin" || user?.role === "SuperAdmin" ? "Admin Material & Stock Control" : "Material & Stock Control"}
                </h1>
                <p className="text-slate-500 text-sm font-medium mt-1">
                  Centralized Material Master, POs, Inward/Outward Ledger, Daily Stock & OTP Cancellation Approvals.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Valuation Selector & Price Masking */}
                <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-sm">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Valuation:</span>
                  <select
                    value={valuationMethod}
                    onChange={(e) => {
                      const m = e.target.value as ValuationMethod;
                      setValuationMethod(m);
                      materialService.setValuationMethod(m);
                    }}
                    className="text-xs font-black text-slate-800 bg-transparent outline-none cursor-pointer"
                  >
                    <option value="WAC">Weighted Avg (WAC)</option>
                    <option value="FIFO">FIFO</option>
                    <option value="LPR">Last Purchase (LPR)</option>
                  </select>
                  {perms.canViewPrices && (
                    <button
                      type="button"
                      onClick={() => setMaskPrices((p) => !p)}
                      className="p-1 text-slate-400 hover:text-primary rounded"
                      title={maskPrices ? "Unmask Prices" : "Mask Financial Prices"}
                    >
                      {maskPrices ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>

                {/* Pending Approvals Pill */}
                {(pendingPOApprovalsCount > 0 || pendingOtpCount > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (pendingOtpCount > 0) {
                        setVerifyOtpContext(null);
                        setIsVerifyOtpModalOpen(true);
                      } else {
                        setActiveTab("pos");
                      }
                    }}
                    className="px-3 py-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-amber-100"
                  >
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                    <span>{pendingPOApprovalsCount} POs • {pendingOtpCount} OTP Pending</span>
                  </button>
                )}

                {/* Quick Action Buttons */}
                {perms.canCreateMaterial && (
                  <button
                    onClick={() => {
                      setSelectedMaterial(null);
                      setMaterialFormOpen(true);
                    }}
                    className="px-3.5 py-2 bg-primary text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-blue-600 flex items-center gap-1.5"
                  >
                    <PlusCircle className="w-4 h-4" /> Add Material
                  </button>
                )}
                {perms.canBulkMaterial && (
                  <button
                    onClick={() => setIsBulkMaterialOpen(true)}
                    className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-100 flex items-center gap-1.5 shadow-sm"
                  >
                    <Upload className="w-4 h-4 text-primary" /> Bulk Upload
                  </button>
                )}
                {perms.canCreatePO && (
                  <>
                    <button
                      onClick={() => setIsCreatePOModalOpen(true)}
                      className="px-3.5 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/20 hover:bg-indigo-700 flex items-center gap-1.5"
                    >
                      <ShoppingCart className="w-4 h-4" /> PO
                    </button>
                    <button
                      onClick={() => setIsBulkCreatePOModalOpen(true)}
                      className="px-3.5 py-2 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-bold hover:bg-indigo-100 flex items-center gap-1.5 shadow-sm"
                      title="Create one atomic PO per supplier across multiple suppliers"
                    >
                      <Layers className="w-4 h-4" /> Bulk PO
                    </button>
                  </>
                )}
                {perms.canCreateInward && (
                  <button
                    onClick={() => {
                      setInwardTargetPO(null);
                      setIsCreateInwardOpen(true);
                    }}
                    className="px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 hover:bg-emerald-700 flex items-center gap-1.5"
                  >
                    <PackagePlus className="w-4 h-4" /> Inward
                  </button>
                )}
                {perms.canCreateOutward && (
                  <button
                    onClick={() => setIsCreateOutwardOpen(true)}
                    className="px-3.5 py-2 bg-amber-600 text-white rounded-xl text-xs font-bold shadow-md shadow-amber-600/20 hover:bg-amber-700 flex items-center gap-1.5"
                  >
                    <ArrowUpRight className="w-4 h-4" /> Outward
                  </button>
                )}
                <button
                  onClick={() => setIsProcurementAIModalOpen(true)}
                  className="px-3.5 py-2 bg-violet-600 text-white rounded-xl text-xs font-bold shadow-md shadow-violet-600/20 hover:bg-violet-700 flex items-center gap-1.5"
                  title="AI Material Recommendations & Weekly Procurement Report"
                >
                  <Sparkles className="w-4 h-4" /> AI Insights
                </button>
                <button
                  onClick={async () => {
                    const targetProjId =
                      inventoryProjectId !== "all"
                        ? Number(inventoryProjectId)
                        : Number(selectedProjectId || projectList[0]?.id || 0);
                    if (!targetProjId) {
                      setIsProcurementAIModalOpen(true);
                      toast("Select a project to download its Weekly Procurement PDF.", { icon: "📄" });
                      return;
                    }
                    const tid = toast.loading("Downloading Weekly Procurement PDF...");
                    try {
                      await materialService.downloadProcurementReportPdf(targetProjId);
                      toast.success("Weekly Procurement PDF downloaded!", { id: tid });
                    } catch (err: any) {
                      toast.error(err?.message || "Failed to download Procurement PDF.", { id: tid });
                    }
                  }}
                  className="px-3.5 py-2 bg-white border border-slate-200 text-slate-800 rounded-xl text-xs font-bold hover:bg-slate-100 flex items-center gap-1.5 shadow-sm"
                  title="Download Weekly Procurement Report PDF"
                >
                  <FileDown className="w-4 h-4 text-indigo-600" /> Procurement PDF
                </button>
                {(perms.canViewCancellationQueue || perms.canVerifyCancelOTP) && (
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyOtpContext(null);
                      setIsVerifyOtpModalOpen(true);
                    }}
                    className="px-3.5 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-600/20 hover:bg-rose-700 flex items-center gap-1.5"
                  >
                    <KeyRound className="w-4 h-4" /> Verify OTP{pendingOtpCount > 0 ? ` (${pendingOtpCount})` : ""}
                  </button>
                )}
                {perms.canViewReports && (
                  <button
                    onClick={() => {
                      setInitialAdminReport("overall_stock");
                      setIsAdminReportsModalOpen(true);
                    }}
                    className="px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 hover:bg-emerald-700 flex items-center gap-1.5 transition-all"
                  >
                    <BarChart3 className="w-4 h-4" /> Export Reports
                  </button>
                )}
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="bg-white border border-slate-200 rounded-2xl p-1.5 flex items-center flex-nowrap overflow-x-auto scrollbar-none gap-1 shadow-sm mb-6">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    if (tab.id === "reports") {
                      setIsAdminReportsModalOpen(true);
                      return;
                    }
                    setActiveTab(tab.id);
                    const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
                    if (tab.id === "overview" || tab.id === "inventory") {
                      Promise.all([
                        materialService.listMaterials().catch(() => null),
                        materialService.getMaterialSummary(projFilter).catch(() => null),
                        materialService
                          .getInventoryLowStockAlertsReport(projFilter ? { project_id: projFilter } : { project_id: "all" })
                          .catch(() => null),
                      ]).then(([matList, sumRes, alertRes]) => {
                        if (Array.isArray(matList)) setInventory(matList);
                        if (sumRes) setSummary(sumRes);
                        if (alertRes) setApiLowStockAlerts(extractListPayload(alertRes));
                      });
                    }
                    if (tab.id === "inward") {
                      Promise.all([
                        materialService.listInwards(projFilter).catch(() => []),
                        materialService.listPurchaseOrders(projFilter, 0, 500).catch(() => []),
                      ]).then(([inwList, poList]) => {
                        setInwards(Array.isArray(inwList) ? inwList : []);
                        if (Array.isArray(poList)) {
                          const extPOs = materialService.getExtendedPOs();
                          const scopedExt = projFilter
                            ? extPOs.filter((ep) => Number(ep.project_id) === Number(projFilter))
                            : extPOs;
                          const merged = [...scopedExt, ...poList.filter((bp) => !extPOs.some((ep) => ep.id === bp.id))];
                          merged.sort((a, b) => (b.id || 0) - (a.id || 0));
                          setPos(merged);
                        }
                      });
                    }
                    if (tab.id === "outward") {
                      const effectiveWoId = outwardWorkOrderId === "all" ? undefined : Number(outwardWorkOrderId);
                      const effectiveMatId = outwardMaterialId === "all" ? undefined : Number(outwardMaterialId);
                      const effectiveType = outwardIssueType === "all" ? undefined : outwardIssueType;
                      Promise.all([
                        materialService.listOutwards(projFilter, effectiveMatId, effectiveType, effectiveWoId).catch(() => []),
                        workOrderService.getWorkOrders(projFilter ? { project_id: projFilter } : {}).catch(() => []),
                      ]).then(([outList, woList]) => {
                        setOutwards(Array.isArray(outList) ? outList : []);
                        if (Array.isArray(woList)) setOutwardWorkOrders(woList);
                      });
                    }
                    if (tab.id === "pos") {
                      materialService
                        .listPurchaseOrders(projFilter, 0, 500)
                        .then((poList) => {
                          if (!Array.isArray(poList)) return;
                          const extPOs = materialService.getExtendedPOs();
                          const scopedExt = projFilter
                            ? extPOs.filter((ep) => Number(ep.project_id) === Number(projFilter))
                            : extPOs;
                          const merged = [...scopedExt, ...poList.filter((bp) => !extPOs.some((ep) => ep.id === bp.id))];
                          merged.sort((a, b) => (b.id || 0) - (a.id || 0));
                          setPos(merged);
                        })
                        .catch(() => {});
                    }
                    if (tab.id === "ledger") {
                      Promise.all([
                        projFilter
                          ? materialService.getStockLedger(projFilter).catch(() => [])
                          : projectList.length > 0
                            ? Promise.all(projectList.map((p) => materialService.getStockLedger(p.id).catch(() => []))).then((res) => res.flat())
                            : Promise.resolve([]),
                        materialService.listMaterials().catch(() => null),
                      ]).then(([ledgList, matList]) => {
                        setLedgerEntries(Array.isArray(ledgList) ? ledgList : []);
                        if (Array.isArray(matList)) setInventory(matList);
                      });
                    }
                    if (tab.id === "transfers") {
                      materialService
                        .listTransfers()
                        .then((transferData) => {
                          const transferItems = Array.isArray(transferData) ? transferData : (transferData as any)?.data || [];
                          setTransfers(transferItems);
                        })
                        .catch(() => {});
                    }
                    if (tab.id === "daily_stock") {
                      const dsrDate = dailyDateFilter || undefined;
                      const dsrStatus = dailyStatusFilter === "all" ? undefined : dailyStatusFilter;
                      Promise.all([
                        materialService.listDailyStocks(projFilter, dsrDate, dsrStatus).catch(() => []),
                        materialService
                          .getInventoryDailyStockVarianceReport(projFilter ? { project_id: projFilter } : { project_id: "all" })
                          .catch(() => null),
                      ]).then(([dsrList, varRes]) => {
                        setDailyStocks(dsrList);
                        setApiDailyVariance(extractListPayload(varRes));
                      });
                    }
                    if (tab.id === "suppliers") {
                      Promise.all([
                        materialService.getSuppliers().catch(() => []),
                        materialService
                          .getInventorySupplierStockReport(projFilter ? { project_id: projFilter } : { project_id: "all" })
                          .catch(() => null),
                      ]).then(([supList, supStockRes]) => {
                        if (Array.isArray(supList)) setSuppliers(supList);
                        setApiSupplierStock(extractListPayload(supStockRes));
                      });
                    }
                    if (tab.id === "inward" || tab.id === "outward" || tab.id === "pos" || tab.id === "daily_stock" || tab.id === "logs") {
                      Promise.all([
                        materialService.listCancellationRequests().catch(() => []),
                        materialService.listCancellationRequests({ pending_only: true }).catch(() => []),
                      ]).then(([allReqs, pendReqs]) => {
                        setOtpRequests(allReqs);
                        setPendingQueue(pendReqs);
                      });
                    }
                    setSupplierPage(0);
                    setLogsPage(0);
                    setMaterialPage(0);
                    setDailyStockPage(0);
                    setPoPage(0);
                    setInwardPage(0);
                    setOutwardPage(0);
                    setLedgerPage(0);
                    setTransferPage(0);
                    setTransactionsPage(0);
                  }}
                  className={`shrink-0 whitespace-nowrap flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                    activeTab === tab.id ? "bg-primary text-white shadow-md shadow-primary/20" : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <tab.icon size={14} />
                  {tab.label}
                </button>
              ))}
            </div>
          </>
        )}

        {/* Overview Alert Banner & Stats */}
        {!isMaster && activeTab === "overview" && (
          <div className="flex flex-col gap-6 mb-6">
            {activeStockAlerts.length > 0 && (
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-4 shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center shrink-0">
                  <span className="text-rose-500 font-bold text-xl">⚠️</span>
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-rose-900 text-sm">Minimum Stock Threshold Alerts</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setInitialAdminReport("low_stock_alerts");
                        setIsAdminReportsModalOpen(true);
                      }}
                      className="text-xs font-bold text-rose-700 underline hover:text-rose-900"
                    >
                      View Low Stock Alerts Report →
                    </button>
                  </div>
                  <p className="text-rose-700 text-xs mt-0.5 mb-2 font-medium">
                    Items below or equal to configured minimum threshold across sites (auto-clears upon inward replenishment):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {activeStockAlerts.map((lowItem: any, idx: number) => (
                      <button
                        key={lowItem.id || lowItem.material_id || idx}
                        onClick={() => {
                          const lowMaterialId = Number(lowItem.material_id || lowItem.id || 0);
                          const lowMaterialName = String(lowItem.material_name || lowItem.name || "").trim().toLowerCase();
                          const matchedMat = inventory.find((m) =>
                            (Number(m.id) === lowMaterialId ||
                              Number(m.material_master_id) === lowMaterialId ||
                              (lowMaterialName && String(m.material_name || "").trim().toLowerCase() === lowMaterialName)) &&
                            (!lowItem.project_id || Number(m.project_id) === Number(lowItem.project_id))
                          );
                          if (matchedMat) setThresholdMaterial(matchedMat);
                          else {
                            setInitialAdminReport("low_stock_alerts");
                            setIsAdminReportsModalOpen(true);
                          }
                        }}
                        className="bg-white border border-rose-200 text-rose-700 px-3 py-1 rounded-lg text-xs font-bold shadow-sm hover:bg-rose-100 transition-colors"
                      >
                        {lowItem.material_name || lowItem.name}{" "}
                        <span className="text-rose-500 font-semibold ml-1">
                          ({lowItem.remaining_stock ?? lowItem.current_stock ?? 0}/{lowItem.minimum_stock_level ?? lowItem.min_threshold ?? 0} @ {lowItem.project_name || projectMap[lowItem.project_id] || "Site"})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
              {(() => {
                const localProjectInventory = inventory.filter((i) => inventoryProjectId === "all" || i.project_id === inventoryProjectId);
                const localStockValuation = localProjectInventory.reduce(
                  (sum, m) => sum + computeMaterialValuation(m, inwards, valuationMethod).totalValue,
                  0
                );
                const localPendingPayments = localProjectInventory.reduce((sum, m) => sum + (Number((m as any).payment_pending) || 0), 0);

                return (
                  <>
                    <StatCard
                      title={`Stock Valuation (${valuationMethod})`}
                      value={formatValuationCurrency(summary?.total_stock_value || localStockValuation, maskPrices)}
                      sub={inventoryProjectId === "all" ? "Company-wide Consolidated" : projectMap[inventoryProjectId as number] || "Site Valuation"}
                      accent="text-emerald-600"
                    />
                    <StatCard
                      title="Active Catalog Items"
                      value={(summary?.total_materials || localProjectInventory.length).toLocaleString()}
                      sub="Unique site records"
                      accent="text-primary"
                    />
                    <StatCard
                      title="Pending Supplier Pay"
                      value={formatValuationCurrency(summary?.total_pending_payments || localPendingPayments, maskPrices)}
                      sub="Payables outstanding"
                      accent="text-rose-600"
                    />
                    <StatCard
                      title="PO / Inward / Outward"
                      value={`${sortedPOs.length} / ${filteredInwards.length} / ${filteredOutwards.length}`}
                      sub={inventoryProjectId === "all" ? "All projects transactions" : "Project transactions"}
                      accent="text-indigo-600"
                    />
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {/* Main Work Area Card */}
        <div className="w-full min-w-0 bg-white rounded-2xl shadow-sm border border-slate-100 overflow-visible min-h-[500px] flex flex-col">
          <div className="min-w-0 p-3 sm:p-4 border-b border-slate-100">
            {activeTab === "daily_stock" ? (
              <div className="flex flex-col gap-3">
                {/* Row 1: Balanced Full-Width Search & Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
                  <div className={`relative sm:col-span-2 ${isMaster ? "lg:col-span-6" : "lg:col-span-4"}`}>
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      placeholder="Search daily stock, material or DSR #..."
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setDailyStockPage(0);
                      }}
                      className="w-full h-[38px] pl-10 pr-4 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <SortDropdown value={sortOrder} onChange={setSortOrder} />
                  </div>
                  {!isMaster && (
                    <div className="lg:col-span-2">
                      <select
                        value={inventoryProjectId}
                        onChange={(e) => {
                          setInventoryProjectId(e.target.value === "all" ? "all" : Number(e.target.value));
                          setMaterialPage(0);
                          setPoPage(0);
                          setSupplierPage(0);
                          setTransferPage(0);
                          setLogsPage(0);
                          setDailyStockPage(0);
                          setTransactionsPage(0);
                        }}
                        className="w-full h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 cursor-pointer outline-none focus:border-primary"
                      >
                        <option value="all">All Projects (Company-Wide)</option>
                        {projectList.map((p) => (
                          <option key={p.id} value={p.id}>{p.name || (p as any).project_name || `Project #${p.id}`}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="lg:col-span-2">
                    <input
                      type="date"
                      value={dailyDateFilter}
                      onChange={(e) => {
                        setDailyDateFilter(e.target.value);
                        setDailyStockPage(0);
                      }}
                      aria-label="Filter by reconciliation date"
                      className="w-full h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-primary"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <select
                      value={dailyStatusFilter}
                      onChange={(e) => {
                        setDailyStatusFilter(e.target.value);
                        setDailyStockPage(0);
                      }}
                      aria-label="Filter by reconciliation status"
                      className="w-full h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer outline-none focus:border-primary"
                    >
                      <option value="all">All Status</option>
                      <option value="RECORDED">Recorded</option>
                      <option value="MATCHED">Matched</option>
                      <option value="VARIANCE_FLAGGED">Variance Flagged</option>
                      <option value="UNDER_AUDIT">Under Audit</option>
                      <option value="RECOUNTED">Recounted</option>
                      <option value="REVIEWED">Reviewed</option>
                      <option value="RECONCILED">Reconciled</option>
                      <option value="ADJUSTED">Adjusted</option>
                      <option value="REJECTED">Rejected</option>
                      <option value="CANCELLED">Cancelled</option>
                      {Array.from(
                        new Set(
                          dailyStocks
                            .map((d) => String(d.status || "").trim().toUpperCase().replace(/\s+/g, "_"))
                            .filter(
                              (st) =>
                                st &&
                                ![
                                  "RECORDED",
                                  "MATCHED",
                                  "VARIANCE_FLAGGED",
                                  "UNDER_AUDIT",
                                  "RECOUNTED",
                                  "REVIEWED",
                                  "RECONCILED",
                                  "ADJUSTED",
                                  "REJECTED",
                                  "CANCELLED",
                                ].includes(st)
                            )
                        )
                      ).map((extraSt) => (
                        <option key={extraSt} value={extraSt}>
                          {extraSt.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Row 2: Organized Daily Stock Actions Bar */}
                {!isMaster && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
                          await fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter);
                          toast.success("Daily stock list refreshed.");
                        }}
                        className="h-[36px] px-3.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 flex items-center justify-center gap-1.5 transition-colors"
                        title="GET /api/v1/daily-stock/list"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Refresh List
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInitialAdminReport("daily_stock_variance");
                          setIsAdminReportsModalOpen(true);
                        }}
                        className="h-[36px] px-3.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold hover:bg-amber-100 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <BarChart3 className="w-3.5 h-3.5" /> Stock Variance{filteredDailyVarianceCount > 0 ? ` (${filteredDailyVarianceCount})` : ""}
                      </button>
                      {(dailyDateFilter || dailyStatusFilter !== "all" || searchTerm) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchTerm("");
                            setDailyDateFilter("");
                            setDailyStatusFilter("all");
                            setDailyStockPage(0);
                          }}
                          className="h-[36px] px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Reset
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isDownloadingDailyTpl}
                        onClick={async () => {
                          setIsDownloadingDailyTpl(true);
                          try {
                            await materialService.downloadDailyStockTemplate(projectList, inventory, masterMaterials);
                            toast.success("Downloaded daily stock template.");
                          } catch (err: any) {
                            toast.error(err?.message || "Failed to download template.");
                          } finally {
                            setIsDownloadingDailyTpl(false);
                          }
                        }}
                        className="h-[36px] px-3.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
                        title="Download User-Friendly Excel Template"
                      >
                        <Download className="w-3.5 h-3.5" /> Bulk Upload Template
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBulkDailyStep("preview");
                          setIsBulkDailyStockOpen(true);
                        }}
                        className="h-[36px] px-3.5 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-xl text-xs font-bold hover:bg-indigo-100 flex items-center justify-center gap-1.5 transition-colors"
                        title="POST /api/v1/daily-stock/bulk-upload/preview"
                      >
                        <Upload className="w-3.5 h-3.5" /> Preview Bulk Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsCreateDailyStockOpen(true)}
                        className="h-[36px] px-4 bg-primary text-white rounded-xl text-xs font-bold hover:bg-blue-600 flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                        title="POST /api/v1/daily-stock/record"
                      >
                        <PlusCircle className="w-3.5 h-3.5" /> Record Daily Stock
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : activeTab === "outward" ? (
              <div className="flex flex-col gap-3">
                {/* Row 1: Outward Search & Primary Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
                  <div className={`relative sm:col-span-2 ${isMaster ? "lg:col-span-6" : "lg:col-span-4"}`}>
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      placeholder="Search outward..."
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setOutwardPage(0);
                      }}
                      className="w-full h-[38px] pl-10 pr-4 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <SortDropdown value={sortOrder} onChange={setSortOrder} />
                  </div>
                  {!isMaster && (
                    <>
                      <div className="lg:col-span-2">
                        <select
                          value={inventoryProjectId}
                          onChange={(e) => {
                            setInventoryProjectId(e.target.value === "all" ? "all" : Number(e.target.value));
                            setMaterialPage(0);
                            setPoPage(0);
                            setSupplierPage(0);
                            setTransferPage(0);
                            setLogsPage(0);
                            setDailyStockPage(0);
                            setInwardPage(0);
                            setOutwardPage(0);
                            setLedgerPage(0);
                            setTransactionsPage(0);
                          }}
                          className="w-full h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 cursor-pointer outline-none focus:border-primary"
                        >
                          <option value="all">All Projects (Company-Wide)</option>
                          {projectList.map((p) => (
                            <option key={p.id} value={p.id}>{p.name || (p as any).project_name || `Project #${p.id}`}</option>
                          ))}
                        </select>
                      </div>
                      <div className="lg:col-span-2">
                        <CustomSelect
                          value={outwardWorkOrderId}
                          onChange={(value) => {
                            setOutwardWorkOrderId(value === "all" ? "all" : Number(value));
                            setOutwardPage(0);
                          }}
                          options={[
                            { id: "all", label: "All Work Orders" },
                            ...outwardWorkOrders.map((wo) => ({
                              id: wo.id,
                              label: `${wo.work_order_number || `WO #${wo.id}`} — ${wo.work_description || `Contractor #${wo.contractor_id || "-"}`}`,
                            })),
                          ]}
                          searchable={outwardWorkOrders.length > 6}
                          maxHeight="max-h-40"
                          triggerClassName="!h-[38px] !px-3 !py-0 !bg-slate-50 !text-xs !font-bold !text-slate-700"
                        />
                      </div>
                      <div className="lg:col-span-2">
                        <select
                          value={outwardIssueType}
                          onChange={(e) => {
                            setOutwardIssueType(e.target.value);
                            setOutwardPage(0);
                          }}
                          className="w-full h-[38px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer outline-none focus:border-primary"
                        >
                          <option value="all">All Issue Types</option>
                          <option value="SITE_CONSUMPTION">SITE_CONSUMPTION</option>
                          <option value="DAMAGE">DAMAGE</option>
                          <option value="LOSS">LOSS</option>
                          <option value="VENDOR">VENDOR</option>
                          <option value="TRANSFER">TRANSFER</option>
                          <option value="ADJUSTMENT">ADJUSTMENT</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>

                {/* Row 2: Material Filter & Outward Bulk Actions */}
                {!isMaster && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={outwardMaterialId}
                        onChange={(e) => {
                          setOutwardMaterialId(e.target.value === "all" ? "all" : Number(e.target.value));
                          setOutwardPage(0);
                        }}
                        className="h-[36px] w-full sm:w-auto max-w-full px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer outline-none focus:border-primary min-w-0 sm:min-w-[160px]"
                      >
                        <option value="all">All Materials</option>
                        {inventory
                          .filter((m) => inventoryProjectId === "all" || m.project_id === inventoryProjectId)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.material_name}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        disabled={isOutwardRefreshing}
                        onClick={async () => {
                          setIsOutwardRefreshing(true);
                          try {
                            const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
                            await Promise.all([
                              fetchData(),
                              fetchExtendedModules(
                                projFilter,
                                outwardWorkOrderId,
                                outwardMaterialId,
                                outwardIssueType,
                                dailyDateFilter,
                                dailyStatusFilter
                              ),
                            ]);
                            setOutwardPage(0);
                            toast.success("Outward issue list refreshed.");
                          } catch {
                            toast.error("Failed to refresh outward issue list.");
                          } finally {
                            setIsOutwardRefreshing(false);
                          }
                        }}
                        className="h-[36px] px-3.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 disabled:opacity-60 flex items-center gap-1.5 transition-all"
                        title="GET /api/v1/outward/issue/list"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isOutwardRefreshing ? "animate-spin text-primary" : ""}`} /> Refresh List
                      </button>
                      {(searchTerm || outwardWorkOrderId !== "all" || outwardMaterialId !== "all" || outwardIssueType !== "all") && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchTerm("");
                            setOutwardWorkOrderId("all");
                            setOutwardMaterialId("all");
                            setOutwardIssueType("all");
                            setOutwardPage(0);
                          }}
                          className="h-[36px] px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Reset
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isDownloadingOutwardTpl}
                        onClick={async () => {
                          setIsDownloadingOutwardTpl(true);
                          try {
                            await materialService.downloadOutwardBulkTemplate();
                            toast.success("Downloaded outward bulk upload template.");
                          } catch (err: any) {
                            toast.error(err?.message || "Failed to download template.");
                          } finally {
                            setIsDownloadingOutwardTpl(false);
                          }
                        }}
                        className="h-[36px] px-3.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                        title="GET /api/v1/outward/bulk-upload/template"
                      >
                        <Download className="w-3.5 h-3.5" /> Bulk Upload Template
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBulkOutwardStep("preview");
                          setIsBulkOutwardOpen(true);
                        }}
                        className="h-[36px] px-3.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold hover:bg-amber-100 flex items-center gap-1.5 transition-colors"
                        title="POST /api/v1/outward/bulk-upload/preview"
                      >
                        <Upload className="w-3.5 h-3.5" /> Preview Bulk Outward
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
                  <div className="relative w-full min-w-0 sm:w-auto sm:flex-1 sm:min-w-[220px] max-w-sm">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      placeholder={`Search ${activeTab.replace(/_/g, " ")}...`}
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setMaterialPage(0);
                        setSupplierPage(0);
                        setLogsPage(0);
                        setDailyStockPage(0);
                        setPoPage(0);
                        setInwardPage(0);
                        setOutwardPage(0);
                        setLedgerPage(0);
                        setTransferPage(0);
                        setTransactionsPage(0);
                      }}
                      className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                  </div>
                  <SortDropdown value={sortOrder} onChange={setSortOrder} />

                  {!isMaster && (
                    <select
                      value={inventoryProjectId}
                      onChange={(e) => {
                        setInventoryProjectId(e.target.value === "all" ? "all" : Number(e.target.value));
                        setMaterialPage(0);
                        setPoPage(0);
                        setSupplierPage(0);
                        setTransferPage(0);
                        setLogsPage(0);
                        setDailyStockPage(0);
                        setInwardPage(0);
                        setOutwardPage(0);
                        setLedgerPage(0);
                        setTransactionsPage(0);
                      }}
                      className="w-full sm:w-auto max-w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <option value="all">All Projects (Company-Wide)</option>
                      {projectList.map((p) => (
                        <option key={p.id} value={p.id}>{p.name || (p as any).project_name || `Project #${p.id}`}</option>
                      ))}
                    </select>
                  )}

                  {activeTab === "logs" && (
                    <div className="flex items-center gap-2">
                      <select
                        value={logType}
                        onChange={(e) => setLogType(e.target.value)}
                        className="w-full sm:w-auto max-w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                      >
                        <option value="all">All Action Types</option>
                        <option value="PURCHASE">Purchase</option>
                        <option value="USAGE">Usage</option>
                        <option value="TRANSFER_IN">Transfer In</option>
                        <option value="TRANSFER_OUT">Transfer Out</option>
                        <option value="ADJUSTMENT">Adjustment</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Contextual Tab Actions */}
                {!isMaster && (
                  <div className="flex flex-wrap items-center gap-2">
                  {activeTab === "suppliers" && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setInitialAdminReport("supplier_stock");
                          setIsAdminReportsModalOpen(true);
                        }}
                        className="px-3.5 py-2 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-bold hover:bg-indigo-100 flex items-center gap-1.5"
                      >
                        <BarChart3 className="w-3.5 h-3.5" /> Supplier Stock{filteredApiSupplierStock.length > 0 ? ` (${filteredApiSupplierStock.length})` : ""}
                      </button>
                      <button
                        onClick={() => {
                          setSelectedSupplier(null);
                          setSupplierModalOpen(true);
                        }}
                        className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-bold hover:bg-blue-600"
                      >
                        + Add Supplier
                      </button>
                    </div>
                  )}
                  {activeTab === "transfers" && (
                    <button
                      onClick={() => setTransferModalOpen(true)}
                      className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-bold hover:bg-blue-600"
                    >
                      + Create Transfer
                    </button>
                  )}
                </div>
              )}
              </div>
            )}
          </div>

          <div className="min-w-0 min-h-[300px] flex-1 flex flex-col justify-between overflow-x-auto overflow-y-hidden rounded-b-2xl">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-24 gap-4">
                <div className="w-12 h-12 border-4 border-slate-100 border-t-primary rounded-full animate-spin" />
                <p className="text-sm font-bold text-slate-400">Synchronizing inventory & ledger data...</p>
              </div>
            ) : (
              <>
                {(activeTab === "inventory" || activeTab === "overview") && (() => {
                  const totalPages = Math.max(1, Math.ceil(sortedInventory.length / PAGE_SIZE));
                  const safePage = Math.min(materialPage, totalPages - 1);
                  const paged = sortedInventory.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
                  return (
                    <>
                      <InventoryTable
                        materials={paged}
                        projects={projectMap}
                        inwards={inwards}
                        valuationMethod={valuationMethod}
                        maskPrices={maskPrices}
                        onView={async (m) => {
                          setSelectedMaterial(m);
                          setIsViewMaterialModalOpen(true);
                          try {
                            const detailedMaterial = await materialService.getMaterial(Number(m.id));
                            setSelectedMaterial((current) =>
                              Number(current?.id) === Number(m.id)
                                ? { ...current, ...detailedMaterial }
                                : current
                            );
                          } catch (error: any) {
                            const detail = error?.response?.data?.detail;
                            toast.error(
                              typeof detail === "string" && detail.trim()
                                ? detail.trim()
                                : error?.message || "Failed to load material details."
                            );
                          }
                        }}
                        onConfigureThreshold={(m) => setThresholdMaterial(m)}
                        onDownloadQR={handleOpenMaterialQR}
                        onTransactions={(m) => {
                          setSelectedMaterial(m);
                          setIsTransactionsModalOpen(true);
                        }}
                        onPriceHistory={(m) => {
                          setSelectedMaterial(m);
                          setIsPriceHistoryModalOpen(true);
                        }}
                        onEdit={(m) => {
                          setSelectedMaterial(m);
                          setMaterialFormOpen(true);
                        }}
                        onPurchase={(m) => setPurchaseActionConfig({ isOpen: true, type: "purchase", material: m })}
                        onUsage={(m) => setPurchaseActionConfig({ isOpen: true, type: "usage", material: m })}
                        onDelete={(id) => handleDeleteClick(id, "material")}
                      />
                      <Pagination
                        currentPage={safePage}
                        totalItems={sortedInventory.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setMaterialPage}
                        label="Materials"
                      />
                    </>
                  );
                })()}

                {activeTab === "daily_stock" && (() => {
                  const totalPages = Math.max(1, Math.ceil(filteredDailyStocks.length / PAGE_SIZE));
                  const safePage = Math.min(dailyStockPage, totalPages - 1);
                  const paged = filteredDailyStocks.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
                  return (
                    <>
                      <DailyStockTable
                        records={paged.map((record) => ({
                          ...record,
                          material_name:
                            record.material_name && record.material_name !== "—"
                              ? record.material_name
                              : materialMap[record.material_id] || "—",
                        }))}
                        projectMap={projectMap}
                        materialMap={materialMap}
                        maskPrices={maskPrices}
                        onViewDetails={(dsrId) => materialService.getDailyStockById(dsrId)}
                        onReview={async (dsrId, payload) => {
                          await materialService.reviewDailyStock(dsrId, payload);
                          const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
                          await Promise.all([
                            fetchData(),
                            fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter),
                          ]);
                        }}
                        onRecount={async (dsrId, payload) => {
                          await materialService.recountDailyStock(dsrId, payload);
                          const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
                          await fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter);
                        }}
                        onCancelWithOTP={perms.canRequestCancelOTP ? (rec) => {
                          setOtpCancelConfig({
                            isOpen: true,
                            entityType: "DAILY_STOCK",
                            entityId: rec.id,
                            entityRef: rec.reconciliation_number || `DSR #${rec.id}`,
                            projectId: rec.project_id,
                            companyId: (rec as any).company_id || undefined,
                          });
                        } : undefined}
                        onVerifyOTP={perms.canVerifyCancelOTP ? (rec) => {
                          const matched = activeQueue.find(
                            (r) => r.entity_type === "DAILY_STOCK" && Number(r.entity_id) === Number(rec.id)
                          );
                          setVerifyOtpContext({
                            entityType: "DAILY_STOCK",
                            entityId: rec.id,
                            entityRef: rec.reconciliation_number || `DSR #${rec.id}`,
                            companyId: matched?.company_id || (rec as any).company_id || undefined,
                            requestId: matched?.request_id || matched?.id,
                          });
                          setIsVerifyOtpModalOpen(true);
                        } : undefined}
                      />
                      <Pagination
                        currentPage={safePage}
                        totalItems={filteredDailyStocks.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setDailyStockPage}
                        label="Records"
                      />
                    </>
                  );
                })()}

                {activeTab === "pos" && (() => {
                  const totalPages = Math.max(1, Math.ceil(sortedPOs.length / PAGE_SIZE));
                  const safePage = Math.min(poPage, totalPages - 1);
                  const paged = sortedPOs.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
                  return (
                    <>
                      <PurchaseOrderTable
                        pos={paged}
                        projectMap={projectMap}
                        supplierMap={supplierMap}
                        materialMap={materialMap}
                        onView={(po) => {
                          setSelectedPO(po);
                          setIsViewPOModalOpen(true);
                        }}
                        onApprove={handleApprovePO}
                        onCreateInward={(po) => {
                          setInwardTargetPO(po);
                          setIsCreateInwardOpen(true);
                        }}
                        onCancelWithOTP={perms.canRequestCancelOTP ? (po) => {
                          const poStatus = String(po.status || "").toUpperCase();
                          const hasInward =
                            inwards.some((i) => i.po_id === po.id && (i.status === "POSTED" || i.status === "QC_POSTED")) ||
                            poStatus === "RECEIVED" ||
                            poStatus === "FULLY_RECEIVED" ||
                            poStatus === "PARTIALLY_RECEIVED";
                          setOtpCancelConfig({
                            isOpen: true,
                            entityType: "PO",
                            entityId: po.id,
                            entityRef: po.po_number || `PO-${po.id}`,
                            projectId: po.project_id || undefined,
                            companyId: (po as any).company_id || undefined,
                            hasLinkedInwards: hasInward,
                          });
                        } : undefined}
                        onVerifyOTP={perms.canVerifyCancelOTP ? (po) => {
                          const matched = activeQueue.find(
                            (r) => r.entity_type === "PO" && Number(r.entity_id) === Number(po.id)
                          );
                          setVerifyOtpContext({
                            entityType: "PO",
                            entityId: po.id,
                            entityRef: po.po_number || `PO-${po.id}`,
                            companyId: matched?.company_id || (po as any).company_id || undefined,
                            requestId: matched?.request_id || matched?.id,
                          });
                          setIsVerifyOtpModalOpen(true);
                        } : undefined}
                        onEdit={(po) => {
                          materialService
                            .getPurchaseOrder(po.id)
                            .then((details) => {
                              setSelectedPO({
                                ...po,
                                ...details,
                                items: details.items?.length ? details.items : po.items,
                              });
                              setIsEditPOModalOpen(true);
                            })
                            .catch((error: any) => {
                              toast.error(error?.message || "Failed to load purchase order details.");
                            });
                        }}
                        onDelete={(id) => handleDeleteClick(id, "po")}
                      />
                      <Pagination
                        currentPage={safePage}
                        totalItems={sortedPOs.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setPoPage}
                        label="Purchase Orders"
                      />
                    </>
                  );
                })()}

                {activeTab === "inward" && (() => {
                  const totalPages = Math.max(1, Math.ceil(filteredInwards.length / PAGE_SIZE));
                  const safePage = Math.min(inwardPage, totalPages - 1);
                  const pagedInwards = filteredInwards.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
                  return (
                  <>
                  <div className="min-w-0 min-h-[300px] flex-1 flex flex-col justify-between overflow-x-auto overflow-y-hidden rounded-b-2xl">
                    <table className="w-full text-left whitespace-nowrap">
                      <thead>
                        <tr className="bg-slate-100 text-slate-800 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                          <th className="px-5 py-4 font-bold text-slate-800">Receiving Site</th>
                          <th className="px-5 py-4 font-bold text-slate-800">Supplier</th>
                          <th className="px-5 py-4 font-bold text-slate-800">Items Received</th>
                          <th className="px-5 py-4 text-right font-bold text-slate-800">Total Amount</th>
                          <th className="px-5 py-4 font-bold text-slate-800">Status</th>
                          <th className="px-5 py-4 text-right font-bold text-slate-800">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {pagedInwards.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3.5 text-xs font-bold text-slate-800">{projectMap[rec.receiving_project_id] || rec.receiving_project_name || "—"}</td>
                            <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">{rec.supplier_name || supplierMap[rec.supplier_id] || "—"}</td>
                            <td className="px-5 py-3.5 text-xs font-semibold text-slate-800">
                              {rec.items.map((x) => {
                                const materialName =
                                  x.material_name && x.material_name !== "—"
                                    ? x.material_name
                                    : materialMap[x.material_id] || "—";
                                return `${materialName} (${x.received_qty})`;
                              }).join(", ")}
                            </td>
                            <td className="px-5 py-3.5 text-right font-black text-slate-900">
                              {formatValuationCurrency(rec.total_amount, maskPrices)}
                            </td>
                            <td className="px-5 py-3.5">
                              <span
                                className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                                  rec.status === "CANCELLED"
                                    ? "bg-rose-50 text-rose-700"
                                    : rec.status === "DRAFT" || rec.status === "PENDING"
                                    ? "bg-amber-50 text-amber-700"
                                    : "bg-emerald-50 text-emerald-700"
                                }`}
                              >
                                {rec.status}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="flex justify-end items-center gap-1.5">
                                <button
                                  onClick={async () => {
                                    setViewingInwardQcMode(false);
                                    try {
                                      const detailed = await materialService.getInwardById(rec.id);
                                      setViewingInward({ ...rec, ...detailed, items: detailed.items?.length ? detailed.items : rec.items });
                                    } catch {
                                      setViewingInward(rec);
                                    }
                                  }}
                                  className="p-1.5 text-slate-400 hover:text-primary rounded-lg"
                                  title="View Receipt Details"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                {(rec.status === "DRAFT" || rec.status === "PENDING") && (
                                  <button
                                    onClick={async () => {
                                      setViewingInwardQcMode(true);
                                      try {
                                        const detailed = await materialService.getInwardById(rec.id);
                                        setViewingInward({ ...rec, ...detailed, items: detailed.items?.length ? detailed.items : rec.items });
                                      } catch {
                                        setViewingInward(rec);
                                      }
                                    }}
                                    className="px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-[11px] font-bold"
                                    title="QC Inspection & Post GRN"
                                  >
                                    QC Post
                                  </button>
                                )}
                                {String(rec.status || "").toUpperCase() !== "CANCELLED" && (() => {
                                  const matched = activeQueue.find(
                                    (r) => r.entity_type === "INWARD" && Number(r.entity_id) === Number(rec.id)
                                  );
                                  const makerWaiting = matched && matched.can_approve === false;
                                  return (
                                    <>
                                      {perms.canRequestCancelOTP && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setOtpCancelConfig({
                                              isOpen: true,
                                              entityType: "INWARD",
                                              entityId: rec.id,
                                              entityRef: rec.receipt_no,
                                              projectId: rec.receiving_project_id,
                                              companyId: (rec as any).company_id || undefined,
                                            })
                                          }
                                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                                          title="Generate Cancellation OTP"
                                        >
                                          <ShieldAlert className="w-4 h-4" />
                                        </button>
                                      )}
                                      {perms.canVerifyCancelOTP && (
                                        makerWaiting ? (
                                          <span className="inline-flex items-center px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                                            Waiting for checker approval
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setVerifyOtpContext({
                                                entityType: "INWARD",
                                                entityId: rec.id,
                                                entityRef: rec.receipt_no,
                                                companyId: matched?.company_id || (rec as any).company_id || undefined,
                                                requestId: matched?.request_id || matched?.id,
                                              });
                                              setIsVerifyOtpModalOpen(true);
                                            }}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-bold"
                                            title="Enter OTP & Approve Cancellation"
                                          >
                                            <KeyRound className="w-3 h-3" />
                                            Verify OTP
                                          </button>
                                        )
                                      )}
                                    </>
                                  );
                                })()}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {filteredInwards.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-slate-400 font-bold">
                              No inward receipts recorded yet. Click "Inward" or receive against a PO.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    currentPage={safePage}
                    totalItems={filteredInwards.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setInwardPage}
                    label="Receipts"
                  />
                  </>
                  );
                })()}

                {activeTab === "outward" && (() => {
                  const totalPages = Math.max(1, Math.ceil(filteredOutwards.length / PAGE_SIZE));
                  const safePage = Math.min(outwardPage, totalPages - 1);
                  const pagedOutwards = filteredOutwards.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
                  return (
                  <>
                  <div className="min-w-0 min-h-[300px] flex-1 flex flex-col justify-between overflow-x-auto overflow-y-hidden rounded-b-2xl">
                    <table className="w-full table-fixed min-w-[980px] text-left">
                      <thead>
                        <tr className="bg-slate-100 text-slate-800 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                          <th className="px-4 py-4 font-bold text-slate-800 w-[10%]">Date</th>
                          <th className="px-4 py-4 font-bold text-slate-800 w-[13%]">Site</th>
                          <th className="px-4 py-4 font-bold text-slate-800 w-[25%]">Issued To &amp; Purpose</th>
                          <th className="px-4 py-4 font-bold text-slate-800 w-[21%]">Materials Issued</th>
                          <th className="px-4 py-4 text-right font-bold text-slate-800 w-[8%]">Value</th>
                          <th className="px-4 py-4 font-bold text-slate-800 w-[9%]">Status</th>
                          <th className="px-4 py-4 text-right font-bold text-slate-800 w-[14%]">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {pagedOutwards.map((out) => (
                          <tr key={out.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3.5 text-xs font-semibold text-slate-700 whitespace-nowrap align-top">{out.issue_date}</td>
                            <td className="px-4 py-3.5 text-xs font-bold text-slate-800 break-words align-top">{projectMap[out.project_id] || "—"}</td>
                            <td className="px-4 py-3.5 whitespace-normal align-top">
                              <div className="min-w-0 break-words">
                                <p className="text-xs font-bold text-slate-900 break-words">{out.issued_to}</p>
                                <p className="text-[11px] text-slate-500 break-words leading-relaxed mt-0.5">{out.purpose}</p>
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1 font-sans">
                                {(out as any).work_order_number && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                                    WO: {(out as any).work_order_number}
                                  </span>
                                )}
                                {out.parent_issue_id && (
                                  <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 text-[10px] font-bold">
                                    MRN Return
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-xs font-semibold text-slate-800 whitespace-normal align-top break-words">
                              {out.items.map((x) => {
                                const materialName =
                                  x.material_name && x.material_name !== "—"
                                    ? x.material_name
                                    : materialMap[x.material_id] || "—";
                                return `${materialName} (${x.issue_qty})`;
                              }).join(", ")}
                            </td>
                            <td className="px-4 py-3.5 text-right font-black text-slate-900 whitespace-nowrap align-top tabular-nums">
                              {formatValuationCurrency(out.total_value, maskPrices)}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap align-top">
                              <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase ${out.status === "CANCELLED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800"}`}>
                                {out.status}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap align-top">
                              <div className="flex justify-end items-center gap-1.5">
                                <button
                                  onClick={async () => {
                                    try {
                                      const detailed = await materialService.getOutwardById(out.id);
                                      setViewingOutward({ ...out, ...detailed, items: out.items });
                                    } catch {
                                      setViewingOutward(out);
                                    }
                                  }}
                                  className="p-1.5 text-slate-400 hover:text-primary rounded-lg"
                                  title="View Outward Issue Details"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                {(out.status === "POSTED" || out.status === "ISSUED") && !out.parent_issue_id && (
                                  <button
                                    onClick={() => openReturnModal(out)}
                                    className="p-1.5 text-teal-600 hover:bg-teal-50 rounded-lg"
                                    title="Return Material (MRN)"
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                  </button>
                                )}
                                {String(out.status || "").toUpperCase() !== "CANCELLED" && (() => {
                                  const matched = activeQueue.find(
                                    (r) => r.entity_type === "OUTWARD" && Number(r.entity_id) === Number(out.id)
                                  );
                                  const makerWaiting = matched && matched.can_approve === false;
                                  return (
                                    <>
                                      {perms.canRequestCancelOTP && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setOtpCancelConfig({
                                              isOpen: true,
                                              entityType: "OUTWARD",
                                              entityId: out.id,
                                              entityRef: out.issue_slip_no,
                                              projectId: out.project_id,
                                              companyId: (out as any).company_id || undefined,
                                            })
                                          }
                                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                                          title="Generate Cancellation OTP"
                                        >
                                          <ShieldAlert className="w-4 h-4" />
                                        </button>
                                      )}
                                      {perms.canVerifyCancelOTP && (
                                        makerWaiting ? (
                                          <span className="inline-flex items-center px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                                            Waiting for checker approval
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setVerifyOtpContext({
                                                entityType: "OUTWARD",
                                                entityId: out.id,
                                                entityRef: out.issue_slip_no,
                                                companyId: matched?.company_id || (out as any).company_id || undefined,
                                                requestId: matched?.request_id || matched?.id,
                                              });
                                              setIsVerifyOtpModalOpen(true);
                                            }}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-bold"
                                            title="Enter OTP & Approve Cancellation"
                                          >
                                            <KeyRound className="w-3 h-3" />
                                            Verify OTP
                                          </button>
                                        )
                                      )}
                                    </>
                                  );
                                })()}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {filteredOutwards.length === 0 && (
                          <tr>
                            <td colSpan={7} className="py-12 text-center text-slate-400 font-bold">
                              No outward material issues recorded yet. Click "Outward" to issue stock.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    currentPage={safePage}
                    totalItems={filteredOutwards.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setOutwardPage}
                    label="Issues"
                  />
                  </>
                  );
                })()}

                {activeTab === "ledger" && (() => {
                  const projectScopedMaterials = inventory.filter(
                    (i) => inventoryProjectId === "all" || Number(i.project_id) === Number(inventoryProjectId)
                  );
                  const activeTotal =
                    ledgerViewMode === "consolidated" ? ledgerConsolidatedCount : filteredLedgerEntries.length;
                  const totalPages = Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
                  const safePage = Math.min(ledgerPage, totalPages - 1);
                  const pagedEntries = filteredLedgerEntries.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
                  return (
                    <>
                      <StockLedgerTable
                        materials={projectScopedMaterials}
                        entries={pagedEntries}
                        projectMap={projectMap}
                        inwards={filteredInwards}
                        valuationMethod={valuationMethod}
                        maskPrices={maskPrices}
                        searchTerm={searchTerm}
                        viewMode={ledgerViewMode}
                        onViewModeChange={(mode) => {
                          setLedgerViewMode(mode);
                          setLedgerPage(0);
                        }}
                        consolidatedPage={safePage}
                        consolidatedPageSize={PAGE_SIZE}
                        onConsolidatedCountChange={setLedgerConsolidatedCount}
                        onSelectSite={(pid) => {
                          setInventoryProjectId(pid);
                          setActiveTab("overview");
                        }}
                      />
                      <Pagination
                        currentPage={safePage}
                        totalItems={activeTotal}
                        pageSize={PAGE_SIZE}
                        onPageChange={setLedgerPage}
                        label={ledgerViewMode === "consolidated" ? "Consolidated Materials" : "Ledger Entries"}
                      />
                    </>
                  );
                })()}

                {activeTab === "suppliers" && (() => {
                  const totalPages = Math.max(1, Math.ceil(sortedSuppliers.length / PAGE_SIZE));
                  const safePage = Math.min(supplierPage, totalPages - 1);
                  const paged = sortedSuppliers.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
                  return (
                    <>
                      <SupplierTable
                        suppliers={paged}
                        onDownloadQR={handleOpenSupplierQR}
                        onEdit={(s) => {
                          setSelectedSupplier(s);
                          setSupplierModalOpen(true);
                        }}
                        onDelete={(id) => handleDeleteClick(id, "supplier")}
                        onView={async (id) => {
                          const existing = suppliers.find((s) => Number(s.id ?? (s as any).supplier_id) === Number(id));
                          if (existing) {
                            setSelectedViewSupplier(existing);
                            setViewSupplierModalOpen(true);
                            return;
                          }
                          const toastId = toast.loading("Loading supplier details...");
                          try {
                            const data = await materialService.getSupplier(id);
                            setSelectedViewSupplier(data);
                            setViewSupplierModalOpen(true);
                            toast.dismiss(toastId);
                          } catch {
                            toast.error("Failed to load supplier details", { id: toastId });
                          }
                        }}
                      />
                      <Pagination
                        currentPage={safePage}
                        totalItems={sortedSuppliers.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setSupplierPage}
                        label="Suppliers"
                      />
                    </>
                  );
                })()}

                {activeTab === "transfers" && (() => {
                  const totalPages = Math.max(1, Math.ceil(sortedTransfers.length / PAGE_SIZE));
                  const safePage = Math.min(transferPage, totalPages - 1);
                  const paged = sortedTransfers.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
                  return (
                    <>
                      <TransferTable
                        transfers={paged}
                        onUpdateStatus={(t) => {
                          setSelectedUpdateTransfer(t);
                          setIsUpdateTransferModalOpen(true);
                        }}
                        onView={(t) => setSelectedTransfer(t)}
                      />
                      <Pagination
                        currentPage={safePage}
                        totalItems={sortedTransfers.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setTransferPage}
                        label="Transfers"
                      />
                    </>
                  );
                })()}

                {activeTab === "transactions" && (() => {
                  const totalPages = Math.max(1, Math.ceil(transactions.length / PAGE_SIZE));
                  const safePage = Math.min(transactionsPage, totalPages - 1);
                  const paged = transactions.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
                  return (
                    <>
                      <TransactionTable
                        transactions={paged}
                        projectMap={projectMap}
                        materialMap={materialMap}
                        onReverseUsage={(log) => setReverseUsageTarget(log)}
                      />
                      <Pagination
                        currentPage={safePage}
                        totalItems={transactions.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setTransactionsPage}
                        label="Transactions"
                      />
                    </>
                  );
                })()}

                {activeTab === "logs" && (() => {
                  const totalPages = Math.max(1, Math.ceil(sortedLogs.length / PAGE_SIZE));
                  const safePage = Math.min(logsPage, totalPages - 1);
                  const paged = sortedLogs.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
                  return isLogsRefreshing ? (
                    <div className="flex flex-col items-center justify-center py-24 gap-4">
                      <div className="w-10 h-10 border-4 border-slate-100 border-t-primary rounded-full animate-spin" />
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Filtering audit logs...</p>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {!isMaster && (activeQueue.length > 0 || filteredOtpRequests.length > 0) && (
                        <div className="px-5 pt-4 space-y-4">
                          {activeQueue.length > 0 && (
                            <div>
                              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-2">
                                Cancellation Approval Queue ({activeQueue.length})
                              </h3>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {activeQueue.map((req) => {
                                  const rid = Number(req.request_id ?? req.id);
                                  const canApprove = perms.canVerifyCancelOTP && req.can_approve === true;
                                  return (
                                    <div key={rid} className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 flex items-center justify-between gap-3 text-xs">
                                      <div className="min-w-0">
                                        <p className="font-bold text-slate-900">
                                          {req.document_type || req.entity_type} {req.document_number || req.entity_ref}
                                        </p>
                                        <p className="text-slate-600 truncate">
                                          Requested by: <span className="font-semibold">{req.requested_by_name || req.requested_by}</span>
                                        </p>
                                        <p className="text-slate-500 truncate">Reason: {req.reason}</p>
                                        <p className="text-[10px] text-slate-400 mt-0.5">
                                          Attempts: {req.attempts ?? 0}/{req.max_attempts ?? 3}
                                          {req.expires_at ? ` • Expires: ${new Date(req.expires_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}` : ""}
                                        </p>
                                      </div>
                                      {canApprove ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setVerifyOtpContext({
                                              entityType: req.entity_type,
                                              entityId: req.entity_id,
                                              entityRef: req.document_number || req.entity_ref,
                                              companyId: req.company_id,
                                              requestId: rid,
                                            });
                                            setIsVerifyOtpModalOpen(true);
                                          }}
                                          className="shrink-0 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold shadow-sm"
                                        >
                                          Enter OTP &amp; Approve Cancellation
                                        </button>
                                      ) : (
                                        <span className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-200 font-bold text-[11px]">
                                          Waiting for checker approval
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {filteredOtpRequests.filter((r) => r.status !== "PENDING_OTP" || r.is_expired).length > 0 && (
                            <div>
                              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-2">
                                Cancellation History Trail
                              </h3>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {filteredOtpRequests
                                  .filter((r) => r.status !== "PENDING_OTP" || r.is_expired)
                                  .map((req) => {
                                    const rid = Number(req.request_id ?? req.id);
                                    const rawSt = String(req.raw_status || req.status).toUpperCase();
                                    return (
                                      <div key={rid} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs">
                                        <div className="min-w-0">
                                          <p className="font-bold text-slate-900">
                                            {req.document_type || req.entity_type} {req.document_number || req.entity_ref}
                                          </p>
                                          <p className="text-slate-500 truncate">
                                            By {req.requested_by_name || req.requested_by} • {req.reason}
                                          </p>
                                          {req.verified_by_name && (
                                            <p className="text-[11px] text-emerald-700 font-semibold">
                                              Verified by: {req.verified_by_name}
                                            </p>
                                          )}
                                        </div>
                                        {req.status === "APPROVED" ? (
                                          <span className="shrink-0 inline-flex items-center gap-1 text-emerald-700 font-bold">
                                            <CheckCircle2 className="w-4 h-4" /> Approved
                                          </span>
                                        ) : (
                                          <span className="shrink-0 px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-bold text-[10px] uppercase">
                                            {rawSt}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                      <InventoryLogsTable
                        logs={paged}
                        projectMap={projectMap}
                        materialMap={materialMap}
                        onReverseUsage={(log) => setReverseUsageTarget(log)}
                      />
                      <Pagination
                        currentPage={safePage}
                        totalItems={sortedLogs.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setLogsPage}
                        label="Logs"
                      />
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        </div>
      </PageTransition>

      {/* Legacy & Upgraded Modals */}
      <ViewTransferModal isOpen={selectedTransfer !== null} onClose={() => setSelectedTransfer(null)} transfer={selectedTransfer} />
      <SupplierModal
        isOpen={isSupplierModalOpen}
        onClose={() => {
          setSupplierModalOpen(false);
          setSelectedSupplier(null);
          setSupplierApiErrors({});
        }}
        onSubmit={handleSupplierSubmit}
        initialData={selectedSupplier}
        apiErrors={supplierApiErrors}
        masterMaterials={masterMaterials}
      />
      <AddMaterialModal
        isOpen={isMaterialFormOpen}
        onClose={() => {
          setMaterialFormOpen(false);
          setMaterialApiErrors({});
        }}
        onSubmit={handleCreateOrUpdateMaterial}
        initialData={selectedMaterial}
        suppliers={suppliers}
        apiErrors={materialApiErrors}
        projects={projectList}
        masterMaterials={masterMaterials}
      />
      <MaterialCostReportModal isOpen={isReportModalOpen} onClose={() => setIsReportModalOpen(false)} inventory={inventory} projects={projectMap} />
      <PurchaseActionModal
        isOpen={purchaseActionConfig.isOpen}
        onClose={() => setPurchaseActionConfig({ isOpen: false, type: "purchase", material: null })}
        onSubmit={handlePurchaseAction}
        actionType={purchaseActionConfig.type}
        material={purchaseActionConfig.material}
        projects={projectList}
        suppliers={suppliers}
        allMaterials={masterMaterials}
      />
      <ViewMaterialModal isOpen={isViewMaterialModalOpen} onClose={() => setIsViewMaterialModalOpen(false)} material={selectedMaterial} projectsList={projectList} />
      <MaterialTransactionsModal
        isOpen={isTransactionsModalOpen}
        onClose={() => setIsTransactionsModalOpen(false)}
        material={selectedMaterial}
        projectsList={projectList}
        onReverseUsage={(log) => setReverseUsageTarget(log)}
        refreshTrigger={transactionsRefreshTrigger}
      />
      <PriceHistoryModal isOpen={isPriceHistoryModalOpen} onClose={() => setIsPriceHistoryModalOpen(false)} material={selectedMaterial} />
      <TransferMaterialModal
        isOpen={isTransferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        onSubmit={handleTransferSubmit}
        inventory={inventory.map((i) => ({ id: i.id, name: i.material_name, stock: i.remaining_stock, unit: i.unit, project_id: i.project_id }))}
        projects={projectList}
      />
      <EditPOModal
        isOpen={isEditPOModalOpen}
        po={selectedPO}
        onClose={() => {
          setIsEditPOModalOpen(false);
          setSelectedPO(null);
        }}
        onSubmit={async (id, data) => {
          try {
            const updated = await materialService.updatePurchaseOrder(id, data);
            setPos((prev) => prev.map((p) => (p.id === id ? { ...p, ...updated } : p)));
            toast.success("Purchase Order updated successfully!");
          } catch (error: any) {
            const detail = error?.response?.data?.detail;
            const msg =
              typeof detail === "string"
                ? detail
                : Array.isArray(detail)
                ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(", ")
                : "Failed to update Purchase Order.";
            toast.error(msg);
            throw error;
          }
        }}
        suppliers={suppliers}
        projects={projectList}
        inventory={inventory}
        masterMaterials={masterMaterials}
      />
      <ViewPOModal
        isOpen={isViewPOModalOpen}
        po={selectedPO}
        projectMap={projectMap}
        supplierMap={supplierMap}
        inwards={inwards}
        onApprove={handleApprovePO}
        onCreateInward={(po) => {
          setInwardTargetPO(po);
          setIsCreateInwardOpen(true);
        }}
        onClose={() => {
          setIsViewPOModalOpen(false);
          setSelectedPO(null);
        }}
      />
      <UpdateTransferStatusModal
        isOpen={isUpdateTransferModalOpen}
        onClose={() => {
          setIsUpdateTransferModalOpen(false);
          setSelectedUpdateTransfer(null);
        }}
        transfer={selectedUpdateTransfer}
        onSubmit={async (id, status) => {
          try {
            await materialService.updateTransferStatus(id, status);
            setTransfers((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
            toast.success(`Transfer status updated to ${status}!`);
          } catch (err: any) {
            toast.error(err?.response?.data?.detail || err?.message || "Failed to update transfer status");
          }
        }}
      />
      <CreatePOModal
        isOpen={isCreatePOModalOpen}
        onClose={() => setIsCreatePOModalOpen(false)}
        onSubmit={handleCreatePOSubmit}
        suppliers={suppliers}
        projects={projectList}
        inventory={inventory}
        masterMaterials={masterMaterials}
      />
      <BulkCreatePOModal
        isOpen={isBulkCreatePOModalOpen}
        onClose={() => setIsBulkCreatePOModalOpen(false)}
        onSubmit={handleBulkCreatePOSubmit}
        suppliers={suppliers}
        projects={projectList}
        inventory={inventory}
        masterMaterials={masterMaterials}
      />
      <ViewSupplierModal
        isOpen={isViewSupplierModalOpen}
        onClose={() => { setViewSupplierModalOpen(false); setSelectedViewSupplier(null); }}
        supplier={selectedViewSupplier}
        masterMaterials={masterMaterials}
      />
      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setItemToDelete(null);
        }}
        onConfirm={handleDeleteConfirm}
        title={`Delete ${itemToDelete?.type === "material" ? "Material" : itemToDelete?.type === "po" ? "Purchase Order" : "Supplier"}`}
        message={`Are you sure you want to delete this ${itemToDelete?.type === "po" ? "purchase order" : itemToDelete?.type}?`}
        confirmText="Delete"
        type="danger"
      />

      {/* New v1.0 Modals */}
      <BulkMaterialUploadModal
        isOpen={isBulkMaterialOpen}
        onClose={() => setIsBulkMaterialOpen(false)}
        existingMaterials={inventory}
        projects={projectList}
        suppliers={suppliers}
        onImport={handleBulkMaterialImport}
      />
      <MaterialThresholdConfigModal
        isOpen={thresholdMaterial !== null}
        onClose={() => setThresholdMaterial(null)}
        material={thresholdMaterial}
        projectName={thresholdMaterial ? projectMap[thresholdMaterial.project_id] : undefined}
        onSave={handleConfigureThreshold}
      />
      <CreateDailyStockModal
        isOpen={isCreateDailyStockOpen}
        onClose={() => setIsCreateDailyStockOpen(false)}
        projects={projectList}
        inventory={inventory}
        existingRecords={dailyStocks}
        inwards={inwards}
        outwards={outwards}
        onSubmit={async (rec) => {
          const saved = await materialService.createDailyStock(rec);
          setDailyStocks((prev) => [saved, ...prev]);
          setActiveTab("daily_stock");
          setDailyStockPage(0);
          setSearchTerm("");
          toast.success("Daily stock record saved!");
          const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
          await fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter);
        }}
      />
      <BulkDailyStockUploadModal
        isOpen={isBulkDailyStockOpen}
        onClose={() => setIsBulkDailyStockOpen(false)}
        projects={projectList}
        inventory={inventory}
        masterMaterials={masterMaterials}
        existingRecords={dailyStocks}
        initialStep={bulkDailyStep}
        sharedImportToken={bulkDailyToken}
        onImportTokenGenerated={setBulkDailyToken}
        onBulkCommitted={async () => {
          setActiveTab("daily_stock");
          setDailyStockPage(0);
          setSearchTerm("");
          const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
          await fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter);
        }}
      />
      <CreateInwardModal
        isOpen={isCreateInwardOpen}
        onClose={() => {
          setIsCreateInwardOpen(false);
          setInwardTargetPO(null);
        }}
        initialPO={inwardTargetPO}
        pos={pos}
        suppliers={suppliers}
        projects={projectList}
        inventory={inventory}
        masterMaterials={masterMaterials}
        existingInwards={inwards}
        onSubmit={handleCreateInward}
      />
      <ViewInwardModal
        isOpen={viewingInward !== null}
        onClose={() => {
          setViewingInward(null);
          setViewingInwardQcMode(false);
        }}
        receipt={viewingInward}
        projectMap={projectMap}
        supplierMap={supplierMap}
        inventory={inventory}
        masterMaterials={masterMaterials}
        initialQcMode={viewingInwardQcMode}
        onQcPost={async (grnId, qcItems) => {
          await materialService.qcPostInwardGRN(grnId, qcItems);
          toast.success("GRN QC posted & stock updated!");
          const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
          await Promise.all([
            fetchData(),
            fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter),
          ]);
        }}
        onCancelWithOTP={(rec) =>
          setOtpCancelConfig({
            isOpen: true,
            entityType: "INWARD",
            entityId: rec.id,
            entityRef: rec.receipt_no,
            projectId: rec.receiving_project_id,
            companyId: (rec as any).company_id || undefined,
          })
        }
      />
      <CreateOutwardModal
        isOpen={isCreateOutwardOpen}
        onClose={() => setIsCreateOutwardOpen(false)}
        projects={projectList}
        inventory={inventory}
        onSubmit={handleCreateOutward}
      />
      <BulkOutwardModal
        isOpen={isBulkOutwardOpen}
        onClose={() => setIsBulkOutwardOpen(false)}
        projects={projectList}
        inventory={inventory}
        onSubmit={handleCreateOutward}
        onBulkUploadCommitted={async () => {
          setActiveTab("outward");
          setOutwardPage(0);
          setSearchTerm("");
          const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
          await Promise.all([
            fetchData(),
            fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter),
          ]);
        }}
        initialStep={bulkOutwardStep}
        sharedImportToken={bulkOutwardToken}
        onImportTokenGenerated={setBulkOutwardToken}
      />
      {viewingOutward && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col">
            <div className="px-6 py-5 border-b border-slate-100 bg-amber-50/60 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-slate-900">{viewingOutward.issue_slip_no}</h2>
                <p className="text-xs text-slate-500">
                  {projectMap[viewingOutward.project_id] || `Site #${viewingOutward.project_id}`} • {viewingOutward.issue_date}
                </p>
              </div>
              <button
                onClick={() => setViewingOutward(null)}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700"
              >
                Close
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Issued To</p>
                  <p className="font-bold text-slate-900 mt-0.5">{viewingOutward.issued_to}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Issue Type</p>
                  <p className="font-bold text-slate-900 mt-0.5">{viewingOutward.issue_type || "SITE_CONSUMPTION"}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Status</p>
                  <p className="font-black text-amber-700 mt-0.5">{viewingOutward.status}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Total Value</p>
                  <p className="font-black text-slate-900 mt-0.5">{formatValuationCurrency(viewingOutward.total_value, maskPrices)}</p>
                </div>
              </div>
              {viewingOutward.remarks && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Remarks</span>
                  <span className="font-medium text-slate-800">{viewingOutward.remarks}</span>
                </div>
              )}
              {viewingOutward.allocations && viewingOutward.allocations.length > 0 && (
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-100 font-bold uppercase text-slate-700">FIFO Batch Allocations</div>
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                      <tr>
                        <th className="px-4 py-2 text-right">Allocated Qty</th>
                        <th className="px-4 py-2 text-right">Unit Rate</th>
                        <th className="px-4 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewingOutward.allocations.map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-2 text-right font-bold">{a.allocated_quantity}</td>
                          <td className="px-4 py-2 text-right">{formatValuationCurrency(Number(a.unit_rate), maskPrices)}</td>
                          <td className="px-4 py-2 text-right font-black">{formatValuationCurrency(Number(a.total_amount), maskPrices)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <AdminOTPCancellationModal
        isOpen={otpCancelConfig.isOpen}
        onClose={() => setOtpCancelConfig((prev) => ({ ...prev, isOpen: false, existingRequest: null }))}
        entityType={otpCancelConfig.entityType}
        entityId={otpCancelConfig.entityId}
        entityRef={otpCancelConfig.entityRef}
        projectId={otpCancelConfig.projectId}
        companyId={otpCancelConfig.companyId}
        hasLinkedInwards={otpCancelConfig.hasLinkedInwards}
        existingRequest={otpCancelConfig.existingRequest}
        onRequestOTP={async (type, eid, ref, reason, pid, compId) => {
          const res = await materialService.requestOTPCancellation(type, eid, ref, reason, actorName, pid, compId);
          setOtpRequests((prev) => [res.request, ...prev.filter((r) => r.id !== res.request.id)]);
          setPendingQueue((prev) => [res.request, ...prev.filter((r) => r.id !== res.request.id)]);
          toast.success(
            res.generatedOtp
              ? `OTP ${res.generatedOtp} generated & sent to Admin.`
              : res.message || "Cancellation OTP requested & dispatched to designated Checker."
          );
          return res;
        }}
        onVerifyOTP={async (reqId, otp, reason, expectedOtp, compId) => {
          const updated = await materialService.verifyOTPCancellation(reqId, otp, reason, expectedOtp, actorName, compId);
          setOtpRequests((prev) => prev.map((r) => (r.id === reqId ? { ...r, ...updated } : r)));
          toast.success("Cancellation verified & stock reversal executed!");
          await fetchData();
        }}
      />
      <AdminMaterialReportsModal
        isOpen={isAdminReportsModalOpen}
        onClose={() => setIsAdminReportsModalOpen(false)}
        initialReport={initialAdminReport}
        initialProjectId={inventoryProjectId}
        materials={inventory}
        pos={pos}
        inwards={inwards}
        outwards={outwards}
        dailyStocks={filteredDailyStocks}
        ledger={ledgerEntries}
        projectMap={projectMap}
        supplierMap={supplierMap}
        valuationMethod={valuationMethod}
        maskPrices={maskPrices}
        currentActorName={actorName}
        onRefreshData={fetchData}
      />
      <AdminQRCodeModal
        isOpen={qrModalConfig.isOpen}
        onClose={() => setQrModalConfig((prev) => ({ ...prev, isOpen: false, qrBlob: null }))}
        title={qrModalConfig.title}
        subtitle={qrModalConfig.subtitle}
        fileName={qrModalConfig.fileName}
        qrBlob={qrModalConfig.qrBlob}
        isLoading={qrModalConfig.isLoading}
        error={qrModalConfig.error}
      />
      <AdminUsageReverseModal
        isOpen={reverseUsageTarget !== null}
        onClose={() => setReverseUsageTarget(null)}
        log={reverseUsageTarget}
        onConfirm={async (txId, payload, idempotencyKey) => {
          const res = await materialService.reverseMaterialUsage(txId, payload, idempotencyKey);
          toast.success(res?.message || "Material usage reversed & stock restored!");
          setTransactionsRefreshTrigger((n) => n + 1);
          await fetchData();
        }}
      />
      <ReturnMaterialModal
        isOpen={isReturnModalOpen}
        onClose={() => {
          setIsReturnModalOpen(false);
          setReturnTargetOutward(null);
        }}
        initialOutward={returnTargetOutward}
        outwards={outwards}
        projects={projectList}
        inventory={inventory}
        onSubmit={handleReturnSubmit}
      />
      <VerifyOTPCancellationModal
        isOpen={isVerifyOtpModalOpen}
        onClose={() => {
          setIsVerifyOtpModalOpen(false);
          setVerifyOtpContext(null);
        }}
        pendingRequests={activeQueue.length > 0 ? activeQueue : otpRequests}
        targetContext={verifyOtpContext}
        onVerified={async (updated) => {
          setOtpRequests((prev) => {
            const exists = prev.some((r) => r.id === updated.id);
            return exists ? prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)) : [updated, ...prev];
          });
          setPendingQueue((prev) => prev.filter((r) => Number(r.request_id ?? r.id) !== Number(updated.request_id ?? updated.id)));
          toast.success(
            updated.reversal_id
              ? `OTP verified & reversal ${updated.reversal_id} executed!`
              : "Cancellation OTP verified & stock reversal executed!"
          );
          await fetchData();
          const projFilter = inventoryProjectId === "all" ? undefined : Number(inventoryProjectId);
          await fetchExtendedModules(projFilter, outwardWorkOrderId, outwardMaterialId, outwardIssueType, dailyDateFilter, dailyStatusFilter);
        }}
      />
      <AdminProcurementAIModal
        isOpen={isProcurementAIModalOpen}
        onClose={() => setIsProcurementAIModalOpen(false)}
        projects={projectList}
        defaultProjectId={inventoryProjectId}
        maskPrices={maskPrices}
      />
    </>
  );
};

export default InventoryPage;
