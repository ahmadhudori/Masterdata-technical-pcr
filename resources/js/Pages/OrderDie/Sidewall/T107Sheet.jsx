// ============================================================================
// KOMPONEN: T107Sheet
// ============================================================================
// Menampilkan lembar spesifikasi Sidewall standar T1-07 (Satuan & Gabungan)
// dengan jumlah baris tabel dinamis sesuai compound (tanpa baris kosong)
// dan tata letak siap cetak 1 halaman A4 Landscape.

/** Daftar header kolom tabel spesifikasi T1-07 */
const T107_COLUMNS = [
    { label: "", width: "w-[19%]" },
    { label: "CODE NO.", width: "w-[10%]" },
    { label: "COMP'D", width: "w-[16%]" },
    { label: "WIDTH", width: "w-[9%]" },
    { label: "LENGTH", width: "w-[9%]" },
    { label: "Sec.Area cm²", width: "w-[11%]" },
    { label: "Volume cc", width: "w-[10%]" },
    { label: "Weight kg", width: "w-[8%]" },
    { label: "NO.", width: "w-[3%]" },
    { label: "GRAV.", width: "w-[5%]" },
];

/** Baris kontur SVG beserta blok identitas ASSEMBLY / DIE NO. / CODE NO. di sisi kiri */
function ContourRow({ contour, compact = false, isSecond = false }) {
    const borderCls = isSecond
        ? "border-t border-dashed border-slate-500 pt-2 pb-2.5 print:pt-1 print:pb-1"
        : "border-t-[1.5px] border-[#111] py-3 print:py-1.5";
    const heightCls = compact ? "min-h-[210px] print:min-h-0 print:py-1" : "min-h-[270px]";
    const metaCls = compact
        ? "w-[195px] print:w-[155px] text-[12.5px] pt-2 print:pt-1 print:text-[10.5px] print:leading-[1.3]"
        : "w-[195px] text-[13.5px] pt-4";

    return (
        <div className={`flex items-start px-2.5 print:break-inside-avoid ${borderCls} ${heightCls}`}>
            <div className={`shrink-0 leading-[1.5] px-1.5 break-words ${metaCls}`}>
                <div>ASSEMBLY</div>
                <div className="font-semibold">{contour?.assembly_label || ""}</div>
                <div>DIE NO. : &nbsp;&nbsp;{contour?.die_no || ""}</div>
                <div>CODE NO. : {contour?.code_no || ""}</div>
                <div className="mt-1 text-right pr-4">GA.</div>
            </div>
            <div
                className="t107-svg-wrap flex-1 overflow-x-auto print:overflow-visible"
                dangerouslySetInnerHTML={{ __html: contour?.svg_t107 || "" }}
            />
        </div>
    );
}

/** Lembar utama T1-07 (jumlah baris tabel pas mengikuti compound aktif) */
export default function T107Sheet({ t107 }) {
    const isCombined = Boolean(t107?.is_combined);
    const rows = t107?.table_rows || [];

    // Tampilkan persis sesuai jumlah compound; tampilkan 1 baris kosong hanya saat lembar belum digenerate
    const displayRows = rows.length > 0 ? rows : [null];

    // Susun daftar kontur (2 kontur untuk mode Gabungan, 1 kontur untuk mode Satuan)
    const contours = isCombined
        ? t107?.contours || []
        : [
              {
                  assembly_label: t107?.assembly_label || "",
                  die_no: t107?.die_no || "",
                  code_no: t107?.code_no || "",
                  svg_t107: t107?.svg_t107 || "",
              },
          ];

    const cellH = isCombined ? "h-[24px] print:h-[18px] py-0.5 print:py-0" : "h-[26px] py-1";
    const tableTextCls = isCombined ? "text-[12.5px] print:text-[10.5px]" : "text-[13px]";

    return (
        <div
            className={`w-full bg-white text-[#111] p-4 border border-slate-400 rounded-lg print:border-0 print:p-0 print:rounded-none print:break-inside-avoid ${
                isCombined ? "t107-combined-sheet" : ""
            }`}
        >
            <div className="w-full border-[1.5px] border-[#111] font-sans text-[#111]">
                {/* Tabel spesifikasi 10 kolom (tinggi dinamis tanpa baris kosong berlebih) */}
                <table className={`w-full border-collapse ${tableTextCls}`}>
                    <thead>
                        <tr>
                            {T107_COLUMNS.map((col, i) => (
                                <th key={i} className={`border border-[#111] px-1.5 text-center font-normal ${col.width} ${cellH}`}>
                                    {col.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {displayRows.map((row, idx) =>
                            row ? (
                                <tr key={idx}>
                                    <td className={`border border-[#111] px-2 text-left whitespace-nowrap ${cellH}`}>{row.name}</td>
                                    <td className={`border border-[#111] px-1.5 text-center ${cellH}`}>{row.code_no}</td>
                                    <td className={`border border-[#111] px-1.5 text-center ${cellH}`}>{row.compd}</td>
                                    <td className={`border border-[#111] px-1.5 text-center ${cellH}`}>{row.width_mm}</td>
                                    <td className={`border border-[#111] px-1.5 text-center ${cellH}`}>{row.length}</td>
                                    <td className={`border border-[#111] px-1.5 text-center ${cellH}`}>{row.sec_area_cm2}</td>
                                    <td className={`border border-[#111] px-1.5 text-center ${cellH}`}>{row.volume_cc}</td>
                                    <td className={`border border-[#111] px-1.5 text-center ${cellH}`}>{row.weight_kg}</td>
                                    <td className={`border border-[#111] px-1.5 text-center ${cellH}`}>{row.no}</td>
                                    <td className={`border border-[#111] px-1.5 text-center ${cellH}`}>{row.grav}</td>
                                </tr>
                            ) : (
                                <tr key={idx}>
                                    {T107_COLUMNS.map((_, cIdx) => (
                                        <td key={cIdx} className={`border border-[#111] ${cellH}`}>
                                            {cIdx === 0 ? "\u00A0" : ""}
                                        </td>
                                    ))}
                                </tr>
                            ),
                        )}
                    </tbody>
                </table>

                {/* Area gambar kontur SVG (1 baris untuk Satuan, 2 baris untuk Gabungan) */}
                {contours.map((contour, idx) => (
                    <ContourRow key={idx} contour={contour} compact={isCombined} isSecond={idx > 0} />
                ))}
            </div>
        </div>
    );
}