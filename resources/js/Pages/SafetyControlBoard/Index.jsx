import { useEffect, useRef, useState } from "react";
import { router, useForm } from "@inertiajs/react";
import DashboardLayout from "@/Layouts/DashboardLayout";
import hasAnyPermission from "@/Utils/Permissions";

const monthNames = Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat("id-ID", {
        month: "long",
        timeZone: "UTC",
    }).format(new Date(Date.UTC(2020, index, 1))),
);

const formatNumber = (value) => new Intl.NumberFormat("id-ID").format(value);

export default function Index({
    month,
    year,
    daysInMonth,
    firstDayOffset,
    reports,
    monthTotals,
    yearTotals,
    monthlySummary,
}) {
    const today = new Date();
    const isCurrentPeriod =
        today.getFullYear() === year && today.getMonth() + 1 === month;
    const defaultDay = isCurrentPeriod
        ? Math.min(today.getDate(), daysInMonth)
        : 1;

    const [selectedDate, setSelectedDate] = useState(
        `${year}-${String(month).padStart(2, "0")}-${String(defaultDay).padStart(2, "0")}`,
    );
    const [filterMonth, setFilterMonth] = useState(String(month));
    const [filterYear, setFilterYear] = useState(String(year));
    const { data, setData, post, put, processing, errors } = useForm({
        report_date: selectedDate,
        light_moderate_count: 0,
        severe_fatal_count: 0,
    });

    useEffect(() => {
        setFilterMonth(String(month));
        setFilterYear(String(year));
    }, [month, year]);

    useEffect(() => {
        const selectedReport = reports[selectedDate];
        setData({
            report_date: selectedDate,
            light_moderate_count: selectedReport?.light_moderate_count ?? 0,
            severe_fatal_count: selectedReport?.severe_fatal_count ?? 0,
        });
    }, [selectedDate, reports, setData]);

    const selectedReport = reports[selectedDate];
    const canCreate = hasAnyPermission(["safety control board create"]);
    const canEdit = hasAnyPermission(["safety control board edit"]);
    const canDelete = hasAnyPermission(["safety control board delete"]);
    const canManage = selectedReport ? canEdit : canCreate;

    const calendarCells = [
        ...Array(firstDayOffset).fill(null),
        ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];

    const navigateToPeriod = (event) => {
        event.preventDefault();
        router.get(
            route("safety-control-board.index"),
            { month: Number(filterMonth), year: Number(filterYear) },
            { preserveScroll: true },
        );
    };

    const selectDay = (day) => {
        const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        setSelectedDate(date);
    };

    const saveReport = (event) => {
        event.preventDefault();

        if (selectedReport) {
            put(route("safety-control-board.update", selectedReport.id));
            return;
        }

        post(route("safety-control-board.store"));
    };

    const deleteReport = () => {
        if (
            !selectedReport ||
            !window.confirm("Hapus laporan untuk tanggal ini?")
        ) {
            return;
        }

        router.delete(
            route("safety-control-board.destroy", selectedReport.id),
            { preserveScroll: true },
        );
    };

    return (
        <DashboardLayout>
            <div className="mx-auto max-w-7xl space-y-6">
                <div className="flex flex-col gap-4 rounded-xl bg-white p-6 shadow dark:bg-gray-800 md:flex-row md:items-center md:justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
                            Safety Control Board
                        </h1>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-300">
                            Rekap kecelakaan kerja berdasarkan tanggal.
                        </p>
                    </div>
                    <form
                        onSubmit={navigateToPeriod}
                        className="flex flex-wrap items-end gap-3"
                    >
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
                            Bulan
                            <select
                                value={filterMonth}
                                onChange={(event) =>
                                    setFilterMonth(event.target.value)
                                }
                                className="mt-1 block rounded-md border-gray-300 text-gray-900 shadow-sm"
                            >
                                {monthNames.map((name, index) => (
                                    <option key={name} value={index + 1}>
                                        {name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
                            Tahun
                            <input
                                type="number"
                                min="1000"
                                max="9999"
                                required
                                value={filterYear}
                                onChange={(event) =>
                                    setFilterYear(event.target.value)
                                }
                                className="mt-1 block w-28 rounded-md border-gray-300 text-gray-900 shadow-sm"
                            />
                        </label>
                        <button
                            type="submit"
                            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                        >
                            Tampilkan
                        </button>
                    </form>
                </div>

                <section className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border-l-4 border-blue-500 bg-white p-5 shadow dark:bg-gray-800">
                        <p className="text-sm font-medium text-gray-500 dark:text-gray-300">
                            Karyawan terdampak bulan ini
                        </p>
                        <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-white">
                            {formatNumber(
                                monthTotals.lightModerate +
                                    monthTotals.severeFatal,
                            )}
                        </p>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-300">
                            Ringan-sedang:{" "}
                            {formatNumber(monthTotals.lightModerate)} ·
                            Parah-meninggal:{" "}
                            {formatNumber(monthTotals.severeFatal)}
                        </p>
                    </div>
                    <div className="rounded-xl border-l-4 border-purple-500 bg-white p-5 shadow dark:bg-gray-800">
                        <p className="text-sm font-medium text-gray-500 dark:text-gray-300">
                            Karyawan terdampak tahun {year}
                        </p>
                        <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-white">
                            {formatNumber(
                                yearTotals.lightModerate +
                                    yearTotals.severeFatal,
                            )}
                        </p>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-300">
                            Ringan-sedang:{" "}
                            {formatNumber(yearTotals.lightModerate)} ·
                            Parah-meninggal:{" "}
                            {formatNumber(yearTotals.severeFatal)}
                        </p>
                    </div>
                </section>

                <section className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)]">
                    <div className="rounded-xl bg-white p-5 shadow dark:bg-gray-800">
                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-xl font-semibold text-gray-800 dark:text-white">
                                {monthNames[month - 1]} {year}
                            </h2>
                            <div className="flex flex-wrap gap-3 text-xs text-gray-600 dark:text-gray-300">
                                <span className="flex items-center gap-1">
                                    <i className="h-3 w-3 rounded-sm border border-gray-300 bg-white" />
                                    Belum dilaporkan
                                </span>
                                <span className="flex items-center gap-1">
                                    <i className="h-3 w-3 rounded-sm bg-green-500" />
                                    Aman
                                </span>
                                <span className="flex items-center gap-1">
                                    <i className="h-3 w-3 rounded-sm bg-yellow-400" />
                                    Ringan-sedang
                                </span>
                                <span className="flex items-center gap-1">
                                    <i className="h-3 w-3 rounded-sm bg-red-600" />
                                    Parah-meninggal
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase text-gray-500 dark:text-gray-300">
                            {[
                                "Sen",
                                "Sel",
                                "Rab",
                                "Kam",
                                "Jum",
                                "Sab",
                                "Min",
                            ].map((dayName) => (
                                <div key={dayName} className="py-2">
                                    {dayName}
                                </div>
                            ))}
                        </div>
                        <div className="grid grid-cols-7 gap-2">
                            {calendarCells.map((day, index) => {
                                if (day === null) {
                                    return <div key={`empty-${index}`} />;
                                }

                                const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                                const report = reports[date];
                                const statusClass = report
                                    ? report.day_status === "red"
                                        ? "bg-red-600 text-white"
                                        : report.day_status === "yellow"
                                          ? "bg-yellow-300 text-gray-900"
                                          : "bg-green-500 text-white"
                                    : "bg-white text-gray-700 dark:bg-gray-700 dark:text-gray-100";
                                const selectedClass =
                                    selectedDate === date
                                        ? "ring-2 ring-blue-600 ring-offset-2 dark:ring-offset-gray-800"
                                        : "";

                                return (
                                    <button
                                        key={date}
                                        type="button"
                                        onClick={() => selectDay(day)}
                                        aria-label={`${day} ${monthNames[month - 1]} ${year}${report ? `, ${report.day_status}` : ", belum dilaporkan"}`}
                                        className={`flex min-h-16 flex-col items-center justify-center rounded-lg border border-gray-200 p-2 transition hover:brightness-95 ${statusClass} ${selectedClass}`}
                                    >
                                        <span className="font-semibold">
                                            {day}
                                        </span>
                                        {report &&
                                            report.light_moderate_count +
                                                report.severe_fatal_count >
                                                0 && (
                                                <span className="mt-1 text-[10px] leading-tight">
                                                    {formatNumber(
                                                        report.light_moderate_count +
                                                            report.severe_fatal_count,
                                                    )}{" "}
                                                    orang
                                                </span>
                                            )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="space-y-6">
                        {canManage && (
                            <div className="rounded-xl bg-white p-5 shadow dark:bg-gray-800">
                                <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
                                    {selectedReport
                                        ? "Ubah laporan harian"
                                        : "Input laporan harian"}
                                </h2>
                                <p className="mt-1 text-sm text-gray-500 dark:text-gray-300">
                                    Tanggal: {selectedDate}
                                </p>
                                <form
                                    onSubmit={saveReport}
                                    className="mt-4 space-y-4"
                                >
                                    <input
                                        type="hidden"
                                        name="report_date"
                                        value={data.report_date}
                                    />
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">
                                        <span className="inline-flex items-center gap-2">
                                            <span>
                                                Jumlah karyawan mengalami
                                                kecelakaan ringan-sedang
                                            </span>
                                            <span
                                                aria-hidden="true"
                                                className="h-3 w-3 shrink-0 rounded-sm bg-yellow-400"
                                            />
                                        </span>
                                        <input
                                            type="number"
                                            min="0"
                                            required
                                            value={data.light_moderate_count}
                                            onChange={(event) =>
                                                setData(
                                                    "light_moderate_count",
                                                    event.target.value,
                                                )
                                            }
                                            className="mt-1 block w-full rounded-md border-gray-300 text-gray-900 shadow-sm"
                                        />
                                        {errors.light_moderate_count && (
                                            <span className="mt-1 block text-sm text-red-600">
                                                {errors.light_moderate_count}
                                            </span>
                                        )}
                                    </label>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">
                                        <span className="inline-flex items-center gap-2">
                                            <span>
                                                Jumlah karyawan mengalami
                                                kecelakaan parah-meninggal
                                            </span>
                                            <span
                                                aria-hidden="true"
                                                className="h-3 w-3 shrink-0 rounded-sm bg-red-600"
                                            />
                                        </span>
                                        <input
                                            type="number"
                                            min="0"
                                            required
                                            value={data.severe_fatal_count}
                                            onChange={(event) =>
                                                setData(
                                                    "severe_fatal_count",
                                                    event.target.value,
                                                )
                                            }
                                            className="mt-1 block w-full rounded-md border-gray-300 text-gray-900 shadow-sm"
                                        />
                                        {errors.severe_fatal_count && (
                                            <span className="mt-1 block text-sm text-red-600">
                                                {errors.severe_fatal_count}
                                            </span>
                                        )}
                                    </label>
                                    {errors.report_date && (
                                        <p className="text-sm text-red-600">
                                            {errors.report_date}
                                        </p>
                                    )}
                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="submit"
                                            disabled={processing}
                                            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                        >
                                            {selectedReport
                                                ? "Simpan perubahan"
                                                : "Simpan laporan"}
                                        </button>
                                        {selectedReport && canDelete && (
                                            <button
                                                type="button"
                                                onClick={deleteReport}
                                                className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                                            >
                                                Hapus
                                            </button>
                                        )}
                                    </div>
                                </form>
                            </div>
                        )}

                        <div className="rounded-xl bg-white p-5 shadow dark:bg-gray-800">
                            <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
                                Rekap bulanan {year}
                            </h2>
                            <div className="mt-3 overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b text-xs uppercase text-gray-500 dark:border-gray-600 dark:text-gray-300">
                                        <tr>
                                            <th className="py-2 pr-2">Bulan</th>
                                            <th className="py-2 px-2 text-right">
                                                Ringan-sedang
                                            </th>
                                            <th className="py-2 px-2 text-right">
                                                Parah-meninggal
                                            </th>
                                            <th className="py-2 pl-2 text-right">
                                                Total
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {monthlySummary.map((summary) => (
                                            <tr
                                                key={summary.month}
                                                className={`border-b last:border-0 dark:border-gray-700 ${summary.month === month ? "font-semibold text-blue-700 dark:text-blue-300" : "text-gray-700 dark:text-gray-200"}`}
                                            >
                                                <td className="py-2 pr-2">
                                                    {
                                                        monthNames[
                                                            summary.month - 1
                                                        ]
                                                    }
                                                </td>
                                                <td className="py-2 px-2 text-center">
                                                    {formatNumber(
                                                        summary.lightModerate,
                                                    )}
                                                </td>
                                                <td className="py-2 px-2 text-center">
                                                    {formatNumber(
                                                        summary.severeFatal,
                                                    )}
                                                </td>
                                                <td className="py-2 pl-2 text-center">
                                                    {formatNumber(
                                                        summary.lightModerate +
                                                            summary.severeFatal,
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </section>
            </div>
        </DashboardLayout>
    );
}
