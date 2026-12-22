import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import Modal from "../common/Modal";
import toast from "react-hot-toast";
import { Upload, FileText, CheckCircle2, AlertCircle, AlertTriangle, Download } from "lucide-react";
import { labourService, isInactiveLabour } from "../../services/labourService";
import { projectService } from "../../services/projectService";
import { getISTDateString } from "../../utils/dateUtils";

interface BulkImportAttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId?: number | null;
  onSuccess: () => void;
}

interface ParsedAttendanceRow {
  labour_id: number;
  resolved_user_id?: number;
  worker_code: string;
  labour_name: string;
  date: string;
  in_time: string;
  out_time?: string;
  status: string;
  remarks?: string;
  isDuplicate?: boolean;
  duplicateType?: "file" | "existing";
  duplicateMessage?: string;
  isFutureDate?: boolean;
  isValid: boolean;
  error?: string;
}

const normalizeWorkerCode = (val: any): string =>
  String(val || "").trim().toUpperCase().replace(/[\s\-_#]/g, "");

const normalizeWorkerName = (val: any): string =>
  String(val || "").toLowerCase().trim().replace(/\s+/g, " ");

const isValidCalendarDate = (y: number, m: number, d: number): boolean => {
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

const pad2 = (n: number): string => String(n).padStart(2, "0");

const normalizeExcelDate = (val: any, fallback: string): { date: string; isInvalidFormat: boolean } => {
  if (val === null || val === undefined || String(val).trim() === "") {
    return { date: fallback, isInvalidFormat: false };
  }
  if (val instanceof Date && !isNaN(val.getTime())) {
    return { date: getISTDateString(val), isInvalidFormat: false };
  }

  // Handle Excel serial date numbers (e.g., 46375 -> 2026-12-19)
  if (typeof val === "number" || /^\d+(\.\d+)?$/.test(String(val).trim())) {
    const serial = Math.floor(Number(val));
    if (serial > 1000 && serial < 2958466) {
      const parsed = XLSX.SSF?.parse_date_code ? XLSX.SSF.parse_date_code(serial) : null;
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return { date: `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`, isInvalidFormat: false };
      }
      const utcMs = Date.UTC(1899, 11, 30) + serial * 86400000;
      const d = new Date(utcMs);
      if (!isNaN(d.getTime())) {
        return {
          date: `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`,
          isInvalidFormat: false
        };
      }
    }
    return { date: String(val).trim(), isInvalidFormat: true };
  }

  const str = String(val).trim();
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidCalendarDate(y, m, d)) {
      return { date: `${y}-${pad2(m)}-${pad2(d)}`, isInvalidFormat: false };
    }
    return { date: str, isInvalidFormat: true };
  }

  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    // Standard DD-MM-YYYY (with MM-DD fallback only when p2 > 12)
    const day = p2 > 12 ? p2 : p1;
    const month = p2 > 12 ? p1 : p2;
    if (isValidCalendarDate(y, month, day)) {
      return { date: `${y}-${pad2(month)}-${pad2(day)}`, isInvalidFormat: false };
    }
    return { date: str, isInvalidFormat: true };
  }

  return { date: str, isInvalidFormat: true };
};

const normalizeExcelTime = (val: any, fallback: string): string => {
  if (val === null || val === undefined || String(val).trim() === "") return fallback;
  if (val instanceof Date && !isNaN(val.getTime())) {
    return `${pad2(val.getHours())}:${pad2(val.getMinutes())}`;
  }
  if (typeof val === "number" || /^\d*\.?\d+$/.test(String(val).trim())) {
    const num = Number(val);
    if (!isNaN(num) && num >= 0) {
      const fraction = num >= 1 ? num - Math.floor(num) : num;
      const totalMinutes = Math.round(fraction * 24 * 60);
      const hh = Math.floor(totalMinutes / 60) % 24;
      const mm = totalMinutes % 60;
      return `${pad2(hh)}:${pad2(mm)}`;
    }
  }
  return String(val).trim();
};

const getDisplayWorkerCode = (lab: any): string => {
  if (!lab) return "-";
  return String(
    lab.worker_code ||
    lab.labour_code ||
    lab.worker_id ||
    `LAB${String(lab.id || lab.labour_id || "0").padStart(3, "0")}`
  ).trim();
};

const BulkImportAttendanceModal: React.FC<BulkImportAttendanceModalProps> = ({
  isOpen,
  onClose,
  projectId,
  onSuccess,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedAttendanceRow[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [inactiveLabourIds, setInactiveLabourIds] = useState<Set<number>>(new Set());
  const [inactiveWorkerCodes, setInactiveWorkerCodes] = useState<Set<string>>(new Set());
  const [projectLaboursMap, setProjectLaboursMap] = useState<Map<number, any>>(new Map());
  const [projectLaboursByCode, setProjectLaboursByCode] = useState<Map<string, any>>(new Map());
  const [projectLaboursList, setProjectLaboursList] = useState<any[]>([]);
  const [existingAttendanceKeys, setExistingAttendanceKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen) {
      setInactiveLabourIds(new Set());
      setInactiveWorkerCodes(new Set());
      setProjectLaboursMap(new Map());
      setProjectLaboursByCode(new Map());
      setProjectLaboursList([]);
      setExistingAttendanceKeys(new Set());
      setFile(null);
      setParsedRows([]);
      setStep(1);
      return;
    }

    const targetPid = projectId ? Number(projectId) : 0;
    let localProjMap: Record<string, any> = {};
    try {
      const rawMap = localStorage.getItem("infrapilot_labour_projects");
      if (rawMap) localProjMap = JSON.parse(rawMap);
    } catch {}

    const belongsToProject = (l: any): boolean => {
      if (!targetPid) return true;
      if (Array.isArray(l.projects) && l.projects.length > 0) {
        return l.projects.some((p: any) => Number(p.id || p.project_id) === targetPid);
      }
      if (l.project_id != null && Number(l.project_id) !== 0) {
        return Number(l.project_id) === targetPid;
      }
      const mapped = localProjMap[l.id] || localProjMap[`name_${normalizeWorkerName(l.labour_name)}`];
      if (mapped != null && Number(mapped) !== 0) {
        return Number(mapped) === targetPid;
      }
      return true;
    };

    Promise.all([
      labourService.getLabours(targetPid || undefined, { limit: 100 }).catch(() => ({ items: [] })),
      targetPid > 0 ? projectService.getProjectMembers(targetPid).catch(() => []) : Promise.resolve([]),
      labourService.getAttendanceList(targetPid || null, "ALL", "ALL").catch(() => ({ items: [] })),
      targetPid > 0
        ? labourService.getAttendanceList(null, "ALL", "ALL").catch(() => ({ items: [] }))
        : Promise.resolve({ items: [] })
    ]).then(([labRes, memRes, projectAttRes, globalAttRes]: [any, any, any, any]) => {
      const rawLabours = Array.isArray(labRes) ? labRes : (labRes?.items || labRes?.data || []);
      const rawMembers = Array.isArray(memRes) ? memRes : (memRes?.items || memRes?.data || memRes?.members || []);
      const memberUidByName = new Map<string, number>();
      rawMembers.forEach((m: any) => {
        const uid = Number(m.user_id || m.user?.id || m.user?.user_id || m.id || 0);
        const nm = normalizeWorkerName(m.labour_name || m.name || m.full_name || m.user?.full_name || m.user?.name);
        if (uid > 0 && nm) memberUidByName.set(nm, uid);
      });

      const inactives = new Set<number>();
      const inactiveCodes = new Set<string>();
      const allowedMap = new Map<number, any>();
      const codeMap = new Map<string, any>();
      const allowedList: any[] = [];

      rawLabours.forEach((l: any) => {
        if (!belongsToProject(l)) return;
        const resolvedUid = Number(l.user_id || memberUidByName.get(normalizeWorkerName(l.labour_name)) || 0);
        const displayCode = getDisplayWorkerCode(l);
        const enriched = { ...l, worker_code: displayCode, _resolvedUserId: resolvedUid };
        const lid = Number(l.id || l.labour_id || 0);

        if (isInactiveLabour(l)) {
          if (l.id != null) inactives.add(Number(l.id));
          if (l.labour_id != null) inactives.add(Number(l.labour_id));
          if (displayCode) inactiveCodes.add(normalizeWorkerCode(displayCode));
          if (lid > 0) inactiveCodes.add(normalizeWorkerCode(`LAB${String(lid).padStart(3, "0")}`));
        } else {
          allowedList.push(enriched);
        }
        if (l.id != null) allowedMap.set(Number(l.id), enriched);
        if (l.labour_id != null) allowedMap.set(Number(l.labour_id), enriched);
        if (displayCode) codeMap.set(normalizeWorkerCode(displayCode), enriched);
        if (lid > 0) {
          codeMap.set(normalizeWorkerCode(`LAB${String(lid).padStart(3, "0")}`), enriched);
          codeMap.set(normalizeWorkerCode(`LAB-${lid}`), enriched);
        }
      });

      // Index already-recorded attendance records by (labour_id/user_id/name, YYYY-MM-DD) for duplicate detection
      const existingKeys = new Set<string>();
      const projAttItems = Array.isArray(projectAttRes) ? projectAttRes : (projectAttRes?.items || projectAttRes?.data || []);
      const globAttItems = Array.isArray(globalAttRes) ? globalAttRes : (globalAttRes?.items || globalAttRes?.data || []);
      [...projAttItems, ...globAttItems].forEach((att: any) => {
        if (targetPid > 0 && att.project_id != null && Number(att.project_id) !== 0 && Number(att.project_id) !== targetPid) {
          return;
        }
        const hasRecordedAttendance =
          Boolean(att.id) ||
          Boolean(att.in_time && att.in_time !== "--:--") ||
          Boolean(att.check_in_time && att.check_in_time !== "--:--");
        if (!hasRecordedAttendance) return;

        const { date: recDate, isInvalidFormat } = normalizeExcelDate(
          att.attendance_date || att.date || att.check_in_time || att.in_time,
          ""
        );
        if (!recDate || isInvalidFormat) return;

        const rawLid = Number(att.raw_labour_id || 0);
        const lid = Number(att.labour_id || 0);
        const uid = Number(att.user_id || 0);
        const attName = normalizeWorkerName(att.labour_name || att.full_name || att.name);
        if (rawLid > 0) existingKeys.add(`lid_${rawLid}_${recDate}`);
        if (lid > 0) existingKeys.add(`lid_${lid}_${recDate}`);
        if (uid > 0) existingKeys.add(`uid_${uid}_${recDate}`);
        if (attName && attName !== "unknown worker") existingKeys.add(`name_${attName}_${recDate}`);
      });

      setInactiveLabourIds(inactives);
      setInactiveWorkerCodes(inactiveCodes);
      setProjectLaboursMap(allowedMap);
      setProjectLaboursByCode(codeMap);
      setProjectLaboursList(allowedList);
      setExistingAttendanceKeys(existingKeys);
    }).catch(() => {});
  }, [isOpen, projectId]);

  useEffect(() => {
    if (existingAttendanceKeys.size === 0) return;
    setParsedRows((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next = prev.map((row) => {
        if (!row.date || row.duplicateType === "existing") return row;
        const normName = normalizeWorkerName(row.labour_name);
        const matchesExisting =
          (row.labour_id > 0 && existingAttendanceKeys.has(`lid_${row.labour_id}_${row.date}`)) ||
          (row.resolved_user_id && existingAttendanceKeys.has(`uid_${row.resolved_user_id}_${row.date}`)) ||
          (normName && existingAttendanceKeys.has(`name_${normName}_${row.date}`));
        if (!matchesExisting) return row;
        changed = true;
        const msg = `Duplicate attendance — already recorded for ${row.date}.`;
        return {
          ...row,
          isDuplicate: true,
          duplicateType: "existing" as const,
          duplicateMessage: msg,
          isValid: false,
          error: row.error || msg
        };
      });
      return changed ? next : prev;
    });
  }, [existingAttendanceKeys]);

  if (!isOpen) return null;

  const downloadSampleTemplate = () => {
    const today = getISTDateString();
    const sampleData = projectLaboursList.length > 0
      ? projectLaboursList.slice(0, 3).map((l: any, idx: number) => ({
          "Worker Code": getDisplayWorkerCode(l),
          "Labour Name": l.labour_name || l.name || `Worker ${getDisplayWorkerCode(l)}`,
          "Date (YYYY-MM-DD)": today,
          "In Time (HH:MM)": idx === 1 ? "09:15" : "08:30",
          "Out Time (HH:MM)": idx === 2 ? "13:00" : "17:30",
          "Status (Present/Late/Half-Day)": idx === 1 ? "Late" : idx === 2 ? "Half-Day" : "Present",
          "Remarks": idx === 1 ? "Late by 45 mins" : idx === 2 ? "Half-day shift" : "Regular shift"
        }))
      : [
          {
            "Worker Code": "LAB001",
            "Labour Name": "Ramesh Kumar",
            "Date (YYYY-MM-DD)": today,
            "In Time (HH:MM)": "08:30",
            "Out Time (HH:MM)": "17:30",
            "Status (Present/Late/Half-Day)": "Present",
            "Remarks": "Regular shift"
          }
        ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Attendance_Template");
    XLSX.writeFile(wb, "bulk_attendance_template.xlsx");
    toast.success("Sample template downloaded");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    const validTypes = [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
      "text/csv"
    ];

    if (!validTypes.includes(selectedFile.type) && !selectedFile.name.match(/\.(xlsx|xls|csv)$/i)) {
      toast.error("Please upload a valid Excel (.xlsx, .xls) or CSV file");
      return;
    }

    setFile(selectedFile);
    parseFile(selectedFile);
    e.target.value = "";
  };

  const parseFile = (fileToParse: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rawJson: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

        if (rawJson.length === 0) {
          toast.error("The uploaded file is empty");
          return;
        }

        const today = getISTDateString();
        const seenInFileMap = new Map<string, number>();

        const rows: ParsedAttendanceRow[] = rawJson.map((row, idx) => {
          const rawCodeValue = String(
            row["Worker Code"] ||
            row["worker_code"] ||
            row["Labour Code"] ||
            row["labour_code"] ||
            row["Code"] ||
            row["Labour ID"] ||
            row["labour_id"] ||
            row["ID"] ||
            row["Worker ID"] ||
            ""
          ).trim();
          const normCode = normalizeWorkerCode(rawCodeValue);
          const numericFallbackId = /^\d+$/.test(rawCodeValue) ? Number(rawCodeValue) : 0;

          const matchedProjectLabour =
            (normCode ? projectLaboursByCode.get(normCode) : undefined) ||
            (numericFallbackId > 0 ? projectLaboursMap.get(numericFallbackId) : undefined);

          const labourId = Number(
            matchedProjectLabour?.id ||
            matchedProjectLabour?.labour_id ||
            numericFallbackId ||
            0
          );
          const resolvedUid = Number(matchedProjectLabour?._resolvedUserId || matchedProjectLabour?.user_id || 0);
          const displayWorkerCode = matchedProjectLabour
            ? getDisplayWorkerCode(matchedProjectLabour)
            : rawCodeValue || (labourId > 0 ? `LAB${String(labourId).padStart(3, "0")}` : "-");

          const labourName = String(
            matchedProjectLabour?.labour_name ||
            row["Labour Name"] ||
            row["labour_name"] ||
            row["Name"] ||
            row["Worker Name"] ||
            (displayWorkerCode !== "-" ? `Worker ${displayWorkerCode}` : "Unknown")
          ).trim();

          const rawDateVal = row["Date (YYYY-MM-DD)"] ?? row["Date"] ?? row["attendance_date"] ?? "";
          const { date, isInvalidFormat } = normalizeExcelDate(rawDateVal, today);
          const inTime = normalizeExcelTime(row["In Time (HH:MM)"] ?? row["In Time"] ?? row["in_time"], "08:30");
          const outTime = normalizeExcelTime(row["Out Time (HH:MM)"] ?? row["Out Time"] ?? row["out_time"], "");
          const status = String(row["Status (Present/Late/Half-Day)"] || row["Status"] || row["status"] || "Present").trim();
          const remarks = String(row["Remarks"] || row["remarks"] || "").trim();

          const isInSelectedProject = !projectId || !!matchedProjectLabour;
          const isInactive =
            (labourId > 0 && inactiveLabourIds.has(labourId)) ||
            (normCode ? inactiveWorkerCodes.has(normCode) : false) ||
            (matchedProjectLabour ? isInactiveLabour(matchedProjectLabour) : false);

          const isFutureDate = Boolean(!isInvalidFormat && date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date > today);

          const normLabName = normalizeWorkerName(matchedProjectLabour?.labour_name || labourName);
          const isExistingDuplicate = Boolean(
            date &&
            !isInvalidFormat &&
            (
              (labourId > 0 && existingAttendanceKeys.has(`lid_${labourId}_${date}`)) ||
              (resolvedUid > 0 && existingAttendanceKeys.has(`uid_${resolvedUid}_${date}`)) ||
              (normLabName && existingAttendanceKeys.has(`name_${normLabName}_${date}`))
            )
          );

          const dedupWorkerKey = labourId > 0
            ? `lid_${labourId}`
            : normCode
              ? `code_${normCode}`
              : normLabName
                ? `name_${normLabName}`
                : "";
          const fileEntryKey = dedupWorkerKey && date ? `${dedupWorkerKey}_${date}` : "";
          const firstSeenRow = fileEntryKey ? seenInFileMap.get(fileEntryKey) : undefined;
          const isFileDuplicate = Boolean(fileEntryKey && firstSeenRow !== undefined);
          if (fileEntryKey && firstSeenRow === undefined) {
            seenInFileMap.set(fileEntryKey, idx + 1);
          }

          const isDuplicate = isExistingDuplicate || isFileDuplicate;
          const duplicateType: "file" | "existing" | undefined = isExistingDuplicate
            ? "existing"
            : isFileDuplicate
              ? "file"
              : undefined;
          const duplicateMessage = isExistingDuplicate
            ? `Duplicate attendance — already recorded for ${date}.`
            : isFileDuplicate
              ? `Duplicate attendance in file (matches Row ${firstSeenRow}).`
              : undefined;

          const isValid =
            !!rawCodeValue &&
            labourId > 0 &&
            !!date &&
            !isInvalidFormat &&
            !isFutureDate &&
            !isInactive &&
            isInSelectedProject &&
            !isDuplicate;

          const rowError = !rawCodeValue || !date
            ? "Missing Worker Code or Date"
            : isInvalidFormat
              ? "Invalid date format (use YYYY-MM-DD)"
              : isFutureDate
                ? "Cannot mark attendance for future dates."
                : isInactive
                  ? "Inactive labour — attendance restricted"
                  : !isInSelectedProject
                    ? "Worker Code not found or not assigned to the selected project"
                    : labourId <= 0
                      ? "Unrecognized Worker Code"
                      : duplicateMessage;

          return {
            labour_id: labourId,
            resolved_user_id: resolvedUid > 0 ? resolvedUid : undefined,
            worker_code: displayWorkerCode,
            labour_name: labourName,
            date,
            in_time: inTime,
            out_time: outTime,
            status,
            remarks,
            isDuplicate,
            duplicateType,
            duplicateMessage,
            isFutureDate,
            isValid,
            error: rowError
          };
        });

        setParsedRows(rows);
        setStep(2);
        const dupCount = rows.filter((r) => r.isDuplicate).length;
        const futCount = rows.filter((r) => r.isFutureDate).length;
        if (futCount > 0) {
          toast.error("Cannot mark attendance for future dates.");
        } else if (dupCount > 0) {
          toast.error(`${dupCount} duplicate attendance record${dupCount > 1 ? "s" : ""} detected during preview.`);
        } else {
          toast.success(`Parsed ${rows.length} attendance records`);
        }
      } catch (err) {
        console.error("Failed to parse file", err);
        toast.error("Failed to parse file. Please verify format.");
      }
    };
    reader.readAsArrayBuffer(fileToParse);
  };

  const handleImportSubmit = async () => {
    const today = getISTDateString();
    const seenSubmitKeys = new Set<string>();
    const validRows = parsedRows.filter((r) => {
      if (!r.isValid || r.isDuplicate || r.isFutureDate) return false;
      if (r.date && r.date > today) return false;
      const submitKey = `${r.labour_id}_${r.date}`;
      if (seenSubmitKeys.has(submitKey)) return false;
      seenSubmitKeys.add(submitKey);
      return true;
    });

    if (validRows.length === 0) {
      if (parsedRows.some((r) => r.isFutureDate)) {
        toast.error("Cannot mark attendance for future dates.");
      } else if (parsedRows.some((r) => r.isDuplicate)) {
        toast.error("Duplicate attendance detected. Duplicate records cannot be imported.");
      } else {
        toast.error("No valid attendance records to import");
      }
      return;
    }

    setIsUploading(true);
    const toastId = toast.loading(`Importing ${validRows.length} attendance records...`);

    try {
      const activeProjId = projectId ? Number(projectId) : 0;
      const labourIds = Array.from(new Set(validRows.map((r) => Number(r.labour_id)).filter((id) => id > 0)));
      const userIds = Array.from(
        new Set(
          validRows
            .map((r) => Number(projectLaboursMap.get(r.labour_id)?._resolvedUserId || 0))
            .filter((id) => id > 0)
        )
      );

      const bulkPayload: any = {
        project_id: activeProjId,
        remarks: "Bulk Excel/CSV Import"
      };
      if (userIds.length > 0) bulkPayload.user_ids = userIds;
      if (labourIds.length > 0) bulkPayload.labour_ids = labourIds;

      await labourService.bulkCheckIn(bulkPayload);

      // Sync into local mock cache with exact project & user mapping
      try {
        const stored = localStorage.getItem("mock_attendance_global");
        const list = stored ? JSON.parse(stored) : [];
        const newRecords = validRows.map((r) => {
          const matched = projectLaboursMap.get(r.labour_id);
          return {
            id: Math.floor(Math.random() * 10000) + 100,
            project_id: activeProjId,
            labour_id: r.labour_id,
            user_id: matched?._resolvedUserId || undefined,
            labour_name: matched?.labour_name || r.labour_name,
            worker_code: r.worker_code || `LAB${String(r.labour_id).padStart(3, "0")}`,
            attendance_date: r.date,
            in_time: r.in_time,
            out_time: r.out_time || null,
            status: r.status || "Present",
            remarks: r.remarks || "Bulk Imported",
            working_hours: 8,
            created_at: new Date().toISOString()
          };
        });
        localStorage.setItem("mock_attendance_global", JSON.stringify([...newRecords, ...list]));
      } catch (cacheErr) {
        console.error("Cache sync error:", cacheErr);
      }

      toast.success(`Successfully imported ${validRows.length} attendance records!`, { id: toastId });
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Bulk Import error:", err);
      const detail = err?.response?.data?.detail || err?.response?.data?.message || err?.message;
      toast.error(typeof detail === "string" ? detail : "Failed to import attendance", { id: toastId });
    } finally {
      setIsUploading(false);
    }
  };

  const validCount = parsedRows.filter((r) => r.isValid).length;
  const invalidCount = parsedRows.length - validCount;
  const duplicateCount = parsedRows.filter((r) => r.isDuplicate).length;
  const futureDateCount = parsedRows.filter((r) => r.isFutureDate).length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Bulk Upload / Import Labour Attendance"
      maxWidth="max-w-4xl"
      footer={
        <div className="flex items-center justify-between w-full">
          <div>
            {step === 2 && (
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setFile(null);
                  setParsedRows([]);
                }}
                className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
              >
                Upload Different File
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isUploading}
              className="px-5 py-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all"
            >
              Cancel
            </button>
            {step === 2 && (
              <button
                type="button"
                onClick={handleImportSubmit}
                disabled={isUploading || validCount === 0}
                className="px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all disabled:opacity-50 flex items-center gap-2"
              >
                {isUploading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Importing...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm & Import ({validCount})</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        {step === 1 && (
          <div className="space-y-6">
            <div className="p-4 bg-blue-50 border border-blue-100 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-bold text-blue-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  Excel / CSV Template
                </h4>
                <p className="text-xs text-blue-700 mt-1">
                  Upload daily attendance for 50–100+ labourers at once. Use the sample template for standard formatting.
                </p>
              </div>
              <button
                type="button"
                onClick={downloadSampleTemplate}
                className="px-4 py-2 bg-white border border-blue-200 text-blue-700 rounded-xl text-xs font-bold hover:bg-blue-100/50 transition-all flex items-center gap-2 shadow-sm shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Download Sample
              </button>
            </div>

            <div className="border-2 border-dashed border-slate-200 rounded-3xl p-8 text-center hover:border-primary/50 transition-all bg-slate-50/50">
              <input
                type="file"
                id="attendance-excel-upload"
                accept=".xlsx, .xls, .csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <label
                htmlFor="attendance-excel-upload"
                className="cursor-pointer flex flex-col items-center justify-center gap-3"
              >
                <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                  <Upload className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    Click to browse or drag & drop your Excel / CSV file
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Supports .xlsx, .xls, and .csv with columns: Worker Code, Labour Name, Date, In Time, Out Time, Status
                  </p>
                </div>
                <span className="mt-2 px-5 py-2 bg-primary text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-blue-600 transition-all">
                  Choose File
                </span>
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            {file && (
              <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary" />
                  <span className="text-xs font-bold text-slate-700">{file.name}</span>
                  <span className="text-[11px] text-slate-400">({(file.size / 1024).toFixed(1)} KB)</span>
                </div>
              </div>
            )}
            {/* Summary Stats */}
            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Rows</p>
                <p className="text-xl font-black text-slate-800 mt-0.5">{parsedRows.length}</p>
              </div>
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
                <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Valid Rows</p>
                <p className="text-xl font-black text-emerald-700 mt-0.5">{validCount}</p>
              </div>
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl">
                <p className="text-xs font-bold text-rose-600 uppercase tracking-wider">Invalid Rows</p>
                <p className="text-xl font-black text-rose-700 mt-0.5">{invalidCount}</p>
              </div>
            </div>

            {futureDateCount > 0 && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Cannot mark attendance for future dates.</p>
                  <p className="mt-0.5 text-rose-600">
                    {futureDateCount} record{futureDateCount > 1 ? "s contain" : " contains"} a future attendance date and will not be imported.
                  </p>
                </div>
              </div>
            )}

            {duplicateCount > 0 && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Duplicate Attendance Detected</p>
                  <p className="mt-0.5 text-amber-700">
                    {duplicateCount} duplicate record{duplicateCount > 1 ? "s were" : " was"} detected (repeated in this file or already marked in attendance) and blocked from import.
                  </p>
                </div>
              </div>
            )}

            {/* Preview Table */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-[340px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider text-[10px] sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Worker Code</th>
                    <th className="px-4 py-3">Labour Name</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">In Time</th>
                    <th className="px-4 py-3">Out Time</th>
                    <th className="px-4 py-3">Attendance Status</th>
                    <th className="px-4 py-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {parsedRows.map((row, idx) => (
                    <tr key={idx} className={row.isValid ? "hover:bg-slate-50" : "bg-rose-50/50"}>
                      <td className="px-4 py-2.5">
                        {row.isValid ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" /> Ready
                          </span>
                        ) : (
                          <div className="flex flex-col gap-0.5">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200 w-fit" title={row.error}>
                                <AlertCircle className="w-3 h-3" /> Error
                              </span>
                              {row.isDuplicate && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 w-fit" title={row.duplicateMessage}>
                                  <AlertTriangle className="w-3 h-3" /> Duplicate
                                </span>
                              )}
                            </div>
                            {row.error && <span className="text-[10px] text-rose-600 font-medium">{row.error}</span>}
                            {row.isDuplicate && row.duplicateMessage && row.error !== row.duplicateMessage && (
                              <span className="text-[10px] text-amber-700 font-medium">{row.duplicateMessage}</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-slate-800">{row.worker_code}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-700">{row.labour_name}</td>
                      <td className="px-4 py-2.5 text-slate-600">{row.date}</td>
                      <td className="px-4 py-2.5 text-slate-600">{row.in_time}</td>
                      <td className="px-4 py-2.5 text-slate-600">{row.out_time || "-"}</td>
                      <td className="px-4 py-2.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                          {row.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-400">{row.remarks || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default BulkImportAttendanceModal;

