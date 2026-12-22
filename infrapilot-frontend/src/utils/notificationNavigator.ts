import { notificationService, type Notification } from "../services/notificationService";

export interface ResolvedRoute {
  path: string;
  targetEntity?: string;
  targetId?: string | number;
}

const VALID_ROLE_LINK_PREFIXES: Record<string, string[]> = {
  labour: ["/labour/", "/chat"],
  client: ["/client/", "/chat"],
  siteengineer: ["/engineer/", "/inventory/", "/chat"],
  engineer: ["/engineer/", "/inventory/", "/chat"],
  projectmanager: ["/manager/", "/inventory/", "/chat"],
  manager: ["/manager/", "/inventory/", "/chat"],
  accountant: ["/accountant/", "/chat"],
  admin: ["/admin/", "/inventory/", "/chat"],
};

function matchesAny(text: string, patterns: (string | RegExp)[]): boolean {
  return patterns.some((p) => (typeof p === "string" ? text.includes(p) : p.test(text)));
}

function buildUrlWithParams(basePath: string, params: Record<string, string | undefined>): string {
  const qs = Object.entries(params)
    .filter(([, v]) => Boolean(v && v.trim()))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v).trim())}`)
    .join("&");
  return qs ? `${basePath}?${qs}` : basePath;
}

function extractMaterialStockTarget(
  notification: Partial<Notification> & Record<string, any>,
  rawEntity: string,
  targetId?: string | number
) {
  const explicitName = String(
    notification.material_name || notification.item_name || ""
  ).trim();
  const rawTitle = String(notification.title || "").trim();
  const rawDesc = String(
    notification.description || notification.message || notification.details || ""
  ).trim();
  const combined = `${rawTitle} ${rawDesc}`;

  let extractedName = explicitName;
  if (!extractedName) {
    const prefixMatch = combined.match(
      /(?:low stock(?: alert)?|out of stock|stock alert|min(?:imum)?(?: stock)? threshold(?: alert)?|threshold(?: reached)?|reorder alert)\s*(?:for|on|:|-|—)?\s*["']?([A-Za-z0-9][A-Za-z0-9\s\-/&().]{2,60}?)["']?(?=\s+(?:is|has|at|dropped|fell|below|under|remaining|stock|level|threshold|in|on|@|\(|\[|,|$))/i
    );
    const beforeVerbMatch = combined.match(
      /^(?:alert\s*[:\-—]\s*)?["']?([A-Za-z0-9][A-Za-z0-9\s\-/&()]{2,55}?)["']?\s+(?:stock|inventory|quantity|qty)?\s*(?:is|has dropped|fell|reached|below)\b/i
    );
    const titleColonMatch = rawTitle.match(
      /(?:low stock|stock alert|material alert|material)\s*[:\-—]\s*["']?([^"()\[\]\n]{2,60})["']?/i
    );
    const descForMatch = rawDesc.match(
      /(?:for|of)\s+["']?([A-Za-z0-9][A-Za-z0-9\s\-/&()]{2,55}?)["']?(?=\s*(?:\(|@|is|has|stock|remaining|below|threshold|,|$))/i
    );
    extractedName = (
      prefixMatch?.[1] ||
      titleColonMatch?.[1] ||
      beforeVerbMatch?.[1] ||
      descForMatch?.[1] ||
      ""
    )
      .replace(/\s*\([^)]*\)\s*$/, "")
      .replace(/^(?:material|item|stock)\s*[:\-—]?\s*/i, "")
      .trim();
  }

  const matId =
    notification.material_id ??
    (matchesAny(rawEntity, ["material", "stock", "inventory"]) ? targetId : undefined);

  return {
    materialName: extractedName || undefined,
    materialId: matId != null && String(matId).trim() !== "" ? String(matId) : undefined,
  };
}

/**
 * Resolves the exact application route for any notification based on:
 * 1. Structured backend `link` / `url` / `action_url`
 * 2. Structured `entity` / `entity_type` / `notification_type` + `entity_id` / `reference_id` / `related_id`
 * 3. Semantic title/description matching ordered from most-specific to broadest fallback
 */
export function resolveNotificationRoute(
  notification: Partial<Notification> & Record<string, any>,
  userRole: string = "Client"
): ResolvedRoute {
  const normalizedRole = (userRole || "Client").toLowerCase().trim();
  const isClient = normalizedRole === "client";
  const isLabour = normalizedRole === "labour";
  const isEngineer = normalizedRole === "siteengineer" || normalizedRole === "engineer";
  const isManager = normalizedRole === "projectmanager" || normalizedRole === "manager";
  const isAccountant = normalizedRole === "accountant";

  const rawEntity = String(
    notification.entity || notification.entity_type || notification.notification_type || ""
  ).toLowerCase();
  const title = String(notification.title || "").toLowerCase();
  const desc = String(notification.description || notification.message || notification.details || "").toLowerCase();
  const originalRawLink = String(notification.link || notification.url || notification.action_url || "").trim();
  const rawLink = originalRawLink.toLowerCase();
  const fullText = `${title} ${desc} ${rawEntity} ${rawLink}`;
  const targetId =
    notification.entity_id ?? notification.reference_id ?? notification.related_id ?? undefined;

  // Extract explicit business code (e.g., PO-2026-002, PO00038, EQ-010) for record-level filtering when supported
  const codeMatch = `${notification.title || ""} ${notification.description || notification.message || ""}`.match(
    /\b(PO[-_]?\d{4}[-_]\d+|PO\d+|EQ-\d+|GRN[-_]?\d+)\b/i
  );
  const recordCode = codeMatch ? codeMatch[1].toUpperCase() : undefined;
  const stockTarget = extractMaterialStockTarget(notification, rawEntity, targetId);

  // If explicit internal link is provided and valid for current role
  if (originalRawLink.startsWith("/")) {
    const allowedPrefixes = VALID_ROLE_LINK_PREFIXES[normalizedRole] || [];
    if (allowedPrefixes.some((prefix) => rawLink.startsWith(prefix))) {
      // Enrich generic inventory links with targeted material search/id params when available
      if (
        (rawLink === "/inventory" || rawLink === "/inventory/stock" || rawLink === "/admin/inventory" || rawLink === "/admin/inventory/stock") &&
        (stockTarget.materialName || stockTarget.materialId || recordCode)
      ) {
        return {
          path: buildUrlWithParams(originalRawLink === "/inventory" ? "/inventory/stock" : originalRawLink, {
            tab: "inventory",
            search: stockTarget.materialName || recordCode,
            materialId: stockTarget.materialId,
          }),
          targetEntity: "material",
          targetId: stockTarget.materialId ?? targetId,
        };
      }
      return { path: originalRawLink, targetEntity: rawEntity || undefined, targetId };
    }
  }

  // ── 1. Labour Routes ──
  if (isLabour) {
    if (matchesAny(fullText, ["task request", "request"])) {
      return { path: "/labour/task-requests", targetEntity: "task_request", targetId };
    }
    if (matchesAny(fullText, ["attend", "check in", "check out", "streak"])) {
      return { path: "/labour/attendance", targetEntity: "attendance", targetId };
    }
    if (matchesAny(fullText, ["work update", "photo", "before", "after", "progress"])) {
      return { path: "/labour/work-updates", targetEntity: "work_update", targetId };
    }
    if (matchesAny(fullText, ["payment", "wage", "salary", "paid"])) {
      return { path: "/labour/payments", targetEntity: "payment", targetId };
    }
    if (matchesAny(fullText, ["chat", "message"])) {
      return { path: "/labour/chat", targetEntity: "chat", targetId };
    }
    return { path: "/labour/tasks", targetEntity: "task", targetId };
  }

  // ── 2. Client Routes ──
  if (isClient) {
    if (fullText.includes("invoice")) {
      return { path: "/client/invoices", targetEntity: "invoice", targetId };
    }
    if (fullText.includes("quotation")) {
      return { path: "/client/payment/quotation", targetEntity: "quotation", targetId };
    }
    if (
      fullText.includes("approval") ||
      (fullText.includes("payment") && matchesAny(fullText, ["approv", "reject", "status"])) ||
      matchesAny(fullText, ["approved", "rejected"])
    ) {
      return { path: "/client/approvals", targetEntity: "approval", targetId };
    }
    if (matchesAny(fullText, ["payment", "client_payment", "transaction"])) {
      return { path: "/client/payment/history", targetEntity: "client_payment", targetId };
    }
    if (matchesAny(fullText, ["task", "delay", "progress"])) {
      return { path: "/client/progress", targetEntity: "task", targetId };
    }
    if (matchesAny(fullText, ["document", "drawing", "blueprint"])) {
      return { path: "/client/documents", targetEntity: "document", targetId };
    }
    if (fullText.includes("photo")) {
      return { path: "/client/site-updates/photos", targetEntity: "photo", targetId };
    }
    if (matchesAny(fullText, ["dsr", "daily report", "site update"])) {
      return { path: "/client/site-updates/dsr", targetEntity: "dsr", targetId };
    }
    if (matchesAny(fullText, ["issue", "risk", "hazard"])) {
      return { path: "/client/issues", targetEntity: "issue", targetId };
    }
    if (matchesAny(fullText, ["message", "chat"])) {
      return { path: "/chat", targetEntity: "chat", targetId };
    }
    return { path: "/client/invoices", targetEntity: "invoice", targetId };
  }

  // ── 3. Engineer Routes ──
  if (isEngineer) {
    // Cancellation / OTP requests in inventory outward
    if (matchesAny(fullText, ["otp", "cancellation", "request id"])) {
      return { path: "/inventory/stock?tab=outward", targetEntity: "cancellation", targetId };
    }
    // Machinery & Equipment (Maintenance, Rental/Returned, Transfer, Usage, List)
    if (matchesAny(fullText, ["maintenance", "equipment", "machinery", /\beq-\d+\b/i])) {
      let tab = "Machinery & Equipment List";
      if (fullText.includes("maintenance")) tab = "Maintenance";
      else if (matchesAny(fullText, ["rental", "returned", "hired", "hire"])) tab = "Rental";
      else if (fullText.includes("transfer")) tab = "Transfer Equipment";
      else if (fullText.includes("usage")) tab = "Usage";
      return {
        path: buildUrlWithParams("/engineer/machinery", {
          tab,
          search: tab === "Machinery & Equipment List" ? recordCode : undefined,
        }),
        targetEntity: "equipment",
        targetId,
      };
    }
    // Purchase Orders
    if (matchesAny(fullText, ["purchase order", "purchase_order", /\bpo\b/i, /\bpo[-_]?\d+/i])) {
      return {
        path: buildUrlWithParams("/inventory/stock", { tab: "pos", search: recordCode }),
        targetEntity: "purchase_order",
        targetId,
      };
    }
    // Goods Receipt / Inward / Outward / Material Transfer / Daily Stock / Inventory
    if (matchesAny(fullText, ["grn", "inward", "goods receipt"])) {
      return { path: buildUrlWithParams("/inventory/stock", { tab: "inward", search: recordCode }), targetEntity: "inward", targetId };
    }
    if (matchesAny(fullText, ["outward", "material issue", /\bmin\b/i])) {
      return { path: "/inventory/stock?tab=outward", targetEntity: "outward", targetId };
    }
    if (matchesAny(fullText, ["material transfer", "stock transfer"])) {
      return { path: "/inventory/stock?tab=transfers", targetEntity: "transfer", targetId };
    }
    if (fullText.includes("daily stock")) {
      return { path: "/inventory/stock?tab=daily_stock", targetEntity: "daily_stock", targetId };
    }
    if (fullText.includes("material request")) {
      return { path: "/engineer/approvals/material", targetEntity: "material_request", targetId };
    }
    if (matchesAny(fullText, ["material", "inventory", "stock", "low stock", "threshold", "supplier"])) {
      return {
        path: buildUrlWithParams("/inventory/stock", {
          tab: "inventory",
          search: stockTarget.materialName || recordCode,
          materialId: stockTarget.materialId,
        }),
        targetEntity: "material",
        targetId: stockTarget.materialId ?? targetId,
      };
    }
    // Drawings & Documents (must check BEFORE generic "approval" so drawing approval alerts route here)
    if (matchesAny(fullText, ["drawing", "blueprint", "document", "folder"])) {
      return { path: "/engineer/drawings", targetEntity: "drawing", targetId };
    }
    // DSR / DPR
    if (matchesAny(fullText, ["dsr", "dpr", "daily site report", "daily report"])) {
      return { path: "/engineer/dsr", targetEntity: "dsr", targetId };
    }
    // Work Orders / Daily Progress / Activities
    if (matchesAny(fullText, ["work order", "work_order"])) {
      return { path: "/engineer/progress/work-orders", targetEntity: "work_order", targetId };
    }
    if (matchesAny(fullText, ["daily progress", "daily entry", "progress entry"])) {
      return { path: "/engineer/progress/entry", targetEntity: "daily_progress", targetId };
    }
    if (matchesAny(fullText, ["activity", "delay", "boq"])) {
      return { path: "/engineer/progress/activities", targetEntity: "activity", targetId };
    }
    // QC, Safety, Checklists, Site Photos, Issues, Labour, Chat
    if (matchesAny(fullText, ["qc", "inspection", "quality"])) {
      return { path: "/engineer/qc/inspection", targetEntity: "qc", targetId };
    }
    if (fullText.includes("incident")) {
      return { path: "/engineer/safety/incident", targetEntity: "safety", targetId };
    }
    if (fullText.includes("safety")) {
      return { path: "/engineer/safety/checklist", targetEntity: "safety", targetId };
    }
    if (fullText.includes("checklist")) {
      return { path: "/engineer/checklists", targetEntity: "checklist", targetId };
    }
    if (fullText.includes("photo")) {
      return { path: "/engineer/photos", targetEntity: "photo", targetId };
    }
    if (matchesAny(fullText, ["issue", "snag", "defect"])) {
      return { path: "/engineer/issues", targetEntity: "issue", targetId };
    }
    if (matchesAny(fullText, ["payroll", "wage", "payment"])) {
      return { path: "/engineer/labor/payments", targetEntity: "payment", targetId };
    }
    if (matchesAny(fullText, ["attendance", "labour", "labor"])) {
      return { path: "/engineer/labor/attendance", targetEntity: "attendance", targetId };
    }
    if (matchesAny(fullText, ["chat", "message"])) {
      return { path: "/chat", targetEntity: "chat", targetId };
    }
    if (matchesAny(fullText, ["task request", "work approval", "approval", "approved", "rejected"])) {
      return { path: "/engineer/approvals/work", targetEntity: "approval", targetId };
    }
    if (fullText.includes("task")) {
      return { path: "/engineer/tasks", targetEntity: "task", targetId };
    }
    return { path: "/engineer/tasks", targetEntity: "task", targetId };
  }

  // ── 4. Project Manager Routes ──
  if (isManager) {
    if (matchesAny(fullText, ["otp", "cancellation", "request id"])) {
      return { path: "/inventory/stock?tab=outward", targetEntity: "cancellation", targetId };
    }
    if (matchesAny(fullText, ["maintenance", "equipment", "machinery", /\beq-\d+\b/i])) {
      let tab = "Machinery & Equipment List";
      if (fullText.includes("maintenance")) tab = "Maintenance";
      else if (matchesAny(fullText, ["rental", "returned", "hired", "hire"])) tab = "Rental";
      else if (fullText.includes("transfer")) tab = "Transfer Equipment";
      else if (fullText.includes("usage")) tab = "Usage";
      return { path: buildUrlWithParams("/manager/resources/equipment", { tab }), targetEntity: "equipment", targetId };
    }
    if (matchesAny(fullText, ["purchase order", "purchase_order", /\bpo\b/i, /\bpo[-_]?\d+/i])) {
      return { path: buildUrlWithParams("/inventory/stock", { tab: "pos", search: recordCode }), targetEntity: "purchase_order", targetId };
    }
    if (matchesAny(fullText, ["grn", "inward", "goods receipt"])) {
      return { path: buildUrlWithParams("/inventory/stock", { tab: "inward", search: recordCode }), targetEntity: "inward", targetId };
    }
    if (matchesAny(fullText, ["outward", "material issue", /\bmin\b/i])) {
      return { path: "/inventory/stock?tab=outward", targetEntity: "outward", targetId };
    }
    if (matchesAny(fullText, ["material", "inventory", "stock", "low stock", "threshold", "supplier"])) {
      return {
        path: buildUrlWithParams("/inventory/stock", {
          tab: "inventory",
          search: stockTarget.materialName || recordCode,
          materialId: stockTarget.materialId,
        }),
        targetEntity: "material",
        targetId: stockTarget.materialId ?? targetId,
      };
    }
    if (matchesAny(fullText, ["drawing", "blueprint", "document", "folder"])) {
      return { path: "/manager/documents", targetEntity: "drawing", targetId };
    }
    if (matchesAny(fullText, ["dsr", "dpr", "daily site report", "daily report"])) {
      return { path: "/manager/approvals/dsr", targetEntity: "dsr", targetId };
    }
    if (matchesAny(fullText, ["work order", "work_order"])) {
      return { path: "/manager/work-progress/work-orders", targetEntity: "work_order", targetId };
    }
    if (matchesAny(fullText, ["daily progress", "daily entry", "progress"])) {
      return { path: "/manager/work-progress/entry", targetEntity: "daily_progress", targetId };
    }
    if (fullText.includes("activity")) {
      return { path: "/manager/work-progress/activities", targetEntity: "activity", targetId };
    }
    if (matchesAny(fullText, ["safety", "incident"])) {
      return { path: "/manager/safety", targetEntity: "safety", targetId };
    }
    if (matchesAny(fullText, ["issue", "snag", "defect"])) {
      return { path: "/manager/issues", targetEntity: "issue", targetId };
    }
    if (matchesAny(fullText, ["qc", "quality", "inspection"])) {
      return { path: "/manager/quality", targetEntity: "quality", targetId };
    }
    if (fullText.includes("boq")) {
      return { path: "/manager/boq", targetEntity: "boq", targetId };
    }
    if (matchesAny(fullText, ["attendance", "labour", "labor"])) {
      return { path: "/manager/attendance", targetEntity: "attendance", targetId };
    }
    if (matchesAny(fullText, ["chat", "message"])) {
      return { path: "/chat", targetEntity: "chat", targetId };
    }
    if (matchesAny(fullText, ["approval", "approved", "rejected"])) {
      return { path: "/manager/approvals", targetEntity: "approval", targetId };
    }
    if (fullText.includes("task")) {
      return { path: "/manager/tasks", targetEntity: "task", targetId };
    }
    return { path: "/manager/tasks", targetEntity: "task", targetId };
  }

  // ── 5. Accountant Routes ──
  if (isAccountant) {
    if (matchesAny(fullText, ["invoice", "bill"])) return { path: "/accountant/receivables", targetEntity: "invoice", targetId };
    if (fullText.includes("payment")) return { path: "/accountant/payments", targetEntity: "payment", targetId };
    if (fullText.includes("expense")) return { path: "/accountant/expenses", targetEntity: "expense", targetId };
    if (fullText.includes("payroll")) return { path: "/accountant/payroll", targetEntity: "payroll", targetId };
    if (fullText.includes("banking")) return { path: "/accountant/banking", targetEntity: "banking", targetId };
    if (fullText.includes("approval")) return { path: "/accountant/approvals", targetEntity: "approval", targetId };
    return { path: "/accountant/receivables", targetEntity: "invoice", targetId };
  }

  // ── 6. Admin Fallback ──
  if (matchesAny(fullText, ["otp", "cancellation", "request id"])) {
    return { path: "/admin/inventory/stock?tab=outward", targetEntity: "cancellation", targetId };
  }
  if (matchesAny(fullText, ["maintenance", "equipment", "machinery", /\beq-\d+\b/i])) {
    let tab = "Equipment List";
    if (fullText.includes("maintenance")) tab = "Maintenance";
    else if (matchesAny(fullText, ["rental", "returned", "hired", "hire"])) tab = "Rental";
    else if (fullText.includes("transfer")) tab = "Transfer Equipment";
    else if (fullText.includes("usage")) tab = "Usage & Tracking";
    return { path: buildUrlWithParams("/admin/equipment", { tab }), targetEntity: "equipment", targetId };
  }
  if (matchesAny(fullText, ["purchase order", "purchase_order", /\bpo\b/i, /\bpo[-_]?\d+/i])) {
    return { path: buildUrlWithParams("/admin/inventory/stock", { tab: "pos", search: recordCode }), targetEntity: "purchase_order", targetId };
  }
  if (matchesAny(fullText, ["grn", "inward", "goods receipt"])) {
    return { path: buildUrlWithParams("/admin/inventory/stock", { tab: "inward", search: recordCode }), targetEntity: "inward", targetId };
  }
  if (matchesAny(fullText, ["outward", "material issue", /\bmin\b/i])) {
    return { path: "/admin/inventory/stock?tab=outward", targetEntity: "outward", targetId };
  }
  if (matchesAny(fullText, ["material", "inventory", "stock", "low stock", "threshold", "supplier"])) {
    return {
      path: buildUrlWithParams("/admin/inventory/stock", {
        tab: "inventory",
        search: stockTarget.materialName || recordCode,
        materialId: stockTarget.materialId,
      }),
      targetEntity: "material",
      targetId: stockTarget.materialId ?? targetId,
    };
  }
  if (matchesAny(fullText, ["drawing", "blueprint", "document", "folder"])) {
    return { path: "/admin/documents", targetEntity: "drawing", targetId };
  }
  if (matchesAny(fullText, ["dsr", "dpr", "daily site report"])) {
    return { path: "/admin/approvals/dsr", targetEntity: "dsr", targetId };
  }
  if (fullText.includes("invoice")) return { path: "/admin/invoices/all", targetEntity: "invoice", targetId };
  if (fullText.includes("quotation")) return { path: "/admin/quotations", targetEntity: "quotation", targetId };
  if (matchesAny(fullText, ["approval", "approved", "rejected"])) return { path: "/admin/approvals", targetEntity: "approval", targetId };
  if (fullText.includes("payment")) return { path: "/admin/owners/payments", targetEntity: "payment", targetId };
  if (fullText.includes("issue")) return { path: "/admin/issues", targetEntity: "issue", targetId };
  if (fullText.includes("boq")) return { path: "/admin/boq", targetEntity: "boq", targetId };
  if (fullText.includes("task")) return { path: "/admin/projects", targetEntity: "task", targetId };

  return {
    path:
      userRole === "Admin"
        ? "/admin/notifications"
        : userRole === "SiteEngineer"
          ? "/engineer/notifications"
          : userRole === "Labour"
            ? "/labour/notifications"
            : "/admin/notifications",
    targetEntity: "notification",
    targetId,
  };
}

/**
 * Centralized Notification Click Handler:
 * 1. Closes dropdown
 * 2. Resolves destination route and navigates IMMEDIATELY
 * 3. Marks notification as read asynchronously in the background
 */
export async function handleNotificationClick(
  notification: Partial<Notification> & Record<string, any>,
  navigate: (path: string) => void,
  userRole: string = "Client",
  options?: {
    onMarkedRead?: (notifId: string | number) => void;
    onCloseDropdown?: () => void;
  }
): Promise<void> {
  if (options?.onCloseDropdown) {
    options.onCloseDropdown();
  }

  const resolved = resolveNotificationRoute(notification, userRole);
  if (resolved.path) {
    navigate(resolved.path);
  }

  if (!notification.read && !notification.is_read && notification.id) {
    notificationService
      .markAsRead(notification.id, notification.source || "system")
      .then(() => {
        if (options?.onMarkedRead) {
          options.onMarkedRead(notification.id!);
        }
      })
      .catch((err) => {
        console.warn("Failed to mark notification as read on click:", err);
      });
  }
}
