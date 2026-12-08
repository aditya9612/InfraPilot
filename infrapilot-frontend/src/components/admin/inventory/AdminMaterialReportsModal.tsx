import React, { useState, useMemo, useEffect, useCallback } from "react";
import { FileSpreadsheet, FileText, X, BarChart3, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { formatApiError } from "../../../utils/apiError";
import type {
  Material,
  PurchaseOrder,
  InwardReceipt,
  OutwardIssue,
  DailyStockRecord,
  StockLedgerEntry,
  ValuationMethod,
} from "../../../types/material";
import { materialService } from "../../../services/materialService";
import { masterService } from "../../../services/masterService";
import { computeMaterialValuation, formatValuationCurrency } from "../../../utils/stockValuationUtils";
import { CustomSelect } from "../../common/CustomDropdown";
import Pagination from "../../common/Pagination";

export type AdminReportKey =
  | "overall_stock"
  | "site_stock"
  | "low_stock_alerts"
  | "batch_inventory"
  | "po_report"
  | "inward_report"
  | "outward_report"
  | "daily_stock_variance"
  | "supplier_stock"
  | "daily_movement"
  | "material_lifecycle"
  | "combined_movement"
  | "audit_activity";

interface AdminMaterialReportsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialReport?: AdminReportKey;
  initialProjectId?: number | "all";
  materials: Material[];
  pos: PurchaseOrder[];
  inwards: InwardReceipt[];
  outwards: OutwardIssue[];
  dailyStocks: DailyStockRecord[];
  ledger: StockLedgerEntry[];
  projectMap: Record<number, string>;
  supplierMap: Record<number, string>;
  valuationMethod?: ValuationMethod;
  maskPrices?: boolean;
  currentActorName?: string;
  onRefreshData?: () => void | Promise<void>;
}

const REPORT_DEFS: Array<{ key: AdminReportKey; title: string; subtitle: string; apiReportType: string }> = [
  { key: "overall_stock", title: "1. Stock Summary Report", subtitle: "Current site-wise stock & valuation", apiReportType: "stock-summary" },
  { key: "low_stock_alerts", title: "2. Low Stock Alerts", subtitle: "Materials below minimum threshold", apiReportType: "low-stock-alerts" },
  { key: "batch_inventory", title: "3. Batch Inventory", subtitle: "Batch & expiry stock breakdown", apiReportType: "batch-inventory" },
  { key: "po_report", title: "4. PO Fulfillment", subtitle: "Ordered vs received PO quantities", apiReportType: "po-fulfillment" },
  { key: "inward_report", title: "5. GRN Register", subtitle: "Goods receipt notes summary", apiReportType: "grn-register" },
  { key: "outward_report", title: "6. Issue Register", subtitle: "Outward material issue log", apiReportType: "issue-register" },
  { key: "daily_stock_variance", title: "7. Daily Stock Variance", subtitle: "Physical count vs book stock", apiReportType: "daily-stock-variance" },
  { key: "supplier_stock", title: "8. Supplier Stock Report", subtitle: "Supplier-wise inward & value", apiReportType: "supplier-stock" },
  { key: "daily_movement", title: "9. Daily Movement", subtitle: "Daily inward & outward summary", apiReportType: "daily-movement" },
  { key: "material_lifecycle", title: "10. Movement Register", subtitle: "Material transaction ledger", apiReportType: "movement-register" },
  { key: "combined_movement", title: "11. Combined Movement", subtitle: "Consolidated stock movement", apiReportType: "combined-movement" },
  { key: "audit_activity", title: "12. Inventory Audit Trail", subtitle: "Complete activity & user trail", apiReportType: "audit-trail" },
];

const extractApiRows = (raw: any): any[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  const candidateKeys = [
    "items",
    "data",
    "rows",
    "records",
    "alerts",
    "low_stock_alerts",
    "low_stock",
    "materials",
    "batches",
    "entries",
    "report",
    "results",
  ];
  for (const key of candidateKeys) {
    if (Array.isArray(raw[key])) return raw[key];
    if (raw[key] && typeof raw[key] === "object" && !Array.isArray(raw[key])) {
      for (const inner of candidateKeys) {
        if (Array.isArray(raw[key][inner])) return raw[key][inner];
      }
    }
  }
  return [];
};

const AUDIT_ACRONYMS = new Set(["GRN", "PO", "MIN", "DSR", "QC", "OTP", "WAC", "FIFO"]);

const formatEnumLabel = (raw: any): string => {
  if (raw === null || raw === undefined || raw === "") return "—";
  const str = String(raw).trim();
  const explicitMap: Record<string, string> = {
    INWARD_GRN: "Inward GRN",
    PURCHASE_ORDER: "Purchase Order",
    DAILY_STOCK: "Daily Stock",
    OUTWARD_MIN: "Outward MIN",
    GRN_QC_POSTED: "GRN QC Posted",
    GRN_CREATED: "GRN Created",
    GRN_CANCELLED: "GRN Cancelled",
    PO_APPROVED: "PO Approved",
    PO_CREATED: "PO Created",
    PO_CANCELLED: "PO Cancelled",
    DSR_REVIEWED: "DSR Reviewed",
    DSR_RECORDED: "DSR Recorded",
    DSR_RECOUNTED: "DSR Recounted",
    MIN_ISSUED: "MIN Issued",
    MIN_RETURNED: "MIN Returned",
  };
  const upper = str.toUpperCase();
  if (explicitMap[upper]) return explicitMap[upper];
  return str
    .replace(/_/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const u = w.toUpperCase();
      if (AUDIT_ACRONYMS.has(u)) return u;
      return u.charAt(0) + u.slice(1).toLowerCase();
    })
    .join(" ");
};

const formatCleanTimestamp = (raw: string): string => {
  const trimmed = raw.trim();
  const normalized = trimmed.replace(/(\.\d{3})\d+/, "$1");
  const dt = new Date(normalized);
  if (!isNaN(dt.getTime())) {
    return dt.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  }
  return trimmed.replace("T", " ").replace(/\.\d+/, "");
};

const formatObjectCell = (
  val: any,
  maskPrices: boolean,
  invMatMap: Record<number, string> = {},
  masterMatMap: Record<number, string> = {}
): string => {
  if (Array.isArray(val)) {
    if (val.length === 0) return "—";
    return val
      .map((item) => {
        if (item === null || item === undefined) return "";
        if (typeof item !== "object") return String(item);
        const name =
          item.material_name ||
          item.item_name ||
          item.name ||
          item.description ||
          invMatMap[Number(item.material_id || 0)] ||
          masterMatMap[Number(item.material_master_id || 0)];

        const rec = item.received_quantity ?? item.received_qty;
        const acc = item.accepted_quantity ?? item.accepted_qty;
        const rej = item.rejected_quantity ?? item.rejected_qty;
        const ord = item.ordered_quantity ?? item.ordered_qty;
        const pend = item.pending_quantity ?? item.pending_balance_qty;
        const qcRem = item.qc_remarks;

        const parts: string[] = [];
        if (ord !== undefined) parts.push(`Ord: ${ord}`);
        if (rec !== undefined) parts.push(`Rec: ${rec}`);
        if (acc !== undefined) parts.push(`Acc: ${acc}`);
        if (rej !== undefined) parts.push(`Rej: ${rej}`);
        if (pend !== undefined) parts.push(`Pend: ${pend}`);
        if (item.quantity !== undefined && ord === undefined && rec === undefined) parts.push(`Qty: ${item.quantity}`);
        if (item.rate !== undefined) parts.push(`Rate: ${formatValuationCurrency(Number(item.rate), maskPrices)}`);

        if (item.status) parts.push(formatEnumLabel(item.status));

        if (name || parts.length > 0 || qcRem) {
          const prefix = name ? `${name}: ` : "";
          const stats = parts.join(" | ");
          const remarkPart = qcRem ? ` — QC: ${qcRem}` : "";
          return `${prefix}${stats}${remarkPart}`.trim();
        }
        return Object.entries(item)
          .filter(([k, v]) => k !== "id" && !k.endsWith("_id") && v !== null && v !== undefined && v !== "")
          .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
          .join(", ");
      })
      .filter(Boolean)
      .join("\n") || "—";
  }
  const objName = val.name || val.project_name || val.material_name || val.title;
  if (objName) return String(objName);
  const formatted = Object.entries(val)
    .filter(([k, v]) => k !== "id" && !k.endsWith("_id") && v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
    .join(", ");
  return formatted || "—";
};

const formatCellValue = (
  key: string,
  val: any,
  maskPrices: boolean,
  invMatMap: Record<number, string> = {},
  masterMatMap: Record<number, string> = {}
): string | number => {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "object") return formatObjectCell(val, maskPrices, invMatMap, masterMatMap);
  const lowerKey = key.toLowerCase();
  if (["module", "action", "event_type", "tx_type", "transaction_type", "entity_type"].includes(lowerKey)) {
    return formatEnumLabel(val);
  }
  const isMonetary =
    lowerKey.includes("rate") ||
    lowerKey.includes("price") ||
    lowerKey.includes("value") ||
    lowerKey.includes("amount") ||
    lowerKey.includes("cost") ||
    lowerKey.includes("payment");
  if (isMonetary && typeof val === "number") {
    return formatValuationCurrency(val, maskPrices);
  }
  const isIsoDateWithT = typeof val === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(val.trim());
  const isDateKey = /(?:^|_)(?:date|at|time|timestamp)$/.test(lowerKey) || lowerKey.includes("time");
  const isIsoSpaceDate = typeof val === "string" && /^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}/.test(val.trim());
  if (isIsoDateWithT || (isDateKey && isIsoSpaceDate)) {
    return formatCleanTimestamp(String(val));
  }
  return typeof val === "boolean" ? (val ? "Yes" : "No") : val;
};

const AdminMaterialReportsModal: React.FC<AdminMaterialReportsModalProps> = ({
  isOpen,
  onClose,
  initialReport = "overall_stock",
  initialProjectId = "all",
  materials,
  pos,
  inwards,
  outwards,
  dailyStocks,
  ledger,
  projectMap,
  supplierMap,
  valuationMethod = "WAC",
  maskPrices = false,
  currentActorName = "Admin",
  onRefreshData,
}) => {
  const normalizedInitial: AdminReportKey = initialReport === "site_stock" ? "overall_stock" : initialReport;
  const [selectedReport, setSelectedReport] = useState<AdminReportKey>(normalizedInitial);
  const [siteFilter, setSiteFilter] = useState<string>("all");
  const [materialFilter, setMaterialFilter] = useState<string>("all");
  const [supplierFilter, setSupplierFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [createdByFilter, setCreatedByFilter] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");

  const [apiRows, setApiRows] = useState<any[] | null>(null);
  const [dailyMovementData, setDailyMovementData] = useState<any | null>(null);
  const [isLoadingApi, setIsLoadingApi] = useState<boolean>(false);
  const [masterMaterialMap, setMasterMaterialMap] = useState<Record<number, string>>({});
  const [companyMap, setCompanyMap] = useState<Record<number, string>>({});
  const [isExporting, setIsExporting] = useState<"excel" | "pdf" | null>(null);
  const [reportPage, setReportPage] = useState(0);
  const [dmSectionPages, setDmSectionPages] = useState<Record<string, number>>({});
  const REPORT_PAGE_SIZE = 10;

  useEffect(() => {
    setReportPage(0);
    setDmSectionPages({});
  }, [isOpen, selectedReport, siteFilter, materialFilter, supplierFilter, statusFilter, createdByFilter, dateFrom, dateTo]);

  useEffect(() => {
    setSelectedReport(initialReport === "site_stock" ? "overall_stock" : initialReport);
  }, [initialReport]);

  useEffect(() => {
    if (isOpen) {
      setSiteFilter(initialProjectId === "all" || !initialProjectId ? "all" : String(initialProjectId));
    }
  }, [isOpen, initialProjectId]);

  const projectOptions = useMemo(
    () => Object.entries(projectMap).map(([id, name]) => ({ id: Number(id), name })),
    [projectMap]
  );

  const uniqueMaterialOptions = useMemo(() => {
    const seen = new Map<string, number>();
    materials.forEach((m) => {
      if (m.material_name && !seen.has(m.material_name)) {
        seen.set(m.material_name, m.id);
      }
    });
    return Array.from(seen.entries())
      .map(([name, id]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [materials]);

  const buildQueryParams = useCallback(() => {
    const selectedMatObj = uniqueMaterialOptions.find((m) => m.name === materialFilter);
    return {
      project_id: siteFilter === "all" ? "all" : Number(siteFilter),
      skipAutoProject: siteFilter === "all",
      material_id: materialFilter === "all" ? undefined : selectedMatObj?.id,
      supplier_id: supplierFilter === "all" ? undefined : Number(supplierFilter),
      movement_date: selectedReport === "daily_movement" && dateFrom ? dateFrom : undefined,
      start_date: dateFrom ? `${dateFrom}T00:00:00` : undefined,
      end_date: dateTo ? `${dateTo}T23:59:59` : undefined,
    };
  }, [siteFilter, materialFilter, supplierFilter, dateFrom, dateTo, selectedReport, uniqueMaterialOptions]);

  const loadLiveReport = useCallback(async (forceRefresh: boolean = false) => {
    if (!isOpen) return;
    setIsLoadingApi(true);
    try {
      const params = buildQueryParams();
      const { data } = await materialService.fetchInventoryReportByKey(selectedReport, {
        ...params,
        forceRefresh,
      });
      if (
        selectedReport === "daily_movement" &&
        data &&
        typeof data === "object" &&
        !Array.isArray(data) &&
        ("inward_receipts" in data ||
          "outward_dispatches" in data ||
          "total_inward_receipts" in data ||
          "total_outward_dispatches" in data)
      ) {
        setDailyMovementData(data);
        setApiRows(null);
        return;
      }
      setDailyMovementData(null);
      let extracted = extractApiRows(data);

      // When "All Project Sites" is selected on multi-project accounts, merge per-project rows if aggregate response returned only one project's slice
      const multiProjectReportKeys = new Set<AdminReportKey>([
        "low_stock_alerts",
        "combined_movement",
        "inward_report",
        "outward_report",
        "po_report",
        "daily_stock_variance",
        "audit_activity",
      ]);
      if (
        multiProjectReportKeys.has(selectedReport) &&
        siteFilter === "all" &&
        projectOptions.length > 1 &&
        materialFilter === "all" &&
        supplierFilter === "all" &&
        statusFilter === "all" &&
        !dateFrom &&
        !dateTo
      ) {
        const coveredPids = new Set(
          extracted.map((r: any) => Number(r.project_id ?? r.receiving_project_id ?? r.site_id ?? 0)).filter((id: number) => id > 0)
        );
        if (coveredPids.size > 0 && coveredPids.size < projectOptions.length) {
          const perProjectResults = await Promise.all(
            projectOptions.map((p) =>
              materialService
                .fetchInventoryReportByKey(selectedReport, { ...params, project_id: p.id, skipAutoProject: true, forceRefresh })
                .then((res) =>
                  extractApiRows(res?.data).map((row: any) => ({
                    ...row,
                    project_id: row.project_id ?? row.receiving_project_id ?? p.id,
                    project_name: row.project_name || row.receiving_project_name || p.name,
                  }))
                )
                .catch(() => [])
            )
          );
          const getRowDedupeKey = (r: any): string => {
            if (selectedReport === "audit_activity") {
              return String(r.id ?? `${r.event_time || r.created_at || ""}::${r.action || ""}::${r.document_number || r.document_id || ""}::${r.project_id || ""}`);
            }
            if (selectedReport === "inward_report") {
              return String(r.grn_id || r.id || r.grn_number || r.receipt_no || JSON.stringify(r));
            }
            if (selectedReport === "outward_report") {
              return String(r.issue_id || r.id || r.issue_number || r.issue_slip_no || JSON.stringify(r));
            }
            if (selectedReport === "po_report") {
              return String(r.po_id || r.id || r.po_number || JSON.stringify(r));
            }
            return `${Number(r.project_id ?? r.site_id ?? 0)}::${Number(r.material_id || r.material_master_id || 0)}::${r.material_code || r.material_name || r.id || ""}`;
          };
          const merged = [...extracted];
          const seen = new Set(merged.map(getRowDedupeKey));
          perProjectResults.flat().forEach((row: any) => {
            const key = getRowDedupeKey(row);
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(row);
            }
          });
          extracted = merged;
        }
      }

      if (Array.isArray(data) || extracted.length > 0) {
        setApiRows(extracted);
      } else {
        setApiRows(null);
      }
    } catch {
      setDailyMovementData(null);
      setApiRows(null);
    } finally {
      setIsLoadingApi(false);
    }
  }, [isOpen, selectedReport, buildQueryParams, siteFilter, projectOptions, materialFilter, supplierFilter, statusFilter, dateFrom, dateTo]);

  useEffect(() => {
    setApiRows(null);
    setDailyMovementData(null);
  }, [selectedReport]);

  useEffect(() => {
    loadLiveReport(false);
  }, [loadLiveReport]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    masterService
      .getEntities("materials")
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res?.items || res?.data || [];
        const map: Record<number, string> = {};
        list.forEach((m: any) => {
          const id = Number(m?.id);
          const name = m?.title || m?.name || m?.material_name || "";
          if (id > 0 && name) map[id] = name;
        });
        setMasterMaterialMap(map);
      })
      .catch(() => { });
    materialService
      .getCompanyOptions()
      .then((opts) => {
        if (!active) return;
        const map: Record<number, string> = {};
        opts.forEach((c) => {
          if (c.id > 0 && c.name) map[c.id] = c.name;
        });
        setCompanyMap(map);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const fallbackPayload = useMemo((): { title: string; columns: string[]; rows: any[][] } => {
    const pid = siteFilter === "all" ? null : Number(siteFilter);
    const matMatch = (name?: string) => materialFilter === "all" || (name || "").toLowerCase() === materialFilter.toLowerCase();

    switch (selectedReport) {
      case "overall_stock":
      case "site_stock": {
        const grouped: Record<string, { code: string; name: string; unit: string; sites: Set<string>; qty: number; val: number }> = {};
        materials
          .filter((m) => (!pid || m.project_id === pid) && matMatch(m.material_name))
          .forEach((m) => {
            const k = (m.material_name || "").toLowerCase();
            const v = computeMaterialValuation(m, inwards, valuationMethod);
            if (!grouped[k]) {
              grouped[k] = {
                code: m.material_code || `MAT-${m.id}`,
                name: m.material_name,
                unit: m.unit_name || m.unit || "Units",
                sites: new Set(),
                qty: 0,
                val: 0,
              };
            }
            grouped[k].sites.add(projectMap[m.project_id] || "—");
            grouped[k].qty += Number(m.remaining_stock || 0);
            grouped[k].val += v.totalValue;
          });
        return {
          title: "Stock Summary Report",
          columns: ["Code", "Material Name", "Sites", "Unit", "Total Balance", `Avg Rate (${valuationMethod})`, "Total Valuation"],
          rows: Object.values(grouped).map((g) => [
            g.code,
            g.name,
            Array.from(g.sites).join(", "),
            g.unit,
            g.qty,
            formatValuationCurrency(g.qty > 0 ? g.val / g.qty : 0, maskPrices),
            formatValuationCurrency(g.val, maskPrices),
          ]),
        };
      }

      case "low_stock_alerts":
        return {
          title: "Low Stock Alerts Report",
          columns: ["Site", "Material", "Code", "Remaining", "Min Threshold", "Shortfall", "Status"],
          rows: materials
            .filter((m) => {
              const rem = Number(m.remaining_stock ?? 0);
              const minLvl = Number(m.minimum_stock_level ?? (m as any).min_stock_level ?? (m as any).threshold ?? 0);
              return (!pid || Number(m.project_id) === Number(pid)) && matMatch(m.material_name) && rem <= minLvl;
            })
            .map((m) => {
              const rem = Number(m.remaining_stock ?? 0);
              const minLvl = Number(m.minimum_stock_level ?? (m as any).min_stock_level ?? (m as any).threshold ?? 0);
              return [
                projectMap[m.project_id] || `Site #${m.project_id}`,
                m.material_name,
                m.material_code || `MAT-${m.id}`,
                rem,
                minLvl,
                Math.max(0, minLvl - rem),
                rem <= 0 ? "OUT OF STOCK" : "LOW STOCK",
              ];
            }),
        };

      case "batch_inventory":
        return {
          title: "Batch Inventory Report",
          columns: ["Site", "Material", "Supplier", "Purchased Qty", "Remaining Qty", "Rate", "Stock Value"],
          rows: materials
            .filter((m) => (!pid || m.project_id === pid) && matMatch(m.material_name))
            .map((m) => {
              const v = computeMaterialValuation(m, inwards, valuationMethod);
              return [
                projectMap[m.project_id] || "—",
                m.material_name,
                m.supplier_name || supplierMap[m.supplier_id] || "—",
                m.quantity_purchased || 0,
                m.remaining_stock || 0,
                formatValuationCurrency(m.purchase_rate || 0, maskPrices),
                formatValuationCurrency(v.totalValue, maskPrices),
              ];
            }),
        };

      case "po_report":
        return {
          title: "PO Fulfillment Report",
          columns: ["PO #", "Type", "Site", "Supplier", "Materials", "Ordered Qty", "Received Qty", "Total Amount", "Status"],
          rows: pos
            .filter((p) => !pid || p.project_id === pid)
            .map((p) => {
              const recQty = p.items?.reduce((s, it) => s + (it.received_qty || 0), 0) || (p.status === "COMPLETED" ? p.quantity : 0);
              return [
                p.po_number || `PO-${p.id}`,
                p.po_type || (p.project_id ? "SITE_WISE" : "COMMON"),
                p.project_id ? projectMap[p.project_id] || "—" : "Company-wide",
                p.supplier_name || supplierMap[p.supplier_id] || "—",
                p.material_name,
                p.quantity,
                recQty,
                formatValuationCurrency(p.total_amount, maskPrices),
                p.status,
              ];
            }),
        };

      case "inward_report":
        return {
          title: "GRN / Inward Register",
          columns: ["Receipt No.", "Challan No.", "Delivery Date", "Site", "Supplier", "Items", "Total Amount", "Inspection", "Status"],
          rows: inwards
            .filter((i) => !pid || i.receiving_project_id === pid)
            .map((i) => [
              i.receipt_no,
              i.challan_no,
              i.delivery_date,
              projectMap[i.receiving_project_id] || "—",
              supplierMap[i.supplier_id] || "—",
              i.items.map((x) => `${x.material_name}: Rec ${x.received_qty} | Acc ${x.accepted_quantity ?? x.received_qty} | Rej ${x.rejected_quantity ?? 0}${x.qc_remarks ? ` — QC: ${x.qc_remarks}` : ""}`).join("\n"),
              formatValuationCurrency(i.total_amount, maskPrices),
              i.inspection_status,
              i.status,
            ]),
        };

      case "outward_report":
        return {
          title: "Issue / Outward Register",
          columns: ["Issue Slip", "Date", "Site", "Issued To", "Purpose", "Items Issued", "Total Value", "Status"],
          rows: outwards
            .filter((o) => !pid || o.project_id === pid)
            .map((o) => [
              o.issue_slip_no,
              o.issue_date,
              projectMap[o.project_id] || "—",
              o.issued_to,
              o.purpose,
              o.items.map((x) => `${x.material_name} (${x.issue_qty})`).join(", "),
              formatValuationCurrency(o.total_value, maskPrices),
              o.status,
            ]),
        };

      case "daily_stock_variance":
        return {
          title: "Daily Stock Variance Report",
          columns: ["Date", "Site", "Material", "Opening", "Expected", "Adjustment", "Closing", "Notes"],
          rows: dailyStocks
            .filter((d) => {
              const resolvedMatName =
                d.material_name && !/^Material #\d+$/i.test(d.material_name.trim())
                  ? d.material_name
                  : invMaterialMap[Number(d.material_id)] ||
                    masterMaterialMap[Number((d as any).material_master_id || d.material_id)] ||
                    d.material_name;
              return (!pid || d.project_id === pid) && matMatch(resolvedMatName);
            })
            .map((d) => {
              const resolvedMatName =
                d.material_name && !/^Material #\d+$/i.test(d.material_name.trim())
                  ? d.material_name
                  : invMaterialMap[Number(d.material_id)] ||
                    masterMaterialMap[Number((d as any).material_master_id || d.material_id)] ||
                    d.material_name ||
                    "—";
              return [
                d.date,
                projectMap[d.project_id] || "—",
                resolvedMatName,
                d.opening_stock,
                Number(d.opening_stock) + Number(d.inward_qty) - Number(d.outward_qty),
                d.adjustment_qty || 0,
                d.closing_stock,
                d.notes || "—",
              ];
            }),
        };

      case "supplier_stock": {
        const bySupplier: Record<string, { supplier: string; materials: number; qty: number; val: number; pending: number }> = {};
        materials
          .filter((m) => (!pid || m.project_id === pid) && matMatch(m.material_name))
          .forEach((m) => {
            const sName = m.supplier_name || supplierMap[m.supplier_id] || "—";
            if (!bySupplier[sName]) bySupplier[sName] = { supplier: sName, materials: 0, qty: 0, val: 0, pending: 0 };
            const v = computeMaterialValuation(m, inwards, valuationMethod);
            bySupplier[sName].materials += 1;
            bySupplier[sName].qty += Number(m.remaining_stock || 0);
            bySupplier[sName].val += v.totalValue;
            bySupplier[sName].pending += Number((m as any).payment_pending || 0);
          });
        return {
          title: "Supplier Stock Report",
          columns: ["Supplier Name", "Catalog Items", "Total Stock Qty", "Stock Valuation", "Pending Payables"],
          rows: Object.values(bySupplier).map((s) => [
            s.supplier,
            s.materials,
            s.qty,
            formatValuationCurrency(s.val, maskPrices),
            formatValuationCurrency(s.pending, maskPrices),
          ]),
        };
      }

      case "daily_movement":
        return {
          title: "Daily Movement Report",
          columns: ["Date", "Site", "Material", "Opening", "Inward", "Outward", "Adjustment", "Closing", "Closing Value", "Source"],
          rows: dailyStocks
            .filter((d) => {
              const resolvedMatName =
                d.material_name && !/^Material #\d+$/i.test(d.material_name.trim())
                  ? d.material_name
                  : invMaterialMap[Number(d.material_id)] ||
                    masterMaterialMap[Number((d as any).material_master_id || d.material_id)] ||
                    d.material_name;
              return (!pid || d.project_id === pid) && matMatch(resolvedMatName);
            })
            .map((d) => {
              const resolvedMatName =
                d.material_name && !/^Material #\d+$/i.test(d.material_name.trim())
                  ? d.material_name
                  : invMaterialMap[Number(d.material_id)] ||
                    masterMaterialMap[Number((d as any).material_master_id || d.material_id)] ||
                    d.material_name ||
                    "—";
              return [
                d.date,
                projectMap[d.project_id] || "—",
                resolvedMatName,
                d.opening_stock,
                d.inward_qty,
                d.outward_qty,
                d.adjustment_qty || 0,
                d.closing_stock,
                formatValuationCurrency(d.closing_value, maskPrices),
                d.entry_source,
              ];
            }),
        };

      case "material_lifecycle":
        return {
          title: "Movement Register / Lifecycle Report",
          columns: ["Date & Time (IST)", "Material", "Site", "Transaction", "Ref No.", "In Qty", "Out Qty", "Balance", "Notes"],
          rows: ledger
            .filter((l) => (!pid || l.project_id === pid) && matMatch(l.material_name))
            .map((l) => [
              new Date(l.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
              l.material_name,
              projectMap[l.project_id] || "—",
              formatEnumLabel(l.tx_type),
              l.ref_no,
              l.in_qty,
              l.out_qty,
              l.running_balance,
              l.notes || "—",
            ]),
        };

      case "combined_movement":
        return {
          title: "Combined Movement Reconciliation",
          columns: ["Site", "Material", "Total Ordered (PO)", "Total Purchased/Inward", "Total Used/Outward", "Remaining Balance", "Valuation"],
          rows: materials
            .filter((m) => (!pid || m.project_id === pid) && matMatch(m.material_name))
            .map((m) => {
              const poOrdered = pos
                .filter((p) => (p.project_id === m.project_id || !p.project_id) && p.material_id === m.id && p.status !== "CANCELLED")
                .reduce((s, p) => s + Number(p.quantity || 0), 0);
              const val = computeMaterialValuation(m, inwards, valuationMethod);
              return [
                projectMap[m.project_id] || "—",
                m.material_name,
                poOrdered,
                m.quantity_purchased || 0,
                m.quantity_used || 0,
                m.remaining_stock || 0,
                formatValuationCurrency(val.totalValue, maskPrices),
              ];
            }),
        };

      case "audit_activity":
        return {
          title: "Inventory Audit Trail Report",
          columns: ["Timestamp (IST)", "User", "Action / Tx", "Ref No.", "Site", "Material", "Notes"],
          rows: ledger
            .filter((l) => (!pid || l.project_id === pid) && matMatch(l.material_name))
            .map((l) => [
              new Date(l.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
              l.user_name || currentActorName,
              l.tx_type,
              l.ref_no,
              projectMap[l.project_id] || "—",
              l.material_name,
              l.notes || "—",
            ]),
        };
    }
  }, [selectedReport, siteFilter, materialFilter, materials, pos, inwards, outwards, dailyStocks, ledger, projectMap, supplierMap, valuationMethod, maskPrices]);

  const invMaterialMap = useMemo(() => {
    const map: Record<number, string> = {};
    materials.forEach((m) => {
      if (m.id && m.material_name) map[Number(m.id)] = m.material_name;
      if (m.material_master_id && m.material_name && !map[Number(m.material_master_id)]) {
        map[Number(m.material_master_id)] = m.material_name;
      }
    });
    return map;
  }, [materials]);

  const poNumberMap = useMemo(() => {
    const map: Record<number, string> = {};
    pos.forEach((p) => {
      if (p.id) map[Number(p.id)] = p.po_number || `PO-${String(p.id).padStart(4, "0")}`;
    });
    return map;
  }, [pos]);

  const dailyMovementFiltered = useMemo(() => {
    if (selectedReport !== "daily_movement" || !dailyMovementData) return null;
    const rawInwards: any[] = Array.isArray(dailyMovementData.inward_receipts)
      ? dailyMovementData.inward_receipts
      : [];
    const rawOutwards: any[] = Array.isArray(dailyMovementData.outward_dispatches)
      ? dailyMovementData.outward_dispatches
      : [];
    const actorQ = createdByFilter.trim().toLowerCase();
    const targetMat = materialFilter !== "all" ? materialFilter.trim().toLowerCase() : "";
    const targetSupId = supplierFilter !== "all" ? Number(supplierFilter) : 0;
    const targetStatus = statusFilter !== "all" ? statusFilter.toUpperCase() : "";

    const inwardsList = rawInwards.filter((r) => {
      if (actorQ) {
        const text = [
          r.grn_number,
          r.receipt_no,
          r.project_name,
          r.project_id ? projectMap[Number(r.project_id)] : "",
          r.supplier_name,
          r.created_by_name,
          r.verified_by_name,
          r.created_by,
          ...(Array.isArray(r.items) ? r.items.map((it: any) => it?.material_name || "") : []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!text.includes(actorQ)) return false;
      }
      if (targetSupId && Number(r.supplier_id || 0) > 0 && Number(r.supplier_id) !== targetSupId) return false;
      if (targetStatus && r.status && !String(r.status).toUpperCase().includes(targetStatus)) return false;
      if (targetMat && Array.isArray(r.items)) {
        const match = r.items.some((it: any) => String(it?.material_name || "").trim().toLowerCase() === targetMat);
        if (!match) return false;
      }
      return true;
    });

    const outwardsList = rawOutwards.filter((r) => {
      const mName = String(
        (r.material_name && !/^Material #\d+$/i.test(String(r.material_name).trim()) ? r.material_name : "") ||
          invMaterialMap[Number(r.material_id || 0)] ||
          masterMaterialMap[Number(r.material_master_id || r.material_id || 0)] ||
          r.material_name ||
          ""
      );
      if (actorQ) {
        const text = [
          r.issue_number,
          r.issue_slip_no,
          r.project_name,
          r.project_id ? projectMap[Number(r.project_id)] : "",
          mName,
          r.created_by_name,
          r.issued_to,
          r.created_by,
          r.issue_type,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!text.includes(actorQ)) return false;
      }
      if (targetMat && mName.trim().toLowerCase() !== targetMat) return false;
      if (targetStatus) {
        const st = String(r.status || r.issue_type || "").toUpperCase();
        if (st && !st.includes(targetStatus)) return false;
      }
      return true;
    });

    return { summary: dailyMovementData, inwardsList, outwardsList };
  }, [selectedReport, dailyMovementData, createdByFilter, materialFilter, supplierFilter, statusFilter, invMaterialMap]);

  const reportPayload = useMemo(() => {
    if (dailyMovementFiltered) {
      const dm = dailyMovementFiltered.summary;
      const siteLabel = dm.project_name || (dm.project_id ? projectMap[Number(dm.project_id)] : "") || "All Project Sites";
      const exportRows: Array<Array<string | number>> = [
        ...dailyMovementFiltered.inwardsList.map((r: any) => [
          "Inward Receipt (GRN)",
          r.grn_number || `GRN-${r.grn_id || r.id || "—"}`,
          dm.date || "—",
          r.project_name || (r.project_id ? projectMap[Number(r.project_id)] : "") || siteLabel,
          r.items_count !== undefined ? `${r.items_count} Item(s)` : "—",
          r.total_quantity ?? "—",
          r.total_value !== undefined ? formatValuationCurrency(Number(r.total_value), maskPrices) : "—",
          r.created_by_name || "—",
          r.verified_by_name || "—",
        ]),
        ...dailyMovementFiltered.outwardsList.map((r: any) => [
          "Outward Dispatch (MIN)",
          r.issue_number || `MIN-${r.issue_id || r.id || "—"}`,
          dm.date || "—",
          r.project_name || (r.project_id ? projectMap[Number(r.project_id)] : "") || siteLabel,
          r.material_name || invMaterialMap[Number(r.material_id || 0)] || "—",
          r.quantity ?? r.issued_quantity ?? "—",
          r.total_value !== undefined
            ? formatValuationCurrency(Number(r.total_value), maskPrices)
            : r.value !== undefined
              ? formatValuationCurrency(Number(r.value), maskPrices)
              : "—",
          r.created_by_name || "—",
          r.issued_to || formatEnumLabel(r.issue_type) || "—",
        ]),
      ];
      return {
        title: "Daily Movement Report",
        columns: ["Movement Type", "Document No.", "Date", "Site", "Material / Items", "Quantity", "Value", "Created By", "Verified By / Issued To"],
        rows: exportRows,
        isLiveApi: true,
      };
    }
    if (!apiRows) {
      const searchQ = createdByFilter.trim().toLowerCase();
      if (!searchQ) return { ...fallbackPayload, isLiveApi: false };
      return {
        ...fallbackPayload,
        rows: fallbackPayload.rows.filter((r) =>
          r.some((cell) => String(cell ?? "").toLowerCase().includes(searchQ))
        ),
        isLiveApi: false,
      };
    }
    if (apiRows.length === 0) {
      return { title: fallbackPayload.title, columns: fallbackPayload.columns, rows: [], isLiveApi: true };
    }
    const rawKeys = Object.keys(apiRows[0]);
    const keySet = new Set(rawKeys);
    const resolvableNameKeys = new Set([
      "project_id",
      "receiving_project_id",
      "from_project_id",
      "to_project_id",
      "supplier_id",
      "material_id",
      "material_master_id",
      "po_id",
      "purchase_order_id",
      "company_id",
    ]);

    const shouldSkipKey = (k: string): boolean => {
      if (k === "id") return true;
      if (k === "project_id" && apiRows.some((r) => Boolean(r.project_name || r.site_name))) return true;
      if (k === "receiving_project_id" && keySet.has("receiving_project_name")) return true;
      if (k === "from_project_id" && keySet.has("from_project_name")) return true;
      if (k === "to_project_id" && keySet.has("to_project_name")) return true;
      if (k === "supplier_id" && (keySet.has("supplier_name") || keySet.has("vendor_name"))) return true;
      if ((k === "material_id" || k === "material_master_id") && keySet.has("material_name")) return true;
      if (k === "material_master_id" && keySet.has("material_id")) return true;
      if ((k === "po_id" || k === "purchase_order_id") && (keySet.has("po_number") || keySet.has("po_no"))) return true;
      if (k === "company_id" && keySet.has("company_name")) return true;
      if (resolvableNameKeys.has(k)) return false;
      if (k.endsWith("_id") || k.endsWith("_by_id")) return true;
      return false;
    };

    const displayKeys = rawKeys.filter((k) => !shouldSkipKey(k));

    const headerLabel = (k: string): string => {
      const labelMap: Record<string, string> = {
        project_id: "PROJECT",
        receiving_project_id: "RECEIVING PROJECT",
        from_project_id: "FROM PROJECT",
        to_project_id: "TO PROJECT",
        supplier_id: "SUPPLIER",
        material_id: "MATERIAL NAME",
        material_master_id: "MATERIAL NAME",
        po_id: "PO NUMBER",
        purchase_order_id: "PO NUMBER",
        company_id: "COMPANY",
      };
      return labelMap[k] || k.replace(/_/g, " ").toUpperCase();
    };

    const resolveAssociatedSitesForRow = (row: any): string => {
      const pid = Number(row.project_id ?? row.site_id ?? 0);
      const explicit = row.project_name || row.site_name || (typeof row.site === "string" ? row.site : row.site?.name) || (pid > 0 ? projectMap[pid] : "");
      if (explicit && !/^all(\s+sites|\s+projects)?$/i.test(String(explicit).trim())) {
        return String(explicit);
      }
      const matId = Number(row.material_id || 0);
      const masterId = Number(row.material_master_id || 0);
      const matName = String(row.material_name || "").trim().toLowerCase();
      const matched = materials.filter((m) =>
        (matId > 0 && Number(m.id) === matId) ||
        (masterId > 0 && Number(m.material_master_id) === masterId) ||
        (matName && (m.material_name || "").trim().toLowerCase() === matName)
      );
      const entries = matched
        .map((m) => {
          const sName = projectMap[Number(m.project_id)];
          if (!sName) return "";
          const qty = m.remaining_stock !== undefined ? ` (${m.remaining_stock} ${m.unit_name || m.unit || ""})`.trimEnd() : "";
          return matched.length > 1 ? `${sName}${qty ? " " + qty : ""}` : sName;
        })
        .filter(Boolean);
      const unique = Array.from(new Set(entries));
      return unique.length > 0 ? unique.join(", ") : (pid > 0 ? (projectMap[pid] || "—") : "All Sites");
    };

    const resolveCell = (row: any, k: string): string | number => {
      const val = row[k];
      if ((k === "opening_stock" || k === "opening_balance") && Number(val) === 0) {
        const closingStock =
          row.closing_stock ?? row.closing_balance ?? row.current_stock ?? row.remaining_balance;
        const inwardQty =
          row.total_inward ??
          row.total_inward_quantity ??
          row.total_purchased ??
          row.total_purchased_quantity ??
          row.quantity_purchased ??
          row.inward_qty ??
          row.inward_quantity ??
          0;
        const outwardQty =
          row.total_outward ??
          row.total_outward_quantity ??
          row.total_used ??
          row.total_used_quantity ??
          row.quantity_used ??
          row.outward_qty ??
          row.outward_quantity ??
          0;
        const adjustments = row.net_adjustments ?? row.adjustment_qty ?? row.total_adjustments ?? 0;
        if (closingStock !== undefined && (Number(inwardQty) !== 0 || Number(outwardQty) !== 0 || Number(adjustments) !== 0)) {
          return Number(closingStock) - Number(inwardQty) + Number(outwardQty) - Number(adjustments);
        }
      }
      if (k === "project_id" || k === "project_name" || k === "site_name" || k === "site") {
        return resolveAssociatedSitesForRow(row);
      }
      if (k === "receiving_project_id") {
        return row.receiving_project_name || projectMap[Number(val)] || "—";
      }
      if (k === "from_project_id") {
        return row.from_project_name || projectMap[Number(val)] || "—";
      }
      if (k === "to_project_id") {
        return row.to_project_name || projectMap[Number(val)] || "—";
      }
      if (k === "supplier_id") {
        return row.supplier_name || row.vendor_name || supplierMap[Number(val)] || "—";
      }
      if (k === "material_id" || k === "material_master_id") {
        const cleanMatName =
          row.material_name && !/^Material #\d+$/i.test(String(row.material_name).trim())
            ? row.material_name
            : "";
        return (
          cleanMatName ||
          invMaterialMap[Number(row.material_id || val)] ||
          masterMaterialMap[Number(row.material_master_id || row.material_id || val)] ||
          row.material_name ||
          "—"
        );
      }
      if (k === "material_name") {
        const rawStr = String(val || "").trim();
        if (rawStr && !/^Material #\d+$/i.test(rawStr)) return rawStr;
        return (
          invMaterialMap[Number(row.material_id || 0)] ||
          masterMaterialMap[Number(row.material_master_id || row.material_id || 0)] ||
          rawStr ||
          "—"
        );
      }
      if (k === "po_id" || k === "purchase_order_id") {
        return row.po_number || poNumberMap[Number(val)] || (val ? `PO-${String(val).padStart(4, "0")}` : "Direct");
      }
      if (k === "company_id") {
        return row.company_name || companyMap[Number(val)] || "—";
      }
      if ((k === "sites" || k === "projects") && Array.isArray(val)) {
        const resolved = val
          .map((item: any) =>
            typeof item === "object"
              ? item?.project_name || item?.name || projectMap[Number(item?.project_id ?? item?.id)]
              : projectMap[Number(item)] || String(item)
          )
          .filter(Boolean);
        return resolved.length > 0 ? resolved.join(", ") : "—";
      }
      return formatCellValue(k, val, maskPrices, invMaterialMap, masterMaterialMap);
    };

    const filteredApiRows = apiRows.filter((row) => {
      if (siteFilter !== "all") {
        const targetSiteName = String(projectMap[Number(siteFilter)] || "").trim().toLowerCase();
        const rowPid = Number(row.project_id ?? row.receiving_project_id ?? row.site_id ?? 0);
        const rowSiteName = String(
          row.project_name || row.receiving_project_name || row.site_name || projectMap[rowPid] || ""
        )
          .trim()
          .toLowerCase();
        if (rowPid > 0 && rowPid !== Number(siteFilter)) return false;
        if (rowPid === 0 && targetSiteName && rowSiteName && rowSiteName !== targetSiteName) return false;
      }
      if (materialFilter !== "all") {
        const targetMat = materialFilter.trim().toLowerCase();
        const rowMatName = String(
          row.material_name ||
          invMaterialMap[Number(row.material_id || 0)] ||
          masterMaterialMap[Number(row.material_master_id || 0)] ||
          ""
        )
          .trim()
          .toLowerCase();
        const hasItemMatch =
          Array.isArray(row.items) &&
          row.items.some((it: any) => String(it?.material_name || "").trim().toLowerCase() === targetMat);
        if (!hasItemMatch && rowMatName !== targetMat) return false;
      }
      if (supplierFilter !== "all") {
        const sid = Number(row.supplier_id || 0);
        const sName = String(row.supplier_name || row.vendor_name || supplierMap[sid] || "").toLowerCase();
        const targetName = String(supplierMap[Number(supplierFilter)] || "").toLowerCase();
        if (sid > 0 && sid !== Number(supplierFilter)) return false;
        if (sid === 0 && targetName && sName && sName !== targetName) return false;
      }
      if (statusFilter !== "all") {
        const rowStatus = String(row.status || row.alert_type || row.review_outcome || "").toUpperCase();
        if (rowStatus && !rowStatus.includes(statusFilter.toUpperCase())) return false;
      }
      if (createdByFilter.trim()) {
        const q = createdByFilter.trim().toLowerCase();
        const resolvedSite = resolveAssociatedSitesForRow(row);
        const resolvedMat =
          (row.material_name && !/^Material #\d+$/i.test(String(row.material_name).trim())
            ? row.material_name
            : "") ||
          invMaterialMap[Number(row.material_id || 0)] ||
          masterMaterialMap[Number(row.material_master_id || row.material_id || 0)] ||
          "";
        const resolvedSup =
          row.supplier_name || row.vendor_name || supplierMap[Number(row.supplier_id || 0)] || "";
        const itemsText = Array.isArray(row.items)
          ? row.items
              .map((it: any) =>
                `${it?.material_name || ""} ${it?.status || ""} ${it?.qc_remarks || ""}`.trim()
              )
              .join(" ")
          : "";
        const searchableText = [
          row.created_by,
          row.created_by_name,
          row.user_name,
          row.requested_by,
          row.approved_by,
          row.verified_by_name,
          row.actor_name,
          row.issued_to,
          row.purpose,
          row.details,
          row.remarks,
          row.material_code,
          resolvedMat,
          resolvedSite,
          resolvedSup,
          row.po_number,
          row.grn_number,
          row.receipt_no,
          row.issue_number,
          row.issue_slip_no,
          row.document_number,
          row.challan_no,
          row.challan_number,
          row.status,
          row.action,
          row.module,
          itemsText,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!searchableText.includes(q)) return false;
      }
      return true;
    });

    const hasSiteCol = displayKeys.some((k) => ["project_id", "project_name", "site_name", "site", "sites", "projects"].includes(k));
    const finalDisplayKeys = !hasSiteCol && materials.length > 0 ? ["__associated_site", ...displayKeys] : displayKeys;
    const finalColumns = finalDisplayKeys.map((k) => (k === "__associated_site" ? "SITE / PROJECT" : headerLabel(k)));
    const finalRows = filteredApiRows.map((row) =>
      finalDisplayKeys.map((k) => (k === "__associated_site" ? resolveAssociatedSitesForRow(row) : resolveCell(row, k)))
    );
    return {
      title: fallbackPayload.title,
      columns: finalColumns,
      rows: finalRows,
      isLiveApi: true,
    };
  }, [dailyMovementFiltered, apiRows, fallbackPayload, maskPrices, materials, projectMap, supplierMap, invMaterialMap, masterMaterialMap, poNumberMap, companyMap, siteFilter, materialFilter, supplierFilter, statusFilter, createdByFilter, selectedReport]);



  const handleExportExcel = async () => {
    setIsExporting("excel");
    try {
      materialService.exportAdminReportExcel(reportPayload.title, reportPayload.columns, reportPayload.rows);
      toast.success("Excel exported successfully!");
    } catch (err: any) {
      toast.error(formatApiError(err, "Failed to export Excel report."));
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setIsExporting("pdf");
    try {
      materialService.exportAdminReportPdf(reportPayload.title, scopeLabel, reportPayload.columns, reportPayload.rows);
      toast.success("PDF exported successfully!");
    } catch (err: any) {
      toast.error(formatApiError(err, "Failed to export PDF report."));
    } finally {
      setIsExporting(null);
    }
  };

  if (!isOpen) return null;

  const scopeLabel = siteFilter === "all" ? "All Sites (Company-Wide)" : projectMap[Number(siteFilter)] || "—";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">Material & Inventory Report Center (12 Reports)</h2>
              <p className="text-xs text-slate-500">Live inventory reports with site, material & date filters and Excel/PDF export</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200/50 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 min-h-0 overflow-hidden flex-col lg:flex-row">
          {/* Sidebar list of 12 Inventory Report APIs */}
          <div className="shrink-0 lg:w-64 xl:w-72 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 p-2.5 lg:p-3 flex flex-row lg:flex-col gap-1.5 overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto">
            {REPORT_DEFS.map((rep) => (
              <button
                key={rep.key}
                type="button"
                onClick={() => setSelectedReport(rep.key)}
                className={`shrink-0 lg:shrink lg:w-full text-left px-3 py-2 lg:px-3.5 lg:py-2.5 rounded-xl transition-all whitespace-nowrap lg:whitespace-normal ${selectedReport === rep.key
                  ? "bg-primary text-white shadow-md shadow-primary/20"
                  : "hover:bg-white text-slate-700"
                  }`}
              >
                <p className="text-xs font-bold">{rep.title}</p>
                <p className={`hidden lg:block text-[10px] mt-0.5 truncate ${selectedReport === rep.key ? "text-blue-100" : "text-slate-400"}`}>
                  {rep.subtitle}
                </p>
              </button>
            ))}
          </div>

          {/* Main preview & export */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden p-3 sm:p-5 space-y-3">
            <div className="space-y-3 relative z-20 overflow-visible">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="min-w-0">
                  <CustomSelect
                    value={siteFilter}
                    onChange={(val) => setSiteFilter(String(val || "all"))}
                    options={[
                      { id: "all", label: "All Project Sites" },
                      ...projectOptions.map((p) => ({ id: String(p.id), label: p.name })),
                    ]}
                    placeholder="All Project Sites"
                    placement="bottom"
                    maxHeight="max-h-44"
                  />
                </div>
                <div className="min-w-0">
                  <CustomSelect
                    value={materialFilter}
                    onChange={(val) => setMaterialFilter(String(val || "all"))}
                    options={[
                      { id: "all", label: "All Materials" },
                      ...uniqueMaterialOptions.map((m) => ({ id: m.name, label: m.name })),
                    ]}
                    placeholder="All Materials"
                    placement="bottom"
                    maxHeight="max-h-44"
                  />
                </div>
                <div className="min-w-0">
                  <CustomSelect
                    value={supplierFilter}
                    onChange={(val) => setSupplierFilter(String(val || "all"))}
                    options={[
                      { id: "all", label: "All Suppliers" },
                      ...Object.entries(supplierMap).map(([id, name]) => ({ id: String(id), label: name })),
                    ]}
                    placeholder="All Suppliers"
                    placement="bottom"
                    maxHeight="max-h-44"
                  />
                </div>
                <div className="min-w-0">
                  <CustomSelect
                    value={statusFilter}
                    onChange={(val) => setStatusFilter(String(val || "all"))}
                    options={[
                      { id: "all", label: "All Statuses" },
                      { id: "APPROVED", label: "Approved" },
                      { id: "POSTED", label: "Posted" },
                      { id: "DRAFT", label: "Draft" },
                      { id: "PENDING", label: "Pending" },
                      { id: "PARTIALLY_RECEIVED", label: "Partially Received" },
                      { id: "FULLY_RECEIVED", label: "Fully Received" },
                      { id: "CANCELLED", label: "Cancelled" },
                    ]}
                    placeholder="All Statuses"
                    placement="bottom"
                    maxHeight="max-h-44"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={createdByFilter}
                    onChange={(e) => setCreatedByFilter(e.target.value)}
                    placeholder="Search material, ref, site or user..."
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 w-52 sm:w-64 outline-none focus:border-primary"
                    title="Search report rows by keyword, material, reference, or user"
                  />
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-primary"
                    title="From Date"
                  />
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-primary"
                    title="To Date"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await Promise.all([
                        Promise.resolve(onRefreshData?.()),
                        loadLiveReport(true),
                      ]);
                      toast.success("Report data refreshed.");
                    }}
                    disabled={isLoadingApi}
                    className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
                    title="Refresh Report"
                  >
                    <RefreshCw className={`w-4 h-4 ${isLoadingApi ? "animate-spin text-primary" : ""}`} />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={handleExportExcel}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <FileSpreadsheet className="w-4 h-4" /> {isExporting === "excel" ? "Exporting..." : "Export Excel"}
                  </button>
                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={handleExportPdf}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <FileText className="w-4 h-4" /> {isExporting === "pdf" ? "Exporting..." : "Export PDF"}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-[240px] border border-slate-200 rounded-2xl overflow-hidden flex flex-col relative">
              {isLoadingApi && (
                <div className="sticky top-0 left-0 right-0 bg-blue-50/95 border-b border-blue-100 px-4 py-2 text-xs font-bold text-blue-700 flex items-center gap-2 z-20">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Loading live report data from server...
                </div>
              )}
              {dailyMovementFiltered ? (
                <div className="flex-1 overflow-auto p-4 sm:p-5 space-y-5 bg-slate-50/40">
                  {(() => {
                    const dm = dailyMovementFiltered.summary;
                    const siteLabel =
                      dm.project_name ||
                      (dm.project_id ? projectMap[Number(dm.project_id)] : "") ||
                      "All Project Sites";
                    const netQty = Number(dm.net_quantity_change ?? 0);
                    const netVal = Number(dm.net_value_change ?? 0);
                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-3 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-800">
                              Date: {dm.date || "—"}
                            </span>
                            <span className="px-3 py-1 rounded-lg bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700">
                              Scope: {siteLabel}
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-slate-500">
                            {dailyMovementFiltered.inwardsList.length} Inward Receipt(s) &bull; {dailyMovementFiltered.outwardsList.length} Outward Dispatch(es)
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div className="bg-white rounded-2xl border border-emerald-200/80 p-3.5 shadow-xs">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">Total Inward Receipts</p>
                            <p className="text-xl font-black text-slate-900 mt-1">{Number(dm.total_inward_receipts ?? 0).toLocaleString("en-IN")} GRNs</p>
                            <div className="mt-1.5 flex items-center justify-between text-xs font-bold text-slate-600">
                              <span>Qty: {Number(dm.total_inward_quantity ?? 0).toLocaleString("en-IN")}</span>
                              <span className="text-emerald-700">{formatValuationCurrency(Number(dm.total_inward_value ?? 0), maskPrices)}</span>
                            </div>
                          </div>

                          <div className="bg-white rounded-2xl border border-amber-200/80 p-3.5 shadow-xs">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700">Total Outward Dispatches</p>
                            <p className="text-xl font-black text-slate-900 mt-1">{Number(dm.total_outward_dispatches ?? 0).toLocaleString("en-IN")} Issues</p>
                            <div className="mt-1.5 flex items-center justify-between text-xs font-bold text-slate-600">
                              <span>Qty: {Number(dm.total_outward_quantity ?? 0).toLocaleString("en-IN")}</span>
                              <span className="text-amber-700">{formatValuationCurrency(Number(dm.total_outward_value ?? 0), maskPrices)}</span>
                            </div>
                          </div>

                          <div className="bg-white rounded-2xl border border-blue-200/80 p-3.5 shadow-xs">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">Net Quantity Change</p>
                            <p className={`text-xl font-black mt-1 ${netQty < 0 ? "text-rose-600" : "text-blue-700"}`}>
                              {netQty > 0 ? `+${netQty.toLocaleString("en-IN")}` : netQty.toLocaleString("en-IN")}
                            </p>
                            <p className="mt-1.5 text-[11px] font-semibold text-slate-500">Inward Qty minus Outward Qty</p>
                          </div>

                          <div className="bg-white rounded-2xl border border-indigo-200/80 p-3.5 shadow-xs">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">Net Value Change</p>
                            <p className={`text-xl font-black mt-1 ${netVal < 0 ? "text-rose-600" : "text-indigo-700"}`}>
                              {netVal > 0 && !maskPrices ? "+" : ""}{formatValuationCurrency(netVal, maskPrices)}
                            </p>
                            <p className="mt-1.5 text-[11px] font-semibold text-slate-500">Net valuation movement for date</p>
                          </div>
                        </div>

                        {[
                          {
                            title: "Inward Receipts (GRN)",
                            badgeCls: "bg-emerald-100 text-emerald-700 border-emerald-200",
                            list: dailyMovementFiltered.inwardsList,
                            emptyText: "No inward receipts recorded for this date and filter selection.",
                          },
                          {
                            title: "Outward Dispatches (MIN)",
                            badgeCls: "bg-amber-100 text-amber-800 border-amber-200",
                            list: dailyMovementFiltered.outwardsList,
                            emptyText: "No outward dispatches recorded for this date and filter selection.",
                          },
                        ].map((section) => {
                          const rawKeys = section.list.length > 0 ? Object.keys(section.list[0]) : [];
                          const kSet = new Set(rawKeys);
                          const visibleKeys = rawKeys.filter((k) => {
                            if (k === "id") return false;
                            if (k === "project_id" && !kSet.has("project_name")) return true;
                            if (k === "material_id" && !kSet.has("material_name")) return true;
                            if (k === "supplier_id" && !kSet.has("supplier_name")) return true;
                            if (k.endsWith("_id") || k.endsWith("_by_id")) return false;
                            return true;
                          });
                          const secTotalPages = Math.max(1, Math.ceil(section.list.length / REPORT_PAGE_SIZE));
                          const secPage = Math.min(dmSectionPages[section.title] || 0, secTotalPages - 1);
                          const pagedSectionList = section.list.slice(secPage * REPORT_PAGE_SIZE, (secPage + 1) * REPORT_PAGE_SIZE);
                          return (
                            <div key={section.title} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">{section.title}</h3>
                                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${section.badgeCls}`}>
                                  {section.list.length} {section.list.length === 1 ? "Record" : "Records"}
                                </span>
                              </div>
                              {section.list.length === 0 ? (
                                <p className="py-8 text-center text-xs font-bold text-slate-400">{section.emptyText}</p>
                              ) : (
                                <>
                                <div className="overflow-x-auto">
                                  <table className="w-full min-w-max text-left text-xs whitespace-nowrap">
                                    <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                                      <tr>
                                        {visibleKeys.map((k) => (
                                          <th key={k} className="px-4 py-2.5 font-bold text-slate-800">
                                            {k.replace(/_name$/, "").replace(/_/g, " ").toUpperCase()}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {pagedSectionList.map((item: any, rIdx: number) => (
                                        <tr key={rIdx} className="hover:bg-slate-50/70">
                                          {visibleKeys.map((k) => {
                                            const rawVal = item[k];
                                            const resolvedVal =
                                              k === "project_id"
                                                ? item.project_name || projectMap[Number(rawVal)] || "—"
                                                : k === "material_id" || k === "material_name"
                                                  ? (item.material_name && !/^Material #\d+$/i.test(String(item.material_name).trim())
                                                      ? item.material_name
                                                      : invMaterialMap[Number(item.material_id || rawVal)] ||
                                                        masterMaterialMap[Number(item.material_master_id || item.material_id || rawVal)] ||
                                                        (typeof rawVal === "string" ? rawVal : "—"))
                                                  : k === "supplier_id"
                                                    ? item.supplier_name || supplierMap[Number(rawVal)] || "—"
                                                    : formatCellValue(k, rawVal, maskPrices, invMaterialMap, masterMaterialMap);
                                            const textVal = String(resolvedVal ?? "—");
                                            if ((k === "status" || k === "issue_type") && textVal !== "—") {
                                              const u = textVal.toUpperCase();
                                              const pillCls = u.includes("CANCEL") || u.includes("DAMAGE") || u.includes("LOSS")
                                                ? "bg-rose-100 text-rose-700 border-rose-200"
                                                : u.includes("PENDING") || u.includes("PARTIAL")
                                                  ? "bg-amber-100 text-amber-800 border-amber-200"
                                                  : "bg-emerald-100 text-emerald-700 border-emerald-200";
                                              return (
                                                <td key={k} className="px-4 py-2.5">
                                                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${pillCls}`}>
                                                    {formatEnumLabel(textVal)}
                                                  </span>
                                                </td>
                                              );
                                            }
                                            return (
                                              <td key={k} className="px-4 py-2.5 text-slate-700 font-medium">
                                                {textVal}
                                              </td>
                                            );
                                          })}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                                <Pagination
                                  currentPage={secPage}
                                  totalItems={section.list.length}
                                  pageSize={REPORT_PAGE_SIZE}
                                  onPageChange={(p) => setDmSectionPages((prev) => ({ ...prev, [section.title]: p }))}
                                  label="Records"
                                />
                                </>
                              )}
                            </div>
                          );
                        })}
                      </>
                    );
                  })()}
                </div>
              ) : (() => {
                const reportTotalPages = Math.max(1, Math.ceil(reportPayload.rows.length / REPORT_PAGE_SIZE));
                const safeReportPage = Math.min(reportPage, reportTotalPages - 1);
                const pagedReportRows = reportPayload.rows.slice(safeReportPage * REPORT_PAGE_SIZE, (safeReportPage + 1) * REPORT_PAGE_SIZE);
                return (
                <>
                <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-slate-100 text-slate-800 font-bold uppercase sticky top-0 border-b border-slate-200">
                  <tr>
                    {reportPayload.columns.map((c) => (
                      <th key={c} className="px-4 py-3 font-bold text-slate-800">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedReportRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      {row.map((cell, cIdx) => {
                        const colName = String(reportPayload.columns[cIdx] || "").toUpperCase();
                        const textVal = String(cell ?? "—");
                        const upperVal = textVal.toUpperCase();
                        const isStatusCol =
                          colName === "STATUS" ||
                          colName === "ALERT STATUS" ||
                          colName === "ALERT TYPE" ||
                          colName === "INSPECTION STATUS";
                        if (isStatusCol && textVal !== "—") {
                          const badgeCls =
                            upperVal.includes("OUT") || upperVal === "CANCELLED" || upperVal === "REJECTED" || upperVal.includes("CRITICAL")
                              ? "bg-rose-100 text-rose-700 border-rose-200"
                              : upperVal.includes("LOW") || upperVal.includes("PENDING") || upperVal.includes("VARIANCE") || upperVal.includes("PARTIALLY") || upperVal.includes("UNDER_AUDIT")
                                ? "bg-amber-100 text-amber-800 border-amber-200"
                                : upperVal.includes("IN STOCK") || upperVal === "IN_STOCK" || upperVal === "APPROVED" || upperVal === "POSTED" || upperVal === "COMPLETED" || upperVal === "VERIFIED" || upperVal.includes("FULLY") || upperVal.includes("ACCEPTED")
                                  ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                                  : "bg-slate-100 text-slate-700 border-slate-200";
                          return (
                            <td key={cIdx} className="px-4 py-2.5 align-top">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${badgeCls}`}>
                                {textVal.replace(/_/g, " ")}
                              </span>
                            </td>
                          );
                        }
                        if ((colName === "ITEMS" || colName === "LINE ITEMS") && textVal !== "—") {

                          const itemLines = textVal.split(/\n|(?<=\))\s*,\s*(?=[A-Za-z])/g).map((s) => s.trim()).filter(Boolean);
                          return (

                              <td key={cIdx} className="px-4 py-2 whitespace-normal min-w-[300px] max-w-[440px] align-middle">
                                <div className="space-y-1">
                                  {itemLines.map((line, lIdx) => {
                                    const [mainPart, qcPart] = line.split(" — QC: ");





                                    const parenMatch = mainPart.match(/^(.+?)\s*\(([^)]+)\)\s*$/); const colonIdx = mainPart.indexOf(": ");
                                    const hasTitle = Boolean(parenMatch) || (colonIdx > 0 && !/^(Ord|Rec|Acc|Rej|Pend|Qty|Rate)/i.test(mainPart));
                                    const titleText = parenMatch ? parenMatch[1].trim() : hasTitle ? mainPart.slice(0, colonIdx).trim() : "";
                                    const statsRaw = parenMatch ? parenMatch[2].trim() : hasTitle ? mainPart.slice(colonIdx + 2).trim() : mainPart;
                                    const rawTokens = statsRaw.split(/\s*\|\s*|\s*,\s*/).map((t) => t.trim()).filter(Boolean); const statusChipRe = /^(PENDING|PARTIALLY_RECEIVED|PARTIALLY RECEIVED|FULLY_RECEIVED|FULLY RECEIVED|RECEIVED|COMPLETED|APPROVED|CANCELLED|REJECTED|DRAFT|POSTED)$/i; const statusToken = rawTokens.find((t) => statusChipRe.test(t)); const statusLabel = statusToken ? formatEnumLabel(statusToken) : ""; const chips = rawTokens.filter((t) => t !== statusToken);
                                    return (
                                      <div key={lIdx} className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] leading-snug">


                                      {(titleText || statusLabel) && (
                                          <div className="flex items-center justify-between gap-2 mb-1">
                                            {titleText ? <p className="font-bold text-slate-800 break-words">{titleText}</p> : <span />}
                                            {statusLabel && (
                                              <span className={`shrink-0 px-2 py-0.5 rounded-full border font-bold text-[10px] uppercase ${/CANCEL|REJECT/i.test(statusLabel) ? "bg-rose-100 text-rose-700 border-rose-200" : /FULLY|APPROV|COMPLET|POST|RECEIV/i.test(statusLabel) && !/PARTIALLY/i.test(statusLabel) ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-amber-100 text-amber-800 border-amber-200"}`}>
                                                {statusLabel}
                                              </span>
                                            )}
                                          </div>
                                        )}
                                        <div className="flex flex-wrap items-center gap-1">
                                          {chips.map((ch, chIdx) => {
                                            const u = ch.toUpperCase();
                                            const chipCls = u.startsWith("ACC")
                                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                              : u.startsWith("REJ")
                                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                                : u.startsWith("REC")
                                                  ? "bg-blue-50 text-blue-700 border-blue-200"

                                                : u.startsWith("PEND")
                                          ? "bg-amber-50 text-amber-700 border-amber-200"
                                          : u.startsWith("RATE")
                                          ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                          : "bg-white text-slate-700 border-slate-200";
                                          return (
                                          <span key={chIdx} className={`px-1.5 py-0.5 rounded border font-bold text-[10px] ${chipCls}`}>
                                            {ch}
                                          </span>
                                          );
                                        })}
                                        </div>
                                        {qcPart && (
                                          <p className="text-[10px] text-slate-600 mt-1 font-medium break-words">
                                            <span className="font-bold text-slate-700">QC Remarks:</span> {qcPart}
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                              );
                        }
                              return (
                              <td key={cIdx} className="px-4 py-2.5 text-slate-700 font-medium align-middle">{textVal}</td>
                              );
                      })}
                            </tr>
                          ))}
                      {reportPayload.rows.length === 0 && (
                        <tr>
                          <td colSpan={Math.max(1, reportPayload.columns.length)} className="py-12 text-center text-slate-400 font-bold">
                            No records match the current report filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
              </table>
                </div>
                {!isLoadingApi && (
                  <Pagination
                    currentPage={safeReportPage}
                    totalItems={reportPayload.rows.length}
                    pageSize={REPORT_PAGE_SIZE}
                    onPageChange={setReportPage}
                    label="Records"
                  />
                )}
                </>
                );
              })()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminMaterialReportsModal;
