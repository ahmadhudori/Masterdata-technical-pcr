import { useEffect, useMemo, useRef, useState } from "react";

// ============================================================================
// KOMPONEN REUSABLE: ExcelFilterHeader
// ============================================================================
// Header kolom tabel dengan fitur Sort & Checkbox Filter persis seperti Excel.
// Mendukung sticky header (freeze) saat tabel di-scroll vertikal.

const BLANK_TOKEN = "__BLANK__";

/** Mengubah nilai sel mentah menjadi kunci filter seragam */
function normalizeFilterVal(val) {
    const str = String(val ?? "").trim();
    return str === "" ? BLANK_TOKEN : str;
}

export default function ExcelFilterHeader({
    label,
    colKey,
    align = "left",
    isNumeric = false,
    sticky = true,
    uniqueValues = [],
    activeFilter = null,
    sortConfig = null,
    onSort,
    onApplyFilter,
    onClearFilter,
    className = "",
}) {
    const [open, setOpen] = useState(false);
    const [searchText, setSearchText] = useState("");
    const [draftSelected, setDraftSelected] = useState(() => new Set());
    const [popupPos, setPopupPos] = useState({ top: 0, left: 0 });

    const btnRef = useRef(null);
    const popupRef = useRef(null);

    // Susun daftar nilai unik (urut angka jika numeric, abjad jika teks; kosong di paling bawah)
    const normalizedOptions = useMemo(() => {
        const set = new Set(uniqueValues.map(normalizeFilterVal));
        const list = Array.from(set);
        list.sort((a, b) => {
            if (a === BLANK_TOKEN) return 1;
            if (b === BLANK_TOKEN) return -1;
            if (isNumeric) return (parseFloat(a) || 0) - (parseFloat(b) || 0);
            return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
        });
        return list;
    }, [uniqueValues, isNumeric]);

    // Saring daftar checkbox sesuai kata kunci pencarian di dalam popup
    const visibleOptions = useMemo(() => {
        const kw = searchText.trim().toLowerCase();
        if (!kw) return normalizedOptions;
        return normalizedOptions.filter((opt) => {
            const lbl = opt === BLANK_TOKEN ? "(kosong)" : opt.toLowerCase();
            return lbl.includes(kw);
        });
    }, [normalizedOptions, searchText]);

    const isSorted = sortConfig?.key === colKey;
    const sortDir = isSorted ? sortConfig.dir : null;
    const isFiltered = Array.isArray(activeFilter);

    /** Membuka popup filter dan menghitung posisi aman di dalam layar */
    const handleTogglePopup = (e) => {
        e.stopPropagation();
        if (open) {
            setOpen(false);
            return;
        }

        const rect = btnRef.current?.getBoundingClientRect();
        if (rect) {
            const popupW = 248;
            const maxLeft = Math.max(8, window.innerWidth - popupW - 12);
            const left = Math.min(Math.max(8, rect.left), maxLeft);
            const top = Math.min(rect.bottom + 4, window.innerHeight - 360);
            setPopupPos({ top: Math.max(8, top), left });
        }

        setSearchText("");
        setDraftSelected(new Set(isFiltered ? activeFilter : normalizedOptions));
        setOpen(true);
    };

    // Tutup popup saat klik di luar area popup atau menekan Escape
    useEffect(() => {
        if (!open) return;

        const onOutsideClick = (e) => {
            const insidePopup = popupRef.current?.contains(e.target);
            const insideBtn = btnRef.current?.contains(e.target);
            if (!insidePopup && !insideBtn) setOpen(false);
        };
        const onKeyDown = (e) => {
            if (e.key === "Escape") setOpen(false);
        };

        document.addEventListener("mousedown", onOutsideClick);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onOutsideClick);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [open]);

    /** Toggle 1 item checkbox di dalam popup */
    const handleToggleItem = (token) => {
        setDraftSelected((prev) => {
            const next = new Set(prev);
            if (next.has(token)) next.delete(token);
            else next.add(token);
            return next;
        });
    };

    /** Toggle Select All untuk seluruh opsi yang sedang terlihat */
    const allVisibleChecked = visibleOptions.length > 0 && visibleOptions.every((opt) => draftSelected.has(opt));
    const handleToggleSelectAll = () => {
        setDraftSelected((prev) => {
            const next = new Set(prev);
            if (allVisibleChecked) {
                visibleOptions.forEach((opt) => next.delete(opt));
            } else {
                visibleOptions.forEach((opt) => next.add(opt));
            }
            return next;
        });
    };

    /** Menerapkan pilihan filter ke tabel induk (mengikuti perilaku Excel saat kotak cari terisi) */
    const handleConfirmFilter = () => {
        const hasSearch = searchText.trim() !== "";
        const effectiveSelected = hasSearch
            ? visibleOptions.filter((opt) => draftSelected.has(opt))
            : Array.from(draftSelected);

        if (effectiveSelected.length >= normalizedOptions.length) {
            onClearFilter(colKey);
        } else {
            onApplyFilter(colKey, effectiveSelected);
        }
        setOpen(false);
    };

    /** Menghapus filter khusus pada kolom ini */
    const handleClearCol = () => {
        onClearFilter(colKey);
        setOpen(false);
    };

    /** Mengurutkan kolom (asc / desc / null untuk default) lalu menutup popup */
    const handleSelectSort = (dir) => {
        onSort(colKey, dir);
        setOpen(false);
    };

    const justifyCls = align === "center" ? "justify-center" : align === "right" ? "justify-end" : "justify-between";
    const positionCls = sticky ? "sticky top-0 z-10" : "relative";

    return (
        <th
            className={`${positionCls} select-none bg-slate-200 dark:bg-gray-700 border-b border-r border-slate-300 dark:border-gray-600 px-2.5 py-2 text-xs font-bold whitespace-nowrap ${className}`}
        >
            <div className={`flex items-center gap-1.5 ${justifyCls}`}>
                <span className="truncate">{label}</span>

                <button
                    ref={btnRef}
                    type="button"
                    onClick={handleTogglePopup}
                    title={`Filter & Sort ${label}`}
                    className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded transition shrink-0 ${
                        isFiltered || isSorted
                            ? "bg-blue-600 text-white shadow-sm"
                            : "text-slate-700 dark:text-gray-200 hover:bg-slate-300/80 dark:hover:bg-gray-600"
                    }`}
                >
                    {/* Panah urutan hanya tampil jika kolom sedang aktif di-sort */}
                    {sortDir === "asc" && <span className="text-[9px] leading-none">▲</span>}
                    {sortDir === "desc" && <span className="text-[9px] leading-none">▼</span>}

                    {/* Ikon corong filter ala Excel */}
                    <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path
                            fillRule="evenodd"
                            d="M3 4a1 1 0 011-1h12a1 1 0 01.78 1.625L12 10.5V16a1 1 0 01-1.447.894l-2-1A1 1 0 018 15v-4.5L3.22 4.625A1 1 0 013 4z"
                            clipRule="evenodd"
                        />
                    </svg>
                </button>
            </div>

            {/* Popup Filter & Sort ala Excel (Fixed agar bebas dari clipping overflow tabel) */}
            {open && (
                <div
                    ref={popupRef}
                    style={{ top: `${popupPos.top}px`, left: `${popupPos.left}px` }}
                    className="fixed z-50 w-[248px] bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded-lg shadow-xl text-left font-normal text-slate-800 dark:text-gray-100 p-2.5 space-y-2 whitespace-normal"
                >
                    {/* Tombol Sort A-Z / Z-A */}
                    <div className="space-y-1 border-b border-slate-200 dark:border-gray-700 pb-2">
                        <button
                            type="button"
                            onClick={() => handleSelectSort("asc")}
                            className={`w-full flex items-center justify-between px-2 py-1 text-xs rounded transition ${
                                sortDir === "asc"
                                    ? "bg-blue-50 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-semibold"
                                    : "hover:bg-slate-100 dark:hover:bg-gray-700"
                            }`}
                        >
                            <span>{isNumeric ? "Sort Terkecil → Terbesar" : "Sort A → Z"}</span>
                            <span className="text-[10px]">▲</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleSelectSort("desc")}
                            className={`w-full flex items-center justify-between px-2 py-1 text-xs rounded transition ${
                                sortDir === "desc"
                                    ? "bg-blue-50 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-semibold"
                                    : "hover:bg-slate-100 dark:hover:bg-gray-700"
                            }`}
                        >
                            <span>{isNumeric ? "Sort Terbesar → Terkecil" : "Sort Z → A"}</span>
                            <span className="text-[10px]">▼</span>
                        </button>
                        {isSorted && (
                            <button
                                type="button"
                                onClick={() => handleSelectSort(null)}
                                className="w-full text-left px-2 py-1 text-[11px] text-slate-500 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-gray-700 rounded"
                            >
                                Kembalikan urutan default
                            </button>
                        )}
                    </div>

                    {/* Input cari nilai di dalam daftar checklist */}
                    <input
                        type="text"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder="Cari nilai..."
                        className="w-full h-7 px-2 text-xs rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30"
                    />

                    {/* Checklist nilai unik */}
                    <div className="border border-slate-200 dark:border-gray-700 rounded bg-slate-50/60 dark:bg-gray-900/40 max-h-44 overflow-y-auto p-1.5 space-y-1">
                        <label className="flex items-center gap-2 px-1 py-0.5 text-xs font-semibold cursor-pointer hover:bg-slate-200/60 dark:hover:bg-gray-700 rounded">
                            <input
                                type="checkbox"
                                checked={allVisibleChecked}
                                onChange={handleToggleSelectAll}
                                className="rounded border-slate-400 text-blue-600"
                            />
                            <span>(Pilih Semua)</span>
                        </label>

                        {visibleOptions.length === 0 ? (
                            <div className="py-2 text-center text-[11px] text-slate-400">Tidak ada nilai cocok.</div>
                        ) : (
                            visibleOptions.map((token) => (
                                <label
                                    key={token}
                                    className="flex items-center gap-2 px-1 py-0.5 text-xs cursor-pointer hover:bg-slate-200/60 dark:hover:bg-gray-700 rounded"
                                >
                                    <input
                                        type="checkbox"
                                        checked={draftSelected.has(token)}
                                        onChange={() => handleToggleItem(token)}
                                        className="rounded border-slate-400 text-blue-600 shrink-0"
                                    />
                                    <span className={`truncate ${token === BLANK_TOKEN ? "italic text-slate-400" : ""}`}>
                                        {token === BLANK_TOKEN ? "(Kosong)" : token}
                                    </span>
                                </label>
                            ))
                        )}
                    </div>

                    {/* Tombol Clear, Batal, OK */}
                    <div className="flex items-center justify-between pt-1">
                        <button
                            type="button"
                            onClick={handleClearCol}
                            className="text-[11px] font-semibold text-red-600 hover:underline"
                        >
                            Clear Filter
                        </button>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                className="px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-gray-600 hover:bg-slate-100 dark:hover:bg-gray-700"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmFilter}
                                className="px-3 py-1 text-xs font-semibold rounded bg-blue-600 hover:bg-blue-700 text-white"
                            >
                                OK
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </th>
    );
}

/** Helper pencocokan baris terhadap filter aktif ExcelFilterHeader */
export function matchExcelFilter(rawVal, allowedList) {
    if (!Array.isArray(allowedList)) return true;
    return allowedList.includes(normalizeFilterVal(rawVal));
}