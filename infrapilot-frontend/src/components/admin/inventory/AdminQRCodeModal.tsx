import React, { useEffect, useState } from "react";
import { Download, QrCode, X } from "lucide-react";

interface AdminQRCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  fileName: string;
  qrBlob: Blob | null;
  isLoading?: boolean;
  error?: string | null;
}

const AdminQRCodeModal: React.FC<AdminQRCodeModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  fileName,
  qrBlob,
  isLoading = false,
  error = null,
}) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!qrBlob) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(qrBlob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [qrBlob]);

  if (!isOpen) return null;

  const handleDownload = () => {
    if (!objectUrl) return;
    const ext = qrBlob?.type?.includes("svg") ? ".svg" : ".png";
    const safeName = fileName.endsWith(".png") || fileName.endsWith(".svg") ? fileName : `${fileName}${ext}`;
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-100 text-violet-700">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">{title}</h3>
              {subtitle && <p className="text-xs text-slate-500 font-medium">{subtitle}</p>}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center justify-center min-h-[260px]">
          {isLoading ? (
            <div className="flex flex-col items-center gap-3 text-slate-500">
              <div className="w-10 h-10 border-4 border-violet-100 border-t-violet-600 rounded-full animate-spin" />
              <p className="text-xs font-bold uppercase tracking-wider">Generating QR Code...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold text-center">
              {error}
            </div>
          ) : objectUrl ? (
            <div className="flex flex-col items-center gap-4">
              <div className="p-4 bg-white border-2 border-slate-200 rounded-2xl shadow-inner">
                <img src={objectUrl} alt={title} className="w-52 h-52 object-contain" />
              </div>
              <button
                onClick={handleDownload}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold shadow-md shadow-violet-600/20 transition-all"
              >
                <Download className="w-4 h-4" />
                Download QR Image
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-400">No QR code generated.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminQRCodeModal;
