import React, { useState, useEffect } from "react";
import Modal from "../common/Modal";
import { Printer, Download } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import logo from "../../assets/logo.png";
import { settingsService } from "../../services/settingsService";
import { quotationService } from "../../services/quotationService";
import type { CompanySettings } from "../../types/settings";
import toast from "react-hot-toast";

interface QuotationPreviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    data: any;
    forceLocal?: boolean;
    onDownloadSave?: () => Promise<string | number | null | undefined>;
}

const QuotationPreviewModal: React.FC<QuotationPreviewModalProps> = ({
    isOpen,
    onClose,
    data,
    forceLocal = false,
    onDownloadSave,
}) => {
    const [companyInfo, setCompanyInfo] = useState<CompanySettings | null>(null);

    useEffect(() => {
        if (isOpen) {
            const fetchBranding = async () => {
                try {
                    const settings = await settingsService.getCompanySettings();
                    setCompanyInfo(settings);
                } catch (err) {
                    console.error("Failed to fetch branding for quotation", err);
                }
            };
            fetchBranding();
        }
    }, [isOpen]);

    if (!data) return null;

    const currentLogo = companyInfo?.company_logo ? settingsService.resolveUrl(companyInfo.company_logo) : logo;
    const currentSignature = companyInfo?.signature_image ? settingsService.resolveUrl(companyInfo.signature_image) : null;

    const normalizeProjectType = (value: string | null | undefined) => {
        const projectType = (value || "")
            .trim()
            .replace(/^projecttype[.:]\s*/i, "")
            .replace(/[_-]+/g, " ");
        return projectType.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase()) || "Residential";
    };

    const numberToWords = (num: number) => {
        const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
        const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

        const inWords = (n: any): string => {
            if ((n = n.toString()).length > 9) return 'overflow';
            let n_arr: any = ('000000000' + n).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
            if (!n_arr) return '';
            let str = '';
            str += (n_arr[1] != 0) ? (a[Number(n_arr[1])] || b[n_arr[1][0]] + ' ' + a[n_arr[1][1]]) + 'Crore ' : '';
            str += (n_arr[2] != 0) ? (a[Number(n_arr[2])] || b[n_arr[2][0]] + ' ' + a[n_arr[2][1]]) + 'Lakh ' : '';
            str += (n_arr[3] != 0) ? (a[Number(n_arr[3])] || b[n_arr[3][0]] + ' ' + a[n_arr[3][1]]) + 'Thousand ' : '';
            str += (n_arr[4] != 0) ? (a[Number(n_arr[4])] || b[n_arr[4][0]] + ' ' + a[n_arr[4][1]]) + 'Hundred ' : '';
            str += (n_arr[5] != 0) ? ((str != '') ? 'and ' : '') + (a[Number(n_arr[5])] || b[n_arr[5][0]] + ' ' + a[n_arr[5][1]]) : '';
            return str;
        };

        const amount = Math.floor(num);
        const paisa = Math.round((num - amount) * 100);
        let res = inWords(amount) + "Rupees Only";
        if (paisa > 0) {
            res = inWords(amount) + "Rupees and " + inWords(paisa) + "Paise Only";
        }
        return res;
    };

    const buildQuotationPDF = () => {
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.width;
        const pageHeight = doc.internal.pageSize.height;

        const primaryBlue: [number, number, number] = [31, 78, 121]; // #1F4E79 (Screenshot table header)
        const greenAccent: [number, number, number] = [74, 182, 94]; // #4AB65E

        const drawFooter = (pdfDoc: jsPDF) => {
            const footerY = pageHeight - 35;
            pdfDoc.setFillColor(greenAccent[0], greenAccent[1], greenAccent[2]);
            pdfDoc.rect(10, footerY - 2, pageWidth - 20, 1.5, "F");
            pdfDoc.setFillColor(238, 238, 238);
            pdfDoc.rect(10, footerY, pageWidth - 20, 25, "F");

            pdfDoc.setFontSize(7);
            pdfDoc.setTextColor(0, 0, 0);
            pdfDoc.text(companyInfo?.mobile_number || "9876543210", 25, footerY + 8);
            pdfDoc.text(companyInfo?.email || "info@infrapilot.com", 25, footerY + 16);
            pdfDoc.text("@infrapilot_project", 85, footerY + 8);
            pdfDoc.text(companyInfo?.mobile_number || "9999999999", 85, footerY + 16);
            pdfDoc.text(companyInfo?.address || "Office No. 101, Skyline Tower, MG Road, Pune", 145, footerY + 8, { maxWidth: 50 });
            pdfDoc.text(companyInfo?.website || "https://www.infrapilot.com/", 145, footerY + 18);
        };

        const drawHeader = (pdfDoc: jsPDF, isFirstPage = false) => {
            if (currentLogo) {
                try { pdfDoc.addImage(currentLogo, 'PNG', 15, 10, 25, 20); } catch (e) { }
            }
            pdfDoc.setFontSize(22);
            pdfDoc.setFont("helvetica", "bold");
            pdfDoc.setTextColor(primaryBlue[0], primaryBlue[1], primaryBlue[2]);
            pdfDoc.text("PROJECT QUOTATION", pageWidth / 2 + 10, 25, { align: "center" });

            if (isFirstPage) {
                pdfDoc.setFontSize(10);
                pdfDoc.setTextColor(0, 0, 0);
                pdfDoc.setFont("helvetica", "bold");
                pdfDoc.text(companyInfo?.company_name || "Infra Pilot", 15, 45);
                pdfDoc.setFontSize(8);
                pdfDoc.setFont("helvetica", "normal");
                pdfDoc.text(`GST: ${companyInfo?.gst_number || "27ABCDE1234F1Z5"}`, 15, 50);
                pdfDoc.text(`Mobile: ${companyInfo?.mobile_number || "9876543210"}`, 15, 54);
                pdfDoc.text(`Email: ${companyInfo?.email || "info@infrapilot.com"}`, 15, 58);
            }
        };

        const drawTable = (pdfDoc: jsPDF, title: string, head: string[][], body: any[][], startY: number) => {
            if (title) {
                pdfDoc.setFontSize(11);
                pdfDoc.setFont("helvetica", "bold");
                pdfDoc.setTextColor(0, 0, 0);
                pdfDoc.text(title, 15, startY);
                startY += 4;
            }
            autoTable(pdfDoc, {
                startY: startY,
                head: head,
                body: body,
                theme: 'grid',
                headStyles: { fillColor: primaryBlue, textColor: [255, 255, 255], fontSize: 9, fontStyle: 'bold' },
                bodyStyles: { fontSize: 8, textColor: [0, 0, 0] },
                styles: { cellPadding: 2, lineWidth: 0.1, lineColor: [0, 0, 0] },
                margin: { left: 15, right: 15 },
                didDrawPage: () => { drawFooter(pdfDoc); }
            });
            return (pdfDoc as any).lastAutoTable.finalY + 8;
        };

        const checkPageBreak = (neededSpace: number = 30) => {
            if (curY + neededSpace > pageHeight - 40) {
                doc.addPage();
                drawHeader(doc);
                curY = 40;
            } else {
                curY += 5; // slight spacing between sections
            }
        };

        // --- Page 1 ---
        drawHeader(doc, true);
        let curY = 65;
        const topTableData = [
            ['Quotation No', data.invoiceNo || 'Draft'],
            ['Date', data.date || 'N/A'],
        ];
        if (!data.isDraft) {
            topTableData.push(
                ['Project', data.projectName || 'N/A'],
                ['Project Type', normalizeProjectType(data.projectType)],
                ['Engineer', data.engineerName || 'Er. Tejas Dhande'],
                ['Work Order', data.workOrderNo || 'N/A']
            );
        }
        curY = drawTable(doc, "", [['Field', 'Value']], topTableData, curY);

        curY = drawTable(doc, "Client Details", [['Field', 'Value']], [
            ['Client Name', data.clientName || 'N/A'],
            ['Billing Address', data.clientAddress || 'N/A'],
            ['Site Address', data.clientAddress || 'N/A'],
            ['Mobile', data.clientMobile || data.clientMobileNo || 'N/A'],
            ['GST Number', data.clientGst || data.clientGstNo || 'N/A']
        ], curY);

        curY = drawTable(doc, "Item Details", [['Item', 'Qty', 'Unit', 'Rate', 'Amount']],
            data.items?.map((it: any) => [it.description || it.title, it.quantity, it.unit, it.rate?.toFixed(2), it.amount?.toFixed(2)]) || [],
            curY
        );

        // --- Labour, Material, Financials ---
        checkPageBreak(40);
        if (data.labourItems?.length > 0) {
            curY = drawTable(doc, "Labour Details", [['Skill', 'Count', 'Days', 'Wage', 'Amount']],
                data.labourItems.map((it: any) => [it.skill_type, it.labour_count, it.labour_days, it.daily_wage, it.amount?.toFixed(2)]), curY
            );
        }
        if (data.materialItems?.length > 0) {
            curY = drawTable(doc, "Material Details", [['Material', 'Qty', 'Unit', 'Rate', 'Amount']],
                data.materialItems.map((it: any) => [it.material_name, it.estimated_quantity, it.unit, it.estimated_rate, it.estimated_amount?.toFixed(2)]), curY
            );
        }

        curY = drawTable(doc, "Financial Summary", [['Description', 'Amount']], [
            ['Subtotal', `INR ${data.subTotal?.toFixed(2)}`],
            ['CGST', `INR ${((data.subTotal * (data.cgstRate || 0)) / 100).toFixed(2)}`],
            ['SGST', `INR ${((data.subTotal * (data.sgstRate || 0)) / 100).toFixed(2)}`],
            ['Grand Total', `INR ${data.grandTotal?.toFixed(2)}`],
            ['Advance Paid', `INR ${data.advancePaid?.toFixed(2)}`],
            ['Balance Due', `INR ${data.balanceDue?.toFixed(2)}`]
        ], curY);

        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
        doc.text(`Amount in Words: ${numberToWords(data.grandTotal)}`, 15, curY);

        // --- Terms & Signature ---
        checkPageBreak(50);
        doc.setFontSize(10);
        doc.setFont("helvetica", "bold");
        doc.text("Terms & Conditions", 15, curY);
        doc.setFontSize(8);
        doc.setFont("helvetica", "normal");
        const splitTerms = doc.splitTextToSize(data.terms || "50% advance payment required.", pageWidth - 30);
        doc.text(splitTerms, 15, curY + 5);

        curY += 60;
        if (currentSignature) {
            try { doc.addImage(currentSignature, 'PNG', 15, curY, 30, 10); } catch (e) { }
        }
        doc.line(15, curY + 12, 60, curY + 12);
        doc.setFontSize(9);
        doc.text("Authorized Signature", 15, curY + 17);
        doc.text(companyInfo?.company_name || "Infra Pilot", 15, curY + 22);

        drawFooter(doc);

        return doc;
    };

    const handlePrint = () => {
        const doc = buildQuotationPDF();
        const pdfBlob = doc.output('blob');
        const url = URL.createObjectURL(pdfBlob);
        const win = window.open(url, '_blank');
        if (win) {
            win.onload = () => {
                win.print();
            };
        }
    };

    const handleDownloadPDF = async () => {
        const toastId = toast.loading(forceLocal ? "Preparing quotation PDF..." : "Downloading PDF from backend...");
        try {
            if (forceLocal) {
                buildQuotationPDF().save(`Quotation_${data.invoiceNo || "Draft"}.pdf`);
                toast.success("Quotation PDF downloaded", { id: toastId });
                return;
            }

            let qId = data.id || (typeof data.invoiceNo === 'string' ? data.invoiceNo.replace('QTN-', '') : null);

            // Attempt to auto-save to get an ID if we don't have one and a save callback is provided
            if ((!qId || isNaN(Number(qId))) && onDownloadSave) {
                const savedId = await onDownloadSave();
                if (savedId) {
                    qId = savedId;
                }
            }

            let blob: Blob;

            if (!qId || isNaN(Number(qId))) {
                toast.error("No Quotation ID found to download from server.", { id: toastId });
                return;
            } else {
                blob = data.isDraft
                    ? await quotationService.downloadDummyQuotationPDF(Number(qId), true)
                    : await quotationService.downloadQuotationPDF(Number(qId));
            }

            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Quotation_${data.invoiceNo || 'Draft'}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            toast.success("Downloaded from Server", { id: toastId });
        } catch (error: any) {
            console.error("Backend Download Error:", error);
            toast.error(error.message || "Failed to download PDF from server", { id: toastId });
        }
    };

    const [pdfUrl, setPdfUrl] = useState<string | null>(null);
    const [isLoadingPdf, setIsLoadingPdf] = useState(true);

    useEffect(() => {
        if (!isOpen) {
            setPdfUrl(null);
            setIsLoadingPdf(true); // reset for next open
            return;
        }

        const loadPdf = async () => {
            setIsLoadingPdf(true);
            try {
                if (!forceLocal) {
                    const qId = data.id || (typeof data.invoiceNo === 'string' ? data.invoiceNo.replace('QTN-', '') : null);
                    if (qId && !isNaN(Number(qId))) {
                        const blob = data.isDraft
                            ? await quotationService.downloadDummyQuotationPDF(Number(qId), false)
                            : await quotationService.downloadQuotationPDF(Number(qId));
                        const url = window.URL.createObjectURL(blob);
                        setPdfUrl(url);
                        setIsLoadingPdf(false);
                        return;
                    }
                }

                // Fallback / Local Generation
                const doc = buildQuotationPDF();
                const pdfBlob = doc.output('blob');
                setPdfUrl(URL.createObjectURL(pdfBlob));
            } catch (err) {
                console.error("Failed to construct PDF", err);
                setPdfUrl(null);
            } finally {
                setIsLoadingPdf(false);
            }
        };

        // Slight delay to let companyInfo load if needed
        const timer = setTimeout(() => {
            loadPdf();
        }, 300);

        return () => clearTimeout(timer);
    }, [isOpen, data, companyInfo]);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Quotation Preview" maxWidth="max-w-5xl">
            <div className="bg-slate-800 p-4 h-[90vh] flex flex-col no-print">
                <div className="flex justify-end gap-3 mb-4 shrink-0">
                    <button onClick={handleDownloadPDF} className="flex items-center gap-2 px-6 py-2 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg">
                        <Download size={18} /> Download PDF
                    </button>
                    <button onClick={handlePrint} className="flex items-center gap-2 px-6 py-2 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg">
                        <Printer size={18} /> Print
                    </button>
                </div>

                {isLoadingPdf ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-white/50 space-y-4">
                        <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                        <p className="font-bold tracking-widest text-sm">GENERATING PDF PREVIEW...</p>
                    </div>
                ) : pdfUrl ? (
                    <iframe src={pdfUrl} className="w-full h-full rounded-xl bg-white flex-1" title="Quotation PDF" />
                ) : (
                    <div className="flex-1 flex items-center justify-center text-rose-400 font-bold text-lg">
                        Failed to load PDF preview
                    </div>
                )}
            </div>
            <style>{`
                @media print {
                    .no-print { display: none !important; }
                    body { background: white !important; padding: 0 !important; }
                }
            `}</style>
        </Modal>
    );
};

export default QuotationPreviewModal;
