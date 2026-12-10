import React from "react";
import type { Supplier } from "../../../types/material";

interface ViewSupplierModalProps {
    isOpen: boolean;
    onClose: () => void;
    supplier: Supplier | null;
    masterMaterials?: any[];
}

const ViewSupplierModal: React.FC<ViewSupplierModalProps> = ({ isOpen, onClose, supplier, masterMaterials = [] }) => {
    if (!isOpen || !supplier) return null;

    const assignedMasterIds = Array.isArray(supplier.material_master_ids) ? supplier.material_master_ids : [];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col font-inter animate-in fade-in zoom-in duration-200 max-h-[90vh]">
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                    <h3 className="text-xl font-black text-slate-800 tracking-tight">Supplier Details</h3>
                    <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
                        ✕
                    </button>
                </div>

                <div className="p-6 space-y-6 overflow-y-auto">
                    <div className="bg-primary/5 p-4 rounded-xl border border-primary/10 flex justify-between items-center">
                        <div>
                            <p className="text-xs font-bold text-slate-500 uppercase">Supplier Name</p>
                            <h3 className="text-xl font-bold text-slate-800 mt-1">{supplier.name}</h3>
                        </div>
                        <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-sm border border-slate-100 font-black text-slate-400 text-xl">
                            {supplier.name.charAt(0).toUpperCase()}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Contact Person</p>
                            <p className="font-bold text-slate-700">{supplier.contactPerson || "N/A"}</p>
                        </div>
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">GST Number</p>
                            <p className="font-bold text-slate-700 uppercase">{supplier.gst || "N/A"}</p>
                        </div>
                    </div>

                    {(() => {
                        const rawContact = String(supplier.contact || (supplier as any).phone_email || "").trim();
                        const emailMatch = rawContact.match(/[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+/);
                        const withoutEmail = rawContact.replace(/[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+/g, " ").trim();
                        const resolvedPhone =
                            supplier.phone ||
                            withoutEmail.match(/\d{10,15}/)?.[0] ||
                            (!rawContact.includes("@") && rawContact ? rawContact : "");
                        const resolvedEmail = supplier.email || emailMatch?.[0] || "";
                        return (
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Phone Number</p>
                            <p className="font-semibold text-slate-700">{resolvedPhone || "N/A"}</p>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Email Address</p>
                            <p className="font-semibold text-slate-700">{resolvedEmail || "N/A"}</p>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Address</p>
                            <p className="font-semibold text-slate-700 whitespace-pre-wrap">{supplier.address || "N/A"}</p>
                        </div>
                    </div>
                        );
                    })()}

                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Material Masters ({assignedMasterIds.length})</p>
                        {assignedMasterIds.length === 0 ? (
                            <p className="text-xs font-medium text-slate-400">No material masters assigned</p>
                        ) : (
                            <div className="flex flex-wrap gap-1.5">
                                {assignedMasterIds.map((id) => {
                                    const mm = masterMaterials.find((m: any) => Number(m.id) === Number(id));
                                    const label = mm?.title || mm?.name || mm?.material_name || `Master #${id}`;
                                    return (
                                        <span key={id} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700">
                                            {label}
                                        </span>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50">
                    <button
                        onClick={onClose}
                        className="px-6 py-2.5 text-sm font-bold text-white bg-primary hover:bg-blue-600 rounded-xl shadow-lg shadow-primary/20 transition-all active:scale-95"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ViewSupplierModal;
