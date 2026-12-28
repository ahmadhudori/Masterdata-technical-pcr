import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { MACHINES, RPM_ROUTES, notifyError } from './rpmUtils';

export default function RpmFindModal({ open, onClose, activeSpecId, onSelectSpec }) {
    const [keyword, setKeyword] = useState('');
    const [status, setStatus] = useState('all');
    const [machine, setMachine] = useState('');
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!open) return;
        let cancelled = false;

        const timer = setTimeout(async () => {
            setLoading(true);
            try {
                const { data } = await axios.get(RPM_ROUTES.listSpecs, {
                    params: { q: keyword, status, machine, limit: 150 },
                });
                if (!cancelled && data?.ok) {
                    setRows(data.rows || []);
                }
            } catch (err) {
                if (!cancelled) {
                    notifyError('Gagal memuat daftar Die Tread', err.response?.data?.error || err.message);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }, 180);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [open, keyword, status, machine]);

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
            onClick={onClose}
        >
            <div
                className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
                    <div>
                        <h2 className="text-sm font-bold tracking-wide uppercase">
                            Pilih Die Tread &amp; Status Setting RPM
                        </h2>
                        <p className="text-xs text-slate-300">
                            Klik baris untuk membuka spec, atau klik badge mesin untuk langsung mengedit setting mesin tersebut.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md bg-slate-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-600"
                    >
                        Tutup (Esc)
                    </button>
                </div>

                {/* Filter Bar */}
                <div className="grid grid-cols-1 gap-2.5 border-b border-slate-200 bg-slate-50 px-5 py-3 md:grid-cols-12">
                    <div className="md:col-span-6">
                        <input
                            type="text"
                            value={keyword}
                            onChange={(e) => setKeyword(e.target.value)}
                            placeholder="Cari DIE NO., CODE NO., Compound, atau Spec No..."
                            autoFocus
                            className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                    </div>
                    <div className="md:col-span-3">
                        <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                        >
                            <option value="all">Semua Status RPM</option>
                            <option value="menunggu_rpm">Menunggu RPM</option>
                            <option value="lengkap">Lengkap (+RPM)</option>
                        </select>
                    </div>
                    <div className="md:col-span-3">
                        <select
                            value={machine}
                            onChange={(e) => setMachine(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                        >
                            <option value="">Semua Mesin</option>
                            {MACHINES.map((m) => (
                                <option key={m} value={m}>
                                    Mesin {m}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Table */}
                <div className="flex-1 overflow-auto p-4">
                    <table className="w-full border-collapse border border-slate-300 text-xs">
                        <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                            <tr>
                                <th className="border border-slate-300 px-2.5 py-2 text-left font-bold">DIE NO.</th>
                                <th className="border border-slate-300 px-2.5 py-2 text-left font-bold">CODE NO.</th>
                                <th className="border border-slate-300 px-2.5 py-2 text-center font-bold">TIPE / PREF.</th>
                                <th className="border border-slate-300 px-2.5 py-2 text-right font-bold">TOTAL W / WT</th>
                                <th className="border border-slate-300 px-2.5 py-2 text-center font-bold">STATUS</th>
                                <th className="border border-slate-300 px-2.5 py-2 text-left font-bold">MESIN TERSETTING</th>
                                <th className="border border-slate-300 px-2.5 py-2 text-center font-bold">AKSI</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={7} className="border border-slate-300 py-10 text-center text-slate-500">
                                        Memuat data Die Tread...
                                    </td>
                                </tr>
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="border border-slate-300 py-10 text-center text-slate-500">
                                        Tidak ada data Die Tread yang cocok dengan filter.
                                    </td>
                                </tr>
                            ) : (
                                rows.map((row) => {
                                    const isActive = Number(row.id) === Number(activeSpecId);
                                    return (
                                        <tr
                                            key={row.id}
                                            className={`transition-colors hover:bg-blue-50/70 ${isActive ? 'bg-blue-50' : 'bg-white'}`}
                                        >
                                            <td className="border border-slate-300 px-2.5 py-1.5 font-bold text-slate-900">
                                                {row.die_no}
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-blue-800">
                                                {row.code_no}
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5 text-center text-[11px]">
                                                <div className="font-semibold uppercase text-slate-700">{row.tread_type}</div>
                                                <div className="text-slate-500">{row.preformer}</div>
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono text-[11px]">
                                                <div>{Number(row.total_width_mm).toFixed(1)} mm</div>
                                                <div className="text-slate-500">{Number(row.total_weight_kg).toFixed(2)} Kg</div>
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5 text-center">
                                                <span
                                                    className={`inline-block rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                                        row.rpm_status === 'lengkap'
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : 'bg-amber-100 text-amber-800'
                                                    }`}
                                                >
                                                    {row.rpm_status_label}
                                                </span>
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5">
                                                {row.rpm_machines?.length > 0 ? (
                                                    <div className="flex flex-wrap gap-1">
                                                        {row.rpm_machines.map((m) => (
                                                            <button
                                                                key={m.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    onSelectSpec(row.id, m.machine);
                                                                    onClose();
                                                                }}
                                                                title={`Edit RPM ${m.machine} (Update: ${m.updated_at_str})`}
                                                                className="rounded border border-blue-300 bg-blue-50 px-1.5 py-0.5 text-[10.5px] font-bold text-blue-800 hover:bg-blue-600 hover:text-white"
                                                            >
                                                                {m.machine}
                                                            </button>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <span className="text-[11px] italic text-slate-400">Belum ada mesin</span>
                                                )}
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5 text-center">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        onSelectSpec(row.id, null);
                                                        onClose();
                                                    }}
                                                    className="rounded bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                                                >
                                                    Pilih
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Footer Info */}
                <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-xs text-slate-600">
                    <span>Menampilkan {rows.length} data Die Tread</span>
                    <span>Status otomatis diperbarui setiap kali setting RPM disimpan</span>
                </div>
            </div>
        </div>
    );
}