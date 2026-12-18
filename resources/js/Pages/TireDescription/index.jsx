import Container from "@/Components/Container";
import DashboardLayout from "@/Layouts/DashboardLayout";
import hasAnyPermission from "@/Utils/Permissions";
import { Link, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";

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
    { key: "tipe_status", label: "TYPE STATUS", width: 140 },
    { key: "size_status", label: "SIZE STATUS", width: 140 },
    { key: "tipe_drum", label: "TYPE DRUM", width: 140 },
    { key: "pic_spec", label: "PIC SPEC", width: 150 },
    { key: "pic_konstruksi", label: "PIC KONSTRUKSI", width: 170 },
    { key: "keterangan", label: "KETERANGAN", width: 170 },
    { key: "created_at", label: "CREATE AT", width: 170 },
    { key: "updated_at", label: "UPDATE AT", width: 170 },
];

const initialColumnVisibility = Object.fromEntries(
    columns.map(({ key }) => [key, true]),
);

function exportRows(rows, visibleColumns) {
    const escapeCell = (value) =>
        `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [
        visibleColumns.map(({ label }) => escapeCell(label)).join(","),
        ...rows.map((row) =>
            visibleColumns.map(({ key }) => escapeCell(row[key])).join(","),
        ),
    ].join("\r\n");
    const blob = new Blob(["\uFEFF", csv], {
        type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tire-description.csv";
    link.click();
    URL.revokeObjectURL(url);
}

export default function Index({ tableTireDesc = [] }) {
    const { auth } = usePage().props;
    const [search, setSearch] = useState("");
    const [selectedId, setSelectedId] = useState(null);
    const [pageSize, setPageSize] = useState(10);
    const [page, setPage] = useState(1);
    const [sort, setSort] = useState({ key: "code", direction: "asc" });
    const [visibleColumns, setVisibleColumns] = useState(
        initialColumnVisibility,
    );
    const [showAllHistory, setShowAllHistory] = useState(true);
    const [viewingRecord, setViewingRecord] = useState(null);

    const allRows = useMemo(
        () => [
            ...tableTireDesc.map((item) => ({
                ...item,
                tipe_status: item.tipe_status ?? item.type_status,
                tipe_drum: item.tipe_drum ?? item.drum,
                stage: "One Stage",
                rowId: `one-${item.id}`,
            })),
        ],
        [tableTireDesc],
    );

    const filteredRows = useMemo(() => {
        const keyword = search.trim().toLowerCase();
        const filtered = allRows.filter((item) => {
            if (
                !showAllHistory &&
                (item.is_history === true ||
                    item.is_history === 1 ||
                    item.is_history === "1")
            ) {
                return false;
            }

            return (
                !keyword ||
                columns.some(({ key }) =>
                    String(item[key] ?? "")
                        .toLowerCase()
                        .includes(keyword),
                )
            );
        });

        return filtered.sort((a, b) => {
            const first = String(a[sort.key] ?? "").toLowerCase();
            const second = String(b[sort.key] ?? "").toLowerCase();
            const result = first.localeCompare(second, undefined, {
                numeric: true,
                sensitivity: "base",
            });
            return sort.direction === "asc" ? result : -result;
        });
    }, [allRows, search, showAllHistory, sort]);

    const rowsPerPage =
        pageSize === "all" ? Math.max(filteredRows.length, 1) : pageSize;
    const totalPages = Math.max(
        1,
        Math.ceil(filteredRows.length / rowsPerPage),
    );
    const currentPage = Math.min(page, totalPages);
    const pageRows = filteredRows.slice(
        (currentPage - 1) * rowsPerPage,
        currentPage * rowsPerPage,
    );
    const selectedRecord =
        filteredRows.find((row) => row.rowId === selectedId) ?? null;
    const shownColumns = columns.filter(({ key }) => visibleColumns[key]);

    const toggleSort = (key) => {
        setSort((current) => ({
            key,
            direction:
                current.key === key && current.direction === "asc"
                    ? "desc"
                    : "asc",
        }));
    };

    const updatePageSize = (event) => {
        setPageSize(
            event.target.value === "all" ? "all" : Number(event.target.value),
        );
        setPage(1);
    };

    const stickyOffset = (key) => {
        const fixedKeys = columns
            .slice(0, 4)
            .map(({ key: columnKey }) => columnKey);
        const index = fixedKeys.indexOf(key);
        if (index < 0) return undefined;
        return fixedKeys
            .slice(0, index)
            .filter((columnKey) => visibleColumns[columnKey])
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
                            List TireDescription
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
                                onClick={() =>
                                    selectedRecord &&
                                    setViewingRecord(selectedRecord)
                                }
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
                                        navigator.clipboard?.writeText(
                                            columns
                                                .map(
                                                    ({ label, key }) =>
                                                        `${label}: ${selectedRecord[key] ?? ""}`,
                                                )
                                                .join("\n"),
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
                                onClick={() =>
                                    selectedRecord &&
                                    setViewingRecord(selectedRecord)
                                }
                                className="rounded-md bg-gradient-to-r from-cyan-600 to-sky-500 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:from-cyan-500 hover:to-sky-400 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                            >
                                <i className="fa-regular fa-eye mr-2" />
                                View
                            </button>
                            <button
                                type="button"
                                disabled={!selectedRecord}
                                className="rounded-md bg-gradient-to-r from-rose-700 to-red-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:from-rose-600 hover:to-red-500 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                                title="Penghapusan belum tersedia pada endpoint Tire Description."
                            >
                                <i className="fa-regular fa-trash-can mr-2" />
                                Delete
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    exportRows(filteredRows, shownColumns)
                                }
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
                                <option value="all">Semua data</option>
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
                                    setPage(1);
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
                                    {shownColumns.map((column) => (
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
                                {pageRows.length ? (
                                    pageRows.map((row) => (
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
                            {filteredRows.length === 0
                                ? "0 data"
                                : `${(currentPage - 1) * rowsPerPage + 1} - ${Math.min(
                                      currentPage * rowsPerPage,
                                      filteredRows.length,
                                  )} dari ${filteredRows.length} data`}
                        </span>
                        <nav
                            aria-label="Pagination"
                            className="flex items-center gap-2"
                        >
                            <button
                                type="button"
                                onClick={() =>
                                    setPage((current) =>
                                        Math.max(1, current - 1),
                                    )
                                }
                                disabled={currentPage === 1}
                                className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Back
                            </button>
                            <span className="rounded bg-blue-600 px-3 py-1.5 font-semibold text-white">
                                {currentPage}
                            </span>
                            <button
                                type="button"
                                onClick={() =>
                                    setPage((current) =>
                                        Math.min(totalPages, current + 1),
                                    )
                                }
                                disabled={currentPage === totalPages}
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
