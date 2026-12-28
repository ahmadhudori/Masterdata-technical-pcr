import { useEffect, useState } from "react";
import { exportFormatAExcel, exportFormatBExcel } from "./treadExcel";
import { treadTypeLabel } from "./treadUtils";

// ============================================================================
// KOMPONEN: TreadExportExcelModal
// ============================================================================
// Modal pilihan ekspor file Excel (.xlsx) dengan 2 format fleksibel:
// - Format A : Lembar per spesifikasi aktif (1 nilai = 1 kolom ke kanan)
// - Format B : Rekap database 2 sheet (Rekap Kontur W1..Wn & GA0..GAn + Detail Compound)

export default function TreadExportExcelModal({
    open,
    onClose,
    state,
    onNotify,
}) {
    const [format, setFormat] = useState("A");
    const [filterType, setFilterType] = useState("");
    const [keyword, setKeyword] = useState("");
    const [exporting, setExporting] = useState(false);

    const activeHasData = (state?.segments || []).some(
        (s) => parseFloat(s) > 0,
    );

    // Jika saat modal dibuka form aktif masih kosong, arahkan default ke Format B
    useEffect(() => {
        if (!open) return;
        setFormat(activeHasData ? "A" : "B");
    }, [open, activeHasData]);

    // Tutup modal saat tombol Escape ditekan
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === "Escape" && !exporting) onClose();
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [open, exporting, onClose]);

    if (!open) return null;

    const handleBackdropClick = (e) => {
        if (e.target === e.currentTarget && !exporting) onClose();
    };

    const handleExecuteExport = async () => {
        setExporting(true);
        try {
            if (format === "A") {
                if (!activeHasData) {
                    onNotify(
                        "Form aktif masih kosong. Isi kontur, muat data dari Find, atau pilih Format B.",
                        "warning",
                    );
                    return;
                }

                // Ambil hasil kalkulasi terbaru dari server agar metrik luas/berat 100% sinkron
                const { data } = await window.axios.post(
                    route("order-die-tread.sync-all"),
                    state,
                );
                if (data.errors?.length) {
                    onNotify(
                        "Periksa error kontur terlebih dahulu sebelum export Format A.",
                        "error",
                    );
                    return;
                }

                await exportFormatAExcel(state, data);
                onNotify("Export Excel Format A berhasil diunduh.", "success");
                onClose();
            } else {
                const { data } = await window.axios.get(
                    route("order-die-tread.specs.export"),
                    {
                        params: { keyword: keyword.trim(), type: filterType },
                    },
                );
                const items = data.items || [];
                if (items.length === 0) {
                    onNotify(
                        "Tidak ada data Tread di database yang cocok dengan filter tersebut.",
                        "warning",
                    );
                    return;
                }

                await exportFormatBExcel(items);
                onNotify(
                    `Export Excel Format B (${items.length} spesifikasi, 2 sheet) berhasil diunduh.`,
                    "success",
                );
                onClose();
            }
        } catch (err) {
            onNotify(
                err?.response?.data?.message ||
                    err.message ||
                    "Gagal mengekspor file Excel.",
                "error",
            );
        } finally {
            setExporting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 print:hidden"
            onClick={handleBackdropClick}
        >
            <div className="w-full max-w-xl bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-600 rounded-lg overflow-hidden shadow-2xl">
                {/* Header Modal */}
                <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-gray-900 border-b border-slate-300 dark:border-gray-700">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-gray-100">
                        Export Die Tread ke Excel (.xlsx)
                    </h3>
                    <button
                        type="button"
                        disabled={exporting}
                        onClick={onClose}
                        className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-400 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-slate-100 dark:hover:bg-gray-600 text-slate-800 dark:text-gray-100"
                    >
                        Tutup
                    </button>
                </div>

                {/* Pilihan Format A & Format B */}
                <div className="p-4 space-y-3 text-xs">
                    {/* Kartu Pilihan Format A */}
                    <label
                        className={`block p-3 rounded-lg border cursor-pointer transition ${
                            format === "A"
                                ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30"
                                : "border-slate-300 dark:border-gray-700 hover:bg-slate-50 dark:hover:bg-gray-700/40"
                        }`}
                    >
                        <div className="flex items-start gap-2.5">
                            <input
                                type="radio"
                                name="tread_excel_format"
                                value="A"
                                checked={format === "A"}
                                onChange={() => setFormat("A")}
                                className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                            />
                            <div className="flex-1">
                                <div className="font-bold text-slate-900 dark:text-gray-100">
                                    Format A — Lembar Per Spesifikasi (Form
                                    Aktif)
                                </div>
                                <p className="mt-0.5 text-[11.5px] text-slate-600 dark:text-gray-300">
                                    Identitas, lapisan (UT/Base/WT/Antena),
                                    Groove &amp; Marking, tabel 10 kolom
                                    compound, serta susunan mendatar (1 nilai =
                                    1 kolom) untuk Total Width, Cap GA, Total
                                    GA, dan X Kumulatif.
                                </p>
                                {!activeHasData && (
                                    <p className="mt-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                        Form [{treadTypeLabel(state?.tread_type)}
                                        ] saat ini masih kosong. Isi kontur atau
                                        muat lewat Find terlebih dahulu.
                                    </p>
                                )}
                            </div>
                        </div>
                    </label>

                    {/* Kartu Pilihan Format B */}
                    <label
                        className={`block p-3 rounded-lg border cursor-pointer transition ${
                            format === "B"
                                ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30"
                                : "border-slate-300 dark:border-gray-700 hover:bg-slate-50 dark:hover:bg-gray-700/40"
                        }`}
                    >
                        <div className="flex items-start gap-2.5">
                            <input
                                type="radio"
                                name="tread_excel_format"
                                value="B"
                                checked={format === "B"}
                                onChange={() => setFormat("B")}
                                className="mt-0.5 text-blue-600 focus:ring-blue-500"
                            />
                            <div className="flex-1">
                                <div className="font-bold text-slate-900 dark:text-gray-100">
                                    Format B — Rekap Database (1 Baris = 1
                                    Spesifikasi)
                                </div>
                                <p className="mt-0.5 text-[11.5px] text-slate-600 dark:text-gray-300">
                                    Berisi 2 sheet:{" "}
                                    <strong>Rekap Kontur</strong> (lengkap
                                    dengan kolom mendatar W1..Wn &amp; GA0..GAn
                                    ke kanan) dan{" "}
                                    <strong>Detail Compound</strong>.
                                </p>

                                {format === "B" && (
                                    <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-[10.5px] font-bold text-slate-600 dark:text-gray-300 mb-0.5">
                                                Filter Tipe
                                            </label>
                                            <select
                                                value={filterType}
                                                onChange={(e) =>
                                                    setFilterType(
                                                        e.target.value,
                                                    )
                                                }
                                                className="w-full h-7 py-0 pl-2 pr-7 text-xs leading-tight rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100"
                                            >
                                                <option value="">
                                                    Semua Tipe (Simetris &amp;
                                                    Asimetris)
                                                </option>
                                                <option value="symmetric">
                                                    Simetris saja
                                                </option>
                                                <option value="asymmetric">
                                                    Asimetris saja
                                                </option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[10.5px] font-bold text-slate-600 dark:text-gray-300 mb-0.5">
                                                Filter Kata Kunci (Opsional)
                                            </label>
                                            <input
                                                type="text"
                                                value={keyword}
                                                onChange={(e) =>
                                                    setKeyword(e.target.value)
                                                }
                                                placeholder="DIE NO., CODE NO., COMPD..."
                                                className="w-full h-7 px-2 text-xs rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </label>
                </div>

                {/* Footer Aksi */}
                <div className="flex items-center justify-end gap-2 px-4 py-2.5 bg-slate-50 dark:bg-gray-900 border-t border-slate-300 dark:border-gray-700">
                    <button
                        type="button"
                        disabled={exporting}
                        onClick={onClose}
                        className="px-3 py-1.5 text-xs font-semibold rounded border border-slate-400 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-slate-100 dark:hover:bg-gray-600 text-slate-800 dark:text-gray-100"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        disabled={exporting || (format === "A" && !activeHasData)}
                        onClick={handleExecuteExport}
                        className="px-3.5 py-1.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white transition"
                    >
                        {exporting
                            ? "Menyiapkan Excel..."
                            : `Download Format ${format} (.xlsx)`}
                    </button>
                </div>
            </div>
        </div>
    );
}