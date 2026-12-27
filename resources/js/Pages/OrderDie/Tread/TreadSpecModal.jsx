import { useEffect, useRef, useState } from "react";
import { treadTypeLabel } from "./treadUtils";

// ============================================================================
// KOMPONEN: TreadSpecModal
// ============================================================================
// Modal pencarian & pengelolaan data spesifikasi Tread di database
// (mendukung filter Simetris/Asimetris, muat edit, salin referensi, dan hapus).

export default function TreadSpecModal({
    open,
    onClose,
    onStartFresh,
    onLoad,
    onDelete,
}) {
    const [keyword, setKeyword] = useState("");
    const [filterType, setFilterType] = useState("");
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const searchInputRef = useRef(null);
    const debounceRef = useRef(null);
    const abortCtrlRef = useRef(null);

    const fetchList = async (kw = keyword, tp = filterType) => {
        if (abortCtrlRef.current) abortCtrlRef.current.abort();
        abortCtrlRef.current = new AbortController();

        setLoading(true);
        setError("");
        try {
            const { data } = await window.axios.get(
                route("order-die-tread.specs.index"),
                {
                    params: { keyword: kw.trim(), type: tp },
                    signal: abortCtrlRef.current.signal,
                },
            );
            setItems(data.items || []);
        } catch (err) {
            if (err.code === "ERR_CANCELED" || err.name === "CanceledError")
                return;
            setError(
                err?.response?.data?.message ||
                    err.message ||
                    "Gagal memuat data database Tread.",
            );
            setItems([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!open) return;

        fetchList(keyword, filterType);
        const focusTimer = setTimeout(
            () => searchInputRef.current?.focus(),
            40,
        );

        return () => {
            clearTimeout(focusTimer);
            clearTimeout(debounceRef.current);
            if (abortCtrlRef.current) abortCtrlRef.current.abort();
        };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [open, onClose]);

    if (!open) return null;

    const handleKeywordChange = (val) => {
        setKeyword(val);
        clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => fetchList(val, filterType), 250);
    };

    const handleFilterChange = (val) => {
        setFilterType(val);
        fetchList(keyword, val);
    };

    const handleDeleteClick = async (item) => {
        const label = `${item.die_no || "#" + item.id} (${item.code_no || "-"})`;
        const deleted = await onDelete(item.id, label);
        if (deleted) fetchList(keyword, filterType);
    };

    const renderTableBody = () => {
        if (loading) {
            return (
                <tr>
                    <td
                        colSpan={10}
                        className="border border-slate-300 dark:border-gray-700 py-6 text-center text-slate-500"
                    >
                        Memuat data dari database...
                    </td>
                </tr>
            );
        }

        if (error) {
            return (
                <tr>
                    <td
                        colSpan={10}
                        className="border border-slate-300 dark:border-gray-700 py-6 text-center text-red-600 font-medium"
                    >
                        {error}
                    </td>
                </tr>
            );
        }

        if (items.length === 0) {
            return (
                <tr>
                    <td
                        colSpan={10}
                        className="border border-slate-300 dark:border-gray-700 py-6 text-center text-slate-500"
                    >
                        Belum ada data yang cocok di database.
                    </td>
                </tr>
            );
        }

        return items.map((item) => {
            const isAsym = item.tread_type === "asymmetric";
            const typeBadgeCls = isAsym
                ? "bg-blue-100 text-blue-700 border border-blue-300"
                : "bg-slate-900 text-white";

            return (
                <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-gray-700/40"
                >
                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 font-bold whitespace-nowrap">
                        {item.die_no || "-"}
                    </td>
                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 font-semibold whitespace-nowrap">
                        {item.code_no || "-"}
                    </td>
                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 text-center">
                        <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10.5px] font-bold ${typeBadgeCls}`}
                        >
                            {treadTypeLabel(item.tread_type)}
                        </span>
                    </td>
                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 text-center whitespace-nowrap">
                        &Oslash; {item.cap_extruder || "200"}
                    </td>
                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 text-center">
                        {item.comp_count ?? 0}
                    </td>
                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 text-right">
                        {Number(item.total_width_mm || 0).toFixed(1)}
                    </td>
                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 text-right">
                        {Number(item.total_area_cm2 || 0).toFixed(3)}
                    </td>
                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 text-right">
                        {Number(item.total_weight_kg || 0).toFixed(3)}
                    </td>
                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 whitespace-nowrap">
                        {item.updated_at_str || "-"}
                    </td>
                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 text-center whitespace-nowrap space-x-1">
                        <button
                            type="button"
                            onClick={() => onLoad(item.id, false)}
                            title="Muat data spesifikasi ini"
                            className="px-2 py-0.5 text-[11px] font-semibold rounded bg-blue-600 hover:bg-blue-700 text-white"
                        >
                            Muat
                        </button>
                        <button
                            type="button"
                            onClick={() => onLoad(item.id, true)}
                            title="Salin sebagai referensi baru (DIE NO. & CODE NO. dikosongkan)"
                            className="px-2 py-0.5 text-[11px] font-semibold rounded bg-amber-600 hover:bg-amber-700 text-white"
                        >
                            Referensi
                        </button>
                        <button
                            type="button"
                            onClick={() => handleDeleteClick(item)}
                            className="px-2 py-0.5 text-[11px] font-semibold rounded bg-red-600 hover:bg-red-700 text-white"
                        >
                            Hapus
                        </button>
                    </td>
                </tr>
            );
        });
    };

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 print:hidden"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="w-full max-w-5xl max-h-[86vh] bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-600 rounded-lg flex flex-col overflow-hidden shadow-2xl">
                {/* Header Modal */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 dark:bg-gray-900 border-b border-slate-300 dark:border-gray-700">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-gray-100">
                        Find Data Tread (Database)
                    </h3>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={onStartFresh}
                            className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white transition"
                        >
                            + Spec Baru
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-400 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-slate-100 dark:hover:bg-gray-600 text-slate-800 dark:text-gray-100 transition"
                        >
                            Tutup
                        </button>
                    </div>
                </div>

                {/* Bar Pencarian & Filter */}
                <div className="flex flex-wrap gap-2 px-3.5 py-2.5 border-b border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800">
                    <input
                        ref={searchInputRef}
                        type="text"
                        value={keyword}
                        onChange={(e) => handleKeywordChange(e.target.value)}
                        placeholder="Cari DIE NO., CODE NO., Marking, atau kode COMPD..."
                        className="flex-1 min-w-[220px] h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                    <select
                        value={filterType}
                        onChange={(e) => handleFilterChange(e.target.value)}
                        className="w-40 h-8 py-0 pl-2 pr-7 text-xs leading-tight rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100"
                    >
                        <option value="">Semua Tipe</option>
                        <option value="symmetric">Simetris</option>
                        <option value="asymmetric">Asimetris</option>
                    </select>
                    <button
                        type="button"
                        onClick={() => fetchList(keyword, filterType)}
                        className="px-3 h-8 text-xs font-semibold rounded bg-blue-600 hover:bg-blue-700 text-white transition"
                    >
                        Cari
                    </button>
                </div>

                {/* Tabel Hasil */}
                <div className="p-3 overflow-y-auto flex-1">
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-xs">
                            <thead>
                                <tr className="bg-slate-50 dark:bg-gray-900 text-slate-700 dark:text-gray-300">
                                    <th className="border border-slate-300 dark:border-gray-700 px-2 py-1.5 text-left w-[115px]">
                                        DIE NO.
                                    </th>
                                    <th className="border border-slate-300 dark:border-gray-700 px-2 py-1.5 text-left w-[105px]">
                                        CODE NO.
                                    </th>
                                    <th className="border border-slate-300 dark:border-gray-700 px-2 py-1.5 text-center w-[85px]">
                                        Tipe
                                    </th>
                                    <th className="border border-slate-300 dark:border-gray-700 px-2 py-1.5 text-center w-[65px]">
                                        Ext.
                                    </th>
                                    <th className="border border-slate-300 dark:border-gray-700 px-2 py-1.5 text-center w-[50px]">
                                        Comp
                                    </th>
                                    <th className="border border-slate-300 dark:border-gray-700 px-2 py-1.5 text-right w-[70px]">
                                        Width
                                    </th>
                                    <th className="border border-slate-300 dark:border-gray-700 px-2 py-1.5 text-right w-[75px]">
                                        Area
                                    </th>
                                    <th className="border border-slate-300 dark:border-gray-700 px-2 py-1.5 text-right w-[75px]">
                                        Weight
                                    </th>
                                    <th className="border border-slate-300 dark:border-gray-700 px-2 py-1.5 text-left w-[130px]">
                                        Update
                                    </th>
                                    <th className="border border-slate-300 dark:border-gray-700 px-2 py-1.5 text-center w-[175px]">
                                        Aksi
                                    </th>
                                </tr>
                            </thead>
                            <tbody>{renderTableBody()}</tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}