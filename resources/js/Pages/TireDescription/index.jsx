import { useEffect, useMemo, useRef, useState } from "react";
import { Head, Link, router, usePage } from "@inertiajs/react";
import Swal from "sweetalert2";
import DashboardLayout from "@/Layouts/DashboardLayout";
import ServerExcelFilterHeader from "@/Components/ServerExcelFilterHeader";
import hasAnyPermission from "@/Utils/Permissions";

// ============================================================================
// KONFIGURASI KOLOM & KONSTANTA LIST TIRE DESCRIPTION (SKALA JUTAAN BARIS)
// ============================================================================

const NO_COL_WIDTH = 56;
const FROZEN_KEYS = ["code", "status", "machine", "type_machine"];
const VIRTUAL_ROW_HEIGHT = 33;
const VIRTUAL_THRESHOLD = 200;
const MIN_SEARCH_LENGTH = 3;
const SEARCH_DEBOUNCE_MS = 2000;

const COLUMNS = [
    { key: "code", label: "CODE", width: 130 },
    { key: "status", label: "STATUS", width: 100 },
    { key: "machine", label: "MACHINE", width: 115 },
    { key: "type_machine", label: "TYPE MACHINE", width: 130 },
    { key: "size", label: "SIZE", width: 135 },
    { key: "pattern", label: "PATTERN", width: 150 },
    { key: "load_index", label: "LOAD INDEX", width: 120 },
    { key: "e_reg", label: "E REG", width: 115 },
    { key: "approval_number", label: "APPROVAL NUMBER", width: 165 },
    { key: "mold_number", label: "MOLD NUMBER", width: 145 },
    { key: "type_status", label: "TYPE STATUS", width: 125 },
    { key: "size_status", label: "SIZE STATUS", width: 125 },
    { key: "type_drum", label: "TYPE DRUM", width: 125 },
    { key: "pic_spec", label: "PIC SPEC", width: 145 },
    { key: "pic_konstruksi", label: "PIC KONSTRUKSI", width: 155 },
    { key: "created_at", label: "CREATE AT", width: 150 },
    { key: "updated_at", label: "UPDATE AT", width: 150 },
];

const INITIAL_VISIBILITY = Object.fromEntries(
    COLUMNS.map(({ key }) => [key, true]),
);

const Toast = Swal.mixin({
    toast: true,
    position: "bottom-end",
    showConfirmButton: false,
    timer: 2400,
    timerProgressBar: true,
});

function formatInt(num) {
    return Number(num || 0).toLocaleString("id-ID");
}

function getEffectiveSearch(raw) {
    const trimmed = String(raw ?? "").trim();
    if (trimmed === "") return "";
    const keyword = trimmed.replace(/^\*+/, "");
    return keyword.length >= MIN_SEARCH_LENGTH ? trimmed : "";
}

/** Menyusun daftar nomor halaman ringkas seragam Compound (Z) (mendukung total halaman pasti maupun dinamis) */
function buildPageNumbers(current, totalPages, hasMore) {
    if (totalPages !== null && totalPages !== undefined) {
        if (totalPages <= 7) {
            return Array.from({ length: totalPages }, (_, i) => i + 1);
        }
        const pages = [1];
        if (current > 3) pages.push("...");
        const start = Math.max(2, current - 1);
        const end = Math.min(totalPages - 1, current + 1);
        for (let p = start; p <= end; p++) pages.push(p);
        if (current < totalPages - 2) pages.push("...");
        pages.push(totalPages);
        return pages;
    }

    const pages = [1];
    if (current > 3) pages.push("...");
    const start = Math.max(2, current - 1);
    const end = hasMore ? current + 1 : current;
    for (let p = start; p <= end; p++) {
        if (p > 1) pages.push(p);
    }
    if (hasMore) pages.push("...");
    return pages;
}

// ============================================================================
// KOMPONEN UTAMA: List TireDescription
// ============================================================================

export default function Index({ tireData = {}, filters = {} }) {
    const { auth } = usePage().props;
    const roleName = auth?.user?.roles?.[0]?.name || "Tech Spec";

    // --- State filter, pencarian, urutan, & tampilan kolom ---
    const [search, setSearch] = useState(filters.search ?? "");
    const [pageSize, setPageSize] = useState(String(filters.per_page ?? "25"));
    const [showAllHistory, setShowAllHistory] = useState(
        filters.show_all_history !== undefined
            ? Boolean(filters.show_all_history)
            : true,
    );
    const [colFilters, setColFilters] = useState(filters.col_filters ?? {});
    // Default null -> terkunci di kolom CODE ascending tanpa penanda biru
    const [sortConfig, setSortConfig] = useState(
        filters.sort
            ? { key: filters.sort, dir: filters.direction ?? "asc" }
            : null,
    );

    const [visibleColumns, setVisibleColumns] = useState(INITIAL_VISIBILITY);
    const [colMenuOpen, setColMenuOpen] = useState(false);
    const [profileMenuOpen, setProfileMenuOpen] = useState(false);
    const [selectedId, setSelectedId] = useState(null);
    const [viewingRecord, setViewingRecord] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isSearchWaiting, setIsSearchWaiting] = useState(false);

    // State virtual scroll (otomatis aktif saat baris > 200, misal mode All 5.000 baris)
    const [scrollTop, setScrollTop] = useState(0);
    const [viewportHeight, setViewportHeight] = useState(480);

    const isFirstSearchEffect = useRef(true);
    const lastSentSearchRef = useRef(getEffectiveSearch(filters.search ?? ""));
    const tableScrollRef = useRef(null);
    const colMenuRef = useRef(null);
    const profileMenuRef = useRef(null);
    const selectAllColRef = useRef(null);
    const activeCancelRef = useRef(null);
    const activeReqIdRef = useRef(0);

    // Data halaman aktif dari backend (Hybrid Cursor + Bidirectional Deferred Join)
    const rows = tireData?.data ?? [];
    const currentPage = Number(tireData?.current_page ?? 1);
    const totalPages = tireData?.total_pages ?? null;
    const nextCursor = tireData?.next_cursor ?? null;
    const prevCursor = tireData?.prev_cursor ?? null;
    const hasMore = Boolean(tireData?.has_more);
    const totalCount = tireData?.total_count;
    const isCountCapped = Boolean(tireData?.is_count_capped);
    const isAllMode = Boolean(tireData?.is_all_mode) || pageSize === "all";
    const allPageSize = Number(tireData?.all_page_size ?? 5000);
    const effectivePageSize = Number(
        tireData?.effective_per_page ??
            (pageSize === "all" ? allPageSize : Number(pageSize || 25)),
    );
    const queryMs = tireData?.query_ms ?? null;

    const isAllFullLoaded =
        isAllMode && currentPage === 1 && !hasMore && rows.length > 0;

    const shownColumns = useMemo(
        () => COLUMNS.filter(({ key }) => visibleColumns[key]),
        [visibleColumns],
    );

    const allColsSelected = shownColumns.length === COLUMNS.length;
    const someColsSelected = shownColumns.length > 0 && !allColsSelected;

    const selectedRecord = useMemo(
        () => rows.find((row) => row.id === selectedId) ?? null,
        [rows, selectedId],
    );

    const hasActiveFilterOrSort =
        search.trim() !== "" ||
        Object.keys(colFilters).length > 0 ||
        sortConfig !== null ||
        !showAllHistory;

    // Sinkronisasi indeterminate pada checkbox (Pilih Semua) Tampilkan Kolom
    useEffect(() => {
        if (selectAllColRef.current) {
            selectAllColRef.current.indeterminate = someColsSelected;
        }
    }, [someColsSelected, colMenuOpen]);

    // Tutup otomatis dropdown Tampilkan Kolom & Profil saat klik di luar area atau tekan Escape
    useEffect(() => {
        if (!colMenuOpen && !profileMenuOpen) return;

        const handleOutsideClick = (e) => {
            if (
                colMenuOpen &&
                colMenuRef.current &&
                !colMenuRef.current.contains(e.target)
            ) {
                setColMenuOpen(false);
            }
            if (
                profileMenuOpen &&
                profileMenuRef.current &&
                !profileMenuRef.current.contains(e.target)
            ) {
                setProfileMenuOpen(false);
            }
        };
        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                setColMenuOpen(false);
                setProfileMenuOpen(false);
            }
        };

        document.addEventListener("mousedown", handleOutsideClick);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleOutsideClick);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [colMenuOpen, profileMenuOpen]);

    // Pantau tinggi kotak tabel untuk virtual scroll
    useEffect(() => {
        const el = tableScrollRef.current;
        if (!el) return;

        const updateHeight = () => setViewportHeight(el.clientHeight || 480);
        updateHeight();

        if (typeof ResizeObserver !== "undefined") {
            const ro = new ResizeObserver(updateHeight);
            ro.observe(el);
            return () => ro.disconnect();
        }
        window.addEventListener("resize", updateHeight);
        return () => window.removeEventListener("resize", updateHeight);
    }, []);

    // ------------------------------------------------------------------------
    // PENGIRIMAN QUERY KE BACKEND (AUTO-CANCEL REQUEST LAMA)
    // ------------------------------------------------------------------------

    const handleCancelLoading = () => {
        activeReqIdRef.current += 1;
        if (activeCancelRef.current) {
            activeCancelRef.current.cancel();
            activeCancelRef.current = null;
        }
        setIsLoading(false);
    };

    const fetchTable = (overrides = {}) => {
        const nextSearch =
            overrides.search !== undefined ? overrides.search : search;
        const nextSort =
            overrides.sortConfig !== undefined
                ? overrides.sortConfig
                : sortConfig;
        const nextPerPage =
            overrides.pageSize !== undefined ? overrides.pageSize : pageSize;
        const nextHistory =
            overrides.showAllHistory !== undefined
                ? overrides.showAllHistory
                : showAllHistory;
        const nextColFilters =
            overrides.colFilters !== undefined
                ? overrides.colFilters
                : colFilters;
        const nextCursorParam =
            overrides.cursor !== undefined ? overrides.cursor : null;
        const nextPage = overrides.page !== undefined ? overrides.page : 1;

        // Batalkan request sebelumnya jika user klik filter/search beruntun
        if (activeCancelRef.current) {
            activeCancelRef.current.cancel();
            activeCancelRef.current = null;
        }

        const reqId = ++activeReqIdRef.current;

        const params = {
            per_page: nextPerPage,
            show_all_history: nextHistory ? "1" : "0",
            page: nextPage,
        };

        const effectiveSearch = getEffectiveSearch(nextSearch);
        if (effectiveSearch !== "") {
            params.search = effectiveSearch;
        }
        lastSentSearchRef.current = effectiveSearch;
        if (nextSort?.key && nextSort?.dir) {
            params.sort = nextSort.key;
            params.direction = nextSort.dir;
        }
        if (Object.keys(nextColFilters).length > 0) {
            params.col_filters = JSON.stringify(nextColFilters);
        }
        if (nextCursorParam) {
            params.cursor = nextCursorParam;
        }

        setSelectedId(null);

        router.get(route("tire-description.index"), params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            only: ["tireData", "filters"],
            onCancelToken: (cancelToken) => {
                activeCancelRef.current = cancelToken;
            },
            onStart: () => {
                if (activeReqIdRef.current === reqId) {
                    setIsLoading(true);
                }
            },
            onCancel: () => {
                if (activeReqIdRef.current === reqId) {
                    activeCancelRef.current = null;
                    setIsLoading(false);
                }
            },
            onError: () => {
                if (activeReqIdRef.current === reqId) {
                    activeCancelRef.current = null;
                    setIsLoading(false);
                    Toast.fire({
                        icon: "error",
                        title: "Gagal memuat data. Coba ulangi.",
                    });
                }
            },
            onFinish: () => {
                if (activeReqIdRef.current === reqId) {
                    activeCancelRef.current = null;
                    setIsLoading(false);
                    if (tableScrollRef.current) {
                        tableScrollRef.current.scrollTop = 0;
                    }
                    setScrollTop(0);
                }
            },
        });
    };

    // Debounce 300ms hanya saat user benar-benar mengetik di kotak Search dan min 3 karakter
    useEffect(() => {
        if (isFirstSearchEffect.current) {
            isFirstSearchEffect.current = false;
            return;
        }

        const effectiveSearch = getEffectiveSearch(search);
        if (effectiveSearch === lastSentSearchRef.current) {
            setIsSearchWaiting(false);
            return;
        }

        setIsSearchWaiting(true);
        const timer = setTimeout(() => {
            setIsSearchWaiting(false);
            fetchTable({ search: effectiveSearch, cursor: null, page: 1 });
        }, SEARCH_DEBOUNCE_MS);

        return () => clearTimeout(timer);
    }, [search]);

    // ------------------------------------------------------------------------
    // HANDLER PAGINATION ANGKA, FILTER, SORT, TAMPILKAN KOLOM, & AKSI TOOLBAR
    // ------------------------------------------------------------------------

    /** Berpindah ke nomor halaman (otomatis memakai cursor bila bersebelahan) */
    const goToPage = (targetPage) => {
        if (isLoading || targetPage < 1 || targetPage === currentPage) return;
        if (totalPages !== null && targetPage > totalPages) return;

        let cursorToUse = null;
        if (targetPage === currentPage + 1 && nextCursor) {
            cursorToUse = nextCursor;
        } else if (targetPage === currentPage - 1 && prevCursor) {
            cursorToUse = prevCursor;
        }

        fetchTable({ page: targetPage, cursor: cursorToUse });
    };

    const handleSort = (key, dir) => {
        const nextSort = dir ? { key, dir } : null;
        setSortConfig(nextSort);
        fetchTable({ sortConfig: nextSort, cursor: null, page: 1 });
    };

    const handleApplyColFilter = (colKey, allowedList) => {
        const nextFilters = { ...colFilters, [colKey]: allowedList };
        setColFilters(nextFilters);
        fetchTable({ colFilters: nextFilters, cursor: null, page: 1 });
    };

    const handleClearColFilter = (colKey) => {
        const nextFilters = { ...colFilters };
        delete nextFilters[colKey];
        setColFilters(nextFilters);
        fetchTable({ colFilters: nextFilters, cursor: null, page: 1 });
    };

    const handleToggleHistory = (checked) => {
        setShowAllHistory(checked);
        fetchTable({ showAllHistory: checked, cursor: null, page: 1 });
    };

    const handlePageSizeChange = (e) => {
        const nextSize = e.target.value;
        setPageSize(nextSize);
        fetchTable({ pageSize: nextSize, cursor: null, page: 1 });
    };

    const handleToggleAllColumns = () => {
        const nextVal = !allColsSelected;
        setVisibleColumns(
            Object.fromEntries(COLUMNS.map(({ key }) => [key, nextVal])),
        );
    };

    const handleResetAll = () => {
        isFirstSearchEffect.current = true;
        lastSentSearchRef.current = "";
        setIsSearchWaiting(false);
        setSearch("");
        setColFilters({});
        setSortConfig(null);
        setShowAllHistory(true);
        fetchTable({
            search: "",
            colFilters: {},
            sortConfig: null,
            showAllHistory: true,
            cursor: null,
            page: 1,
        });
    };

    const handleCopySelected = () => {
        if (!selectedRecord) return;
        if (!route().has("tire-description.copy")) {
            Toast.fire({
                icon: "error",
                title: "Route 'tire-description.copy' belum terdaftar di routes/web.php.",
            });
            return;
        }
        router.visit(route("tire-description.copy", selectedRecord.id));
    };

    const handleDeleteSelected = () => {
        if (!selectedRecord) return;
        if (!route().has("tire-description.delete")) {
            Toast.fire({
                icon: "error",
                title: "Route 'tire-description.delete' belum terdaftar di routes/web.php.",
            });
            return;
        }
        router.visit(route("tire-description.delete", selectedRecord.id));
    };

    const handleExportCsv = () => {
        const params = new URLSearchParams();
        params.set("show_all_history", showAllHistory ? "1" : "0");
        params.set("columns", shownColumns.map((c) => c.key).join(","));

        const effectiveSearch = getEffectiveSearch(search);
        if (effectiveSearch !== "") {
            params.set("search", effectiveSearch);
        }
        if (Object.keys(colFilters).length > 0) {
            params.set("col_filters", JSON.stringify(colFilters));
        }

        window.location.href = `${route("tire-description.export")}?${params.toString()}`;
        Toast.fire({
            icon: "info",
            title: "Menyiapkan unduhan CSV (maks. 100.000 baris)...",
        });
    };

    // ------------------------------------------------------------------------
    // PERHITUNGAN STICKY KIRI & VIRTUAL SCROLL (MODE ALL 5.000 BARIS)
    // ------------------------------------------------------------------------

    const stickyLeftMap = useMemo(() => {
        const map = {};
        let offset = NO_COL_WIDTH;
        for (const key of FROZEN_KEYS) {
            if (visibleColumns[key]) {
                map[key] = offset;
                const colDef = COLUMNS.find((c) => c.key === key);
                offset += colDef ? colDef.width : 120;
            }
        }
        return map;
    }, [visibleColumns]);

    const getHeaderStyle = (column) => {
        const left = stickyLeftMap[column.key];
        return {
            width: column.width,
            minWidth: column.width,
            position: "sticky",
            top: 0,
            ...(left !== undefined ? { left, zIndex: 30 } : { zIndex: 20 }),
        };
    };

    const getBodyStyle = (column) => {
        const left = stickyLeftMap[column.key];
        return {
            width: column.width,
            minWidth: column.width,
            ...(left !== undefined
                ? { left, position: "sticky", zIndex: 10 }
                : {}),
        };
    };

    const isVirtualized = rows.length > VIRTUAL_THRESHOLD;
    const overscan = 12;
    const virtualStart = isVirtualized
        ? Math.max(0, Math.floor(scrollTop / VIRTUAL_ROW_HEIGHT) - overscan)
        : 0;
    const visibleCount =
        Math.ceil(viewportHeight / VIRTUAL_ROW_HEIGHT) + overscan * 2;
    const virtualEnd = isVirtualized
        ? Math.min(rows.length, virtualStart + visibleCount)
        : rows.length;
    const renderedRows = isVirtualized
        ? rows.slice(virtualStart, virtualEnd)
        : rows;
    const topSpacerHeight = isVirtualized
        ? virtualStart * VIRTUAL_ROW_HEIGHT
        : 0;
    const bottomSpacerHeight = isVirtualized
        ? (rows.length - virtualEnd) * VIRTUAL_ROW_HEIGHT
        : 0;

    const startRowNum =
        rows.length === 0 ? 0 : (currentPage - 1) * effectivePageSize + 1;
    const endRowNum = rows.length === 0 ? 0 : startRowNum + rows.length - 1;
    const filterEndpoint = route().has("tire-description.filter-options")
        ? route("tire-description.filter-options")
        : "";
    const pageNumbers = buildPageNumbers(currentPage, totalPages, hasMore);

    const footerRangeText = () => {
        if (rows.length === 0) return "0 data";
        if (totalCount === null || totalCount === undefined) {
            return `${formatInt(startRowNum)} - ${formatInt(endRowNum)} data${hasMore ? " (halaman berikutnya tersedia)" : ""}`;
        }
        return `${formatInt(startRowNum)} - ${formatInt(endRowNum)} dari ${formatInt(totalCount)}${isCountCapped ? "+" : ""} data`;
    };

    // ========================================================================
    // RENDER HALAMAN
    // ========================================================================
    return (
        <DashboardLayout>
            <Head title="List TireDescription" />

            {/* Keyframes ringan (Top Progress Bar & Dual-Ring Reverse Spin) */}
            <style>{`
                @keyframes tdProgressSlide {
                    0% { transform: translateX(-100%); }
                    100% { transform: translateX(350%); }
                }
                @keyframes tdSpinReverse {
                    from { transform: rotate(360deg); }
                    to { transform: rotate(0deg); }
                }
            `}</style>

            <div className="p-2">
                <section className="flex h-[calc(100vh-110px)] min-h-[480px] overflow-hidden flex-col bg-white dark:bg-gray-800 rounded-lg shadow border border-slate-200 dark:border-gray-700 p-4 gap-3">
                    {/* Baris Judul & Dropdown Profil (Tampilan Lama + Auto-Close) */}
                    <header className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-gray-700 shrink-0">
                        <div className="flex items-center gap-2.5">
                            <h2 className="text-lg font-bold text-slate-900 dark:text-gray-100">
                                List TireDescription
                            </h2>
                            {!showAllHistory && (
                                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-blue-100 text-blue-800 border border-blue-300 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700">
                                    Last Status Only
                                </span>
                            )}
                        </div>

                        <div ref={profileMenuRef} className="relative">
                            <button
                                type="button"
                                onClick={() => setProfileMenuOpen((v) => !v)}
                                className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-gray-700 transition"
                            >
                                <i className="fa-solid fa-circle-user text-blue-600 text-sm" />
                                <span>{roleName}</span>
                                <i
                                    className={`fa-solid fa-chevron-down text-[10px] transition-transform ${profileMenuOpen ? "rotate-180" : ""}`}
                                />
                            </button>

                            {profileMenuOpen && (
                                <div className="absolute right-0 z-40 mt-1.5 w-48 rounded-md border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 p-2 shadow-lg">
                                    <div className="border-b border-slate-100 dark:border-gray-700 px-3 py-2 text-xs">
                                        <div className="font-semibold text-slate-800 dark:text-gray-100">
                                            {auth?.user?.name}
                                        </div>
                                        <div className="text-slate-500 dark:text-gray-400">
                                            {roleName}
                                        </div>
                                    </div>
                                    <Link
                                        href={route("profile.edit")}
                                        onClick={() =>
                                            setProfileMenuOpen(false)
                                        }
                                        className="mt-1 block rounded px-3 py-1.5 text-xs text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-gray-700"
                                    >
                                        Profil
                                    </Link>
                                </div>
                            )}
                        </div>
                    </header>

                    {/* Baris Tombol Aksi Ber-Border (Seragam Compound Z) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-300 dark:border-gray-600 bg-slate-50/70 dark:bg-gray-900/40 shrink-0">
                        <div className="flex flex-wrap items-center gap-2">
                            {hasAnyPermission(["report pdm create"]) && (
                                <Link
                                    href={route("tire-description.create")}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-slate-900 bg-slate-900 hover:bg-slate-800 text-white transition"
                                >
                                    <span>+</span> Add
                                </Link>
                            )}
                            <button
                                type="button"
                                disabled={!selectedRecord}
                                onClick={() => {
                                    if (!selectedRecord) return;
                                    if (!route().has("tire-description.edit")) {
                                        Toast.fire({
                                            icon: "error",
                                            title: "Route 'tire-description.edit' belum terdaftar di routes/web.php.",
                                        });
                                        return;
                                    }
                                    router.visit(
                                        route(
                                            "tire-description.edit",
                                            selectedRecord.id,
                                        ),
                                    );
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-amber-600 bg-amber-500 hover:bg-amber-600 disabled:opacity-45 disabled:cursor-not-allowed text-white transition"
                            >
                                <i className="fa-solid fa-pen-to-square" /> Edit
                            </button>
                            <button
                                type="button"
                                disabled={!selectedRecord}
                                onClick={handleCopySelected}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-purple-700 bg-purple-600 hover:bg-purple-700 disabled:opacity-45 disabled:cursor-not-allowed text-white transition"
                            >
                                <i className="fa-regular fa-copy" /> Copy
                            </button>
                            <button
                                type="button"
                                disabled={!selectedRecord}
                                onClick={() => {
                                    if (!selectedRecord) return;
                                    if (!route().has("tire-description.show")) {
                                        Toast.fire({
                                            icon: "error",
                                            title: "Route 'tire-description.show' belum terdaftar di routes/web.php.",
                                        });
                                        return;
                                    }
                                    router.visit(
                                        route(
                                            "tire-description.show",
                                            selectedRecord.id,
                                        ),
                                    );
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-sky-600 bg-sky-500 hover:bg-sky-600 disabled:opacity-45 disabled:cursor-not-allowed text-white transition"
                            >
                                <i className="fa-regular fa-eye" /> View
                            </button>
                            <button
                                type="button"
                                disabled={!selectedRecord}
                                onClick={handleDeleteSelected}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-red-700 bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white transition"
                            >
                                <i className="fa-regular fa-trash-can" /> Delete
                            </button>
                            <button
                                type="button"
                                onClick={handleExportCsv}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-emerald-600 text-emerald-700 dark:text-emerald-300 bg-white dark:bg-gray-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
                            >
                                <i className="fa-regular fa-file-excel" />{" "}
                                Export to Excel
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            {hasActiveFilterOrSort && (
                                <button
                                    type="button"
                                    onClick={handleResetAll}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-red-400 text-red-600 dark:text-red-400 bg-white dark:bg-gray-800 hover:bg-red-50 dark:hover:bg-red-950/40 transition"
                                >
                                    <i className="fa-solid fa-rotate-left" />{" "}
                                    Reset Filter
                                </button>
                            )}

                            {/* Toggle Semua History */}
                            <label
                                className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-gray-200 select-none"
                                title="Aktif: tampilkan semua revisi status (TM1-TM9). Mati: hanya revisi terakhir per CODE."
                            >
                                <input
                                    type="checkbox"
                                    checked={showAllHistory}
                                    onChange={(e) =>
                                        handleToggleHistory(e.target.checked)
                                    }
                                    className="peer sr-only"
                                />
                                <span className="relative h-5 w-9 rounded-full bg-slate-300 dark:bg-gray-600 transition peer-checked:bg-blue-600 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4" />
                                Semua History
                            </label>

                            {/* Dropdown Tampilkan Kolom (+ Pilih Semua + Auto-Close klik luar) */}
                            <div ref={colMenuRef} className="relative">
                                <button
                                    type="button"
                                    onClick={() => setColMenuOpen((v) => !v)}
                                    className="inline-flex items-center gap-1.5 rounded border border-blue-500 bg-white dark:bg-gray-800 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-gray-700 transition"
                                >
                                    <i className="fa-solid fa-table-columns" />
                                    <span>Tampilkan Kolom</span>
                                    <i
                                        className={`fa-solid fa-chevron-down text-[10px] transition-transform ${colMenuOpen ? "rotate-180" : ""}`}
                                    />
                                </button>

                                {colMenuOpen && (
                                    <div className="absolute right-0 z-40 mt-1.5 max-h-80 w-56 overflow-y-auto rounded-md border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 p-2 shadow-xl">
                                        <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 mb-1 border-b border-slate-200 dark:border-gray-700 text-xs font-bold text-slate-800 dark:text-gray-100 hover:bg-slate-100 dark:hover:bg-gray-700">
                                            <input
                                                ref={selectAllColRef}
                                                type="checkbox"
                                                checked={allColsSelected}
                                                onChange={
                                                    handleToggleAllColumns
                                                }
                                                className="rounded border-slate-400 text-blue-600"
                                            />
                                            <span>(Pilih Semua)</span>
                                        </label>

                                        {COLUMNS.map(({ key, label }) => (
                                            <label
                                                key={key}
                                                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-gray-700"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={
                                                        visibleColumns[key]
                                                    }
                                                    onChange={() =>
                                                        setVisibleColumns(
                                                            (curr) => ({
                                                                ...curr,
                                                                [key]: !curr[
                                                                    key
                                                                ],
                                                            }),
                                                        )
                                                    }
                                                    className="rounded border-slate-400 text-blue-600"
                                                />
                                                {label}
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Baris Kontrol Tampilkan Data (+ All = 5.000/hal) & Search 1 Kotak Seperti Lama */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-gray-300 shrink-0">
                        <div className="flex items-center gap-2">
                            <span>Tampilkan</span>
                            <select
                                value={pageSize}
                                onChange={handlePageSizeChange}
                                className="h-8 w-24 py-0 pl-2.5 pr-7 text-xs leading-tight rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100"
                            >
                                <option value="25">25</option>
                                <option value="50">50</option>
                                <option value="100">100</option>
                                <option value="all">All</option>
                            </select>
                            <span>data</span>
                        </div>

                        <div className="relative flex flex-col items-end">
                            <label className="flex items-center gap-2">
                                <span>Search:</span>
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Cari data (min. 3 karakter)..."
                                    title="Minimal 3 karakter (di luar awalan *). Contoh: SPC-045, MLD-001, 195/65, SPORT, atau awali * untuk cari potongan tengah kata."
                                    className="h-8 w-56 px-2.5 text-xs rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30"
                                />
                            </label>
                            <div className="absolute right-0 top-full mt-0.5 whitespace-nowrap">
                                {search.trim() !== "" &&
                                    getEffectiveSearch(search) === "" && (
                                        <span className="text-[11px] text-amber-600 dark:text-amber-400">
                                            Minimal {MIN_SEARCH_LENGTH} karakter
                                            untuk mencari.
                                        </span>
                                    )}
                                {isSearchWaiting &&
                                    getEffectiveSearch(search) !== "" && (
                                        <span className="text-[11px] text-blue-600 dark:text-blue-400">
                                            Menunggu 2 detik sebelum mencari...
                                        </span>
                                    )}
                            </div>
                        </div>
                    </div>

                    {/* Bingkai Tabel Tinggi Tetap + Animasi Loading Opsi B */}
                    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800">
                        {/* Top Progress Bar */}
                        <div
                            className={`h-1 w-full overflow-hidden shrink-0 transition-opacity duration-200 ${
                                isLoading
                                    ? "opacity-100 bg-blue-100 dark:bg-blue-950"
                                    : "opacity-0 h-0 pointer-events-none"
                            }`}
                        >
                            {isLoading && (
                                <div
                                    className="h-full w-1/3 rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-blue-600"
                                    style={{
                                        animation:
                                            "tdProgressSlide 1.15s ease-in-out infinite",
                                    }}
                                />
                            )}
                        </div>

                        {/* Area Scroll Tabel */}
                        <div
                            ref={tableScrollRef}
                            onScroll={
                                isVirtualized
                                    ? (e) =>
                                          setScrollTop(
                                              e.currentTarget.scrollTop,
                                          )
                                    : undefined
                            }
                            className="flex-1 min-h-0 w-full overflow-auto"
                        >
                            <table className="w-max border-separate border-spacing-0 text-xs">
                                <thead>
                                    <tr className="text-slate-900 dark:text-gray-100">
                                        <th
                                            scope="col"
                                            style={{
                                                width: NO_COL_WIDTH,
                                                minWidth: NO_COL_WIDTH,
                                                position: "sticky",
                                                top: 0,
                                                left: 0,
                                                zIndex: 30,
                                            }}
                                            className="bg-slate-200 dark:bg-gray-700 border-b border-r border-slate-300 dark:border-gray-600 px-2 py-2 text-center font-bold whitespace-nowrap"
                                        >
                                            NO.
                                        </th>

                                        {shownColumns.map((column) => (
                                            <ServerExcelFilterHeader
                                                key={column.key}
                                                label={column.label}
                                                colKey={column.key}
                                                filterEndpoint={filterEndpoint}
                                                showAllHistory={showAllHistory}
                                                activeFilter={
                                                    colFilters[column.key]
                                                }
                                                sortConfig={sortConfig}
                                                onSort={handleSort}
                                                onApplyFilter={
                                                    handleApplyColFilter
                                                }
                                                onClearFilter={
                                                    handleClearColFilter
                                                }
                                                style={getHeaderStyle(column)}
                                                className="bg-slate-200 dark:bg-gray-700 text-center [&_div]:justify-center [&_button]:justify-center [&_span]:text-center"
                                            />
                                        ))}
                                    </tr>
                                </thead>

                                <tbody>
                                    {shownColumns.length === 0 ? (
                                        <tr>
                                            <td className="border-b border-r border-slate-300 dark:border-gray-600 px-6 py-10 text-center text-slate-500 dark:text-gray-400">
                                                Pilih minimal 1 kolom pada menu
                                                Tampilkan Kolom.
                                            </td>
                                        </tr>
                                    ) : rows.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={
                                                    shownColumns.length + 1
                                                }
                                                className="border-b border-r border-slate-300 dark:border-gray-600 py-10 text-center text-slate-500 dark:text-gray-400"
                                            >
                                                Tidak ada data Tire Description
                                                yang cocok.
                                            </td>
                                        </tr>
                                    ) : (
                                        <>
                                            {topSpacerHeight > 0 && (
                                                <tr
                                                    aria-hidden="true"
                                                    style={{
                                                        height: topSpacerHeight,
                                                    }}
                                                >
                                                    <td
                                                        colSpan={
                                                            shownColumns.length +
                                                            1
                                                        }
                                                        className="p-0 border-0"
                                                    />
                                                </tr>
                                            )}

                                            {renderedRows.map(
                                                (row, localIdx) => {
                                                    const absIdx =
                                                        virtualStart + localIdx;
                                                    const isSelected =
                                                        row.id === selectedId;
                                                    const rowBg = isSelected
                                                        ? "bg-blue-100 dark:bg-blue-900/50"
                                                        : "bg-white dark:bg-gray-800 hover:bg-slate-50 dark:hover:bg-gray-700/40";
                                                    const stickyBg = isSelected
                                                        ? "bg-blue-100 dark:bg-blue-900"
                                                        : "bg-white dark:bg-gray-800";

                                                    return (
                                                        <tr
                                                            key={row.id}
                                                            style={
                                                                isVirtualized
                                                                    ? {
                                                                          height: VIRTUAL_ROW_HEIGHT,
                                                                      }
                                                                    : undefined
                                                            }
                                                            onClick={() =>
                                                                setSelectedId(
                                                                    isSelected
                                                                        ? null
                                                                        : row.id,
                                                                )
                                                            }
                                                            onDoubleClick={() => {
                                                                setSelectedId(
                                                                    row.id,
                                                                );
                                                                setViewingRecord(
                                                                    row,
                                                                );
                                                            }}
                                                            className={`cursor-pointer transition-colors ${rowBg}`}
                                                        >
                                                            <td
                                                                style={{
                                                                    width: NO_COL_WIDTH,
                                                                    minWidth:
                                                                        NO_COL_WIDTH,
                                                                    position:
                                                                        "sticky",
                                                                    left: 0,
                                                                    zIndex: 10,
                                                                }}
                                                                className={`border-b border-r border-slate-300 dark:border-gray-600 px-2 py-1.5 text-center font-semibold text-slate-500 dark:text-gray-400 whitespace-nowrap tabular-nums ${stickyBg}`}
                                                            >
                                                                {formatInt(
                                                                    startRowNum +
                                                                        absIdx,
                                                                )}
                                                            </td>

                                                            {shownColumns.map(
                                                                (column) => {
                                                                    const isFrozen =
                                                                        stickyLeftMap[
                                                                            column
                                                                                .key
                                                                        ] !==
                                                                        undefined;
                                                                    const val =
                                                                        row[
                                                                            column
                                                                                .key
                                                                        ];

                                                                    let content =
                                                                        val ??
                                                                        "-";
                                                                    if (
                                                                        column.key ===
                                                                            "size_status" &&
                                                                        val
                                                                    ) {
                                                                        const activeCls =
                                                                            val ===
                                                                            "Active"
                                                                                ? "bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700"
                                                                                : "bg-slate-200 text-slate-600 border border-slate-300 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600";
                                                                        content =
                                                                            (
                                                                                <span
                                                                                    className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${activeCls}`}
                                                                                >
                                                                                    {
                                                                                        val
                                                                                    }
                                                                                </span>
                                                                            );
                                                                    } else if (
                                                                        column.key ===
                                                                        "code"
                                                                    ) {
                                                                        content =
                                                                            (
                                                                                <span className="font-semibold text-slate-900 dark:text-gray-100">
                                                                                    {val ??
                                                                                        "-"}
                                                                                </span>
                                                                            );
                                                                    }

                                                                    return (
                                                                        <td
                                                                            key={
                                                                                column.key
                                                                            }
                                                                            style={getBodyStyle(
                                                                                column,
                                                                            )}
                                                                            className={`border-b border-r border-slate-300 dark:border-gray-600 px-2.5 py-1.5 text-center whitespace-nowrap text-slate-700 dark:text-gray-200 ${
                                                                                isFrozen
                                                                                    ? stickyBg
                                                                                    : ""
                                                                            }`}
                                                                        >
                                                                            {
                                                                                content
                                                                            }
                                                                        </td>
                                                                    );
                                                                },
                                                            )}
                                                        </tr>
                                                    );
                                                },
                                            )}

                                            {bottomSpacerHeight > 0 && (
                                                <tr
                                                    aria-hidden="true"
                                                    style={{
                                                        height: bottomSpacerHeight,
                                                    }}
                                                >
                                                    <td
                                                        colSpan={
                                                            shownColumns.length +
                                                            1
                                                        }
                                                        className="p-0 border-0"
                                                    />
                                                </tr>
                                            )}
                                        </>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Overlay Blur & Dual-Ring Spinner */}
                        {isLoading && (
                            <div
                                role="status"
                                aria-live="polite"
                                className="absolute inset-0 z-40 flex items-center justify-center bg-white/55 dark:bg-gray-900/60 backdrop-blur-[2px] transition-opacity"
                            >
                                <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 dark:border-gray-700 bg-white/95 dark:bg-gray-800/95 px-6 py-4 shadow-xl">
                                    <div className="relative h-11 w-11">
                                        <span className="absolute inset-0 rounded-full border-[3px] border-blue-200 dark:border-blue-900 border-t-blue-600 dark:border-t-blue-400 animate-spin" />
                                        <span
                                            className="absolute inset-2 rounded-full border-[3px] border-sky-200 dark:border-sky-900 border-b-sky-500 dark:border-b-sky-300"
                                            style={{
                                                animation:
                                                    "tdSpinReverse 0.85s linear infinite",
                                            }}
                                        />
                                    </div>
                                    <div className="text-center">
                                        <p className="text-xs font-bold text-slate-800 dark:text-gray-100">
                                            Memuat data...
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleCancelLoading}
                                        className="px-3 py-1 text-[11px] font-semibold rounded border border-slate-300 dark:border-gray-600 text-slate-600 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-gray-700 transition-colors"
                                    >
                                        Batalkan
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Footer Informasi Jumlah Data, Kecepatan Query, & Pagination Angka Seragam Compound (Z) */}
                    <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-gray-300 pt-1 shrink-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="tabular-nums">
                                {footerRangeText()}
                            </span>

                            {queryMs !== null && (
                                <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-mono text-[11px]">
                                    Query: {queryMs} ms
                                </span>
                            )}

                            {isAllFullLoaded && (
                                <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[11px] font-semibold">
                                    Tampil Penuh (100%)
                                </span>
                            )}

                            {isAllMode && (hasMore || currentPage > 1) && (
                                <span
                                    title="Mode All menampilkan maksimal 5.000 baris per halaman agar browser tetap stabil. Gunakan tombol Next untuk lanjut atau Export to Excel untuk unduh massal."
                                    className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-[11px]"
                                >
                                    All: maks. {formatInt(allPageSize)}{" "}
                                    baris/hal (gunakan Next atau Export)
                                </span>
                            )}
                        </div>

                        <nav
                            aria-label="Pagination"
                            className="flex items-center gap-1 select-none"
                        >
                            <button
                                type="button"
                                disabled={currentPage <= 1 || isLoading}
                                onClick={() =>
                                    goToPage(Math.max(1, currentPage - 1))
                                }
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
                                        disabled={isLoading}
                                        onClick={() => goToPage(p)}
                                        className={`h-7 min-w-[32px] px-2 rounded border text-xs font-semibold tabular-nums transition-colors ${
                                            p === currentPage
                                                ? "bg-blue-600 border-blue-600 text-white"
                                                : "border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-slate-100 dark:hover:bg-gray-700 disabled:opacity-45"
                                        }`}
                                    >
                                        {formatInt(p)}
                                    </button>
                                ),
                            )}

                            <button
                                type="button"
                                disabled={!hasMore || isLoading}
                                onClick={() => goToPage(currentPage + 1)}
                                className="h-7 min-w-[54px] px-2.5 rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-slate-100 dark:hover:bg-gray-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                            >
                                Next
                            </button>
                        </nav>
                    </footer>
                </section>
            </div>

            {/* Modal View Detail */}
            {viewingRecord && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
                    role="presentation"
                    onClick={() => setViewingRecord(null)}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="tire-description-view-title"
                        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 p-5 shadow-2xl"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="mb-4 flex items-center justify-between border-b border-slate-200 dark:border-gray-700 pb-3">
                            <h3
                                id="tire-description-view-title"
                                className="text-base font-bold text-slate-900 dark:text-gray-100"
                            >
                                Detail Tire Description — {viewingRecord.code} (
                                {viewingRecord.status})
                            </h3>
                            <button
                                type="button"
                                onClick={() => setViewingRecord(null)}
                                className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-300 dark:border-gray-600 hover:bg-slate-100 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200"
                            >
                                Tutup
                            </button>
                        </div>
                        <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
                            {COLUMNS.map(({ key, label }) => (
                                <div
                                    key={key}
                                    className="rounded border border-slate-200 dark:border-gray-700 p-2.5"
                                >
                                    <dt className="text-[11px] font-bold uppercase text-slate-500 dark:text-gray-400">
                                        {label}
                                    </dt>
                                    <dd className="mt-1 break-words font-medium text-slate-800 dark:text-gray-100">
                                        {viewingRecord[key] ?? "-"}
                                    </dd>
                                </div>
                            ))}
                            <div className="rounded border border-slate-200 dark:border-gray-700 p-2.5 sm:col-span-2">
                                <dt className="text-[11px] font-bold uppercase text-slate-500 dark:text-gray-400">
                                    KETERANGAN
                                </dt>
                                <dd className="mt-1 break-words text-slate-800 dark:text-gray-100">
                                    {viewingRecord.keterangan || "-"}
                                </dd>
                            </div>
                        </dl>
                    </section>
                </div>
            )}
        </DashboardLayout>
    );
}
