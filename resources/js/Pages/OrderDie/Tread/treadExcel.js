import ExcelJS from "exceljs";
import {
    analyzeGrooveMarking,
    computeOuterDerived,
    isBlankVal,
    treadTypeLabel,
} from "./treadUtils";

// ============================================================================
// HELPER UMUM EXCELJS (STYLING, FORMAT, & UNDUH FILE .XLSX)
// ============================================================================

const THIN_BORDER = {
    top: { style: "thin", color: { argb: "FFCBD5E1" } },
    left: { style: "thin", color: { argb: "FFCBD5E1" } },
    bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

const HEADER_FILL = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E293B" },
};

const SUBHEADER_FILL = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE2E8F0" },
};

const TOTAL_FILL = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF1F5F9" },
};

function sanitizeFileName(str, fallback = "tread-spec") {
    const clean = String(str || "")
        .trim()
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "");
    return clean || fallback;
}

function sanitizeSheetName(str, fallback = "Sheet1") {
    const clean = String(str || "")
        .replace(/[\[\]:*?/\\]/g, " ")
        .trim()
        .slice(0, 31);
    return clean || fallback;
}

function formatDateStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function trimContourForExcel(segments = [], capGas = []) {
    let lastFilled = -1;
    for (let i = capGas.length - 1; i >= 0; i--) {
        const hasGa = !isBlankVal(capGas[i]);
        const hasSeg = i > 0 && !isBlankVal(segments[i - 1]);
        if (hasGa || hasSeg) {
            lastFilled = i;
            break;
        }
    }
    if (lastFilled <= 0) return { segments: [], capGas: [] };
    return {
        segments: segments.slice(0, lastFilled).map((v) => parseFloat(v) || 0),
        capGas: capGas.slice(0, lastFilled + 1).map((v) => parseFloat(v) || 0),
    };
}

function formatGrooveSummary(marking) {
    const gr = marking?.groove;
    if (!gr?.enabled) return "-";
    const w = parseFloat(gr.width) || 0;
    const slots = gr.slots || [];
    let cum = 0;
    const parts = [];
    slots.forEach((s, idx) => {
        const d = parseFloat(s?.distance) || 0;
        if (d > 0) {
            cum = Number((cum + d).toFixed(1));
            parts.push(`G${idx + 1}: ${cum}`);
        }
    });
    if (w <= 0 || parts.length === 0) return "-";
    const side = marking?.side === "left" ? "Kiri CL" : "Kanan CL";
    return `W ${w} mm | ${parts.join(" / ")} (${side})`;
}

function formatAntennaSummary(item) {
    if (!item?.antenna_enabled) return "-";
    const mode =
        item.antenna_mode === "standalone" ? "Compd Terpisah" : "Gabung UT";
    const off = Number(item.antenna_offset_cl || 0);
    const offStr = off > 0 ? `+${off}` : `${off}`;
    return `${mode} (CL ${offStr}, W ${Number(item.antenna_width || 0)})`;
}

function formatWtSummary(item) {
    if (!item?.wt_enabled) return "-";
    const isSym = item.tread_type !== "asymmetric";
    const wStr =
        !isSym && !item.wing_same
            ? `L ${item.wt_bottom_l} / R ${item.wt_bottom_r}`
            : `W ${item.wt_bottom_r}`;
    return `Stop ${item.crown_stop} | ${wStr} | GA ${Number(item.wt_tip_ga || 0).toFixed(1)}`;
}

function applyRowStyle(row, opts = {}) {
    const { bold = false, fill = null, fontColor = "FF0F172A", align = null } =
        opts;
    row.eachCell({ includeEmpty: true }, (cell) => {
        cell.border = THIN_BORDER;
        cell.font = {
            name: "Calibri",
            size: 10,
            bold,
            color: { argb: fontColor },
        };
        if (fill) cell.fill = fill;
        if (align) cell.alignment = { vertical: "middle", horizontal: align };
    });
}

function autoFitColumns(ws, minW = 8, maxW = 36) {
    ws.columns.forEach((col) => {
        let maxLen = minW;
        col.eachCell({ includeEmpty: false }, (cell) => {
            const val = cell.value;
            const len = val !== null && val !== undefined ? String(val).length : 0;
            if (len + 3 > maxLen) maxLen = len + 3;
        });
        col.width = Math.min(maxW, Math.max(minW, maxLen));
    });
}

async function downloadWorkbook(wb, filename) {
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// ============================================================================
// FORMAT A: LEMBAR PER SPESIFIKASI (FORM AKTIF — 1 NILAI = 1 KOLOM KE KANAN)
// ============================================================================

export async function exportFormatAExcel(state, syncData) {
    const wb = new ExcelJS.Workbook();
    wb.creator = "App-MasterTech-PCR";
    wb.created = new Date();

    const sheetData = syncData?.sheet || {};
    const dieNo =
        (sheetData.meta?.die_no || state.meta?.die_no || "")
            .trim()
            .toUpperCase() || "DRAFT";
    const codeNo =
        (sheetData.meta?.code_no || state.meta?.code_no || "")
            .trim()
            .toUpperCase() || "-";
    const wsName = sanitizeSheetName(`${dieNo}_${codeNo}`, "Die Tread");
    const ws = wb.addWorksheet(wsName);

    // 1. Judul & Identitas
    const titleRow = ws.addRow(["SPESIFIKASI DIE TREAD (FORMAT A)"]);
    titleRow.font = {
        name: "Calibri",
        size: 13,
        bold: true,
        color: { argb: "FF0F172A" },
    };
    ws.addRow([]);

    const gm = analyzeGrooveMarking(state.marking);
    const activeMkLabels = (state.marking?.slots || [])
        .map((s, idx) => {
            const d = parseFloat(s?.distance) || 0;
            return d > 0 ? `${s.color} (${gm.markingLabels[idx]})` : null;
        })
        .filter(Boolean);

    const metaRows = [
        [
            "DIE NO.",
            dieNo,
            "CODE NO.",
            codeNo,
            "Tipe Tread",
            treadTypeLabel(state.tread_type),
        ],
        [
            "Cap Extruder",
            `Ø ${state.meta?.cap_extruder || "200"}`,
            "Total Width (mm)",
            Number(sheetData.total_width || 0),
            "Crown Width (mm)",
            Number(sheetData.crown_width || 0),
        ],
        [
            "Under Tread",
            state.ut_enabled ? `Aktif (GA ${state.ut_ga} mm)` : "Nonaktif",
            "Base Tread",
            state.base_enabled ? `Aktif (GA ${state.base_ga} mm)` : "Nonaktif",
            "Wing Tip (WT)",
            state.wt_enabled
                ? `Stop ${state.crown_stop} | W ${state.wt_bottom_r}${!state.wing_same && state.tread_type === "asymmetric" ? ` / L ${state.wt_bottom_l}` : ""} | GA ${state.wt_tip_ga}`
                : "Nonaktif",
        ],
        [
            "Antena",
            state.antenna?.enabled
                ? `${state.antenna.mode === "standalone" ? "Compd Terpisah" : "Gabung UT"} (CL ${state.antenna.offset_cl || 0}, W ${state.antenna.width || 0})`
                : "Nonaktif",
            "Groove",
            formatGrooveSummary(state.marking),
            "Marking",
            activeMkLabels.length > 0 ? activeMkLabels.join(" | ") : "-",
        ],
    ];

    metaRows.forEach((vals) => {
        const r = ws.addRow(vals);
        applyRowStyle(r);
        [1, 3, 5].forEach((cIdx) => {
            r.getCell(cIdx).fill = SUBHEADER_FILL;
            r.getCell(cIdx).font = { name: "Calibri", size: 10, bold: true };
        });
    });

    ws.addRow([]);

    // 2. Tabel Spesifikasi 10 Kolom (Tread Slab)
    const sec2Title = ws.addRow(["TABEL SPESIFIKASI COMPOUND"]);
    sec2Title.font = { name: "Calibri", size: 11, bold: true };

    const compHeader = ws.addRow([
        "TREAD SLAB",
        "CODE NO.",
        "COMP'D",
        "WIDTH (mm)",
        "LENGTH (mm)",
        "Sec.Area (cm²)",
        "Volume (cc)",
        "Weight (kg)",
        "NO.",
        "GRAV.",
    ]);
    applyRowStyle(compHeader, {
        bold: true,
        fill: HEADER_FILL,
        fontColor: "FFFFFFFF",
        align: "center",
    });

    const tableRows = sheetData.table_rows || [];
    tableRows.forEach((row) => {
        const r = ws.addRow([
            row.name || "",
            row.code_no || "",
            row.compd || "",
            Number(row.width_mm || 0),
            Number(row.length || 0),
            Number(row.sec_area_cm2 || 0),
            Number(row.volume_cc || 0),
            Number(row.weight_kg || 0),
            row.no === "" ? "" : Number(row.no),
            Number(row.grav || 0),
        ]);
        applyRowStyle(r);
        r.getCell(4).numFmt = "0.0";
        r.getCell(5).numFmt = "0";
        r.getCell(6).numFmt = "0.000";
        r.getCell(7).numFmt = "0.000";
        r.getCell(8).numFmt = "0.000";
        r.getCell(10).numFmt = "0.000";
    });

    const totalRow = ws.addRow([
        "TOTAL",
        "",
        "",
        Number(sheetData.total_width || 0),
        "",
        Number(sheetData.total_area_cm2 || 0),
        "",
        Number(sheetData.total_weight_kg || 0),
        "",
        "",
    ]);
    applyRowStyle(totalRow, { bold: true, fill: TOTAL_FILL });
    totalRow.getCell(4).numFmt = "0.0";
    totalRow.getCell(6).numFmt = "0.000";
    totalRow.getCell(8).numFmt = "0.000";

    ws.addRow([]);

    // 3. Profil Kontur Mendatar (1 Nilai = 1 Kolom ke Kanan)
    const sec3Title = ws.addRow([
        `PROFIL KONTUR MENDATAR (${state.tread_type === "asymmetric" ? "Penuh Kiri → Kanan" : "Setengah CL → Ujung Kanan"})`,
    ]);
    sec3Title.font = { name: "Calibri", size: 11, bold: true };

    const trimmed = trimContourForExcel(state.segments, state.cap_gas);
    const trimmedState = {
        ...state,
        segments: trimmed.segments,
        cap_gas: trimmed.capGas,
    };
    const derived = computeOuterDerived(trimmedState);
    const tipGaNum = Math.max(0, parseFloat(state.wt_tip_ga) || 0);

    const ptHeaders = ["Titik Kontur", ...trimmed.capGas.map((_, i) => `#${i}`)];
    const widthVals = ["Total Width (mm)", 0, ...trimmed.segments];
    const capGaVals = [
        "Cap Tread GA (mm)",
        ...trimmed.capGas.map((v, i) => {
            const kind = derived.totCells[i]?.kind;
            if (kind === "wt_tip") return tipGaNum;
            if (kind === "wt_mid") return "—";
            return v;
        }),
    ];
    const totGaVals = [
        "Total GA (mm)",
        ...derived.totCells.map((c) => (c.text === "-" ? "" : Number(c.text))),
    ];
    const xKumVals = [
        "X Kum. (mm)",
        ...derived.displayXs.map((v, i) => (i === 0 ? 0 : v ?? "")),
    ];

    const rPt = ws.addRow(ptHeaders);
    applyRowStyle(rPt, {
        bold: true,
        fill: HEADER_FILL,
        fontColor: "FFFFFFFF",
        align: "center",
    });
    rPt.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

    [widthVals, capGaVals, totGaVals, xKumVals].forEach((vals, rIdx) => {
        const r = ws.addRow(vals);
        applyRowStyle(r, { align: "center" });
        r.getCell(1).fill = SUBHEADER_FILL;
        r.getCell(1).font = { name: "Calibri", size: 10, bold: true };
        r.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
        for (let c = 2; c <= vals.length; c++) {
            const cell = r.getCell(c);
            if (typeof cell.value === "number") {
                cell.numFmt = rIdx === 1 || rIdx === 2 ? "0.0" : "0.##";
            }
        }
    });

    autoFitColumns(ws, 9, 32);
    ws.getColumn(1).width = 22;

    const fname = `Tread_Spec_${sanitizeFileName(dieNo)}_${sanitizeFileName(codeNo)}_${formatDateStamp()}.xlsx`;
    await downloadWorkbook(wb, fname);
}

// ============================================================================
// FORMAT B: REKAP DATABASE (2 SHEET: REKAP KONTUR + DETAIL COMPOUND)
// ============================================================================

export async function exportFormatBExcel(items = []) {
    const wb = new ExcelJS.Workbook();
    wb.creator = "App-MasterTech-PCR";
    wb.created = new Date();

    const maxSegs = items.reduce(
        (m, it) => Math.max(m, (it.segments || []).length),
        0,
    );
    const maxGas = items.reduce(
        (m, it) => Math.max(m, (it.cap_gas || []).length),
        0,
    );

    // ------------------------------------------------------------------------
    // SHEET 1: REKAP KONTUR (1 BARIS = 1 SPESIFIKASI + W1..Wn & CAP GA0..GAn)
    // ------------------------------------------------------------------------
    const wsRekap = wb.addWorksheet("Rekap Kontur", {
        views: [{ state: "frozen", xSplit: 2, ySplit: 1 }],
    });

    const fixedHeaders = [
        "DIE NO.",
        "CODE NO.",
        "Tipe",
        "Ext.",
        "Comp",
        "Total W (mm)",
        "Crown W (mm)",
        "UT (GA)",
        "Base (GA)",
        "WT",
        "Antena",
        "Cap COMPD",
        "UT COMPD",
        "Base COMPD",
        "WT COMPD",
        "Antena COMPD",
        "Length (mm)",
        "Total Area (cm²)",
        "Total Weight (kg)",
        "Groove",
        "Marking",
        "Update",
    ];

    const dynWHeaders = Array.from({ length: maxSegs }, (_, i) => `W${i + 1}`);
    const dynGaHeaders = Array.from({ length: maxGas }, (_, i) => `CAP GA${i}`);

    const hdrRow1 = wsRekap.addRow([
        ...fixedHeaders,
        ...dynWHeaders,
        ...dynGaHeaders,
    ]);
    applyRowStyle(hdrRow1, {
        bold: true,
        fill: HEADER_FILL,
        fontColor: "FFFFFFFF",
        align: "center",
    });

    items.forEach((item) => {
        const compByKey = {};
        (item.compounds || []).forEach((c) => {
            compByKey[c.comp_key] = c;
        });

        const capLen = Number(compByKey.cap?.length_mm || 0);
        const segVals = Array.from({ length: maxSegs }, (_, i) =>
            typeof item.segments?.[i] === "number" ? item.segments[i] : "",
        );
        const gaVals = Array.from({ length: maxGas }, (_, i) =>
            typeof item.cap_gas?.[i] === "number" ? item.cap_gas[i] : "",
        );

        const r = wsRekap.addRow([
            item.die_no || "",
            item.code_no || "",
            treadTypeLabel(item.tread_type),
            `Ø ${item.cap_extruder || "200"}`,
            Number(item.comp_count || 0),
            Number(item.total_width_mm || 0),
            Number(item.crown_width_mm || 0),
            item.ut_enabled ? Number(item.ut_ga || 0) : "-",
            item.base_enabled ? Number(item.base_ga || 0) : "-",
            formatWtSummary(item),
            formatAntennaSummary(item),
            compByKey.cap?.compd_code || "-",
            compByKey.ut?.compd_code || "-",
            compByKey.base?.compd_code || "-",
            compByKey.wt?.compd_code || "-",
            compByKey.ant?.compd_code || "-",
            capLen > 0 ? capLen : "",
            Number(item.total_area_cm2 || 0),
            Number(item.total_weight_kg || 0),
            formatGrooveSummary(item.marking),
            item.marking_summary || "-",
            item.updated_at_str || "",
            ...segVals,
            ...gaVals,
        ]);

        applyRowStyle(r);
        r.getCell(6).numFmt = "0.0";
        r.getCell(7).numFmt = "0.0";
        if (typeof r.getCell(8).value === "number") r.getCell(8).numFmt = "0.0";
        if (typeof r.getCell(9).value === "number") r.getCell(9).numFmt = "0.0";
        if (typeof r.getCell(17).value === "number") r.getCell(17).numFmt = "0";
        r.getCell(18).numFmt = "0.000";
        r.getCell(19).numFmt = "0.000";

        const startGaCol = fixedHeaders.length + maxSegs + 1;
        for (let c = fixedHeaders.length + 1; c < startGaCol; c++) {
            if (typeof r.getCell(c).value === "number") {
                r.getCell(c).numFmt = "0.##";
            }
        }
        for (let c = startGaCol; c < startGaCol + maxGas; c++) {
            if (typeof r.getCell(c).value === "number") {
                r.getCell(c).numFmt = "0.0";
            }
        }
    });

    autoFitColumns(wsRekap, 8, 34);

    // ------------------------------------------------------------------------
    // SHEET 2: DETAIL COMPOUND (1 BARIS PER LAPISAN COMPOUND AKTIF)
    // ------------------------------------------------------------------------
    const wsComp = wb.addWorksheet("Detail Compound", {
        views: [{ state: "frozen", xSplit: 2, ySplit: 1 }],
    });

    const compHdr = wsComp.addRow([
        "DIE NO.",
        "CODE NO.",
        "Tipe",
        "Ext.",
        "Komponen",
        "COMP'D",
        "WIDTH (mm)",
        "LENGTH (mm)",
        "Sec.Area (cm²)",
        "Volume (cc)",
        "Weight (kg)",
        "NO.",
        "GRAV.",
        "Update",
    ]);
    applyRowStyle(compHdr, {
        bold: true,
        fill: HEADER_FILL,
        fontColor: "FFFFFFFF",
        align: "center",
    });

    items.forEach((item) => {
        (item.compounds || []).forEach((c) => {
            const r = wsComp.addRow([
                item.die_no || "",
                c.code_no || item.code_no || "",
                treadTypeLabel(item.tread_type),
                `Ø ${item.cap_extruder || "200"}`,
                c.comp_name || "",
                c.compd_code || "",
                Number(c.width_mm || 0),
                Number(c.length_mm || 0),
                Number(c.sec_area_cm2 || 0),
                Number(c.volume_cc || 0),
                Number(c.weight_kg || 0),
                Number(c.qty_no || 0),
                Number(c.grav || 0),
                item.updated_at_str || "",
            ]);
            applyRowStyle(r);
            r.getCell(7).numFmt = "0.0";
            r.getCell(8).numFmt = "0";
            r.getCell(9).numFmt = "0.000";
            r.getCell(10).numFmt = "0.000";
            r.getCell(11).numFmt = "0.000";
            r.getCell(13).numFmt = "0.000";
        });
    });

    autoFitColumns(wsComp, 9, 28);

    const fname = `Rekap_Die_Tread_${formatDateStamp()}.xlsx`;
    await downloadWorkbook(wb, fname);
}