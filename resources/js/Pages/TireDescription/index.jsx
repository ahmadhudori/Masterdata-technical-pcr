import Container from "@/Components/Container";
import DashboardLayout from "@/Layouts/DashboardLayout";
import hasAnyPermission from "@/Utils/Permissions";
import { Link, router, usePage } from "@inertiajs/react";
import { useEffect, useState } from "react";

const columns = [
    { key: "code", label: "CODE", width: 110 },
    { key: "status", label: "STATUS", width: 120 },
    { key: "machine", label: "MACHINE", width: 150 },
    { key: "type_machine", label: "TYPE MACHINE", width: 150 },
    { key: "size", label: "SIZE", width: 170 },
    { key: "pattern", label: "PATTERN", width: 190 },
    { key: "load_index", label: "LOAD INDEX", width: 130 },
    { key: "e_reg", label: "E REG", width: 110 },
    { key: "approval_number", label: "APPROVAL NUMBER", width: 180 },
    { key: "mold_number", label: "MOLD NUMBER", width: 160 },
    { key: "type_status", label: "TYPE STATUS", width: 140 },
    { key: "size_status", label: "SIZE STATUS", width: 140 },
    { key: "type_drum", label: "TYPE DRUM", width: 140 },
    { key: "pic_spec", label: "PIC SPEC", width: 150 },
    { key: "pic_konstruksi", label: "PIC KONSTRUKSI", width: 170 },
    { key: "keterangan", label: "KETERANGAN", width: 170 },
    { key: "created_at", label: "CREATE AT", width: 170 },
    { key: "updated_at", label: "UPDATE AT", width: 170 },
];

const initialColumnVisibility = Object.fromEntries(
    columns.map(({ key }) => [key, true]),
);

export default function Index({ tireData, filters = {} }) {
    const { auth } = usePage().props;

    const [search, setSearch] = useState(filters.search ?? "");
    const handleExport = () => {
        const params = new URLSearchParams({
            search: search ?? "",
            sort: sort.key,
            direction: sort.direction,
            columns: headerColumns.map(({ key }) => key).join(","),
        });

        window.location.href = `${route("tire-description.export")}?${params.toString()}`;
    };
    const [selectedId, setSelectedId] = useState(null);

    const [pageSize, setPageSize] = useState(Number(filters.per_page ?? 10));

    const [sort, setSort] = useState({
        key: filters.sort ?? "code",
        direction: filters.direction ?? "asc",
    });

    const [visibleColumns, setVisibleColumns] = useState(
        initialColumnVisibility,
    );

    const [viewingRecord, setViewingRecord] = useState(null);
    const [showAllHistory, setShowAllHistory] = useState(true);

    // Data yang sudah dipaginasi oleh Laravel
    const rows = (tireData?.data ?? []).map((item) => ({
        ...item,
        rowId: `${item.stage}-${item.id}`,
    }));

    // Informasi pagination dari Laravel
    // Informasi pagination dari Laravel (mendukung paginate() maupun simplePaginate())
    const currentPage = tireData?.current_page ?? 1;
    const totalPages = tireData?.last_page ?? null;
    const totalData = tireData?.total ?? null;
    const from = tireData?.from ?? 0;
    const to = tireData?.to ?? 0;
    const hasPrevPage = Boolean(tireData?.prev_page_url) || currentPage > 1;
    const hasNextPage =
        Boolean(tireData?.next_page_url) ||
        (totalPages !== null && currentPage < totalPages);

    // Kolom yang sedang ditampilkan
    const shownColumns = columns.filter(({ key }) => visibleColumns[key]);

    // Jika semua di-uncheck (shownColumns.length === 0), header tetap menampilkan semua columns
    const headerColumns = shownColumns.length > 0 ? shownColumns : columns;

    // Status checkbox "Semua"
    const allColumnsVisible = columns.every(({ key }) => visibleColumns[key]);

    // Centang / uncheck semua kolom sekaligus
    const toggleAllColumns = () => {
        const nextValue = !allColumnsVisible;
        setVisibleColumns(
            Object.fromEntries(columns.map(({ key }) => [key, nextValue])),
        );
    };

    // Record yang dipilih pada halaman aktif
    const selectedRecord = rows.find((row) => row.rowId === selectedId) ?? null;

    // Parameter yang dikirim ke Laravel
    const visitIndex = (params = {}) => {
        router.get(
            route("tire-description.index"),
            {
                search,
                sort: sort.key,
                direction: sort.direction,
                per_page: pageSize,
                page: currentPage,
                ...params,
            },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                only: ["tireData", "filters"],
            },
        );
    };

    // Debounce pencarian agar tidak request setiap karakter
    useEffect(() => {
        const timeout = setTimeout(() => {
            router.get(
                route("tire-description.index"),
                {
                    search,
                    sort: sort.key,
                    direction: sort.direction,
                    per_page: pageSize,
                    page: 1,
                },
                {
                    preserveState: true,
                    preserveScroll: true,
                    replace: true,
                    only: ["tireData", "filters"],
                },
            );
        }, 400);

        return () => clearTimeout(timeout);
    }, [search]);

    // Sorting dilakukan oleh Laravel
    const toggleSort = (key) => {
        const direction =
            sort.key === key && sort.direction === "asc" ? "desc" : "asc";

        setSort({ key, direction });

        router.get(
            route("tire-description.index"),
            {
                search,
                sort: key,
                direction,
                per_page: pageSize,
                page: 1,
            },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                only: ["tireData", "filters"],
            },
        );
    };

    // Mengubah jumlah data per halaman
    const updatePageSize = (event) => {
        const value = Number(event.target.value);

        setPageSize(value);

        router.get(
            route("tire-description.index"),
            {
                search,
                sort: sort.key,
                direction: sort.direction,
                per_page: value,
                page: 1,
            },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                only: ["tireData", "filters"],
            },
        );
    };

    // Pindah halaman
    // Pindah halaman
    const changePage = (newPage) => {
        if (newPage < 1) return;
        if (totalPages !== null && newPage > totalPages) return;

        visitIndex({ page: newPage });
    };

    const stickyOffset = (key) => {
        const fixedKeys = columns
            .slice(0, 4)
            .map(({ key: columnKey }) => columnKey);
        const index = fixedKeys.indexOf(key);
        if (index < 0) return undefined;

        const isAllUnchecked = shownColumns.length === 0;

        return fixedKeys
            .slice(0, index)
            .filter((columnKey) => isAllUnchecked || visibleColumns[columnKey])
            .reduce(
                (offset, columnKey) =>
                    offset +
                    columns.find((column) => column.key === columnKey).width,
                0,
            );
    };

    const cellStyle = (column, isHeader = false) => {
        const left = stickyOffset(column.key);
        const isFixed = left !== undefined;

        return {
            width: column.width,
            minWidth: column.width,
            ...(isFixed || isHeader
                ? {
                      position: "sticky",
                      ...(isFixed ? { left } : {}),
                      ...(isHeader ? { top: 0 } : {}),
                      // Urutan z-index:
                      // Header + Fixed (pojok kiri atas) = 30
                      // Header biasa (top only)          = 20
                      // Body Fixed (left only)           = 10
                      zIndex: isHeader ? (isFixed ? 30 : 20) : 10,
                  }
                : {}),
        };
    };

    return (
        <DashboardLayout>
            <Container>
                <section className="flex h-[calc(100vh-7rem)] min-h-[520px] flex-col overflow-hidden rounded-lg border border-slate-300 bg-white text-slate-800 shadow-sm">
                    <header className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
                        <h1 className="text-xl font-bold text-slate-800">
                            List Tire Description
                        </h1>
                        <details className="relative">
                            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                                <i className="fa-solid fa-circle-user text-blue-600" />
                                {auth?.user?.roles?.[0]?.name ?? "Tech Spec"}
                                <i className="fa-solid fa-chevron-down text-xs" />
                            </summary>
                            <div className="absolute right-0 z-30 mt-2 w-48 rounded-md border border-slate-200 bg-white p-2 shadow-lg">
                                <div className="border-b border-slate-100 px-3 py-2 text-sm">
                                    <div className="font-semibold">
                                        {auth?.user?.name}
                                    </div>
                                    <div className="text-slate-500">
                                        {auth?.user?.roles?.[0]?.name ??
                                            "Tech Spec"}
                                    </div>
                                </div>
                                <Link
                                    href={route("profile.edit")}
                                    className="block rounded px-3 py-2 text-sm hover:bg-slate-100"
                                >
                                    Profil
                                </Link>
                            </div>
                        </details>
                    </header>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                            {hasAnyPermission(["report pdm create"]) && (
                                <Link
                                    href={route("tire-description.create")}
                                    className="rounded-md bg-gradient-to-r from-slate-800 to-slate-700 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:from-slate-700 hover:to-slate-600 hover:shadow-md"
                                >
                                    <i className="fa-solid fa-plus mr-2" />
                                    Add
                                </Link>
                            )}
                            <button
                                type="button"
                                disabled={!selectedRecord}
                                onClick={() => {
                                    if (selectedRecord) {
                                        router.get(
                                            route(
                                                "tire-description.edit",
                                                selectedRecord.id,
                                            ),
                                        );
                                    }
                                }}
                                className="rounded-md bg-gradient-to-r from-orange-600 to-amber-500 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:from-orange-500 hover:to-amber-400 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                            >
                                <i className="fa-solid fa-pen mr-2" />
                                Edit
                            </button>
                            <button
                                type="button"
                                disabled={!selectedRecord}
                                onClick={() => {
                                    if (selectedRecord) {
                                        router.get(
                                            route(
                                                "tire-description.copy",
                                                selectedRecord.id,
                                            ),
                                        );
                                    }
                                }}
                                className="rounded-md bg-gradient-to-r from-violet-700 to-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:from-violet-600 hover:to-indigo-500 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                            >
                                <i className="fa-regular fa-copy mr-2" />
                                Copy
                            </button>
                            <button
                                type="button"
                                disabled={!selectedRecord}
                                onClick={() => {
                                    if (selectedRecord) {
                                        router.get(
                                            route(
                                                "tire-description.view",
                                                selectedRecord.id,
                                            ),
                                        );
                                    }
                                }}
                                className="rounded-md bg-gradient-to-r from-cyan-600 to-sky-500 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:from-cyan-500 hover:to-sky-400 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                            >
                                <i className="fa-regular fa-eye mr-2" />
                                View
                            </button>
                            <button
                                type="button"
                                disabled={!selectedRecord}
                                onClick={() => {
                                    if (selectedRecord) {
                                        router.get(
                                            route(
                                                "tire-description.delete-form",
                                                selectedRecord.id,
                                            ),
                                        );
                                    }
                                }}
                                className="rounded-md bg-gradient-to-r from-rose-700 to-red-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:from-rose-600 hover:to-red-500 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                            >
                                <i className="fa-regular fa-trash-can mr-2" />
                                Delete
                            </button>
                            <button
                                type="button"
                                onClick={handleExport}
                                className="rounded-md border border-emerald-500 bg-gradient-to-r from-emerald-50 to-green-100 px-3 py-2 text-sm font-semibold text-emerald-800 shadow-sm transition hover:-translate-y-0.5 hover:from-emerald-100 hover:to-green-200 hover:shadow-md"
                            >
                                <i className="fa-solid fa-file-excel mr-2 text-emerald-700" />
                                Export to Excel
                            </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                                <input
                                    type="checkbox"
                                    checked={showAllHistory}
                                    onChange={(event) =>
                                        setShowAllHistory(event.target.checked)
                                    }
                                    className="peer sr-only"
                                    aria-label="Semua History"
                                />
                                <span className="relative h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-blue-600 after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
                                Semua History
                            </label>
                            <details className="relative">
                                <summary className="cursor-pointer list-none rounded border border-blue-500 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">
                                    <i className="fa-solid fa-table-columns mr-2" />
                                    Tampilkan Kolom
                                    <i className="fa-solid fa-chevron-down ml-2 text-xs" />
                                </summary>
                                <div className="absolute right-0 z-40 mt-2 max-h-80 w-56 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 shadow-lg">
                                    <label className="mb-1 flex cursor-pointer items-center gap-2 rounded border-b border-slate-200 px-2 py-1.5 text-sm font-semibold hover:bg-slate-100">
                                        <input
                                            type="checkbox"
                                            checked={allColumnsVisible}
                                            onChange={toggleAllColumns}
                                            className="rounded border-slate-300 text-blue-600"
                                        />
                                        SEMUA
                                    </label>

                                    {columns.map(({ key, label }) => (
                                        <label
                                            key={key}
                                            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-slate-100"
                                        >
                                            <input
                                                type="checkbox"
                                                checked={visibleColumns[key]}
                                                onChange={() =>
                                                    setVisibleColumns(
                                                        (current) => ({
                                                            ...current,
                                                            [key]: !current[
                                                                key
                                                            ],
                                                        }),
                                                    )
                                                }
                                                className="rounded border-slate-300 text-blue-600"
                                            />
                                            {label}
                                        </label>
                                    ))}
                                </div>
                            </details>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                        <label className="flex items-center gap-2">
                            Tampilkan
                            <select
                                value={pageSize}
                                onChange={updatePageSize}
                                className="rounded border-slate-300 py-1.5 text-sm focus:border-blue-500 focus:ring-blue-500"
                            >
                                <option value={10}>10</option>
                                <option value={25}>25</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                            </select>
                            data
                        </label>
                        <label className="flex items-center gap-2">
                            Search:
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => {
                                    setSearch(event.target.value);
                                }}
                                placeholder="Cari data..."
                                className="w-56 rounded border-slate-300 py-1.5 text-sm focus:border-blue-500 focus:ring-blue-500"
                            />
                        </label>
                    </div>

                    <div className="min-h-0 flex-1 overflow-auto">
                        <table className="w-full border-separate border-spacing-0 text-sm">
                            {/* <thead className="sticky top-0 z-10 bg-[#9ab0c6] text-slate-800"> */}
                            <thead className="bg-[#9ab0c6] text-slate-800">
                                <tr>
                                    {headerColumns.map((column) => (
                                        <th
                                            key={column.key}
                                            scope="col"
                                            style={cellStyle(column, true)}
                                            className="border-b border-r border-slate-300 bg-[#9ab0c6] px-3 py-3 text-center font-bold uppercase"
                                        >
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    toggleSort(column.key)
                                                }
                                                className="inline-flex items-center justify-center gap-2 whitespace-nowrap"
                                            >
                                                {column.label}
                                                <i
                                                    className={`fa-solid ${
                                                        sort.key === column.key
                                                            ? sort.direction ===
                                                              "asc"
                                                                ? "fa-sort-up"
                                                                : "fa-sort-down"
                                                            : "fa-sort"
                                                    } text-xs`}
                                                    aria-hidden="true"
                                                />
                                            </button>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {shownColumns.length === 0 ? (
                                    <tr>
                                        <td className="px-4 py-10 text-center text-slate-500">
                                            Silakan pilih minimal satu kolom
                                            pada menu Tampilkan Kolom.
                                        </td>
                                    </tr>
                                ) : rows.length ? (
                                    rows.map((row) => (
                                        <tr
                                            key={row.rowId}
                                            onClick={() =>
                                                setSelectedId((current) =>
                                                    current === row.rowId
                                                        ? null
                                                        : row.rowId,
                                                )
                                            }
                                            aria-selected={
                                                selectedId === row.rowId
                                            }
                                            className={`cursor-pointer ${
                                                selectedId === row.rowId
                                                    ? "bg-blue-100"
                                                    : "bg-white hover:bg-slate-100"
                                            }`}
                                        >
                                            {shownColumns.map((column) => (
                                                <td
                                                    key={column.key}
                                                    style={cellStyle(
                                                        column,
                                                        false,
                                                    )}
                                                    className={`border-b border-r border-slate-200 px-3 py-2 text-center whitespace-nowrap ${
                                                        selectedId === row.rowId
                                                            ? "bg-blue-100"
                                                            : "bg-inherit"
                                                    }`}
                                                >
                                                    {row[column.key] ?? "-"}
                                                </td>
                                            ))}
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td
                                            colSpan={shownColumns.length || 1}
                                            className="px-4 py-10 text-center text-slate-500"
                                        >
                                            Tidak ada data Tire Description.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm">
                        <span className="text-slate-600">
                            {rows.length === 0
                                ? "0 data"
                                : totalData !== null
                                  ? `${from} - ${to} dari ${totalData.toLocaleString("id-ID")} data`
                                  : `Menampilkan ${from} - ${to} data`}
                        </span>

                        <nav
                            aria-label="Pagination"
                            className="flex items-center gap-2"
                        >
                            <button
                                type="button"
                                onClick={() => changePage(currentPage - 1)}
                                disabled={!hasPrevPage}
                                className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Back
                            </button>

                            <span className="rounded bg-blue-600 px-3 py-1.5 font-semibold text-white">
                                {totalPages !== null
                                    ? `Hal ${currentPage}/${totalPages}`
                                    : `Hal ${currentPage}`}
                            </span>

                            <button
                                type="button"
                                onClick={() => changePage(currentPage + 1)}
                                disabled={!hasNextPage}
                                className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Next
                            </button>
                        </nav>
                    </footer>
                </section>
                {viewingRecord && (
                    <div
                        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
                        role="presentation"
                        onClick={() => setViewingRecord(null)}
                    >
                        <section
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="tire-description-view-title"
                            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl"
                            onClick={(event) => event.stopPropagation()}
                        >
                            <div className="mb-4 flex items-center justify-between">
                                <h2
                                    id="tire-description-view-title"
                                    className="text-lg font-bold"
                                >
                                    Tire Description - {viewingRecord.code}
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => setViewingRecord(null)}
                                    aria-label="Tutup"
                                    className="rounded p-2 hover:bg-slate-100"
                                >
                                    <i className="fa-solid fa-xmark" />
                                </button>
                            </div>
                            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {columns.map(({ key, label }) => (
                                    <div
                                        key={key}
                                        className="rounded border border-slate-200 p-3"
                                    >
                                        <dt className="text-xs font-semibold uppercase text-slate-500">
                                            {label}
                                        </dt>
                                        <dd className="mt-1 break-words">
                                            {viewingRecord[key] ?? "-"}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                    </div>
                )}
            </Container>
        </DashboardLayout>
    );
}
