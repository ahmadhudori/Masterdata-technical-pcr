// ============================================================================
// UTILITAS FRONTEND MODUL DIE SIDEWALL
// ============================================================================

/** Opsi mode penjangkaran posisi potongan compound */
export const ANCHOR_OPTIONS = [
    { value: "right_cl", label: "Kanan (RC)", short: "Kanan (RC) + CL" },
    { value: "left", label: "Kiri (BEC)", short: "Kiri (BEC)" },
    { value: "grid", label: "Grid Tengah (WSW)", short: "Grid Tengah", whiteOnly: true },
    { value: "custom", label: "Custom", short: "Custom" },
];

export const VALID_ANCHORS = ANCHOR_OPTIONS.map((o) => o.value);

/** Salinan mendalam (deep clone) menggunakan structuredClone bawaan browser */
export function cloneDeep(obj) {
    if (typeof structuredClone === "function") return structuredClone(obj);
    return JSON.parse(JSON.stringify(obj));
}

/** Mengecek apakah nilai input benar-benar kosong (angka 0 tetap dianggap terisi) */
export function isBlankVal(val) {
    return val === "" || val === null || val === undefined || (typeof val === "string" && val.trim() === "");
}

/** Membulatkan angka desimal hingga 2 angka di belakang koma */
export function fmtNum(val) {
    return Number((parseFloat(val) || 0).toFixed(2));
}

/** Label singkat tipe sidewall untuk tampilan UI */
export function typeLabel(t) {
    return t === "white" ? "White" : "Black";
}

/** Mengambil kode dasar DIE NO. tanpa akhiran revisi (contoh: SW511-2 -> SW511) */
export function getDieBase(dieNo) {
    return (dieNo || "").trim().replace(/-\d*$/, "").toUpperCase();
}

// ============================================================================
// HELPER COPY-PASTE CLIPBOARD EXCEL
// ============================================================================

/** Membersihkan 1 sel teks dari Excel menjadi string angka valid (koma desimal -> titik) */
export function cleanExcelNum(raw) {
    const str = String(raw ?? "").trim();
    if (str === "" || str === "-" || str === "—") return "";

    let normalized = str.replace(/\s+/g, "");
    if (normalized.includes(",") && normalized.includes(".")) {
        // Jika koma berada setelah titik (1.234,56), titik dianggap pemisah ribuan
        const commaAfterDot = normalized.lastIndexOf(",") > normalized.lastIndexOf(".");
        normalized = commaAfterDot ? normalized.replace(/\./g, "").replace(",", ".") : normalized.replace(/,/g, "");
    } else if (normalized.includes(",")) {
        normalized = normalized.replace(",", ".");
    }

    const num = Number(normalized);
    return Number.isFinite(num) ? normalized : "";
}

/**
 * Mengurai teks clipboard hasil Copy dari Excel (pemisah Tab antar kolom, Enter antar baris).
 * Mengembalikan { isGrid: true, rows: string[][] } jika berupa multi-sel atau desimal berkoma.
 */
export function parseExcelMatrix(clipboardText) {
    const raw = String(clipboardText ?? "");
    if (!raw.trim()) return { isGrid: false, isMultiCell: false, rows: [] };

    // Pecah per baris dan buang baris kosong penutup bawaan clipboard Excel
    const rawLines = raw.split(/\r\n|\n|\r/);
    while (rawLines.length > 0 && rawLines[rawLines.length - 1].trim() === "") {
        rawLines.pop();
    }
    if (rawLines.length === 0) return { isGrid: false, isMultiCell: false, rows: [] };

    const hasMultipleRows = rawLines.length > 1;
    const hasTabs = rawLines.some((line) => line.includes("\t"));
    const isMultiCell = hasMultipleRows || hasTabs;
    const isSingleCommaDecimal = !isMultiCell && /^-?\d+,\d+$/.test(rawLines[0].trim());

    if (!isMultiCell && !isSingleCommaDecimal) {
        return { isGrid: false, isMultiCell: false, rows: [] };
    }

    const rows = rawLines.map((line) => line.split("\t").map((cell) => cleanExcelNum(cell)));
    return { isGrid: true, isMultiCell, rows };
}

// ============================================================================
// HELPER GEOMETRI, AUTO-TRIM, & NORMALISASI STATE
// ============================================================================

/** Menyusun tanda tangan daftar compound untuk deteksi perubahan struktur COMPD */
export function buildCompSignature(st) {
    const comps = (st.components || []).map((c) => ({
        name: (c.name || "").trim().toUpperCase(),
        compd: (c.compd || "").trim().toUpperCase(),
        anchor_mode: c.anchor_mode || "custom",
    }));

    const payload = {
        sidewall_type: st.sidewall_type === "white" ? "white" : "black",
        components: comps,
    };

    if (payload.sidewall_type === "white" && st.non_ss) {
        payload.non_ss = {
            enabled: st.non_ss.enabled ? 1 : 0,
            compd: (st.non_ss.compd || "").trim().toUpperCase(),
        };
    }

    return JSON.stringify(payload);
}

/**
 * Menghitung posisi X kumulatif kontur luar dengan auto-trim segmen kosong di ujung kanan.
 * - activeXs  : daftar X khusus titik yang terisi (dipakai untuk penjangkaran RC/BEC/WSW)
 * - displayXs : daftar X sejajar jumlah kolom tabel (null untuk kolom kosong di kanan)
 */
export function getActiveOuterData(st) {
    const segments = Array.isArray(st?.segments) ? st.segments : [];
    const gauges = Array.isArray(st?.gauges) ? st.gauges : [];

    // Cari titik paling kanan yang sudah diisi Lebar atau GA Total
    let lastFilledPt = -1;
    for (let i = gauges.length - 1; i >= 0; i--) {
        const hasGa = !isBlankVal(gauges[i]);
        const hasSeg = i > 0 && !isBlankVal(segments[i - 1]);
        if (hasGa || hasSeg) {
            lastFilledPt = i;
            break;
        }
    }

    const activeCount = lastFilledPt >= 0 ? lastFilledPt + 1 : 0;
    const activeXs = [];
    const displayXs = [];
    let cum = 0;

    for (let i = 0; i < gauges.length; i++) {
        if (i > 0) cum += parseFloat(segments[i - 1]) || 0;
        const valX = fmtNum(cum);

        if (i < activeCount) {
            activeXs.push(valX);
            displayXs.push(valX);
        } else {
            displayXs.push(null);
        }
    }

    const totalWidth = activeXs.length ? activeXs[activeXs.length - 1] : 0;
    return { activeCount, activeXs, displayXs, totalWidth };
}

/** Helper kompatibilitas: mengembalikan array X aktif kontur luar */
export function getOuterXs(st) {
    return getActiveOuterData(st).activeXs;
}

/** Menginterpolasi ketebalan GA Total pada posisi koordinat X tertentu */
export function evalOuterGaAt(st, x) {
    const { activeXs: xs, activeCount } = getActiveOuterData(st);
    const gs = (st.gauges || []).slice(0, activeCount).map((v) => parseFloat(v) || 0);
    const n = xs.length;

    if (n === 0) return 0;
    if (x <= xs[0]) return gs[0];
    if (x >= xs[n - 1]) return gs[n - 1];

    for (let i = 0; i < n - 1; i++) {
        if (x >= xs[i] - 1e-6 && x <= xs[i + 1] + 1e-6) {
            const dx = xs[i + 1] - xs[i];
            if (Math.abs(dx) < 1e-9) return gs[i];
            const t = (x - xs[i]) / dx;
            return fmtNum(gs[i] + t * (gs[i + 1] - gs[i]));
        }
    }

    return 0;
}

/** Menyaring opsi dropdown Posisi sesuai mode Black/White */
export function getAnchorOptionsForRow(sidewallType, currentMode) {
    const isWhite = sidewallType === "white";
    return ANCHOR_OPTIONS.filter((opt) => !opt.whiteOnly || isWhite || opt.value === currentMode);
}

/** Menghitung jumlah titik aktif pada potongan compound (abaikan kolom kosong di ujung kanan) */
export function getActiveCompCount(c) {
    const gauges = Array.isArray(c?.gauges) ? c.gauges : [];
    const widths = Array.isArray(c?.widths) ? c.widths : [];
    const isCustom = c?.anchor_mode === "custom";

    for (let i = gauges.length - 1; i >= 0; i--) {
        const hasGa = !isBlankVal(gauges[i]);
        const hasW = isCustom && !isBlankVal(widths[i]);
        if (hasGa || hasW) return i + 1;
    }

    return 0;
}

/**
 * Menentukan koordinat X dan lebar segmen otomatis tiap compound non-induk.
 * Jika forceCount > 0 (misal saat tombol Salin GA di form kosong), memakai jumlah titik tersebut.
 */
export function resolveCompXs(st, c, forceCount = 0) {
    const { activeXs: outerXs } = getActiveOuterData(st);
    const nOuter = outerXs.length;
    const activeCount = getActiveCompCount(c);
    const m = forceCount > 0 ? forceCount : activeCount;
    const mode = VALID_ANCHORS.includes(c?.anchor_mode) ? c.anchor_mode : "custom";

    // Jika potongan belum diisi sama sekali, tandai kosong tanpa menampilkan error
    if (forceCount === 0 && activeCount === 0) {
        return { xs: [], widths: [], activeCount: 0, isEmpty: true, error: null };
    }

    if (m < 2) {
        return { xs: [], widths: [], activeCount, isEmpty: false, error: "Minimal 2 titik GA (#0 dan #1)." };
    }

    if (mode !== "custom" && nOuter < 2) {
        return { xs: [], widths: [], activeCount, isEmpty: false, error: "Lengkapi Width Total & GA Total terlebih dahulu." };
    }

    let xs = [];
    if (mode === "left") {
        if (m > nOuter) {
            return { xs: [], widths: [], activeCount, isEmpty: false, error: `Titik GA aktif (${m}) melebihi Width Total aktif (${nOuter} titik).` };
        }
        xs = outerXs.slice(0, m);
    } else if (mode === "right_cl") {
        const cl = Math.max(0, parseFloat(c.cl) || 0);
        if (cl > 1e-6) {
            const startOuterIdx = nOuter - (m - 1);
            if (startOuterIdx < 0) {
                return { xs: [], widths: [], activeCount, isEmpty: false, error: `Titik GA aktif (${m}) melebihi Width Total aktif (${nOuter} titik).` };
            }
            const xSecond = outerXs[startOuterIdx];
            const xFirst = fmtNum(xSecond - cl);
            if (xFirst < -1e-4) {
                return { xs: [], widths: [], activeCount, isEmpty: false, error: `CL (${cl} mm) terlalu besar (X awal = ${xFirst} mm).` };
            }
            xs = [Math.max(0, xFirst), ...outerXs.slice(startOuterIdx)];
        } else {
            if (m > nOuter) {
                return { xs: [], widths: [], activeCount, isEmpty: false, error: `Titik GA aktif (${m}) melebihi Width Total aktif (${nOuter} titik).` };
            }
            xs = outerXs.slice(nOuter - m);
        }
    } else if (mode === "grid") {
        const sIdx = Math.max(0, parseInt(c.start_idx, 10) || 0);
        if (sIdx + m > nOuter) {
            return { xs: [], widths: [], activeCount, isEmpty: false, error: `Mulai #${sIdx} + ${m} titik aktif melewati batas #${nOuter - 1}.` };
        }
        xs = outerXs.slice(sIdx, sIdx + m);
    } else {
        let cum = 0;
        for (let i = 0; i < m; i++) {
            const w = parseFloat((c.widths || [])[i]) || 0;
            cum = i === 0 ? w : cum + w;
            xs.push(fmtNum(cum));
        }
    }

    const widths = xs.map((xv, i) => (i === 0 ? xv : fmtNum(xv - xs[i - 1])));
    return { xs, widths, activeCount: m, isEmpty: false, error: null };
}

/** Menormalkan struktur state dari DB / JSON / template default agar selalu konsisten */
export function normalizeState(rawState, forcedType, defaultStates) {
    const st = cloneDeep(rawState);
    st.sidewall_type = forcedType === "white" ? "white" : "black";
    const defBase = defaultStates[st.sidewall_type];

    if (!st.meta || typeof st.meta !== "object") st.meta = { die_no: "", code_no: "" };
    if (!st.non_ss || typeof st.non_ss !== "object") st.non_ss = cloneDeep(defBase.non_ss);

    if (!Array.isArray(st.components) || st.components.length === 0) {
        st.components = [cloneDeep(defBase.components[0])];
    } else {
        const mainIdx = st.components.findIndex((c) => Boolean(c.is_main));
        if (mainIdx > 0) {
            const [mainComp] = st.components.splice(mainIdx, 1);
            st.components.unshift(mainComp);
        }

        st.components.forEach((c, idx) => {
            c.is_main = idx === 0 ? 1 : 0;
            if (idx === 0) {
                c.anchor_mode = "custom";
                c.cl = "";
                c.start_idx = 0;
                c.widths = [];
                c.gauges = [];
            } else {
                if (!VALID_ANCHORS.includes(c.anchor_mode)) c.anchor_mode = "custom";
                c.cl = isBlankVal(c.cl) ? "" : Math.max(0, parseFloat(c.cl) || 0);
                c.start_idx = Math.max(0, parseInt(c.start_idx, 10) || 0);
                if (!Array.isArray(c.gauges) || c.gauges.length < 2) c.gauges = ["", ""];
                if (!Array.isArray(c.widths)) c.widths = [];
                if (c.anchor_mode === "custom") {
                    while (c.widths.length < c.gauges.length) c.widths.push("");
                }
            }
        });
    }

    return st;
}

/** Membuat objek ruang kerja baru (Black atau White) dalam kondisi bersih */
export function createWorkspace(defaultStates, type) {
    const key = type === "white" ? "white" : "black";
    return {
        state: normalizeState(defaultStates[key], key, defaultStates),
        loadedRecordId: null,
        loadedDieNo: null,
        loadedCodeNo: null,
        suggestedNextDieNo: null,
        loadedCompSig: null,
        referenceFromDieNo: null,
        combinedT107: null,
    };
}

/** Template default RimCushion (RC): 4 segmen kosong (5 titik: #0 CL .. #4) */
export function buildDefaultRcComp(st, ref) {
    return {
        name: "RimCushion",
        code_no: st.meta.code_no || ref.code_no || "",
        compd: "",
        length: ref.length ?? "",
        no: ref.no ?? "",
        grav: "",
        is_main: 0,
        anchor_mode: "right_cl",
        cl: "",
        start_idx: 0,
        widths: [],
        gauges: ["", "", "", "", ""],
    };
}

/** Template default BEC: 3 segmen kosong (4 titik: #0 .. #3) */
export function buildDefaultBecComp(st, ref) {
    return {
        name: "BEC",
        code_no: st.meta.code_no || ref.code_no || "",
        compd: "",
        length: ref.length ?? "",
        no: ref.no ?? "",
        grav: "",
        is_main: 0,
        anchor_mode: "left",
        cl: "",
        start_idx: 0,
        widths: [],
        gauges: ["", "", "", ""],
    };
}

/** Template default WSW: 5 segmen kosong (6 titik: #0 .. #5) */
export function buildDefaultWswComp(st, ref) {
    const nOuter = (st.gauges || []).length;
    const m = 6;
    const maxStart = Math.max(0, nOuter - m);

    return {
        name: "WSW",
        code_no: st.meta.code_no || ref.code_no || "",
        compd: "",
        length: ref.length ?? "",
        no: ref.no ?? "",
        grav: "",
        is_main: 0,
        anchor_mode: "grid",
        cl: "",
        start_idx: Math.min(2, maxStart),
        widths: [],
        gauges: ["", "", "", "", "", ""],
    };
}