import React from "react";
import { Check, Search, X } from "lucide-react";

interface MaterialMasterMultiSelectProps {
  masterMaterials: any[];
  selectedIds: number[];
  onChange: (nextIds: number[]) => void;
  loading?: boolean;
  error?: string;
}

const getMasterLabel = (mm: any): string =>
  String(mm?.title || mm?.name || mm?.material_name || `Master #${mm?.id ?? ""}`).trim();

const MaterialMasterMultiSelect: React.FC<MaterialMasterMultiSelectProps> = ({
  masterMaterials,
  selectedIds,
  onChange,
  loading = false,
  error,
}) => {
  const activeMasters = React.useMemo(() => {
    const filtered = masterMaterials.filter((mm: any) => mm && Number(mm.id) > 0 && mm?.is_active !== false);
    const list = filtered.length > 0 ? filtered : masterMaterials.filter((mm: any) => mm && Number(mm.id) > 0);
    return [...list].sort((a, b) => getMasterLabel(a).localeCompare(getMasterLabel(b)));
  }, [masterMaterials]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const visibleMasters = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return activeMasters;

    return activeMasters.filter((mm: any) =>
      [
        getMasterLabel(mm),
        mm?.brand,
        mm?.category,
        mm?.unit,
        mm?.unit_name,
        mm?.material_code,
        mm?.specification,
      ].some(value => String(value || "").toLowerCase().includes(query))
    );
  }, [activeMasters, searchQuery]);

  const selectedSet = React.useMemo(() => new Set<number>(selectedIds.map(Number)), [selectedIds]);

  const toggleId = (id: number) => {
    if (selectedSet.has(id)) {
      onChange(selectedIds.filter((x) => Number(x) !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  return (
    <div
      className={`rounded-xl border overflow-hidden bg-white transition-all ${
        error ? "border-rose-300 ring-2 ring-rose-500/10" : "border-slate-300"
      }`}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-200">
        <span className="text-xs font-semibold text-slate-600">
          {selectedIds.length > 0
            ? `${selectedIds.length} Material Master${selectedIds.length > 1 ? "s" : ""} selected`
            : "Select Material Masters (Optional)"}
        </span>
        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[11px] font-bold text-rose-500 hover:text-rose-600 transition-colors"
          >
            Clear
          </button>
        )}
      </div>

      <div className="relative border-b border-slate-100 px-3 py-2">
        <Search className="pointer-events-none absolute left-6 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={searchQuery}
          onChange={event => setSearchQuery(event.target.value)}
          placeholder="Search material masters..."
          aria-label="Search material masters"
          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition-colors placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/10"
        />
      </div>

      {/* Selected pills */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-3 py-2 bg-primary/[0.03] border-b border-slate-100">
          {selectedIds.map((id) => {
            const mm = activeMasters.find((m: any) => Number(m.id) === Number(id)) ||
              masterMaterials.find((m: any) => Number(m.id) === Number(id));
            const label = mm ? getMasterLabel(mm) : `Master #${id}`;
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-primary/10 text-primary text-[11px] font-bold max-w-full"
              >
                <span className="truncate max-w-[180px]">{label}</span>
                <button
                  type="button"
                  onClick={() => toggleId(Number(id))}
                  className="hover:text-rose-600 shrink-0"
                  aria-label={`Remove ${label}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Checklist */}
      <div className="max-h-44 overflow-y-auto overflow-x-hidden divide-y divide-slate-100">
        {loading ? (
          <div className="px-3 py-4 text-center text-xs font-medium text-slate-400">
            Loading material masters...
          </div>
        ) : activeMasters.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs font-medium text-slate-400">
            No material masters found.
          </div>
        ) : visibleMasters.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs font-medium text-slate-400">
            No material masters match your search.
          </div>
        ) : (
          visibleMasters.map((mm: any) => {
            const id = Number(mm.id);
            const checked = selectedSet.has(id);
            const label = getMasterLabel(mm);
            const unitLabel = mm?.unit || mm?.unit_name;
            return (
              <label
                key={id}
                className={`flex items-center justify-between gap-3 px-3 py-2 cursor-pointer transition-colors select-none ${
                  checked ? "bg-primary/5 hover:bg-primary/10" : "hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleId(id)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                      checked
                        ? "bg-primary border-primary text-white"
                        : "bg-white border-slate-300 text-transparent"
                    }`}
                  >
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs truncate ${checked ? "font-bold text-slate-900" : "font-medium text-slate-700"}`}>
                      {label}
                    </p>
                    {mm?.brand && (
                      <p className="text-[10px] text-slate-400 truncate">{mm.brand}</p>
                    )}
                  </div>
                </div>
                {unitLabel && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                    {unitLabel}
                  </span>
                )}
              </label>
            );
          })
        )}
      </div>
    </div>
  );
};

export default MaterialMasterMultiSelect;
