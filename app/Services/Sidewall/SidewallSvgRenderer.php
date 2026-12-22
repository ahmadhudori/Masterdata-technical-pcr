<?php

declare(strict_types=1);

namespace App\Services\Sidewall;

/**
 * ============================================================================
 * RENDERER: SidewallSvgRenderer
 * ============================================================================
 * Mengubah hasil kalkulasi SidewallEngine menjadi 2 diagram vektor SVG:
 * 1. renderT107()         -> Diagram kontur hitam-putih resmi formulir T1-07.
 * 2. renderPreviewChart() -> Grafik koordinat berwarna untuk pratinjau QC.
 */
class SidewallSvgRenderer
{
    /** Memformat angka dimensi tanpa angka nol berlebih di belakang koma */
    private static function formatDim(float $val): string
    {
        return rtrim(rtrim(number_format($val, 2, '.', ''), '0'), '.');
    }

    /** Membentuk string koordinat poligon tertutup untuk kontur luar badan sidewall */
    private static function buildOuterPolygon(array $pts, float $totalWidth, callable $tx, callable $ty): string
    {
        $coords = [$tx(0.0) . ',' . $ty(0.0)];
        foreach ($pts as $pt) {
            $coords[] = $tx($pt['x']) . ',' . $ty($pt['y']);
        }
        $coords[] = $tx($totalWidth) . ',' . $ty(0.0);

        return implode(' ', $coords);
    }

    /** Membentuk string koordinat poligon tertutup di antara kurva atas & kurva bawah */
    private static function buildBandPolygon(array $topPts, array $botPts, callable $tx, callable $ty): string
    {
        $coords = [];
        foreach ($topPts as $p) {
            $coords[] = $tx($p['x']) . ',' . $ty($p['y']);
        }
        foreach (array_reverse($botPts) as $p) {
            $coords[] = $tx($p['x']) . ',' . $ty($p['y']);
        }

        return implode(' ', $coords);
    }

    // ========================================================================
    // 1. DIAGRAM KONTUR RESMI T1-07 (HITAM-PUTIH)
    // ========================================================================

    /**
     * Merender gambar vektor kontur hitam-putih resmi formulir T1-07
     * (mendukung Black/White, zona WSW, Non-SS, dan panah dimensi sisi kanan).
     * Parameter $idPrefix mencegah tabrakan ID <marker> saat mode Gabungan (2 SVG).
     */
    public static function renderT107(array $result, string $idPrefix = 't107'): string
    {
        if (!empty($result['errors']) || $result['total_width'] <= 0) {
            return '<div style="padding:18px;color:#b91c1c;">Kontur belum dapat digambar. Periksa peringatan di atas.</div>';
        }

        $pts          = $result['outer_pts'];
        $segments     = $result['segments'];
        $comps        = $result['components'];
        $nonSs        = $result['non_ss'] ?? null;
        $totalWidth   = $result['total_width'];
        $maxGaugeDisp = max((float)($result['max_gauge_display'] ?? $result['max_gauge']), 0.5);

        // Deteksi rentang kantong WSW untuk bar zona atas (Kiri | WSW | Kanan)
        $pocketSpan = null;
        foreach ($comps as $c) {
            if (!empty($c['is_top_pocket']) && !empty($c['top_pts'])) {
                $pocketSpan = ['x1' => $c['top_pts'][0]['x'], 'x2' => $c['top_pts'][count($c['top_pts']) - 1]['x']];
                break;
            }
        }

        $hasZoneBar = ($pocketSpan !== null);
        $hasNonSs   = ($nonSs !== null && !empty($nonSs['top_pts']));

        // Susun baris dimensi bawah (segmen awal/CL + total tiap compd kanan + total zona kanan)
        $dimRows        = [];
        $rightCompCount = 0;
        $unionMinX      = null;
        $unionMaxX      = null;

        foreach ($comps as $c) {
            $spans = $c['dim_spans'] ?? [];
            if (empty($spans)) continue;

            $xFirst = (float)$spans[0]['x1'];
            $xLast  = (float)$spans[count($spans) - 1]['x2'];

            // Baris A: Segmen awal (CL / potongan pertama compound kanan)
            $dimRows[] = ['type' => 'detail', 'spans' => [$spans[0]]];

            // Baris B: Lebar total compound kanan ini (jika lebih dari 1 segmen)
            if (count($spans) > 1 && ($xLast - $xFirst) > 1e-6) {
                $dimRows[] = ['type' => 'comp_total', 'spans' => [['x1' => $xFirst, 'x2' => $xLast, 'w' => $xLast - $xFirst]]];
            }

            $rightCompCount++;
            $unionMinX = ($unionMinX === null) ? $xFirst : min($unionMinX, $xFirst);
            $unionMaxX = ($unionMaxX === null) ? $xLast : max($unionMaxX, $xLast);
        }

        // Baris C: Total gabungan zona kanan (jika terdapat >= 2 compound kanan)
        if ($rightCompCount >= 2 && $unionMinX !== null && $unionMaxX !== null && ($unionMaxX - $unionMinX) > 1e-6) {
            $dimRows[] = ['type' => 'right_total', 'spans' => [['x1' => $unionMinX, 'x2' => $unionMaxX, 'w' => $unionMaxX - $unionMinX]]];
        }

        // Hitung posisi vertikal (Y) tiap baris dimensi bawah
        $baseY    = ($hasZoneBar || $hasNonSs) ? 206 : 182;
        $baseSvgH = ($hasZoneBar || $hasNonSs) ? 290 : 262;
        $curY     = $baseY + 52;
        $prevType = null;

        foreach ($dimRows as $idx => &$row) {
            if ($idx > 0) {
                $gap   = ($row['type'] === 'comp_total' && $prevType === 'detail') ? 22 : 26;
                $curY += $gap;
            }
            $row['y_line'] = $curY;
            $prevType      = $row['type'];
        }
        unset($row);

        $neededBottom = !empty($dimRows) ? ($curY + 18) : ($baseY + 44);

        // Konfigurasi kanvas & fungsi konversi koordinat (mm -> pixel SVG)
        $svgW     = 820;
        $svgH     = max($baseSvgH, $neededBottom);
        $padL     = 18;
        $padR     = 48;
        $drawW    = $svgW - $padL - $padR;
        $scaleX   = $drawW / $totalWidth;
        $dimY     = 24;
        $zoneY    = 46;
        $segTextY = $hasZoneBar ? 72 : 54;
        $maxH     = ($hasZoneBar || $hasNonSs) ? 94 : 96;
        $scaleY   = $maxH / $maxGaugeDisp;

        $tx = static fn(float $x): float => round($padL + $x * $scaleX, 2);
        $ty = static fn(float $y): float => round($baseY - $y * $scaleY, 2);

        $arrEndId   = $idPrefix . '-arr-end';
        $arrStartId = $idPrefix . '-arr-start';

        $svg   = [];
        $svg[] = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' . $svgW . ' ' . $svgH . '" width="100%" style="display:block;font-family:Arial,Helvetica,sans-serif;">';
        $svg[] = '<defs>'
            . '<marker id="' . $arrEndId . '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#111"/></marker>'
            . '<marker id="' . $arrStartId . '" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 10 1.5 L 0 5 L 10 8.5 z" fill="#111"/></marker>'
            . '</defs>';

        // LAYER 1: Dimensi Lebar Total + Panah Ekstensi Kanan
        $xStart   = $tx(0.0);
        $xEnd     = $tx($totalWidth);
        $totLabel = self::formatDim($totalWidth);
        $svg[]    = "<line x1='{$xStart}' y1='18' x2='{$xStart}' y2='{$baseY}' stroke='#111' stroke-width='0.9'/>";
        $svg[]    = "<line x1='{$xEnd}' y1='18' x2='{$xEnd}' y2='{$baseY}' stroke='#111' stroke-width='0.9'/>";
        $svg[]    = "<line x1='{$xStart}' y1='{$dimY}' x2='{$xEnd}' y2='{$dimY}' stroke='#111' stroke-width='1.1' marker-start='url(#{$arrStartId})' marker-end='url(#{$arrEndId})'/>";
        $svg[]    = "<line x1='{$xEnd}' y1='{$dimY}' x2='" . ($xEnd + 34) . "' y2='{$dimY}' stroke='#111' stroke-width='1.1' marker-end='url(#{$arrEndId})'/>";
        $svg[]    = "<text x='" . round(($xStart + $xEnd) / 2, 2) . "' y='" . ($dimY - 6) . "' text-anchor='middle' font-size='12' font-weight='bold' fill='#111'>{$totLabel}</text>";

        // LAYER 1b: Dimensi Zona White Sidewall (Kiri | WSW | Kanan)
        if ($hasZoneBar) {
            $z1    = $pocketSpan['x1'];
            $z2    = $pocketSpan['x2'];
            $xz1   = $tx($z1);
            $xz2   = $tx($z2);
            $zones = [[$xStart, $xz1, $z1], [$xz1, $xz2, $z2 - $z1], [$xz2, $xEnd, $totalWidth - $z2]];

            $svg[] = "<line x1='{$xz1}' y1='" . ($zoneY - 8) . "' x2='{$xz1}' y2='" . ($zoneY + 6) . "' stroke='#111' stroke-width='0.9'/>";
            $svg[] = "<line x1='{$xz2}' y1='" . ($zoneY - 8) . "' x2='{$xz2}' y2='" . ($zoneY + 6) . "' stroke='#111' stroke-width='0.9'/>";

            foreach ($zones as [$za, $zb, $zv]) {
                if ($zv <= 1e-4) continue;
                $zLbl  = self::formatDim($zv);
                $svg[] = "<line x1='{$za}' y1='{$zoneY}' x2='{$zb}' y2='{$zoneY}' stroke='#111' stroke-width='0.9' marker-start='url(#{$arrStartId})' marker-end='url(#{$arrEndId})'/>";
                $svg[] = "<text x='" . round(($za + $zb) / 2, 2) . "' y='" . ($zoneY - 4) . "' text-anchor='middle' font-size='10.5' font-weight='bold' fill='#111'>{$zLbl}</text>";
            }
        }

        // LAYER 2: Label Lebar Tiap Segmen & Pemisah Vertikal (|)
        for ($i = 0; $i < count($segments); $i++) {
            $px1      = $tx($pts[$i]['x']);
            $px2      = $tx($pts[$i + 1]['x']);
            $cx       = round(($px1 + $px2) / 2, 2);
            $segLabel = self::formatDim((float)$segments[$i]);
            $segFont  = (($px2 - $px1) < 18) ? '9.5' : '11.5';

            $svg[] = "<text x='{$cx}' y='{$segTextY}' text-anchor='middle' font-size='{$segFont}' fill='#111'>{$segLabel}</text>";
            if ($i > 0) {
                $svg[] = "<line x1='{$px1}' y1='" . ($segTextY - 13) . "' x2='{$px1}' y2='" . ($segTextY + 4) . "' stroke='#111' stroke-width='0.9'/>";
            }
        }

        // LAYER 3: Garis Potongan Internal Tiap Compound
        foreach ($comps as $c) {
            if (!empty($c['is_main']) || empty($c['top_pts'])) continue;
            $polyStr = self::buildBandPolygon($c['top_pts'], $c['bot_pts'], $tx, $ty);
            $svg[]   = '<polygon points="' . $polyStr . '" fill="none" stroke="#111" stroke-width="1.05"/>';
        }

        // LAYER 4: Garis Kontur Luar Badan Sidewall
        $outerPolyStr = self::buildOuterPolygon($pts, $totalWidth, $tx, $ty);
        $svg[]        = '<polygon points="' . $outerPolyStr . '" fill="none" stroke="#111" stroke-width="1.35"/>';

        // LAYER 4b: Lapisan Non-Staining Sheet + Panah Dimensi Lebar
        if ($hasNonSs) {
            $nsPolyStr  = self::buildBandPolygon($nonSs['top_pts'], $nonSs['bot_pts'], $tx, $ty);
            $minSvgY    = min(array_map(static fn($p): float => $ty($p['y']), $nonSs['top_pts']));
            $nx1        = $tx($nonSs['start_x']);
            $nx2        = $tx($nonSs['end_x']);
            $nyDim      = max($segTextY + 24, $minSvgY - 12);
            $nyTopStart = $ty($nonSs['top_pts'][0]['y']);
            $nyTopEnd   = $ty($nonSs['top_pts'][count($nonSs['top_pts']) - 1]['y']);
            $nsWLabel   = self::formatDim($nonSs['width_mm']);

            $svg[] = '<polygon points="' . $nsPolyStr . '" fill="#f8fafc" stroke="#111" stroke-width="1.15"/>';
            $svg[] = "<line x1='{$nx1}' y1='" . ($nyDim - 3) . "' x2='{$nx1}' y2='{$nyTopStart}' stroke='#111' stroke-width='0.75'/>";
            $svg[] = "<line x1='{$nx2}' y1='" . ($nyDim - 3) . "' x2='{$nx2}' y2='{$nyTopEnd}' stroke='#111' stroke-width='0.75'/>";
            $svg[] = "<line x1='{$nx1}' y1='{$nyDim}' x2='{$nx2}' y2='{$nyDim}' stroke='#111' stroke-width='0.95' marker-start='url(#{$arrStartId})' marker-end='url(#{$arrEndId})'/>";
            $svg[] = "<text x='" . round(($nx1 + $nx2) / 2, 2) . "' y='" . ($nyDim - 4) . "' text-anchor='middle' font-size='10.5' font-weight='bold' fill='#111'>{$nsWLabel}</text>";
        }

        // LAYER 5: Deretan Angka Ketebalan (GA.) di Bawah Garis Dasar
        $gaY   = $baseY + 22;
        $lastX = -999.0;
        foreach ($pts as $pt) {
            $gx       = $tx($pt['x']);
            $gaText   = number_format($pt['y'], 1, '.', '');
            $fontSize = 11.0;

            if (($gx - $lastX) < 22) {
                $gx       = $lastX + 21;
                $fontSize = 9.5;
            }
            $lastX = $gx;
            $svg[] = "<text x='{$gx}' y='{$gaY}' text-anchor='middle' font-size='{$fontSize}' fill='#111'>{$gaText}</text>";
        }

        // LAYER 6: Dimensi Panah Bawah (Segmen Awal/CL, Total per Compd Kanan, & Total Kanan)
        $lastBottomY = [];
        foreach ($dimRows as $tier => $row) {
            $spans      = $row['spans'];
            $type       = $row['type'];
            $yLine      = $row['y_line'];
            $isTotalRow = ($type === 'comp_total' || $type === 'right_total');
            $isUnionRow = ($type === 'right_total');
            $tickBottom = $yLine + 5;

            $boundXs = [];
            foreach ($spans as $ds) {
                $boundXs[] = (float)$ds['x1'];
                $boundXs[] = (float)$ds['x2'];
            }
            $boundXs = array_values(array_unique(array_map(static fn($v): float => round($v, 6), $boundXs)));
            sort($boundXs);

            foreach ($boundXs as $bx) {
                $key   = (string)$bx;
                $px    = $tx($bx);
                $tickW = $isUnionRow ? '1.05' : '0.9';

                if ($tier === 0) {
                    $svg[] = "<line x1='{$px}' y1='" . ($baseY + 31) . "' x2='{$px}' y2='{$tickBottom}' stroke='#111' stroke-width='{$tickW}'/>";
                } else {
                    $prevY    = $lastBottomY[$key] ?? null;
                    $yTickTop = ($type === 'comp_total' && $prevY !== null && $prevY >= ($yLine - 18)) ? $prevY : ($yLine - 11);

                    if ($prevY === null) {
                        $svg[] = "<line x1='{$px}' y1='" . ($baseY + 31) . "' x2='{$px}' y2='{$yTickTop}' stroke='#cbd5e1' stroke-width='0.65' stroke-dasharray='2,2'/>";
                    } elseif ($prevY < $yTickTop - 0.5) {
                        $svg[] = "<line x1='{$px}' y1='{$prevY}' x2='{$px}' y2='{$yTickTop}' stroke='#cbd5e1' stroke-width='0.65' stroke-dasharray='2,2'/>";
                    }

                    $svg[] = "<line x1='{$px}' y1='{$yTickTop}' x2='{$px}' y2='{$tickBottom}' stroke='#111' stroke-width='{$tickW}'/>";
                }

                $lastBottomY[$key] = $tickBottom;
            }

            foreach ($spans as $ds) {
                $x1        = $tx((float)$ds['x1']);
                $x2        = $tx((float)$ds['x2']);
                $segPx     = $x2 - $x1;
                $wLabel    = self::formatDim((float)$ds['w']);
                $fontSize  = $isUnionRow ? '11' : (($segPx < 20) ? '9' : '10.5');
                $numWeight = $isTotalRow ? 'bold' : 'normal';
                $lineW     = $isUnionRow ? '1.15' : '0.95';
                $markers   = ($segPx >= 15) ? " marker-start='url(#{$arrStartId})' marker-end='url(#{$arrEndId})'" : '';

                $svg[] = "<line x1='{$x1}' y1='{$yLine}' x2='{$x2}' y2='{$yLine}' stroke='#111' stroke-width='{$lineW}'{$markers}/>";
                $svg[] = "<text x='" . round(($x1 + $x2) / 2, 2) . "' y='" . ($yLine - 3.5) . "' text-anchor='middle' font-size='{$fontSize}' font-weight='{$numWeight}' fill='#111'>{$wLabel}</text>";
            }
        }

        $svg[] = '</svg>';
        return implode("\n", $svg);
    }

    // ========================================================================
    // 2. GRAFIK PRATINJAU BERWARNA (SECTION 5 LIVE WORKSPACE)
    // ========================================================================

    /** Merender grafik koordinat berwarna untuk QC real-time di Section 5 */
    public static function renderPreviewChart(array $result): string
    {
        if (!empty($result['errors']) || $result['total_width'] <= 0) return '';

        $pts          = $result['outer_pts'];
        $comps        = $result['components'];
        $nonSs        = $result['non_ss'] ?? null;
        $totalWidth   = $result['total_width'];
        $maxGaugeDisp = (float)($result['max_gauge_display'] ?? $result['max_gauge']);
        $maxY         = max(7.0, ceil($maxGaugeDisp + 1.5));

        // Susun item legenda bawah grafik beserta luas area masing-masing compound
        $legendItems = [];
        foreach ($comps as $idx => $c) {
            $legendItems[] = [
                'fill'   => !empty($c['is_top_pocket']) ? '#f8fafc' : SidewallEngine::FILL_COLORS[$idx % count(SidewallEngine::FILL_COLORS)],
                'stroke' => !empty($c['is_top_pocket']) ? '#dc2626' : SidewallEngine::LINE_COLORS[$idx % count(SidewallEngine::LINE_COLORS)],
                'label'  => ($c['name'] ?? '') . ' (' . number_format((float)$c['sec_area_cm2'], 3, '.', '') . ' cm²)',
            ];
        }
        if ($nonSs !== null) {
            $legendItems[] = [
                'fill'   => '#cbd5e1',
                'stroke' => '#1e3a8a',
                'label'  => $nonSs['name'] . ' (' . number_format((float)$nonSs['sec_area_cm2'], 3, '.', '') . ' cm²)',
            ];
        }

        $legendRows = max(1, (int)ceil(count($legendItems) / 4));
        $w          = 1080;
        $padL       = 42;
        $padR       = 22;
        $padT       = 28;
        $plotH      = 240;
        $padB       = 38 + ($legendRows * 22);
        $h          = $padT + $plotH + $padB;
        $plotW      = $w - $padL - $padR;

        $tx = static fn(float $x): float => round($padL + ($x / $totalWidth) * $plotW, 2);
        $ty = static fn(float $y): float => round($padT + $plotH - ($y / $maxY) * $plotH, 2);

        $svg   = [];
        $svg[] = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' . $w . ' ' . $h . '" width="100%" style="display:block;background:#fff;font-family:Segoe UI,Arial,sans-serif;">';

        // 1. Grid Horizontal (Skala GA mm)
        for ($y = 0; $y <= $maxY; $y++) {
            $py    = $ty((float)$y);
            $svg[] = "<line x1='{$padL}' y1='{$py}' x2='" . ($w - $padR) . "' y2='{$py}' stroke='#e2e8f0' stroke-width='1'/>";
            $svg[] = "<text x='" . ($padL - 8) . "' y='" . ($py + 4) . "' text-anchor='end' font-size='11' fill='#64748b'>{$y}</text>";
        }

        // 2. Grid Vertikal (Skala Lebar mm) & Garis Dasar Y=0
        $stepX = ($totalWidth > 200) ? 20 : 10;
        for ($x = 0; $x <= $totalWidth; $x += $stepX) {
            $px    = $tx((float)$x);
            $svg[] = "<line x1='{$px}' y1='{$padT}' x2='{$px}' y2='" . ($padT + $plotH) . "' stroke='#f1f5f9' stroke-width='1'/>";
            $svg[] = "<text x='{$px}' y='" . ($padT + $plotH + 16) . "' text-anchor='middle' font-size='11' fill='#64748b'>{$x}</text>";
        }
        $svg[] = "<line x1='{$padL}' y1='{$ty(0.0)}' x2='" . ($w - $padR) . "' y2='{$ty(0.0)}' stroke='#64748b' stroke-width='1.2'/>";

        // 3. Area Compound Induk
        $outerPolyStr = self::buildOuterPolygon($pts, $totalWidth, $tx, $ty);
        foreach ($comps as $idx => $c) {
            if (!empty($c['is_main'])) {
                $fill  = SidewallEngine::FILL_COLORS[$idx % count(SidewallEngine::FILL_COLORS)];
                $svg[] = '<polygon points="' . $outerPolyStr . '" fill="' . $fill . '" fill-opacity="0.7" stroke="none"/>';
                break;
            }
        }

        // 4. Area Compound Potongan
        foreach ($comps as $idx => $c) {
            if (!empty($c['is_main']) || empty($c['top_pts'])) continue;
            $polyStr = self::buildBandPolygon($c['top_pts'], $c['bot_pts'], $tx, $ty);
            $fill    = !empty($c['is_top_pocket']) ? '#ffffff' : SidewallEngine::FILL_COLORS[$idx % count(SidewallEngine::FILL_COLORS)];
            $stroke  = !empty($c['is_top_pocket']) ? '#dc2626' : SidewallEngine::LINE_COLORS[$idx % count(SidewallEngine::LINE_COLORS)];
            $svg[]   = '<polygon points="' . $polyStr . '" fill="' . $fill . '" fill-opacity="0.9" stroke="' . $stroke . '" stroke-width="1.8"/>';
        }

        // 5. Kurva Garis Oranye GA Total + Titik Marker
        $linePts = array_map(static fn($pt): string => $tx($pt['x']) . ',' . $ty($pt['y']), $pts);
        $svg[]   = '<polyline points="' . implode(' ', $linePts) . '" fill="none" stroke="#ea580c" stroke-width="2.2"/>';
        foreach ($pts as $pt) {
            $cx    = $tx($pt['x']);
            $cy    = $ty($pt['y']);
            $lbl   = number_format($pt['y'], 1, '.', '');
            $svg[] = "<circle cx='{$cx}' cy='{$cy}' r='3.2' fill='#ea580c'/>";
            $svg[] = "<text x='{$cx}' y='" . ($cy - 8) . "' text-anchor='middle' font-size='10.5' font-weight='600' fill='#9a3412'>{$lbl}</text>";
        }

        // 6. Lapisan Non-Staining Sheet
        if ($nonSs !== null && !empty($nonSs['top_pts'])) {
            $nsPolyStr = self::buildBandPolygon($nonSs['top_pts'], $nonSs['bot_pts'], $tx, $ty);
            $nsTopLine = array_map(static fn($p): string => $tx($p['x']) . ',' . $ty($p['y']), $nonSs['top_pts']);
            $svg[]     = '<polygon points="' . $nsPolyStr . '" fill="#94a3b8" fill-opacity="0.35" stroke="none"/>';
            $svg[]     = '<polyline points="' . implode(' ', $nsTopLine) . '" fill="none" stroke="#1e3a8a" stroke-width="2.2"/>';
            foreach ($nonSs['top_pts'] as $p) {
                $svg[] = "<circle cx='{$tx($p['x'])}' cy='{$ty($p['y'])}' r='3' fill='#1e3a8a'/>";
            }
        }

        // 7. Legenda Multi-Baris (4 kolom per baris)
        $colW = floor($plotW / 4);
        foreach ($legendItems as $i => $item) {
            $col   = $i % 4;
            $row   = (int)floor($i / 4);
            $lx    = $padL + ($col * $colW);
            $ly    = $padT + $plotH + 40 + ($row * 22);
            $lbl   = htmlspecialchars($item['label'], ENT_QUOTES, 'UTF-8');
            $svg[] = "<rect x='{$lx}' y='" . ($ly - 10) . "' width='12' height='12' fill='{$item['fill']}' stroke='{$item['stroke']}' stroke-width='1.5'/>";
            $svg[] = "<text x='" . ($lx + 16) . "' y='{$ly}' font-size='11.5' fill='#1e293b'>{$lbl}</text>";
        }

        $svg[] = '</svg>';
        return implode("\n", $svg);
    }
}