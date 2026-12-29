import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import axios from 'axios';
import Swal from 'sweetalert2';
import DashboardLayout from '@/Layouts/DashboardLayout';
import ExtrudingSpecSheet from './ExtrudingSpecSheet';
import RpmFindModal from './RpmFindModal';
import {
    MACHINES,
    RPM_ROUTES,
    STD_ROW_KEYS,
    TYPE_COMPOUND_OPTIONS,
    calcTol3PctGr,
    isDte3Machine,
    notifyError,
    notifySuccess,
} from './rpmUtils';
import './rpmSheet.css';

export default function Index({
    machines = MACHINES,
    typeCompoundOptions = TYPE_COMPOUND_OPTIONS,
    initialSpecs = [],
    initialSpecId = null,
    initialMachine = null,
}) {
    const [specList, setSpecList] = useState(initialSpecs);
    const [activeSpecId, setActiveSpecId] = useState(initialSpecId);
    const [specMeta, setSpecMeta] = useState(null);
    const [rpm, setRpm] = useState(null);
    const [viewModel, setViewModel] = useState(null);

    const [hasSavedForMachine, setHasSavedForMachine] = useState(false);
    const [activeRpmId, setActiveRpmId] = useState(null);
    const [activeUpdatedAt, setActiveUpdatedAt] = useState('');
    const [hasAnyRpm, setHasAnyRpm] = useState(false);
    const [savedMachines, setSavedMachines] = useState([]);

    const [loadingSpec, setLoadingSpec] = useState(false);
    const [saving, setSaving] = useState(false);
    const [syncingSvg, setSyncingSvg] = useState(false);
    const [findModalOpen, setFindModalOpen] = useState(false);

    const svgTimerRef = useRef(null);
    const lastSvgKeysRef = useRef({ code: '', marking: '' });

    /** Refresh ringkasan dropdown spec di topbar */
    const refreshSpecList = useCallback(async () => {
        try {
            const { data } = await axios.get(RPM_ROUTES.listSpecs, { params: { limit: 100 } });
            if (data?.ok) {
                setSpecList(data.rows || []);
            }
        } catch {
            // Abaikan error minor background refresh
        }
    }, []);

    /** Memuat data Die Tread + setting RPM untuk mesin tertentu */
    const loadSpec = useCallback(async (specId, targetMachine = null) => {
        if (!specId) return;
        setLoadingSpec(true);
        try {
            const params = targetMachine ? { machine: targetMachine } : {};
            const { data } = await axios.get(RPM_ROUTES.showSpec(specId), { params });
            if (!data?.ok) {
                notifyError('Gagal memuat data', data?.error || 'Data tidak ditemukan.');
                return;
            }

            setActiveSpecId(data.spec_id);
            setSpecMeta(data.spec_meta);
            setRpm(data.rpm);
            setViewModel(data.view_model);
            setHasSavedForMachine(Boolean(data.has_saved_rpm_for_machine));
            setActiveRpmId(data.active_rpm_id || null);
            setActiveUpdatedAt(data.active_updated_at || '');
            setHasAnyRpm(Boolean(data.has_any_rpm));
            setSavedMachines(data.saved_machines || []);

            lastSvgKeysRef.current = {
                code: data.rpm?.code_no_tread || '',
                marking: data.rpm?.marking_code_override || '',
            };
        } catch (err) {
            notifyError('Gagal memuat Die Tread', err.response?.data?.error || err.message);
        } finally {
            setLoadingSpec(false);
        }
    }, []);

    useEffect(() => {
        if (initialSpecId) {
            loadSpec(initialSpecId, initialMachine);
        }
    }, [initialSpecId, initialMachine, loadSpec]);

    /** Tutup modal dengan tombol Esc */
    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setFindModalOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    /** Regenerasi SVG Barcode & Marking saat code_no_tread / marking_code_override berubah */
    const scheduleSvgSync = useCallback((nextSpecId, nextRpm) => {
        const nextCode = nextRpm.code_no_tread || '';
        const nextMark = nextRpm.marking_code_override || '';
        if (
            nextCode === lastSvgKeysRef.current.code &&
            nextMark === lastSvgKeysRef.current.marking
        ) {
            return;
        }

        clearTimeout(svgTimerRef.current);
        svgTimerRef.current = setTimeout(async () => {
            setSyncingSvg(true);
            try {
                const { data } = await axios.post(RPM_ROUTES.livePreview, {
                    spec_id: nextSpecId,
                    rpm: nextRpm,
                });
                if (data?.ok && data.view_model) {
                    setViewModel(data.view_model);
                    lastSvgKeysRef.current = { code: nextCode, marking: nextMark };
                }
            } catch {
                // Jangan ganggu pengetikan user bila koneksi tersendat
            } finally {
                setSyncingSvg(false);
            }
        }, 280);
    }, []);

    const updateField = (key, value) => {
        setRpm((prev) => {
            if (!prev) return prev;
            const next = { ...prev, [key]: value };
            if (key === 'code_no_tread' || key === 'marking_code_override') {
                scheduleSvgSync(activeSpecId, next);
            }
            return next;
        });
    };

    const updateStdRow = (rowKey, colKey, value) => {
        setRpm((prev) => {
            if (!prev) return prev;
            return {
                ...prev,
                std_rows: {
                    ...prev.std_rows,
                    [rowKey]: {
                        ...(prev.std_rows?.[rowKey] || {}),
                        [colKey]: value,
                    },
                },
            };
        });
    };

    const updateDte3Group = (groupKey, fieldKey, value) => {
        setRpm((prev) => {
            if (!prev) return prev;
            return {
                ...prev,
                [groupKey]: {
                    ...(prev[groupKey] || {}),
                    [fieldKey]: value,
                },
            };
        });
    };

    /** Saat ganti mesin, otomatis muat setting terakhir mesin tersebut dari DB */
    const handleMachineChange = (nextMachine) => {
        if (!activeSpecId || !nextMachine) return;
        loadSpec(activeSpecId, nextMachine);
    };

    /** Tombol hitung cepat toleransi 3% untuk RS1 / RS2 */
    const handleCalcTol3Pct = (srcKey, dstKey) => {
        if (!rpm) return;
        const tol = calcTol3PctGr(rpm[srcKey]);
        if (tol === null) {
            notifyError('Isi nilai Running Scale (Kg) dulu untuk hitung toleransi 3%.');
            return;
        }
        updateField(dstKey, String(tol));
    };

    /** Simpan / perbarui RPM dengan konfirmasi SweetAlert2 */
    const handleSave = async () => {
        if (!activeSpecId || !rpm) return;

        if (hasSavedForMachine) {
            const confirmRes = await Swal.fire({
                icon: 'question',
                title: `Perbarui Setting ${rpm.machine}?`,
                html: `DIE NO. <b>${specMeta?.die_no || '-'}</b> sudah memiliki setting RPM untuk mesin <b>${rpm.machine}</b>.<br/>Data lama pada mesin ini akan diperbarui.`,
                showCancelButton: true,
                confirmButtonText: 'Ya, Perbarui',
                cancelButtonText: 'Batal',
                confirmButtonColor: '#15803d',
            });
            if (!confirmRes.isConfirmed) return;
        }

        setSaving(true);
        try {
            const { data } = await axios.post(RPM_ROUTES.save, {
                spec_id: activeSpecId,
                rpm,
            });
            if (!data?.ok) {
                notifyError('Gagal menyimpan RPM', data?.error || '');
                return;
            }

            setRpm(data.rpm);
            setViewModel(data.view_model);
            setHasSavedForMachine(true);
            setActiveRpmId(data.saved?.id || null);
            setActiveUpdatedAt(data.saved?.updated_at_str || '');
            setHasAnyRpm(true);
            setSavedMachines(data.saved_machines || []);
            lastSvgKeysRef.current = {
                code: data.rpm?.code_no_tread || '',
                marking: data.rpm?.marking_code_override || '',
            };

            notifySuccess(
                `RPM ${data.saved?.machine} berhasil ${data.saved?.action === 'updated' ? 'diperbarui' : 'disimpan'}`,
                `Update: ${data.saved?.updated_at_str}`
            );
            refreshSpecList();
        } catch (err) {
            notifyError('Gagal menyimpan RPM', err.response?.data?.error || err.message);
        } finally {
            setSaving(false);
        }
    };

    /** Hapus setting RPM pada mesin aktif */
    const handleDeleteMachineRpm = async () => {
        if (!activeRpmId || !rpm) return;

        const confirmRes = await Swal.fire({
            icon: 'warning',
            title: `Hapus Setting ${rpm.machine}?`,
            html: `Setting RPM mesin <b>${rpm.machine}</b> untuk DIE NO. <b>${specMeta?.die_no || '-'}</b> akan dihapus permanen.`,
            showCancelButton: true,
            confirmButtonText: 'Ya, Hapus',
            cancelButtonText: 'Batal',
            confirmButtonColor: '#dc2626',
        });
        if (!confirmRes.isConfirmed) return;

        try {
            const { data } = await axios.delete(RPM_ROUTES.destroy(activeRpmId));
            if (data?.ok) {
                notifySuccess(`Setting RPM ${rpm.machine} dihapus`);
                await loadSpec(activeSpecId, rpm.machine);
                refreshSpecList();
            }
        } catch (err) {
            notifyError('Gagal menghapus setting RPM', err.response?.data?.error || err.message);
        }
    };

    /** Sinkronkan SVG terakhir (jika masih tertunda) sebelum cetak A4 */
    const handlePrint = async () => {
        if (!activeSpecId || !rpm) return;
        clearTimeout(svgTimerRef.current);

        if (
            (rpm.code_no_tread || '') !== lastSvgKeysRef.current.code ||
            (rpm.marking_code_override || '') !== lastSvgKeysRef.current.marking
        ) {
            try {
                const { data } = await axios.post(RPM_ROUTES.livePreview, {
                    spec_id: activeSpecId,
                    rpm,
                });
                if (data?.ok && data.view_model) {
                    setViewModel(data.view_model);
                    lastSvgKeysRef.current = {
                        code: rpm.code_no_tread || '',
                        marking: rpm.marking_code_override || '',
                    };
                }
            } catch {
                // Tetap lanjut cetak dengan state saat ini
            }
        }

        setTimeout(() => window.print(), 120);
    };

    const isDte3 = rpm ? isDte3Machine(rpm.machine) : false;

    return (
        <DashboardLayout>
            <Head title={`RPM & RS Tread${specMeta?.code_no ? ` — ${specMeta.code_no}` : ''}`} />

            <div className="-m-2 flex h-[calc(100%+1rem)] flex-col overflow-hidden bg-slate-100 text-slate-900 print:m-0 print:block print:h-auto print:overflow-visible print:bg-white">
                {/* ACTION TOPBAR — TERKUNCI RAPAT DI ATAS */}
                <div className="z-30 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-700 bg-slate-900 px-4 py-2.5 text-white shadow print:hidden">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="text-sm font-bold tracking-wide">
                            RPM &amp; RS TREAD EXTRUDING SPEC
                        </h1>

                        <select
                            value={activeSpecId || ''}
                            onChange={(e) => loadSpec(Number(e.target.value), null)}
                            className="min-w-[260px] rounded-md border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs text-white focus:border-blue-400 focus:outline-none"
                        >
                            {specList.length === 0 ? (
                                <option value="">— Belum ada data Die Tread —</option>
                            ) : (
                                specList.map((sp) => (
                                    <option key={sp.id} value={sp.id}>
                                        {sp.code_no} | Die: {sp.die_no} ({sp.rpm_status_label})
                                    </option>
                                ))
                            )}
                        </select>

                        <button
                            type="button"
                            onClick={() => setFindModalOpen(true)}
                            className="rounded-md border border-slate-600 bg-slate-700 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-600"
                        >
                            Cari / Filter Die Tread
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href={RPM_ROUTES.treadIndex}
                            className="rounded-md bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-600"
                        >
                            &larr; Die Tread
                        </Link>

                        {rpm && hasSavedForMachine && (
                            <button
                                type="button"
                                onClick={handleDeleteMachineRpm}
                                className="rounded-md bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                            >
                                Hapus {rpm.machine}
                            </button>
                        )}

                        {rpm && (
                            <>
                                <button
                                    type="button"
                                    disabled={saving || loadingSpec}
                                    onClick={handleSave}
                                    className="rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                                >
                                    {saving
                                        ? 'Menyimpan...'
                                        : hasSavedForMachine
                                            ? `Update RPM (${rpm.machine})`
                                            : `Simpan RPM (${rpm.machine})`}
                                </button>
                                <button
                                    type="button"
                                    disabled={loadingSpec}
                                    onClick={handlePrint}
                                    className="rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                                >
                                    Cetak A4 (1:1 mm)
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* AREA SCROLL KHUSUS KONTEN (FORM + PREVIEW A4) */}
                <div className="flex-1 overflow-y-auto print:overflow-visible">
                    {/* EMPTY STATE */}
                    {!activeSpecId && !loadingSpec ? (
                        <div className="mx-auto my-12 max-w-lg rounded-xl border border-slate-300 bg-white p-7 text-center shadow-sm print:hidden">
                            <h2 className="text-base font-bold text-slate-800">Belum Ada Data Die Tread</h2>
                            <p className="mt-2 text-xs leading-relaxed text-slate-600">
                                Simpan minimal satu spesifikasi kontur di modul <strong>Die Tread</strong> terlebih dahulu,
                                lalu kembali ke sini untuk melengkapi setting RPM &amp; Running Scale.
                            </p>
                            <Link
                                href={RPM_ROUTES.treadIndex}
                                className="mt-4 inline-block rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                            >
                                Buka Modul Die Tread
                            </Link>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 items-start gap-4 p-4 xl:grid-cols-[minmax(440px,520px)_1fr] print:block print:p-0">
                            {/* PANEL KIRI: AUTO-PULL SUMMARY + FORM RPM */}
                            <section className="space-y-3 rounded-xl border border-slate-300 bg-white p-3.5 shadow-sm print:hidden">
                                {loadingSpec || !rpm || !viewModel ? (
                                    <div className="py-16 text-center text-xs text-slate-500">
                                        Memuat data spesifikasi Tread &amp; RPM...
                                    </div>
                                ) : (
                                    <>
                                        {/* RINGKASAN DIE TREAD (AUTO-PULL) */}
                                        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                                            <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-1.5">
                                                <span className="text-xs font-bold tracking-wide text-blue-900 uppercase">
                                                    Data Die Tread (Auto-Pull)
                                                </span>
                                                <span
                                                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                                                        hasAnyRpm
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : 'bg-amber-100 text-amber-800'
                                                    }`}
                                                >
                                                    {hasAnyRpm ? 'Lengkap (+RPM)' : 'Menunggu RPM'}
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-3 gap-1.5 text-xs">
                                                <div className="rounded border border-slate-200 bg-white px-2 py-1">
                                                    <span className="block text-[10px] text-slate-500">Die No.</span>
                                                    <strong className="text-slate-900">{specMeta?.die_no || '-'}</strong>
                                                </div>
                                                <div className="rounded border border-slate-200 bg-white px-2 py-1">
                                                    <span className="block text-[10px] text-slate-500">Preformer</span>
                                                    <strong className="text-slate-900">{viewModel.preformer}</strong>
                                                </div>
                                                <div className="rounded border border-slate-200 bg-white px-2 py-1">
                                                    <span className="block text-[10px] text-slate-500">Crown / Total W</span>
                                                    <strong className="text-slate-900">
                                                        {viewModel.crown_width_str} / {viewModel.total_width_str} mm
                                                    </strong>
                                                </div>
                                                <div className="rounded border border-slate-200 bg-white px-2 py-1">
                                                    <span className="block text-[10px] text-slate-500">Length</span>
                                                    <strong className="text-slate-900">{viewModel.length_str} mm</strong>
                                                </div>
                                                <div className="rounded border border-slate-200 bg-white px-2 py-1">
                                                    <span className="block text-[10px] text-slate-500">Tread Weight</span>
                                                    <strong className="text-slate-900">{viewModel.weight_str} Kg</strong>
                                                </div>
                                                <div className="rounded border border-slate-200 bg-white px-2 py-1">
                                                    <span className="block text-[10px] text-slate-500">Total Area</span>
                                                    <strong className="text-slate-900">{viewModel.total_area_str} cm²</strong>
                                                </div>
                                            </div>

                                            {/* PILIHAN CEPAT MESIN (MULTI-MESIN PER DIE NO.) */}
                                            <div className="mt-2.5 flex flex-wrap items-center gap-1 border-t border-slate-200 pt-2">
                                                <span className="mr-1 text-[10.5px] font-semibold text-slate-600">
                                                    Mesin:
                                                </span>
                                                {machines.map((m) => {
                                                    const isSaved = savedMachines.some((sm) => sm.machine === m);
                                                    const isCurrent = rpm.machine === m;
                                                    return (
                                                        <button
                                                            key={m}
                                                            type="button"
                                                            onClick={() => handleMachineChange(m)}
                                                            className={`rounded px-2 py-0.5 text-[10.5px] font-bold transition ${
                                                                isCurrent
                                                                    ? 'bg-blue-700 text-white shadow-sm'
                                                                    : isSaved
                                                                        ? 'border border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                                                        : 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                                                            }`}
                                                        >
                                                            {m}
                                                            {isSaved ? ' ✓' : ''}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* 1. MESIN & HEADER CETAK */}
                                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                                            <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-1.5">
                                                <span className="text-xs font-bold tracking-wide text-blue-900 uppercase">
                                                    1. Mesin &amp; Header Cetak
                                                </span>
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                                        hasSavedForMachine
                                                            ? 'bg-blue-100 text-blue-800'
                                                            : 'bg-slate-100 text-slate-700'
                                                    }`}
                                                >
                                                    {hasSavedForMachine
                                                        ? `Edit Terakhir (${activeUpdatedAt})`
                                                        : `Setting Baru (${isDte3 ? 'DTE 3' : 'Standar'})`}
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2 text-xs">
                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        MESIN
                                                    </label>
                                                    <select
                                                        value={rpm.machine}
                                                        onChange={(e) => handleMachineChange(e.target.value)}
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                                                    >
                                                        {machines.map((m) => (
                                                            <option key={m} value={m}>
                                                                {m} {m === 'DTE3' ? '(Layout Khusus DTE 3)' : '(Layout Standar)'}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        CODE NO. TREAD (Barcode)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={rpm.code_no_tread}
                                                        onChange={(e) => updateField('code_no_tread', e.target.value)}
                                                        placeholder="Misal: TB367"
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        Prefix Die No. (opsional)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={rpm.die_no_prefix}
                                                        onChange={(e) => updateField('die_no_prefix', e.target.value)}
                                                        placeholder="Misal: (D)"
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        TYPE COMPOUND
                                                    </label>
                                                    <input
                                                        type="text"
                                                        list="rpmTypeCompList"
                                                        value={rpm.type_compound}
                                                        onChange={(e) => updateField('type_compound', e.target.value)}
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                                                    />
                                                    <datalist id="rpmTypeCompList">
                                                        {typeCompoundOptions.map((opt) => (
                                                            <option key={opt} value={opt} />
                                                        ))}
                                                    </datalist>
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        Override Kode Besar Marking (kosong = ikut data Kontur)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={rpm.marking_code_override}
                                                        onChange={(e) => updateField('marking_code_override', e.target.value)}
                                                        placeholder="Contoh: B367 G atau B892 AE"
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* 2. CAMERA, RUNNING SCALE & PARAMETER */}
                                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                                            <div className="mb-2 border-b border-slate-200 pb-1.5 text-xs font-bold tracking-wide text-blue-900 uppercase">
                                                2. Camera, Running Scale &amp; Parameter
                                            </div>

                                            <div className="grid grid-cols-2 gap-2 text-xs">
                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        CAMERA 1 (mm) &amp; ± Tol
                                                    </label>
                                                    <div className="grid grid-cols-[1fr_70px] gap-1">
                                                        <input
                                                            type="text"
                                                            value={rpm.camera1_val}
                                                            onChange={(e) => updateField('camera1_val', e.target.value)}
                                                            placeholder="Nilai"
                                                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={rpm.camera1_tol}
                                                            onChange={(e) => updateField('camera1_tol', e.target.value)}
                                                            placeholder="± Tol"
                                                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        CAMERA 2 (mm) &amp; ± Tol
                                                    </label>
                                                    <div className="grid grid-cols-[1fr_70px] gap-1">
                                                        <input
                                                            type="text"
                                                            value={rpm.camera2_val}
                                                            onChange={(e) => updateField('camera2_val', e.target.value)}
                                                            placeholder="Nilai"
                                                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={rpm.camera2_tol}
                                                            onChange={(e) => updateField('camera2_tol', e.target.value)}
                                                            placeholder="± Tol"
                                                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="mb-0.5 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                                                        <span>RUNNING SCALE 1 (Kg) &amp; ± gr</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCalcTol3Pct('rs1_val', 'rs1_tol')}
                                                            className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 hover:bg-slate-300"
                                                        >
                                                            3%
                                                        </button>
                                                    </label>
                                                    <div className="grid grid-cols-[1fr_70px] gap-1">
                                                        <input
                                                            type="text"
                                                            value={rpm.rs1_val}
                                                            onChange={(e) => updateField('rs1_val', e.target.value)}
                                                            placeholder="Misal: 2.16"
                                                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={rpm.rs1_tol}
                                                            onChange={(e) => updateField('rs1_tol', e.target.value)}
                                                            placeholder="± gr"
                                                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="mb-0.5 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                                                        <span>RUNNING SCALE 2 (Kg) &amp; ± gr</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCalcTol3Pct('rs2_val', 'rs2_tol')}
                                                            className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 hover:bg-slate-300"
                                                        >
                                                            3%
                                                        </button>
                                                    </label>
                                                    <div className="grid grid-cols-[1fr_70px] gap-1">
                                                        <input
                                                            type="text"
                                                            value={rpm.rs2_val}
                                                            onChange={(e) => updateField('rs2_val', e.target.value)}
                                                            placeholder="Misal: 2.28"
                                                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={rpm.rs2_tol}
                                                            onChange={(e) => updateField('rs2_tol', e.target.value)}
                                                            placeholder="± gr"
                                                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        Tol. Crown Width (± mm)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={rpm.crown_width_tol}
                                                        onChange={(e) => updateField('crown_width_tol', e.target.value)}
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        Tol. Total Width (± mm)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={rpm.total_width_tol}
                                                        onChange={(e) => updateField('total_width_tol', e.target.value)}
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                                    />
                                                </div>
                                            </div>

                                            {/* Parameter Khusus Standar vs DTE 3 */}
                                            {!isDte3 ? (
                                                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-xs">
                                                    <div>
                                                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                            UNDER/S WIDTH &amp; ± Tol (mm)
                                                        </label>
                                                        <div className="grid grid-cols-[1fr_70px] gap-1">
                                                            <input
                                                                type="text"
                                                                value={rpm.unders_width_val}
                                                                onChange={(e) => updateField('unders_width_val', e.target.value)}
                                                                placeholder="(kosong)"
                                                                className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                            />
                                                            <input
                                                                type="text"
                                                                value={rpm.unders_width_tol}
                                                                onChange={(e) => updateField('unders_width_tol', e.target.value)}
                                                                className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                            />
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                            UNDER/S GAUGE &amp; ± Tol (mm)
                                                        </label>
                                                        <div className="grid grid-cols-[1fr_70px] gap-1">
                                                            <input
                                                                type="text"
                                                                value={rpm.unders_gauge_val}
                                                                onChange={(e) => updateField('unders_gauge_val', e.target.value)}
                                                                placeholder="(kosong)"
                                                                className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                            />
                                                            <input
                                                                type="text"
                                                                value={rpm.unders_gauge_tol}
                                                                onChange={(e) => updateField('unders_gauge_tol', e.target.value)}
                                                                className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                            />
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                            Tol. LENGTH Standar (± mm)
                                                        </label>
                                                        <input
                                                            type="text"
                                                            value={rpm.length_tol_std}
                                                            onChange={(e) => updateField('length_tol_std', e.target.value)}
                                                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                            SET. COUNTER &amp; Unit
                                                        </label>
                                                        <div className="grid grid-cols-[1fr_70px] gap-1">
                                                            <input
                                                                type="text"
                                                                value={rpm.set_counter_val}
                                                                onChange={(e) => updateField('set_counter_val', e.target.value)}
                                                                className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                            />
                                                            <input
                                                                type="text"
                                                                value={rpm.set_counter_unit}
                                                                onChange={(e) => updateField('set_counter_unit', e.target.value)}
                                                                className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-xs">
                                                    <div>
                                                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                            Tol. TREAD LENGTH (± mm)
                                                        </label>
                                                        <input
                                                            type="text"
                                                            value={rpm.length_tol_dte3}
                                                            onChange={(e) => updateField('length_tol_dte3', e.target.value)}
                                                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                            Tol. TREAD WEIGHT (± gr)
                                                        </label>
                                                        <input
                                                            type="text"
                                                            value={rpm.weight_tol_gr}
                                                            onChange={(e) => updateField('weight_tol_gr', e.target.value)}
                                                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                            CEMENT SHOULDER &amp; SET
                                                        </label>
                                                        <div className="grid grid-cols-[1fr_70px] gap-1">
                                                            <input
                                                                type="text"
                                                                value={rpm.cement_shoulder_code}
                                                                onChange={(e) => updateField('cement_shoulder_code', e.target.value)}
                                                                className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                            />
                                                            <select
                                                                value={rpm.cement_shoulder_set}
                                                                onChange={(e) => updateField('cement_shoulder_set', e.target.value)}
                                                                className="rounded border border-slate-300 px-1.5 py-1 text-xs"
                                                            >
                                                                <option value="OFF">OFF</option>
                                                                <option value="ON">ON</option>
                                                            </select>
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                            CEMENT SPLICE &amp; SET
                                                        </label>
                                                        <div className="grid grid-cols-[1fr_70px] gap-1">
                                                            <input
                                                                type="text"
                                                                value={rpm.cement_splice_code}
                                                                onChange={(e) => updateField('cement_splice_code', e.target.value)}
                                                                className="rounded border border-slate-300 px-2 py-1 text-xs"
                                                            />
                                                            <select
                                                                value={rpm.cement_splice_set}
                                                                onChange={(e) => updateField('cement_splice_set', e.target.value)}
                                                                className="rounded border border-slate-300 px-1.5 py-1 text-xs"
                                                            >
                                                                <option value="ON">ON</option>
                                                                <option value="OFF">OFF</option>
                                                            </select>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        {/* 3. TABEL INPUT SPEED / RPM */}
                                        {!isDte3 ? (
                                            <div className="rounded-lg border border-slate-200 bg-white p-3">
                                                <div className="mb-2 border-b border-slate-200 pb-1.5 text-xs font-bold tracking-wide text-blue-900 uppercase">
                                                    3. Input Speed / RPM (Standar KTE 1–3 &amp; DTE 1, 2, 4)
                                                </div>
                                                <table className="w-full border-collapse border border-slate-300 text-[11px]">
                                                    <thead className="bg-slate-100 text-slate-700">
                                                        <tr>
                                                            <th className="border border-slate-300 px-1.5 py-1 text-left">ITEM</th>
                                                            <th className="border border-slate-300 px-1 py-1">COMP'P</th>
                                                            <th className="border border-slate-300 px-1 py-1">SPD 1</th>
                                                            <th className="border border-slate-300 px-1 py-1">SPD 2</th>
                                                            <th className="border border-slate-300 px-1 py-1">TOL</th>
                                                            <th className="border border-slate-300 px-1 py-1">Unit</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {STD_ROW_KEYS.map((rk) => {
                                                            const r = rpm.std_rows?.[rk] || {};
                                                            return (
                                                                <tr key={rk}>
                                                                    <td className="whitespace-nowrap border border-slate-300 bg-slate-50 px-1.5 py-1 font-semibold text-slate-800">
                                                                        {r.label}
                                                                    </td>
                                                                    {['comp', 's1', 's2', 'tol', 'unit'].map((ck) => (
                                                                        <td key={ck} className="border border-slate-300 p-0.5">
                                                                            <input
                                                                                type="text"
                                                                                value={r[ck] ?? ''}
                                                                                onChange={(e) => updateStdRow(rk, ck, e.target.value)}
                                                                                className="w-full rounded border border-slate-200 px-1 py-0.5 text-center text-[11px] focus:border-blue-500 focus:outline-none"
                                                                            />
                                                                        </td>
                                                                    ))}
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        ) : (
                                            <div className="rounded-lg border border-slate-200 bg-white p-3">
                                                <div className="mb-2 border-b border-slate-200 pb-1.5 text-xs font-bold tracking-wide text-blue-900 uppercase">
                                                    3. Input Speed / RPM &amp; Setting Length (Khusus DTE 3)
                                                </div>
                                                <div className="mb-2 grid grid-cols-3 gap-2 text-xs">
                                                    {['upper', 'middle', 'lower'].map((pos) => (
                                                        <div key={pos}>
                                                            <label className="mb-0.5 block text-[10.5px] font-semibold text-slate-700 uppercase">
                                                                COMP'D {pos}
                                                            </label>
                                                            <input
                                                                type="text"
                                                                value={rpm.dte3_comp?.[pos] ?? ''}
                                                                onChange={(e) => updateDte3Group('dte3_comp', pos, e.target.value)}
                                                                className="w-full rounded border border-slate-300 px-2 py-1 text-center text-xs"
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                                <table className="w-full border-collapse border border-slate-300 text-[11px]">
                                                    <thead className="bg-slate-100 text-slate-700">
                                                        <tr>
                                                            <th className="border border-slate-300 px-1.5 py-1 text-left">Baris</th>
                                                            <th className="border border-slate-300 px-1 py-1">UPPER</th>
                                                            <th className="border border-slate-300 px-1 py-1">MIDDLE</th>
                                                            <th className="border border-slate-300 px-1 py-1">LOWER</th>
                                                            <th className="border border-slate-300 px-1 py-1">LINE SPD</th>
                                                            <th className="border border-slate-300 px-1 py-1">BOOKING</th>
                                                            <th className="border border-slate-300 px-1 py-1">SKIVER</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {[
                                                            { label: 'DTE 3', group: 'dte3_speed' },
                                                            { label: 'TOL.', group: 'dte3_tol' },
                                                        ].map(({ label, group }) => (
                                                            <tr key={group}>
                                                                <td className="whitespace-nowrap border border-slate-300 bg-slate-50 px-1.5 py-1 font-semibold">
                                                                    {label}
                                                                </td>
                                                                {['upper', 'middle', 'lower', 'line_speed', 'booking', 'skiver'].map((col) => (
                                                                    <td key={col} className="border border-slate-300 p-0.5">
                                                                        <input
                                                                            type="text"
                                                                            value={rpm[group]?.[col] ?? ''}
                                                                            onChange={(e) => updateDte3Group(group, col, e.target.value)}
                                                                            className="w-full rounded border border-slate-200 px-1 py-0.5 text-center text-[11px] focus:border-blue-500 focus:outline-none"
                                                                        />
                                                                    </td>
                                                                ))}
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}

                                        {/* 4. REMARK & DATA DOKUMEN */}
                                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                                            <div className="mb-2 border-b border-slate-200 pb-1.5 text-xs font-bold tracking-wide text-blue-900 uppercase">
                                                4. Remark &amp; Data Dokumen
                                            </div>
                                            <div className="mb-2">
                                                <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                    REMARK
                                                </label>
                                                <textarea
                                                    rows={2}
                                                    value={rpm.remark}
                                                    onChange={(e) => updateField('remark', e.target.value)}
                                                    placeholder="Contoh: PDM Updated Form. Die No. ..."
                                                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                                                />
                                            </div>
                                            <div className="grid grid-cols-2 gap-2 text-xs">
                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        Spec No.
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={rpm.spec_no}
                                                        onChange={(e) => updateField('spec_no', e.target.value)}
                                                        placeholder="Misal: TB367 - 03K2 TM10"
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        Issued Date
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={rpm.issued_date}
                                                        onChange={(e) => updateField('issued_date', e.target.value)}
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        Approved (opsional)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={rpm.approved_name}
                                                        onChange={(e) => updateField('approved_name', e.target.value)}
                                                        placeholder="Kosong untuk ttd basah"
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        Engineer (opsional)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={rpm.engineer_name}
                                                        onChange={(e) => updateField('engineer_name', e.target.value)}
                                                        placeholder="Kosong untuk ttd basah"
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                                    />
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                                                        Kode Form Kanan Bawah (opsional)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={rpm.form_code}
                                                        onChange={(e) => updateField('form_code', e.target.value)}
                                                        placeholder="Contoh: (DTE3250) atau (DTE 21213)"
                                                        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </section>

                            {/* PANEL KANAN: LIVE PREVIEW & TARGET CETAK A4 1:1 MM */}
                            <section className="rpm-preview-stage min-w-0 print:block print:bg-white print:p-0">
                                <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-800 print:hidden">
                                    <span>
                                        Pratinjau A4 Portrait (Penggaris 1:1 mm)
                                        {syncingSvg && (
                                            <span className="ml-2 text-[11px] font-normal text-blue-700">
                                                Memperbarui Barcode/Marking...
                                            </span>
                                        )}
                                    </span>
                                    <span className="text-[11px] font-normal text-slate-600">
                                        Print: Scale 100% / Default &amp; Margin None
                                    </span>
                                </div>

                                <div className="sheet-paper-frame">
                                    <ExtrudingSpecSheet viewModel={viewModel} rpm={rpm} />
                                </div>
                            </section>
                        </div>
                    )}
                </div>
            </div>

            <RpmFindModal
                open={findModalOpen}
                onClose={() => setFindModalOpen(false)}
                activeSpecId={activeSpecId}
                onSelectSpec={(specId, targetMachine) => loadSpec(specId, targetMachine)}
            />
        </DashboardLayout>
    );
}