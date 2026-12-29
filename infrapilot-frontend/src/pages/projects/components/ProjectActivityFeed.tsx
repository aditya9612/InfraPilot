/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { LayoutGrid, List as ListIcon, Upload, Trash2 } from "lucide-react";
import { useAppDispatch } from "../../../redux/hooks";
import actions from "../../../redux/features/projects/project.actions";
import { sitePhotoService } from "../../../services/sitePhotoService";
import { formatDateBySettings } from "../../../utils/dateUtils";
import Pagination from "../../../components/common/Pagination";
import ConfirmModal from "../../../components/common/ConfirmModal";
import UploadPhotoModal from "../../../components/forms/UploadPhotoModal";

const CARD = "bg-white rounded-2xl p-6 shadow-sm border border-slate-100";
const INPUT = "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm";
const LABEL = "block text-xs font-bold text-slate-500 uppercase mb-2";
const SIZE = 10;

interface Props {
  view: "Photos" | "OT Policy" | "Logs";
  project: any;
  projectId: number;
  photos: any[];
  logs: any[];
  run: (request: () => Promise<unknown>, success: string) => Promise<boolean>;
}

const ProjectActivityFeed = ({ view, project, projectId, photos, logs, run }: Props) => {
  const dispatch = useAppDispatch();
  const [grid, setGrid] = useState(true);
  const [viewing, setViewing] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const url = (path: string) => sitePhotoService.resolveUrl(path) || "";
  const policy = project.ot_policy;

  const upload = async (formData: FormData) => {
    const ok = await run(() => sitePhotoService.uploadPhoto(formData), "Photo uploaded successfully");
    if (!ok) throw new Error("Failed to upload photo");
  };

  const removePhoto = async () => {
    if (deleteId === null) return;
    const ok = await run(() => sitePhotoService.deletePhoto(deleteId), "Photo deleted successfully");
    if (ok) setDeleteId(null);
  };

  const saveOTPolicy = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const num = (key: string, fallback: number) => Number(data.get(key) || fallback);
    const policyData = {
      policy_type: data.get("policy_type") as string,
      normal_day_multiplier: num("normal_day_multiplier", 1),
      sunday_multiplier: num("sunday_multiplier", 1),
      holiday_multiplier: num("holiday_multiplier", 1),
      fixed_ot_rate: num("fixed_ot_rate", 0),
    };
    await run(() => dispatch(actions.updateOTPolicyAction({ projectId, policyData })).unwrap(), "OT Policy updated!");
  };

  if (view === "OT Policy") {
    return (
      <div className={CARD}>
        <h3 className="text-lg font-bold text-slate-800 mb-2">Overtime (OT) Policy Configuration</h3>
        <p className="text-sm text-slate-500 mb-6">Manage overtime rules and rates for labor members logged on this site.</p>
        <form onSubmit={saveOTPolicy} className="space-y-4 max-w-xl">
          <div>
            <label className={LABEL}>Policy Type *</label>
            <select required name="policy_type" defaultValue={policy?.policy_type || ""} className={INPUT}>
              <option value="" disabled>Select Policy Type</option>
              <option value="Multiplier">Multiplier Base (e.g. 1.5x)</option>
              <option value="FixedRate">Fixed Rate (Currency/hr)</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {([["Normal Day (x)", "normal_day_multiplier", 1.5], ["Sunday (x)", "sunday_multiplier", 2], ["Holiday (x)", "holiday_multiplier", 3]] as const).map(([label, name, fallback]) => (
              <div key={name}>
                <label className={LABEL}>{label}</label>
                <input type="number" step="0.1" name={name} defaultValue={policy?.[name] ?? fallback} className={INPUT} />
              </div>
            ))}
          </div>
          <div>
            <label className={LABEL}>Fixed OT Rate (Amount)</label>
            <input type="number" step="0.1" name="fixed_ot_rate" defaultValue={policy?.fixed_ot_rate ?? 0} className={INPUT} />
            <p className="text-[10px] text-slate-400 mt-1">If 'Fixed Rate' is selected, this exact amount is applied per OT hour.</p>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="px-6 py-2 bg-primary text-white text-sm font-bold rounded-xl">Save OT Policy</button>
          </div>
        </form>
      </div>
    );
  }

  if (view === "Logs") {
    return (
      <div className={CARD}>
        <h3 className="font-bold text-slate-800 mb-4">Project Activity Logs ({logs.length})</h3>
        {logs.length === 0 && <p className="py-16 text-center text-slate-400">No activity logs found for this project.</p>}
        {logs.slice((page - 1) * SIZE, page * SIZE).map((log, i) => {
          const when = log.created_at || log.timestamp || log.date;
          const user = log.user_name || log.performed_by || log.actor || log.created_by;
          const type = log.action_type || log.event_type || log.type;
          return (
            <div key={log.id ?? i} className="p-3 mb-2 rounded-xl border border-slate-100">
              <div className="flex justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800">{log.message || log.action || log.description || log.event || "Activity logged"}</p>
                {type && <span className="text-[9px] font-bold uppercase px-2 py-0.5 bg-slate-100 text-slate-500 rounded-full">{type}</span>}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                {user && <span className="font-bold text-primary mr-3">{user}</span>}
                {when ? new Date(when).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}
              </p>
            </div>
          );
        })}
        {logs.length > 0 && <Pagination currentPage={page - 1} totalItems={logs.length} pageSize={SIZE} onPageChange={(p) => setPage(p + 1)} label="entries" />}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-slate-800">Site Photos Gallery</h3>
        <div className="flex gap-3">
          <button onClick={() => setGrid(!grid)} title="Change view" className="p-2 bg-slate-100 rounded-xl">
            {grid ? <ListIcon className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
          </button>
          <button onClick={() => setUploadOpen(true)} className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl text-sm font-bold">
            <Upload className="w-4 h-4" /> Upload Photo
          </button>
        </div>
      </div>

      {photos.length === 0 && <p className="py-20 text-center text-slate-400">No site photos uploaded yet.</p>}

      <div className={grid ? "grid grid-cols-3 md:grid-cols-6 lg:grid-cols-8 gap-3" : "space-y-2"}>
        {photos.map((photo) => (
          <div key={photo.id} className={grid ? "relative group" : "flex items-center gap-4 p-4 bg-white rounded-xl"}>
            <img src={url(photo.url)} alt={photo.description} onClick={() => setViewing(url(photo.url))} className={`object-cover rounded-xl cursor-pointer ${grid ? "w-full aspect-square" : "w-16 h-16"}`} />
            {!grid && (
              <div className="flex-1">
                <p className="font-bold text-sm text-slate-800">{photo.title || "Photo"}</p>
                <p className="text-xs text-slate-500">{photo.description || "No description provided."}</p>
                <p className="text-[10px] text-slate-400">{photo.created_at ? formatDateBySettings(photo.created_at) : "N/A"}</p>
              </div>
            )}
            <button onClick={() => setDeleteId(photo.id)} title="Delete Photo" className={`p-1.5 bg-red-500 text-white rounded-lg ${grid ? "absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100" : ""}`}>
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      {viewing && (
        <div onClick={() => setViewing(null)} className="fixed inset-0 z-[100] bg-slate-900/95 flex items-center justify-center p-4 cursor-pointer">
          <img src={viewing} alt="Enlarged" className="max-w-full max-h-full object-contain rounded-lg" />
        </div>
      )}

      <UploadPhotoModal isOpen={uploadOpen} onClose={() => setUploadOpen(false)} onSubmit={upload} projectId={projectId} />
      <ConfirmModal isOpen={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={removePhoto} title="Delete Photo" message="Are you sure you want to delete this photo?" confirmText="Delete" type="danger" />
    </div>
  );
};

export default ProjectActivityFeed;