import React from "react";
import { Edit2, Trash2, Eye, QrCode } from "lucide-react";
import type { Supplier } from "../../../types/material";

interface SupplierTableProps {
  suppliers: Supplier[];
  onEdit: (supplier: Supplier) => void;
  onDelete: (id: number) => void;
  onView: (id: number) => void;
  onDownloadQR?: (supplier: Supplier) => void;
}

const SupplierTable: React.FC<SupplierTableProps> = ({
  suppliers,
  onEdit,
  onDelete,
  onView,
  onDownloadQR,
}) => {
  return (
    <div className="overflow-x-auto min-h-[300px]">
      <table className="w-full text-left">
        <thead>
          <tr className="bg-slate-50/50 text-slate-400 text-[10px] font-bold uppercase tracking-widest border-b border-slate-50">
            <th className="px-6 py-4">Supplier Name</th>
            <th className="px-6 py-4">Contact Person</th>
            <th className="px-6 py-4">Phone / Email</th>
            <th className="px-6 py-4">Address</th>
            <th className="px-6 py-4">GST Number</th>
            <th className="px-6 py-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {suppliers.map((sup) => (
            <tr key={sup.id} className="hover:bg-slate-50/50 transition-colors">
              <td className="px-6 py-4">
                <p className="font-bold text-slate-700">{sup.name}</p>
              </td>
              <td className="px-6 py-4 text-sm font-semibold text-slate-600">
                {/* Contact person isn't in the new simplified API but we can handle it if present in data */}
                {sup.contactPerson || "N/A"}
              </td>
              <td className="px-6 py-4 text-sm font-semibold text-slate-600">
                <div className="flex flex-col gap-0.5">
                  {(() => {
                    const rawContact = String(sup.contact || (sup as any).phone_email || "").trim();
                    const emailMatch = rawContact.match(/[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+/);
                    const withoutEmail = rawContact.replace(/[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+/g, " ").trim();
                    const phone = sup.phone || withoutEmail.match(/\d{10,15}/)?.[0] || (!rawContact.includes("@") ? rawContact : "");
                    const email = sup.email || emailMatch?.[0] || "";
                    return (
                      <>
                        {phone && (
                          <span className="text-sm font-semibold text-slate-700 block">
                            {phone}
                          </span>
                        )}
                        {email && (
<<<<<<< HEAD
                          <span className="text-sm font-semibold text-slate-700 block">
=======
                          <span className="block font-semibold text-slate-800 text-xs hover:underline">
>>>>>>> testing
                            {email}
                          </span>
                        )}
                        {!phone && !email && (
                          <span className="text-slate-400 text-sm font-normal">N/A</span>
                        )}
                      </>
                    );
                  })()}
                </div>
              </td>
              <td className="px-6 py-4 text-sm font-semibold text-slate-600 max-w-[200px] truncate">
                {sup.address || "N/A"}
              </td>
              <td className="px-6 py-4 text-sm font-bold text-slate-700">
                {sup.gst || "N/A"}
              </td>
              <td className="px-6 py-4 text-right">
                <div className="flex items-center justify-end gap-3">
                  {onDownloadQR && (
                    <button
                      onClick={() => onDownloadQR(sup)}
                      className="p-1.5 text-slate-400 hover:text-violet-600 transition-all duration-200"
                      title="Generate Supplier QR Code"
                    >
                      <QrCode className="w-4.5 h-4.5" strokeWidth={1.5} />
                    </button>
                  )}
                  <button
                    onClick={() => onView(sup.id)}
                    className="p-1.5 text-slate-400 hover:text-blue-500 transition-all duration-200"
                    title="View Supplier"
                  >
                    <Eye className="w-4.5 h-4.5" strokeWidth={1.5} />
                  </button>
                  <button
                    onClick={() => onEdit(sup)}
                    className="p-1.5 text-slate-400 hover:text-amber-500 transition-all duration-200"
                    title="Edit Supplier"
                  >
                    <Edit2 className="w-4.5 h-4.5" strokeWidth={1.5} />
                  </button>
                  <button
                    onClick={() => onDelete(sup.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-500 transition-all duration-200"
                    title="Delete Supplier"
                  >
                    <Trash2 className="w-4.5 h-4.5" strokeWidth={1.5} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
          {suppliers.length === 0 && (
            <tr>
              <td colSpan={6} className="py-12 text-center text-slate-400">
                No suppliers found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default SupplierTable;
