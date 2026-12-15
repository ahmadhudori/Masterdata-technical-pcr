const FILL_COLORS = [
    "#dbeafe",
    "#fef3c7",
    "#dcfce7",
    "#fce7f3",
    "#ede9fe",
    "#ffedd5",
    "#cffafe",
    "#e2e8f0",
];

const LINE_COLORS = [
    "#2563eb",
    "#d97706",
    "#059669",
    "#db2777",
    "#7c3aed",
    "#ea580c",
    "#0891b2",
    "#475569",
];

const formatNumber = (value) =>
    Number(value ?? 0)
        .toFixed(2)
        .replace(/\.?0+$/, "");

const polygonPoints = (topPoints = [], bottomPoints = [], tx, ty) => {
    const top = topPoints.map((point) => `${tx(point.x)},${ty(point.y)}`);

    const bottom = [...bottomPoints]
        .reverse()
        .map((point) => `${tx(point.x)},${ty(point.y)}`);

    return [...top, ...bottom].join(" ");
};

/*
|--------------------------------------------------------------------------
| T1-07 CONTOUR
|--------------------------------------------------------------------------
*/

export function T107Contour({ result, colorMode = false }) {
    if (
        !result ||
        (result.errors ?? []).length > 0 ||
        Number(result.total_width) <= 0
    ) {
        return (
            <div className="p-5 text-sm text-red-600">
                Kontur belum dapat digambar. Periksa peringatan di atas.
            </div>
        );
    }

    const pts = result.outer_pts ?? [];
    const segments = result.segments ?? [];
    const components = result.components ?? [];
    const totalWidth = Number(result.total_width);
    const maxGauge = Math.max(Number(result.max_gauge), 0.5);

    const svgW = 820;
    const svgH = 230;
    const padL = 18;
    const padR = 48;
    const drawW = svgW - padL - padR;
    const scaleX = drawW / totalWidth;

    const baseY = 150;
    const maxH = 44;
    const scaleY = maxH / maxGauge;

    const tx = (x) => Number((padL + x * scaleX).toFixed(2));
    const ty = (y) => Number((baseY - y * scaleY).toFixed(2));

    const xStart = tx(0);
    const xEnd = tx(totalWidth);
    const dimY = 28;

    const outerPoly = [
        `${tx(0)},${baseY}`,
        ...pts.map((point) => `${tx(point.x)},${ty(point.y)}`),
        `${tx(totalWidth)},${baseY}`,
    ].join(" ");

    const mainIndex = components.findIndex((component) =>
        Boolean(component.is_main),
    );

    return (
        <div className="w-full overflow-x-auto bg-white">
            <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="block h-auto w-full min-w-[650px]"
                style={{
                    fontFamily: "Arial, Helvetica, sans-serif",
                }}
            >
                <defs>
                    <marker
                        id="sidewall-arr-end"
                        viewBox="0 0 10 10"
                        refX="9"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto"
                    >
                        <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#111" />
                    </marker>

                    <marker
                        id="sidewall-arr-start"
                        viewBox="0 0 10 10"
                        refX="1"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto"
                    >
                        <path d="M 10 1.5 L 0 5 L 10 8.5 z" fill="#111" />
                    </marker>
                </defs>

                {/* 1. DIMENSI TOTAL */}
                <line
                    x1={xStart}
                    y1="20"
                    x2={xStart}
                    y2={baseY}
                    stroke="#111"
                    strokeWidth="0.9"
                />

                <line
                    x1={xEnd}
                    y1="20"
                    x2={xEnd}
                    y2={baseY}
                    stroke="#111"
                    strokeWidth="0.9"
                />

                <line
                    x1={xStart}
                    y1={dimY}
                    x2={xEnd}
                    y2={dimY}
                    stroke="#111"
                    strokeWidth="1.1"
                    markerStart="url(#sidewall-arr-start)"
                    markerEnd="url(#sidewall-arr-end)"
                />

                <line
                    x1={xEnd}
                    y1={dimY}
                    x2={xEnd + 34}
                    y2={dimY}
                    stroke="#111"
                    strokeWidth="1.1"
                    markerEnd="url(#sidewall-arr-end)"
                />

                <text
                    x={(xStart + xEnd) / 2}
                    y="22"
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="bold"
                    fill="#111"
                >
                    {formatNumber(totalWidth)}
                </text>

                {/* 2. LEBAR SEGMEN */}
                {segments.map((segment, index) => {
                    const px1 = tx(pts[index]?.x ?? 0);
                    const px2 = tx(pts[index + 1]?.x ?? 0);
                    const centerX = (px1 + px2) / 2;

                    return (
                        <g key={`segment-${index}`}>
                            <text
                                x={centerX}
                                y="58"
                                textAnchor="middle"
                                fontSize={px2 - px1 < 18 ? "9.5" : "11.5"}
                                fill="#111"
                            >
                                {formatNumber(segment)}
                            </text>

                            {index > 0 && (
                                <line
                                    x1={px1}
                                    y1="45"
                                    x2={px1}
                                    y2="62"
                                    stroke="#111"
                                    strokeWidth="0.9"
                                />
                            )}
                        </g>
                    );
                })}

                {/* 3. WARNA COMPOUND */}
                {colorMode && mainIndex >= 0 && (
                    <polygon
                        points={outerPoly}
                        fill={FILL_COLORS[mainIndex % FILL_COLORS.length]}
                        stroke="none"
                    />
                )}

                {colorMode &&
                    components.map((component, index) => {
                        if (component.is_main || !component.top_pts?.length) {
                            return null;
                        }

                        return (
                            <polygon
                                key={`fill-${index}`}
                                points={polygonPoints(
                                    component.top_pts,
                                    component.bot_pts,
                                    tx,
                                    ty,
                                )}
                                fill={FILL_COLORS[index % FILL_COLORS.length]}
                                stroke="none"
                            />
                        );
                    })}

                {/* 4. GARIS POTONGAN COMPOUND */}
                {components.map((component, index) => {
                    if (component.is_main || !component.top_pts?.length) {
                        return null;
                    }

                    return (
                        <polygon
                            key={`outline-${index}`}
                            points={polygonPoints(
                                component.top_pts,
                                component.bot_pts,
                                tx,
                                ty,
                            )}
                            fill="none"
                            stroke="#111"
                            strokeWidth="1.05"
                        />
                    );
                })}

                {/* 5. GARIS KONTUR LUAR */}
                <polygon
                    points={outerPoly}
                    fill="none"
                    stroke="#111"
                    strokeWidth="1.35"
                />

                {/* 6. LABEL GAUGE */}
                {(() => {
                    let lastX = -999;

                    return pts.map((point, index) => {
                        let gx = tx(point.x);
                        let fontSize = 11;

                        if (gx - lastX < 22) {
                            gx = lastX + 21;
                            fontSize = 9.5;
                        }

                        lastX = gx;

                        return (
                            <text
                                key={`gauge-${index}`}
                                x={gx}
                                y="173"
                                textAnchor="middle"
                                fontSize={fontSize}
                                fill="#111"
                            >
                                {Number(point.y).toFixed(1)}
                            </text>
                        );
                    });
                })()}

                {/* 7. DIMENSI SPLICE */}
                {components
                    .filter((component) => component.dim_span)
                    .map((component, index) => {
                        const dim = component.dim_span;
                        const x1 = tx(dim.x1);
                        const x2 = tx(dim.x2);
                        const yLine = 207 + index * 16;

                        return (
                            <g key={`splice-${index}`}>
                                <line
                                    x1={x1}
                                    y1="182"
                                    x2={x1}
                                    y2={yLine + 6}
                                    stroke="#111"
                                    strokeWidth="0.9"
                                />

                                <line
                                    x1={x2}
                                    y1="182"
                                    x2={x2}
                                    y2={yLine + 6}
                                    stroke="#111"
                                    strokeWidth="0.9"
                                />

                                <line
                                    x1={x1}
                                    y1={yLine}
                                    x2={x2}
                                    y2={yLine}
                                    stroke="#111"
                                    strokeWidth="1"
                                    markerStart="url(#sidewall-arr-start)"
                                    markerEnd="url(#sidewall-arr-end)"
                                />

                                <text
                                    x={(x1 + x2) / 2}
                                    y={yLine - 4}
                                    textAnchor="middle"
                                    fontSize="11"
                                    fill="#111"
                                >
                                    {formatNumber(dim.w)}
                                </text>
                            </g>
                        );
                    })}
            </svg>
        </div>
    );
}

/*
|--------------------------------------------------------------------------
| COMPOUND PREVIEW CHART
|--------------------------------------------------------------------------
*/

export function CompoundPreview({ result }) {
    if (
        !result ||
        (result.errors ?? []).length > 0 ||
        Number(result.total_width) <= 0
    ) {
        return null;
    }

    const pts = result.outer_pts ?? [];
    const components = result.components ?? [];
    const totalWidth = Number(result.total_width);
    const maxY = Math.max(7, Math.ceil(Number(result.max_gauge) + 1.5));

    const w = 920;
    const h = 310;

    const padL = 46;
    const padR = 22;
    const padT = 30;
    const padB = 58;

    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const tx = (x) => Number((padL + (x / totalWidth) * plotW).toFixed(2));

    const ty = (y) => Number((padT + plotH - (y / maxY) * plotH).toFixed(2));

    const outerPoly = [
        `${tx(0)},${ty(0)}`,
        ...pts.map((point) => `${tx(point.x)},${ty(point.y)}`),
        `${tx(totalWidth)},${ty(0)}`,
    ].join(" ");

    const stepX = totalWidth > 200 ? 20 : 10;

    const xTicks = [];
    for (let x = 0; x <= totalWidth; x += stepX) {
        xTicks.push(x);
    }

    const mainIndex = components.findIndex((component) =>
        Boolean(component.is_main),
    );

    return (
        <section className="mt-6 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-4">
                <h2 className="text-base font-bold text-gray-800">
                    Pratinjau Potongan per Compound
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                    Total Luas: {Number(result.total_area_cm2).toFixed(3)} cm²
                </p>
            </div>

            <div className="w-full overflow-x-auto p-3">
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox={`0 0 ${w} ${h}`}
                    className="block h-auto w-full min-w-[700px]"
                    style={{
                        fontFamily: "Segoe UI, Arial, sans-serif",
                    }}
                >
                    {/* GRID HORIZONTAL */}
                    {Array.from({ length: maxY + 1 }, (_, y) => {
                        const py = ty(y);

                        return (
                            <g key={`grid-y-${y}`}>
                                <line
                                    x1={padL}
                                    y1={py}
                                    x2={w - padR}
                                    y2={py}
                                    stroke="#e2e8f0"
                                    strokeWidth="1"
                                />

                                <text
                                    x={padL - 8}
                                    y={py + 4}
                                    textAnchor="end"
                                    fontSize="10"
                                    fill="#64748b"
                                >
                                    {y}
                                </text>
                            </g>
                        );
                    })}

                    {/* GRID VERTIKAL */}
                    {xTicks.map((x) => {
                        const px = tx(x);

                        return (
                            <g key={`grid-x-${x}`}>
                                <line
                                    x1={px}
                                    y1={padT}
                                    x2={px}
                                    y2={padT + plotH}
                                    stroke="#f1f5f9"
                                    strokeWidth="1"
                                />

                                <text
                                    x={px}
                                    y={padT + plotH + 15}
                                    textAnchor="middle"
                                    fontSize="10"
                                    fill="#64748b"
                                >
                                    {x}
                                </text>
                            </g>
                        );
                    })}

                    {/* GARIS DASAR */}
                    <line
                        x1={padL}
                        y1={ty(0)}
                        x2={w - padR}
                        y2={ty(0)}
                        stroke="#64748b"
                        strokeWidth="1.2"
                    />

                    {/* AREA COMPOUND UTAMA */}
                    {mainIndex >= 0 && (
                        <polygon
                            points={outerPoly}
                            fill={FILL_COLORS[mainIndex % FILL_COLORS.length]}
                            fillOpacity="0.7"
                            stroke="none"
                        />
                    )}

                    {/* AREA COMPOUND SISA */}
                    {components.map((component, index) => {
                        if (component.is_main || !component.top_pts?.length) {
                            return null;
                        }

                        return (
                            <polygon
                                key={`preview-compound-${index}`}
                                points={polygonPoints(
                                    component.top_pts,
                                    component.bot_pts,
                                    tx,
                                    ty,
                                )}
                                fill={FILL_COLORS[index % FILL_COLORS.length]}
                                fillOpacity="0.85"
                                stroke={LINE_COLORS[index % LINE_COLORS.length]}
                                strokeWidth="1.8"
                            />
                        );
                    })}

                    {/* GARIS KONTUR LUAR */}
                    <polyline
                        points={pts
                            .map((point) => `${tx(point.x)},${ty(point.y)}`)
                            .join(" ")}
                        fill="none"
                        stroke="#ea580c"
                        strokeWidth="2"
                    />

                    {/* TITIK DAN LABEL GAUGE */}
                    {pts.map((point, index) => {
                        const cx = tx(point.x);
                        const cy = ty(point.y);

                        return (
                            <g key={`preview-point-${index}`}>
                                <circle cx={cx} cy={cy} r="3" fill="#ea580c" />

                                <text
                                    x={cx}
                                    y={cy - 7}
                                    textAnchor="middle"
                                    fontSize="9.5"
                                    fontWeight="600"
                                    fill="#9a3412"
                                >
                                    {Number(point.y).toFixed(1)}
                                </text>
                            </g>
                        );
                    })}

                    {/* LEGENDA */}
                    {components.map((component, index) => {
                        const legX = padL + index * 165;
                        const legY = h - 14;

                        return (
                            <g key={`legend-${index}`}>
                                <rect
                                    x={legX}
                                    y={legY - 10}
                                    width="12"
                                    height="12"
                                    fill={
                                        FILL_COLORS[index % FILL_COLORS.length]
                                    }
                                    stroke={
                                        LINE_COLORS[index % LINE_COLORS.length]
                                    }
                                    strokeWidth="1.4"
                                />

                                <text
                                    x={legX + 16}
                                    y={legY}
                                    fontSize="11"
                                    fill="#1e293b"
                                >
                                    {component.name} (
                                    {Number(
                                        component.sec_area_cm2 ?? 0,
                                    ).toFixed(3)}{" "}
                                    cm²)
                                </text>
                            </g>
                        );
                    })}
                </svg>
            </div>
        </section>
    );
}
