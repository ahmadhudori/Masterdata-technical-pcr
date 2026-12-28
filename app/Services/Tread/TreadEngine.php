<?php

declare(strict_types=1);

namespace App\Services\Tread;

/**
 * ============================================================================
 * TreadEngine — Kalkulasi Kontur Tread, Luas (W × TOT GA di CL), & Marking
 * ============================================================================
 */
class TreadEngine
{
    public const COLORS = [
        'cap'  => ['fill' => '#dbeafe', 'stroke' => '#2563eb'],
        'base' => ['fill' => '#ede9fe', 'stroke' => '#7c3aed'],
        'ut'   => ['fill' => '#fef3c7', 'stroke' => '#d97706'],
        'wt'   => ['fill' => '#dcfce7', 'stroke' => '#059669'],
        'ant'  => ['fill' => '#fce7f3', 'stroke' => '#db2777'],
    ];

    public const MARKING_COLORS = [
        'MERAH'  => ['hex' => '#dc2626', 'text' => '#b91c1c'],
        'ORANGE' => ['hex' => '#f97316', 'text' => '#c2410c'],
        'KUNING' => ['hex' => '#facc15', 'text' => '#a16207'],
        'HIJAU'  => ['hex' => '#16a34a', 'text' => '#15803d'],
        'BIRU'   => ['hex' => '#2563eb', 'text' => '#1d4ed8'],
        'PUTIH'  => ['hex' => '#ffffff', 'text' => '#111111'],
        'HITAM'  => ['hex' => '#111111', 'text' => '#111111'],
        'UNGU'   => ['hex' => '#9333ea', 'text' => '#7e22ce'],
        'PINK'   => ['hex' => '#ec4899', 'text' => '#be185d'],
        'COKLAT' => ['hex' => '#92400e', 'text' => '#78350f'],
    ];

    private static function computeMetrics(float $areaMm2, float $lengthMm, float $grav): array
    {
        $secAreaCm2     = $areaMm2 / 100.0;
        $secAreaRounded = round($secAreaCm2, 3);
        $volumeCc       = $secAreaRounded * ($lengthMm / 10.0);
        $weightKg       = ($volumeCc * $grav) / 1000.0;

        return [
            'sec_area_cm2' => $secAreaCm2,
            'volume_cc'    => $volumeCc,
            'weight_kg'    => $weightKg,
        ];
    }

    public static function evalCurve(array $pts, float $x): float
    {
        $n = count($pts);
        if ($n === 0) return 0.0;
        if ($x <= $pts[0]['x']) return $pts[0]['y'];
        if ($x >= $pts[$n - 1]['x']) return $pts[$n - 1]['y'];

        for ($i = 0; $i < $n - 1; $i++) {
            $p1 = $pts[$i];
            $p2 = $pts[$i + 1];
            if ($x >= $p1['x'] - 1e-9 && $x <= $p2['x'] + 1e-9) {
                $dx = $p2['x'] - $p1['x'];
                if (abs($dx) < 1e-9) return max($p1['y'], $p2['y']);
                $t = ($x - $p1['x']) / $dx;
                return $p1['y'] + $t * ($p2['y'] - $p1['y']);
            }
        }

        return 0.0;
    }

    public static function integrateUnderCurve(array $pts, float $xStart, float $xEnd): float
    {
        if (count($pts) < 2 || $xEnd <= $xStart + 1e-7) return 0.0;

        $xs = [$xStart, $xEnd];
        foreach ($pts as $p) {
            if ($p['x'] > $xStart + 1e-7 && $p['x'] < $xEnd - 1e-7) $xs[] = $p['x'];
        }
        $xs = array_values(array_unique(array_map(static fn($v): float => round((float)$v, 6), $xs)));
        sort($xs);

        $area = 0.0;
        for ($i = 0; $i < count($xs) - 1; $i++) {
            $a = $xs[$i];
            $b = $xs[$i + 1];
            if ($b - $a < 1e-7) continue;
            $area += 0.5 * (self::evalCurve($pts, $a) + self::evalCurve($pts, $b)) * ($b - $a);
        }

        return $area;
    }

    private static function wingDiagOffsetAtY(float $y, float $ySh, float $innerW): float
    {
        if ($innerW <= 1e-6 || $ySh <= 1e-6 || $y >= $ySh) return 0.0;
        if ($y <= 0.0) return $innerW;
        return round($innerW * ($ySh - $y) / $ySh, 6);
    }

    /**
     * Parsing & kalkulasi posisi berantai Marking (M1 dari CL, M2 dari M1, M3 dari M2).
     */
    public static function resolveMarking(array $input, float $totalWidth): array
    {
        $m       = $input['marking'] ?? [];
        $meta    = $input['meta'] ?? [];
        $enabled = !empty($m['enabled']);
        $side    = (($m['side'] ?? 'right') === 'left') ? 'left' : 'right';

        // Kode besar selalu mengikuti CODE NO. (fallback ke DIE NO. bila kosong)
        $bigCode = trim((string)($meta['code_no'] ?? ''));
        if ($bigCode === '') {
            $bigCode = trim((string)($meta['die_no'] ?? ''));
        }

        // --- 1. Kalkulasi Groove (2 slot berantai, acuan titik tengah) ---
        $gIn          = is_array($m['groove'] ?? null) ? $m['groove'] : [];
        $grooveEn     = !empty($gIn['enabled']);
        $grooveWidth  = max(0.0, (float)($gIn['width'] ?? 0.0));
        $rawGSlots    = is_array($gIn['slots'] ?? null) ? array_slice(array_values($gIn['slots']), 0, 2) : [];
        $activeGroove = [];
        $gCum         = 0.0;
        $gHalfW       = $grooveWidth / 2.0;

        if ($grooveEn) {
            foreach ($rawGSlots as $idx => $slot) {
                $dist = max(0.0, (float)($slot['distance'] ?? 0.0));
                if ($dist <= 1e-6) continue;
                $gCum = round($gCum + $dist, 3);
                $activeGroove[] = [
                    'slot_no'  => $idx + 1,
                    'dist'     => round($dist, 3),
                    'cum_cl'   => $gCum,
                    'width'    => round($grooveWidth, 3),
                    'start_mm' => round($gCum - $gHalfW, 3),
                    'end_mm'   => round($gCum + $gHalfW, 3),
                ];
            }
        }

        // --- 2. Kalkulasi Marking (maks. 3 slot berantai, lebar tetap 2 mm / ±1 mm) ---
        $rawSlots = is_array($m['slots'] ?? null) ? array_slice(array_values($m['slots']), 0, 3) : [];
        $active   = [];
        $cum      = 0.0;

        if ($enabled) {
            foreach ($rawSlots as $idx => $slot) {
                $dist = max(0.0, (float)($slot['distance'] ?? 0.0));
                if ($dist <= 1e-6) continue;
                $colorName = strtoupper(trim((string)($slot['color'] ?? 'MERAH')));
                if ($colorName === 'ORANYE') $colorName = 'ORANGE';
                if (!isset(self::MARKING_COLORS[$colorName])) $colorName = 'MERAH';
                $palette = self::MARKING_COLORS[$colorName];
                $cum     = round($cum + $dist, 3);
                $active[] = [
                    'slot_no'  => $idx + 1,
                    'dist'     => round($dist, 3),
                    'cum_cl'   => $cum,
                    'start_mm' => round($cum - 1.0, 3),
                    'end_mm'   => round($cum + 1.0, 3),
                    'color'    => $colorName,
                    'hex'      => $palette['hex'],
                    'text'     => $palette['text'],
                ];
            }
        }

        // --- 3. Deteksi Tabrakan Marking vs Groove ---
        $collisions = [];
        if ($grooveEn && $grooveWidth > 1e-6 && !empty($activeGroove) && $enabled && !empty($active)) {
            foreach ($active as $mk) {
                foreach ($activeGroove as $gr) {
                    $overlaps = ($mk['start_mm'] < $gr['end_mm'] - 1e-6)
                        && ($mk['end_mm'] > $gr['start_mm'] + 1e-6);
                    if ($overlaps) {
                        $collisions[] = sprintf(
                            'Marking %d (%s di %.1f mm) bertabrakan dengan Groove %d (area %.1f–%.1f mm).',
                            $mk['slot_no'],
                            $mk['color'],
                            $mk['cum_cl'],
                            $gr['slot_no'],
                            $gr['start_mm'],
                            $gr['end_mm']
                        );
                    }
                }
            }
        }

        // --- 4. Peringatan Batas Skala & Input ---
        $warnings = [];
        if ($grooveEn && !empty($activeGroove) && $grooveWidth <= 1e-6) {
            $warnings[] = 'Groove aktif: isi Lebar Groove (> 0 mm) agar pita groove dapat digambar dan diperiksa.';
        }
        if ($grooveEn && $grooveWidth > 1e-6 && !empty($activeGroove)) {
            $maxGrooveEdge = round($gCum + $gHalfW, 1);
            if ($maxGrooveEdge > 80.0) {
                $warnings[] = "Batas terjauh Groove ({$maxGrooveEdge} mm) melebihi batas skala penggaris 80 mm.";
            }
        }
        if ($enabled && $cum > 80.0) {
            $warnings[] = 'Jarak marking terjauh (' . round($cum, 1) . ' mm) melebihi batas skala penggaris 80 mm.';
        }
        $halfW = $totalWidth > 0 ? ($totalWidth / 2.0) : 0.0;
        if ($enabled && $halfW > 0 && $cum > $halfW) {
            $warnings[] = 'Jarak marking terjauh (' . round($cum, 1) . ' mm) melebihi setengah lebar tread (' . round($halfW, 1) . ' mm).';
        }
        if (!empty($collisions)) {
            $warnings = array_merge($collisions, $warnings);
        }

        return [
            'enabled'    => $enabled,
            'side'       => $side,
            'big_code'   => $bigCode,
            'slots'      => $active,
            'max_cum'    => $cum,
            'groove'     => [
                'enabled' => $grooveEn,
                'width'   => round($grooveWidth, 3),
                'slots'   => $activeGroove,
                'max_cum' => $gCum,
            ],
            'collisions' => $collisions,
            'warning'    => implode(' ', $warnings),
        ];
    }

    public static function calculate(array $input): array
    {
        $errors      = [];
        $warnings    = [];
        $treadType   = (($input['tread_type'] ?? 'symmetric') === 'asymmetric') ? 'asymmetric' : 'symmetric';
        $isSymInput  = ($treadType === 'symmetric');
        $meta        = $input['meta'] ?? [];
        $capExtruder = (($meta['cap_extruder'] ?? '200') === '150') ? '150' : '200';

        $utEnabled   = !empty($input['ut_enabled']);
        $utGa        = $utEnabled ? max(0.0, (float)($input['ut_ga'] ?? 0.0)) : 0.0;
        $baseEnabled = !empty($input['base_enabled']);
        $baseGa      = $baseEnabled ? max(0.0, (float)($input['base_ga'] ?? 0.0)) : 0.0;

        $wtEnabled   = !empty($input['wt_enabled']);
        $crownStop   = $wtEnabled ? max(0, (int)($input['crown_stop'] ?? 2)) : 0;
        $wingSame    = $isSymInput ? true : !empty($input['wing_same']);
        $wtBotWR     = $wtEnabled ? max(0.0, (float)($input['wt_bottom_r'] ?? 0.0)) : 0.0;
        $wtBotWL     = $wtEnabled ? ($wingSame ? $wtBotWR : max(0.0, (float)($input['wt_bottom_l'] ?? 0.0))) : 0.0;
        $wtTipGa     = $wtEnabled ? max(0.0, (float)($input['wt_tip_ga'] ?? 0.5)) : 0.0;

        $inSegs   = array_values(array_map('floatval', $input['segments'] ?? []));
        $inCapGas = array_values(array_map('floatval', $input['cap_gas'] ?? []));
        $nInSegs  = count($inSegs);

        $antIn     = $input['antenna'] ?? [];
        $antEn     = !empty($antIn['enabled']);
        $antMode   = (($antIn['mode'] ?? 'merge_ut') === 'standalone') ? 'standalone' : 'merge_ut';
        $antOffset = (float)($antIn['offset_cl'] ?? 0.0);
        $antWidth  = max(0.0, (float)($antIn['width'] ?? 0.0));

        if ($nInSegs < 1 || count($inCapGas) !== $nInSegs + 1) {
            $errors[] = 'Kontur luar: jumlah titik CAP GA harus tepat (Jumlah Segmen + 1).';
        }
        foreach ($inSegs as $i => $seg) {
            if ($seg <= 0) {
                $errors[] = 'Lebar segmen #' . ($i + 1) . ' harus > 0 mm.';
                break;
            }
        }
        if ($utEnabled && $utGa <= 0) $errors[] = 'Under Tread aktif: ketebalan UT GA harus > 0 mm.';
        if ($baseEnabled && $baseGa <= 0) $errors[] = 'Base Tread aktif: ketebalan Base GA harus > 0 mm.';
        if ($wtEnabled) {
            if ($crownStop < 1) {
                $errors[] = 'Wing Tip aktif: Crown Stop minimal 1 segmen (matikan centang WT jika tanpa Wing Tip).';
            } elseif ($isSymInput && $crownStop >= $nInSegs) {
                $errors[] = "Crown Stop ({$crownStop}) terlalu besar — minimal tersisa 1 segmen Crown.";
            } elseif (!$isSymInput && ($crownStop * 2) >= $nInSegs) {
                $errors[] = "Crown Stop ({$crownStop} kiri + {$crownStop} kanan) terlalu besar untuk {$nInSegs} segmen.";
            }
            if ($wtBotWR <= 0 || (!$isSymInput && !$wingSame && $wtBotWL <= 0)) {
                $errors[] = 'Wing Tip aktif: Width WT harus > 0 mm.';
            }
        }
        if ($antEn) {
            if ($antWidth <= 0) $errors[] = 'Antena aktif: Width antena harus > 0 mm.';
            if ($antMode === 'merge_ut' && (!$utEnabled || $utGa <= 0)) {
                $errors[] = 'Antena mode Gabung UT membutuhkan Under Tread aktif. Gunakan mode Compd Terpisah jika tanpa UT.';
            }
        }

        $emptyReturn = static fn(array $errs, array $warns = []): array => [
            'errors'           => $errs,
            'warnings'         => $warns,
            'tread_type'       => $treadType,
            'is_half_draw'     => ($isSymInput && !$antEn),
            'meta'             => $meta,
            'cap_extruder'     => $capExtruder,
            'ut_enabled'       => $utEnabled,
            'ut_ga'            => $utGa,
            'base_enabled'     => $baseEnabled,
            'base_ga'          => $baseGa,
            'wt_enabled'       => $wtEnabled,
            'crown_stop'       => $crownStop,
            'wt_tip_ga'        => $wtTipGa,
            'antenna_enabled'  => $antEn,
            'antenna_mode'     => $antMode,
            'total_width'      => 0.0,
            'crown_width'      => 0.0,
            'ut_width'         => 0.0,
            'base_width'       => 0.0,
            'cap_width'        => 0.0,
            'total_area_cm2'   => 0.0,
            'total_weight_kg'  => 0.0,
            'antenna_area_cm2' => 0.0,
            'max_gauge'        => 0.0,
            'rows_by_key'      => [],
            'table_rows'       => [],
            'marking'          => self::resolveMarking($input, 0.0),
            'geom'             => null,
        ];

        if (!empty($errors)) return $emptyReturn($errors);

        // Simetris + Non-Antena -> Gambar Half (x2); Simetris + Antena -> Auto-Full
        $isHalfDraw = $isSymInput && !$antEn;
        if ($isSymInput && $antEn) {
            $segs    = array_merge(array_reverse($inSegs), $inSegs);
            $capGas  = array_merge(array_reverse(array_slice($inCapGas, 1)), $inCapGas);
            $wtBotWL = $wtBotWR;
        } else {
            $segs   = $inSegs;
            $capGas = $inCapGas;
        }

        // Koordinat X kumulatif
        $xs = [0.0];
        $cx = 0.0;
        foreach ($segs as $seg) {
            $cx   += $seg;
            $xs[]  = round($cx, 6);
        }
        $nPts = count($xs);
        $nSeg = count($segs);

        $hasWingR = $wtEnabled && $crownStop > 0;
        $hasWingL = !$isHalfDraw && $wtEnabled && $crownStop > 0;
        $idxShL   = $hasWingL ? $crownStop : 0;
        $idxShR   = $hasWingR ? ($nSeg - $crownStop) : $nSeg;

        $yUtTop   = $utEnabled ? $utGa : 0.0;
        $yBaseTop = $yUtTop + ($baseEnabled ? $baseGa : 0.0);

        $crownPtsCap = [];
        $crownPtsTot = [];
        for ($i = $idxShL; $i <= $idxShR; $i++) {
            $cg = (float)$capGas[$i];
            if ($cg < -1e-6) {
                $errors[] = "CAP GA pada titik Crown #{$i} tidak boleh negatif.";
                break;
            }
            $cg            = round(max(0.0, $cg), 6);
            $crownPtsCap[] = ['x' => $xs[$i], 'y' => $cg];
            $crownPtsTot[] = ['x' => $xs[$i], 'y' => round($cg + $yBaseTop, 6)];
        }
        if (!empty($errors)) return $emptyReturn($errors);

        $xShL  = $xs[$idxShL];
        $yShL  = $crownPtsTot[0]['y'];
        $xShR  = $xs[$idxShR];
        $yShR  = $crownPtsTot[count($crownPtsTot) - 1]['y'];
        $xTotL = 0.0;
        $xTotR = $xs[$nPts - 1];

        $wingTotalWR = $hasWingR ? round($xTotR - $xShR, 6) : 0.0;
        $wingTotalWL = $hasWingL ? round($xShL - $xTotL, 6) : 0.0;

        if ($hasWingR && $wtBotWR > $wingTotalWR + 1e-4) {
            $errors[] = "Width WT Kanan ({$wtBotWR} mm) melebihi lebar total segmen WT (" . round($wingTotalWR, 2) . ' mm).';
        }
        if ($hasWingL && $wtBotWL > $wingTotalWL + 1e-4) {
            $errors[] = "Width WT Kiri ({$wtBotWL} mm) melebihi lebar total segmen WT (" . round($wingTotalWL, 2) . ' mm).';
        }
        if (!empty($errors)) return $emptyReturn($errors);

        if (!$isSymInput && $hasWingL && $hasWingR && $wingSame && abs($wingTotalWL - $wingTotalWR) > 1e-4) {
            $warnings[] = 'Catatan: Total lebar segmen WT kiri (' . round($wingTotalWL, 2) . ' mm) berbeda dengan kanan (' . round($wingTotalWR, 2) . ' mm) sementara opsi "L/R" aktif.';
        }

        $outerPts = [];
        for ($i = 0; $i < $nPts; $i++) {
            if ($hasWingL && $i < $idxShL) {
                $t          = ($wingTotalWL > 1e-6) ? ($xs[$i] / $wingTotalWL) : 0.0;
                $y          = round($wtTipGa + $t * ($yShL - $wtTipGa), 6);
                $outerPts[] = ['x' => $xs[$i], 'y' => $y, 'zone' => ($i === 0 ? 'wt_tip' : 'wt_mid')];
            } elseif ($hasWingR && $i > $idxShR) {
                $t          = ($wingTotalWR > 1e-6) ? (($xs[$i] - $xShR) / $wingTotalWR) : 1.0;
                $y          = round($yShR + $t * ($wtTipGa - $yShR), 6);
                $outerPts[] = ['x' => $xs[$i], 'y' => $y, 'zone' => ($i === $nPts - 1 ? 'wt_tip' : 'wt_mid')];
            } else {
                $y          = round(max(0.0, (float)$capGas[$i]) + $yBaseTop, 6);
                $outerPts[] = ['x' => $xs[$i], 'y' => $y, 'zone' => 'crown'];
            }
        }

        $innerWR        = $hasWingR ? max(0.0, round($wingTotalWR - $wtBotWR, 6)) : 0.0;
        $innerWL        = $hasWingL ? max(0.0, round($wingTotalWL - $wtBotWL, 6)) : 0.0;
        $drawCrownWidth = $xShR - $xShL;
        $drawWidth      = $xTotR - $xTotL;
        $xCl            = $isHalfDraw ? 0.0 : round($drawWidth / 2.0, 6);

        $offUtTopR   = $hasWingR ? self::wingDiagOffsetAtY($yUtTop, $yShR, $innerWR) : 0.0;
        $offBaseTopR = $hasWingR ? self::wingDiagOffsetAtY($yBaseTop, $yShR, $innerWR) : 0.0;
        $xUtBotR     = $hasWingR ? round($xShR + $innerWR, 6) : $xShR;
        $xUtTopR     = round($xShR + $offUtTopR, 6);
        $xBaseTopR   = round($xShR + $offBaseTopR, 6);

        $offUtTopL   = $hasWingL ? self::wingDiagOffsetAtY($yUtTop, $yShL, $innerWL) : 0.0;
        $offBaseTopL = $hasWingL ? self::wingDiagOffsetAtY($yBaseTop, $yShL, $innerWL) : 0.0;
        $xUtBotL     = $hasWingL ? round($xShL - $innerWL, 6) : $xShL;
        $xUtTopL     = round($xShL - $offUtTopL, 6);
        $xBaseTopL   = round($xShL - $offBaseTopL, 6);

        $crownCapArea  = self::integrateUnderCurve($crownPtsCap, $xShL, $xShR);
        $crownBaseArea = $baseEnabled ? ($drawCrownWidth * $baseGa) : 0.0;
        $crownUtArea   = $utEnabled ? ($drawCrownWidth * $utGa) : 0.0;

        $outerWingAreaR = $hasWingR ? (0.5 * ($yShR + $wtTipGa) * $wingTotalWR) : 0.0;
        $utWingR        = ($hasWingR && $utEnabled) ? (0.5 * ($innerWR + $offUtTopR) * min($yUtTop, $yShR)) : 0.0;
        $baseWingR      = ($hasWingR && $baseEnabled) ? (0.5 * ($offUtTopR + $offBaseTopR) * max(0.0, min($yBaseTop, $yShR) - min($yUtTop, $yShR))) : 0.0;
        $capTailR       = $hasWingR ? (0.5 * $offBaseTopR * max(0.0, $yShR - $yBaseTop)) : 0.0;
        $wtAreaR        = $hasWingR ? max(0.0, $outerWingAreaR - 0.5 * $innerWR * $yShR) : 0.0;
        $wtWidthR       = $hasWingR ? hypot($wingTotalWR, $yShR) : 0.0;

        if ($isHalfDraw) {
            $totalWidth = 2.0 * $xTotR;
            $crownWidth = 2.0 * $drawCrownWidth;
            $utWidth    = $utEnabled ? (2.0 * $xUtBotR) : 0.0;
            $baseWidth  = $baseEnabled ? (2.0 * $xUtTopR) : 0.0;
            $capWidth   = 2.0 * $xBaseTopR;
            $wtWidth    = $wtWidthR;

            $areaCapMm2  = 2.0 * ($crownCapArea + $capTailR);
            $areaBaseMm2 = $baseEnabled ? (2.0 * ($crownBaseArea + $baseWingR)) : 0.0;
            $areaUtMm2   = $utEnabled ? (2.0 * ($crownUtArea + $utWingR)) : 0.0;
            $areaWtMm2   = 2.0 * $wtAreaR;
        } else {
            $outerWingAreaL = $hasWingL ? (0.5 * ($yShL + $wtTipGa) * $wingTotalWL) : 0.0;
            $utWingL        = ($hasWingL && $utEnabled) ? (0.5 * ($innerWL + $offUtTopL) * min($yUtTop, $yShL)) : 0.0;
            $baseWingL      = ($hasWingL && $baseEnabled) ? (0.5 * ($offUtTopL + $offBaseTopL) * max(0.0, min($yBaseTop, $yShL) - min($yUtTop, $yShL))) : 0.0;
            $capTailL       = $hasWingL ? (0.5 * $offBaseTopL * max(0.0, $yShL - $yBaseTop)) : 0.0;
            $wtAreaL        = $hasWingL ? max(0.0, $outerWingAreaL - 0.5 * $innerWL * $yShL) : 0.0;
            $wtWidthL       = $hasWingL ? hypot($wingTotalWL, $yShL) : 0.0;

            $totalWidth = $drawWidth;
            $crownWidth = $drawCrownWidth;
            $utWidth    = $utEnabled ? ($xUtBotR - $xUtBotL) : 0.0;
            $baseWidth  = $baseEnabled ? ($xUtTopR - $xUtTopL) : 0.0;
            $capWidth   = $xBaseTopR - $xBaseTopL;

            if ($hasWingL && $hasWingR) $wtWidth = 0.5 * ($wtWidthL + $wtWidthR);
            elseif ($hasWingR) $wtWidth = $wtWidthR;
            elseif ($hasWingL) $wtWidth = $wtWidthL;
            else $wtWidth = 0.0;

            $areaCapMm2  = $crownCapArea + $capTailL + $capTailR;
            $areaBaseMm2 = $baseEnabled ? ($crownBaseArea + $baseWingL + $baseWingR) : 0.0;
            $areaUtMm2   = $utEnabled ? ($crownUtArea + $utWingL + $utWingR) : 0.0;
            $areaWtMm2   = $wtAreaL + $wtAreaR;
        }

        // Antena: rumus terkunci W × TOT GA tepat di titik CL
        $antGeom    = null;
        $areaAntMm2 = 0.0;
        if ($antEn) {
            if (abs($antOffset) < 1e-6) {
                $ax1 = round($xCl - $antWidth / 2.0, 6);
                $ax2 = round($xCl + $antWidth / 2.0, 6);
            } elseif ($antOffset > 0) {
                $ax1 = round($xCl + $antOffset, 6);
                $ax2 = round($ax1 + $antWidth, 6);
            } else {
                $ax2 = round($xCl + $antOffset, 6);
                $ax1 = round($ax2 - $antWidth, 6);
            }

            if ($ax1 < $xShL - 1e-6 || $ax2 > $xShR + 1e-6) {
                $errors[] = 'Posisi Antena melewati batas Crown (X: ' . round($xShL, 1) . ' – ' . round($xShR, 1) . ' mm).';
                return $emptyReturn($errors, $warnings);
            }

            $yClCap     = self::evalCurve($crownPtsCap, $xCl);
            $antCapCut  = $antWidth * $yClCap;
            $antBaseCut = $baseEnabled ? ($antWidth * $baseGa) : 0.0;
            $antUtCut   = $utEnabled ? ($antWidth * $utGa) : 0.0;
            $antFullCut = $antCapCut + $antBaseCut + $antUtCut;

            if ($antMode === 'standalone') {
                $areaAntMm2  = $antFullCut;
                $areaCapMm2  = max(0.0, $areaCapMm2 - $antCapCut);
                $areaBaseMm2 = max(0.0, $areaBaseMm2 - $antBaseCut);
                $areaUtMm2   = max(0.0, $areaUtMm2 - $antUtCut);
            } else {
                $areaAntMm2  = $antFullCut;
                $areaBaseMm2 = max(0.0, $areaBaseMm2 - $antBaseCut);
                $areaCapMm2  = max(0.0, $areaCapMm2 - max(0.0, $antFullCut - $antBaseCut));
                $areaUtMm2  += $antFullCut;
            }

            $antGeom = [
                'x1'        => $ax1,
                'x2'        => $ax2,
                'y_bot'     => ($antMode === 'standalone') ? 0.0 : $yUtTop,
                'y_top_1'   => self::evalCurve($outerPts, $ax1),
                'y_top_2'   => self::evalCurve($outerPts, $ax2),
                'offset_cl' => $antOffset,
                'width'     => $antWidth,
                'mode'      => $antMode,
            ];
        }

        $headerCode = trim((string)($meta['code_no'] ?? ''));
        $comps      = $input['compounds'] ?? [];
        $buildRow   = static function (string $key, string $name, float $wMm, float $aMm2) use ($comps, $headerCode): array {
            $c    = $comps[$key] ?? [];
            $len  = (float)($c['length'] ?? 0);
            $grav = (float)($c['grav'] ?? 0);
            return array_merge([
                'key'      => $key,
                'name'     => $name,
                'code_no'  => $headerCode !== '' ? $headerCode : trim((string)($c['code_no'] ?? '')),
                'compd'    => trim((string)($c['compd'] ?? '')),
                'width_mm' => $wMm,
                'length'   => $len,
                'no'       => (int)($c['no'] ?? 1),
                'grav'     => $grav,
                'area_mm2' => $aMm2,
            ], self::computeMetrics($aMm2, $len, $grav));
        };

        $rowsByKey = [];
        $tableRows = [];
        if ($antEn && $antMode === 'standalone' && $areaAntMm2 > 0) {
            $rowsByKey['ant'] = $buildRow('ant', 'Antena', $antWidth, $areaAntMm2);
            $tableRows[]      = $rowsByKey['ant'];
        }
        if ($baseEnabled && $baseGa > 0) {
            $rowsByKey['base'] = $buildRow('base', 'Base Tread', $baseWidth, $areaBaseMm2);
            $tableRows[]       = $rowsByKey['base'];
        }
        $rowsByKey['cap'] = $buildRow('cap', 'Cap Tread Ø ' . $capExtruder, $capWidth, $areaCapMm2);
        $tableRows[]      = $rowsByKey['cap'];
        if ($utEnabled && $utGa > 0) {
            $rowsByKey['ut'] = $buildRow('ut', 'Under Tread', $utWidth, $areaUtMm2);
            $tableRows[]     = $rowsByKey['ut'];
        }
        if ($wtEnabled && ($hasWingR || $hasWingL)) {
            $rowsByKey['wt'] = $buildRow('wt', 'WT', $wtWidth, $areaWtMm2);
            $tableRows[]     = $rowsByKey['wt'];
        }

        $totalAreaMm2  = $areaCapMm2 + $areaBaseMm2 + $areaUtMm2 + $areaWtMm2 + ($antMode === 'standalone' ? $areaAntMm2 : 0.0);
        $totalWeightKg = array_sum(array_column($tableRows, 'weight_kg'));
        $maxGauge      = max(array_column($outerPts, 'y') ?: [1.0]);
        $displaySegs   = [];
        for ($i = 0; $i < $nSeg; $i++) {
            $displaySegs[] = ['x1' => $outerPts[$i]['x'], 'x2' => $outerPts[$i + 1]['x'], 'w' => $segs[$i]];
        }

        return [
            'errors'           => $errors,
            'warnings'         => $warnings,
            'tread_type'       => $treadType,
            'is_half_draw'     => $isHalfDraw,
            'meta'             => $meta,
            'cap_extruder'     => $capExtruder,
            'ut_enabled'       => $utEnabled,
            'ut_ga'            => $utGa,
            'base_enabled'     => $baseEnabled,
            'base_ga'          => $baseGa,
            'wt_enabled'       => $wtEnabled,
            'crown_stop'       => $crownStop,
            'wt_tip_ga'        => $wtTipGa,
            'antenna_enabled'  => $antEn,
            'antenna_mode'     => $antMode,
            'total_width'      => $totalWidth,
            'crown_width'      => $crownWidth,
            'ut_width'         => $utWidth,
            'base_width'       => $baseWidth,
            'cap_width'        => $capWidth,
            'total_area_cm2'   => $totalAreaMm2 / 100.0,
            'total_weight_kg'  => $totalWeightKg,
            'antenna_area_cm2' => $areaAntMm2 / 100.0,
            'max_gauge'        => $maxGauge,
            'rows_by_key'      => $rowsByKey,
            'table_rows'       => $tableRows,
            'marking'          => self::resolveMarking($input, $totalWidth),
            'geom'             => [
                'is_half_draw'  => $isHalfDraw,
                'draw_width'    => $drawWidth,
                'x_cl'          => $xCl,
                'y_ut_top'      => $yUtTop,
                'y_base_top'    => $yBaseTop,
                'idx_sh_l'      => $idxShL,
                'idx_sh_r'      => $idxShR,
                'x_sh_l'        => $xShL,
                'y_sh_l'        => $yShL,
                'x_sh_r'        => $xShR,
                'y_sh_r'        => $yShR,
                'x_ut_bot_l'    => $xUtBotL,
                'x_ut_bot_r'    => $xUtBotR,
                'x_ut_top_l'    => $xUtTopL,
                'x_ut_top_r'    => $xUtTopR,
                'x_base_top_l'  => $xBaseTopL,
                'x_base_top_r'  => $xBaseTopR,
                'x_tot_l'       => $xTotL,
                'x_tot_r'       => $xTotR,
                'has_wing_l'    => $hasWingL,
                'has_wing_r'    => $hasWingR,
                'wl_tip_ga'     => $wtTipGa,
                'wr_tip_ga'     => $wtTipGa,
                'outer_pts'     => $outerPts,
                'crown_pts_tot' => $crownPtsTot,
                'crown_pts_cap' => $crownPtsCap,
                'display_segs'  => $displaySegs,
                'antenna'       => $antGeom,
            ],
        ];
    }
}