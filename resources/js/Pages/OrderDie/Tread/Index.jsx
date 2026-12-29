import { useEffect, useMemo, useRef, useState } from "react";
import { Head } from "@inertiajs/react";
import Swal from "sweetalert2";
import DashboardLayout from "@/Layouts/DashboardLayout";
import TreadSpecModal from "./TreadSpecModal";
import TreadSpecSheet from "./TreadSpecSheet";
import TreadExportExcelModal from "./TreadExportExcelModal";
import {
    analyzeGrooveMarking,
    cloneDeep,
    computeOuterDerived,
    getActiveCompDefs,
    getDieBase,
    getShoulderIndices,
    isBlankVal,
    normalizeTreadState,
    parseExcelMatrix,
    treadTypeLabel,
} from "./treadUtils";

// ============================================================================
// KONSTANTA GLOBAL & HELPER UI
// ============================================================================

const Toast = Swal.mixin({
    toast: true,
    position: "bottom-end",
    showConfirmButton: false,
    timer: 2800,
    timerProgressBar: true,
});

const EMPTY_PREVIEW = {
    is_empty: true,
    errors: [],
    warnings: [],
    antenna_mode: "merge_ut",
    total_width: "0.0",
    crown_width: "0.0",
    ut_width: "0.0",
    base_width: "0.0",
    total_area_cm2: "0.000",
    total_weight_kg: "0.000",
    antenna_area_cm2: "0.000",
    svg_preview: "",
    summary_rows: [],
};

const COMP_FIELDS = [
    ["code_no", "text"],
    ["compd", "text"],
    ["length", "number"],
    ["no", "number"],
    ["grav", "number"],
];

function resolveLiveStatus(data) {
    if (data?.is_empty) return { mode: "idle", text: "Siap Input" };
    if (data?.errors?.length) return { mode: "error", text: "Periksa Input" };
    return { mode: "ok", text: "Live Sync" };
}

// ============================================================================
// KOMPONEN UTAMA: TreadIndex
// ============================================================================

export default function TreadIndex({
    defaultState,
    markingColors = [],
    initialPreview,
    initialSheet,
    activeCompounds = [],
}) {
    const [state, setState] = useState(() => cloneDeep(defaultState));

    // --- Pelacakan sesi data database (untuk status badge & konfirmasi Batal) ---
    const [loadedRecordId, setLoadedRecordId] = useState(null);
    const [loadedDieNo, setLoadedDieNo] = useState(null);
    const [loadedCodeNo, setLoadedCodeNo] = useState(null);
    const [referenceFrom, setReferenceFrom] = useState(null);

    const [preview, setPreview] = useState(initialPreview || EMPTY_PREVIEW);
    const [sheet, setSheet] = useState(initialSheet);
    const [liveStatus, setLiveStatus] = useState(() =>
        resolveLiveStatus(initialPreview),
    );

    const [saving, setSaving] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [specModalOpen, setSpecModalOpen] = useState(false);
    const [exportModalOpen, setExportModalOpen] = useState(false);

    const liveTimerRef = useRef(null);
    const abortCtrlRef = useRef(null);
    const dieInputRef = useRef(null);
    const codeInputRef = useRef(null);
    const errorBoxRef = useRef(null);
    const sheetSectionRef = useRef(null);
    const outerWrapRef = useRef(null);

    /** Lookup cepat Master Compound aktif (UPPERCASE CODE -> { code_compd, description, spgr }) */
    const compoundMap = useMemo(() => {
        const map = new Map();
        activeCompounds.forEach((item) => {
            map.set(
                String(item.code_compd || "")
                    .trim()
                    .toUpperCase(),
                item,
            );
        });
        return map;
    }, [activeCompounds]);

    const showToast = (title, icon = "info") => {
        Toast.fire({ icon, title });
    };

    const clearLoadedTracking = () => {
        setLoadedRecordId(null);
        setLoadedDieNo(null);
        setLoadedCodeNo(null);
    };

    // Cegah perubahan angka tak sengaja via panah atas/bawah & scroll mouse + cleanup saat unmount
    useEffect(() => {
        const onKeyDown = (e) => {
            const isArrow = e.key === "ArrowUp" || e.key === "ArrowDown";
            const isNumInput =
                e.target?.tagName === "INPUT" && e.target?.type === "number";
            if (isArrow && isNumInput) e.preventDefault();
        };

        const onWheel = () => {
            if (document.activeElement?.type === "number") {
                document.activeElement.blur();
            }
        };

        document.addEventListener("keydown", onKeyDown);
        document.addEventListener("wheel", onWheel, { passive: true });
        return () => {
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("wheel", onWheel);
            clearTimeout(liveTimerRef.current);
            if (abortCtrlRef.current) abortCtrlRef.current.abort();
        };
    }, []);

    // ------------------------------------------------------------------------
    // KOMUNIKASI API: Live Preview & Sync All
    // ------------------------------------------------------------------------

    const scheduleLivePreview = (nextState, delay = 200) => {
        setLiveStatus({ mode: "syncing", text: "Menghitung..." });
        clearTimeout(liveTimerRef.current);
        liveTimerRef.current = setTimeout(
            () => fetchLivePreview(nextState),
            delay,
        );
    };

    const fetchLivePreview = async (payloadState) => {
        if (abortCtrlRef.current) abortCtrlRef.current.abort();
        abortCtrlRef.current = new AbortController();

        try {
            const { data } = await window.axios.post(
                route("order-die-tread.live-preview"),
                payloadState,
                { signal: abortCtrlRef.current.signal },
            );
            setPreview(data);
            setLiveStatus(resolveLiveStatus(data));
        } catch (err) {
            if (err.code !== "ERR_CANCELED" && err.name !== "CanceledError") {
                setLiveStatus({ mode: "error", text: "Gagal Sync" });
            }
        }
    };

    const syncAllOutputs = async (payloadState) => {
        clearTimeout(liveTimerRef.current);
        if (abortCtrlRef.current) abortCtrlRef.current.abort();
        abortCtrlRef.current = new AbortController();
        setLiveStatus({ mode: "syncing", text: "Menghitung..." });

        try {
            const { data } = await window.axios.post(
                route("order-die-tread.sync-all"),
                payloadState,
                { signal: abortCtrlRef.current.signal },
            );
            setPreview(data);
            if (data.sheet) setSheet(data.sheet);
            setLiveStatus(resolveLiveStatus(data));
        } catch (err) {
            if (err.code !== "ERR_CANCELED" && err.name !== "CanceledError") {
                setLiveStatus({ mode: "error", text: "Gagal Sync" });
            }
        }
    };

    /** Helper mutasi state (revisi DIE NO. diubah manual oleh user & divalidasi saat Simpan) */
    const updateState = (mutator, options = {}) => {
        const { liveDelay = 200, triggerLive = true } = options;

        const next = cloneDeep(state);
        mutator(next);
        setState(next);

        if (triggerLive) scheduleLivePreview(next, liveDelay);
        return next;
    };

    // ------------------------------------------------------------------------
    // HANDLER SECTION 1: Mode, Header, Generate, Batal, Simpan, Find, JSON
    // ------------------------------------------------------------------------

    const handleSwitchMode = (target) => {
        const nextType = target === "asymmetric" ? "asymmetric" : "symmetric";
        if (state.tread_type === nextType) return;

        const hasSegs = (state.segments || []).some((s) => !isBlankVal(s));

        updateState(
            (st) => {
                if (hasSegs) {
                    if (
                        st.tread_type === "symmetric" &&
                        nextType === "asymmetric"
                    ) {
                        const halfS = [...st.segments];
                        const halfG = [...st.cap_gas];
                        st.segments = [...halfS.slice().reverse(), ...halfS];
                        st.cap_gas = [...halfG.slice(1).reverse(), ...halfG];
                        st.wing_same = 1;
                        st.wt_bottom_l = st.wt_bottom_r;
                    } else if (
                        st.tread_type === "asymmetric" &&
                        nextType === "symmetric"
                    ) {
                        const mid = Math.floor(st.segments.length / 2);
                        if (mid >= 1) {
                            st.segments = st.segments.slice(mid);
                            st.cap_gas = st.cap_gas.slice(mid);
                        }
                        st.wing_same = 1;
                        showToast(
                            "Pindah ke Simetris: sisi kanan dijadikan input setengah penampang.",
                            "info",
                        );
                    }
                }
                st.tread_type = nextType;
            },
            { liveDelay: 60 },
        );
    };

    /** Mengubah DIE NO. di header; lepas sesi edit jika seri dasar DIE berubah */
    const handleDieNoChange = (val) => {
        if (loadedDieNo) {
            const isBaseChanged =
                val.trim() === "" ||
                getDieBase(val) !== getDieBase(loadedDieNo);
            if (isBaseChanged) clearLoadedTracking();
        }
        updateState(
            (st) => {
                st.meta.die_no = val;
            },
            { triggerLive: false },
        );
    };

    const handleCodeNoChange = (val) => {
        const trimmed = val.trim();
        updateState(
            (st) => {
                st.meta.code_no = val;
                ["ant", "base", "cap", "ut", "wt"].forEach((k) => {
                    st.compounds[k].code_no = trimmed;
                });
            },
            { liveDelay: 250 },
        );
    };

    const handleGenerateSheet = async (scrollToResult = true) => {
        setGenerating(true);
        try {
            const { data } = await window.axios.post(
                route("order-die-tread.generate-sheet"),
                state,
            );
            if (data.sheet) setSheet(data.sheet);

            if (data.errors?.length) {
                await fetchLivePreview(state);
                showToast("Periksa peringatan input terlebih dahulu.", "error");
                errorBoxRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                });
            } else if (scrollToResult) {
                const hasCollision =
                    (data.sheet?.marking?.collisions || []).length > 0;
                showToast(
                    hasCollision
                        ? `Lembar Tread diperbarui (${data.generated_at}), tetapi terdeteksi Marking bertabrakan dengan Groove!`
                        : `Lembar Tread & Marking berhasil diperbarui (${data.generated_at}).`,
                    hasCollision ? "warning" : "success",
                );
                sheetSectionRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                });
            }
        } catch (err) {
            showToast(
                "Gagal generate: " +
                    (err?.response?.data?.message || err.message),
                "error",
            );
        } finally {
            setGenerating(false);
        }
    };

    /** Mereset seluruh form beserta Section 4 & Section 5 ke kondisi awal kosong */
    const resetWorkspace = (toastMsg) => {
        const fresh = cloneDeep(defaultState);
        setState(fresh);
        clearLoadedTracking();
        setReferenceFrom(null);
        clearTimeout(liveTimerRef.current);
        if (abortCtrlRef.current) abortCtrlRef.current.abort();
        setPreview(EMPTY_PREVIEW);
        setSheet(initialSheet);
        setLiveStatus({ mode: "idle", text: "Siap Input" });
        setTimeout(() => dieInputRef.current?.focus(), 40);
        if (toastMsg) showToast(toastMsg, "info");
    };

    const handleCancelSpec = async () => {
        let text =
            "Reset seluruh isian form Tread ke kondisi awal (Input Baru)?";
        if (loadedDieNo) {
            text = `Batalkan sesi edit data "${loadedDieNo} (${loadedCodeNo || "-"})" dan kembali ke form Input Baru?`;
        } else if (referenceFrom) {
            text = `Batalkan salinan referensi dari "${referenceFrom}" dan kosongkan form?`;
        }

        const confirmRes = await Swal.fire({
            title: "Konfirmasi Batal",
            text,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#dc2626",
            confirmButtonText: "Ya, Reset",
            cancelButtonText: "Kembali",
        });

        if (!confirmRes.isConfirmed) return;
        resetWorkspace("Dibatalkan — form Tread kembali ke Input Baru.");
    };

   /** Eksekusi request simpan ke database (termasuk notifikasi wajib update multi CODE NO.) */
    const submitSaveToDatabase = async (propagateRevision = false) => {
        setSaving(true);
        try {
            const { data } = await window.axios.post(
                route("order-die-tread.specs.store"),
                {
                    ...state,
                    propagate_revision: propagateRevision,
                },
            );

            if (data.sheet) setSheet(data.sheet);

            setState(cloneDeep(defaultState));
            clearLoadedTracking();
            setReferenceFrom(null);
            clearTimeout(liveTimerRef.current);
            if (abortCtrlRef.current) abortCtrlRef.current.abort();
            setPreview(EMPTY_PREVIEW);
            setLiveStatus({ mode: "idle", text: "Siap Input" });

            if (data.saved?.updated) {
                showToast(
                    `Data ${data.saved.die_no} (${data.saved.code_no}) berhasil diperbarui tanpa naik revisi. Hasil siap dicetak.`,
                    "success",
                );
            } else {
                const extraCodes = data.saved?.propagated_codes || [];
                const extraMsg =
                    extraCodes.length > 0
                        ? ` (ikut memperbarui: ${extraCodes.join(", ")})`
                        : "";

                showToast(
                    `DIE NO. ${data.saved.die_no} (${data.saved.code_no}) tersimpan${extraMsg}. Form direset & hasil siap dicetak.`,
                    "success",
                );
            }
        } catch (err) {
            const resp = err?.response;

            if (
                resp?.status === 409 &&
                resp?.data?.confirm_propagate_revision &&
                !propagateRevision
            ) {
                setSaving(false);
                const propConfirm = await Swal.fire({
                    title: "DIE NO. Dipakai di CODE NO. Lain",
                    text: resp.data.message,
                    icon: "info",
                    showCloseButton: true,
                    showCancelButton: true,
                    confirmButtonColor: "#059669",
                    confirmButtonText: `Update Semua ke ${resp.data.new_die_no}`,
                    cancelButtonText: "Batal",
                    footer: '<span class="text-xs text-slate-500">Klik Batal atau × untuk kembali ke form tanpa menyimpan.</span>',
                });
                if (propConfirm.isConfirmed) {
                    await submitSaveToDatabase(true);
                }
                return;
            }

            showToast(
                resp?.data?.message ||
                    err.message ||
                    "Gagal menyimpan spesifikasi Tread ke database.",
                "error",
            );
        } finally {
            setSaving(false);
        }
    };

    /** Validasi awal sebelum mengirim ke database (validasi GA, Lebar, & COMP'D ditangani penuh di backend) */
    const handleSaveSpec = async () => {
        const dieNo = (state.meta.die_no || "").trim();
        const codeNo = (state.meta.code_no || "").trim();

        if (!dieNo) {
            showToast("DIE NO. wajib diisi sebelum menyimpan.", "error");
            dieInputRef.current?.focus();
            return;
        }
        if (!codeNo) {
            showToast("CODE NO. wajib diisi sebelum menyimpan.", "error");
            codeInputRef.current?.focus();
            return;
        }

        await submitSaveToDatabase(false);
    };

    /** Memuat spesifikasi Tread dari database (mode Muat Edit atau Referensi Baru) */
    const handleLoadSpec = async (id, asReference = false) => {
        try {
            const { data } = await window.axios.get(
                route("order-die-tread.specs.show", id),
            );
            const sp = data.spec;
            const normalized = normalizeTreadState(sp, defaultState);

            if (asReference) {
                const refLabel =
                    sp.meta?.die_no || sp.meta?.code_no || `#${sp.record_id}`;
                normalized.meta.die_no = "";
                normalized.meta.code_no = "";
                ["ant", "base", "cap", "ut", "wt"].forEach((k) => {
                    normalized.compounds[k].code_no = "";
                });

                setState(normalized);
                clearLoadedTracking();
                setReferenceFrom(refLabel);
                setSpecModalOpen(false);
                await syncAllOutputs(normalized);
                setTimeout(() => dieInputRef.current?.focus(), 40);
                showToast(
                    `Referensi dari ${refLabel} dimuat. Isi DIE NO. & CODE NO. baru.`,
                    "success",
                );
            } else {
                setState(normalized);
                setLoadedRecordId(sp.record_id ?? id);
                setLoadedDieNo(sp.meta?.die_no || null);
                setLoadedCodeNo(sp.meta?.code_no || null);
                setReferenceFrom(null);
                setSpecModalOpen(false);

                if (data.preview) {
                    setPreview(data.preview);
                    setLiveStatus(resolveLiveStatus(data.preview));
                }
                if (data.sheet) setSheet(data.sheet);

                showToast(
                    `DIE NO. ${sp.meta?.die_no} (${sp.meta?.code_no}) dimuat. Jika GA, Lebar, atau COMP'D berubah, naikkan revisi manual ke ${sp.next_die_no}.`,
                    "success",
                );
            }
        } catch (err) {
            showToast(
                err?.response?.data?.message ||
                    err.message ||
                    "Gagal memuat data spesifikasi dari database.",
                "error",
            );
        }
    };

    const handleDeleteSpec = async (id, label) => {
        const confirmRes = await Swal.fire({
            title: "Hapus Data Tread?",
            text: `Data "${label}" akan dihapus secara permanen dari database.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#dc2626",
            confirmButtonText: "Ya, Hapus",
            cancelButtonText: "Batal",
        });
        if (!confirmRes.isConfirmed) return false;

        try {
            await window.axios.delete(
                route("order-die-tread.specs.destroy", id),
            );
            if (loadedRecordId === id) {
                clearLoadedTracking();
            }
            showToast(`Data "${label}" berhasil dihapus.`, "success");
            return true;
        } catch (err) {
            showToast(
                err?.response?.data?.message ||
                    err.message ||
                    "Gagal menghapus data.",
                "error",
            );
            return false;
        }
    };

    const handleExportJSON = () => {
        const blob = new Blob([JSON.stringify(state, null, 2)], {
            type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const base = (
            state.meta.die_no ||
            state.meta.code_no ||
            "tread-spec"
        ).replace(/[^a-zA-Z0-9_-]+/g, "_");
        a.href = url;
        a.download = `${base}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`File ${base}.json berhasil diunduh.`, "success");
    };

    const handleImportJSON = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(reader.result);
                if (!parsed || !Array.isArray(parsed.segments)) {
                    throw new Error("Format tidak sesuai");
                }

                const normalized = normalizeTreadState(parsed, defaultState);
                setState(normalized);
                clearLoadedTracking();
                setReferenceFrom(null);
                syncAllOutputs(normalized);
                showToast("File JSON berhasil dimuat.", "success");
            } catch {
                showToast("File JSON tidak valid.", "error");
            } finally {
                e.target.value = "";
            }
        };
        reader.readAsText(file);
    };

    // ------------------------------------------------------------------------
    // HANDLER SECTION 2: Preset Skema, Lapisan, & Daftar Compd (Auto SPGR)
    // ------------------------------------------------------------------------

    const handleApplyCompScheme = (code) => {
        updateState(
            (st) => {
                const refLen = st.compounds.cap.length || "";
                ["ant", "base", "ut", "wt"].forEach((k) => {
                    if (isBlankVal(st.compounds[k].length) && refLen !== "") {
                        st.compounds[k].length = refLen;
                    }
                });

                st.ut_enabled = 1;
                if ((parseFloat(st.ut_ga) || 0) <= 0) st.ut_ga = 1.5;
                st.wt_enabled = 1;
                if ((parseInt(st.crown_stop, 10) || 0) < 1) st.crown_stop = 2;

                if (code === "3") {
                    st.base_enabled = 0;
                    if (st.antenna.mode === "standalone")
                        st.antenna.mode = "merge_ut";
                } else if (code === "4a") {
                    st.base_enabled = 0;
                    st.antenna.enabled = 1;
                    st.antenna.mode = "standalone";
                    if ((parseFloat(st.antenna.width) || 0) <= 0)
                        st.antenna.width = 2;
                } else if (code === "4b") {
                    st.base_enabled = 1;
                    if ((parseFloat(st.base_ga) || 0) <= 0) st.base_ga = 1.5;
                    if (st.antenna.mode === "standalone")
                        st.antenna.mode = "merge_ut";
                } else if (code === "5") {
                    st.base_enabled = 1;
                    if ((parseFloat(st.base_ga) || 0) <= 0) st.base_ga = 1.5;
                    st.antenna.enabled = 1;
                    st.antenna.mode = "standalone";
                    if ((parseFloat(st.antenna.width) || 0) <= 0)
                        st.antenna.width = 2;
                }
            },
            { liveDelay: 60 },
        );
    };

    const handleLayerToggle = (field, checked) => {
        updateState(
            (st) => {
                st[field] = checked ? 1 : 0;
                if (
                    field === "ut_enabled" &&
                    checked &&
                    (parseFloat(st.ut_ga) || 0) <= 0
                ) {
                    st.ut_ga = 1.0;
                }
                if (
                    field === "base_enabled" &&
                    checked &&
                    (parseFloat(st.base_ga) || 0) <= 0
                ) {
                    st.base_ga = 1.5;
                }
                if (
                    field === "wt_enabled" &&
                    checked &&
                    (parseInt(st.crown_stop, 10) || 0) < 1
                ) {
                    st.crown_stop = 2;
                }
                if (
                    field === "ut_enabled" &&
                    !checked &&
                    st.antenna.enabled &&
                    st.antenna.mode === "merge_ut"
                ) {
                    st.antenna.mode = "standalone";
                }
            },
            { liveDelay: 60 },
        );
    };

    const handleCompFieldChange = (compKey, field, val) => {
        if (field === "code_no" || field === "grav") return;

        const matched =
            field === "compd"
                ? compoundMap.get(val.trim().toUpperCase())
                : null;

        updateState((st) => {
            st.compounds[compKey][field] = val;

            // Auto-fill GRAV. (SPGR) langsung dari Master Compound (TMCOMPD)
            if (field === "compd") {
                st.compounds[compKey].grav = matched ? matched.spgr : "";
            }

            // Perubahan LENGTH pada Cap Tread disinkronkan ke lapisan lain
            if (compKey === "cap" && field === "length") {
                ["ant", "base", "ut", "wt"].forEach((k) => {
                    st.compounds[k].length = val;
                });
            }
        });
    };

    const handleCompCodeBlur = (compKey) => {
        const raw = String(state.compounds[compKey]?.compd ?? "").trim();
        if (!raw) return;
        const matched = compoundMap.get(raw.toUpperCase());
        if (matched && matched.code_compd !== state.compounds[compKey].compd) {
            updateState(
                (st) => {
                    st.compounds[compKey].compd = matched.code_compd;
                    st.compounds[compKey].grav = matched.spgr;
                },
                { triggerLive: false },
            );
        }
    };

    // ------------------------------------------------------------------------
    // HANDLER SECTION 3: Profil Lebar Total, CAP GA (+ Paste Excel), & Marking
    // ------------------------------------------------------------------------

    const handleAddOuterSegment = () => {
        updateState(
            (st) => {
                st.segments.push("");
                st.cap_gas.push("");
            },
            { liveDelay: 80 },
        );

        setTimeout(() => {
            if (outerWrapRef.current) {
                outerWrapRef.current.scrollLeft =
                    outerWrapRef.current.scrollWidth;
            }
        }, 20);
    };

    const handleRemoveOuterSegment = (ptIdx) => {
        if (state.cap_gas.length <= 2) {
            showToast("Minimal 1 segmen (2 titik).", "error");
            return;
        }
        updateState(
            (st) => {
                st.cap_gas.splice(ptIdx, 1);
                st.segments.splice(ptIdx - 1, 1);
            },
            { liveDelay: 80 },
        );
    };

    const handleMirrorLeftToRight = () => {
        const half = Math.floor(state.segments.length / 2);
        if (half < 1) {
            showToast("Tambahkan minimal 2 segmen untuk mirror.", "error");
            return;
        }
        updateState(
            (st) => {
                const leftS = st.segments.slice(0, half);
                const leftG = st.cap_gas.slice(0, half + 1);
                st.segments = [...leftS, ...leftS.slice().reverse()];
                st.cap_gas = [...leftG, ...leftG.slice(0, -1).reverse()];
            },
            { liveDelay: 60 },
        );
        showToast("Sisi kiri berhasil dicerminkan ke kanan.", "success");
    };

    /** Menangani Ctrl+V langsung dari Excel pada baris Total Width / Cap Tread GA */
    const handleOuterPaste = (e, rowType, startIdx) => {
        const parsed = parseExcelMatrix(e.clipboardData?.getData("text"));
        if (!parsed.isGrid) return;

        e.preventDefault();
        const hasAnyNum = parsed.rows.some((r) =>
            r.some((cell) => cell !== ""),
        );
        if (!hasAnyNum) {
            showToast(
                "Clipboard tidak berisi angka yang valid untuk ditempel.",
                "warning",
            );
            return;
        }

        let summary = "";
        updateState(
            (st) => {
                if (rowType === "segments") {
                    const row0 = parsed.rows[0] || [];
                    const row1 =
                        parsed.rows.length >= 2 ? parsed.rows[1] : null;

                    const hasLeadingZeroCol =
                        row1 !== null &&
                        startIdx === 0 &&
                        row0.length === row1.length &&
                        row0.length >= 2 &&
                        (row0[0] === "" || parseFloat(row0[0]) === 0);

                    const segVals = hasLeadingZeroCol ? row0.slice(1) : row0;
                    const alignGaFromZero =
                        hasLeadingZeroCol ||
                        (row1 !== null &&
                            startIdx === 0 &&
                            row1.length === row0.length + 1);
                    const gaStartIdx = alignGaFromZero ? 0 : startIdx + 1;

                    const neededSegLen = startIdx + segVals.length;
                    const neededGaLen = row1
                        ? gaStartIdx + row1.length
                        : neededSegLen + 1;
                    const targetGaLen = Math.max(
                        st.cap_gas.length,
                        neededSegLen + 1,
                        neededGaLen,
                    );

                    while (st.cap_gas.length < targetGaLen) st.cap_gas.push("");
                    while (st.segments.length < targetGaLen - 1)
                        st.segments.push("");

                    segVals.forEach((val, k) => {
                        st.segments[startIdx + k] = val;
                    });
                    if (row1) {
                        row1.forEach((val, k) => {
                            st.cap_gas[gaStartIdx + k] = val;
                        });
                    }

                    summary = row1
                        ? `Berhasil tempel 2 baris (${segVals.length} Width & ${row1.length} Cap GA) dari Excel.`
                        : `Berhasil tempel ${segVals.length} nilai Total Width dari Excel.`;
                } else {
                    const gaVals = parsed.rows[0] || [];
                    const targetGaLen = Math.max(
                        st.cap_gas.length,
                        startIdx + gaVals.length,
                    );
                    while (st.cap_gas.length < targetGaLen) st.cap_gas.push("");
                    while (st.segments.length < targetGaLen - 1)
                        st.segments.push("");

                    gaVals.forEach((val, k) => {
                        st.cap_gas[startIdx + k] = val;
                    });
                    summary = `Berhasil tempel ${gaVals.length} nilai Cap Tread GA dari Excel.`;
                }
            },
            { liveDelay: 80 },
        );

        if (parsed.isMultiCell && summary) showToast(summary, "success");
    };

    // ------------------------------------------------------------------------
    // NILAI TURUNAN (DERIVED VALUES) UNTUK RENDER UI
    // ------------------------------------------------------------------------

    const isSym = state.tread_type !== "asymmetric";
    const wtEn = Boolean(state.wt_enabled);
    const antEn = Boolean(state.antenna?.enabled);
    const showSplitWt = !isSym && wtEn && !state.wing_same;

    const compDefs = getActiveCompDefs(state);
    const hasAntStand = Boolean(
        state.antenna?.enabled && state.antenna?.mode === "standalone",
    );
    let activeScheme = "";
    if (
        compDefs.length === 3 &&
        state.ut_enabled &&
        state.wt_enabled &&
        !state.base_enabled &&
        !hasAntStand
    ) {
        activeScheme = "3";
    } else if (compDefs.length === 4 && hasAntStand && !state.base_enabled) {
        activeScheme = "4a";
    } else if (compDefs.length === 4 && state.base_enabled && !hasAntStand) {
        activeScheme = "4b";
    } else if (compDefs.length === 5) {
        activeScheme = "5";
    }

    const { nSeg, cs, idxL, idxR } = getShoulderIndices(state);
    const outerDerived = computeOuterDerived(state);

    // Badge status dokumen di header Section 1 (selaras dengan Sidewall)
    let statusBadgeText = `Input Baru [${treadTypeLabel(state.tread_type)}]`;
    let statusBadgeCls =
        "bg-slate-100 dark:bg-gray-700 border-slate-300 dark:border-gray-600 text-slate-600 dark:text-gray-200";
    if (referenceFrom) {
        statusBadgeText = `Referensi dari ${referenceFrom} (Isi DIE NO. & CODE NO. baru)`;
        statusBadgeCls = "bg-amber-100 border-amber-300 text-amber-800";
    } else if (loadedDieNo) {
        const isDieChanged =
            (state.meta.die_no || "").trim().toUpperCase() !==
            loadedDieNo.toUpperCase();
        if (isDieChanged) {
            statusBadgeText = `Revisi Baru: ${state.meta.die_no || "-"} (dari ${loadedDieNo})`;
            statusBadgeCls =
                "bg-emerald-100 border-emerald-300 text-emerald-800";
        } else {
            statusBadgeText = `Tersimpan: ${loadedDieNo} (${loadedCodeNo || "-"})`;
            statusBadgeCls = "bg-blue-100 border-blue-300 text-blue-800";
        }
    }

    // Analisis posisi Groove & Marking + deteksi tabrakan di Section 3
    const mk = state.marking;
    const gmAnalysis = analyzeGrooveMarking(mk);
    const compactPosLabel = (txt) =>
        String(txt || "").replace(/^(Atas|Bawah) CL /, "");

    const liveDotCls =
        liveStatus.mode === "syncing"
            ? "bg-amber-500"
            : liveStatus.mode === "error"
              ? "bg-red-500"
              : liveStatus.mode === "idle"
                ? "bg-slate-400"
                : "bg-emerald-500";

    // Kelas input konsisten dengan Sidewall (Putih = Input, Amber = Otomatis Sistem)
    const inputBase =
        "w-full h-6 px-1.5 py-0.5 text-xs border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30";
    const autoInputBase =
        "w-full h-6 px-1.5 py-0.5 text-xs border border-amber-300 dark:border-amber-700/70 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-medium cursor-not-allowed";
    const numCompact =
        "w-14 h-6 px-1 py-0.5 text-xs text-center border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30";
    const chipNumCls =
        "w-12 h-6 px-1 py-0 text-center font-bold text-xs leading-tight border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed";
    const chipSelectCls =
        "h-6 py-0 pl-2 pr-7 text-[11.5px] leading-tight border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed";
    const autoCellCls =
        "bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200";

    // ========================================================================
    // RENDER HALAMAN
    // ========================================================================
    return (
        <DashboardLayout>
            <Head title="Tread Contour Spec Generator" />

            <style>{`
                .tr-workspace input[type="number"]::-webkit-outer-spin-button,
                .tr-workspace input[type="number"]::-webkit-inner-spin-button {
                    -webkit-appearance: none;
                    margin: 0;
                }
                .tr-workspace input[type="number"] {
                    -moz-appearance: textfield;
                    appearance: textfield;
                }
                .tread-marking-svg {
                    display: block;
                    width: 100%;
                    height: auto;
                    font-family: Arial, Helvetica, sans-serif;
                }
                @media print {
                    body {
                        background: #fff !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    @page {
                        size: A4 portrait;
                        margin: 9mm;
                    }
                    .tread-spec-sheet {
                        box-sizing: content-box !important;
                        width: 190mm !important;
                        max-width: 190mm !important;
                        margin: 0 auto !important;
                    }
                    .tread-marking-svg {
                        width: 190mm !important;
                        height: 138mm !important;
                    }
                }
            `}</style>

            <div className="tr-workspace w-full px-1 pb-8 text-[12.5px] print:p-0">
                <form
                    className="print:hidden space-y-3"
                    noValidate
                    onSubmit={(e) => {
                        e.preventDefault();
                        handleGenerateSheet(true);
                    }}
                >
                    {/* ============================================================
                        SECTION 1: STICKY HEADER (Mode, Status, Aksi, DIE/CODE NO.)
                       ============================================================ */}
                    <div className="sticky -top-3 z-20 -mt-2 -mx-1 px-1 pt-4 pb-1.5 bg-gray-100 dark:bg-gray-900">
                        <div className="bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-700 rounded-lg px-3 py-2 shadow-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-gray-700 pb-2 mb-2">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h2 className="text-sm font-bold text-slate-900 dark:text-gray-100">
                                        1. Tread Contour
                                    </h2>
                                    <div className="inline-flex bg-slate-200 dark:bg-gray-700 p-0.5 rounded-md gap-1">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleSwitchMode("symmetric")
                                            }
                                            className={`px-3 py-1 rounded text-xs font-semibold transition ${
                                                isSym
                                                    ? "bg-slate-900 text-white shadow-sm"
                                                    : "text-slate-700 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-gray-600"
                                            }`}
                                        >
                                            Simetris
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleSwitchMode("asymmetric")
                                            }
                                            className={`px-3 py-1 rounded text-xs font-semibold transition ${
                                                !isSym
                                                    ? "bg-blue-600 text-white shadow-sm"
                                                    : "text-slate-700 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-gray-600"
                                            }`}
                                        >
                                            Asimetris
                                        </button>
                                    </div>
                                    <span
                                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusBadgeCls}`}
                                    >
                                        {statusBadgeText}
                                    </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={handleExportJSON}
                                        className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-400 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-slate-100 dark:hover:bg-gray-600 text-slate-800 dark:text-gray-100 transition"
                                    >
                                        Simpan JSON
                                    </button>
                                    <label className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-400 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-slate-100 dark:hover:bg-gray-600 text-slate-800 dark:text-gray-100 cursor-pointer transition">
                                        Muat JSON
                                        <input
                                            type="file"
                                            accept=".json"
                                            onChange={handleImportJSON}
                                            className="hidden"
                                        />
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setExportModalOpen(true)}
                                        className="px-2.5 py-1 text-xs font-semibold rounded border border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 transition"
                                    >
                                        Export Excel
                                    </button>
                                    <span className="w-px h-5 bg-slate-300 dark:bg-gray-600 mx-0.5" />
                                    <button
                                        type="button"
                                        onClick={handleCancelSpec}
                                        className="px-2.5 py-1 text-xs font-semibold rounded border border-red-300 bg-white dark:bg-gray-800 hover:bg-red-50 dark:hover:bg-red-900/30 text-red-700 dark:text-red-400 transition"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={handleSaveSpec}
                                        className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white transition"
                                    >
                                        {saving ? "Menyimpan..." : "Simpan"}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={generating}
                                        onClick={() =>
                                            handleGenerateSheet(true)
                                        }
                                        className="px-2.5 py-1 text-xs font-semibold rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition"
                                    >
                                        {generating
                                            ? "Generating..."
                                            : "Generate Tread"}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => window.print()}
                                        className="px-2.5 py-1 text-xs font-semibold rounded bg-slate-700 hover:bg-slate-900 text-white transition"
                                    >
                                        Cetak
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-3 items-end">
                                <div className="w-64">
                                    <label className="block text-[10.5px] font-bold text-slate-600 dark:text-gray-300 mb-0.5">
                                        DIE NO.
                                    </label>
                                    <div className="flex">
                                        <input
                                            ref={dieInputRef}
                                            value={state.meta.die_no ?? ""}
                                            onChange={(e) =>
                                                handleDieNoChange(
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Contoh: TTA3328-0"
                                            className="flex-1 h-7 px-2 text-xs border border-r-0 border-slate-300 dark:border-gray-600 rounded-l bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30"
                                        />
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setSpecModalOpen(true)
                                            }
                                            title="Cari / muat data Tread dari database"
                                            className="h-7 px-3 text-xs font-semibold rounded-r bg-slate-700 hover:bg-slate-900 text-white transition"
                                        >
                                            Find
                                        </button>
                                    </div>
                                </div>

                                <div className="w-48">
                                    <label className="block text-[10.5px] font-bold text-slate-600 dark:text-gray-300 mb-0.5">
                                        CODE NO.
                                    </label>
                                    <input
                                        ref={codeInputRef}
                                        value={state.meta.code_no ?? ""}
                                        onChange={(e) =>
                                            handleCodeNoChange(e.target.value)
                                        }
                                        placeholder="Contoh: TXE055"
                                        className="w-full h-7 px-2 text-xs border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30"
                                    />
                                </div>

                                <div className="w-44">
                                    <label className="block text-[10.5px] font-bold text-slate-600 dark:text-gray-300 mb-0.5">
                                        CAP TREAD EXTRUDER
                                    </label>
                                    <select
                                        value={state.meta.cap_extruder ?? "200"}
                                        onChange={(e) =>
                                            updateState(
                                                (st) => {
                                                    st.meta.cap_extruder =
                                                        e.target.value;
                                                },
                                                { liveDelay: 60 },
                                            )
                                        }
                                        className="w-full h-7 py-0 pl-2 pr-7 text-xs border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30"
                                    >
                                        <option value="200">
                                            Cap Tread &Oslash; 200
                                        </option>
                                        <option value="150">
                                            Cap Tread &Oslash; 150
                                        </option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ============================================================
                        SECTION 2: DAFTAR COMPD & KONFIGURASI LAPISAN TREAD
                       ============================================================ */}
                    <div className="bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-700 rounded-lg overflow-hidden shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-gray-900/60 border-b border-slate-300 dark:border-gray-700">
                            <div className="flex items-center gap-2">
                                <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-gray-100">
                                    2. Daftar Compd &amp; Lapisan Tread
                                </h3>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-700 text-blue-700 dark:text-blue-300">
                                    {compDefs.length} Compd
                                </span>
                            </div>

                            <div className="inline-flex bg-slate-200 dark:bg-gray-700 p-0.5 rounded-md gap-1">
                                {[
                                    ["3", "3 Compd"],
                                    ["4a", "4 Compd (+Antena)"],
                                    ["4b", "4 Compd (+Base)"],
                                    ["5", "5 Compd"],
                                ].map(([code, label]) => (
                                    <button
                                        key={code}
                                        type="button"
                                        onClick={() =>
                                            handleApplyCompScheme(code)
                                        }
                                        className={`px-2.5 py-0.5 rounded text-[11.5px] font-semibold transition ${
                                            activeScheme === code
                                                ? "bg-blue-600 text-white shadow-sm"
                                                : "text-slate-700 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-gray-600"
                                        }`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="p-2.5 space-y-2.5">
                            {/* Layer Bar: UT, Base, Wing Tip, Antena */}
                            <div className="flex flex-wrap items-center gap-2 p-2 rounded-md bg-slate-50 dark:bg-gray-900/50 border border-slate-300 dark:border-gray-700">
                                {/* Under Tread */}
                                <div className="inline-flex items-center gap-1.5 bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 border-l-4 border-l-amber-500 rounded px-2 py-1 text-xs">
                                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(state.ut_enabled)}
                                            onChange={(e) =>
                                                handleLayerToggle(
                                                    "ut_enabled",
                                                    e.target.checked,
                                                )
                                            }
                                            className="rounded border-slate-400 text-blue-600"
                                        />
                                        Under Tread
                                    </label>
                                    <span className="text-[11px] text-slate-500">
                                        GA:
                                    </span>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        disabled={!state.ut_enabled}
                                        value={state.ut_ga ?? ""}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) =>
                                            updateState((st) => {
                                                st.ut_ga = e.target.value;
                                            })
                                        }
                                        className={chipNumCls}
                                    />
                                </div>

                                {/* Base Tread */}
                                <div className="inline-flex items-center gap-1.5 bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 border-l-4 border-l-violet-600 rounded px-2 py-1 text-xs">
                                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(
                                                state.base_enabled,
                                            )}
                                            onChange={(e) =>
                                                handleLayerToggle(
                                                    "base_enabled",
                                                    e.target.checked,
                                                )
                                            }
                                            className="rounded border-slate-400 text-blue-600"
                                        />
                                        Base Tread
                                    </label>
                                    <span className="text-[11px] text-slate-500">
                                        GA:
                                    </span>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        disabled={!state.base_enabled}
                                        value={state.base_ga ?? ""}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) =>
                                            updateState((st) => {
                                                st.base_ga = e.target.value;
                                            })
                                        }
                                        className={chipNumCls}
                                    />
                                </div>

                                {/* Wing Tip (WT) */}
                                <div className="inline-flex flex-wrap items-center gap-1.5 bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 border-l-4 border-l-emerald-600 rounded px-2 py-1 text-xs">
                                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={wtEn}
                                            onChange={(e) =>
                                                handleLayerToggle(
                                                    "wt_enabled",
                                                    e.target.checked,
                                                )
                                            }
                                            className="rounded border-slate-400 text-blue-600"
                                        />
                                        Wing Tip (WT)
                                    </label>
                                    <span className="text-[11px] text-slate-500">
                                        Crown Stop:
                                    </span>
                                    <input
                                        type="number"
                                        step="1"
                                        min="0"
                                        disabled={!wtEn}
                                        value={state.crown_stop ?? ""}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) =>
                                            updateState(
                                                (st) => {
                                                    st.crown_stop =
                                                        e.target.value;
                                                },
                                                { liveDelay: 60 },
                                            )
                                        }
                                        className={chipNumCls}
                                    />
                                    <span className="text-[11px] text-slate-500">
                                        {showSplitWt ? "Width R:" : "Width:"}
                                    </span>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        disabled={!wtEn}
                                        value={state.wt_bottom_r ?? ""}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) =>
                                            updateState((st) => {
                                                st.wt_bottom_r = e.target.value;
                                                if (st.wing_same) {
                                                    st.wt_bottom_l =
                                                        e.target.value;
                                                }
                                            })
                                        }
                                        className={chipNumCls}
                                    />
                                    {showSplitWt && (
                                        <>
                                            <span className="text-[11px] text-slate-500">
                                                Width L:
                                            </span>
                                            <input
                                                type="number"
                                                step="any"
                                                min="0"
                                                disabled={!wtEn}
                                                value={state.wt_bottom_l ?? ""}
                                                onFocus={(e) =>
                                                    e.target.select()
                                                }
                                                onChange={(e) =>
                                                    updateState((st) => {
                                                        st.wt_bottom_l =
                                                            e.target.value;
                                                    })
                                                }
                                                className={chipNumCls}
                                            />
                                        </>
                                    )}
                                    <span className="text-[11px] text-slate-500">
                                        GA:
                                    </span>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        disabled={!wtEn}
                                        title="Ketebalan ujung terluar Wing Tip (umumnya 0.5 mm)"
                                        value={state.wt_tip_ga ?? ""}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) =>
                                            updateState((st) => {
                                                st.wt_tip_ga = e.target.value;
                                            })
                                        }
                                        className={chipNumCls}
                                    />
                                    {!isSym && wtEn && (
                                        <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-gray-300 cursor-pointer ml-0.5">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(
                                                    state.wing_same,
                                                )}
                                                onChange={(e) =>
                                                    updateState(
                                                        (st) => {
                                                            st.wing_same = e
                                                                .target.checked
                                                                ? 1
                                                                : 0;
                                                            if (st.wing_same) {
                                                                st.wt_bottom_l =
                                                                    st.wt_bottom_r;
                                                            }
                                                        },
                                                        { liveDelay: 60 },
                                                    )
                                                }
                                                className="rounded border-slate-400 text-blue-600"
                                            />
                                            L/R
                                        </label>
                                    )}
                                </div>

                                {/* Antena */}
                                <div className="inline-flex flex-wrap items-center gap-1.5 bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 border-l-4 border-l-pink-600 rounded px-2 py-1 text-xs">
                                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={antEn}
                                            onChange={(e) =>
                                                updateState(
                                                    (st) => {
                                                        st.antenna.enabled = e
                                                            .target.checked
                                                            ? 1
                                                            : 0;
                                                        if (
                                                            e.target.checked &&
                                                            isBlankVal(
                                                                st.antenna
                                                                    .width,
                                                            )
                                                        ) {
                                                            st.antenna.width = 2;
                                                        }
                                                    },
                                                    { liveDelay: 60 },
                                                )
                                            }
                                            className="rounded border-slate-400 text-blue-600"
                                        />
                                        Antena
                                    </label>
                                    <select
                                        disabled={!antEn}
                                        value={state.antenna.mode ?? "merge_ut"}
                                        onChange={(e) =>
                                            updateState(
                                                (st) => {
                                                    st.antenna.mode =
                                                        e.target.value;
                                                },
                                                { liveDelay: 60 },
                                            )
                                        }
                                        className={chipSelectCls}
                                    >
                                        <option value="merge_ut">
                                            Gabung UT
                                        </option>
                                        <option value="standalone">
                                            Compd Terpisah
                                        </option>
                                    </select>
                                    <span
                                        className="text-[11px] text-slate-500"
                                        title="CL ke garis terdekat (+ Kanan, - Kiri, 0 Tengah)"
                                    >
                                        Jarak CL:
                                    </span>
                                    <input
                                        type="number"
                                        step="any"
                                        disabled={!antEn}
                                        value={state.antenna.offset_cl ?? ""}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) =>
                                            updateState((st) => {
                                                st.antenna.offset_cl =
                                                    e.target.value;
                                            })
                                        }
                                        className={chipNumCls}
                                    />
                                    <span className="text-[11px] text-slate-500">
                                        Width:
                                    </span>
                                    <input
                                        type="number"
                                        step="any"
                                        min="0.1"
                                        disabled={!antEn}
                                        value={state.antenna.width ?? ""}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) =>
                                            updateState((st) => {
                                                st.antenna.width =
                                                    e.target.value;
                                            })
                                        }
                                        className={chipNumCls}
                                    />
                                </div>
                            </div>

                            {/* Tabel Daftar Compd (GRAV. Otomatis dari TMCOMPD) */}
                            <div className="overflow-x-auto">
                                <table className="border-collapse text-xs">
                                    <thead>
                                        <tr className="bg-slate-50 dark:bg-gray-900 text-slate-700 dark:text-gray-300">
                                            <th className="border border-slate-300 dark:border-gray-700 px-2 py-1 text-left w-[170px]">
                                                KOMPONEN
                                            </th>
                                            <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[115px]">
                                                CODE NO.
                                            </th>
                                            <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[140px]">
                                                COMP&apos;D
                                            </th>
                                            <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[105px]">
                                                LENGTH (mm)
                                            </th>
                                            <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[65px]">
                                                NO.
                                            </th>
                                            <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[95px]">
                                                GRAV.
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {compDefs.map((def) => {
                                            const c =
                                                state.compounds[def.key] || {};
                                            return (
                                                <tr
                                                    key={def.key}
                                                    className={
                                                        def.key === "cap"
                                                            ? "bg-blue-50/70 dark:bg-blue-950/30"
                                                            : ""
                                                    }
                                                >
                                                    <td className="border border-slate-300 dark:border-gray-700 px-2 py-1 font-bold text-slate-800 dark:text-gray-100 whitespace-nowrap">
                                                        {def.label}
                                                    </td>
                                                    {COMP_FIELDS.map(
                                                        ([field, type]) => {
                                                            const isAuto =
                                                                field ===
                                                                    "code_no" ||
                                                                field ===
                                                                    "grav";
                                                            const isCompd =
                                                                field ===
                                                                "compd";
                                                            return (
                                                                <td
                                                                    key={field}
                                                                    className="border border-slate-300 dark:border-gray-700 px-1 py-1"
                                                                >
                                                                    <input
                                                                        type={
                                                                            type
                                                                        }
                                                                        step={
                                                                            type ===
                                                                            "number"
                                                                                ? "any"
                                                                                : undefined
                                                                        }
                                                                        list={
                                                                            isCompd
                                                                                ? "master-compd-list"
                                                                                : undefined
                                                                        }
                                                                        placeholder={
                                                                            isCompd
                                                                                ? "Pilih / ketik..."
                                                                                : undefined
                                                                        }
                                                                        title={
                                                                            field ===
                                                                            "grav"
                                                                                ? "Terisi otomatis dari SPGR Master Compound (Z)"
                                                                                : undefined
                                                                        }
                                                                        readOnly={
                                                                            isAuto
                                                                        }
                                                                        tabIndex={
                                                                            isAuto
                                                                                ? -1
                                                                                : undefined
                                                                        }
                                                                        value={
                                                                            c[
                                                                                field
                                                                            ] ??
                                                                            ""
                                                                        }
                                                                        onBlur={
                                                                            isCompd
                                                                                ? () =>
                                                                                      handleCompCodeBlur(
                                                                                          def.key,
                                                                                      )
                                                                                : undefined
                                                                        }
                                                                        onChange={(
                                                                            e,
                                                                        ) =>
                                                                            handleCompFieldChange(
                                                                                def.key,
                                                                                field,
                                                                                e
                                                                                    .target
                                                                                    .value,
                                                                            )
                                                                        }
                                                                        className={
                                                                            isAuto
                                                                                ? autoInputBase
                                                                                : inputBase
                                                                        }
                                                                    />
                                                                </td>
                                                            );
                                                        },
                                                    )}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    {/* ============================================================
                        SECTION 3: PROFIL LEBAR TOTAL, CAP GA, GROOVE & MARKING
                       ============================================================ */}
                    <div className="bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-700 rounded-lg overflow-hidden shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-gray-900/60 border-b border-slate-300 dark:border-gray-700">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-gray-100">
                                    3. Profil Lebar Total, CAP GA, Groove &amp;
                                    Marking
                                </h3>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-700 text-blue-700 dark:text-blue-300">
                                    {isSym
                                        ? "Input Setengah (CL → Ujung Kanan)"
                                        : "Input Penuh (Ujung Kiri → Ujung Kanan)"}
                                </span>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-gray-700 border border-slate-300 dark:border-gray-600 text-slate-700 dark:text-gray-200">
                                    Total: {outerDerived.totalWidthDisplay} mm
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-gray-400">
                                    {outerDerived.wtSummaryText} (Bisa Paste
                                    dari Excel)
                                </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                                {!isSym && (
                                    <button
                                        type="button"
                                        onClick={handleMirrorLeftToRight}
                                        className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-400 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-slate-100 dark:hover:bg-gray-600 text-slate-800 dark:text-gray-100 transition"
                                    >
                                        Mirror Kiri → Kanan
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleAddOuterSegment}
                                    className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white transition"
                                >
                                    + Segmen
                                </button>
                            </div>
                        </div>

                        <div className="p-2.5 space-y-3">
                            {/* Matriks Horizontal Profil Kontur */}
                            <div
                                ref={outerWrapRef}
                                className="overflow-x-auto"
                            >
                                <table className="w-max border-separate border-spacing-0 text-xs">
                                    <thead>
                                        <tr>
                                            <th className="sticky left-0 z-10 min-w-[126px] text-left px-2 py-1 font-bold bg-slate-100 dark:bg-gray-900 border border-slate-300 dark:border-gray-700 shadow-[2px_0_3px_-1px_rgba(0,0,0,0.08)]">
                                                Titik Kontur
                                            </th>
                                            {state.cap_gas.map((_, i) => {
                                                const isWtPt =
                                                    cs > 0 &&
                                                    ((!isSym && i < idxL) ||
                                                        i > idxR);
                                                const isShPt =
                                                    cs > 0 &&
                                                    (i === idxR ||
                                                        (!isSym && i === idxL));
                                                let lbl = `#${i}`;
                                                if (i === 0)
                                                    lbl = isSym
                                                        ? "#0 (CL)"
                                                        : cs > 0
                                                          ? "#0 (WT L)"
                                                          : "#0 (Kiri)";
                                                else if (i === nSeg)
                                                    lbl = `#${i}${cs > 0 ? " (WT R)" : " (Kanan)"}`;
                                                else if (isShPt)
                                                    lbl = `#${i} (Bahu)`;

                                                const thBg = isShPt
                                                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200"
                                                    : isWtPt
                                                      ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300"
                                                      : "bg-slate-50 dark:bg-gray-900 text-slate-700 dark:text-gray-300";

                                                return (
                                                    <th
                                                        key={i}
                                                        className={`group relative min-w-[68px] px-1.5 py-1 font-bold border-y border-r border-slate-300 dark:border-gray-700 text-center whitespace-nowrap ${thBg}`}
                                                    >
                                                        <span>{lbl}</span>
                                                        {i > 0 && (
                                                            <button
                                                                type="button"
                                                                tabIndex={-1}
                                                                title={`Hapus segmen #${i}`}
                                                                onClick={() =>
                                                                    handleRemoveOuterSegment(
                                                                        i,
                                                                    )
                                                                }
                                                                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded bg-red-100 hover:bg-red-600 text-red-600 hover:text-white text-[11px] font-bold leading-none opacity-0 group-hover:opacity-100 transition"
                                                            >
                                                                &times;
                                                            </button>
                                                        )}
                                                    </th>
                                                );
                                            })}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {/* Baris 1: Total Width (mm) */}
                                        <tr>
                                            <td className="sticky left-0 z-10 min-w-[126px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700 shadow-[2px_0_3px_-1px_rgba(0,0,0,0.08)]">
                                                Total Width (mm)
                                            </td>
                                            {state.cap_gas.map((_, i) => {
                                                if (i === 0) {
                                                    return (
                                                        <td
                                                            key={i}
                                                            className={`px-1 py-1 text-center font-bold border-r border-b border-slate-300 dark:border-gray-700 ${autoCellCls}`}
                                                        >
                                                            0
                                                        </td>
                                                    );
                                                }
                                                const isWtSeg =
                                                    cs > 0 &&
                                                    ((!isSym &&
                                                        i >= 1 &&
                                                        i <= idxL) ||
                                                        i > idxR);
                                                return (
                                                    <td
                                                        key={i}
                                                        className={`px-1 py-1 text-center border-r border-b border-slate-300 dark:border-gray-700 ${
                                                            isWtSeg
                                                                ? "bg-emerald-50/70 dark:bg-emerald-950/20"
                                                                : ""
                                                        }`}
                                                    >
                                                        <input
                                                            type="number"
                                                            step="any"
                                                            min="0.1"
                                                            value={
                                                                state.segments[
                                                                    i - 1
                                                                ] ?? ""
                                                            }
                                                            onFocus={(e) =>
                                                                e.target.select()
                                                            }
                                                            onPaste={(e) =>
                                                                handleOuterPaste(
                                                                    e,
                                                                    "segments",
                                                                    i - 1,
                                                                )
                                                            }
                                                            onChange={(e) =>
                                                                updateState(
                                                                    (st) => {
                                                                        st.segments[
                                                                            i -
                                                                                1
                                                                        ] =
                                                                            e.target.value;
                                                                    },
                                                                )
                                                            }
                                                            className={
                                                                numCompact
                                                            }
                                                        />
                                                    </td>
                                                );
                                            })}
                                        </tr>

                                        {/* Baris 2: Cap Tread GA (mm) */}
                                        <tr>
                                            <td className="sticky left-0 z-10 min-w-[126px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700 shadow-[2px_0_3px_-1px_rgba(0,0,0,0.08)]">
                                                Cap Tread GA (mm)
                                            </td>
                                            {state.cap_gas.map((ga, i) => {
                                                const isTipL =
                                                    cs > 0 && !isSym && i === 0;
                                                const isTipR =
                                                    cs > 0 && i === nSeg;
                                                const isMidWt =
                                                    cs > 0 &&
                                                    ((!isSym &&
                                                        i > 0 &&
                                                        i < idxL) ||
                                                        (i > idxR &&
                                                            i < nSeg));

                                                if (isTipL || isTipR) {
                                                    return (
                                                        <td
                                                            key={i}
                                                            title="Diambil otomatis dari GA WT (Bagian 2)"
                                                            className="px-1 py-1 text-center font-bold text-[11.5px] bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-r border-b border-slate-300 dark:border-gray-700"
                                                        >
                                                            {(
                                                                parseFloat(
                                                                    state.wt_tip_ga,
                                                                ) || 0
                                                            ).toFixed(1)}
                                                        </td>
                                                    );
                                                }
                                                if (isMidWt) {
                                                    return (
                                                        <td
                                                            key={i}
                                                            title="Otomatis ditarik lurus dari Bahu ke Ujung WT"
                                                            className="px-1 py-1 text-center text-[11.5px] bg-emerald-50 dark:bg-emerald-950/30 text-slate-400 border-r border-b border-slate-300 dark:border-gray-700"
                                                        >
                                                            —
                                                        </td>
                                                    );
                                                }

                                                return (
                                                    <td
                                                        key={i}
                                                        className="px-1 py-1 text-center border-r border-b border-slate-300 dark:border-gray-700"
                                                    >
                                                        <input
                                                            type="number"
                                                            step="any"
                                                            min="0"
                                                            value={ga ?? ""}
                                                            onFocus={(e) =>
                                                                e.target.select()
                                                            }
                                                            onPaste={(e) =>
                                                                handleOuterPaste(
                                                                    e,
                                                                    "cap_gas",
                                                                    i,
                                                                )
                                                            }
                                                            onChange={(e) =>
                                                                updateState(
                                                                    (st) => {
                                                                        st.cap_gas[
                                                                            i
                                                                        ] =
                                                                            e.target.value;
                                                                    },
                                                                )
                                                            }
                                                            className={
                                                                numCompact
                                                            }
                                                        />
                                                    </td>
                                                );
                                            })}
                                        </tr>

                                        {/* Baris 3: Total GA (Otomatis) */}
                                        <tr>
                                            <td className="sticky left-0 z-10 min-w-[126px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700 shadow-[2px_0_3px_-1px_rgba(0,0,0,0.08)]">
                                                Total GA (auto)
                                            </td>
                                            {outerDerived.totCells.map(
                                                (cell, i) => {
                                                    const cls =
                                                        cell.kind === "wt_tip"
                                                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold"
                                                            : cell.kind ===
                                                                "wt_mid"
                                                              ? "bg-emerald-50 dark:bg-emerald-950/30 text-slate-500 italic"
                                                              : `${autoCellCls} font-bold`;
                                                    return (
                                                        <td
                                                            key={i}
                                                            title={cell.title}
                                                            className={`px-1 py-1 text-center text-[11.5px] border-r border-b border-slate-300 dark:border-gray-700 ${cls}`}
                                                        >
                                                            {cell.text}
                                                        </td>
                                                    );
                                                },
                                            )}
                                        </tr>

                                        {/* Baris 4: X Kumulatif (mm) */}
                                        <tr>
                                            <td className="sticky left-0 z-10 min-w-[126px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700 shadow-[2px_0_3px_-1px_rgba(0,0,0,0.08)]">
                                                X Kum. (mm)
                                            </td>
                                            {outerDerived.displayXs.map(
                                                (xv, i) => (
                                                    <td
                                                        key={i}
                                                        className={`px-1 py-1 text-center font-bold text-[11.5px] border-r border-b border-slate-300 dark:border-gray-700 ${autoCellCls}`}
                                                    >
                                                        {i === 0
                                                            ? 0
                                                            : xv !== null
                                                              ? xv
                                                              : "-"}
                                                    </td>
                                                ),
                                            )}
                                        </tr>
                                    </tbody>
                                </table>
                            </div>

                            {/* Panel Groove & Marking (Sejajar 1 Baris + Border Masing-Masing) */}
                            <div className="border border-slate-300 dark:border-gray-700 border-l-4 border-l-red-600 rounded-md p-2.5 bg-slate-50/60 dark:bg-gray-900/40 space-y-2">
                                {/* Header bersama + 1 Kontrol Posisi */}
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-gray-700">
                                    <div className="flex flex-wrap items-center gap-3">
                                        <span className="font-bold text-xs text-slate-900 dark:text-gray-100">
                                            Groove &amp; Marking
                                        </span>
                                        <div className="inline-flex items-center gap-1.5">
                                            <span className="text-[11px] font-bold text-slate-600 dark:text-gray-300">
                                                Posisi:
                                            </span>
                                            <select
                                                value={mk.side ?? "right"}
                                                onChange={(e) =>
                                                    updateState(
                                                        (st) => {
                                                            st.marking.side =
                                                                e.target.value;
                                                        },
                                                        { triggerLive: false },
                                                    )
                                                }
                                                className="h-6 py-0 pl-2 pr-7 text-xs leading-tight border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100"
                                            >
                                                <option value="right">
                                                    Kanan CL
                                                </option>
                                                <option value="left">
                                                    Kiri CL
                                                </option>
                                            </select>
                                        </div>
                                    </div>
                                    <span className="text-[11px] text-slate-500 dark:text-gray-400">
                                        Acuan titik tengah (G1 dari CL, G2 dari
                                        G1 | M1 dari CL, M2 dari M1, M3 dari M2
                                        — maks. 80 mm)
                                    </span>
                                </div>

                                {/* Peringatan Tabrakan Groove vs Marking & Batas Skala */}
                                {gmAnalysis.collisions.length > 0 && (
                                    <div className="p-2 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-400 text-red-800 dark:text-red-200 text-xs">
                                        <strong>
                                            Peringatan! Posisi Marking masuk ke
                                            area Groove:
                                        </strong>
                                        <ul className="mt-1 pl-4 list-disc">
                                            {gmAnalysis.collisions.map(
                                                (msg, i) => (
                                                    <li key={i}>{msg}</li>
                                                ),
                                            )}
                                        </ul>
                                    </div>
                                )}
                                {gmAnalysis.warnings.length > 0 && (
                                    <div className="p-2 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-400 text-amber-900 dark:text-amber-200 text-xs">
                                        {gmAnalysis.warnings.join(" ")}
                                    </div>
                                )}

                                {/* 1 Baris Horizontal: Box Groove (Kiri) + Box Marking (Kanan) */}
                                <div className="flex flex-wrap items-stretch gap-2.5">
                                    {/* Box 1: Groove */}
                                    <div className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded-md p-2 space-y-1.5">
                                        <label className="inline-flex items-center gap-1.5 font-bold text-xs cursor-pointer text-slate-900 dark:text-gray-100">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(
                                                    mk.groove?.enabled,
                                                )}
                                                onChange={(e) =>
                                                    updateState(
                                                        (st) => {
                                                            st.marking.groove.enabled =
                                                                e.target.checked
                                                                    ? 1
                                                                    : 0;
                                                        },
                                                        { triggerLive: false },
                                                    )
                                                }
                                                className="rounded border-slate-400 text-blue-600"
                                            />
                                            Groove
                                        </label>

                                        <div
                                            className={`flex flex-wrap items-start gap-2 transition-opacity ${
                                                !mk.groove?.enabled
                                                    ? "opacity-45 pointer-events-none"
                                                    : ""
                                            }`}
                                        >
                                            {/* Width (mm) */}
                                            <div className="w-[78px]">
                                                <label className="block text-[10.5px] font-bold text-slate-600 dark:text-gray-300 mb-0.5">
                                                    Width (mm)
                                                </label>
                                                <input
                                                    type="number"
                                                    step="any"
                                                    min="0"
                                                    placeholder="0"
                                                    value={
                                                        mk.groove?.width ?? ""
                                                    }
                                                    onFocus={(e) =>
                                                        e.target.select()
                                                    }
                                                    onChange={(e) =>
                                                        updateState(
                                                            (st) => {
                                                                st.marking.groove.width =
                                                                    e.target.value;
                                                            },
                                                            {
                                                                triggerLive: false,
                                                            },
                                                        )
                                                    }
                                                    className={`${inputBase} text-center`}
                                                />
                                                <div className="text-[10px] text-slate-400 mt-0.5">
                                                    G1 &amp; G2
                                                </div>
                                            </div>

                                            {/* Groove 1 & Groove 2 */}
                                            {(mk.groove?.slots || []).map(
                                                (gSlot, idx) => (
                                                    <div
                                                        key={idx}
                                                        className="w-[92px]"
                                                    >
                                                        <label className="block text-[10.5px] font-bold text-slate-600 dark:text-gray-300 mb-0.5">
                                                            Groove {idx + 1}
                                                        </label>
                                                        <input
                                                            type="number"
                                                            step="any"
                                                            min="0"
                                                            placeholder="0"
                                                            value={
                                                                gSlot.distance ??
                                                                ""
                                                            }
                                                            onFocus={(e) =>
                                                                e.target.select()
                                                            }
                                                            onChange={(e) =>
                                                                updateState(
                                                                    (st) => {
                                                                        st.marking.groove.slots[
                                                                            idx
                                                                        ].distance =
                                                                            e.target.value;
                                                                    },
                                                                    {
                                                                        triggerLive: false,
                                                                    },
                                                                )
                                                            }
                                                            className={`${inputBase} text-center`}
                                                        />
                                                        <div
                                                            title={
                                                                gmAnalysis
                                                                    .grooveLabels[
                                                                    idx
                                                                ]
                                                            }
                                                            className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 truncate"
                                                        >
                                                            {compactPosLabel(
                                                                gmAnalysis
                                                                    .grooveLabels[
                                                                    idx
                                                                ],
                                                            )}
                                                        </div>
                                                    </div>
                                                ),
                                            )}
                                        </div>
                                    </div>

                                    {/* Box 2: Marking */}
                                    <div className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded-md p-2 space-y-1.5">
                                        <label className="inline-flex items-center gap-1.5 font-bold text-xs cursor-pointer text-slate-900 dark:text-gray-100">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(mk.enabled)}
                                                onChange={(e) =>
                                                    updateState(
                                                        (st) => {
                                                            st.marking.enabled =
                                                                e.target.checked
                                                                    ? 1
                                                                    : 0;
                                                        },
                                                        { triggerLive: false },
                                                    )
                                                }
                                                className="rounded border-slate-400 text-blue-600"
                                            />
                                            Marking
                                        </label>

                                        <div
                                            className={`flex flex-wrap items-start gap-2.5 transition-opacity ${
                                                !mk.enabled
                                                    ? "opacity-45 pointer-events-none"
                                                    : ""
                                            }`}
                                        >
                                            {(mk.slots || []).map(
                                                (slot, idx) => {
                                                    const isCollided =
                                                        gmAnalysis.collidedMarkingSlots.has(
                                                            idx + 1,
                                                        );
                                                    return (
                                                        <div
                                                            key={idx}
                                                            className={`rounded ${
                                                                isCollided
                                                                    ? "ring-1 ring-red-500 bg-red-50/60 dark:bg-red-950/30 p-1 -m-1"
                                                                    : ""
                                                            }`}
                                                        >
                                                            <div className="flex items-center justify-between gap-2 mb-0.5">
                                                                <label className="text-[10.5px] font-bold text-slate-600 dark:text-gray-300">
                                                                    Marking{" "}
                                                                    {idx + 1}
                                                                </label>
                                                                <span
                                                                    className={`text-[10px] font-semibold ${
                                                                        isCollided
                                                                            ? "text-red-600"
                                                                            : "text-slate-500 dark:text-gray-400"
                                                                    }`}
                                                                >
                                                                    {compactPosLabel(
                                                                        gmAnalysis
                                                                            .markingLabels[
                                                                            idx
                                                                        ],
                                                                    )}
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center gap-1">
                                                                <input
                                                                    type="number"
                                                                    step="any"
                                                                    min="0"
                                                                    placeholder="0"
                                                                    value={
                                                                        slot.distance ??
                                                                        ""
                                                                    }
                                                                    onFocus={(
                                                                        e,
                                                                    ) =>
                                                                        e.target.select()
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        updateState(
                                                                            (
                                                                                st,
                                                                            ) => {
                                                                                st.marking.slots[
                                                                                    idx
                                                                                ].distance =
                                                                                    e.target.value;
                                                                            },
                                                                            {
                                                                                triggerLive: false,
                                                                            },
                                                                        )
                                                                    }
                                                                    className="w-[54px] h-6 px-1 py-0.5 text-xs text-center border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30"
                                                                />
                                                                <select
                                                                    value={
                                                                        slot.color ??
                                                                        "MERAH"
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        updateState(
                                                                            (
                                                                                st,
                                                                            ) => {
                                                                                st.marking.slots[
                                                                                    idx
                                                                                ].color =
                                                                                    e.target.value;
                                                                            },
                                                                            {
                                                                                triggerLive: false,
                                                                            },
                                                                        )
                                                                    }
                                                                    className="w-[92px] h-6 py-0 pl-1.5 pr-6 text-xs leading-tight border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100"
                                                                >
                                                                    {markingColors.map(
                                                                        (
                                                                            col,
                                                                        ) => (
                                                                            <option
                                                                                key={
                                                                                    col
                                                                                }
                                                                                value={
                                                                                    col
                                                                                }
                                                                            >
                                                                                {
                                                                                    col
                                                                                }
                                                                            </option>
                                                                        ),
                                                                    )}
                                                                </select>
                                                            </div>
                                                        </div>
                                                    );
                                                },
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ============================================================
                        SECTION 4: PRATINJAU KONTUR TREAD (LIVE SYNC)
                       ============================================================ */}
                    <div className="bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-700 rounded-lg overflow-hidden shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-gray-900/60 border-b border-slate-300 dark:border-gray-700">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-gray-100">
                                    4. Pratinjau Kontur Tread
                                </h3>
                                <div className="flex flex-wrap gap-1.5 text-[11.5px]">
                                    <span className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5">
                                        Total W:{" "}
                                        <strong>
                                            {preview?.total_width || "0.0"}
                                        </strong>{" "}
                                        mm
                                    </span>
                                    <span className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5">
                                        Crown W:{" "}
                                        <strong>
                                            {preview?.crown_width || "0.0"}
                                        </strong>{" "}
                                        mm
                                    </span>
                                    {parseFloat(preview?.base_width || 0) >
                                        0 && (
                                        <span className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5">
                                            Base W:{" "}
                                            <strong>
                                                {preview.base_width}
                                            </strong>{" "}
                                            mm
                                        </span>
                                    )}
                                    {parseFloat(preview?.ut_width || 0) > 0 && (
                                        <span className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5">
                                            UT W:{" "}
                                            <strong>{preview.ut_width}</strong>{" "}
                                            mm
                                        </span>
                                    )}
                                    <span className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5">
                                        Total Area:{" "}
                                        <strong>
                                            {preview?.total_area_cm2 || "0.000"}
                                        </strong>{" "}
                                        cm&sup2;
                                    </span>
                                    <span className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5">
                                        Total Wt:{" "}
                                        <strong>
                                            {preview?.total_weight_kg ||
                                                "0.000"}
                                        </strong>{" "}
                                        kg
                                    </span>
                                    {parseFloat(
                                        preview?.antenna_area_cm2 || 0,
                                    ) > 0 && (
                                        <span className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5">
                                            Antena:{" "}
                                            <strong>
                                                {preview.antenna_area_cm2}
                                            </strong>{" "}
                                            cm&sup2;{" "}
                                            <span className="text-[10.5px] text-slate-500">
                                                (
                                                {preview.antenna_mode ===
                                                "standalone"
                                                    ? "Compd Terpisah"
                                                    : "Gabung UT"}
                                                )
                                            </span>
                                        </span>
                                    )}
                                </div>
                            </div>

                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800">
                                <span
                                    className={`w-2 h-2 rounded-full ${liveDotCls}`}
                                />
                                {liveStatus.text}
                            </span>
                        </div>

                        <div className="p-2.5">
                            {preview?.errors?.length > 0 && (
                                <div
                                    ref={errorBoxRef}
                                    className="mb-2.5 p-2.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-400 text-red-800 dark:text-red-300 text-xs"
                                >
                                    <strong>Periksa kembali input Anda:</strong>
                                    <ul className="mt-1 pl-4 list-disc">
                                        {preview.errors.map((err, i) => (
                                            <li key={i}>{err}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {preview?.warnings?.length > 0 && (
                                <div className="mb-2.5 p-2 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-400 text-amber-900 dark:text-amber-200 text-xs">
                                    {preview.warnings.join(" ")}
                                </div>
                            )}

                            {preview?.is_empty ? (
                                <div className="py-10 px-4 text-center border border-dashed border-slate-300 dark:border-gray-600 rounded-md bg-slate-50/70 dark:bg-gray-900/40 text-slate-500 dark:text-gray-400 text-xs">
                                    Lengkapi{" "}
                                    <strong>
                                        Total Width &amp; Cap Tread GA
                                    </strong>{" "}
                                    di atas untuk melihat pratinjau kontur dan
                                    perhitungan luas/berat secara langsung.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {/* Grafik Live Contour Full-Width */}
                                    <div
                                        className={`w-full border border-slate-200 dark:border-gray-700 rounded-md p-2 bg-white transition-opacity overflow-x-auto ${
                                            preview?.errors?.length
                                                ? "opacity-45"
                                                : ""
                                        }`}
                                        dangerouslySetInnerHTML={{
                                            __html: preview?.svg_preview || "",
                                        }}
                                    />

                                    {/* Tabel Ringkas di bawah grafik (gaya Sidewall) */}
                                    <div className="overflow-x-auto">
                                        <table className="w-auto border-collapse text-xs bg-white dark:bg-gray-900">
                                            <thead>
                                                <tr className="bg-slate-50 dark:bg-gray-800 text-slate-700 dark:text-gray-300">
                                                    <th className="border border-slate-300 dark:border-gray-700 px-2.5 py-1.5 text-left min-w-[160px]">
                                                        Komponen
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-2.5 py-1.5 text-right w-[95px]">
                                                        WIDTH (mm)
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-2.5 py-1.5 text-right w-[115px]">
                                                        Sec.Area (cm&sup2;)
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-2.5 py-1.5 text-right w-[105px]">
                                                        Volume (cc)
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-2.5 py-1.5 text-right w-[95px]">
                                                        Weight (kg)
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {(
                                                    preview?.summary_rows || []
                                                ).map((row, i) => (
                                                    <tr
                                                        key={i}
                                                        className="hover:bg-slate-50 dark:hover:bg-gray-800/60"
                                                    >
                                                        <td className="border border-slate-300 dark:border-gray-700 px-2.5 py-1 font-bold whitespace-nowrap">
                                                            {row.name}
                                                        </td>
                                                        <td className="border border-slate-300 dark:border-gray-700 px-2.5 py-1 text-right whitespace-nowrap">
                                                            {row.width_mm}
                                                        </td>
                                                        <td className="border border-slate-300 dark:border-gray-700 px-2.5 py-1 text-right whitespace-nowrap">
                                                            {row.sec_area_cm2}
                                                        </td>
                                                        <td className="border border-slate-300 dark:border-gray-700 px-2.5 py-1 text-right whitespace-nowrap">
                                                            {row.volume_cc}
                                                        </td>
                                                        <td className="border border-slate-300 dark:border-gray-700 px-2.5 py-1 text-right whitespace-nowrap">
                                                            {row.weight_kg}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </form>

                {/* ============================================================
                    SECTION 5: HASIL GENERATE LEMBAR CETAK A4 PORTRAIT
                   ============================================================ */}
                <div ref={sheetSectionRef} className="mt-4 print:mt-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2 print:hidden">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-gray-100">
                            5. Generate Tread (A4 Portrait — Penggaris Real 1:1
                            mm)
                        </h2>
                        <span className="text-[11px] text-slate-500 dark:text-gray-400">
                            Dialog Print browser: pilih{" "}
                            <strong>Paper: A4 Portrait</strong>,{" "}
                            <strong>Scale: 100%</strong>, &amp; centang{" "}
                            <strong>Background graphics</strong>
                        </span>
                    </div>

                    <TreadSpecSheet sheet={sheet} />
                </div>
            </div>

            {/* Modal Find Data Tread (Database) */}
            <TreadSpecModal
                open={specModalOpen}
                onClose={() => setSpecModalOpen(false)}
                onStartFresh={() => {
                    setSpecModalOpen(false);
                    resetWorkspace(
                        "Form Tread siap untuk input DIE NO. & CODE NO. baru.",
                    );
                }}
                onLoad={handleLoadSpec}
                onDelete={handleDeleteSpec}
            />

            {/* Modal Export Excel Format A & Format B */}
            <TreadExportExcelModal
                open={exportModalOpen}
                onClose={() => setExportModalOpen(false)}
                state={state}
                onNotify={showToast}
            />

            {/* Daftar saran Master Compound (Z) aktif dari tabel TMCOMPD */}
            <datalist id="master-compd-list">
                {activeCompounds.map((item) => (
                    <option key={item.code_compd} value={item.code_compd}>
                        {item.description
                            ? `${item.description} (SPGR: ${item.spgr})`
                            : `SPGR: ${item.spgr}`}
                    </option>
                ))}
            </datalist>
        </DashboardLayout>
    );
}