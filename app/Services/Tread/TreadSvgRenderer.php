<?php

declare(strict_types=1);

namespace App\Services\Tread;

/**
 * ============================================================================
 * TreadSvgRenderer — Diagram Kontur Cetak, Grafik Preview, & Marking 1:1 mm
 * ============================================================================
 */
class TreadSvgRenderer
{
    private static function fmt(float $val, int $dec = 1): string
    {
        return number_format($val, $dec, '.', '');
    }

    private static function fmtClean(float $val): string
    {
        return rtrim(rtrim(number_format($val, 2, '.', ''), '0'), '.');
    }

    private static function polyStr(array $pts, callable $tx, callable $ty): string
    {
        return implode(' ', array_map(
            static fn($p): string => $tx((float)$p['x']) . ',' . $ty((float)$p['y']),
            $pts
        ));
    }

    private static function buildPolygons(array $res): array
    {
        $g        = $res['geom'];
        $outerPts = $g['outer_pts'];
        $nPts     = count($outerPts);
        $utEn     = !empty($res['ut_enabled']) && (float)$res['ut_ga'] > 0;
        $baseEn   = !empty($res['base_enabled']) && (float)$res['base_ga'] > 0;
        $yUt      = $g['y_ut_top'];
        $yBase    = $g['y_base_top'];

        $outer = array_merge([['x' => $outerPts[0]['x'], 'y' => 0.0]], $outerPts, [['x' => $outerPts[$nPts - 1]['x'], 'y' => 0.0]]);
        $cap   = array_merge([['x' => $g['x_base_top_l'], 'y' => $yBase]], $g['crown_pts_tot'], [['x' => $g['x_base_top_r'], 'y' => $yBase]]);

        $base = $baseEn ? [
            ['x' => $g['x_ut_top_l'], 'y' => $yUt], ['x' => $g['x_base_top_l'], 'y' => $yBase],
            ['x' => $g['x_base_top_r'], 'y' => $yBase], ['x' => $g['x_ut_top_r'], 'y' => $yUt],
        ] : [];

        $ut = $utEn ? [
            ['x' => $g['x_ut_bot_l'], 'y' => 0.0], ['x' => $g['x_ut_top_l'], 'y' => $yUt],
            ['x' => $g['x_ut_top_r'], 'y' => $yUt], ['x' => $g['x_ut_bot_r'], 'y' => 0.0],
        ] : [];

        $wtL = $g['has_wing_l'] ? [
            ['x' => 0.0, 'y' => 0.0],
            ['x' => 0.0, 'y' => $g['wl_tip_ga']],
            ['x' => $g['x_sh_l'], 'y' => $g['y_sh_l']],
            ['x' => $g['x_ut_bot_l'], 'y' => 0.0],
        ] : [];

        $wtR = $g['has_wing_r'] ? [
            ['x' => $g['x_ut_bot_r'], 'y' => 0.0],
            ['x' => $g['x_sh_r'], 'y' => $g['y_sh_r']],
            ['x' => $g['x_tot_r'], 'y' => $g['wr_tip_ga']],
            ['x' => $g['x_tot_r'], 'y' => 0.0],
        ] : [];

        $ant = [];
        if (!empty($g['antenna'])) {
            $a   = $g['antenna'];
            $ant = [
                ['x' => $a['x1'], 'y' => $a['y_bot']], ['x' => $a['x1'], 'y' => $a['y_top_1']],
                ['x' => $a['x2'], 'y' => $a['y_top_2']], ['x' => $a['x2'], 'y' => $a['y_bot']],
            ];
        }

        return compact('outer', 'cap', 'base', 'ut', 'wtL', 'wtR', 'ant');
    }

    /**
     * Diagram kontur hitam-putih untuk lembar cetak.
     */
    public static function renderSpecSheet(array $res): string
    {
        if (!empty($res['errors']) || empty($res['geom']) || $res['total_width'] <= 0) {
            return '';
        }

        $g      = $res['geom'];
        $isHalf = $g['is_half_draw'];
        $drawW  = $g['draw_width'];
        $maxGa  = max((float)$res['max_gauge'], 1.0);
        $utEn   = !empty($res['ut_enabled']) && (float)$res['ut_ga'] > 0;
        $baseEn = !empty($res['base_enabled']) && (float)$res['base_ga'] > 0;
        $polys  = self::buildPolygons($res);

        $svgW   = 920;
        $padL   = $isHalf ? 175 : 112;
        $padR   = $isHalf ? 195 : 26;
        $plotW  = $svgW - $padL - $padR;
        $scaleX = $plotW / $drawW;

        $dimTopY   = 18;
        $dimInnerY = 38;
        $segTextY  = $isHalf ? 62 : 66;
        $baseY     = 168;
        $maxPlotH  = 72;
        $scaleY    = $maxPlotH / $maxGa;

        $gaCapY = $baseY + 25;
        $gaWtY  = $baseY + 42;
        $gaTotY = $baseY + 59;
        $svgH   = $baseY + 74;

        $tx = static fn(float $x): float => round($padL + $x * $scaleX, 2);
        $ty = static fn(float $y): float => round($baseY - $y * $scaleY, 2);

        $svg   = [];
        $svg[] = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' . $svgW . ' ' . $svgH . '" width="100%" style="display:block;font-family:Arial,Helvetica,sans-serif;">';
        $svg[] = '<defs>
            <marker id="tr-end" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#111"/></marker>
            <marker id="tr-start" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 10 1.5 L 0 5 L 10 8.5 z" fill="#111"/></marker>
        </defs>';

        $xLeftPx  = $tx(0.0);
        $xRightPx = $tx($drawW);
        $xShLPx   = $tx($g['x_sh_l']);
        $xShRPx   = $tx($g['x_sh_r']);
        $totLbl   = self::fmtClean((float)$res['total_width']);
        $crownLbl = self::fmtClean((float)$res['crown_width']);

        if ($isHalf) {
            $svg[] = "<line x1='{$xLeftPx}' y1='10' x2='{$xLeftPx}' y2='" . ($baseY + 8) . "' stroke='#111' stroke-width='1.1'/>";
            $svg[] = "<line x1='{$xRightPx}' y1='" . ($dimTopY - 6) . "' x2='{$xRightPx}' y2='{$baseY}' stroke='#111' stroke-width='0.85'/>";
            $svg[] = "<line x1='{$xLeftPx}' y1='{$dimTopY}' x2='{$xRightPx}' y2='{$dimTopY}' stroke='#111' stroke-width='1.0' marker-end='url(#tr-end)'/>";
            $svg[] = "<text x='" . round(($xLeftPx + $xRightPx) / 2, 2) . "' y='" . ($dimTopY - 4) . "' text-anchor='middle' font-size='11.5' font-weight='bold' fill='#111'>{$totLbl}</text>";
            if ($g['has_wing_r']) {
                $svg[] = "<line x1='{$xShRPx}' y1='" . ($dimInnerY - 6) . "' x2='{$xShRPx}' y2='" . ($segTextY + 6) . "' stroke='#111' stroke-width='0.85'/>";
                $svg[] = "<line x1='{$xLeftPx}' y1='{$dimInnerY}' x2='{$xShRPx}' y2='{$dimInnerY}' stroke='#111' stroke-width='1.0' marker-end='url(#tr-end)'/>";
                $svg[] = "<text x='" . round(($xLeftPx + $xShRPx) / 2, 2) . "' y='" . ($dimInnerY - 4) . "' text-anchor='middle' font-size='11' font-weight='bold' fill='#111'>{$crownLbl}</text>";
            }
        } else {
            $svg[] = "<line x1='{$xLeftPx}' y1='12' x2='{$xLeftPx}' y2='{$baseY}' stroke='#111' stroke-width='0.85'/>";
            $svg[] = "<line x1='{$xRightPx}' y1='12' x2='{$xRightPx}' y2='{$baseY}' stroke='#111' stroke-width='0.85'/>";
            $svg[] = "<line x1='{$xLeftPx}' y1='{$dimTopY}' x2='{$xRightPx}' y2='{$dimTopY}' stroke='#111' stroke-width='1.0' marker-start='url(#tr-start)' marker-end='url(#tr-end)'/>";
            $svg[] = "<text x='" . round(($xLeftPx + $xRightPx) / 2, 2) . "' y='" . ($dimTopY - 4) . "' text-anchor='middle' font-size='11.5' font-weight='bold' fill='#111'>{$totLbl}</text>";
            if ($g['has_wing_l'] || $g['has_wing_r']) {
                $svg[] = "<line x1='{$xShLPx}' y1='" . ($dimInnerY - 5) . "' x2='{$xShLPx}' y2='" . ($segTextY + 6) . "' stroke='#111' stroke-width='0.85'/>";
                $svg[] = "<line x1='{$xShRPx}' y1='" . ($dimInnerY - 5) . "' x2='{$xShRPx}' y2='" . ($segTextY + 6) . "' stroke='#111' stroke-width='0.85'/>";
                $svg[] = "<line x1='{$xShLPx}' y1='{$dimInnerY}' x2='{$xShRPx}' y2='{$dimInnerY}' stroke='#111' stroke-width='1.0' marker-start='url(#tr-start)' marker-end='url(#tr-end)'/>";
                $svg[] = "<text x='" . round(($xShLPx + $xShRPx) / 2, 2) . "' y='" . ($dimInnerY - 4) . "' text-anchor='middle' font-size='11' font-weight='bold' fill='#111'>{$crownLbl}</text>";
            }
        }

        $segs     = $g['display_segs'];
        $segCount = count($segs);
        foreach ($segs as $idx => $s) {
            $px1   = $tx($s['x1']);
            $px2   = $tx($s['x2']);
            $cx    = round(($px1 + $px2) / 2, 2);
            $segW  = $px2 - $px1;
            $fSize = ($segW < 18) ? '8.5' : (($segW < 28) ? '9.5' : '11');
            $svg[] = "<text x='{$cx}' y='{$segTextY}' text-anchor='middle' font-size='{$fSize}' fill='#111'>" . self::fmtClean($s['w']) . '</text>';
            if ($idx > 0 && $idx < $segCount) {
                $svg[] = "<line x1='{$px1}' y1='" . ($segTextY - 11) . "' x2='{$px1}' y2='" . ($segTextY + 3) . "' stroke='#111' stroke-width='0.85'/>";
            }
        }

        $svg[]  = '<polygon points="' . self::polyStr($polys['outer'], $tx, $ty) . '" fill="none" stroke="#111" stroke-width="1.35"/>';
        $hasAnt = !empty($g['antenna']);
        $ax1Px  = $hasAnt ? $tx($g['antenna']['x1']) : 0.0;
        $ax2Px  = $hasAnt ? $tx($g['antenna']['x2']) : 0.0;

        if ($utEn) {
            $yUtPx = $ty($g['y_ut_top']);
            $xUtL  = $tx($g['x_ut_top_l']);
            $xUtR  = $tx($g['x_ut_top_r']);
            if ($hasAnt) {
                if ($ax1Px > $xUtL + 0.4) $svg[] = "<line x1='{$xUtL}' y1='{$yUtPx}' x2='{$ax1Px}' y2='{$yUtPx}' stroke='#111' stroke-width='1.0'/>";
                if ($xUtR > $ax2Px + 0.4) $svg[] = "<line x1='{$ax2Px}' y1='{$yUtPx}' x2='{$xUtR}' y2='{$yUtPx}' stroke='#111' stroke-width='1.0'/>";
            } else {
                $svg[] = "<line x1='{$xUtL}' y1='{$yUtPx}' x2='{$xUtR}' y2='{$yUtPx}' stroke='#111' stroke-width='1.0'/>";
            }
        }
        if ($baseEn) {
            $yBasePx = $ty($g['y_base_top']);
            $xBaseL  = $tx($g['x_base_top_l']);
            $xBaseR  = $tx($g['x_base_top_r']);
            if ($hasAnt) {
                if ($ax1Px > $xBaseL + 0.4) $svg[] = "<line x1='{$xBaseL}' y1='{$yBasePx}' x2='{$ax1Px}' y2='{$yBasePx}' stroke='#111' stroke-width='1.0'/>";
                if ($xBaseR > $ax2Px + 0.4) $svg[] = "<line x1='{$ax2Px}' y1='{$yBasePx}' x2='{$xBaseR}' y2='{$yBasePx}' stroke='#111' stroke-width='1.0'/>";
            } else {
                $svg[] = "<line x1='{$xBaseL}' y1='{$yBasePx}' x2='{$xBaseR}' y2='{$yBasePx}' stroke='#111' stroke-width='1.0'/>";
            }
        }
        if ($g['has_wing_l']) $svg[] = "<line x1='" . $tx($g['x_sh_l']) . "' y1='" . $ty($g['y_sh_l']) . "' x2='" . $tx($g['x_ut_bot_l']) . "' y2='{$baseY}' stroke='#111' stroke-width='1.05'/>";
        if ($g['has_wing_r']) $svg[] = "<line x1='" . $tx($g['x_sh_r']) . "' y1='" . $ty($g['y_sh_r']) . "' x2='" . $tx($g['x_ut_bot_r']) . "' y2='{$baseY}' stroke='#111' stroke-width='1.05'/>";

        $xClPx = $tx($g['x_cl']);
        if (!$isHalf) {
            $yClTop = $ty(TreadEngine::evalCurve($g['outer_pts'], $g['x_cl']));
            $svg[]  = "<line x1='{$xClPx}' y1='" . ($yClTop - 22) . "' x2='{$xClPx}' y2='" . ($baseY + 8) . "' stroke='#111' stroke-width='0.85' stroke-dasharray='6,2,1.5,2'/>";
            $svg[]  = "<text x='{$xClPx}' y='" . ($yClTop - 25) . "' text-anchor='middle' font-size='9.5' font-weight='bold' fill='#111'>CL</text>";
        }
        if ($hasAnt) {
            $a       = $g['antenna'];
            $ay1Px   = $ty($a['y_top_1']);
            $ay2Px   = $ty($a['y_top_2']);
            $yAntBot = $ty($a['y_bot']);
            if ($a['mode'] === 'standalone') {
                $svg[] = "<polygon points='{$ax1Px},{$baseY} {$ax1Px},{$ay1Px} {$ax2Px},{$ay2Px} {$ax2Px},{$baseY}' fill='#f1f5f9' stroke='none'/>";
                $svg[] = "<line x1='{$ax1Px}' y1='{$ay1Px}' x2='{$ax1Px}' y2='{$baseY}' stroke='#111' stroke-width='1.05'/>";
                $svg[] = "<line x1='{$ax2Px}' y1='{$ay2Px}' x2='{$ax2Px}' y2='{$baseY}' stroke='#111' stroke-width='1.05'/>";
            } else {
                $svg[] = "<line x1='{$ax1Px}' y1='{$ay1Px}' x2='{$ax1Px}' y2='{$yAntBot}' stroke='#111' stroke-width='1.05'/>";
                $svg[] = "<line x1='{$ax2Px}' y1='{$ay2Px}' x2='{$ax2Px}' y2='{$yAntBot}' stroke='#111' stroke-width='1.05'/>";
            }

            $offAbs = abs((float)$a['offset_cl']);
            if ($offAbs > 1e-4) {
                $targetEdge = ($a['offset_cl'] > 0) ? $ax1Px : $ax2Px;
                $edgeTopY   = ($a['offset_cl'] > 0) ? $ay1Px : $ay2Px;
                $yOffDim    = min($ay1Px, $ay2Px) - 10;
                $markers    = (abs($targetEdge - $xClPx) >= 14) ? " marker-start='url(#tr-start)' marker-end='url(#tr-end)'" : '';
                $svg[]      = "<line x1='{$targetEdge}' y1='" . ($yOffDim - 4) . "' x2='{$targetEdge}' y2='{$edgeTopY}' stroke='#111' stroke-width='0.75'/>";
                $svg[]      = "<line x1='{$xClPx}' y1='{$yOffDim}' x2='{$targetEdge}' y2='{$yOffDim}' stroke='#111' stroke-width='0.85'{$markers}/>";
                $svg[]      = "<text x='" . round(($xClPx + $targetEdge) / 2, 2) . "' y='" . ($yOffDim - 3) . "' text-anchor='middle' font-size='9' font-weight='bold' fill='#111'>" . self::fmtClean($offAbs) . '</text>';
            }
            $svg[] = "<text x='" . round(($ax1Px + $ax2Px) / 2, 2) . "' y='" . ($baseY + 13) . "' text-anchor='middle' font-size='8.5' font-weight='bold' fill='#111'>" . self::fmtClean((float)$a['width']) . '</text>';
        }

        $svg[] = "<text x='8' y='{$gaCapY}' font-size='10.5' fill='#111'>CAP GA.</text>";
        $svg[] = "<text x='8' y='{$gaWtY}' font-size='10.5' fill='#111'>WT GA.</text>";
        $svg[] = "<text x='8' y='{$gaTotY}' font-size='10.5' fill='#111'>TOTAL GA.</text>";

        $nCrown   = count($g['crown_pts_cap']);
        $gaFont   = ($nCrown > 15) ? '8.5' : (($nCrown > 10) ? '9.5' : '10.5');
        $lastCapX = -999.0;
        foreach ($g['crown_pts_cap'] as $i => $pt) {
            $px = $tx($pt['x']);
            if ($px - $lastCapX < 18) $px = $lastCapX + 18;
            $lastCapX = $px;
            $svg[]    = "<text x='{$px}' y='{$gaCapY}' text-anchor='middle' font-size='{$gaFont}' fill='#111'>" . self::fmt($pt['y'], 1) . '</text>';
            $svg[]    = "<text x='{$px}' y='{$gaTotY}' text-anchor='middle' font-size='{$gaFont}' fill='#111'>" . self::fmt($g['crown_pts_tot'][$i]['y'], 1) . '</text>';
        }
        if ($g['has_wing_l']) $svg[] = "<text x='" . $tx(0.0) . "' y='{$gaTotY}' text-anchor='middle' font-size='{$gaFont}' fill='#111'>" . self::fmt($g['wl_tip_ga'], 1) . '</text>';
        if ($g['has_wing_r']) {
            $xR   = $tx($g['x_tot_r']);
            $wTxt = self::fmt($g['wr_tip_ga'], 1);
            if ($isHalf) $svg[] = "<text x='{$xR}' y='{$gaWtY}' text-anchor='middle' font-size='{$gaFont}' fill='#111'>{$wTxt}</text>";
            $svg[] = "<text x='{$xR}' y='{$gaTotY}' text-anchor='middle' font-size='{$gaFont}' fill='#111'>{$wTxt}</text>";
        }

        $svg[] = '</svg>';
        return implode("\n", $svg);
    }

    /**
     * Grafik pratinjau kontur berwarna (Live Sync 1).
     */
    public static function renderPreviewChart(array $res): string
    {
        if (!empty($res['errors']) || empty($res['geom']) || $res['total_width'] <= 0) return '';

        $g     = $res['geom'];
        $drawW = $g['draw_width'];
        $maxY  = max(8.0, ceil((float)$res['max_gauge'] + 2.0));
        $polys = self::buildPolygons($res);
        $rows  = $res['rows_by_key'];

        $legendItems = [];
        if (!empty($rows['cap']))  $legendItems[] = ['fill' => TreadEngine::COLORS['cap']['fill'],  'stroke' => TreadEngine::COLORS['cap']['stroke'],  'label' => $rows['cap']['name'] . ' (' . number_format((float)$rows['cap']['sec_area_cm2'], 3, '.', '') . ' cm²)'];
        if (!empty($rows['base'])) $legendItems[] = ['fill' => TreadEngine::COLORS['base']['fill'], 'stroke' => TreadEngine::COLORS['base']['stroke'], 'label' => 'Base Tread (' . number_format((float)$rows['base']['sec_area_cm2'], 3, '.', '') . ' cm²)'];
        if (!empty($rows['ut']))   $legendItems[] = ['fill' => TreadEngine::COLORS['ut']['fill'],   'stroke' => TreadEngine::COLORS['ut']['stroke'],   'label' => 'Under Tread (' . number_format((float)$rows['ut']['sec_area_cm2'], 3, '.', '') . ' cm²)'];
        if (!empty($rows['wt']))   $legendItems[] = ['fill' => TreadEngine::COLORS['wt']['fill'],   'stroke' => TreadEngine::COLORS['wt']['stroke'],   'label' => 'WT (' . number_format((float)$rows['wt']['sec_area_cm2'], 3, '.', '') . ' cm²)'];
        if (!empty($g['antenna'])) {
            $tag           = ($g['antenna']['mode'] === 'standalone') ? 'Compd Terpisah' : 'Gabung UT';
            $legendItems[] = ['fill' => TreadEngine::COLORS['ant']['fill'], 'stroke' => TreadEngine::COLORS['ant']['stroke'], 'label' => 'Antena (' . number_format((float)$res['antenna_area_cm2'], 3, '.', '') . ' cm² ' . $tag . ')'];
        }

        $w     = 1080;
        $padL  = 44;
        $padR  = 24;
        $padT  = 28;
        $plotH = 225;
        $padB  = 62;
        $h     = $padT + $plotH + $padB;
        $plotW = $w - $padL - $padR;
        $tx    = static fn(float $x): float => round($padL + ($x / $drawW) * $plotW, 2);
        $ty    = static fn(float $y): float => round($padT + $plotH - ($y / $maxY) * $plotH, 2);

        $svg   = [];
        $svg[] = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' . $w . ' ' . $h . '" width="100%" style="display:block;background:#fff;font-family:Segoe UI,Arial,sans-serif;">';

        $stepY = ($maxY > 14) ? 2 : 1;
        for ($y = 0; $y <= $maxY; $y += $stepY) {
            $py    = $ty((float)$y);
            $svg[] = "<line x1='{$padL}' y1='{$py}' x2='" . ($w - $padR) . "' y2='{$py}' stroke='#e2e8f0' stroke-width='1'/>";
            $svg[] = "<text x='" . ($padL - 8) . "' y='" . ($py + 4) . "' text-anchor='end' font-size='11' fill='#64748b'>{$y}</text>";
        }
        $stepX = ($drawW > 180) ? 20 : 10;
        for ($x = 0; $x <= $drawW; $x += $stepX) {
            $px    = $tx((float)$x);
            $svg[] = "<line x1='{$px}' y1='{$padT}' x2='{$px}' y2='" . ($padT + $plotH) . "' stroke='#f1f5f9' stroke-width='1'/>";
            $svg[] = "<text x='{$px}' y='" . ($padT + $plotH + 16) . "' text-anchor='middle' font-size='11' fill='#64748b'>{$x}</text>";
        }
        $svg[] = "<line x1='{$padL}' y1='{$ty(0.0)}' x2='" . ($w - $padR) . "' y2='{$ty(0.0)}' stroke='#64748b' stroke-width='1.2'/>";

        foreach ([['cap', $polys['cap'], 0.82, 1.4], ['base', $polys['base'], 0.90, 1.5], ['ut', $polys['ut'], 0.92, 1.5], ['wt', $polys['wtL'], 0.92, 1.5], ['wt', $polys['wtR'], 0.92, 1.5]] as [$ck, $pts, $op, $sw]) {
            if (!empty($pts)) $svg[] = '<polygon points="' . self::polyStr($pts, $tx, $ty) . '" fill="' . TreadEngine::COLORS[$ck]['fill'] . '" fill-opacity="' . $op . '" stroke="' . TreadEngine::COLORS[$ck]['stroke'] . '" stroke-width="' . $sw . '"/>';
        }

        if (!empty($polys['ant']) && !empty($g['antenna'])) {
            $a     = $g['antenna'];
            $ax1Px = $tx($a['x1']);
            $ax2Px = $tx($a['x2']);
            $ay1Px = $ty($a['y_top_1']);
            $ay2Px = $ty($a['y_top_2']);
            $yBot  = $ty($a['y_bot']);
            if ($a['mode'] === 'merge_ut') {
                $svg[] = '<polygon points="' . self::polyStr($polys['ant'], $tx, $ty) . '" fill="' . TreadEngine::COLORS['ant']['fill'] . '" fill-opacity="0.95" stroke="none"/>';
                $svg[] = "<line x1='{$ax1Px}' y1='{$ay1Px}' x2='{$ax1Px}' y2='{$yBot}' stroke='" . TreadEngine::COLORS['ant']['stroke'] . "' stroke-width='1.8'/>";
                $svg[] = "<line x1='{$ax2Px}' y1='{$ay2Px}' x2='{$ax2Px}' y2='{$yBot}' stroke='" . TreadEngine::COLORS['ant']['stroke'] . "' stroke-width='1.8'/>";
            } else {
                $svg[] = '<polygon points="' . self::polyStr($polys['ant'], $tx, $ty) . '" fill="' . TreadEngine::COLORS['ant']['fill'] . '" fill-opacity="0.95" stroke="' . TreadEngine::COLORS['ant']['stroke'] . '" stroke-width="1.8"/>';
            }
        }

        $xClPx = $tx($g['x_cl']);
        $svg[] = "<line x1='{$xClPx}' y1='" . ($padT - 6) . "' x2='{$xClPx}' y2='" . ($padT + $plotH) . "' stroke='#475569' stroke-width='1.2' stroke-dasharray='5,3'/>";
        $svg[] = "<text x='{$xClPx}' y='" . ($padT - 10) . "' text-anchor='middle' font-size='10.5' font-weight='700' fill='#334155'>CL</text>";

        $svg[]    = '<polyline points="' . self::polyStr($g['outer_pts'], $tx, $ty) . '" fill="none" stroke="#ea580c" stroke-width="2.1"/>';
        $lastLblX = -999.0;
        foreach ($g['outer_pts'] as $p) {
            $cx      = $tx($p['x']);
            $cy      = $ty($p['y']);
            $isMidWt = (($p['zone'] ?? 'crown') === 'wt_mid');
            if ($isMidWt) {
                $svg[] = "<circle cx='{$cx}' cy='{$cy}' r='2.2' fill='#fff' stroke='#059669' stroke-width='1.4'/>";
            } else {
                $svg[] = "<circle cx='{$cx}' cy='{$cy}' r='3' fill='#ea580c'/>";
                if ($cx - $lastLblX >= 24) {
                    $svg[]    = "<text x='{$cx}' y='" . ($cy - 8) . "' text-anchor='middle' font-size='10' font-weight='600' fill='#9a3412'>" . number_format($p['y'], 1, '.', '') . '</text>';
                    $lastLblX = $cx;
                }
            }
        }

        $colW = floor($plotW / max(1, count($legendItems)));
        foreach ($legendItems as $i => $item) {
            $lx    = $padL + ($i * $colW);
            $ly    = $padT + $plotH + 44;
            $svg[] = "<rect x='{$lx}' y='" . ($ly - 10) . "' width='12' height='12' fill='{$item['fill']}' stroke='{$item['stroke']}' stroke-width='1.5'/>";
            $svg[] = "<text x='" . ($lx + 16) . "' y='{$ly}' font-size='11' fill='#1e293b'>" . htmlspecialchars($item['label'], ENT_QUOTES, 'UTF-8') . '</text>';
        }

        $svg[] = '</svg>';
        return implode("\n", $svg);
    }

    /**
     * Blok Groove (arsir) + Marking (pita warna 2 mm) + penggaris real 1:1 mm (50–0–80 mm).
     */
    public static function renderMarkingBlock(array $res, bool $forPrint = false): string
    {
        $m       = $res['marking'] ?? [];
        $enabled = !empty($m['enabled']);
        $isLeft  = (($m['side'] ?? 'right') === 'left');
        $bigCode = trim((string)($m['big_code'] ?? ''));
        $slots   = $m['slots'] ?? [];

        $gData  = is_array($m['groove'] ?? null) ? $m['groove'] : [];
        $gEn    = !empty($gData['enabled']);
        $gWidth = max(0.0, (float)($gData['width'] ?? 0.0));
        $gSlots = is_array($gData['slots'] ?? null) ? $gData['slots'] : [];

        $svgW    = 190.0;
        $svgH    = 138.0;
        $yRulTop = 4.0;
        $yRulBot = 134.0; // Total skala penggaris = 130 mm (50 + 80)
        $xLeft   = 0.0;   // Menempel langsung ke border luar kiri
        $xRul    = 162.0;
        $spanW   = $xRul - $xLeft;
        $midC    = ($xLeft + $xRul) / 2.0;

        $yCl   = $isLeft ? ($yRulTop + 80.0) : ($yRulTop + 50.0);
        $mmMin = $isLeft ? -80 : -50;
        $mmMax = $isLeft ? 50  : 80;
        $dir   = $isLeft ? -1.0 : 1.0;

        $hatchId  = $forPrint ? 'tr-groove-hatch-print' : 'tr-groove-hatch-prev';
        $sizeAttr = $forPrint
            ? 'class="tread-marking-svg"'
            : 'width="100%" style="display:block;max-width:760px;height:auto;margin:0 auto;background:#fff;font-family:Arial,Helvetica,sans-serif;"';

        $svg   = [];
        $svg[] = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' . $svgW . ' ' . $svgH . '" ' . $sizeAttr . '>';
        $svg[] = '<defs>'
            . '<pattern id="' . $hatchId . '" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
            . '<line x1="0" y1="0" x2="0" y2="2.4" stroke="#475569" stroke-width="0.45"/>'
            . '</pattern>'
            . '</defs>';

        // Hanya tulang penggaris kanan (garis vertikal kiri dalam dihapus agar langsung menyatu ke border luar)
        $svg[] = "<line x1='{$xRul}' y1='{$yRulTop}' x2='{$xRul}' y2='{$yRulBot}' stroke='#111' stroke-width='0.45'/>";

        // Kode besar lega di zona 50 mm
        if ($bigCode !== '') {
            $safeCode = htmlspecialchars($bigCode, ENT_QUOTES, 'UTF-8');
            $codeLen  = strlen($bigCode);
            $codeFont = ($codeLen > 12) ? 14.5 : (($codeLen > 9) ? 16.5 : 19.0);
            $yCode    = $isLeft ? ($yCl + 31.5) : ($yRulTop + 31.5);
            $svg[]    = "<text x='{$midC}' y='{$yCode}' text-anchor='middle' font-family='Times New Roman,Times,serif' font-size='{$codeFont}' font-weight='bold' letter-spacing='1.0' fill='#111'>{$safeCode}</text>";
        }

        // Pita Groove horizontal berarsir + celah tulisan GROOVE di tengah (digambar di bawah Marking)
        if ($gEn && $gWidth > 1e-6 && !empty($gSlots)) {
            $halfW = $gWidth / 2.0;
            foreach ($gSlots as $gs) {
                $yCenter = round($yCl + $dir * (float)$gs['cum_cl'], 3);
                $yTopRaw = round($yCenter - $halfW, 3);
                $yBotRaw = round($yCenter + $halfW, 3);

                if ($yBotRaw <= $yRulTop || $yTopRaw >= $yRulBot) continue;

                $yTop  = max($yRulTop, $yTopRaw);
                $yBot  = min($yRulBot, $yBotRaw);
                $bandH = round(max(0.5, $yBot - $yTop), 3);

                // Pita arsir penuh dari border luar kiri -> tulang penggaris
                $svg[] = "<rect x='{$xLeft}' y='{$yTop}' width='{$spanW}' height='{$bandH}' fill='#f8fafc' stroke='none'/>";
                $svg[] = "<rect x='{$xLeft}' y='{$yTop}' width='{$spanW}' height='{$bandH}' fill='url(#{$hatchId})' stroke='none'/>";
                $svg[] = "<line x1='{$xLeft}' y1='{$yTop}' x2='{$xRul}' y2='{$yTop}' stroke='#334155' stroke-width='0.28'/>";
                $svg[] = "<line x1='{$xLeft}' y1='{$yBot}' x2='{$xRul}' y2='{$yBot}' stroke='#334155' stroke-width='0.28'/>";

                // Celah putih di tengah untuk teks GROOVE
                $boxW  = 23.0;
                $gapL  = round($midC - $boxW / 2.0, 3);
                $gapR  = round($midC + $boxW / 2.0, 3);
                $yMid  = round(($yTop + $yBot) / 2.0, 3);
                $maskT = round(min($yTop - 0.15, $yMid - 2.1), 3);
                $maskB = round(max($yBot + 0.15, $yMid + 2.1), 3);
                if (!$isLeft) $maskT = max($maskT, $yCl + 0.5);
                else          $maskB = min($maskB, $yCl - 0.5);

                $svg[] = "<rect x='{$gapL}' y='{$maskT}' width='{$boxW}' height='" . round(max(1.0, $maskB - $maskT), 3) . "' fill='#ffffff' stroke='none'/>";
                $svg[] = "<line x1='{$gapL}' y1='{$yTop}' x2='{$gapL}' y2='{$yBot}' stroke='#334155' stroke-width='0.28'/>";
                $svg[] = "<line x1='{$gapR}' y1='{$yTop}' x2='{$gapR}' y2='{$yBot}' stroke='#334155' stroke-width='0.28'/>";
                $svg[] = "<text x='{$midC}' y='" . round($yMid + 1.1, 3) . "' text-anchor='middle' font-family='Georgia,Times New Roman,serif' font-size='3.2' font-weight='bold' letter-spacing='0.35' fill='#1e293b'>GROOVE</text>";
            }
        }

        // Garis CL penuh langsung menyentuh border luar kiri (x=0) + label CL dekat angka 0
        $xArrowTip = $xLeft;
        $xArrowEnd = $xLeft + 3.2;
        $svg[]     = "<line x1='{$xArrowEnd}' y1='{$yCl}' x2='{$xRul}' y2='{$yCl}' stroke='#111' stroke-width='0.50'/>";
        $svg[]     = "<polygon points='{$xArrowTip},{$yCl} {$xArrowEnd}," . ($yCl - 1.05) . " {$xArrowEnd}," . ($yCl + 1.05) . "' fill='#111'/>";
        $svg[]     = "<text x='" . ($xRul - 3.5) . "' y='" . ($yCl - 1.8) . "' text-anchor='end' font-family='Georgia,Times New Roman,serif' font-size='3.4' font-weight='bold' fill='#111'>CL</text>";

        // Pita Marking 2 mm (±1 mm) + celah nama warna di tengah
        if ($enabled && !empty($slots)) {
            $visible = [];
            foreach ($slots as $s) {
                $yM = round($yCl + $dir * (float)$s['cum_cl'], 3);
                if ($yM < $yRulTop + 0.5 || $yM > $yRulBot - 0.5) continue;
                $visible[] = array_merge($s, ['yM' => $yM]);
            }

            foreach ($visible as $s) {
                $yTop  = round($s['yM'] - 1.0, 3);
                $yBot  = round($s['yM'] + 1.0, 3);
                $svg[] = "<rect x='{$xLeft}' y='{$yTop}' width='{$spanW}' height='2.0' fill='{$s['hex']}' stroke='none'/>";
                $svg[] = "<line x1='{$xLeft}' y1='{$yTop}' x2='{$xRul}' y2='{$yTop}' stroke='#111' stroke-width='0.24'/>";
                $svg[] = "<line x1='{$xLeft}' y1='{$yBot}' x2='{$xRul}' y2='{$yBot}' stroke='#111' stroke-width='0.24'/>";
            }

            usort($visible, static fn(array $a, array $b): int => $a['yM'] <=> $b['yM']);
            $clusters = [];
            foreach ($visible as $item) {
                $lastIdx = count($clusters) - 1;
                if ($lastIdx >= 0) {
                    $prevLast = end($clusters[$lastIdx]);
                    if (($item['yM'] - $prevLast['yM']) <= 6.5) {
                        $clusters[$lastIdx][] = $item;
                        continue;
                    }
                }
                $clusters[] = [$item];
            }

            foreach ($clusters as $cluster) {
                $n      = count($cluster);
                $ys     = array_column($cluster, 'yM');
                $maxLen = max(array_map(static fn(array $c): int => strlen($c['color']), $cluster));
                $boxW   = max(20.0, $maxLen * 2.7 + 7.0);
                $gapL   = round($midC - $boxW / 2.0, 3);
                $gapR   = round($midC + $boxW / 2.0, 3);

                $lineH  = 4.1;
                $yMid   = (min($ys) + max($ys)) / 2.0;
                $startY = $yMid - (($n - 1) * $lineH) / 2.0 + 1.15;

                $maskTop = min(min($ys) - 1.3, $startY - 3.0);
                $maskBot = max(max($ys) + 1.3, $startY + ($n - 1) * $lineH + 1.3);
                if (!$isLeft) $maskTop = max($maskTop, $yCl + 0.6);
                else          $maskBot = min($maskBot, $yCl - 0.6);

                $svg[] = "<rect x='{$gapL}' y='" . round($maskTop, 3) . "' width='{$boxW}' height='" . round(max(1.0, $maskBot - $maskTop), 3) . "' fill='#ffffff' stroke='none'/>";

                foreach ($cluster as $item) {
                    $yt    = round($item['yM'] - 1.0, 3);
                    $yb    = round($item['yM'] + 1.0, 3);
                    $svg[] = "<line x1='{$gapL}' y1='{$yt}' x2='{$gapL}' y2='{$yb}' stroke='#111' stroke-width='0.24'/>";
                    $svg[] = "<line x1='{$gapR}' y1='{$yt}' x2='{$gapR}' y2='{$yb}' stroke='#111' stroke-width='0.24'/>";
                }

                foreach ($cluster as $idx => $item) {
                    $cName = htmlspecialchars($item['color'], ENT_QUOTES, 'UTF-8');
                    $tyTxt = round($startY + $idx * $lineH, 3);
                    $svg[] = "<text x='{$midC}' y='{$tyTxt}' text-anchor='middle' font-family='Georgia,Times New Roman,serif' font-size='3.3' font-weight='bold' letter-spacing='0.3' fill='#111'>{$cName}</text>";
                }
            }
        }

        // Penggaris kanan real 1:1 mm (50..0..80 tanpa tanda minus)
        for ($mm = $mmMin; $mm <= $mmMax; $mm++) {
            $ry = $yCl + (float)$mm;
            if ($mm % 10 === 0) {
                $svg[] = "<line x1='{$xRul}' y1='{$ry}' x2='179.5' y2='{$ry}' stroke='#111' stroke-width='0.36'/>";
                $lbl   = (string)abs($mm);
                $svg[] = "<text x='181.0' y='" . ($ry + 0.95) . "' font-size='2.75' font-weight='bold' fill='#111'>{$lbl}</text>";
            } elseif ($mm % 5 === 0) {
                $svg[] = "<line x1='{$xRul}' y1='{$ry}' x2='174.5' y2='{$ry}' stroke='#111' stroke-width='0.28'/>";
            } else {
                $svg[] = "<line x1='{$xRul}' y1='{$ry}' x2='170.5' y2='{$ry}' stroke='#111' stroke-width='0.20'/>";
            }
        }

        $svg[] = '</svg>';
        return implode("\n", $svg);
    }
}