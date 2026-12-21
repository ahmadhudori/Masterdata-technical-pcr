import { useEffect, useState } from "react";
import { exportFormatAExcel, exportFormatBExcel } from "./sidewallExcel";
import { getActiveOuterData, typeLabel } from "./sidewallUtils";

// ============================================================================
// KOMPONEN: ExportExcelModal
// ============================================================================
// Modal pilihan ekspor file Excel (.xlsx) dengan 2 format fleksibel:
// - Format A : Lembar kerja per spesifikasi aktif (1 nilai = 1 kolom ke kanan)
// - Format B : Rekap banyak spesifikasi dari database (W1..Wn & GA0..GAn ke kanan)

export default function ExportExcelModal({ open, onClose, workspaces, activeType, onNotify }) {
    const [format, setFormat] = useState("A");
    const [includeBothTabs, setIncludeBothTabs] = useState(true);
    const [filterType, setFilterType] = useState("");
    const [keyword, setKeyword] = useState("");
    const [exporting, setExporting] = useState(false);

    // Cek ketersediaan data kontur pada masing-masing tab (Black & White)
    const blackHasData = getActiveOuterData(workspaces.black?.state).totalWidth > 0;
    const whiteHasData = getActiveOuterData(workspaces.white?.state).totalWidth > 0;
    const activeHasData = activeType === "white" ? whiteHasData : blackHasData;
    const bothHaveData = blackHasData && whiteHasData;

    // Jika saat modal dibuka form aktif sedang kosong, arahkan default ke Format B
    useEffect(() => {
        if (!open) return;
        setFormat(activeHasData ? "A" : "B");
        setIncludeBothTabs(bothHaveData);
    }, [open, activeHasData, bothHaveData]);

    // Tutup modal saat tombol Escape ditekan (selama tidak sedang proses unduh)
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === "Escape" && !exporting) onClose();
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [open, exporting, onClose]);

    if (!open) return null;

    /** Menutup modal saat area gelap di luar kotak modal diklik */
    const handleBackdropClick = (e) => {
        if (e.target === e.currentTarget && !exporting) onClose();
    };

    /** Menjalankan proses ekspor sesuai format yang dipilih (Format A atau Format B) */
    const handleExecuteExport = async () => {
        setExporting(true);
        try {
            if (format === "A") {
                if (!activeHasData) {
                    onNotify("Form aktif masih kosong. Isi kontur, muat data dari Find, atau pilih Format B.", "warning");
                    return;
                }

                // Tentukan daftar tab yang akan dijadikan sheet (1 sheet aktif atau 2 sheet Black + White)
                const targets = [];
                if (bothHaveData && includeBothTabs) {
                    targets.push({ key: "black", label: "Black Sidewall", state: workspaces.black.state });
                    targets.push({ key: "white", label: "White Sidewall", state: workspaces.white.state });
                } else {
                    const st = workspaces[activeType].state;
                    targets.push({ key: activeType, label: `${typeLabel(activeType)} Sidewall`, state: st });
                }

                // Ambil kalkulasi terbaru dari server agar metrik luas/berat 100% sinkron
                const entries = [];
                for (const item of targets) {
                    const { data } = await window.axios.post(route("order-die-sidewall.sync-all"), item.state);
                    entries.push({ label: item.label, state: item.state, syncData: data });
                }

                await exportFormatAExcel(entries);
                onNotify(`Export Excel Format A (${entries.length} sheet) berhasil diunduh.`, "success");
                onClose();
            } else {
                // Format B: Ambil seluruh data yang sesuai filter dari database
                const { data } = await window.axios.get(route("order-die-sidewall.specs.export"), {
                    params: { keyword: keyword.trim(), type: filterType },
                });
                const items = data.items || [];
                if (items.length === 0) {
                    onNotify("Tidak ada data di database yang cocok dengan filter tersebut.", "warning");
                    return;
                }

                await exportFormatBExcel(items, { keyword: keyword.trim(), type: filterType });
                onNotify(`Export Excel Format B (${items.length} spesifikasi) berhasil diunduh.`, "success");
                onClose();
            }
        } catch (err) {
            onNotify(err?.response?.data?.message || err.message || "Gagal mengekspor file Excel.", "error");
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
                    <h3 className="text-sm font-bold text-slate-900 dark:text-gray-100">Export ke Excel (.xlsx)</h3>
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
                                name="excel_format"
                                value="A"
                                checked={format === "A"}
                                onChange={() => setFormat("A")}
                                className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                            />
                            <div className="flex-1">
                                <div className="font-bold text-slate-900 dark:text-gray-100">
                                    Format A — Lembar Per Spesifikasi (Form Aktif)
                                </div>
                                <p className="mt-0.5 text-[11.5px] text-slate-600 dark:text-gray-300">
                                    Identitas, tabel T1-07, serta susunan horizontal ke kanan (1 nilai = 1 kolom) untuk Width Total, GA Total, potongan compound, dan Non-SS.
                                </p>

                                {!activeHasData && (
                                    <p className="mt-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                        Form tab {typeLabel(activeType)} saat ini masih kosong. Isi kontur atau muat lewat Find terlebih dahulu.
                                    </p>
                                )}

                                {bothHaveData && format === "A" && (
                                    <label className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-emerald-800 dark:text-emerald-300">
                                        <input
                                            type="checkbox"
                                            checked={includeBothTabs}
                                            onChange={(e) => setIncludeBothTabs(e.target.checked)}
                                            className="rounded border-emerald-400 text-emerald-600"
                                        />
                                        Sertakan tab Black &amp; White sekaligus (2 sheet dalam 1 file)
                                    </label>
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
                                name="excel_format"
                                value="B"
                                checked={format === "B"}
                                onChange={() => setFormat("B")}
                                className="mt-0.5 text-blue-600 focus:ring-blue-500"
                            />
                            <div className="flex-1">
                                <div className="font-bold text-slate-900 dark:text-gray-100">
                                    Format B — Rekap Database (1 Baris = 1 Spesifikasi)
                                </div>
                                <p className="mt-0.5 text-[11.5px] text-slate-600 dark:text-gray-300">
                                    Berisi 2 sheet: <strong>Rekap Kontur</strong> (kolom mendatar W1..Wn &amp; GA0..GAn ke kanan) dan <strong>Detail Compound</strong>.
                                </p>

                                {format === "B" && (
                                    <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-[10.5px] font-bold text-slate-600 dark:text-gray-300 mb-0.5">
                                                Filter Tipe
                                            </label>
                                            <select
                                                value={filterType}
                                                onChange={(e) => setFilterType(e.target.value)}
                                                className="w-full h-7 py-0 pl-2 pr-7 text-xs leading-tight rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100"
                                            >
                                                <option value="">Semua Tipe (Black &amp; White)</option>
                                                <option value="black">Black Sidewall saja</option>
                                                <option value="white">White Sidewall saja</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[10.5px] font-bold text-slate-600 dark:text-gray-300 mb-0.5">
                                                Filter Kata Kunci (Opsional)
                                            </label>
                                            <input
                                                type="text"
                                                value={keyword}
                                                onChange={(e) => setKeyword(e.target.value)}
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
                        {exporting ? "Menyiapkan Excel..." : `Download Format ${format} (.xlsx)`}
                    </button>
                </div>
            </div>
        </div>
    );
}