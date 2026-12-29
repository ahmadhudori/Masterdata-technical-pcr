// ============================================================================
// UTILITAS MODUL ORDER DIE: TREAD
// ============================================================================

export function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
}

export function fmtNum(v) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
}

export function isBlankVal(v) {
    return v === "" || v === null || v === undefined || String(v).trim() === "";
}

export function treadTypeLabel(type) {
    return type === "asymmetric" ? "Asimetris" : "Simetris";
}

/**
 * Mem-parse teks clipboard dari Excel (dipisahkan Tab / Newline).
 * Mendukung koma maupun titik desimal.
 */
export function parseExcelMatrix(rawText) {
    if (!rawText || typeof rawText !== "string") {
        return { isGrid: false, isMultiCell: false, rows: [] };
    }

    const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const isMultiCell =
        normalized.includes("\t") || normalized.trim().includes("\n");

    const lines = normalized.split("\n");
    while (lines.length > 0 && lines[lines.length - 1] === "") {
        lines.pop();
    }

    if (lines.length === 0) {
        return { isGrid: false, isMultiCell: false, rows: [] };
    }

    const rows = lines.map((line) =>
        line.split("\t").map((cell) => {
            const clean = cell.trim().replace(",", ".");
            if (clean === "" || clean === "-") return "";
            const num = parseFloat(clean);
            return Number.isFinite(num) ? String(num) : "";
        }),
    );

    const isGrid = isMultiCell || rows[0].length > 1 || rows.length > 1;
    return { isGrid, isMultiCell, rows };
}

/** Mengembalikan daftar baris compound yang sedang aktif sesuai toggle lapisan */
export function getActiveCompDefs(state) {
    const defs = [];
    if (state.antenna?.enabled && state.antenna?.mode === "standalone") {
        defs.push({ key: "ant", label: "Antena" });
    }
    if (state.base_enabled) {
        defs.push({ key: "base", label: "Base Tread" });
    }
    defs.push({
        key: "cap",
        label: `Cap Tread Ø ${state.meta?.cap_extruder || "200"}`,
    });
    if (state.ut_enabled) {
        defs.push({ key: "ut", label: "Under Tread" });
    }
    if (state.wt_enabled) {
        defs.push({ key: "wt", label: "WT (Wing Tip)" });
    }
    return defs;
}

/** Menentukan indeks bahu (shoulder) kiri & kanan berdasarkan jumlah segmen tampil */
export function getShoulderIndices(state) {
    const isSym = state.tread_type !== "asymmetric";
    const nSeg = (state.segments || []).length;
    const cs = state.wt_enabled
        ? Math.max(0, parseInt(state.crown_stop, 10) || 0)
        : 0;

    return {
        isSym,
        nSeg,
        cs,
        idxL: !isSym && cs > 0 ? cs : 0,
        idxR: cs > 0 ? Math.max(0, nSeg - cs) : nSeg,
    };
}

/** Menghitung koordinat X kumulatif & Total GA tiap titik untuk tabel Section 3 */
export function computeOuterDerived(state) {
    const { isSym, nSeg, cs, idxL, idxR } = getShoulderIndices(state);
    const lowerGa =
        (state.ut_enabled ? parseFloat(state.ut_ga) || 0 : 0) +
        (state.base_enabled ? parseFloat(state.base_ga) || 0 : 0);
    const tipGa = Math.max(0, parseFloat(state.wt_tip_ga) || 0);

    const segs = state.segments || [];
    const capGas = state.cap_gas || [];

    const xs = [0];
    const displayXs = [0];
    let cum = 0;
    let hasAnySeg = false;

    for (let i = 1; i < capGas.length; i++) {
        const rawSeg = segs[i - 1];
        const segVal = parseFloat(rawSeg);
        if (!isBlankVal(rawSeg) && Number.isFinite(segVal) && segVal > 0) {
            cum += segVal;
            hasAnySeg = true;
            const rounded = fmtNum(cum);
            xs.push(rounded);
            displayXs.push(rounded);
        } else {
            xs.push(fmtNum(cum));
            displayXs.push(null);
        }
    }

    const validWing = cs > 0 && idxR > idxL && idxR <= nSeg;
    const xShL = validWing ? xs[idxL] : 0;
    const yShL = validWing ? (parseFloat(capGas[idxL]) || 0) + lowerGa : 0;
    const xShR = validWing ? xs[idxR] : xs[xs.length - 1];
    const yShR = validWing ? (parseFloat(capGas[idxR]) || 0) + lowerGa : 0;
    const xEnd = xs[xs.length - 1];

    const totCells = capGas.map((cg, i) => {
        const isTipL = cs > 0 && !isSym && i === 0;
        const isTipR = cs > 0 && i === nSeg;
        const isMidL = cs > 0 && !isSym && i > 0 && i < idxL;
        const isMidR = cs > 0 && i > idxR && i < nSeg;

        if (isTipL || isTipR) {
            return {
                kind: "wt_tip",
                text: tipGa.toFixed(1),
                title: "GA Ujung WT",
            };
        }
        if (isMidL) {
            const yInterp =
                xShL > 1e-6 ? tipGa + (xs[i] / xShL) * (yShL - tipGa) : tipGa;
            return {
                kind: "wt_mid",
                text: yInterp.toFixed(1),
                title: "GA otomatis dari garis lurus Bahu Kiri → Ujung WT",
            };
        }
        if (isMidR) {
            const span = xEnd - xShR;
            const yInterp =
                span > 1e-6
                    ? yShR + ((xs[i] - xShR) / span) * (tipGa - yShR)
                    : tipGa;
            return {
                kind: "wt_mid",
                text: yInterp.toFixed(1),
                title: "GA otomatis dari garis lurus Bahu Kanan → Ujung WT",
            };
        }

        const isBlankPoint = isBlankVal(cg) && lowerGa === 0;
        return {
            kind: "auto",
            text: isBlankPoint ? "-" : ((parseFloat(cg) || 0) + lowerGa).toFixed(1),
            title: "CAP GA + UT GA + Base GA",
        };
    });

    let wtSummaryText = state.wt_enabled
        ? "Atur Crown Stop ≥ 1"
        : "Tanpa Wing Tip (WT)";
    if (validWing && hasAnySeg) {
        const wR = fmtNum(xEnd - xShR);
        const wL = isSym ? wR : fmtNum(xShL);
        wtSummaryText = isSym
            ? `Wing Kanan (${cs} seg = ${wR} mm) | Width WT: ${fmtNum(state.wt_bottom_r)} mm | GA: ${tipGa.toFixed(1)} mm`
            : `Wing Kiri (${cs} seg = ${wL} mm) & Kanan (${cs} seg = ${wR} mm) | GA: ${tipGa.toFixed(1)} mm`;
    }

    const totalWidthDisplay = isSym ? fmtNum(cum * 2) : fmtNum(cum);

    return {
        xs,
        displayXs,
        totCells,
        wtSummaryText,
        totalWidthDisplay,
        hasAnySeg,
    };
}

/** Menormalkan state dari JSON/Server agar seluruh struktur key aman dipakai React */
export function normalizeTreadState(raw, defaultState) {
    const base = cloneDeep(defaultState);
    if (!raw || typeof raw !== "object") return base;

    const merged = {
        ...base,
        tread_type: raw.tread_type === "asymmetric" ? "asymmetric" : "symmetric",
        meta: {
            die_no: raw.meta?.die_no ?? "",
            code_no: raw.meta?.code_no ?? "",
            cap_extruder: raw.meta?.cap_extruder === "150" ? "150" : "200",
        },
        ut_enabled: raw.ut_enabled ? 1 : 0,
        ut_ga: raw.ut_ga ?? "",
        base_enabled: raw.base_enabled ? 1 : 0,
        base_ga: raw.base_ga ?? "",
        wt_enabled:
            typeof raw.wt_enabled !== "undefined" ? (raw.wt_enabled ? 1 : 0) : 1,
        crown_stop:
            typeof raw.crown_stop !== "undefined" ? raw.crown_stop : 2,
        wing_same:
            typeof raw.wing_same !== "undefined" ? (raw.wing_same ? 1 : 0) : 1,
        wt_bottom_r: raw.wt_bottom_r ?? "",
        wt_bottom_l: raw.wt_bottom_l ?? raw.wt_bottom_r ?? "",
        wt_tip_ga:
            typeof raw.wt_tip_ga !== "undefined" ? raw.wt_tip_ga : 0.5,
    };

    const rawSegs = Array.isArray(raw.segments) ? raw.segments : [];
    let rawGas = Array.isArray(raw.cap_gas) ? raw.cap_gas : null;

    if (!rawGas && Array.isArray(raw.tot_gas)) {
        const lower =
            (merged.ut_enabled ? parseFloat(merged.ut_ga) || 0 : 0) +
            (merged.base_enabled ? parseFloat(merged.base_ga) || 0 : 0);
        rawGas = raw.tot_gas.map((v) =>
            Number(Math.max(0, (parseFloat(v) || 0) - lower).toFixed(2)),
        );
    }

    if (rawSegs.length > 0 && rawGas && rawGas.length === rawSegs.length + 1) {
        merged.segments = rawSegs.map((v) => (isBlankVal(v) ? "" : v));
        merged.cap_gas = rawGas.map((v) => (isBlankVal(v) ? "" : v));
    }

    merged.antenna = {
        enabled: raw.antenna?.enabled ? 1 : 0,
        mode: raw.antenna?.mode === "standalone" ? "standalone" : "merge_ut",
        offset_cl: raw.antenna?.offset_cl ?? "",
        width: raw.antenna?.width ?? "",
    };

    const defCols = ["MERAH", "ORANGE", "HIJAU"];
    const rawSlots = Array.isArray(raw.marking?.slots)
        ? raw.marking.slots
        : [];
    const rawGr = raw.marking?.groove || {};
    const rawGrSlots = Array.isArray(rawGr.slots) ? rawGr.slots : [];

    merged.marking = {
        enabled:
            typeof raw.marking?.enabled !== "undefined"
                ? raw.marking.enabled
                    ? 1
                    : 0
                : 1,
        side: raw.marking?.side === "left" ? "left" : "right",
        slots: [0, 1, 2].map((i) => ({
            distance:
                rawSlots[i]?.distance && parseFloat(rawSlots[i].distance) > 0
                    ? rawSlots[i].distance
                    : "",
            color: (rawSlots[i]?.color || defCols[i]).toUpperCase(),
        })),
        groove: {
            enabled:
                typeof rawGr.enabled !== "undefined"
                    ? rawGr.enabled
                        ? 1
                        : 0
                    : 1,
            width:
                rawGr.width && parseFloat(rawGr.width) > 0 ? rawGr.width : "",
            slots: [0, 1].map((i) => ({
                distance:
                    rawGrSlots[i]?.distance &&
                    parseFloat(rawGrSlots[i].distance) > 0
                        ? rawGrSlots[i].distance
                        : "",
            })),
        },
    };

    merged.compounds = {};
    ["ant", "base", "cap", "ut", "wt"].forEach((k) => {
        const src = raw.compounds?.[k] || {};
        merged.compounds[k] = {
            code_no: merged.meta.code_no || src.code_no || "",
            compd: src.compd ?? "",
            length: src.length && parseFloat(src.length) > 0 ? src.length : "",
            no: src.no ?? 1,
            grav: src.grav && parseFloat(src.grav) > 0 ? src.grav : "",
        };
    });

    return merged;
}

/**
 * Menghitung posisi kumulatif Groove (Opsi A: titik tengah) & Marking (±1 mm),
 * sekaligus mendeteksi tabrakan langsung di frontend saat mengetik.
 */
export function analyzeGrooveMarking(marking) {
    const mk = marking || {};
    const side = mk.side === "left" ? "left" : "right";
    const dirTxt = side === "left" ? "Atas CL " : "Bawah CL ";

    const gr = mk.groove || {};
    const grEn = Boolean(gr.enabled);
    const grW = Math.max(0, parseFloat(gr.width) || 0);
    const grHalf = grW / 2;

    let gCum = 0;
    const activeGrooves = [];
    const grooveLabels = (gr.slots || [{}, {}]).slice(0, 2).map((s, idx) => {
        const d = parseFloat(s?.distance) || 0;
        if (!grEn || d <= 0) return "Nonaktif";
        gCum = fmtNum(gCum + d);
        const start = fmtNum(gCum - grHalf);
        const end = fmtNum(gCum + grHalf);
        activeGrooves.push({
            slotNo: idx + 1,
            cum: gCum,
            start,
            end,
        });
        return grW > 0
            ? `${dirTxt}${gCum} mm (${start}–${end})`
            : `${dirTxt}${gCum} mm`;
    });

    const mkEn = Boolean(mk.enabled);
    let mCum = 0;
    const activeMarkings = [];
    const markingLabels = (mk.slots || [{}, {}, {}])
        .slice(0, 3)
        .map((s, idx) => {
            const d = parseFloat(s?.distance) || 0;
            if (!mkEn || d <= 0) return "Nonaktif";
            mCum = fmtNum(mCum + d);
            const start = fmtNum(mCum - 1);
            const end = fmtNum(mCum + 1);
            activeMarkings.push({
                slotNo: idx + 1,
                cum: mCum,
                start,
                end,
                color: (s?.color || "MERAH").toUpperCase(),
            });
            return `${dirTxt}${mCum} mm`;
        });

    const collisions = [];
    const collidedMarkingSlots = new Set();

    if (grEn && grW > 0 && activeGrooves.length > 0 && mkEn) {
        activeMarkings.forEach((mItem) => {
            activeGrooves.forEach((gItem) => {
                const overlaps =
                    mItem.start < gItem.end - 1e-6 &&
                    mItem.end > gItem.start + 1e-6;
                if (overlaps) {
                    collidedMarkingSlots.add(mItem.slotNo);
                    collisions.push(
                        `Marking ${mItem.slotNo} (${mItem.color} di ${mItem.cum} mm) bertabrakan dengan Groove ${gItem.slotNo} (area ${gItem.start}–${gItem.end} mm).`,
                    );
                }
            });
        });
    }

    const warnings = [];
    if (grEn && activeGrooves.length > 0 && grW <= 0) {
        warnings.push(
            "Groove aktif: isi Lebar Groove (> 0 mm) agar posisi groove dapat digambar & dicek.",
        );
    }
    if (grEn && grW > 0 && activeGrooves.length > 0 && gCum + grHalf > 80) {
        warnings.push(
            `Batas terjauh Groove (${fmtNum(gCum + grHalf)} mm) melebihi batas skala penggaris 80 mm.`,
        );
    }
    if (mkEn && mCum > 80) {
        warnings.push(
            `Jarak marking terjauh (${mCum} mm) melebihi batas skala penggaris 80 mm.`,
        );
    }

    return {
        grooveLabels,
        markingLabels,
        collisions,
        collidedMarkingSlots,
        warnings,
    };
}

/** Mengambil seri dasar DIE NO. tanpa akhiran revisi (contoh: TTA3328-2 -> TTA3328) */
export function getDieBase(dieNo) {
    return String(dieNo || "")
        .trim()
        .replace(/-\d+$/, "")
        .toUpperCase();
}