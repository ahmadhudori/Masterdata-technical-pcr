import { ANCHOR_OPTIONS, fmtNum, getActiveOuterData, resolveCompXs, typeLabel } from "./sidewallUtils";

// ============================================================================
// GENERATOR EXCEL (.XLSX) MODUL DIE SIDEWALL — FORMAT A & FORMAT B
// ============================================================================
// Memakai dynamic import("exceljs") agar ukuran bundle awal halaman tetap ringan.

const THIN_BORDER = {
    top: { style: "thin", color: { argb: "FF94A3B8" } },
    left: { style: "thin", color: { argb: "FF94A3B8" } },
    bottom: { style: "thin", color: { argb: "FF94A3B8" } },
    right: { style: "thin", color: { argb: "FF94A3B8" } },
};

const TITLE_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
const SECTION_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } };
const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
const AUTO_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
const LABEL_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };

/** Memuat modul ExcelJS secara lazy dan mengembalikan instance Workbook baru */
async function createWorkbook() {
    const mod = await import("exceljs");
    const ExcelJS = mod.default || mod;
    const wb = new ExcelJS.Workbook();
    wb.creator = "Masterdata Technical PCR";
    wb.created = new Date();
    return wb;
}

/** Mengubah teks menjadi nama file / nama sheet yang aman */
function safeName(text, fallback = "Sidewall") {
    const clean = String(text || "").replace(/[\\/:*?[\]]+/g, "_").trim();
    return (clean || fallback).slice(0, 31);
}

/** Mengubah angka menjadi Number jika valid agar sel Excel bertipe numerik */
function toNumOrEmpty(val) {
    if (val === "" || val === null || val === undefined) return "";
    const n = Number(val);
    return Number.isFinite(n) ? n : val;
}

/** Mengubah label anchor_mode menjadi teks yang mudah dibaca di Excel */
function getAnchorLabel(mode, isMain = false) {
    if (isMain) return "Induk";
    const found = ANCHOR_OPTIONS.find((o) => o.value === mode);
    return found ? found.short : mode || "Custom";
}

/** Menerapkan border tipis & perataan pada rentang kolom dalam 1 baris */
function styleRowRange(row, startCol, endCol, options = {}) {
    const { bold = false, fill = null, align = "center", fontColor = "FF0F172A", fontSize = 10 } = options;
    for (let c = startCol; c <= endCol; c++) {
        const cell = row.getCell(c);
        cell.border = THIN_BORDER;
        cell.font = { name: "Calibri", size: fontSize, bold, color: { argb: fontColor } };
        cell.alignment = { vertical: "middle", horizontal: align };
        if (fill) cell.fill = fill;
    }
}

/** Menyesuaikan lebar kolom otomatis berdasarkan isi terpanjang */
function autoFitColumns(ws, minW = 9, maxW = 28) {
    ws.columns.forEach((col, idx) => {
        let longest = minW;
        col.eachCell({ includeEmpty: false }, (cell) => {
            const val = cell.value;
            const len = val !== null && val !== undefined ? String(val).length : 0;
            if (len + 2 > longest) longest = len + 2;
        });
        // Kolom pertama (label baris) diberi sedikit ruang ekstra agar tidak terpotong
        const floorW = idx === 0 ? 18 : minW;
        col.width = Math.min(maxW, Math.max(floorW, longest));
    });
}

/** Mengunduh workbook ExcelJS sebagai file .xlsx di browser */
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

/** Format stempel waktu YYYYMMDD_HHmm untuk akhiran nama file */
function getFileTimestamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

// ============================================================================
// FORMAT A: LEMBAR KERJA PER SPESIFIKASI (1 NILAI = 1 KOLOM KE KANAN)
// ============================================================================

/** Menulis 1 sheet lengkap (Identitas, Tabel T1-07, Kontur Luar, Potongan, Non-SS) */
function appendFormatASheet(wb, sheetName, state, syncData) {
    const ws = wb.addWorksheet(safeName(sheetName));
    const isWhite = state.sidewall_type === "white";
    const outerData = getActiveOuterData(state);
    const activeOuterPts = outerData.activeCount;
    const t107 = syncData?.t107 || {};
    const tableRows = t107.table_rows || [];

    // --- Judul Utama Sheet ---
    const titleRow = ws.addRow([`SIDEWALL CONTOUR SPECIFICATION — ${typeLabel(state.sidewall_type).toUpperCase()} SIDEWALL`]);
    ws.mergeCells(titleRow.number, 1, titleRow.number, 10);
    styleRowRange(titleRow, 1, 10, { bold: true, fill: TITLE_FILL, align: "left", fontColor: "FFFFFFFF", fontSize: 12 });
    titleRow.height = 24;

    // --- Blok Identitas ---
    const metaPairs = [
        ["DIE NO.", state.meta?.die_no || "-", "TIPE", `${typeLabel(state.sidewall_type)} Sidewall`],
        ["CODE NO.", state.meta?.code_no || "-", "TOTAL WIDTH (mm)", toNumOrEmpty(syncData?.total_width || outerData.totalWidth)],
        ["ASSEMBLY", t107.assembly_label || "-", "TOTAL AREA (cm²)", toNumOrEmpty(syncData?.total_area_cm2 || 0)],
    ];
    metaPairs.forEach(([k1, v1, k2, v2]) => {
        const r = ws.addRow([k1, v1, "", "", k2, v2]);
        ws.mergeCells(r.number, 2, r.number, 4);
        ws.mergeCells(r.number, 6, r.number, 10);
        styleRowRange(r, 1, 10, { align: "left" });
        r.getCell(1).font = { name: "Calibri", size: 10, bold: true };
        r.getCell(1).fill = LABEL_FILL;
        r.getCell(5).font = { name: "Calibri", size: 10, bold: true };
        r.getCell(5).fill = LABEL_FILL;
    });

    ws.addRow([]);

    // --- Bagian 1: Tabel Ringkasan Compound (10 Kolom T1-07) ---
    const sec1 = ws.addRow(["1. DAFTAR COMPOUND & PERHITUNGAN (T1-07)"]);
    ws.mergeCells(sec1.number, 1, sec1.number, 10);
    styleRowRange(sec1, 1, 10, { bold: true, fill: SECTION_FILL, align: "left", fontColor: "FF1E3A8A" });

    const compHeader = ws.addRow([
        "COMPOUND", "CODE NO.", "COMP'D", "WIDTH (mm)", "LENGTH (mm)",
        "Sec.Area (cm²)", "Volume (cc)", "Weight (kg)", "NO.", "GRAV.",
    ]);
    styleRowRange(compHeader, 1, 10, { bold: true, fill: HEADER_FILL, align: "center" });

    tableRows.forEach((item) => {
        const r = ws.addRow([
            item.name || "",
            item.code_no || "",
            item.compd || "",
            toNumOrEmpty(item.width_mm),
            toNumOrEmpty(item.length),
            toNumOrEmpty(item.sec_area_cm2),
            toNumOrEmpty(item.volume_cc),
            toNumOrEmpty(item.weight_kg),
            toNumOrEmpty(item.no),
            toNumOrEmpty(item.grav),
        ]);
        styleRowRange(r, 1, 10, { align: "center" });
        r.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
        r.getCell(4).numFmt = "0.0";
        r.getCell(5).numFmt = "0";
        r.getCell(6).numFmt = "0.000";
        r.getCell(7).numFmt = "0.000";
        r.getCell(8).numFmt = "0.000";
        r.getCell(10).numFmt = "0.000";
    });

    ws.addRow([]);

    // --- Bagian 2: Kontur Luar (Width Total & GA Total, Horizontal 1 Nilai = 1 Kolom) ---
    const outerColCount = Math.max(2, activeOuterPts + 1);
    const sec2 = ws.addRow(["2. WIDTH TOTAL & GA TOTAL (HORIZONTAL — 1 NILAI = 1 KOLOM)"]);
    ws.mergeCells(sec2.number, 1, sec2.number, Math.max(10, outerColCount));
    styleRowRange(sec2, 1, Math.max(10, outerColCount), { bold: true, fill: SECTION_FILL, align: "left", fontColor: "FF1E3A8A" });

    const titikRow = ["Titik"];
    const lebarRow = ["Lebar (mm)"];
    const gaRow = ["GA Total (mm)"];
    const xKumRow = ["X Kum. (mm)"];

    for (let i = 0; i < activeOuterPts; i++) {
        titikRow.push(`#${i}`);
        lebarRow.push(i === 0 ? 0 : toNumOrEmpty(state.segments[i - 1]));
        gaRow.push(toNumOrEmpty(state.gauges[i]));
        xKumRow.push(outerData.activeXs[i]);
    }

    const rTitik = ws.addRow(titikRow);
    styleRowRange(rTitik, 1, outerColCount, { bold: true, fill: HEADER_FILL, align: "center" });
    rTitik.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

    const rLebar = ws.addRow(lebarRow);
    styleRowRange(rLebar, 1, outerColCount, { align: "center" });
    rLebar.getCell(1).font = { name: "Calibri", size: 10, bold: true };
    rLebar.getCell(1).fill = LABEL_FILL;
    rLebar.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
    rLebar.getCell(2).fill = AUTO_FILL;

    const rGa = ws.addRow(gaRow);
    styleRowRange(rGa, 1, outerColCount, { align: "center" });
    rGa.getCell(1).font = { name: "Calibri", size: 10, bold: true };
    rGa.getCell(1).fill = LABEL_FILL;
    rGa.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

    const rXKum = ws.addRow(xKumRow);
    styleRowRange(rXKum, 1, outerColCount, { bold: true, fill: AUTO_FILL, align: "center" });
    rXKum.getCell(1).fill = LABEL_FILL;
    rXKum.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

    ws.addRow([]);

    // --- Bagian 3: Potongan per Compound (Horizontal 1 Nilai = 1 Kolom) ---
    const nonMainComps = (state.components || []).filter((c) => !c.is_main);
    if (nonMainComps.length > 0) {
        const sec3 = ws.addRow(["3. POTONGAN PER COMPOUND"]);
        ws.mergeCells(sec3.number, 1, sec3.number, 10);
        styleRowRange(sec3, 1, 10, { bold: true, fill: SECTION_FILL, align: "left", fontColor: "FF1E3A8A" });

        nonMainComps.forEach((comp) => {
            const resolved = resolveCompXs(state, comp);
            if (resolved.isEmpty || resolved.activeCount === 0) return;

            const m = resolved.activeCount;
            const colCount = m + 1;
            const isCustom = comp.anchor_mode === "custom";
            const modeText = getAnchorLabel(comp.anchor_mode, false);
            let extraInfo = "";
            if (comp.anchor_mode === "right_cl") extraInfo = ` | CL: ${comp.cl || 0} mm`;
            else if (comp.anchor_mode === "grid") extraInfo = ` | Mulai Titik: #${comp.start_idx ?? 0}`;

            const subHdr = ws.addRow([`Potongan: ${comp.name || "(Tanpa Nama)"} (${modeText}${extraInfo})`]);
            ws.mergeCells(subHdr.number, 1, subHdr.number, Math.max(6, colCount));
            styleRowRange(subHdr, 1, Math.max(6, colCount), { bold: true, fill: LABEL_FILL, align: "left" });

            const cTitik = ["Titik"];
            const cLebar = [isCustom ? "Lebar (mm)" : "Lebar (auto)"];
            const cGa = ["GA (mm)"];
            const cPosX = [isCustom ? "Pos. X (mm)" : "Pos. X (auto)"];

            for (let i = 0; i < m; i++) {
                let lbl = `#${i}`;
                if (i === 0 && isCustom) lbl = "#0 (Start)";
                else if (i === 0 && comp.anchor_mode === "right_cl") lbl = "#0 (CL)";

                cTitik.push(lbl);
                cGa.push(toNumOrEmpty(comp.gauges[i]));
                if (isCustom) {
                    cLebar.push(toNumOrEmpty(comp.widths?.[i]));
                } else {
                    cLebar.push(resolved.error ? "-" : i === 0 ? "-" : resolved.widths[i]);
                }
                cPosX.push(resolved.error ? "-" : resolved.xs[i]);
            }

            const rCt = ws.addRow(cTitik);
            styleRowRange(rCt, 1, colCount, { bold: true, fill: HEADER_FILL, align: "center" });
            rCt.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

            if (isCustom) {
                const rCw = ws.addRow(cLebar);
                styleRowRange(rCw, 1, colCount, { align: "center" });
                rCw.getCell(1).font = { name: "Calibri", size: 10, bold: true };
                rCw.getCell(1).fill = LABEL_FILL;
                rCw.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
            }

            const rCg = ws.addRow(cGa);
            styleRowRange(rCg, 1, colCount, { align: "center" });
            rCg.getCell(1).font = { name: "Calibri", size: 10, bold: true };
            rCg.getCell(1).fill = LABEL_FILL;
            rCg.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

            if (!isCustom) {
                const rCwAuto = ws.addRow(cLebar);
                styleRowRange(rCwAuto, 1, colCount, { fill: AUTO_FILL, align: "center" });
                rCwAuto.getCell(1).font = { name: "Calibri", size: 10, bold: true };
                rCwAuto.getCell(1).fill = LABEL_FILL;
                rCwAuto.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
            }

            const rCx = ws.addRow(cPosX);
            styleRowRange(rCx, 1, colCount, { bold: true, fill: AUTO_FILL, align: "center" });
            rCx.getCell(1).fill = LABEL_FILL;
            rCx.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

            ws.addRow([]);
        });
    }

    // --- Bagian 4: Non-Staining Sheet (khusus White Sidewall jika aktif) ---
    if (isWhite && state.non_ss?.enabled) {
        const ns = state.non_ss;
        const sec4 = ws.addRow(["4. NON-STAINING SHEET"]);
        ws.mergeCells(sec4.number, 1, sec4.number, 9);
        styleRowRange(sec4, 1, 9, { bold: true, fill: SECTION_FILL, align: "left", fontColor: "FF1E3A8A" });

        const nsHdr = ws.addRow(["NAMA", "CODE NO.", "COMPD", "LENGTH (mm)", "NO.", "GRAV.", "Mulai X (mm)", "Width (mm)", "Gauge (mm)"]);
        styleRowRange(nsHdr, 1, 9, { bold: true, fill: HEADER_FILL, align: "center" });

        const nsRow = ws.addRow([
            ns.name || "Non SS",
            ns.code_no || "",
            ns.compd || "",
            toNumOrEmpty(ns.length),
            toNumOrEmpty(ns.no),
            toNumOrEmpty(ns.grav),
            toNumOrEmpty(ns.start_x),
            toNumOrEmpty(ns.width),
            toNumOrEmpty(ns.gauge),
        ]);
        styleRowRange(nsRow, 1, 9, { align: "center" });
        nsRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
    }

    autoFitColumns(ws);
}

/** Mengekspor 1 atau 2 spesifikasi aktif (Black & White) ke file .xlsx Format A */
export async function exportFormatAExcel(entries) {
    const wb = await createWorkbook();

    entries.forEach(({ label, state, syncData }) => {
        appendFormatASheet(wb, label, state, syncData);
    });

    const first = entries[0]?.state;
    const baseCode = (first?.meta?.die_no || first?.meta?.code_no || "Sidewall_Spec").replace(/[^a-zA-Z0-9_-]+/g, "_");
    const suffix = entries.length > 1 ? "Black_White" : typeLabel(first?.sidewall_type);
    await downloadWorkbook(wb, `${baseCode}_${suffix}_FormatA.xlsx`);
}

// ============================================================================
// FORMAT B: REKAP DATABASE (1 BARIS = 1 SPESIFIKASI, MENDATAR KE KANAN)
// ============================================================================

/** Mengekspor rekap banyak spesifikasi dari DB ke 2 sheet (Rekap Kontur + Detail Compound) */
export async function exportFormatBExcel(items, filterMeta = {}) {
    const wb = await createWorkbook();

    // Hitung jumlah kolom W & GA terbanyak di antara seluruh data yang diekspor
    let maxSegments = 0;
    let maxGauges = 0;
    let maxCompGauges = 0;

    items.forEach((item) => {
        if ((item.segments?.length || 0) > maxSegments) maxSegments = item.segments.length;
        if ((item.gauges?.length || 0) > maxGauges) maxGauges = item.gauges.length;
        (item.components || []).forEach((c) => {
            if ((c.gauges?.length || 0) > maxCompGauges) maxCompGauges = c.gauges.length;
        });
    });

    // ------------------------------------------------------------------------
    // SHEET 1: REKAP KONTUR (1 Baris = 1 DIE NO., W1..Wn & GA0..GAn ke Kanan)
    // ------------------------------------------------------------------------
    const ws1 = wb.addWorksheet("Rekap Kontur");
    const fixedCols = ["No", "DIE NO.", "CODE NO.", "Tipe", "ASSEMBLY", "Jml Compd", "Total Width (mm)", "Total Area (cm²)", "Update"];
    const wCols = Array.from({ length: maxSegments }, (_, i) => `W${i + 1}`);
    const gaCols = Array.from({ length: maxGauges }, (_, i) => `GA${i}`);
    const hdr1 = [...fixedCols, ...wCols, ...gaCols];

    const rHdr1 = ws1.addRow(hdr1);
    styleRowRange(rHdr1, 1, hdr1.length, { bold: true, fill: TITLE_FILL, align: "center", fontColor: "FFFFFFFF" });
    rHdr1.height = 22;

    // Warnai grup header W (biru muda) & GA (amber lembut) agar cepat dibedakan
    const wStartCol = fixedCols.length + 1;
    const gaStartCol = wStartCol + maxSegments;
    for (let c = wStartCol; c < gaStartCol; c++) {
        rHdr1.getCell(c).fill = SECTION_FILL;
        rHdr1.getCell(c).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
    }
    for (let c = gaStartCol; c <= hdr1.length; c++) {
        rHdr1.getCell(c).fill = AUTO_FILL;
        rHdr1.getCell(c).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF78350F" } };
    }

    items.forEach((item, idx) => {
        const wVals = Array.from({ length: maxSegments }, (_, i) => (i < (item.segments?.length || 0) ? item.segments[i] : ""));
        const gaVals = Array.from({ length: maxGauges }, (_, i) => (i < (item.gauges?.length || 0) ? item.gauges[i] : ""));

        const r = ws1.addRow([
            idx + 1,
            item.die_no || "",
            item.code_no || "",
            typeLabel(item.sidewall_type),
            item.assembly_name || "",
            item.comp_count ?? 0,
            fmtNum(item.total_width_mm),
            Number((item.total_area_cm2 || 0).toFixed(3)),
            item.updated_at_str || "",
            ...wVals,
            ...gaVals,
        ]);

        styleRowRange(r, 1, hdr1.length, { align: "center" });
        r.getCell(2).alignment = { vertical: "middle", horizontal: "left" };
        r.getCell(2).font = { name: "Calibri", size: 10, bold: true };
        r.getCell(5).alignment = { vertical: "middle", horizontal: "left" };
        r.getCell(7).numFmt = "0.0";
        r.getCell(8).numFmt = "0.000";
    });

    // Freeze baris header & 4 kolom identitas kiri agar tetap terlihat saat scroll ke kanan
    ws1.views = [{ state: "frozen", xSplit: 4, ySplit: 1 }];
    autoFitColumns(ws1, 8, 26);

    // ------------------------------------------------------------------------
    // SHEET 2: DETAIL COMPOUND (1 Baris = 1 Compound per Spesifikasi)
    // ------------------------------------------------------------------------
    const ws2 = wb.addWorksheet("Detail Compound");
    const compFixedCols = [
        "DIE NO.", "CODE NO.", "Tipe", "Posisi", "Nama Compound", "CODE NO. Comp", "COMP'D",
        "WIDTH (mm)", "LENGTH (mm)", "Sec.Area (cm²)", "Volume (cc)", "Weight (kg)", "NO.", "GRAV.",
        "CL (mm)", "Mulai Titik",
    ];
    const compGaCols = Array.from({ length: maxCompGauges }, (_, i) => `GA${i}`);
    const hdr2 = [...compFixedCols, ...compGaCols];

    const rHdr2 = ws2.addRow(hdr2);
    styleRowRange(rHdr2, 1, hdr2.length, { bold: true, fill: TITLE_FILL, align: "center", fontColor: "FFFFFFFF" });
    rHdr2.height = 22;

    items.forEach((item) => {
        (item.components || []).forEach((c) => {
            const cGas = Array.from({ length: maxCompGauges }, (_, i) => (i < (c.gauges?.length || 0) ? c.gauges[i] : ""));
            const clCell = c.anchor_mode === "right_cl" && c.cl_mm > 0 ? c.cl_mm : "";
            const startCell = c.anchor_mode === "grid" ? `#${c.start_idx}` : "";

            const r = ws2.addRow([
                item.die_no || "",
                item.code_no || "",
                typeLabel(item.sidewall_type),
                getAnchorLabel(c.anchor_mode, Boolean(c.is_main)),
                c.comp_name || "",
                c.code_no || "",
                c.compd_code || "",
                c.width_mm ?? 0,
                c.length_mm || "",
                c.sec_area_cm2 ?? 0,
                c.volume_cc ?? 0,
                c.weight_kg ?? 0,
                c.qty_no || "",
                c.grav || "",
                clCell,
                startCell,
                ...cGas,
            ]);

            styleRowRange(r, 1, hdr2.length, { align: "center" });
            r.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
            r.getCell(5).alignment = { vertical: "middle", horizontal: "left" };
            r.getCell(8).numFmt = "0.0";
            r.getCell(10).numFmt = "0.000";
            r.getCell(11).numFmt = "0.000";
            r.getCell(12).numFmt = "0.000";
            r.getCell(14).numFmt = "0.000";
        });
    });

    ws2.views = [{ state: "frozen", xSplit: 3, ySplit: 1 }];
    autoFitColumns(ws2, 8, 24);

    const typeTag = filterMeta.type ? typeLabel(filterMeta.type) : "All";
    await downloadWorkbook(wb, `Sidewall_Rekap_Database_${typeTag}_${getFileTimestamp()}_FormatB.xlsx`);
}