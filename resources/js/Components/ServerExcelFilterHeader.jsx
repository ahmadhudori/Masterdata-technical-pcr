import { useEffect, useMemo, useRef, useState } from "react";

// ============================================================================
// KOMPONEN REUSABLE: ServerExcelFilterHeader
// ============================================================================
// Header kolom tabel skala jutaan baris dengan Sort & Lazy Checkbox Filter.
// Daftar opsi hanya di-fetch ke server saat popup dibuka atau kotak cari diisi.

const BLANK_TOKEN = "__BLANK__";

function normalizeToken(val) {
    const str = String(val ?? "").trim();
    return str === "" ? BLANK_TOKEN : str;
}

export default function ServerExcelFilterHeader({
    label,
    colKey,
    filterEndpoint,
    showAllHistory = true,
    activeFilter = null,
    sortConfig = null,
    onSort,
    onApplyFilter,
    onClearFilter,
    style = {},
    className = "",
}) {
    const [open, setOpen] = useState(false);
    const [searchText, setSearchText] = useState("");
    const [options, setOptions] = useState([]);
    const [truncated, setTruncated] = useState(false);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const [draftSelected, setDraftSelected] = useState(() => new Set());
    const [popupPos, setPopupPos] = useState({ top: 0, left: 0 });

    const btnRef = useRef(null);
    const popupRef = useRef(null);
    const abortRef = useRef(null);

    const isSorted = sortConfig?.key === colKey && Boolean(sortConfig?.dir);
    const sortDir = isSorted ? sortConfig.dir : null;
    const isFiltered = Array.isArray(activeFilter) && activeFilter.length > 0;

    /** Buka/tutup popup filter dan hitung posisi aman di dalam viewport */
    const handleTogglePopup = (e) => {
        e.stopPropagation();
        if (open) {
            setOpen(false);
            return;
        }

        const rect = btnRef.current?.getBoundingClientRect();
        if (rect) {
            const popupW = 264;
            const maxLeft = Math.max(8, window.innerWidth - popupW - 12);
            const left = Math.min(Math.max(8, rect.left), maxLeft);
            const top = Math.min(rect.bottom + 4, window.innerHeight - 380);
            setPopupPos({ top: Math.max(8, top), left });
        }

        setSearchText("");
        setErrorMsg("");
        setDraftSelected(new Set(isFiltered ? activeFilter : []));
        setOpen(true);
    };

    // Tutup popup saat klik di luar area popup atau tekan Escape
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

    // Fetch daftar nilai unik secara lazy (debounce 250ms saat mengetik di kotak cari)
    useEffect(() => {
        if (!open || !filterEndpoint) return;

        const kw = searchText.trim();
        const delay = kw === "" ? 0 : 250;

        const timer = setTimeout(async () => {
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;

            setLoading(true);
            setErrorMsg("");

            try {
                const { data } = await window.axios.get(filterEndpoint, {
                    params: {
                        column: colKey,
                        q: kw,
                        show_all_history: showAllHistory ? 1 : 0,
                    },
                    signal: controller.signal,
                });

                const rawVals = Array.isArray(data?.values) ? data.values : [];
                const fetchedTokens = Array.from(new Set(rawVals.map(normalizeToken)));

                // Jika kolom sedang terfilter dan kotak cari kosong, pastikan opsi terpilih tetap tampak
                const merged =
                    isFiltered && kw === ""
                        ? Array.from(new Set([...activeFilter, ...fetchedTokens]))
                        : fetchedTokens;

                setOptions(merged);
                setTruncated(Boolean(data?.truncated));

                // Centang otomatis: semua hasil yang cocok jika belum difilter atau sedang mencari
                if (kw !== "" || !isFiltered) {
                    setDraftSelected(new Set(merged));
                } else {
                    setDraftSelected(new Set(activeFilter));
                }
            } catch (err) {
                if (err?.code === "ERR_CANCELED" || err?.name === "CanceledError") return;
                setErrorMsg("Gagal memuat daftar nilai.");
            } finally {
                setLoading(false);
            }
        }, delay);

        return () => {
            clearTimeout(timer);
            abortRef.current?.abort();
        };
    }, [open, searchText, colKey, filterEndpoint, showAllHistory]);

    const handleToggleItem = (token) => {
        setDraftSelected((prev) => {
            const next = new Set(prev);
            if (next.has(token)) next.delete(token);
            else next.add(token);
            return next;
        });
    };

    const allVisibleChecked = useMemo(
        () => options.length > 0 && options.every((opt) => draftSelected.has(opt)),
        [options, draftSelected],
    );

    const handleToggleSelectAll = () => {
        setDraftSelected((prev) => {
            const next = new Set(prev);
            if (allVisibleChecked) {
                options.forEach((opt) => next.delete(opt));
            } else {
                options.forEach((opt) => next.add(opt));
            }
            return next;
        });
    };

    const checkedCount = useMemo(
        () => options.filter((opt) => draftSelected.has(opt)).length,
        [options, draftSelected],
    );

    /** Menerapkan filter ke server mengikuti perilaku Excel */
    const handleConfirmFilter = () => {
        const hasSearch = searchText.trim() !== "";
        const selected = options.filter((opt) => draftSelected.has(opt));

        if (selected.length === 0) return;

        // Tidak ada pencarian & seluruh opsi yang tampil tercentang
        if (!hasSearch && selected.length >= options.length) {
            if (!truncated) {
                onClearFilter(colKey);
            } else if (isFiltered) {
                onApplyFilter(colKey, selected);
            }
            setOpen(false);
            return;
        }

        onApplyFilter(colKey, selected);
        setOpen(false);
    };

    const handleClearCol = () => {
        onClearFilter(colKey);
        setOpen(false);
    };

    const handleSelectSort = (dir) => {
        onSort(colKey, dir);
        setOpen(false);
    };

    return (
        <th
            scope="col"
            style={style}
            className={`select-none border-b border-r border-slate-300 dark:border-gray-600 px-2.5 py-2 text-xs font-bold uppercase whitespace-nowrap ${className}`}
        >
            <div className="flex items-center justify-between gap-1.5">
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
                    {sortDir === "asc" && <span className="text-[9px] leading-none">▲</span>}
                    {sortDir === "desc" && <span className="text-[9px] leading-none">▼</span>}

                    <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path
                            fillRule="evenodd"
                            d="M3 4a1 1 0 011-1h12a1 1 0 01.78 1.625L12 10.5V16a1 1 0 01-1.447.894l-2-1A1 1 0 018 15v-4.5L3.22 4.625A1 1 0 013 4z"
                            clipRule="evenodd"
                        />
                    </svg>
                </button>
            </div>

            {open && (
                <div
                    ref={popupRef}
                    style={{ top: `${popupPos.top}px`, left: `${popupPos.left}px` }}
                    className="fixed z-50 w-[264px] bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded-lg shadow-xl text-left font-normal normal-case text-slate-800 dark:text-gray-100 p-2.5 space-y-2 whitespace-normal"
                >
                    {/* Tombol Sort */}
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
                            <span>Sort A → Z</span>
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
                            <span>Sort Z → A</span>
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

                    {/* Input cari nilai ke server */}
                    <input
                        type="text"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder={`Cari ${label.toLowerCase()}...`}
                        className="w-full h-7 px-2 text-xs rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30"
                    />

                    {/* Checklist nilai unik dari server */}
                    <div className="border border-slate-200 dark:border-gray-700 rounded bg-slate-50/60 dark:bg-gray-900/40 max-h-44 overflow-y-auto p-1.5 space-y-1">
                        {loading ? (
                            <div className="py-4 text-center text-[11px] text-slate-500">
                                Memuat opsi...
                            </div>
                        ) : errorMsg ? (
                            <div className="py-3 text-center text-[11px] text-red-500">{errorMsg}</div>
                        ) : options.length === 0 ? (
                            <div className="py-3 text-center text-[11px] text-slate-400">
                                Tidak ada nilai cocok.
                            </div>
                        ) : (
                            <>
                                <label className="flex items-center gap-2 px-1 py-0.5 text-xs font-semibold cursor-pointer hover:bg-slate-200/60 dark:hover:bg-gray-700 rounded">
                                    <input
                                        type="checkbox"
                                        checked={allVisibleChecked}
                                        onChange={handleToggleSelectAll}
                                        className="rounded border-slate-400 text-blue-600"
                                    />
                                    <span>(Pilih Semua)</span>
                                </label>

                                {options.map((token) => (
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
                                ))}
                            </>
                        )}
                    </div>

                    {truncated && !loading && (
                        <p className="text-[10.5px] leading-snug text-amber-700 dark:text-amber-400">
                            Menampilkan 100 nilai pertama. Ketik di atas untuk mencari nilai lain.
                        </p>
                    )}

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
                                disabled={loading || checkedCount === 0}
                                onClick={handleConfirmFilter}
                                className="px-3 py-1 text-xs font-semibold rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white"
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