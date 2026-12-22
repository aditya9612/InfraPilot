import { useState, useEffect, useMemo, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { rbacService } from "../services/rbacService";

export type InventoryPermissionKey =
  | "material.create"
  | "material.bulk_upload"
  | "stock.daily.create"
  | "stock.daily.bulk_upload"
  | "po.create"
  | "po.approve"
  | "inward.create"
  | "inward.bulk_upload"
  | "inward.post"
  | "outward.create"
  | "outward.bulk_upload"
  | "outward.post"
  | "report.view"
  | "report.view_price"
  | "threshold.manage"
  | "transaction.cancel.request"
  | "transaction.cancel.approve"
  | "approvals.approve"
  | "inventory.approve";

/**
 * Resolves granular inventory permissions from `/rbac/roles/{role}/permissions`
 * and `/rbac/users/{id}/overrides`.
 *
 * Permissive by default (`true`) when no explicit deny override is returned so
 * Admin, ProjectManager, and SiteEngineer operate identically until backend
 * RBAC restrictions are explicitly configured.
 */
export function useInventoryPermissions() {
  const { user } = useAuth();
  const [explicitMap, setExplicitMap] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const role = user?.role;
    const uid = user?.id;

    if (!role) {
      setExplicitMap({});
      setLoaded(true);
      return;
    }

    // SuperAdmin, Admin, ProjectManager, and SiteEngineer bypass admin-only RBAC endpoints to avoid 403 network errors
    if (
      role === "SuperAdmin" ||
      role === "Admin" ||
      role === "ProjectManager" ||
      (role as string) === "Manager" ||
      role === "SiteEngineer"
    ) {
      setExplicitMap({});
      setLoaded(true);
      return;
    }

    const load = async () => {
      const next: Record<string, boolean> = {};
      try {
        const [rolePermsRes, overridesRes] = await Promise.allSettled([
          rbacService.getRolePermissions(role),
          uid ? rbacService.getUserOverrides(uid) : Promise.resolve(null),
        ]);

        if (rolePermsRes.status === "fulfilled" && rolePermsRes.value) {
          const raw =
            rolePermsRes.value?.permissions ??
            rolePermsRes.value?.data ??
            rolePermsRes.value;
          if (Array.isArray(raw)) {
            for (const entry of raw) {
              if (typeof entry === "string") {
                next[entry] = true;
              } else if (entry && typeof entry === "object") {
                const key = entry.permission || entry.name || entry.key;
                if (key && typeof entry.is_granted === "boolean") {
                  next[key] = entry.is_granted;
                } else if (key && typeof entry.granted === "boolean") {
                  next[key] = entry.granted;
                }
              }
            }
          }
        }

        if (overridesRes.status === "fulfilled" && overridesRes.value) {
          const raw =
            overridesRes.value?.overrides ??
            overridesRes.value?.data ??
            overridesRes.value;
          if (Array.isArray(raw)) {
            for (const ov of raw) {
              if (ov?.permission && typeof ov.is_granted === "boolean") {
                next[ov.permission] = ov.is_granted;
              }
            }
          }
        }
      } catch {
        // Keep permissive defaults if RBAC endpoints are not seeded for the role yet
      } finally {
        if (active) {
          setExplicitMap(next);
          setLoaded(true);
        }
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [user?.id, user?.role]);

  const can = useCallback(
    (perm: InventoryPermissionKey): boolean => {
      if (user?.role === "SuperAdmin" || user?.role === "Admin") return true;
      if (Object.prototype.hasOwnProperty.call(explicitMap, perm)) {
        return explicitMap[perm] !== false;
      }
      return true;
    },
    [explicitMap, user?.role]
  );

  const canAny = useCallback(
    (permsList: InventoryPermissionKey[]): boolean => {
      if (user?.role === "SuperAdmin" || user?.role === "Admin") return true;
      const hasAnyTrue = permsList.some((p) => explicitMap[p] === true);
      if (hasAnyTrue) return true;
      const hasExplicitDeny = permsList.some((p) => explicitMap[p] === false);
      if (hasExplicitDeny) return false;
      return true;
    },
    [explicitMap, user?.role]
  );

  return useMemo(
    () => ({
      loaded,
      can,
      canAny,
      canCreateMaterial: can("material.create"),
      canBulkMaterial: can("material.bulk_upload"),
      canCreateDailyStock: can("stock.daily.create"),
      canBulkDailyStock: can("stock.daily.bulk_upload"),
      canCreatePO: can("po.create"),
      canApprovePO: can("po.approve"),
      canCreateInward: can("inward.create"),
      canBulkInward: can("inward.bulk_upload"),
      canPostInward: can("inward.post"),
      canCreateOutward: can("outward.create"),
      canBulkOutward: can("outward.bulk_upload"),
      canPostOutward: can("outward.post"),
      canViewReports: can("report.view"),
      canViewPrices: can("report.view_price"),
      canManageThresholds: can("threshold.manage"),
      canRequestCancelOTP: can("transaction.cancel.request"),
      canVerifyCancelOTP: canAny(["transaction.cancel.approve", "approvals.approve", "inventory.approve"]),
      canViewCancellationQueue: canAny(["transaction.cancel.approve", "transaction.cancel.request", "approvals.approve", "inventory.approve"]),
    }),
    [loaded, can, canAny]
  );
}
