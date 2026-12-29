// ============================================================================
// KOMPONEN: TreadSpecSheet
// ============================================================================
// Lembar spesifikasi Die Tread: tampil lebar & jelas di layar (max-w-1120px),
// dan terkunci presisi A4 Portrait 190mm (penggaris 1:1 mm) saat dicetak.

const SHEET_COLUMNS = [
    { label: "TREAD SLAB", width: "w-[21%]", align: "left" },
    { label: "CODE NO.", width: "w-[13%]", align: "center" },
    { label: "COMP'D", width: "w-[10%]", align: "center" },
    { label: "WIDTH", width: "w-[9%]", align: "center" },
    { label: "LENGTH", width: "w-[9%]", align: "center" },
    { label: "Sec.Area cm²", width: "w-[11%]", align: "center" },
    { label: "Volume cc", width: "w-[10%]", align: "center" },
    { label: "Weight kg", width: "w-[8%]", align: "center" },
    { label: "NO.", width: "w-[4%]", align: "center" },
    { label: "GRAV.", width: "w-[5%]", align: "center" },
];

export default function TreadSpecSheet({ sheet }) {
    const rows = sheet?.table_rows || [];
    const displayRows = rows.length > 0 ? rows : [null];

    const showBaseFoot =
        Boolean(sheet?.base_enabled) && Number(sheet?.base_ga || 0) > 0;
    const showUtFoot =
        Boolean(sheet?.ut_enabled) && Number(sheet?.ut_ga || 0) > 0;

    // Base border internal sel (tanpa text-center agar tidak bentrok dengan kolom rata kiri)
    const thBase =
        "border-b border-r border-[#111] last:border-r-0 px-1.5 py-1 print:px-1 print:py-0.5 font-bold h-[28px] print:h-[22px]";
    const tdBase =
        "border-b border-r border-[#111] last:border-r-0 px-1.5 py-1 print:px-1 print:py-0.5 h-[26px] print:h-[22px]";
    const tdCenter = `${tdBase} text-center`;
    const tdLeft = `${tdBase} text-left pl-2 print:pl-1.5 whitespace-nowrap`;

    return (
        <div className="w-full bg-white text-[#111] p-4 border border-slate-400 rounded-lg overflow-x-auto print:border-0 print:p-0 print:rounded-none print:overflow-visible">
            <div className="tread-spec-sheet w-full max-w-[1120px] mx-auto border-[1.5px] border-[#111] font-sans text-[#111] bg-white">
                {/* Tabel Spesifikasi 10 Kolom */}
                <table className="w-full border-collapse text-[13px] print:text-[11px]">
                    <thead>
                        <tr className="bg-slate-50 print:bg-slate-50">
                            {SHEET_COLUMNS.map((col, idx) => (
                                <th
                                    key={idx}
                                    className={`${thBase} ${col.width} ${
                                        col.align === "left"
                                            ? "text-left pl-2 print:pl-1.5"
                                            : "text-center"
                                    }`}
                                >
                                    {col.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {displayRows.map((row, idx) => {
                            const isLast = idx === displayRows.length - 1;
                            const rowBorderCls = isLast
                                ? "[&>td]:border-b-0"
                                : "";

                            return row ? (
                                <tr key={idx} className={rowBorderCls}>
                                    <td className={tdLeft}>{row.name}</td>
                                    <td className={tdCenter}>{row.code_no}</td>
                                    <td className={tdCenter}>{row.compd}</td>
                                    <td className={tdCenter}>{row.width_mm}</td>
                                    <td className={tdCenter}>{row.length}</td>
                                    <td className={tdCenter}>
                                        {row.sec_area_cm2}
                                    </td>
                                    <td className={tdCenter}>{row.volume_cc}</td>
                                    <td className={tdCenter}>{row.weight_kg}</td>
                                    <td className={tdCenter}>{row.no}</td>
                                    <td className={tdCenter}>{row.grav}</td>
                                </tr>
                            ) : (
                                <tr key={idx} className={rowBorderCls}>
                                    {SHEET_COLUMNS.map((col, cIdx) => (
                                        <td
                                            key={cIdx}
                                            className={
                                                col.align === "left"
                                                    ? tdLeft
                                                    : tdCenter
                                            }
                                        >
                                            {cIdx === 0 ? "\u00A0" : ""}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                {/* Area Diagram Kontur Hitam-Putih */}
                <div className="border-t-[1.5px] border-[#111] px-3 py-2 print:px-2 print:py-1.5">
                    <div className="flex items-center justify-between text-[13.5px] print:text-[11.5px] mb-1 print:mb-0.5">
                        <div>
                            <strong>DIE No. :</strong> &nbsp;
                            {sheet?.meta?.die_no || ""}
                        </div>
                    </div>

                    {sheet?.svg_sheet ? (
                        <div
                            className="w-full"
                            dangerouslySetInnerHTML={{
                                __html: sheet.svg_sheet,
                            }}
                        />
                    ) : (
                        <div className="py-10 text-center text-xs text-slate-400">
                            Lengkapi profil kontur lalu klik{" "}
                            <strong>Generate Tread</strong> untuk menampilkan
                            lembar spesifikasi cetak.
                        </div>
                    )}

                    {(showBaseFoot || showUtFoot) && (
                        <div className="flex justify-end items-center flex-wrap gap-4 print:gap-3.5 text-[13px] print:text-[11px] pt-1 print:pt-0.5 pr-2.5 pl-10">
                            {showBaseFoot && (
                                <div>
                                    <strong>Base Tread</strong> &nbsp;
                                    {Number(sheet.base_ga).toFixed(1)} GA X{" "}
                                    {sheet.base_width} W
                                </div>
                            )}
                            {showUtFoot && (
                                <div>
                                    <strong>Under Tread</strong> &nbsp;
                                    {Number(sheet.ut_ga).toFixed(1)} GA X{" "}
                                    {sheet.ut_width} W
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Area Groove + Marking + Penggaris Real 1:1 mm (flush ke border luar kiri) */}
                <div className="border-t-[1.5px] border-[#111] p-0">
                    {sheet?.svg_marking_print ? (
                        <div
                            className="w-full"
                            dangerouslySetInnerHTML={{
                                __html: sheet.svg_marking_print,
                            }}
                        />
                    ) : (
                        <div className="py-8 text-center text-xs text-slate-400">
                            Blok Groove &amp; Marking 1:1 mm akan tampil di sini
                            setelah Generate.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}