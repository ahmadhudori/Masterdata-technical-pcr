import { useMemo, useState } from "react";
import { Head, usePage } from "@inertiajs/react";
import Swal from "sweetalert2";
import DashboardLayout from "@/Layouts/DashboardLayout";
import ExcelFilterHeader, {
    matchExcelFilter,
} from "@/Components/ExcelFilterHeader";
import CompoundFormModal from "./CompoundFormModal";

// ============================================================================
// KONSTANTA & HELPER HALAMAN MASTER COMPOUND (Z)
// ============================================================================

/** Notifikasi toast ringkas di pojok kanan bawah */
const Toast = Swal.mixin({
    toast: true,
    position: "bottom-end",
    showConfirmButton: false,
    timer: 2600,
    timerProgressBar: true,
});

/** Menyusun daftar nomor halaman pagination yang ringkas dengan tanda elipsis */
function buildPageNumbers(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = [1];
    if (current > 3) pages.push("...");
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let p = start; p <= end; p++) pages.push(p);
    if (current < total - 2) pages.push("...");
    pages.push(total);
    return pages;
}

/** Mengekspor data hasil filter & sort saat ini ke file .xlsx menggunakan ExcelJS */
async function exportCompoundsToExcel(rows) {
    const mod = await import("exceljs");
    const ExcelJS = mod.default || mod;
    const wb = new ExcelJS.Workbook();
    wb.creator = "Masterdata Technical PCR";

    const ws = wb.addWorksheet("Master_Compound");
    const border = {
        top: { style: "thin", color: { argb: "FF94A3B8" } },
        left: { style: "thin", color: { argb: "FF94A3B8" } },
        bottom: { style: "thin", color: { argb: "FF94A3B8" } },
        right: { style: "thin", color: { argb: "FF94A3B8" } },
    };

    const headers = [
        "CODE COMPD",
        "DESCRIPTION",
        "SPGR",
        "STATUS",
        "CREATED BY",
        "CREATED DATE",
        "UPDATED BY",
        "UPDATED DATE",
    ];
    const hdrRow = ws.addRow(headers);
    hdrRow.height = 22;
    hdrRow.eachCell((cell) => {
        cell.border = border;
        cell.font = {
            name: "Calibri",
            size: 10,
            bold: true,
            color: { argb: "FFFFFFFF" },
        };
        cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF1E293B" },
        };
        cell.alignment = { vertical: "middle", horizontal: "center" };
    });

    rows.forEach((item) => {
        const r = ws.addRow([
            item.code_compd,
            item.description || "",
            Number(item.spgr_num ?? item.spgr ?? 0),
            item.status_label,
            item.created_by,
            item.created_at_str,
            item.updated_by,
            item.updated_at_str,
        ]);
        r.eachCell((cell, colIdx) => {
            cell.border = border;
            cell.font = { name: "Calibri", size: 10 };
            cell.alignment = {
                vertical: "middle",
                horizontal: colIdx === 2 ? "left" : "center",
            };
        });
        r.getCell(3).numFmt = "0.000";
    });

    // Atur lebar kolom agar rapi saat dibuka di Excel
    const colWidths = [18, 46, 12, 13, 18, 18, 18, 18];
    colWidths.forEach((w, idx) => {
        ws.getColumn(idx + 1).width = w;
    });
    ws.views = [{ state: "frozen", ySplit: 1 }];

    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Master_Compound_Z_${stamp}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// ============================================================================
// KOMPONEN UTAMA: CompoundIndex (List Compound (Z))
// ============================================================================

export default function CompoundIndex({ initialCompounds = [] }) {
    const { auth } = usePage().props;
    const roleName = auth?.user?.roles?.[0]?.name || auth?.user?.name || "User";

    // --- State data, seleksi baris, pencarian, filter ala Excel, sort, & pagination ---
    const [compounds, setCompounds] = useState(initialCompounds);
    const [selectedId, setSelectedId] = useState(null);
    const [search, setSearch] = useState("");
    const [colFilters, setColFilters] = useState({});
    const [sortConfig, setSortConfig] = useState({
        key: "code_compd",
        dir: "asc",
    });
    const [perPage, setPerPage] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);

    // --- State modal Add/Edit/Copy/View & status proses ---
    const [modalState, setModalState] = useState({
        open: false,
        mode: "add",
        item: null,
    });
    const [exporting, setExporting] = useState(false);

    const showToast = (title, icon = "info") => Toast.fire({ icon, title });

    // Daftar nilai unik tiap kolom untuk checklist popup Excel Filter
    const uniqueByCol = useMemo(
        () => ({
            code_compd: compounds.map((c) => c.code_compd),
            description: compounds.map((c) => c.description),
            spgr: compounds.map((c) => c.spgr),
            status_label: compounds.map((c) => c.status_label),
        }),
        [compounds],
    );

    // Terapkan pencarian global, filter per kolom ala Excel, lalu sorting
    const filteredRows = useMemo(() => {
        const kw = search.trim().toLowerCase();

        const filtered = compounds.filter((c) => {
            if (!matchExcelFilter(c.code_compd, colFilters.code_compd))
                return false;
            if (!matchExcelFilter(c.description, colFilters.description))
                return false;
            if (!matchExcelFilter(c.spgr, colFilters.spgr)) return false;
            if (!matchExcelFilter(c.status_label, colFilters.status_label))
                return false;

            if (!kw) return true;
            return (
                c.code_compd.toLowerCase().includes(kw) ||
                (c.description || "").toLowerCase().includes(kw) ||
                c.spgr.toLowerCase().includes(kw) ||
                c.status_label.toLowerCase().includes(kw)
            );
        });

        const { key, dir } = sortConfig;
        const mult = dir === "desc" ? -1 : 1;

        return [...filtered].sort((a, b) => {
            if (key === "spgr")
                return ((a.spgr_num || 0) - (b.spgr_num || 0)) * mult;
            const va = String(a[key] ?? "");
            const vb = String(b[key] ?? "");
            return (
                va.localeCompare(vb, undefined, {
                    numeric: true,
                    sensitivity: "base",
                }) * mult
            );
        });
    }, [compounds, search, colFilters, sortConfig]);

    // Baris yang sedang dipilih (hanya aktif jika baris tersebut tampil pada hasil filter saat ini)
    const selectedItem = useMemo(
        () => filteredRows.find((c) => c.id === selectedId) || null,
        [filteredRows, selectedId],
    );

    // Hitung batas halaman & irisan baris yang tampil
    const totalFiltered = filteredRows.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / perPage));
    const safePage = Math.min(currentPage, totalPages);
    const startIdx = (safePage - 1) * perPage;
    const pageRows = filteredRows.slice(startIdx, startIdx + perPage);
    const hasActiveFilter =
        search.trim() !== "" || Object.keys(colFilters).length > 0;

    // ------------------------------------------------------------------------
    // HANDLER FILTER, SORT, & CRUD
    // ------------------------------------------------------------------------

    /** Mengubah urutan kolom dari popup Excel Filter */
    const handleSort = (key, dir) => {
        setSortConfig({ key, dir });
        setCurrentPage(1);
    };

    /** Menerapkan filter checklist untuk 1 kolom */
    const handleApplyFilter = (colKey, allowedList) => {
        setColFilters((prev) => ({ ...prev, [colKey]: allowedList }));
        setCurrentPage(1);
    };

    /** Menghapus filter untuk 1 kolom */
    const handleClearFilter = (colKey) => {
        setColFilters((prev) => {
            const next = { ...prev };
            delete next[colKey];
            return next;
        });
        setCurrentPage(1);
    };

    /** Mereset seluruh filter kolom dan kotak pencarian global */
    const handleResetAllFilters = () => {
        setSearch("");
        setColFilters({});
        setCurrentPage(1);
    };

    /** Membuka modal Add / Edit / Copy / View */
    const openModal = (mode) => {
        if (mode !== "add" && !selectedItem) return;
        setModalState({
            open: true,
            mode,
            item: mode === "add" ? null : selectedItem,
        });
    };

    /** Memperbarui daftar lokal setelah simpan Add / Edit / Copy berhasil */
    const handleSavedItem = (savedItem, isEdit) => {
        setCompounds((prev) => {
            if (isEdit)
                return prev.map((c) => (c.id === savedItem.id ? savedItem : c));
            return [savedItem, ...prev];
        });
        setSelectedId(savedItem.id);
    };

    /** Menghapus 1 data compound terpilih dengan konfirmasi SweetAlert */
    const handleDeleteSelected = async () => {
        if (!selectedItem) return;

        const confirmRes = await Swal.fire({
            title: "Hapus Compound?",
            html: `Data <b>${selectedItem.code_compd}</b> akan dihapus permanen dari database.<br><small class="text-slate-500">Tips: gunakan Edit → Non Active jika compound masih terkait data lama.</small>`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#dc2626",
            confirmButtonText: "Ya, Hapus",
            cancelButtonText: "Batal",
        });
        if (!confirmRes.isConfirmed) return;

        try {
            const { data } = await window.axios.delete(
                route("compound.destroy", selectedItem.id),
            );
            setCompounds((prev) =>
                prev.filter((c) => c.id !== selectedItem.id),
            );
            setSelectedId(null);
            showToast(
                data.message || "Data compound berhasil dihapus.",
                "success",
            );
        } catch (err) {
            showToast(
                err?.response?.data?.message ||
                    err.message ||
                    "Gagal menghapus data.",
                "error",
            );
        }
    };

    /** Mengekspor data sesuai filter & sort aktif ke file Excel (.xlsx) */
    const handleExportExcel = async () => {
        if (filteredRows.length === 0) {
            showToast("Tidak ada data untuk diekspor.", "warning");
            return;
        }
        setExporting(true);
        try {
            await exportCompoundsToExcel(filteredRows);
            showToast(
                `Berhasil mengekspor ${filteredRows.length} data compound ke Excel.`,
                "success",
            );
        } catch (err) {
            showToast("Gagal mengekspor Excel: " + err.message, "error");
        } finally {
            setExporting(false);
        }
    };

    const pageNumbers = buildPageNumbers(safePage, totalPages);
    const rangeStart = totalFiltered === 0 ? 0 : startIdx + 1;
    const rangeEnd = Math.min(startIdx + perPage, totalFiltered);

    // ========================================================================
    // RENDER HALAMAN (Selaras dengan gaya List TireDescription)
    // ========================================================================
    return (
        <DashboardLayout>
            <Head title="List Compound (Z)" />

            <div className="p-2">
                <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-slate-200 dark:border-gray-700 p-4 space-y-3.5">
                    {/* Baris Judul & Info Role */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-gray-100">
                            List Compound (Z)
                        </h2>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-gray-300">
                            <i className="fa-solid fa-circle-user text-blue-600" />
                            {roleName}
                        </span>
                    </div>

                    {/* Baris Tombol Aksi (Seragam List TireDescription, tanpa Semua History & Tampilkan Kolom) */}
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => openModal("add")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition"
                        >
                            <span>+</span> Add
                        </button>
                        <button
                            type="button"
                            disabled={!selectedItem}
                            onClick={() => openModal("edit")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-amber-500 hover:bg-amber-600 disabled:opacity-45 disabled:cursor-not-allowed text-white transition"
                        >
                            <i className="fa-solid fa-pen-to-square" /> Edit
                        </button>
                        <button
                            type="button"
                            disabled={!selectedItem}
                            onClick={() => openModal("copy")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-purple-600 hover:bg-purple-700 disabled:opacity-45 disabled:cursor-not-allowed text-white transition"
                        >
                            <i className="fa-regular fa-copy" /> Copy
                        </button>
                        <button
                            type="button"
                            disabled={!selectedItem}
                            onClick={() => openModal("view")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-sky-500 hover:bg-sky-600 disabled:opacity-45 disabled:cursor-not-allowed text-white transition"
                        >
                            <i className="fa-regular fa-eye" /> View
                        </button>
                        <button
                            type="button"
                            disabled={!selectedItem}
                            onClick={handleDeleteSelected}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white transition"
                        >
                            <i className="fa-regular fa-trash-can" /> Delete
                        </button>
                        <button
                            type="button"
                            disabled={exporting}
                            onClick={handleExportExcel}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-emerald-600 text-emerald-700 dark:text-emerald-300 bg-white dark:bg-gray-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50 transition"
                        >
                            <i className="fa-regular fa-file-excel" />{" "}
                            {exporting ? "Exporting..." : "Export to Excel"}
                        </button>

                        {/* Tombol Reset Filter (muncul otomatis saat ada filter kolom atau search aktif) */}
                        {hasActiveFilter && (
                            <button
                                type="button"
                                onClick={handleResetAllFilters}
                                className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-red-400 text-red-600 dark:text-red-400 bg-white dark:bg-gray-800 hover:bg-red-50 dark:hover:bg-red-950/40 transition"
                            >
                                <i className="fa-solid fa-rotate-left" /> Reset
                                Filter
                            </button>
                        )}
                    </div>

                    {/* Baris Kontrol Tampilkan Data & Pencarian */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-gray-300">
                        <div className="flex items-center gap-2">
                            <span>Tampilkan</span>
                            <select
                                value={perPage}
                                onChange={(e) => {
                                    setPerPage(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                className="h-8 w-20 py-0 pl-2.5 pr-7 text-xs leading-tight rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100"
                            >
                                {[10, 25, 50, 100].map((n) => (
                                    <option key={n} value={n}>
                                        {n}
                                    </option>
                                ))}
                            </select>
                            <span>data</span>
                        </div>

                        <div className="flex items-center gap-2">
                            <span>Search:</span>
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setCurrentPage(1);
                                }}
                                placeholder="Cari data..."
                                className="h-8 w-56 px-2.5 text-xs rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30"
                            />
                        </div>
                    </div>

                    {/* Tabel Utama 4 Kolom dengan Header Filter & Sort Ala Excel */}
                    <div className="overflow-x-auto border border-slate-300 dark:border-gray-700 rounded">
                        <table className="w-full border-collapse text-xs">
                            <thead>
                                <tr className="bg-slate-300/80 dark:bg-gray-700 text-slate-900 dark:text-gray-100">
                                    <ExcelFilterHeader
                                        label="CODE COMPD"
                                        colKey="code_compd"
                                        align="center"
                                        uniqueValues={uniqueByCol.code_compd}
                                        activeFilter={colFilters.code_compd}
                                        sortConfig={sortConfig}
                                        onSort={handleSort}
                                        onApplyFilter={handleApplyFilter}
                                        onClearFilter={handleClearFilter}
                                        className="w-[180px]"
                                    />
                                    <ExcelFilterHeader
                                        label="DESCRIPTION"
                                        colKey="description"
                                        align="left"
                                        uniqueValues={uniqueByCol.description}
                                        activeFilter={colFilters.description}
                                        sortConfig={sortConfig}
                                        onSort={handleSort}
                                        onApplyFilter={handleApplyFilter}
                                        onClearFilter={handleClearFilter}
                                    />
                                    <ExcelFilterHeader
                                        label="SPGR"
                                        colKey="spgr"
                                        align="center"
                                        isNumeric
                                        uniqueValues={uniqueByCol.spgr}
                                        activeFilter={colFilters.spgr}
                                        sortConfig={sortConfig}
                                        onSort={handleSort}
                                        onApplyFilter={handleApplyFilter}
                                        onClearFilter={handleClearFilter}
                                        className="w-[130px]"
                                    />
                                    <ExcelFilterHeader
                                        label="STATUS"
                                        colKey="status_label"
                                        align="center"
                                        uniqueValues={uniqueByCol.status_label}
                                        activeFilter={colFilters.status_label}
                                        sortConfig={sortConfig}
                                        onSort={handleSort}
                                        onApplyFilter={handleApplyFilter}
                                        onClearFilter={handleClearFilter}
                                        className="w-[140px]"
                                    />
                                </tr>
                            </thead>
                            <tbody>
                                {pageRows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={4}
                                            className="py-8 text-center text-slate-500 dark:text-gray-400"
                                        >
                                            Tidak ada data compound yang cocok.
                                        </td>
                                    </tr>
                                ) : (
                                    pageRows.map((item) => {
                                        const isSelected =
                                            item.id === selectedId;
                                        const rowBg = isSelected
                                            ? "bg-blue-100 dark:bg-blue-900/50"
                                            : "hover:bg-slate-50 dark:hover:bg-gray-700/40";
                                        const statusCls = item.is_active
                                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700"
                                            : "bg-slate-200 text-slate-600 border border-slate-300 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600";

                                        return (
                                            <tr
                                                key={item.id}
                                                onClick={() =>
                                                    setSelectedId(
                                                        isSelected
                                                            ? null
                                                            : item.id,
                                                    )
                                                }
                                                onDoubleClick={() => {
                                                    setSelectedId(item.id);
                                                    setModalState({
                                                        open: true,
                                                        mode: "view",
                                                        item,
                                                    });
                                                }}
                                                className={`cursor-pointer border-t border-slate-200 dark:border-gray-700 transition ${rowBg}`}
                                            >
                                                <td className="px-3 py-2 text-center font-semibold text-slate-900 dark:text-gray-100 whitespace-nowrap">
                                                    {item.code_compd}
                                                </td>
                                                <td className="px-3 py-2 text-left text-slate-700 dark:text-gray-200">
                                                    {item.description || (
                                                        <span className="text-slate-400">
                                                            -
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-center font-mono text-slate-900 dark:text-gray-100 whitespace-nowrap">
                                                    {item.spgr}
                                                </td>
                                                <td className="px-3 py-2 text-center whitespace-nowrap">
                                                    <span
                                                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusCls}`}
                                                    >
                                                        {item.status_label}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Footer Jumlah Data & Pagination */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-gray-300 pt-1">
                        <div>
                            {rangeStart} - {rangeEnd} dari {totalFiltered} data
                            {totalFiltered !== compounds.length &&
                                ` (difilter dari ${compounds.length} total data)`}
                        </div>

                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                disabled={safePage <= 1}
                                onClick={() =>
                                    setCurrentPage((p) => Math.max(1, p - 1))
                                }
                                className="px-2.5 py-1 rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-slate-100 dark:hover:bg-gray-700 disabled:opacity-45"
                            >
                                Back
                            </button>

                            {pageNumbers.map((p, idx) =>
                                p === "..." ? (
                                    <span
                                        key={`e-${idx}`}
                                        className="px-2 py-1 text-slate-400"
                                    >
                                        ...
                                    </span>
                                ) : (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => setCurrentPage(p)}
                                        className={`px-2.5 py-1 rounded border text-xs font-semibold transition ${
                                            p === safePage
                                                ? "bg-blue-600 border-blue-600 text-white"
                                                : "border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-slate-100 dark:hover:bg-gray-700"
                                        }`}
                                    >
                                        {p}
                                    </button>
                                ),
                            )}

                            <button
                                type="button"
                                disabled={safePage >= totalPages}
                                onClick={() =>
                                    setCurrentPage((p) =>
                                        Math.min(totalPages, p + 1),
                                    )
                                }
                                className="px-2.5 py-1 rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-slate-100 dark:hover:bg-gray-700 disabled:opacity-45"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Modal Add / Edit / Copy / View */}
            <CompoundFormModal
                open={modalState.open}
                mode={modalState.mode}
                item={modalState.item}
                onClose={() => setModalState((s) => ({ ...s, open: false }))}
                onSaved={handleSavedItem}
                onNotify={showToast}
            />
        </DashboardLayout>
    );
}
