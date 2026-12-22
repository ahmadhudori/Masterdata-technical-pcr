import { useEffect, useRef, useState } from "react";
import { router, usePage } from "@inertiajs/react";
import {
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import DashboardLayout from "@/Layouts/DashboardLayout";
import hasAnyPermission from "@/Utils/Permissions";

const monthNames = Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat("id-ID", {
        month: "long",
        timeZone: "UTC",
    }).format(new Date(Date.UTC(2020, index, 1))),
);
const shortMonthNames = Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat("id-ID", {
        month: "short",
        timeZone: "UTC",
    }).format(new Date(Date.UTC(2020, index, 1))),
);

const formatNumber = (value) => new Intl.NumberFormat("id-ID").format(value);

function dayStatusClass(report) {
    if (!report) {
        return "bg-white text-gray-700 dark:bg-gray-700 dark:text-gray-100";
    }

    if (report.day_status === "red") {
        return "bg-red-600 text-white";
    }

    if (report.day_status === "yellow") {
        return "bg-yellow-300 text-gray-900";
    }

    return "bg-green-500 text-white";
}

export default function Dashboard({ approved, pending, total, safetyBoard }) {
    const { auth } = usePage().props;
    const [stats, setStats] = useState({ approved, pending, total });
    const [filterMonth, setFilterMonth] = useState(
        String(safetyBoard?.month ?? new Date().getMonth() + 1),
    );
    const [filterYear, setFilterYear] = useState(
        String(safetyBoard?.year ?? new Date().getFullYear()),
    );

    const today = new Date();
    const isCurrentPeriod =
        today.getFullYear() === safetyBoard.year &&
        today.getMonth() + 1 === safetyBoard.month;
    const defaultDay = isCurrentPeriod
        ? Math.min(today.getDate(), safetyBoard.daysInMonth)
        : 1;

    const [selectedDate, setSelectedDate] = useState(
        safetyBoard
            ? `${safetyBoard.year}-${String(safetyBoard.month).padStart(2, "0")}-${String(defaultDay).padStart(2, "0")}`
            : "",
    );
    const canViewSafetyBoard = hasAnyPermission(["safety control board index"]);

    useEffect(() => {
        const channel = window.Echo.channel("dashboard-users");

        channel.listen(".approval.updated", (event) => {
            setStats({
                approved: event.approved,
                pending: event.pending,
                total: event.total,
            });
        });

        channel.listen(".safety-report.updated", () => {
            router.reload({
                only: ["safetyBoard"],
                preserveScroll: true,
                preserveState: true,
            });
        });

        return () => {
            channel.stopListening(".approval.updated");
            channel.stopListening(".safety-report.updated");
        };
    }, []);

    useEffect(() => {
        if (!safetyBoard) {
            return;
        }

        setFilterMonth(String(safetyBoard.month));
        setFilterYear(String(safetyBoard.year));
        setSelectedDate(
            `${safetyBoard.year}-${String(safetyBoard.month).padStart(2, "0")}-${String(defaultDay).padStart(2, "0")}`,
        );
    }, [safetyBoard?.month, safetyBoard?.year]);

    const userChartData = [
        { name: "Approved", value: stats.approved, fill: "#22c55e" },
        { name: "Pending", value: stats.pending, fill: "#facc15" },
    ];

    const safetyChartData =
        safetyBoard?.monthlySummary.map((summary) => ({
            month: shortMonthNames[summary.month - 1],
            lightModerate: summary.lightModerate,
            severeFatal: summary.severeFatal,
        })) ?? [];

    const calendarCells = safetyBoard
        ? [
              ...Array(safetyBoard.firstDayOffset).fill(null),
              ...Array.from(
                  { length: safetyBoard.daysInMonth },
                  (_, index) => index + 1,
              ),
          ]
        : [];
    const selectedReport = safetyBoard?.reports[selectedDate];
    const selectedPeriodTotal = safetyBoard
        ? safetyBoard.monthTotals.lightModerate +
          safetyBoard.monthTotals.severeFatal
        : 0;
    const yearTotal = safetyBoard
        ? safetyBoard.yearTotals.lightModerate +
          safetyBoard.yearTotals.severeFatal
        : 0;

    const CustomTooltip = ({ active, payload }) => {
        if (!active || !payload?.length) return null;

        return (
            <div className="rounded-lg border bg-white p-3 shadow-md dark:bg-gray-800">
                <p className="font-semibold">{payload[0].name}</p>
                <p>Jumlah : {payload[0].value}</p>
            </div>
        );
    };

    const showPeriod = (event) => {
        event.preventDefault();
        router.get(
            route("dashboard"),
            { month: Number(filterMonth), year: Number(filterYear) },
            { preserveScroll: true, preserveState: true, replace: true },
        );
    };

    const selectDay = (day) => {
        setSelectedDate(
            `${safetyBoard.year}-${String(safetyBoard.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        );
    };

    return (
        <DashboardLayout>
            <div className="w-full space-y-6 rounded-lg p-2">
                <h1 className="text-center text-3xl font-semibold text-slate-800 dark:text-slate-300">
                    Welcome Back {auth.user.name} / {auth.user.roles[0].name}
                </h1>

                <section className="rounded-lg bg-white p-6 shadow-md dark:bg-gray-800">
                    <h2 className="mb-4 text-xl font-semibold text-slate-700 dark:text-white">
                        Status Request User
                    </h2>
                    <div className="grid items-center gap-6 lg:grid-cols-2">
                        <div className="h-80">
                            <ResponsiveContainer width="100%" height={300}>
                                <PieChart>
                                    <Pie
                                        data={userChartData}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        outerRadius={100}
                                        label={({ name, percent }) =>
                                            `${name} ${(percent * 100).toFixed(0)}%`
                                        }
                                    />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
                            <div className="rounded-lg bg-gray-50 p-4 shadow dark:bg-gray-700">
                                <h3 className="text-gray-500 dark:text-gray-300">
                                    Total Request User
                                </h3>
                                <p className="text-3xl font-bold dark:text-white">
                                    {formatNumber(stats.total)}
                                </p>
                            </div>
                            <div className="rounded-lg bg-yellow-100 p-4 shadow dark:bg-yellow-900">
                                <h3 className="text-gray-600 dark:text-gray-200">
                                    Pending Approval
                                </h3>
                                <p className="text-3xl font-bold dark:text-white">
                                    {formatNumber(stats.pending)}
                                </p>
                            </div>
                            <div className="rounded-lg bg-green-100 p-4 shadow dark:bg-green-900">
                                <h3 className="text-gray-600 dark:text-gray-200">
                                    Approved
                                </h3>
                                <p className="text-3xl font-bold dark:text-white">
                                    {formatNumber(stats.approved)}
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {canViewSafetyBoard && safetyBoard && (
                    <section className="space-y-6">
                        <div className="flex flex-col gap-4 rounded-lg bg-white p-6 shadow-md dark:bg-gray-800 md:flex-row md:items-center md:justify-between">
                            <div>
                                <h2 className="text-2xl font-semibold text-gray-800 dark:text-white">
                                    Safety Control Board
                                </h2>
                                <p className="mt-1 text-sm text-gray-500 dark:text-gray-300">
                                    Ringkasan kecelakaan kerja dan status
                                    harian.
                                </p>
                            </div>
                            <form
                                onSubmit={showPeriod}
                                className="flex flex-wrap items-end gap-3"
                            >
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                    Bulan kalender
                                    <select
                                        value={filterMonth}
                                        onChange={(event) =>
                                            setFilterMonth(event.target.value)
                                        }
                                        className="mt-1 block rounded-md border-gray-300 text-gray-900 shadow-sm"
                                    >
                                        {monthNames.map((name, index) => (
                                            <option
                                                key={name}
                                                value={index + 1}
                                            >
                                                {name}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
                                    Tahun grafik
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

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="rounded-lg border-l-4 border-blue-500 bg-white p-5 shadow dark:bg-gray-800">
                                <p className="text-sm text-gray-500 dark:text-gray-300">
                                    Karyawan terdampak{" "}
                                    {monthNames[safetyBoard.month - 1]}{" "}
                                    {safetyBoard.year}
                                </p>
                                <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-white">
                                    {formatNumber(selectedPeriodTotal)}
                                </p>
                                <p className="mt-1 text-sm text-gray-500 dark:text-gray-300">
                                    Ringan-sedang:{" "}
                                    {formatNumber(
                                        safetyBoard.monthTotals.lightModerate,
                                    )}{" "}
                                    · Parah-meninggal:{" "}
                                    {formatNumber(
                                        safetyBoard.monthTotals.severeFatal,
                                    )}
                                </p>
                            </div>
                            <div className="rounded-lg border-l-4 border-purple-500 bg-white p-5 shadow dark:bg-gray-800">
                                <p className="text-sm text-gray-500 dark:text-gray-300">
                                    Karyawan terdampak sepanjang{" "}
                                    {safetyBoard.year}
                                </p>
                                <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-white">
                                    {formatNumber(yearTotal)}
                                </p>
                                <p className="mt-1 text-sm text-gray-500 dark:text-gray-300">
                                    Ringan-sedang:{" "}
                                    {formatNumber(
                                        safetyBoard.yearTotals.lightModerate,
                                    )}{" "}
                                    · Parah-meninggal:{" "}
                                    {formatNumber(
                                        safetyBoard.yearTotals.severeFatal,
                                    )}
                                </p>
                            </div>
                        </div>

                        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(22rem,1fr)]">
                            <div className="rounded-lg bg-white p-5 shadow-md dark:bg-gray-800">
                                <h3 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white">
                                    Kecelakaan kerja per bulan ·{" "}
                                    {safetyBoard.year}
                                </h3>
                                <div className="h-80">
                                    <ResponsiveContainer
                                        width="100%"
                                        height="100%"
                                    >
                                        <BarChart
                                            data={safetyChartData}
                                            margin={{
                                                top: 8,
                                                right: 12,
                                                left: 0,
                                                bottom: 4,
                                            }}
                                        >
                                            <CartesianGrid
                                                strokeDasharray="3 3"
                                                vertical={false}
                                            />
                                            <XAxis dataKey="month" />
                                            <YAxis
                                                allowDecimals={false}
                                                width={40}
                                            />
                                            <Tooltip />
                                            <Legend />
                                            <Bar
                                                dataKey="lightModerate"
                                                name="Ringan-sedang"
                                                stackId="employees"
                                                fill="#eab308"
                                            />
                                            <Bar
                                                dataKey="severeFatal"
                                                name="Parah-meninggal"
                                                stackId="employees"
                                                fill="#dc2626"
                                            />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>

                            <div className="rounded-lg bg-white p-5 shadow-md dark:bg-gray-800">
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-lg font-semibold text-gray-800 dark:text-white">
                                        Kalender{" "}
                                        {monthNames[safetyBoard.month - 1]}{" "}
                                        {safetyBoard.year}
                                    </h3>
                                    <div className="flex flex-wrap gap-2 text-[10px] text-gray-600 dark:text-gray-300">
                                        <span className="flex items-center gap-1">
                                            <i className="h-2.5 w-2.5 rounded-sm border border-gray-300 bg-white" />
                                            Belum dilaporkan
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <i className="h-2.5 w-2.5 rounded-sm bg-green-500" />
                                            Aman
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <i className="h-2.5 w-2.5 rounded-sm bg-yellow-400" />
                                            Ringan-sedang
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <i className="h-2.5 w-2.5 rounded-sm bg-red-600" />
                                            Parah-meninggal
                                        </span>
                                    </div>
                                </div>
                                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase text-gray-500 dark:text-gray-300">
                                    {[
                                        "Sen",
                                        "Sel",
                                        "Rab",
                                        "Kam",
                                        "Jum",
                                        "Sab",
                                        "Min",
                                    ].map((day) => (
                                        <div key={day} className="py-1">
                                            {day}
                                        </div>
                                    ))}
                                </div>
                                <div className="grid grid-cols-7 gap-1">
                                    {calendarCells.map((day, index) => {
                                        if (day === null) {
                                            return (
                                                <div key={`empty-${index}`} />
                                            );
                                        }

                                        const date = `${safetyBoard.year}-${String(safetyBoard.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                                        const report =
                                            safetyBoard.reports[date];
                                        const selectedClass =
                                            selectedDate === date
                                                ? "ring-2 ring-blue-600 ring-offset-1 dark:ring-offset-gray-800"
                                                : "";

                                        return (
                                            <button
                                                key={date}
                                                type="button"
                                                onClick={() => selectDay(day)}
                                                aria-label={`${day} ${monthNames[safetyBoard.month - 1]} ${safetyBoard.year}${report ? `, ${report.day_status}` : ", belum dilaporkan"}`}
                                                className={`flex min-h-11 flex-col items-center justify-center rounded border border-gray-200 text-xs hover:brightness-95 ${dayStatusClass(report)} ${selectedClass}`}
                                            >
                                                <span className="">{day}</span>
                                                {report &&
                                                    report.light_moderate_count +
                                                        report.severe_fatal_count >
                                                        0 && (
                                                        <span className="text-[9px]">
                                                            {formatNumber(
                                                                report.light_moderate_count +
                                                                    report.severe_fatal_count,
                                                            )}
                                                        </span>
                                                    )}
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="mt-4 rounded-md bg-gray-50 p-3 text-sm dark:bg-gray-700">
                                    <p className="font-medium text-gray-800 dark:text-white">
                                        Laporan tanggal {selectedDate}
                                    </p>
                                    {selectedReport ? (
                                        <p className="mt-1 text-gray-600 dark:text-gray-200">
                                            Ringan-sedang:{" "}
                                            {formatNumber(
                                                selectedReport.light_moderate_count,
                                            )}{" "}
                                            · Parah-meninggal:{" "}
                                            {formatNumber(
                                                selectedReport.severe_fatal_count,
                                            )}
                                        </p>
                                    ) : (
                                        <p className="mt-1 text-gray-500 dark:text-gray-300">
                                            Belum ada laporan untuk tanggal ini.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="rounded-lg bg-white p-5 shadow-md dark:bg-gray-800">
                            <h3 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white">
                                Rekap bulanan {safetyBoard.year}
                            </h3>
                            <div className="overflow-x-auto">
                                <table className="min-w-full text-sm">
                                    <thead className="text-xs uppercase text-gray-500 dark:text-gray-300">
                                        <tr>
                                            <th className="sticky left-0 z-10 min-w-40 bg-white px-3 py-3 text-left dark:bg-gray-800">
                                                Kategori
                                            </th>
                                            {safetyBoard.monthlySummary.map(
                                                (summary) => (
                                                    <th
                                                        key={summary.month}
                                                        className={`min-w-24 px-3 py-3 text-center ${summary.month === safetyBoard.month ? "bg-blue-50 text-blue-700 dark:bg-blue-900 dark:text-blue-200" : ""}`}
                                                    >
                                                        {
                                                            monthNames[
                                                                summary.month -
                                                                    1
                                                            ]
                                                        }
                                                    </th>
                                                ),
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr className="border-t dark:border-gray-700">
                                            <th className="sticky left-0 bg-white px-3 py-3 text-left font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-200">
                                                Ringan-sedang
                                            </th>
                                            {safetyBoard.monthlySummary.map(
                                                (summary) => (
                                                    <td
                                                        key={summary.month}
                                                        className={`px-3 py-3 text-center text-gray-700 dark:text-gray-200 ${summary.month === safetyBoard.month ? "bg-blue-50 dark:bg-blue-900" : ""}`}
                                                    >
                                                        {formatNumber(
                                                            summary.lightModerate,
                                                        )}
                                                    </td>
                                                ),
                                            )}
                                        </tr>
                                        <tr className="border-t dark:border-gray-700">
                                            <th className="sticky left-0 bg-white px-3 py-3 text-left font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-200">
                                                Parah-meninggal
                                            </th>
                                            {safetyBoard.monthlySummary.map(
                                                (summary) => (
                                                    <td
                                                        key={summary.month}
                                                        className={`px-3 py-3 text-center text-gray-700 dark:text-gray-200 ${summary.month === safetyBoard.month ? "bg-blue-50 dark:bg-blue-900" : ""}`}
                                                    >
                                                        {formatNumber(
                                                            summary.severeFatal,
                                                        )}
                                                    </td>
                                                ),
                                            )}
                                        </tr>
                                        <tr className="border-t font-semibold dark:border-gray-700">
                                            <th className="sticky left-0 bg-white px-3 py-3 text-left text-gray-800 dark:bg-gray-800 dark:text-white">
                                                Total
                                            </th>
                                            {safetyBoard.monthlySummary.map(
                                                (summary) => (
                                                    <td
                                                        key={summary.month}
                                                        className={`px-3 py-3 text-center text-gray-800 dark:text-white ${summary.month === safetyBoard.month ? "bg-blue-50 dark:bg-blue-900" : ""}`}
                                                    >
                                                        {formatNumber(
                                                            summary.lightModerate +
                                                                summary.severeFatal,
                                                        )}
                                                    </td>
                                                ),
                                            )}
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </section>
                )}
            </div>
        </DashboardLayout>
    );
}
