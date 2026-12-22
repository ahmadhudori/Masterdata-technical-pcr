import { useEffect, useMemo, useRef, useState } from "react";
import { Head } from "@inertiajs/react";
import Swal from "sweetalert2";
import DashboardLayout from "@/Layouts/DashboardLayout";
import DbSpecModal from "./DbSpecModal";
import ExportExcelModal from "./ExportExcelModal";
import T107Sheet from "./T107Sheet";
import {
    ANCHOR_OPTIONS,
    buildCompSignature,
    buildDefaultBecComp,
    buildDefaultRcComp,
    buildDefaultWswComp,
    cloneDeep,
    createWorkspace,
    evalOuterGaAt,
    fmtNum,
    getActiveCompCount,
    getActiveOuterData,
    getAnchorOptionsForRow,
    getDieBase,
    isBlankVal,
    normalizeState,
    parseExcelMatrix,
    resolveCompXs,
    typeLabel,
} from "./sidewallUtils";

// ============================================================================
// KONSTANTA GLOBAL & KONFIGURASI UI
// ============================================================================

/** Notifikasi toast ringkas di pojok kanan bawah */
const Toast = Swal.mixin({
    toast: true,
    position: "bottom-end",
    showConfirmButton: false,
    timer: 2800,
    timerProgressBar: true,
});

/** Kelas warna badge sesuai mode penjangkaran (anchor_mode) compound */
const MODE_BADGE_CLASS = {
    left: "bg-pink-100 text-pink-800 border border-pink-300",
    right_cl: "bg-amber-100 text-amber-800 border border-amber-300",
    grid: "bg-indigo-100 text-indigo-800 border border-indigo-300",
    custom: "bg-emerald-100 text-emerald-800 border border-emerald-300",
};

/** Payload kosong untuk Section 5 saat form baru dibuka atau baru direset */
const EMPTY_PREVIEW = {
    is_empty: true,
    errors: [],
    total_width: "0.0",
    total_area_cm2: "0.000",
    non_ss_area_cm2: null,
    svg_preview: "",
    summary_rows: [],
};

/** Definisi kolom tabel Section 2 (Daftar Compd): [fieldKey, inputType] */
const COMP_TABLE_FIELDS = [
    ["name", "text"],
    ["code_no", "text"],
    ["compd", "text"],
    ["length", "number"],
    ["no", "number"],
    ["grav", "number"],
];

/** Definisi kolom tabel Non-Staining Sheet: [fieldKey, inputType, markRevision, placeholder] */
const NON_SS_FIELDS = [
    ["name", "text", false, ""],
    ["code_no", "text", false, "Contoh: Q522"],
    ["compd", "text", false, ""],
    ["length", "number", false, ""],
    ["no", "number", false, ""],
    ["grav", "number", true, ""],
    ["start_x", "number", true, ""],
    ["width", "number", true, ""],
    ["gauge", "number", true, ""],
];

/** Menentukan status badge Live Sync (idle / error / ok) dari payload preview */
function resolveLiveStatus(data) {
    if (data?.is_empty) return { mode: "idle", text: "Siap Input" };
    if (data?.errors?.length) return { mode: "error", text: "Periksa Input" };
    return { mode: "ok", text: "Live Sync" };
}

// ============================================================================
// KOMPONEN UTAMA: SidewallIndex
// ============================================================================

export default function SidewallIndex({
    defaultStates,
    initialPreview,
    initialT107,
    activeCompounds = [],
}) {
    // --- State ruang kerja mandiri (tab Black & tab White tidak saling menimpa) ---
    const [workspaces, setWorkspaces] = useState(() => ({
        black: createWorkspace(defaultStates, "black"),
        white: createWorkspace(defaultStates, "white"),
    }));
    const [activeType, setActiveType] = useState("black");

    // --- State hasil kalkulasi Section 5 (Preview) & Section 6 (Lembar T1-07) ---
    const [preview, setPreview] = useState(initialPreview);
    const [t107, setT107] = useState(initialT107);
    const [liveStatus, setLiveStatus] = useState(() =>
        resolveLiveStatus(initialPreview),
    );

    // --- State kontrol proses & tampilan modal / lembar cetak ---
    const [saving, setSaving] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [dbModalOpen, setDbModalOpen] = useState(false);
    const [exportModalOpen, setExportModalOpen] = useState(false);
    const [sheetViewMode, setSheetViewMode] = useState("single");

    // --- Referensi timer debounce, pembatalan request, dan elemen DOM ---
    const liveTimerRef = useRef(null);
    const abortCtrlRef = useRef(null);
    const dieInputRef = useRef(null);
    const codeInputRef = useRef(null);
    const errorBoxRef = useRef(null);
    const t107SectionRef = useRef(null);
    const outerWrapRef = useRef(null);

    // --- Shortcut ruang kerja & state yang sedang aktif ---
    const ws = workspaces[activeType];
    const state = ws.state;
    const isWhite = activeType === "white";

    /** Peta lookup cepat Master Compound aktif (UPPERCASE CODE -> { code_compd, description, spgr }) */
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

    /** Menampilkan toast singkat di pojok kanan bawah */
    const showToast = (title, icon = "info") => {
        Toast.fire({ icon, title });
    };

    // ------------------------------------------------------------------------
    // EFFECT GLOBAL: Mencegah perubahan angka tak sengaja via panah/scroll
    // ------------------------------------------------------------------------
    useEffect(() => {
        const onKeyDown = (e) => {
            const isArrow = e.key === "ArrowUp" || e.key === "ArrowDown";
            const isNumInput =
                e.target?.tagName === "INPUT" && e.target?.type === "number";
            if (isArrow && isNumInput) e.preventDefault();
        };

        const onWheel = () => {
            if (document.activeElement?.type === "number")
                document.activeElement.blur();
        };

        document.addEventListener("keydown", onKeyDown);
        document.addEventListener("wheel", onWheel, { passive: true });
        return () => {
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("wheel", onWheel);
        };
    }, []);

    // ------------------------------------------------------------------------
    // KOMUNIKASI API: Live Preview (Section 5) & Sync All (Section 5 + 6)
    // ------------------------------------------------------------------------

    /** Menjadwalkan pembaruan Live Preview dengan jeda debounce */
    const scheduleLivePreview = (nextState, delay = 200) => {
        setLiveStatus({ mode: "syncing", text: "Menghitung..." });
        clearTimeout(liveTimerRef.current);
        liveTimerRef.current = setTimeout(
            () => fetchLivePreview(nextState),
            delay,
        );
    };

    /** Mengambil kalkulasi & grafik SVG pratinjau dari server */
    const fetchLivePreview = async (payloadState) => {
        if (abortCtrlRef.current) abortCtrlRef.current.abort();
        abortCtrlRef.current = new AbortController();

        try {
            const { data } = await window.axios.post(
                route("order-die-sidewall.live-preview"),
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

    /** Menyelaraskan Section 5 (Preview) dan Section 6 (T1-07) sekaligus */
    const syncAllOutputs = async (payloadState) => {
        clearTimeout(liveTimerRef.current);
        if (abortCtrlRef.current) abortCtrlRef.current.abort();
        abortCtrlRef.current = new AbortController();
        setLiveStatus({ mode: "syncing", text: "Menghitung..." });

        try {
            const { data } = await window.axios.post(
                route("order-die-sidewall.sync-all"),
                payloadState,
                { signal: abortCtrlRef.current.signal },
            );
            setPreview(data);
            if (data.t107) setT107(data.t107);
            setLiveStatus(resolveLiveStatus(data));
        } catch (err) {
            if (err.code !== "ERR_CANCELED" && err.name !== "CanceledError") {
                setLiveStatus({ mode: "error", text: "Gagal Sync" });
            }
        }
    };

    // ------------------------------------------------------------------------
    // HELPER MUTASI STATE: Update ruang kerja aktif + auto-revisi DIE NO.
    // ------------------------------------------------------------------------
    const updateActiveState = (mutator, options = {}) => {
        const {
            markRevision = false,
            liveDelay = 200,
            triggerLive = true,
        } = options;

        let revisionBumpedTo = null;
        const nextWs = cloneDeep(workspaces[activeType]);
        mutator(nextWs.state, nextWs);

        // Naikkan revisi DIE NO. otomatis jika mengubah Width/GA/GRAV pada data tersimpan
        const currentDieUpper = (nextWs.state.meta.die_no || "")
            .trim()
            .toUpperCase();
        const loadedDieUpper = (nextWs.loadedDieNo || "").toUpperCase();
        const shouldBumpRev =
            markRevision &&
            nextWs.loadedDieNo &&
            nextWs.suggestedNextDieNo &&
            currentDieUpper === loadedDieUpper;

        if (shouldBumpRev) {
            nextWs.state.meta.die_no = nextWs.suggestedNextDieNo;
            nextWs.combinedT107 = null;
            revisionBumpedTo = nextWs.suggestedNextDieNo;
        }

        setWorkspaces((prev) => ({ ...prev, [activeType]: nextWs }));

        if (revisionBumpedTo) {
            setSheetViewMode("single");
            showToast(
                `Perubahan terdeteksi — DIE NO. otomatis naik ke ${revisionBumpedTo}.`,
                "info",
            );
        }

        if (triggerLive) scheduleLivePreview(nextWs.state, liveDelay);
        return nextWs.state;
    };

    // ------------------------------------------------------------------------
    // HANDLER SECTION 1: Mode Black/White, Header, Generate, Reset, DB, JSON
    // ------------------------------------------------------------------------

    /** Berpindah antara tab Black Sidewall dan White Sidewall */
    const handleSwitchMode = (target) => {
        const nextType = target === "white" ? "white" : "black";
        if (nextType === activeType) return;

        setActiveType(nextType);
        setSheetViewMode(
            workspaces[nextType].combinedT107 ? "combined" : "single",
        );
        syncAllOutputs(workspaces[nextType].state);
    };

    /** Mengubah DIE NO. di header; lepas status edit/gabungan jika seri DIE berubah */
    const handleDieNoChange = (val) => {
        let clearedCombined = false;

        updateActiveState(
            (st, w) => {
                st.meta.die_no = val;

                if (w.loadedDieNo) {
                    const isBaseChanged =
                        val.trim() === "" ||
                        getDieBase(val) !== getDieBase(w.loadedDieNo);
                    if (isBaseChanged) {
                        w.loadedRecordId = null;
                        w.loadedDieNo = null;
                        w.loadedCodeNo = null;
                        w.suggestedNextDieNo = null;
                        w.loadedCompSig = null;
                    }
                }

                const combinedDieUpper = (
                    w.combinedT107?.die_no || ""
                ).toUpperCase();
                if (
                    w.combinedT107 &&
                    val.trim().toUpperCase() !== combinedDieUpper
                ) {
                    w.combinedT107 = null;
                    clearedCombined = true;
                }
            },
            { triggerLive: false },
        );

        if (clearedCombined) setSheetViewMode("single");
    };

    /** Mengubah CODE NO. di header dan menyinkronkan ke Daftar Compd (kecuali Non-SS) */
    const handleCodeNoChange = (val) => {
        const trimmed = val.trim();
        updateActiveState(
            (st) => {
                st.meta.code_no = val;
                st.components.forEach((c) => {
                    c.code_no = trimmed;
                });
                // Non-Staining Sheet berdiri sendiri sehingga st.non_ss.code_no tidak ditimpa
            },
            { liveDelay: 250 },
        );
    };

    /** Menghasilkan lembar spesifikasi T1-07 (Section 6) berdasarkan input saat ini */
    const handleGenerateT107 = async (scrollToResult = true) => {
        setGenerating(true);
        try {
            const { data } = await window.axios.post(
                route("order-die-sidewall.generate-t107"),
                state,
            );
            if (data.t107) {
                setT107(data.t107);
                setSheetViewMode("single");
            }

            if (data.errors?.length) {
                await fetchLivePreview(state);
                showToast("Periksa peringatan input terlebih dahulu.", "error");
                errorBoxRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                });
            } else if (scrollToResult) {
                showToast(
                    `Lembar Sidewall berhasil diperbarui (${data.generated_at}).`,
                    "success",
                );
                t107SectionRef.current?.scrollIntoView({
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

    /** Mereset ruang kerja aktif ke template kosong default (10/4/3/5 segmen) */
    const resetActiveWorkspace = (toastMsg) => {
        const fresh = createWorkspace(defaultStates, activeType);
        setWorkspaces((prev) => ({ ...prev, [activeType]: fresh }));
        setSheetViewMode("single");
        syncAllOutputs(fresh.state);
        setTimeout(() => dieInputRef.current?.focus(), 40);
        if (toastMsg) showToast(toastMsg, "info");
    };

    /** Konfirmasi sebelum membatalkan input atau sesi edit data */
    const handleCancelSpec = async () => {
        const lbl = typeLabel(activeType);
        let text = `Reset seluruh isian form ${lbl} ke kondisi awal (Input Baru)?`;
        if (ws.loadedDieNo)
            text = `Batalkan sesi edit data "${ws.loadedDieNo} [${lbl}]" dan kembali ke form Input Baru?`;
        else if (ws.referenceFromDieNo)
            text = `Batalkan salinan referensi dari "${ws.referenceFromDieNo}" dan kosongkan form ${lbl}?`;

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
        resetActiveWorkspace(`Dibatalkan — form ${lbl} kembali ke Input Baru.`);
    };

    /** Menyimpan data ke DB, mereset form input ke kosong, dan mempertahankan Section 6 siap cetak */
    const handleSaveToDatabase = async () => {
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

        // Soft warning bila daftar compound berubah namun CODE NO. masih sama
        if (ws.loadedCompSig !== null && ws.loadedCodeNo !== null) {
            const isCompChanged =
                buildCompSignature(state) !== ws.loadedCompSig;
            const isSameCode =
                codeNo.toUpperCase() === ws.loadedCodeNo.trim().toUpperCase();
            if (isCompChanged && isSameCode) {
                const warnRes = await Swal.fire({
                    title: "Peringatan Revisi",
                    html: `Terdapat perubahan pada <b>Daftar COMPD</b>, tetapi CODE NO. masih sama (<b>${codeNo}</b>).<br><br>Biasanya perubahan compound menggunakan CODE NO. dan seri DIE NO. baru. Tetap lanjutkan simpan?`,
                    icon: "warning",
                    showCancelButton: true,
                    confirmButtonColor: "#059669",
                    confirmButtonText: "Tetap Simpan",
                    cancelButtonText: "Batal",
                });
                if (!warnRes.isConfirmed) return;
            }
        }

        setSaving(true);
        try {
            const { data } = await window.axios.post(
                route("order-die-sidewall.specs.store"),
                state,
            );
            const combined = data.combined_t107 || null;
            const savedDieUpper = (data.saved.die_no || "")
                .trim()
                .toUpperCase();

            // Reset form aktif ke default kosong, namun simpan combinedT107 agar Section 6 siap dicetak
            const freshWs = createWorkspace(defaultStates, activeType);
            freshWs.combinedT107 = combined;

            setWorkspaces((prev) => {
                const updated = cloneDeep(prev);
                updated[activeType] = freshWs;

                const otherType = activeType === "white" ? "black" : "white";
                const otherDieUpper = (updated[otherType].loadedDieNo || "")
                    .trim()
                    .toUpperCase();
                if (otherDieUpper === savedDieUpper)
                    updated[otherType].combinedT107 = combined;

                return updated;
            });

            // Pertahankan hasil terbaru di Section 6 agar user dapat langsung klik Cetak
            if (data.t107) setT107(data.t107);
            setSheetViewMode(combined ? "combined" : "single");

            // Kembalikan Section 5 ke status kosong bersih mengikuti form baru
            clearTimeout(liveTimerRef.current);
            if (abortCtrlRef.current) abortCtrlRef.current.abort();
            setPreview(EMPTY_PREVIEW);
            setLiveStatus({ mode: "idle", text: "Siap Input" });

            const msg = combined
                ? `DIE NO. ${data.saved.die_no} tersimpan. Form direset & mode cetak Gabungan siap dicetak.`
                : `DIE NO. ${data.saved.die_no} [${typeLabel(activeType)}] tersimpan. Form direset & hasil siap dicetak.`;
            showToast(msg, "success");
        } catch (err) {
            showToast(
                err?.response?.data?.message ||
                    err.message ||
                    "Gagal menyimpan ke database.",
                "error",
            );
        } finally {
            setSaving(false);
        }
    };

    /** Menyusun objek ruang kerja dari 1 record database (mode Edit atau Referensi) */
    const buildWorkspaceFromRecord = (
        sp,
        asReference = false,
        combined = null,
    ) => {
        const targetType = sp.sidewall_type === "white" ? "white" : "black";
        const nextState = normalizeState(
            {
                sidewall_type: targetType,
                meta: { die_no: sp.meta.die_no, code_no: sp.meta.code_no },
                segments: sp.segments,
                gauges: sp.gauges,
                components: sp.components,
                non_ss: sp.non_ss,
            },
            targetType,
            defaultStates,
        );

        const nextWs = {
            state: nextState,
            loadedRecordId: null,
            loadedDieNo: null,
            loadedCodeNo: null,
            suggestedNextDieNo: null,
            loadedCompSig: null,
            referenceFromDieNo: null,
            combinedT107: asReference ? null : combined,
        };

        if (asReference) {
            // Mode Referensi: kosongkan identitas DIE NO. & CODE NO. agar diisi baru
            nextState.meta.die_no = "";
            nextState.meta.code_no = "";
            nextState.components.forEach((c) => {
                c.code_no = "";
            });
            if (nextState.non_ss) nextState.non_ss.code_no = "";
            nextWs.referenceFromDieNo =
                sp.meta.die_no || sp.meta.code_no || "#" + sp.record_id;
        } else {
            nextWs.loadedRecordId = sp.record_id;
            nextWs.loadedDieNo = sp.meta.die_no;
            nextWs.loadedCodeNo = sp.meta.code_no;
            nextWs.suggestedNextDieNo = sp.next_die_no;
            nextWs.loadedCompSig = buildCompSignature(nextState);
        }

        return { targetType, nextWs };
    };

    /** Memuat spesifikasi dari database (otomatis memuat pasangan Black & White bila tersedia) */
    const handleLoadFromDatabase = async (id, asReference = false) => {
        try {
            const { data } = await window.axios.get(
                route("order-die-sidewall.specs.show", id),
            );
            const combined = asReference ? null : data.combined_t107 || null;
            const { targetType, nextWs } = buildWorkspaceFromRecord(
                data.spec,
                asReference,
                combined,
            );
            const otherType = targetType === "white" ? "black" : "white";
            const partnerSpec =
                !asReference && data.partner_spec ? data.partner_spec : null;

            setWorkspaces((prev) => {
                const updated = { ...prev, [targetType]: nextWs };

                if (partnerSpec) {
                    // Pasangan ditemukan: langsung muat sisi lawan agar bisa pindah tab tanpa Find ulang
                    updated[otherType] = buildWorkspaceFromRecord(
                        partnerSpec,
                        false,
                        combined,
                    ).nextWs;
                } else if (!asReference && prev[otherType].loadedRecordId) {
                    // Hanya 1 sisi: bersihkan data tersimpan lama di tab lawan agar tidak tertukar DIE NO.
                    updated[otherType] = createWorkspace(
                        defaultStates,
                        otherType,
                    );
                }

                return updated;
            });

            setActiveType(targetType);
            setSheetViewMode(combined ? "combined" : "single");
            setDbModalOpen(false);
            await syncAllOutputs(nextWs.state);

            if (asReference) {
                setTimeout(() => dieInputRef.current?.focus(), 40);
                showToast(
                    `Referensi dari ${nextWs.referenceFromDieNo} dimuat ke ${typeLabel(targetType)}. Isi DIE NO. & CODE NO. baru.`,
                    "success",
                );
            } else if (partnerSpec) {
                const blackCode =
                    targetType === "black"
                        ? nextWs.loadedCodeNo
                        : partnerSpec.meta?.code_no;
                const whiteCode =
                    targetType === "white"
                        ? nextWs.loadedCodeNo
                        : partnerSpec.meta?.code_no;
                showToast(
                    `DIE NO. ${nextWs.loadedDieNo} dimuat lengkap: Black (${blackCode || "-"}) & White (${whiteCode || "-"}) — mode Gabungan aktif.`,
                    "success",
                );
            } else {
                showToast(
                    `DIE NO. ${nextWs.loadedDieNo} [${typeLabel(targetType)}] dimuat. Ubah Width/GA/GRAV. untuk naik revisi ke ${nextWs.suggestedNextDieNo}.`,
                    "success",
                );
            }
        } catch (err) {
            showToast(
                err?.response?.data?.message ||
                    err.message ||
                    "Gagal memuat data.",
                "error",
            );
        }
    };

    /** Menghapus data dari database serta menonaktifkan mode Gabungan bila pasangannya terhapus */
    const handleDeleteFromDatabase = async (id, label, deletedDieNo = "") => {
        const confirmRes = await Swal.fire({
            title: "Hapus Data Sidewall?",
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
                route("order-die-sidewall.specs.destroy", id),
            );

            const delDieUpper = (deletedDieNo || "").trim().toUpperCase();
            const activeCombinedDie = (ws.combinedT107?.die_no || "")
                .trim()
                .toUpperCase();
            const shouldClearActiveCombined =
                Boolean(ws.combinedT107) &&
                (ws.loadedRecordId === id ||
                    (delDieUpper !== "" && activeCombinedDie === delDieUpper));

            setWorkspaces((prev) => {
                const updated = cloneDeep(prev);
                ["black", "white"].forEach((k) => {
                    const isSameRecord = updated[k].loadedRecordId === id;
                    if (isSameRecord) {
                        updated[k].loadedRecordId = null;
                        updated[k].loadedDieNo = null;
                        updated[k].loadedCodeNo = null;
                        updated[k].suggestedNextDieNo = null;
                        updated[k].loadedCompSig = null;
                    }

                    const combinedDie = (updated[k].combinedT107?.die_no || "")
                        .trim()
                        .toUpperCase();
                    const isSameCombinedDie =
                        delDieUpper !== "" && combinedDie === delDieUpper;
                    if (
                        updated[k].combinedT107 &&
                        (isSameRecord || isSameCombinedDie)
                    ) {
                        updated[k].combinedT107 = null;
                    }
                });
                return updated;
            });

            if (shouldClearActiveCombined) setSheetViewMode("single");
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

    /** Mengekspor state ruang kerja aktif ke file JSON lokal */
    const handleExportJSON = () => {
        const blob = new Blob([JSON.stringify(state, null, 2)], {
            type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const fileBase = (
            state.meta.die_no ||
            state.meta.code_no ||
            "sidewall-spec"
        ).replace(/[^a-zA-Z0-9_-]+/g, "_");
        a.href = url;
        a.download = `${fileBase}_${activeType}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    /** Mengimpor file JSON lokal ke ruang kerja sesuai tipe sidewall di dalam file */
    const handleImportJSON = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(reader.result);
                if (
                    !parsed ||
                    !Array.isArray(parsed.gauges) ||
                    !Array.isArray(parsed.components)
                ) {
                    throw new Error("Format tidak sesuai");
                }

                const targetType =
                    parsed.sidewall_type === "white" ? "white" : "black";
                const normalized = normalizeState(
                    parsed,
                    targetType,
                    defaultStates,
                );

                setWorkspaces((prev) => ({
                    ...prev,
                    [targetType]: {
                        state: normalized,
                        loadedRecordId: null,
                        loadedDieNo: null,
                        loadedCodeNo: null,
                        suggestedNextDieNo: null,
                        loadedCompSig: null,
                        referenceFromDieNo: null,
                        combinedT107: null,
                    },
                }));
                setActiveType(targetType);
                setSheetViewMode("single");
                syncAllOutputs(normalized);
                showToast(
                    `File JSON berhasil dimuat ke ruang kerja ${typeLabel(targetType)}.`,
                    "success",
                );
            } catch {
                showToast("File JSON tidak valid.", "error");
            } finally {
                e.target.value = "";
            }
        };
        reader.readAsText(file);
    };

    // ------------------------------------------------------------------------
    // HANDLER SECTION 2: Preset, Tambah/Hapus Compound, & Edit Daftar Compd
    // ------------------------------------------------------------------------

    /** Menerapkan preset 1 / 2 / 3 compound pada mode Black Sidewall */
    const handleApplyBlackPreset = (count) => {
        updateActiveState(
            (st) => {
                const main =
                    st.components[0] ||
                    cloneDeep(defaultStates.black.components[0]);
                const existingRc =
                    st.components.find(
                        (c, i) => i > 0 && c.anchor_mode === "right_cl",
                    ) ||
                    st.components.find(
                        (c, i) =>
                            i > 0 && /^r(c|im)/i.test((c.name || "").trim()),
                    );
                const existingBec =
                    st.components.find(
                        (c, i) => i > 0 && c.anchor_mode === "left",
                    ) ||
                    st.components.find(
                        (c, i) => i > 0 && /^bec/i.test((c.name || "").trim()),
                    );

                if (count === 1) {
                    st.components = [main];
                } else if (count === 2) {
                    const rc = existingRc
                        ? { ...existingRc, anchor_mode: "right_cl", is_main: 0 }
                        : buildDefaultRcComp(st, main);
                    st.components = [main, rc];
                } else if (count === 3) {
                    const rc = existingRc
                        ? { ...existingRc, anchor_mode: "right_cl", is_main: 0 }
                        : buildDefaultRcComp(st, main);
                    const bec = existingBec
                        ? { ...existingBec, anchor_mode: "left", is_main: 0 }
                        : buildDefaultBecComp(st, main);
                    st.components = [main, rc, bec];
                }
            },
            { liveDelay: 50 },
        );
    };

    /** Menambahkan baris compound baru sesuai urutan kebutuhan (RC -> BEC -> WSW -> Custom) */
    const handleAddCompound = () => {
        updateActiveState(
            (st) => {
                const ref = st.components[0] || {
                    code_no: "",
                    length: "",
                    no: "",
                };
                const hasRight = st.components.some(
                    (c, i) => i > 0 && c.anchor_mode === "right_cl",
                );
                const hasLeft = st.components.some(
                    (c, i) => i > 0 && c.anchor_mode === "left",
                );
                const hasGrid = st.components.some(
                    (c, i) => i > 0 && c.anchor_mode === "grid",
                );

                if (!hasRight) {
                    st.components.push(buildDefaultRcComp(st, ref));
                } else if (!hasLeft) {
                    st.components.push(buildDefaultBecComp(st, ref));
                } else if (isWhite && !hasGrid) {
                    st.components.push(buildDefaultWswComp(st, ref));
                } else {
                    st.components.push({
                        name: "Comp " + (st.components.length + 1),
                        code_no: st.meta.code_no || ref.code_no || "",
                        compd: "",
                        length: ref.length ?? "",
                        no: ref.no ?? "",
                        grav: "",
                        is_main: 0,
                        anchor_mode: "custom",
                        cl: "",
                        start_idx: 0,
                        widths: ["", "", ""],
                        gauges: ["", "", ""],
                    });
                }
            },
            { liveDelay: 80 },
        );
    };

    /** Mengubah mode posisi (anchor_mode) pada baris compound non-induk */
    const handleChangeAnchorMode = (idx, newMode) => {
        updateActiveState(
            (st) => {
                const comp = st.components[idx];

                // Jika berpindah ke Custom, salin lebar dari posisi aktif atau isi slot kosong
                if (newMode === "custom") {
                    const prev = resolveCompXs(st, comp);
                    const canReuse =
                        !prev.isEmpty && !prev.error && prev.widths.length > 0;
                    comp.widths = comp.gauges.map((_, i) =>
                        canReuse && i < prev.widths.length
                            ? prev.widths[i]
                            : "",
                    );
                }

                // Jika berpindah ke Grid Tengah, pastikan start_idx berada di dalam rentang titik luar
                if (newMode === "grid") {
                    const outerCount =
                        getActiveOuterData(st).activeCount || st.gauges.length;
                    const compCount =
                        getActiveCompCount(comp) || comp.gauges.length;
                    const maxStart = Math.max(0, outerCount - compCount);
                    if (comp.start_idx > maxStart)
                        comp.start_idx = Math.min(1, maxStart);
                }

                comp.anchor_mode = newMode;
            },
            { liveDelay: 80 },
        );
    };

    /** Mengubah kolom Daftar Compd; bila COMPD cocok di TMCOMPD maka GRAV. terisi otomatis */
    const handleCompFieldChange = (idx, key, val) => {
        if (key === "grav") return;

        const prevGrav = String(state.components[idx]?.grav ?? "");
        const matched =
            key === "compd" ? compoundMap.get(val.trim().toUpperCase()) : null;
        const nextGrav =
            key === "compd" ? (matched ? matched.spgr : "") : prevGrav;
        const gravChanged =
            key === "compd" && nextGrav !== "" && prevGrav !== nextGrav;

        updateActiveState(
            (st) => {
                st.components[idx][key] = val;
                if (key === "compd") st.components[idx].grav = nextGrav;
            },
            { markRevision: gravChanged },
        );
    };

    /** Merapikan huruf besar/kecil kode COMPD saat selesai diketik bila cocok di Master Compound */
    const handleCompCodeBlur = (idx) => {
        const raw = String(state.components[idx]?.compd ?? "").trim();
        if (!raw) return;
        const matched = compoundMap.get(raw.toUpperCase());
        if (matched && matched.code_compd !== state.components[idx].compd) {
            updateActiveState(
                (st) => {
                    st.components[idx].compd = matched.code_compd;
                    st.components[idx].grav = matched.spgr;
                },
                { triggerLive: false },
            );
        }
    };

    /** Menghapus baris compound non-induk dari Daftar Compd */
    const handleRemoveCompound = (idx) => {
        updateActiveState(
            (st) => {
                st.components.splice(idx, 1);
            },
            { liveDelay: 80 },
        );
    };

    // ------------------------------------------------------------------------
    // HANDLER SECTION 3: Width Total & GA Total (+ Paste Langsung dari Excel)
    // ------------------------------------------------------------------------

    /** Menambah 1 segmen kosong di ujung kanan tabel Width Total & GA Total */
    const handleAddOuterSegment = () => {
        updateActiveState(
            (st) => {
                st.segments.push("");
                st.gauges.push("");
            },
            { markRevision: true, liveDelay: 80 },
        );

        setTimeout(() => {
            if (outerWrapRef.current)
                outerWrapRef.current.scrollLeft =
                    outerWrapRef.current.scrollWidth;
        }, 20);
    };

    /** Menghapus 1 segmen & titik GA pada indeks tertentu (minimal tersisa 2 titik) */
    const handleRemoveOuterSegment = (ptIdx) => {
        if (state.gauges.length <= 2) {
            showToast("Minimal 1 segmen (2 titik).", "error");
            return;
        }
        updateActiveState(
            (st) => {
                st.gauges.splice(ptIdx, 1);
                st.segments.splice(ptIdx - 1, 1);
            },
            { markRevision: true, liveDelay: 80 },
        );
    };

    /** Mengubah nilai lebar segmen pada tabel Width Total */
    const handleOuterSegmentChange = (segIdx, val) => {
        updateActiveState(
            (st) => {
                st.segments[segIdx] = val;
            },
            { markRevision: true },
        );
    };

    /** Mengubah nilai ketebalan (GA Total) pada titik tertentu */
    const handleOuterGaugeChange = (ptIdx, val) => {
        updateActiveState(
            (st) => {
                st.gauges[ptIdx] = val;
            },
            { markRevision: true },
        );
    };

    /**
     * Menangani Ctrl+V langsung dari Excel pada tabel Width Total & GA Total.
     * - Mendukung tempel 1 baris horizontal (Lebar atau GA Total) ke kanan.
     * - Mendukung tempel 2 baris sekaligus pada baris Lebar (Baris 1 = Lebar, Baris 2 = GA Total).
     * - Otomatis menambah kolom jika jumlah sel Excel melebihi kolom tersedia.
     */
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

        let pastedSummary = "";
        updateActiveState(
            (st) => {
                if (rowType === "segments") {
                    const row0 = parsed.rows[0] || [];
                    const row1 =
                        parsed.rows.length >= 2 ? parsed.rows[1] : null;

                    // Deteksi bila 2 baris disalin mulai dari kolom #0 (sel awal Lebar bernilai 0/kosong)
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

                    // Perluas slot kolom otomatis bila data Excel lebih panjang dari kolom sekarang
                    const neededSegLen = startIdx + segVals.length;
                    const neededGaLen = row1
                        ? gaStartIdx + row1.length
                        : neededSegLen + 1;
                    const targetGaLen = Math.max(
                        st.gauges.length,
                        neededSegLen + 1,
                        neededGaLen,
                    );
                    while (st.gauges.length < targetGaLen) st.gauges.push("");
                    while (st.segments.length < targetGaLen - 1)
                        st.segments.push("");

                    segVals.forEach((val, k) => {
                        st.segments[startIdx + k] = val;
                    });
                    if (row1) {
                        row1.forEach((val, k) => {
                            st.gauges[gaStartIdx + k] = val;
                        });
                    }

                    pastedSummary = row1
                        ? `Berhasil tempel 2 baris (${segVals.length} Lebar & ${row1.length} GA Total) dari Excel.`
                        : `Berhasil tempel ${segVals.length} nilai Lebar dari Excel.`;
                } else {
                    const gaVals = parsed.rows[0] || [];
                    const targetGaLen = Math.max(
                        st.gauges.length,
                        startIdx + gaVals.length,
                    );
                    while (st.gauges.length < targetGaLen) st.gauges.push("");
                    while (st.segments.length < targetGaLen - 1)
                        st.segments.push("");

                    gaVals.forEach((val, k) => {
                        st.gauges[startIdx + k] = val;
                    });

                    pastedSummary = `Berhasil tempel ${gaVals.length} nilai GA Total dari Excel.`;
                }
            },
            { markRevision: true, liveDelay: 80 },
        );

        if (parsed.isMultiCell && pastedSummary)
            showToast(pastedSummary, "success");
    };

    // ------------------------------------------------------------------------
    // HANDLER SECTION 4: Potongan per Compound (+ Paste Excel) & Non-SS
    // ------------------------------------------------------------------------

    /** Menyalin nilai GA Total ke titik-titik GA milik compound terpilih */
    const handleCopyGaFromOuter = (compIdx) => {
        const c = state.components[compIdx];
        if (!c) return;

        const { activeCount: nOuter } = getActiveOuterData(state);
        if (nOuter < 2) {
            showToast(
                "Lengkapi Width Total & GA Total terlebih dahulu.",
                "error",
            );
            return;
        }

        // Jika compound belum diisi, salin sebanyak slot tersedia (maksimal batas titik luar aktif)
        const filledCount = getActiveCompCount(c);
        const hasCl =
            c.anchor_mode === "right_cl" && (parseFloat(c.cl) || 0) > 1e-6;
        const maxAllowed = hasCl ? nOuter + 1 : nOuter;
        const copyCount =
            filledCount >= 2
                ? filledCount
                : Math.min(c.gauges.length, maxAllowed);

        const resolved = resolveCompXs(state, c, copyCount);
        if (resolved.error) {
            showToast(
                "Tidak dapat menyalin GA Total: " + resolved.error,
                "error",
            );
            return;
        }

        updateActiveState(
            (st) => {
                const target = st.components[compIdx];
                const startCopyIdx = hasCl ? 1 : 0;
                if (hasCl && isBlankVal(target.gauges[0])) target.gauges[0] = 0;

                for (let i = startCopyIdx; i < resolved.xs.length; i++) {
                    target.gauges[i] = evalOuterGaAt(st, resolved.xs[i]);
                }
            },
            { markRevision: true, liveDelay: 50 },
        );
    };

    /** Mengubah nilai CL (mm) pada compound mode right_cl */
    const handleCompClChange = (compIdx, val) => {
        updateActiveState(
            (st) => {
                st.components[compIdx].cl = val;
            },
            { markRevision: true },
        );
    };

    /** Mengubah titik mulai (start_idx) pada compound mode grid (WSW) */
    const handleCompStartIdxChange = (compIdx, val) => {
        const parsedIdx = parseInt(val, 10) || 0;
        updateActiveState(
            (st) => {
                st.components[compIdx].start_idx = parsedIdx;
            },
            { markRevision: true, liveDelay: 50 },
        );
    };

    /** Menambah 1 titik/segmen kosong pada compound terpilih */
    const handleAddCompSegment = (compIdx, isCustom) => {
        updateActiveState(
            (st) => {
                const comp = st.components[compIdx];
                if (isCustom) comp.widths.push("");
                comp.gauges.push("");
            },
            { markRevision: true, liveDelay: 80 },
        );
    };

    /** Menghapus 1 titik GA (dan lebar bila Custom) pada compound terpilih */
    const handleRemoveCompSegment = (compIdx, ptIdx, isCustom) => {
        const comp = state.components[compIdx];
        if (!comp || comp.gauges.length <= 2) {
            showToast("Minimal 2 titik GA (#0 dan #1).", "error");
            return;
        }
        updateActiveState(
            (st) => {
                st.components[compIdx].gauges.splice(ptIdx, 1);
                if (isCustom) st.components[compIdx].widths.splice(ptIdx, 1);
            },
            { markRevision: true, liveDelay: 80 },
        );
    };

    /** Mengubah nilai Lebar (khusus mode Custom) pada potongan compound */
    const handleCompWidthChange = (compIdx, ptIdx, val) => {
        updateActiveState(
            (st) => {
                st.components[compIdx].widths[ptIdx] = val;
            },
            { markRevision: true },
        );
    };

    /** Mengubah nilai GA (mm) pada titik potongan compound */
    const handleCompGaugeChange = (compIdx, ptIdx, val) => {
        updateActiveState(
            (st) => {
                st.components[compIdx].gauges[ptIdx] = val;
            },
            { markRevision: true },
        );
    };

    /**
     * Menangani Ctrl+V langsung dari Excel pada tabel potongan compound (Section 4).
     * - Mendukung tempel 1 baris horizontal ke kanan pada GA (mm) maupun Lebar (Custom).
     * - Mendukung tempel 2 baris sekaligus pada baris Lebar Custom (Baris 1 = Lebar, Baris 2 = GA).
     */
    const handleCompPaste = (e, compIdx, rowType, startPtIdx, isCustom) => {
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

        let pastedSummary = "";
        updateActiveState(
            (st) => {
                const comp = st.components[compIdx];
                if (!comp) return;

                const row0 = parsed.rows[0] || [];
                const row1 =
                    rowType === "widths" && isCustom && parsed.rows.length >= 2
                        ? parsed.rows[1]
                        : null;
                const maxLen = Math.max(row0.length, row1 ? row1.length : 0);
                const targetLen = Math.max(
                    comp.gauges.length,
                    startPtIdx + maxLen,
                );

                while (comp.gauges.length < targetLen) comp.gauges.push("");
                if (isCustom) {
                    if (!Array.isArray(comp.widths)) comp.widths = [];
                    while (comp.widths.length < targetLen) comp.widths.push("");
                }

                if (rowType === "widths" && isCustom) {
                    row0.forEach((val, k) => {
                        comp.widths[startPtIdx + k] = val;
                    });
                    if (row1) {
                        row1.forEach((val, k) => {
                            comp.gauges[startPtIdx + k] = val;
                        });
                    }
                    pastedSummary = row1
                        ? `Berhasil tempel 2 baris (Lebar & GA) pada ${comp.name || "Compound"}.`
                        : `Berhasil tempel ${row0.length} nilai Lebar pada ${comp.name || "Compound"}.`;
                } else {
                    row0.forEach((val, k) => {
                        comp.gauges[startPtIdx + k] = val;
                    });
                    pastedSummary = `Berhasil tempel ${row0.length} nilai GA pada ${comp.name || "Compound"}.`;
                }
            },
            { markRevision: true, liveDelay: 80 },
        );

        if (parsed.isMultiCell && pastedSummary)
            showToast(pastedSummary, "success");
    };

    /** Mengatur posisi Mulai X & Width Non-SS otomatis menutup area WSW (±10 mm) */
    const handleAutoCenterNonSs = () => {
        const MARGIN = 10;
        const { totalWidth: totalW } = getActiveOuterData(state);
        if (totalW <= 0) return;

        let wswSpan = null;
        let fallbackMiddle = null;

        for (const c of state.components) {
            if (c.is_main) continue;
            const resolved = resolveCompXs(state, c);
            if (resolved.isEmpty || resolved.error || resolved.xs.length < 2)
                continue;

            const xStart = resolved.xs[0];
            const xEnd = resolved.xs[resolved.xs.length - 1];
            if (xStart <= 0.1 || xEnd >= totalW - 0.1) continue;

            if (!fallbackMiddle) fallbackMiddle = { xStart, xEnd };

            // Prioritaskan compound berbentuk kantong (dip) di tengah sebagai WSW
            const gas = (c.gauges || [])
                .slice(0, resolved.activeCount)
                .map((v) => parseFloat(v) || 0);
            if (gas.length >= 3 && gas[0] > 0.2 && gas[gas.length - 1] > 0.2) {
                const edgeMin = Math.min(gas[0], gas[gas.length - 1]);
                if (gas.slice(1, -1).some((g) => g < edgeMin - 0.1)) {
                    wswSpan = { xStart, xEnd };
                    break;
                }
            }
        }

        const target = wswSpan || fallbackMiddle;
        if (!target) {
            showToast("Compound WSW (posisi tengah) belum ditemukan.", "error");
            return;
        }

        const newStart = Math.max(0, target.xStart - MARGIN);
        const newEnd = Math.min(totalW, target.xEnd + MARGIN);

        updateActiveState(
            (st) => {
                st.non_ss.start_x = fmtNum(newStart);
                st.non_ss.width = fmtNum(Math.max(0, newEnd - newStart));
            },
            { markRevision: true, liveDelay: 50 },
        );
    };

    /** Mengaktifkan / menonaktifkan lapisan Non-Staining Sheet */
    const handleNonSsToggle = (checked) => {
        updateActiveState(
            (st) => {
                st.non_ss.enabled = checked ? 1 : 0;
            },
            { liveDelay: 80 },
        );
    };

    /** Mengubah kolom Non-Staining Sheet; bila COMPD cocok di TMCOMPD maka GRAV. terisi otomatis */
    const handleNonSsFieldChange = (key, val, markRevision) => {
        if (key === "grav") return;

        const prevGrav = String(state.non_ss?.grav ?? "");
        const matched =
            key === "compd" ? compoundMap.get(val.trim().toUpperCase()) : null;
        const nextGrav =
            key === "compd" ? (matched ? matched.spgr : "") : prevGrav;
        const gravChanged =
            key === "compd" && nextGrav !== "" && prevGrav !== nextGrav;

        updateActiveState(
            (st) => {
                st.non_ss[key] = val;
                if (key === "compd") st.non_ss.grav = nextGrav;
            },
            { markRevision: markRevision || gravChanged },
        );
    };

    /** Merapikan kode COMPD Non-SS saat selesai diketik bila cocok di Master Compound */
    const handleNonSsCompdBlur = () => {
        const raw = String(state.non_ss?.compd ?? "").trim();
        if (!raw) return;
        const matched = compoundMap.get(raw.toUpperCase());
        if (matched && matched.code_compd !== state.non_ss.compd) {
            updateActiveState(
                (st) => {
                    st.non_ss.compd = matched.code_compd;
                    st.non_ss.grav = matched.spgr;
                },
                { triggerLive: false },
            );
        }
    };

    // ------------------------------------------------------------------------
    // NILAI TURUNAN (DERIVED VALUES) UNTUK TAMPILAN UI
    // ------------------------------------------------------------------------

    const outerData = getActiveOuterData(state);
    const totalWidth = outerData.totalWidth;
    const compCount = state.components.length;
    const withNonSs = isWhite && state.non_ss?.enabled;

    // Label jumlah compound di header Section 2
    let compBadgeText = `${compCount} Compd`;
    if (withNonSs) compBadgeText = `${compCount} Compd + Non SS`;
    else if (!isWhite && compCount >= 4)
        compBadgeText = `${compCount} Compd (Custom)`;

    // Deteksi tombol preset Black Sidewall mana yang sedang aktif (1 / 2 / 3)
    const hasRight = state.components.some(
        (c, i) => i > 0 && c.anchor_mode === "right_cl",
    );
    const hasLeft = state.components.some(
        (c, i) => i > 0 && c.anchor_mode === "left",
    );
    let activePreset = 0;
    if (compCount === 1) activePreset = 1;
    else if (compCount === 2 && hasRight) activePreset = 2;
    else if (compCount === 3 && hasRight && hasLeft) activePreset = 3;

    // Label & warna badge status dokumen di header Section 1
    let statusBadgeText = `Input Baru [${typeLabel(activeType)}]`;
    let statusBadgeCls =
        "bg-slate-100 dark:bg-gray-700 border-slate-300 dark:border-gray-600 text-slate-600 dark:text-gray-200";
    if (ws.referenceFromDieNo) {
        statusBadgeText = `Referensi dari ${ws.referenceFromDieNo} (Isi DIE NO. & CODE NO. baru)`;
        statusBadgeCls = "bg-amber-100 border-amber-300 text-amber-800";
    } else if (ws.loadedDieNo) {
        const isDieChanged =
            (state.meta.die_no || "").trim().toUpperCase() !==
            ws.loadedDieNo.toUpperCase();
        if (isDieChanged) {
            statusBadgeText = `Revisi Baru: ${state.meta.die_no || "-"} [${typeLabel(activeType)}] (dari ${ws.loadedDieNo})`;
            statusBadgeCls =
                "bg-emerald-100 border-emerald-300 text-emerald-800";
        } else {
            statusBadgeText = `Tersimpan: ${ws.loadedDieNo} [${typeLabel(activeType)}]`;
            statusBadgeCls = "bg-blue-100 border-blue-300 text-blue-800";
        }
    }

    // Daftar compound non-induk untuk dirender pada Section 4
    const nonMainItems = state.components
        .map((c, idx) => ({ c, idx }))
        .filter((item) => !item.c.is_main);

    // Keterangan ringkas Non-Staining Sheet di Section 4
    const nonSsStartVal = parseFloat(state.non_ss?.start_x) || 0;
    const nonSsWidthVal = parseFloat(state.non_ss?.width) || 0;
    const nonSsSummaryText =
        !isBlankVal(state.non_ss?.width) || !isBlankVal(state.non_ss?.gauge)
            ? `(X: ${fmtNum(nonSsStartVal)}–${fmtNum(nonSsStartVal + nonSsWidthVal)} | GA: ${fmtNum(state.non_ss.gauge)})`
            : "(Belum diisi)";

    // Warna titik indikator Live Sync di Section 5
    const liveDotCls =
        liveStatus.mode === "syncing"
            ? "bg-amber-500"
            : liveStatus.mode === "error"
              ? "bg-red-500"
              : liveStatus.mode === "idle"
                ? "bg-slate-400"
                : "bg-emerald-500";

    // --- Kelas pembeda warna: Field Input (Putih) vs Otomatis Sistem (Amber Lembut) ---
    const inputBase =
        "w-full h-6 px-1.5 py-0.5 text-xs border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30";
    const selectBase =
        "w-full h-6 py-0 pl-1.5 pr-6 text-xs leading-tight border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30";
    const autoInputBase =
        "w-full h-6 px-1.5 py-0.5 text-xs border border-amber-300 dark:border-amber-700/70 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-medium cursor-not-allowed";
    const numCompact =
        "w-14 h-6 px-1 py-0.5 text-xs text-center border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30";
    const autoCellCls =
        "bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200";

    // ========================================================================
    // RENDER HALAMAN
    // ========================================================================
    return (
        <DashboardLayout>
            <Head title="Sidewall Contour Spec Generator" />

            {/* Style khusus: hilangkan tombol spinner input number & kunci cetak 1 halaman A4 Landscape */}
            <style>{`
                .sw-workspace input[type="number"]::-webkit-outer-spin-button,
                .sw-workspace input[type="number"]::-webkit-inner-spin-button {
                    -webkit-appearance: none;
                    margin: 0;
                }
                .sw-workspace input[type="number"] {
                    -moz-appearance: textfield;
                    appearance: textfield;
                }
                @media print {
                    @page {
                        size: A4 landscape;
                        margin: 6mm 8mm;
                    }
                    /* Mode Gabungan: samakan skala lebar SVG Black & White agar sejajar & muat 1 halaman */
                    .t107-combined-sheet .t107-svg-wrap svg {
                        width: 85% !important;
                        height: auto !important;
                        max-height: none !important;
                        display: block;
                        margin: 0;
                    }
                }
            `}</style>

            <div className="sw-workspace w-full px-1 pb-8 text-[12.5px] print:p-0">
                <form
                    className="print:hidden space-y-3"
                    noValidate
                    onSubmit={(e) => {
                        e.preventDefault();
                        handleGenerateT107(true);
                    }}
                >
                    {/* ============================================================
                        SECTION 1: STICKY HEADER (Mode, Status, Aksi, DIE/CODE NO.)
                       ============================================================ */}
                    <div className="sticky -top-3 z-20 -mt-2 -mx-1 px-1 pt-4 pb-1.5 bg-gray-100 dark:bg-gray-900">
                        <div className="bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-700 rounded-lg px-3 py-2 shadow-sm">
                            {/* Baris atas: Judul, Switch Black/White, Status Dokumen, dan Tombol Aksi */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-gray-700 pb-2 mb-2">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h2 className="text-sm font-bold text-slate-900 dark:text-gray-100">
                                        1. Sidewall
                                    </h2>
                                    <div className="inline-flex bg-slate-200 dark:bg-gray-700 p-0.5 rounded-md gap-1">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleSwitchMode("black")
                                            }
                                            className={`px-3 py-1 rounded text-xs font-semibold transition ${
                                                !isWhite
                                                    ? "bg-slate-900 text-white shadow-sm"
                                                    : "text-slate-700 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-gray-600"
                                            }`}
                                        >
                                            Black Sidewall
                                            {workspaces.black.loadedCodeNo
                                                ? ` (${workspaces.black.loadedCodeNo})`
                                                : ""}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleSwitchMode("white")
                                            }
                                            className={`px-3 py-1 rounded text-xs font-semibold transition ${
                                                isWhite
                                                    ? "bg-blue-600 text-white shadow-sm"
                                                    : "text-slate-700 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-gray-600"
                                            }`}
                                        >
                                            White Sidewall
                                            {workspaces.white.loadedCodeNo
                                                ? ` (${workspaces.white.loadedCodeNo})`
                                                : ""}
                                        </button>
                                    </div>
                                    <span
                                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusBadgeCls}`}
                                    >
                                        {statusBadgeText}
                                    </span>
                                </div>

                                {/* Kelompok tombol JSON, Export Excel, & transaksi database/cetak */}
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
                                        title="Batalkan data pada mode aktif dan kembali ke input awal"
                                        className="px-2.5 py-1 text-xs font-semibold rounded border border-red-300 bg-white dark:bg-gray-800 hover:bg-red-50 dark:hover:bg-red-900/30 text-red-700 dark:text-red-400 transition"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={handleSaveToDatabase}
                                        className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white transition"
                                    >
                                        {saving ? "Menyimpan..." : "Simpan"}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={generating}
                                        onClick={() => handleGenerateT107(true)}
                                        className="px-2.5 py-1 text-xs font-semibold rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition"
                                    >
                                        {generating
                                            ? "Generating..."
                                            : "Generate S/W"}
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

                            {/* Baris bawah: Input DIE NO. & CODE NO. */}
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
                                            placeholder="Contoh: SW511-0"
                                            className="flex-1 h-7 px-2 text-xs border border-r-0 border-slate-300 dark:border-gray-600 rounded-l bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setDbModalOpen(true)}
                                            title="Cari / muat data DIE NO. dari database"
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
                                        placeholder="Contoh: S511 / S511W"
                                        className="w-full h-7 px-2 text-xs border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ============================================================
                        SECTION 2: DAFTAR COMPD (GRAV. Otomatis & Read-Only dari TMCOMPD)
                       ============================================================ */}
                    <div className="bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-700 rounded-lg overflow-hidden shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-gray-900/60 border-b border-slate-300 dark:border-gray-700">
                            <div className="flex items-center gap-2">
                                <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-gray-100">
                                    2. Daftar Compd
                                </h3>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-700 text-blue-700 dark:text-blue-300">
                                    {compBadgeText}
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                {/* Tombol preset cepat khusus mode Black Sidewall */}
                                {!isWhite && (
                                    <div className="inline-flex bg-slate-200 dark:bg-gray-700 p-0.5 rounded-md gap-1">
                                        {[1, 2, 3].map((p) => (
                                            <button
                                                key={p}
                                                type="button"
                                                onClick={() =>
                                                    handleApplyBlackPreset(p)
                                                }
                                                className={`px-2.5 py-0.5 rounded text-[11.5px] font-semibold transition ${
                                                    activePreset === p
                                                        ? "bg-blue-600 text-white shadow-sm"
                                                        : "text-slate-700 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-gray-600"
                                                }`}
                                            >
                                                {p} Compd
                                            </button>
                                        ))}
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={handleAddCompound}
                                    className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white transition"
                                >
                                    + Compound
                                </button>
                            </div>
                        </div>

                        <div className="p-2.5 overflow-x-auto">
                            <table className="border-collapse text-xs">
                                <thead>
                                    <tr className="bg-slate-50 dark:bg-gray-900 text-slate-700 dark:text-gray-300">
                                        <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[135px]">
                                            Posisi
                                        </th>
                                        <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[180px]">
                                            NAMA COMPD
                                        </th>
                                        <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[115px]">
                                            CODE NO.
                                        </th>
                                        <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[130px]">
                                            COMPD
                                        </th>
                                        <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[100px]">
                                            LENGTH (mm)
                                        </th>
                                        <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[65px]">
                                            NO.
                                        </th>
                                        <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[90px]">
                                            GRAV.
                                        </th>
                                        <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-center w-[36px]"></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {state.components.map((c, idx) => {
                                        const isMain = idx === 0;
                                        const opts = getAnchorOptionsForRow(
                                            state.sidewall_type,
                                            c.anchor_mode,
                                        );

                                        return (
                                            <tr
                                                key={idx}
                                                className={
                                                    isMain
                                                        ? "bg-blue-50/70 dark:bg-blue-950/30"
                                                        : ""
                                                }
                                            >
                                                <td className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-center">
                                                    {isMain ? (
                                                        <span className="inline-block px-2 py-0.5 rounded bg-blue-100 border border-blue-300 text-blue-700 text-[10.5px] font-bold">
                                                            Induk
                                                        </span>
                                                    ) : (
                                                        <select
                                                            value={
                                                                c.anchor_mode
                                                            }
                                                            onChange={(e) =>
                                                                handleChangeAnchorMode(
                                                                    idx,
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            className={
                                                                selectBase
                                                            }
                                                        >
                                                            {opts.map((opt) => (
                                                                <option
                                                                    key={
                                                                        opt.value
                                                                    }
                                                                    value={
                                                                        opt.value
                                                                    }
                                                                >
                                                                    {opt.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    )}
                                                </td>

                                                {COMP_TABLE_FIELDS.map(
                                                    ([key, type]) => {
                                                        const isAuto =
                                                            key === "code_no" ||
                                                            key === "grav";
                                                        const isCompd =
                                                            key === "compd";
                                                        return (
                                                            <td
                                                                key={key}
                                                                className="border border-slate-300 dark:border-gray-700 px-1 py-1"
                                                            >
                                                                <input
                                                                    type={type}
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
                                                                        key ===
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
                                                                            key
                                                                        ] ?? ""
                                                                    }
                                                                    onBlur={
                                                                        isCompd
                                                                            ? () =>
                                                                                  handleCompCodeBlur(
                                                                                      idx,
                                                                                  )
                                                                            : undefined
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        handleCompFieldChange(
                                                                            idx,
                                                                            key,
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

                                                <td className="border border-slate-300 dark:border-gray-700 px-1 py-1 text-center">
                                                    {!isMain && (
                                                        <button
                                                            type="button"
                                                            tabIndex={-1}
                                                            title="Hapus compound"
                                                            onClick={() =>
                                                                handleRemoveCompound(
                                                                    idx,
                                                                )
                                                            }
                                                            className="inline-flex items-center justify-center w-5 h-5 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold"
                                                        >
                                                            X
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* ============================================================
                        SECTION 3: WIDTH TOTAL & GA TOTAL (Default 10 Segmen + Paste Excel)
                       ============================================================ */}
                    <div className="bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-700 rounded-lg overflow-hidden shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-gray-900/60 border-b border-slate-300 dark:border-gray-700">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-gray-100">
                                    3. Width Total &amp; GA Total
                                </h3>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-700 text-blue-700 dark:text-blue-300">
                                    Total: {totalWidth} mm
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-gray-400">
                                    (Bisa Paste langsung dari Excel ke kanan)
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={handleAddOuterSegment}
                                className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white transition"
                            >
                                + Segmen
                            </button>
                        </div>

                        <div
                            ref={outerWrapRef}
                            className="p-2.5 overflow-x-auto"
                        >
                            <table className="w-max border-separate border-spacing-0 text-xs">
                                <thead>
                                    <tr>
                                        <th className="sticky left-0 z-10 min-w-[112px] text-left px-2 py-1 font-bold bg-slate-100 dark:bg-gray-900 border border-slate-300 dark:border-gray-700 shadow-[2px_0_3px_-1px_rgba(0,0,0,0.08)]">
                                            Titik
                                        </th>
                                        {state.gauges.map((_, i) => (
                                            <th
                                                key={i}
                                                className="group relative min-w-[64px] px-1 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-y border-r border-slate-300 dark:border-gray-700 text-center"
                                            >
                                                <span>#{i}</span>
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
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {/* Baris 1: Lebar tiap segmen (mm) — mendukung Ctrl+V 1 baris / 2 baris dari Excel */}
                                    <tr>
                                        <td className="sticky left-0 z-10 min-w-[112px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700 shadow-[2px_0_3px_-1px_rgba(0,0,0,0.08)]">
                                            Lebar (mm)
                                        </td>
                                        {state.gauges.map((_, i) =>
                                            i === 0 ? (
                                                <td
                                                    key={i}
                                                    className={`px-1 py-1 text-center font-bold border-r border-b border-slate-300 dark:border-gray-700 ${autoCellCls}`}
                                                >
                                                    0
                                                </td>
                                            ) : (
                                                <td
                                                    key={i}
                                                    className="px-1 py-1 text-center border-r border-b border-slate-300 dark:border-gray-700"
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
                                                            handleOuterSegmentChange(
                                                                i - 1,
                                                                e.target.value,
                                                            )
                                                        }
                                                        className={numCompact}
                                                    />
                                                </td>
                                            ),
                                        )}
                                    </tr>

                                    {/* Baris 2: Ketebalan kontur luar / GA Total (mm) — mendukung Ctrl+V dari Excel */}
                                    <tr>
                                        <td className="sticky left-0 z-10 min-w-[112px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700 shadow-[2px_0_3px_-1px_rgba(0,0,0,0.08)]">
                                            GA Total (mm)
                                        </td>
                                        {state.gauges.map((ga, i) => (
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
                                                            "gauges",
                                                            i,
                                                        )
                                                    }
                                                    onChange={(e) =>
                                                        handleOuterGaugeChange(
                                                            i,
                                                            e.target.value,
                                                        )
                                                    }
                                                    className={numCompact}
                                                />
                                            </td>
                                        ))}
                                    </tr>

                                    {/* Baris 3: Posisi koordinat X kumulatif (kolom kosong di kanan tampil '-') */}
                                    <tr>
                                        <td className="sticky left-0 z-10 min-w-[112px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700 shadow-[2px_0_3px_-1px_rgba(0,0,0,0.08)]">
                                            X Kum. (mm)
                                        </td>
                                        {outerData.displayXs.map((xv, i) => (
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
                                        ))}
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* ============================================================
                        SECTION 4: POTONGAN PER COMPOUND + NON-STAINING SHEET
                       ============================================================ */}
                    <div className="bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-700 rounded-lg overflow-hidden shadow-sm">
                        <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-gray-900/60 border-b border-slate-300 dark:border-gray-700">
                            <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-gray-100">
                                4. Potongan per Compound
                            </h3>
                            <span className="text-[11px] text-slate-500 dark:text-gray-400">
                                (Bisa Paste GA / Lebar dari Excel ke kanan)
                            </span>
                        </div>

                        <div className="p-2.5 space-y-2.5">
                            {nonMainItems.length === 0 ? (
                                <div className="p-3 border border-dashed border-slate-400 rounded-md bg-slate-50 dark:bg-gray-900/50 text-slate-600 dark:text-gray-300 text-xs">
                                    Mode 1 Compound aktif (
                                    {state.components[0]?.name || "Induk"}) —
                                    seluruh profil kontur langsung mengikuti
                                    Width Total &amp; GA Total di atas.
                                </div>
                            ) : (
                                nonMainItems.map(({ c, idx }) => {
                                    const modeMeta =
                                        ANCHOR_OPTIONS.find(
                                            (o) => o.value === c.anchor_mode,
                                        ) || ANCHOR_OPTIONS[3];
                                    const isCustom = c.anchor_mode === "custom";
                                    const resolved = resolveCompXs(state, c);
                                    const showSpanInfo =
                                        !resolved.isEmpty &&
                                        !resolved.error &&
                                        resolved.xs.length >= 2;

                                    return (
                                        <div
                                            key={idx}
                                            className="border border-slate-300 dark:border-gray-700 border-l-4 border-l-blue-600 rounded-md p-2.5 bg-slate-50/50 dark:bg-gray-900/40"
                                        >
                                            {/* Header kartu compound */}
                                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-bold text-xs text-slate-800 dark:text-gray-100">
                                                        Potongan:{" "}
                                                        {c.name ||
                                                            "(Tanpa Nama)"}
                                                    </span>
                                                    <span
                                                        className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${MODE_BADGE_CLASS[c.anchor_mode] || MODE_BADGE_CLASS.custom}`}
                                                    >
                                                        {modeMeta.short}
                                                    </span>

                                                    {/* Input CL khusus mode Kanan (RC) + CL */}
                                                    {c.anchor_mode ===
                                                        "right_cl" && (
                                                        <label className="inline-flex items-center gap-1.5 bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5 text-[11.5px] font-semibold">
                                                            CL (mm):
                                                            <input
                                                                type="number"
                                                                step="any"
                                                                min="0"
                                                                value={
                                                                    c.cl ?? ""
                                                                }
                                                                onFocus={(e) =>
                                                                    e.target.select()
                                                                }
                                                                onChange={(e) =>
                                                                    handleCompClChange(
                                                                        idx,
                                                                        e.target
                                                                            .value,
                                                                    )
                                                                }
                                                                className="w-14 h-5 px-1 text-center font-bold text-xs border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900"
                                                            />
                                                        </label>
                                                    )}

                                                    {/* Pilihan titik awal khusus mode Grid Tengah (WSW) */}
                                                    {c.anchor_mode ===
                                                        "grid" && (
                                                        <label className="inline-flex items-center gap-1.5 bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5 text-[11.5px] font-semibold">
                                                            Mulai Titik:
                                                            <select
                                                                value={
                                                                    c.start_idx ??
                                                                    0
                                                                }
                                                                onChange={(e) =>
                                                                    handleCompStartIdxChange(
                                                                        idx,
                                                                        e.target
                                                                            .value,
                                                                    )
                                                                }
                                                                className="h-6 min-w-[104px] py-0 pl-2 pr-7 text-[11.5px] leading-tight border border-slate-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100"
                                                            >
                                                                {outerData.displayXs.map(
                                                                    (xv, i) => (
                                                                        <option
                                                                            key={
                                                                                i
                                                                            }
                                                                            value={
                                                                                i
                                                                            }
                                                                        >
                                                                            {i ===
                                                                            0
                                                                                ? "#0 (X=0)"
                                                                                : xv !==
                                                                                    null
                                                                                  ? `#${i} (X=${xv})`
                                                                                  : `#${i} (kosong)`}
                                                                        </option>
                                                                    ),
                                                                )}
                                                            </select>
                                                        </label>
                                                    )}

                                                    {/* Indikator status potongan: kosong / error / rentang X aktif */}
                                                    {resolved.isEmpty && (
                                                        <span className="text-[11px] text-slate-400 dark:text-gray-500">
                                                            (Belum diisi —
                                                            diabaikan)
                                                        </span>
                                                    )}
                                                    {resolved.error && (
                                                        <span className="text-[11px] font-semibold text-red-600">
                                                            ⚠ {resolved.error}
                                                        </span>
                                                    )}
                                                    {showSpanInfo && (
                                                        <span className="text-[11px] text-slate-500 dark:text-gray-400">
                                                            (X: {resolved.xs[0]}
                                                            –
                                                            {
                                                                resolved.xs[
                                                                    resolved.xs
                                                                        .length -
                                                                        1
                                                                ]
                                                            }{" "}
                                                            | W:{" "}
                                                            {fmtNum(
                                                                resolved.xs[
                                                                    resolved.xs
                                                                        .length -
                                                                        1
                                                                ] -
                                                                    resolved
                                                                        .xs[0],
                                                            )}{" "}
                                                            mm)
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        tabIndex={-1}
                                                        onClick={() =>
                                                            handleCopyGaFromOuter(
                                                                idx,
                                                            )
                                                        }
                                                        className="px-2.5 py-0.5 text-xs font-semibold rounded border border-slate-400 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-slate-100 dark:hover:bg-gray-600 text-slate-800 dark:text-gray-100"
                                                    >
                                                        Salin GA
                                                    </button>
                                                    <button
                                                        type="button"
                                                        tabIndex={-1}
                                                        onClick={() =>
                                                            handleAddCompSegment(
                                                                idx,
                                                                isCustom,
                                                            )
                                                        }
                                                        className="px-2.5 py-0.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white"
                                                    >
                                                        + Segmen
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Tabel input potongan tiap titik */}
                                            <div className="overflow-x-auto">
                                                <table className="w-max border-separate border-spacing-0 text-xs">
                                                    <thead>
                                                        <tr>
                                                            <th className="sticky left-0 z-10 min-w-[112px] text-left px-2 py-1 font-bold bg-slate-100 dark:bg-gray-900 border border-slate-300 dark:border-gray-700">
                                                                Titik
                                                            </th>
                                                            {c.gauges.map(
                                                                (_, i) => {
                                                                    let colLbl =
                                                                        "#" + i;
                                                                    if (
                                                                        i ===
                                                                            0 &&
                                                                        isCustom
                                                                    )
                                                                        colLbl =
                                                                            "#0 (Start)";
                                                                    else if (
                                                                        i ===
                                                                            0 &&
                                                                        c.anchor_mode ===
                                                                            "right_cl"
                                                                    )
                                                                        colLbl =
                                                                            "#0 (CL)";

                                                                    return (
                                                                        <th
                                                                            key={
                                                                                i
                                                                            }
                                                                            className="group relative min-w-[64px] px-1 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-y border-r border-slate-300 dark:border-gray-700 text-center"
                                                                        >
                                                                            <span>
                                                                                {
                                                                                    colLbl
                                                                                }
                                                                            </span>
                                                                            {i >
                                                                                0 && (
                                                                                <button
                                                                                    type="button"
                                                                                    tabIndex={
                                                                                        -1
                                                                                    }
                                                                                    title={`Hapus titik #${i}`}
                                                                                    onClick={() =>
                                                                                        handleRemoveCompSegment(
                                                                                            idx,
                                                                                            i,
                                                                                            isCustom,
                                                                                        )
                                                                                    }
                                                                                    className="absolute right-0.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded bg-red-100 hover:bg-red-600 text-red-600 hover:text-white text-[11px] font-bold leading-none opacity-0 group-hover:opacity-100 transition"
                                                                                >
                                                                                    &times;
                                                                                </button>
                                                                            )}
                                                                        </th>
                                                                    );
                                                                },
                                                            )}
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {/* Baris Lebar input manual (khusus mode Custom) */}
                                                        {isCustom && (
                                                            <tr>
                                                                <td className="sticky left-0 z-10 min-w-[112px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700">
                                                                    Lebar (mm)
                                                                </td>
                                                                {c.gauges.map(
                                                                    (_, i) => (
                                                                        <td
                                                                            key={
                                                                                i
                                                                            }
                                                                            className="px-1 py-1 text-center border-r border-b border-slate-300 dark:border-gray-700"
                                                                        >
                                                                            <input
                                                                                type="number"
                                                                                step="any"
                                                                                min={
                                                                                    i ===
                                                                                    0
                                                                                        ? "0"
                                                                                        : "0.1"
                                                                                }
                                                                                value={
                                                                                    c
                                                                                        .widths?.[
                                                                                        i
                                                                                    ] ??
                                                                                    ""
                                                                                }
                                                                                onFocus={(
                                                                                    e,
                                                                                ) =>
                                                                                    e.target.select()
                                                                                }
                                                                                onPaste={(
                                                                                    e,
                                                                                ) =>
                                                                                    handleCompPaste(
                                                                                        e,
                                                                                        idx,
                                                                                        "widths",
                                                                                        i,
                                                                                        true,
                                                                                    )
                                                                                }
                                                                                onChange={(
                                                                                    e,
                                                                                ) =>
                                                                                    handleCompWidthChange(
                                                                                        idx,
                                                                                        i,
                                                                                        e
                                                                                            .target
                                                                                            .value,
                                                                                    )
                                                                                }
                                                                                className={
                                                                                    numCompact
                                                                                }
                                                                            />
                                                                        </td>
                                                                    ),
                                                                )}
                                                            </tr>
                                                        )}

                                                        {/* Baris GA (mm) input manual / hasil Salin GA / Paste Excel */}
                                                        <tr>
                                                            <td className="sticky left-0 z-10 min-w-[112px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700">
                                                                GA (mm)
                                                            </td>
                                                            {c.gauges.map(
                                                                (ga, i) => (
                                                                    <td
                                                                        key={i}
                                                                        className="px-1 py-1 text-center border-r border-b border-slate-300 dark:border-gray-700"
                                                                    >
                                                                        <input
                                                                            type="number"
                                                                            step="any"
                                                                            min="0"
                                                                            value={
                                                                                ga ??
                                                                                ""
                                                                            }
                                                                            onFocus={(
                                                                                e,
                                                                            ) =>
                                                                                e.target.select()
                                                                            }
                                                                            onPaste={(
                                                                                e,
                                                                            ) =>
                                                                                handleCompPaste(
                                                                                    e,
                                                                                    idx,
                                                                                    "gauges",
                                                                                    i,
                                                                                    isCustom,
                                                                                )
                                                                            }
                                                                            onChange={(
                                                                                e,
                                                                            ) =>
                                                                                handleCompGaugeChange(
                                                                                    idx,
                                                                                    i,
                                                                                    e
                                                                                        .target
                                                                                        .value,
                                                                                )
                                                                            }
                                                                            className={
                                                                                numCompact
                                                                            }
                                                                        />
                                                                    </td>
                                                                ),
                                                            )}
                                                        </tr>

                                                        {/* Baris Lebar otomatis (hanya tampil pada titik aktif) */}
                                                        {!isCustom && (
                                                            <tr>
                                                                <td className="sticky left-0 z-10 min-w-[112px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700">
                                                                    Lebar (auto)
                                                                </td>
                                                                {c.gauges.map(
                                                                    (_, i) => {
                                                                        const isActiveCol =
                                                                            !resolved.isEmpty &&
                                                                            !resolved.error &&
                                                                            i <
                                                                                resolved.activeCount;
                                                                        return (
                                                                            <td
                                                                                key={
                                                                                    i
                                                                                }
                                                                                className={`px-1 py-1 text-center font-semibold text-[11.5px] border-r border-b border-slate-300 dark:border-gray-700 ${autoCellCls}`}
                                                                            >
                                                                                {!isActiveCol
                                                                                    ? "-"
                                                                                    : i ===
                                                                                        0
                                                                                      ? "—"
                                                                                      : resolved
                                                                                            .widths[
                                                                                            i
                                                                                        ]}
                                                                            </td>
                                                                        );
                                                                    },
                                                                )}
                                                            </tr>
                                                        )}

                                                        {/* Baris Posisi X kumulatif (hanya tampil pada titik aktif) */}
                                                        <tr>
                                                            <td className="sticky left-0 z-10 min-w-[112px] text-left px-2 py-1 font-bold bg-slate-50 dark:bg-gray-900 border-x border-b border-slate-300 dark:border-gray-700">
                                                                {isCustom
                                                                    ? "Pos. X (mm)"
                                                                    : "Pos. X (auto)"}
                                                            </td>
                                                            {c.gauges.map(
                                                                (_, i) => {
                                                                    const isActiveCol =
                                                                        !resolved.isEmpty &&
                                                                        !resolved.error &&
                                                                        i <
                                                                            resolved.activeCount;
                                                                    return (
                                                                        <td
                                                                            key={
                                                                                i
                                                                            }
                                                                            className={`px-1 py-1 text-center font-bold text-[11.5px] border-r border-b border-slate-300 dark:border-gray-700 ${autoCellCls}`}
                                                                        >
                                                                            {isActiveCol
                                                                                ? resolved
                                                                                      .xs[
                                                                                      i
                                                                                  ]
                                                                                : "-"}
                                                                        </td>
                                                                    );
                                                                },
                                                            )}
                                                        </tr>
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    );
                                })
                            )}

                            {/* Panel Non-Staining Sheet (khusus mode White Sidewall) */}
                            {isWhite && state.non_ss && (
                                <div className="border border-slate-300 dark:border-gray-700 border-l-4 border-l-blue-900 rounded-md p-2.5 bg-slate-50 dark:bg-gray-900/50">
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                        <div className="flex items-center gap-2">
                                            <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-900 dark:text-gray-100">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(
                                                        state.non_ss.enabled,
                                                    )}
                                                    onChange={(e) =>
                                                        handleNonSsToggle(
                                                            e.target.checked,
                                                        )
                                                    }
                                                    className="rounded border-slate-400 text-blue-600"
                                                />
                                                Non-Staining Sheet
                                            </label>
                                            <span className="text-[11px] text-slate-500 dark:text-gray-400">
                                                {nonSsSummaryText}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleAutoCenterNonSs}
                                            className="px-2.5 py-0.5 text-xs font-semibold rounded border border-slate-400 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-slate-100 dark:hover:bg-gray-600 text-slate-800 dark:text-gray-100"
                                        >
                                            Auto Cover (&plusmn;10 mm)
                                        </button>
                                    </div>

                                    <div
                                        className={`overflow-x-auto transition-opacity ${!state.non_ss.enabled ? "opacity-50 pointer-events-none" : ""}`}
                                    >
                                        <table className="border-collapse text-xs">
                                            <thead>
                                                <tr className="bg-slate-100 dark:bg-gray-900 text-slate-700 dark:text-gray-300">
                                                    <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[180px]">
                                                        NAMA
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[115px]">
                                                        CODE NO.
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[130px]">
                                                        COMPD
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[100px]">
                                                        LENGTH (mm)
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[65px]">
                                                        NO.
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[90px]">
                                                        GRAV.
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[85px]">
                                                        Mulai X
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[80px]">
                                                        Width
                                                    </th>
                                                    <th className="border border-slate-300 dark:border-gray-700 px-1.5 py-1 text-left w-[80px]">
                                                        Gauge
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                <tr>
                                                    {NON_SS_FIELDS.map(
                                                        ([
                                                            key,
                                                            type,
                                                            rev,
                                                            placeholder,
                                                        ]) => {
                                                            const isAuto =
                                                                key === "grav";
                                                            const isCompd =
                                                                key === "compd";
                                                            return (
                                                                <td
                                                                    key={key}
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
                                                                                : placeholder ||
                                                                                  undefined
                                                                        }
                                                                        title={
                                                                            isAuto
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
                                                                            state
                                                                                .non_ss[
                                                                                key
                                                                            ] ??
                                                                            ""
                                                                        }
                                                                        onBlur={
                                                                            isCompd
                                                                                ? handleNonSsCompdBlur
                                                                                : undefined
                                                                        }
                                                                        onChange={(
                                                                            e,
                                                                        ) =>
                                                                            handleNonSsFieldChange(
                                                                                key,
                                                                                e
                                                                                    .target
                                                                                    .value,
                                                                                rev,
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
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ============================================================
                        SECTION 5: PRATINJAU POTONGAN PER COMPOUND (LIVE SYNC)
                       ============================================================ */}
                    <div className="bg-white dark:bg-gray-800 border border-slate-400 dark:border-gray-700 rounded-lg overflow-hidden shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-gray-900/60 border-b border-slate-300 dark:border-gray-700">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-gray-100">
                                    5. Pratinjau Potongan per Compound
                                </h3>
                                <div className="flex flex-wrap gap-1.5 text-[11.5px]">
                                    <span className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5">
                                        Lebar Total:{" "}
                                        <strong>
                                            {preview?.total_width || "0.0"}
                                        </strong>{" "}
                                        mm
                                    </span>
                                    <span className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5">
                                        Luas Area:{" "}
                                        <strong>
                                            {preview?.total_area_cm2 || "0.000"}
                                        </strong>{" "}
                                        cm&sup2;
                                    </span>
                                    {preview?.non_ss_area_cm2 != null && (
                                        <span className="bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded px-2 py-0.5">
                                            Non SS:{" "}
                                            <strong>
                                                {preview.non_ss_area_cm2}
                                            </strong>{" "}
                                            cm&sup2;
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
                            {/* Kotak daftar error validasi geometri */}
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

                            {/* Placeholder netral saat form belum diisi vs Grafik Live + Tabel Ringkas */}
                            {preview?.is_empty ? (
                                <div className="py-10 px-4 text-center border border-dashed border-slate-300 dark:border-gray-600 rounded-md bg-slate-50/70 dark:bg-gray-900/40 text-slate-500 dark:text-gray-400 text-xs">
                                    Lengkapi{" "}
                                    <strong>Width Total &amp; GA Total</strong>{" "}
                                    di atas untuk melihat pratinjau kontur dan
                                    perhitungan luas/berat secara langsung.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {/* Grafik Live Contour Full-Width */}
                                    <div
                                        className={`w-full border border-slate-200 dark:border-gray-700 rounded-md p-2 bg-white transition-opacity ${
                                            preview?.errors?.length
                                                ? "opacity-45"
                                                : ""
                                        }`}
                                        dangerouslySetInnerHTML={{
                                            __html: preview?.svg_preview || "",
                                        }}
                                    />

                                    {/* Tabel Ringkas (lebar otomatis pas kolom, tidak melar memenuhi layar) */}
                                    <div className="overflow-x-auto">
                                        <table className="w-auto border-collapse text-xs bg-white dark:bg-gray-900">
                                            <thead>
                                                <tr className="bg-slate-50 dark:bg-gray-800 text-slate-700 dark:text-gray-300">
                                                    <th className="border border-slate-300 dark:border-gray-700 px-2.5 py-1.5 text-left min-w-[160px]">
                                                        Compound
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
                                                            {row.name || "-"}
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
                    SECTION 6: LEMBAR SPESIFIKASI SIDEWALL T1-07 (SATUAN / GABUNGAN)
                   ============================================================ */}
                <div ref={t107SectionRef} className="mt-4 print:mt-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2 print:hidden">
                        <div className="flex items-center gap-2">
                            <h2 className="text-sm font-bold text-slate-900 dark:text-gray-100">
                                6. Generate Sidewall
                            </h2>
                            {ws.combinedT107 && (
                                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/40 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300">
                                    Pasangan Black + White tersedia (
                                    {ws.combinedT107.die_no})
                                </span>
                            )}
                        </div>

                        {/* Switch cetak Gabungan vs Satuan (muncul otomatis saat pasangan Black + White tersedia) */}
                        {ws.combinedT107 && (
                            <div className="inline-flex bg-slate-200 dark:bg-gray-700 p-0.5 rounded-md gap-1">
                                <button
                                    type="button"
                                    onClick={() => setSheetViewMode("combined")}
                                    className={`px-3 py-1 rounded text-xs font-semibold transition ${
                                        sheetViewMode === "combined"
                                            ? "bg-blue-600 text-white shadow-sm"
                                            : "text-slate-700 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-gray-600"
                                    }`}
                                >
                                    Gabungan (Black + White)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSheetViewMode("single")}
                                    className={`px-3 py-1 rounded text-xs font-semibold transition ${
                                        sheetViewMode === "single"
                                            ? "bg-slate-900 text-white shadow-sm"
                                            : "text-slate-700 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-gray-600"
                                    }`}
                                >
                                    Satuan ({typeLabel(activeType)})
                                </button>
                            </div>
                        )}
                    </div>

                    <T107Sheet
                        t107={
                            sheetViewMode === "combined" && ws.combinedT107
                                ? ws.combinedT107
                                : t107
                        }
                    />
                </div>
            </div>

            {/* ============================================================
                MODAL FIND / BROWSE DATA DATABASE SIDEWALL
               ============================================================ */}
            <DbSpecModal
                open={dbModalOpen}
                onClose={() => setDbModalOpen(false)}
                onStartFresh={() => {
                    setDbModalOpen(false);
                    resetActiveWorkspace(
                        `Form ${typeLabel(activeType)} siap untuk input DIE NO. & CODE NO. baru.`,
                    );
                }}
                onLoad={handleLoadFromDatabase}
                onDelete={handleDeleteFromDatabase}
            />

            {/* ============================================================
                MODAL EXPORT EXCEL (.XLSX) FORMAT A & FORMAT B
               ============================================================ */}
            <ExportExcelModal
                open={exportModalOpen}
                onClose={() => setExportModalOpen(false)}
                workspaces={workspaces}
                activeType={activeType}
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
