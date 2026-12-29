import { useMemo, useRef, useState } from "react";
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

/** Lebar kolom tetap agar garis kolom tidak pernah bergeser saat pindah halaman */
const COL_WIDTHS = {
    no: 52,
    code_compd: 155,
    description: 330,
    spgr: 95,
    status_label: 110,
    created_by: 140,
    created_at_str: 145,
    updated_by: 140,
    updated_at_str: 145,
};
const TOTAL_TABLE_WIDTH = Object.values(COL_WIDTHS).reduce(
    (sum, w) => sum + w,
    0,
);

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
        "NO.",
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

    rows.forEach((item, idx) => {
        const r = ws.addRow([
            idx + 1,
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
                horizontal: colIdx === 3 ? "left" : "center",
            };
        });
        r.getCell(4).numFmt = "0.000";
    });

    const colWidths = [7, 18, 44, 12, 13, 18, 18, 18, 18];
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
    // Default null -> urut otomatis by code_compd ASC tanpa penanda biru di header
    const [sortConfig, setSortConfig] = useState(null);
    const [perPage, setPerPage] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);

    // --- State modal Add/Edit/Copy/View & status proses ---
    const [modalState, setModalState] = useState({
        open: false,
        mode: "add",
        item: null,
    });
    const [exporting, setExporting] = useState(false);

    const tableScrollRef = useRef(null);

    const showToast = (title, icon = "info") => Toast.fire({ icon, title });

    // Daftar nilai unik tiap kolom untuk checklist popup Excel Filter
    const uniqueByCol = useMemo(
        () => ({
            code_compd: compounds.map((c) => c.code_compd),
            description: compounds.map((c) => c.description),
            spgr: compounds.map((c) => c.spgr),
            status_label: compounds.map((c) => c.status_label),
            created_by: compounds.map((c) => c.created_by),
            created_at_str: compounds.map((c) => c.created_at_str),
            updated_by: compounds.map((c) => c.updated_by),
            updated_at_str: compounds.map((c) => c.updated_at_str),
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
            if (!matchExcelFilter(c.created_by, colFilters.created_by))
                return false;
            if (!matchExcelFilter(c.created_at_str, colFilters.created_at_str))
                return false;
            if (!matchExcelFilter(c.updated_by, colFilters.updated_by))
                return false;
            if (!matchExcelFilter(c.updated_at_str, colFilters.updated_at_str))
                return false;

            if (!kw) return true;
            return (
                c.code_compd.toLowerCase().includes(kw) ||
                (c.description || "").toLowerCase().includes(kw) ||
                c.spgr.toLowerCase().includes(kw) ||
                c.status_label.toLowerCase().includes(kw) ||
                (c.created_by || "").toLowerCase().includes(kw) ||
                (c.updated_by || "").toLowerCase().includes(kw) ||
                (c.created_at_str || "").toLowerCase().includes(kw) ||
                (c.updated_at_str || "").toLowerCase().includes(kw)
            );
        });

        const activeKey = sortConfig?.key || "code_compd";
        const activeDir = sortConfig?.dir || "asc";
        const mult = activeDir === "desc" ? -1 : 1;

        return [...filtered].sort((a, b) => {
            if (activeKey === "spgr")
                return ((a.spgr_num || 0) - (b.spgr_num || 0)) * mult;
            const va = String(a[activeKey] ?? "");
            const vb = String(b[activeKey] ?? "");
            return (
                va.localeCompare(vb, undefined, {
                    numeric: true,
                    sensitivity: "base",
                }) * mult
            );
        });
    }, [compounds, search, colFilters, sortConfig]);

    // Baris yang sedang dipilih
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
    const hasActiveFilterOrSort =
        search.trim() !== "" ||
        Object.keys(colFilters).length > 0 ||
        sortConfig !== null;

    // ------------------------------------------------------------------------
    // HANDLER PAGINATION, FILTER, SORT, & CRUD
    // ------------------------------------------------------------------------

    /** Berpindah halaman sambil mengembalikan posisi scroll tabel ke atas dengan rapi */
    const goToPage = (nextPage) => {
        const clamped = Math.max(1, Math.min(totalPages, nextPage));
        if (clamped === safePage) return;
        setCurrentPage(clamped);
        if (tableScrollRef.current) {
            tableScrollRef.current.scrollTop = 0;
        }
    };

    const handleSort = (key, dir) => {
        setSortConfig(dir ? { key, dir } : null);
        setCurrentPage(1);
    };

    const handleApplyFilter = (colKey, allowedList) => {
        setColFilters((prev) => ({ ...prev, [colKey]: allowedList }));
        setCurrentPage(1);
    };

    const handleClearFilter = (colKey) => {
        setColFilters((prev) => {
            const next = { ...prev };
            delete next[colKey];
            return next;
        });
        setCurrentPage(1);
    };

    const handleResetAllFilters = () => {
        setSearch("");
        setColFilters({});
        setSortConfig(null);
        setCurrentPage(1);
    };

    const openModal = (mode) => {
        if (mode !== "add" && !selectedItem) return;
        setModalState({
            open: true,
            mode,
            item: mode === "add" ? null : selectedItem,
        });
    };

    const handleSavedItem = (savedItem, isEdit) => {
        setCompounds((prev) => {
            if (isEdit)
                return prev.map((c) => (c.id === savedItem.id ? savedItem : c));
            return [savedItem, ...prev];
        });
        setSelectedId(savedItem.id);
    };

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

    const cellBorder =
        "border-b border-r border-slate-300 dark:border-gray-600 px-2.5 py-1.5";

    // ========================================================================
    // RENDER HALAMAN (1 Layar Penuh Seragam List TireDescription)
    // ========================================================================
    return (
        <DashboardLayout>
            <Head title="List Compound (Z)" />

            <div className="p-2">
                <section className="flex h-[calc(100vh-80px)] min-h-[500px] flex-col bg-white dark:bg-gray-800 rounded-lg shadow border border-slate-200 dark:border-gray-700 p-4 gap-3">
                    {/* Baris Judul & Info Role */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-gray-700 shrink-0">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-gray-100">
                            List Compound (Z)
                        </h2>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-gray-300">
                            <i className="fa-solid fa-circle-user text-blue-600" />
                            {roleName}
                        </span>
                    </div>

                    {/* Baris Tombol Aksi Ber-Border */}
                    <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg border border-slate-300 dark:border-gray-600 bg-slate-50/70 dark:bg-gray-900/40 shrink-0">
                        <button
                            type="button"
                            onClick={() => openModal("add")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-slate-900 bg-slate-900 hover:bg-slate-800 text-white transition-colors"
                        >
                            <span>+</span> Add
                        </button>
                        <button
                            type="button"
                            disabled={!selectedItem}
                            onClick={() => openModal("edit")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-amber-600 bg-amber-500 hover:bg-amber-600 disabled:opacity-45 disabled:cursor-not-allowed text-white transition-colors"
                        >
                            <i className="fa-solid fa-pen-to-square" /> Edit
                        </button>
                        <button
                            type="button"
                            disabled={!selectedItem}
                            onClick={() => openModal("copy")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-purple-700 bg-purple-600 hover:bg-purple-700 disabled:opacity-45 disabled:cursor-not-allowed text-white transition-colors"
                        >
                            <i className="fa-regular fa-copy" /> Copy
                        </button>
                        <button
                            type="button"
                            disabled={!selectedItem}
                            onClick={() => openModal("view")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-sky-600 bg-sky-500 hover:bg-sky-600 disabled:opacity-45 disabled:cursor-not-allowed text-white transition-colors"
                        >
                            <i className="fa-regular fa-eye" /> View
                        </button>
                        <button
                            type="button"
                            disabled={!selectedItem}
                            onClick={handleDeleteSelected}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-red-700 bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white transition-colors"
                        >
                            <i className="fa-regular fa-trash-can" /> Delete
                        </button>
                        <button
                            type="button"
                            disabled={exporting}
                            onClick={handleExportExcel}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-emerald-600 text-emerald-700 dark:text-emerald-300 bg-white dark:bg-gray-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50 transition-colors"
                        >
                            <i className="fa-regular fa-file-excel" />{" "}
                            {exporting ? "Exporting..." : "Export to Excel"}
                        </button>

                        {hasActiveFilterOrSort && (
                            <button
                                type="button"
                                onClick={handleResetAllFilters}
                                className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-red-400 text-red-600 dark:text-red-400 bg-white dark:bg-gray-800 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                            >
                                <i className="fa-solid fa-rotate-left" /> Reset
                                Filter
                            </button>
                        )}
                    </div>

                    {/* Baris Kontrol Tampilkan Data & Pencarian */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-gray-300 shrink-0">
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

                    {/* Tabel Utama: Tinggi Tetap (flex-1 min-h-0), Lebar Kolom Terkunci (table-fixed + colgroup) */}
                    <div
                        ref={tableScrollRef}
                        className="flex-1 min-h-0 w-full overflow-auto border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800"
                    >
                        <table
                            style={{ width: TOTAL_TABLE_WIDTH }}
                            className="table-fixed border-separate border-spacing-0 text-xs"
                        >
                            <colgroup>
                                <col style={{ width: COL_WIDTHS.no }} />
                                <col style={{ width: COL_WIDTHS.code_compd }} />
                                <col
                                    style={{ width: COL_WIDTHS.description }}
                                />
                                <col style={{ width: COL_WIDTHS.spgr }} />
                                <col
                                    style={{ width: COL_WIDTHS.status_label }}
                                />
                                <col style={{ width: COL_WIDTHS.created_by }} />
                                <col
                                    style={{ width: COL_WIDTHS.created_at_str }}
                                />
                                <col style={{ width: COL_WIDTHS.updated_by }} />
                                <col
                                    style={{ width: COL_WIDTHS.updated_at_str }}
                                />
                            </colgroup>

                            <thead>
                                <tr className="text-slate-900 dark:text-gray-100">
                                    <th className="sticky top-0 z-10 bg-slate-200 dark:bg-gray-700 border-b border-r border-slate-300 dark:border-gray-600 px-2 py-2 text-center font-bold whitespace-nowrap">
                                        NO.
                                    </th>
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
                                    />
                                    <ExcelFilterHeader
                                        label="CREATED BY"
                                        colKey="created_by"
                                        align="center"
                                        uniqueValues={uniqueByCol.created_by}
                                        activeFilter={colFilters.created_by}
                                        sortConfig={sortConfig}
                                        onSort={handleSort}
                                        onApplyFilter={handleApplyFilter}
                                        onClearFilter={handleClearFilter}
                                    />
                                    <ExcelFilterHeader
                                        label="CREATED DATE"
                                        colKey="created_at_str"
                                        align="center"
                                        uniqueValues={
                                            uniqueByCol.created_at_str
                                        }
                                        activeFilter={colFilters.created_at_str}
                                        sortConfig={sortConfig}
                                        onSort={handleSort}
                                        onApplyFilter={handleApplyFilter}
                                        onClearFilter={handleClearFilter}
                                    />
                                    <ExcelFilterHeader
                                        label="UPDATED BY"
                                        colKey="updated_by"
                                        align="center"
                                        uniqueValues={uniqueByCol.updated_by}
                                        activeFilter={colFilters.updated_by}
                                        sortConfig={sortConfig}
                                        onSort={handleSort}
                                        onApplyFilter={handleApplyFilter}
                                        onClearFilter={handleClearFilter}
                                    />
                                    <ExcelFilterHeader
                                        label="UPDATED DATE"
                                        colKey="updated_at_str"
                                        align="center"
                                        uniqueValues={
                                            uniqueByCol.updated_at_str
                                        }
                                        activeFilter={colFilters.updated_at_str}
                                        sortConfig={sortConfig}
                                        onSort={handleSort}
                                        onApplyFilter={handleApplyFilter}
                                        onClearFilter={handleClearFilter}
                                    />
                                </tr>
                            </thead>
                            <tbody>
                                {pageRows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={9}
                                            className="border-b border-r border-slate-300 dark:border-gray-600 py-10 text-center text-slate-500 dark:text-gray-400"
                                        >
                                            Tidak ada data compound yang cocok.
                                        </td>
                                    </tr>
                                ) : (
                                    pageRows.map((item, rowIdx) => {
                                        const isSelected =
                                            item.id === selectedId;
                                        const rowBg = isSelected
                                            ? "bg-blue-100 dark:bg-blue-900/50"
                                            : "bg-white dark:bg-gray-800 hover:bg-slate-50 dark:hover:bg-gray-700/40";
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
                                                className={`cursor-pointer transition-colors ${rowBg}`}
                                            >
                                                <td
                                                    className={`${cellBorder} text-center font-semibold text-slate-500 dark:text-gray-400 whitespace-nowrap tabular-nums`}
                                                >
                                                    {startIdx + rowIdx + 1}
                                                </td>
                                                <td
                                                    className={`${cellBorder} text-center font-semibold text-slate-900 dark:text-gray-100 truncate`}
                                                >
                                                    {item.code_compd}
                                                </td>
                                                <td
                                                    className={`${cellBorder} text-left text-slate-700 dark:text-gray-200 truncate`}
                                                    title={
                                                        item.description || ""
                                                    }
                                                >
                                                    {item.description || (
                                                        <span className="text-slate-400">
                                                            -
                                                        </span>
                                                    )}
                                                </td>
                                                <td
                                                    className={`${cellBorder} text-center font-mono text-slate-900 dark:text-gray-100 whitespace-nowrap`}
                                                >
                                                    {item.spgr}
                                                </td>
                                                <td
                                                    className={`${cellBorder} text-center whitespace-nowrap`}
                                                >
                                                    <span
                                                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusCls}`}
                                                    >
                                                        {item.status_label}
                                                    </span>
                                                </td>
                                                <td
                                                    className={`${cellBorder} text-center text-slate-600 dark:text-gray-300 truncate`}
                                                    title={
                                                        item.created_by || ""
                                                    }
                                                >
                                                    {item.created_by}
                                                </td>
                                                <td
                                                    className={`${cellBorder} text-center font-mono text-[11.5px] text-slate-600 dark:text-gray-300 whitespace-nowrap`}
                                                >
                                                    {item.created_at_str}
                                                </td>
                                                <td
                                                    className={`${cellBorder} text-center text-slate-600 dark:text-gray-300 truncate`}
                                                    title={
                                                        item.updated_by || ""
                                                    }
                                                >
                                                    {item.updated_by}
                                                </td>
                                                <td
                                                    className={`${cellBorder} text-center font-mono text-[11.5px] text-slate-600 dark:text-gray-300 whitespace-nowrap`}
                                                >
                                                    {item.updated_at_str}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Footer Informasi Jumlah Data & Pagination Seragam */}
                    <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-gray-300 pt-1 shrink-0">
                        <div className="tabular-nums">
                            {rangeStart} - {rangeEnd} dari {totalFiltered} data
                            {totalFiltered !== compounds.length &&
                                ` (difilter dari ${compounds.length} total data)`}
                        </div>

                        <nav
                            aria-label="Pagination"
                            className="flex items-center gap-1 select-none"
                        >
                            <button
                                type="button"
                                disabled={safePage <= 1}
                                onClick={() => goToPage(safePage - 1)}
                                className="h-7 min-w-[54px] px-2.5 rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-slate-100 dark:hover:bg-gray-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                            >
                                Back
                            </button>

                            {pageNumbers.map((p, idx) =>
                                p === "..." ? (
                                    <span
                                        key={`e-${idx}`}
                                        className="inline-flex h-7 min-w-[24px] items-center justify-center text-slate-400"
                                    >
                                        ...
                                    </span>
                                ) : (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => goToPage(p)}
                                        className={`h-7 min-w-[32px] px-2 rounded border text-xs font-semibold tabular-nums transition-colors ${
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
                                onClick={() => goToPage(safePage + 1)}
                                className="h-7 min-w-[54px] px-2.5 rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-slate-100 dark:hover:bg-gray-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                            >
                                Next
                            </button>
                        </nav>
                    </footer>
                </section>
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
