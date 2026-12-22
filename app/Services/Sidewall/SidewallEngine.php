<?php

declare(strict_types=1);

namespace App\Services\Sidewall;

/**
 * ============================================================================
 * CLASS: SidewallEngine
 * ============================================================================
 * Mesin perhitungan matematika & geometri sidewall (Black & White Sidewall).
 * Tugas utama:
 * 1. Mengubah input kontur luar & compound (left, right_cl, grid, custom)
 *    menjadi kurva koordinat (X, Y).
 * 2. Mendeteksi otomatis jenis potongan: kantong atas (WSW), tumpukan
 *    vertikal (misal RC1 di bawah RC), dan sambungan miring (splice).
 * 3. Memvalidasi geometri agar tidak keluar batas atau saling tumpang tindih.
 * 4. Menghitung WIDTH, Sec.Area (cm²), Volume (cc), Weight (kg), & Non-SS.
 */
class SidewallEngine
{
    public const ANCHOR_MODES = ['left', 'right_cl', 'grid', 'custom'];

    public const FILL_COLORS = [
        '#dbeafe', '#fef3c7', '#dcfce7', '#fce7f3', '#ede9fe', '#ffedd5', '#cffafe', '#e2e8f0',
    ];

    public const LINE_COLORS = [
        '#2563eb', '#d97706', '#059669', '#db2777', '#7c3aed', '#ea580c', '#0891b2', '#475569',
    ];

    /** Membulatkan daftar koordinat X hingga 6 desimal, buang duplikat, urut naik */
    private static function uniqueSortedX(array $xs): array
    {
        $clean = array_map(static fn($v): float => round((float)$v, 6), $xs);
        $clean = array_values(array_unique($clean));
        sort($clean);

        return $clean;
    }

    /** Menghitung Sec.Area (cm²), Volume (cc), dan Weight (kg) dari luas (mm²) */
    private static function computeMetrics(float $areaMm2, float $lengthMm, float $grav): array
    {
        $secAreaCm2 = $areaMm2 / 100.0;
        $volumeCc   = $secAreaCm2 * ($lengthMm / 10.0);
        $weightKg   = ($volumeCc * $grav) / 1000.0;

        return [
            'sec_area_cm2' => $secAreaCm2,
            'volume_cc'    => $volumeCc,
            'weight_kg'    => $weightKg,
        ];
    }

    /** Mengubah deret lebar & GA menjadi daftar titik koordinat (x, y) */
    public static function buildCurveFromRows(array $widths, array $gauges): array
    {
        $pts = [];
        $x   = 0.0;

        foreach ($gauges as $i => $ga) {
            $w     = (float)($widths[$i] ?? 0.0);
            $x     = ($i === 0) ? $w : ($x + $w);
            $pts[] = ['x' => round($x, 6), 'y' => round((float)$ga, 6)];
        }

        return $pts;
    }

    /** Menerjemahkan input compound non-induk sesuai anchor_mode menjadi kurva (x, y) */
    public static function resolveComponentCurve(array $comp, array $outerPts, float $totalWidth, string $name): array
    {
        $mode = (string)($comp['anchor_mode'] ?? 'custom');
        if (!in_array($mode, self::ANCHOR_MODES, true)) $mode = 'custom';

        $cGas   = array_values($comp['gauges'] ?? []);
        $m      = count($cGas);
        $nOuter = count($outerPts);
        $errors = [];

        if ($m < 2) {
            return ['pts' => [], 'errors' => ["{$name}: minimal harus memiliki 2 titik GA (#0 dan #1)."]];
        }

        // Mode 1: Rata Kiri (BEC)
        if ($mode === 'left') {
            if ($m > $nOuter) {
                return ['pts' => [], 'errors' => ["{$name} (Rata Kiri): jumlah titik GA ({$m}) melebihi titik Width Total ({$nOuter})."]];
            }

            $pts = [];
            for ($i = 0; $i < $m; $i++) {
                $pts[] = ['x' => $outerPts[$i]['x'], 'y' => round((float)$cGas[$i], 6)];
            }
            return ['pts' => $pts, 'errors' => []];
        }

        // Mode 2: Rata Kanan + CL (RC / Rim Cushion)
        if ($mode === 'right_cl') {
            $cl  = max(0.0, (float)($comp['cl'] ?? 0.0));
            $pts = [];

            if ($cl > 1e-6) {
                $startOuterIdx = $nOuter - ($m - 1);
                if ($startOuterIdx < 0) {
                    return ['pts' => [], 'errors' => ["{$name} (Rata Kanan + CL): jumlah titik GA ({$m}) melebihi rentang Width Total ({$nOuter} titik)."]];
                }

                $xSecond = $outerPts[$startOuterIdx]['x'];
                $xFirst  = round($xSecond - $cl, 6);
                if ($xFirst < -1e-4) {
                    return ['pts' => [], 'errors' => ["{$name}: nilai CL ({$cl} mm) terlalu besar karena titik awal X ({$xFirst} mm) menjadi negatif."]];
                }

                $pts[] = ['x' => max(0.0, $xFirst), 'y' => round((float)$cGas[0], 6)];
                for ($k = 1; $k < $m; $k++) {
                    $pts[] = ['x' => $outerPts[$startOuterIdx + $k - 1]['x'], 'y' => round((float)$cGas[$k], 6)];
                }
            } else {
                if ($m > $nOuter) {
                    return ['pts' => [], 'errors' => ["{$name} (Rata Kanan): jumlah titik GA ({$m}) melebihi titik Width Total ({$nOuter})."]];
                }

                $startOuterIdx = $nOuter - $m;
                for ($k = 0; $k < $m; $k++) {
                    $pts[] = ['x' => $outerPts[$startOuterIdx + $k]['x'], 'y' => round((float)$cGas[$k], 6)];
                }
            }

            return ['pts' => $pts, 'errors' => []];
        }

        // Mode 3: Grid Tengah (WSW)
        if ($mode === 'grid') {
            $startIdx = max(0, (int)($comp['start_idx'] ?? 0));
            if ($startIdx + $m > $nOuter) {
                $maxIdx = max(0, $nOuter - 1);
                return ['pts' => [], 'errors' => ["{$name} (Grid Tengah): mulai titik #{$startIdx} dengan {$m} titik GA melewati batas Width Total (#{$maxIdx})."]];
            }

            $pts = [];
            for ($k = 0; $k < $m; $k++) {
                $pts[] = ['x' => $outerPts[$startIdx + $k]['x'], 'y' => round((float)$cGas[$k], 6)];
            }
            return ['pts' => $pts, 'errors' => []];
        }

        // Mode 4: Custom (Mulai X + Lebar + GA bebas)
        $cWidths = array_values($comp['widths'] ?? []);
        if (count($cWidths) !== $m) {
            return ['pts' => [], 'errors' => ["{$name}: jumlah kolom Lebar harus sama dengan jumlah titik GA."]];
        }

        $pts = self::buildCurveFromRows($cWidths, $cGas);
        for ($k = 1; $k < $m; $k++) {
            if ($pts[$k]['x'] <= $pts[$k - 1]['x']) {
                $errors[] = "{$name}: lebar segmen pada titik #{$k} harus lebih besar dari 0.";
                break;
            }
        }

        $xMin = $pts[0]['x'];
        $xMax = $pts[$m - 1]['x'];
        if ($xMin < -1e-4 || $xMax > $totalWidth + 1e-4) {
            $errors[] = "{$name}: posisi X ({$xMin} - {$xMax} mm) melewati batas kontur luar (0 - {$totalWidth} mm).";
        }

        return ['pts' => $pts, 'errors' => $errors];
    }

    /** Interpolasi linear nilai ketebalan Y pada posisi X tertentu */
    public static function evalCurve(array $pts, float $x): float
    {
        $n = count($pts);
        if ($n === 0) return 0.0;
        if ($x < $pts[0]['x'] - 1e-6 || $x > $pts[$n - 1]['x'] + 1e-6) return 0.0;
        if ($x <= $pts[0]['x']) return $pts[0]['y'];
        if ($x >= $pts[$n - 1]['x']) return $pts[$n - 1]['y'];

        for ($i = 0; $i < $n - 1; $i++) {
            $p1 = $pts[$i];
            $p2 = $pts[$i + 1];
            if ($x >= $p1['x'] - 1e-9 && $x <= $p2['x'] + 1e-9) {
                $dx = $p2['x'] - $p1['x'];
                if (abs($dx) < 1e-9) return max($p1['y'], $p2['y']);
                $ratio = ($x - $p1['x']) / $dx;

                return $p1['y'] + $ratio * ($p2['y'] - $p1['y']);
            }
        }

        return 0.0;
    }

    /** Mengambil irisan kurva pada rentang [xStart .. xEnd] (atap WSW & alas Non-SS) */
    public static function sliceCurve(array $pts, float $xStart, float $xEnd): array
    {
        if (count($pts) < 2 || $xEnd <= $xStart + 1e-6) return [];

        $res = [['x' => round($xStart, 6), 'y' => round(self::evalCurve($pts, $xStart), 6)]];
        foreach ($pts as $p) {
            if ($p['x'] > $xStart + 1e-6 && $p['x'] < $xEnd - 1e-6) $res[] = $p;
        }
        $res[] = ['x' => round($xEnd, 6), 'y' => round(self::evalCurve($pts, $xEnd), 6)];

        return $res;
    }

    /** Mendeteksi otomatis pola "Kantong dari Atas" (WSW pada White Sidewall) */
    private static function isTopPocket(array $pts, array $outerPts, float $totalWidth): bool
    {
        $n = count($pts);
        if ($n < 3 || count($outerPts) < 2) return false;

        $xMin = $pts[0]['x'];
        $xMax = $pts[$n - 1]['x'];
        if ($xMin <= 1e-4 || $xMax >= $totalWidth - 1e-4) return false;

        $yOuterStart  = self::evalCurve($outerPts, $xMin);
        $yOuterEnd    = self::evalCurve($outerPts, $xMax);
        $startNearTop = ($pts[0]['y'] > 0.2) && (abs($pts[0]['y'] - $yOuterStart) <= 0.35);
        $endNearTop   = ($pts[$n - 1]['y'] > 0.2) && (abs($pts[$n - 1]['y'] - $yOuterEnd) <= 0.35);
        if (!$startNearTop || !$endNearTop) return false;

        $hasDip = false;
        for ($i = 1; $i < $n - 1; $i++) {
            $yOuterMid = self::evalCurve($outerPts, $pts[$i]['x']);
            if ($pts[$i]['y'] > $yOuterMid + 0.05) return false;
            if ($yOuterMid - $pts[$i]['y'] > 0.15) $hasDip = true;
        }

        return $hasDip;
    }

    /** Mendeteksi apakah kurva $lower menopang di bawah kurva $upper (tumpukan vertikal) */
    private static function isUnderneath(array $lower, array $upper): bool
    {
        if (count($lower) < 2 || count($upper) < 2) return false;

        $xStart = max($lower[0]['x'], $upper[0]['x']);
        $xEnd   = min($lower[count($lower) - 1]['x'], $upper[count($upper) - 1]['x']);
        if ($xEnd - $xStart < 1e-5) return false;

        $xs = [$xStart, $xEnd];
        foreach ($lower as $p) {
            if ($p['x'] > $xStart && $p['x'] < $xEnd) $xs[] = $p['x'];
        }
        foreach ($upper as $p) {
            if ($p['x'] > $xStart && $p['x'] < $xEnd) $xs[] = $p['x'];
        }
        $xs = self::uniqueSortedX($xs);

        $hasStrictGap = false;
        for ($i = 0; $i < count($xs); $i++) {
            $checkPoints = [$xs[$i]];
            if ($i < count($xs) - 1) $checkPoints[] = 0.5 * ($xs[$i] + $xs[$i + 1]);

            foreach ($checkPoints as $cx) {
                $yl = self::evalCurve($lower, $cx);
                $yu = self::evalCurve($upper, $cx);
                if ($yl > $yu + 0.02) return false;
                if ($yu - $yl > 0.02) $hasStrictGap = true;
            }
        }

        return $hasStrictGap;
    }

    /** Menghitung luas penampang (mm²) di antara $topPts dan $botPts (metode trapesium) */
    public static function integrateBetween(array $topPts, array $botPts): float
    {
        if (count($topPts) < 2 || count($botPts) < 2) return 0.0;

        $xs   = self::uniqueSortedX(array_merge(array_column($topPts, 'x'), array_column($botPts, 'x')));
        $xMin = max($topPts[0]['x'], $botPts[0]['x']);
        $xMax = min($topPts[count($topPts) - 1]['x'], $botPts[count($botPts) - 1]['x']);

        $area = 0.0;
        for ($i = 0; $i < count($xs) - 1; $i++) {
            $a = max($xs[$i], $xMin);
            $b = min($xs[$i + 1], $xMax);
            if ($b - $a < 1e-7) continue;

            $h1    = max(0.0, self::evalCurve($topPts, $a) - self::evalCurve($botPts, $a));
            $h2    = max(0.0, self::evalCurve($topPts, $b) - self::evalCurve($botPts, $b));
            $area += 0.5 * ($h1 + $h2) * ($b - $a);
        }

        return $area;
    }

    /**
     * Memproses seluruh data input melalui 5 tahap:
     * 1. Kurva compound non-induk   2. Batas atas/bawah, splice, & dimensi bawah
     * 3. Validasi overlap           4. Metrik tabel compound   5. Non-Staining Sheet
     */
    public static function calculate(array $input): array
    {
        $errors       = [];
        $sidewallType = (($input['sidewall_type'] ?? 'black') === 'white') ? 'white' : 'black';
        $segments     = array_values($input['segments'] ?? []);
        $gauges       = array_values($input['gauges'] ?? []);
        $comps        = array_values($input['components'] ?? []);
        $nonSsInput   = $input['non_ss'] ?? null;

        if (count($segments) < 1 || count($gauges) !== count($segments) + 1) {
            $errors[] = 'Kontur luar: jumlah titik GA. Total harus tepat (Jumlah Segmen + 1).';
        }
        if (count($comps) < 1) {
            $errors[] = 'Minimal harus ada 1 compound.';
        }

        // Validasi agar tidak ada segmen bernilai <= 0 di tengah kontur luar
        foreach ($segments as $segIdx => $segW) {
            if ((float)$segW <= 0) {
                $errors[] = 'Kontur luar: lebar segmen #' . ($segIdx + 1) . ' harus lebih besar dari 0.';
                break;
            }
        }

        $outerPts   = self::buildCurveFromRows(array_merge([0.0], $segments), $gauges);
        $totalWidth = empty($outerPts) ? 0.0 : $outerPts[count($outerPts) - 1]['x'];
        $maxGauge   = empty($outerPts) ? 0.0 : max(array_column($outerPts, 'y'));

        if ($totalWidth <= 0) {
            $errors[] = 'Total lebar kontur luar harus lebih besar dari 0.';
        }

        $floorLine    = [['x' => 0.0, 'y' => 0.0], ['x' => $totalWidth, 'y' => 0.0]];
        $totalAreaMm2 = self::integrateBetween($outerPts, $floorLine);

        // Kunci compound Induk / Sisa selalu berada di baris pertama (indeks 0)
        if (!empty($comps)) {
            $firstMainIdx = null;
            foreach ($comps as $i => $c) {
                if (!empty($c['is_main'])) {
                    $firstMainIdx = $i;
                    break;
                }
            }
            if ($firstMainIdx !== null && $firstMainIdx > 0) {
                $mainItem = $comps[$firstMainIdx];
                array_splice($comps, $firstMainIdx, 1);
                array_unshift($comps, $mainItem);
            }
            foreach ($comps as $i => &$c) {
                $c['is_main'] = ($i === 0) ? 1 : 0;
            }
            unset($c);
        }

        // TAHAP 1: Bangun kurva tiap compound non-induk
        $rawCurves   = [];
        $pocketFlags = [];
        foreach ($comps as $idx => $c) {
            if (!empty($c['is_main'])) continue;

            // Lewati potongan yang belum diisi sama sekali agar kontur luar tetap dapat dipratinjau
            $cGauges = array_values($c['gauges'] ?? []);
            if (count($cGauges) === 0) {
                $rawCurves[$idx]   = [];
                $pocketFlags[$idx] = false;
                continue;
            }

            $name   = $c['name'] ?: ('Compound #' . ($idx + 1));
            $parsed = self::resolveComponentCurve($c, $outerPts, $totalWidth, $name);
            if (!empty($parsed['errors'])) $errors = array_merge($errors, $parsed['errors']);

            $pts               = $parsed['pts'];
            $rawCurves[$idx]   = $pts;
            $pocketFlags[$idx] = ($sidewallType === 'white') && self::isTopPocket($pts, $outerPts, $totalWidth);
        }

        // TAHAP 2: Tentukan batas atas/bawah, tumpukan, splice, & dimensi bawah
        $resolved       = [];
        $sumNonMainArea = 0.0;
        $allX           = array_column($outerPts, 'x');

        foreach ($comps as $idx => $c) {
            if (!empty($c['is_main'])) {
                $resolved[$idx] = array_merge($c, [
                    'is_top_pocket' => false,
                    'top_pts'       => [],
                    'bot_pts'       => [],
                    'dim_spans'     => [],
                    'area_mm2'      => 0.0,
                    'width_mm'      => 0.0,
                ]);
                continue;
            }

            $inPts    = $rawCurves[$idx] ?? [];
            $nPts     = count($inPts);
            $topPts   = [];
            $botPts   = [];
            $dimSpans = [];
            $isPocket = !empty($pocketFlags[$idx]);

            if ($nPts >= 2) {
                $xMin = $inPts[0]['x'];
                $xMax = $inPts[$nPts - 1]['x'];

                if ($isPocket) {
                    $topPts = self::sliceCurve($outerPts, $xMin, $xMax);
                    $botPts = $inPts;
                } else {
                    $topPts = $inPts;

                    // Cari compound lain yang menopang tepat di bawah kurva ini
                    $underCurves = [];
                    foreach ($rawCurves as $otherIdx => $otherPts) {
                        if ($otherIdx === $idx || empty($otherPts) || !empty($pocketFlags[$otherIdx])) continue;
                        if (self::isUnderneath($otherPts, $topPts)) $underCurves[] = $otherPts;
                    }

                    $xs = array_column($topPts, 'x');
                    foreach ($underCurves as $uc) {
                        foreach ($uc as $up) {
                            if ($up['x'] >= $xMin - 1e-6 && $up['x'] <= $xMax + 1e-6) $xs[] = $up['x'];
                        }
                    }
                    $xs = self::uniqueSortedX($xs);

                    $evalUnder = static function (float $x) use ($underCurves): float {
                        $y = 0.0;
                        foreach ($underCurves as $uc) {
                            if ($x >= $uc[0]['x'] - 1e-6 && $x <= $uc[count($uc) - 1]['x'] + 1e-6) {
                                $y = max($y, self::evalCurve($uc, $x));
                            }
                        }
                        return $y;
                    };

                    $yUnderStart    = $evalUnder($xMin);
                    $yUnderEnd      = $evalUnder($xMax);
                    $hasLeftSlant   = ($xMin > 1e-4) && ($topPts[0]['y'] > $yUnderStart + 0.02);
                    $hasRightSlant  = ($xMax < $totalWidth - 1e-4) && ($topPts[$nPts - 1]['y'] > $yUnderEnd + 0.02);
                    $xSecond        = $topPts[1]['x'];
                    $yUnderSecond   = $evalUnder($xSecond);
                    $xPrevLast      = $topPts[$nPts - 2]['x'];
                    $yUnderPrevLast = $evalUnder($xPrevLast);

                    foreach ($xs as $xv) {
                        $yb = $evalUnder($xv);

                        if ($hasLeftSlant && $xv <= $xSecond + 1e-6 && ($xSecond - $xMin) > 1e-6) {
                            $t  = ($xv - $xMin) / ($xSecond - $xMin);
                            $yb = max($yb, $topPts[0]['y'] + $t * ($yUnderSecond - $topPts[0]['y']));
                        }
                        if ($hasRightSlant && $xv >= $xPrevLast - 1e-6 && ($xMax - $xPrevLast) > 1e-6) {
                            $t  = ($xv - $xPrevLast) / ($xMax - $xPrevLast);
                            $yb = max($yb, $yUnderPrevLast + $t * ($topPts[$nPts - 1]['y'] - $yUnderPrevLast));
                        }

                        $botPts[] = ['x' => $xv, 'y' => round($yb, 6)];
                    }

                    // Dimensi potongan bawah untuk seluruh compound sisi kanan (Black & White)
                    $anchorMode      = (string)($c['anchor_mode'] ?? 'custom');
                    $isRightSideComp = ($anchorMode !== 'left') && ($anchorMode !== 'grid') && ($xMin > 1e-3);
                    if ($isRightSideComp) {
                        for ($k = 0; $k < $nPts - 1; $k++) {
                            $wSeg = $topPts[$k + 1]['x'] - $topPts[$k]['x'];
                            if ($wSeg > 1e-6) {
                                $dimSpans[] = ['x1' => $topPts[$k]['x'], 'x2' => $topPts[$k + 1]['x'], 'w' => $wSeg];
                            }
                        }
                    }
                }
            }

            $areaMm2         = self::integrateBetween($topPts, $botPts);
            $widthMm         = ($nPts >= 2) ? ($inPts[$nPts - 1]['x'] - $inPts[0]['x']) : 0.0;
            $sumNonMainArea += $areaMm2;

            foreach ($topPts as $p) $allX[] = $p['x'];
            foreach ($botPts as $p) $allX[] = $p['x'];

            $resolved[$idx] = array_merge($c, [
                'is_top_pocket' => $isPocket,
                'top_pts'       => $topPts,
                'bot_pts'       => $botPts,
                'dim_spans'     => $dimSpans,
                'area_mm2'      => $areaMm2,
                'width_mm'      => $widthMm,
            ]);
        }

        // TAHAP 3: Validasi overlap & hitung rentang lebar compound Induk
        $allX     = self::uniqueSortedX($allX);
        $mainMinX = null;
        $mainMaxX = null;

        if (empty($errors) && count($allX) >= 2) {
            for ($i = 0; $i < count($allX) - 1; $i++) {
                $x1 = $allX[$i];
                $x2 = $allX[$i + 1];
                if ($x2 - $x1 < 1e-6) continue;

                $mid       = 0.5 * ($x1 + $x2);
                $yTot      = self::evalCurve($outerPts, $mid);
                $intervals = [];
                $usedH     = 0.0;

                foreach ($resolved as $r) {
                    if (!empty($r['is_main']) || empty($r['top_pts'])) continue;

                    $xStart = $r['top_pts'][0]['x'];
                    $xEnd   = $r['top_pts'][count($r['top_pts']) - 1]['x'];
                    if ($mid <= $xStart + 1e-6 || $mid >= $xEnd - 1e-6) continue;

                    $yt = self::evalCurve($r['top_pts'], $mid);
                    $yb = self::evalCurve($r['bot_pts'], $mid);

                    if ($yt > $yTot + 0.02) {
                        $errors[] = "{$r['name']}: GA (" . round($yt, 2) . ") melebihi GA Total (" . round($yTot, 2) . ") di sekitar X = " . round($mid, 1) . " mm.";
                        break 2;
                    }

                    $intervals[] = ['name' => $r['name'], 'b' => $yb, 't' => $yt];
                    $usedH      += max(0.0, $yt - $yb);
                }

                for ($a = 0; $a < count($intervals); $a++) {
                    for ($b = $a + 1; $b < count($intervals); $b++) {
                        $ov = min($intervals[$a]['t'], $intervals[$b]['t']) - max($intervals[$a]['b'], $intervals[$b]['b']);
                        if ($ov > 0.02) {
                            $errors[] = "Kurva {$intervals[$a]['name']} dan {$intervals[$b]['name']} saling bersilangan di sekitar X = " . round($mid, 1) . " mm.";
                            break 3;
                        }
                    }
                }

                if ($yTot - $usedH > 1e-4) {
                    if ($mainMinX === null) $mainMinX = $x1;
                    $mainMaxX = $x2;
                }
            }
        }

        // TAHAP 4: Hitung kolom tabel badan sidewall
        $computed = [];
        foreach ($resolved as $r) {
            if (!empty($r['is_main'])) {
                $r['area_mm2'] = max(0.0, $totalAreaMm2 - $sumNonMainArea);
                $r['width_mm'] = ($mainMinX !== null && $mainMaxX !== null) ? ($mainMaxX - $mainMinX) : 0.0;
            }

            $metrics    = self::computeMetrics($r['area_mm2'], (float)($r['length'] ?? 0.0), (float)($r['grav'] ?? 0.0));
            $computed[] = array_merge($r, ['is_non_ss' => false], $metrics);
        }

        // TAHAP 5: Hitung lapisan Non-Staining Sheet (khusus mode White & bukan kosong)
        $nonSsComputed   = null;
        $maxGaugeDisplay = $maxGauge;
        $tableRows       = $computed;
        $isNonSsActive   = ($sidewallType === 'white') && is_array($nonSsInput) && !empty($nonSsInput['enabled']) && empty($nonSsInput['is_blank']);

        if ($isNonSsActive) {
            $nsName   = trim((string)($nonSsInput['name'] ?? 'Non SS')) ?: 'Non SS';
            $nsStartX = (float)($nonSsInput['start_x'] ?? 0.0);
            $nsWidth  = (float)($nonSsInput['width'] ?? 0.0);
            $nsGauge  = (float)($nonSsInput['gauge'] ?? 0.0);
            $nsEndX   = round($nsStartX + $nsWidth, 6);

            if ($nsWidth <= 0 || $nsGauge <= 0) {
                $errors[] = "{$nsName}: Width dan Gauge Non-Staining Sheet harus lebih besar dari 0.";
            } elseif ($nsStartX < -1e-4 || $nsEndX > $totalWidth + 1e-4) {
                $errors[] = "{$nsName}: rentang posisi X ({$nsStartX} – {$nsEndX} mm) melewati lebar kontur luar (0 – {$totalWidth} mm).";
            } elseif (!empty($outerPts)) {
                $botPts = self::sliceCurve($outerPts, $nsStartX, $nsEndX);
                $topPts = [];
                foreach ($botPts as $p) {
                    $ny       = round($p['y'] + $nsGauge, 6);
                    $topPts[] = ['x' => $p['x'], 'y' => $ny];
                    if ($ny > $maxGaugeDisplay) $maxGaugeDisplay = $ny;
                }

                $nsAreaMm2 = self::integrateBetween($topPts, $botPts);
                $nsLength  = (float)($nonSsInput['length'] ?? 0.0);
                $nsGrav    = (float)($nonSsInput['grav'] ?? 0.0);
                $nsMetrics = self::computeMetrics($nsAreaMm2, $nsLength, $nsGrav);

                $nonSsComputed = array_merge([
                    'is_non_ss' => true,
                    'name'      => $nsName,
                    'code_no'   => trim((string)($nonSsInput['code_no'] ?? '')),
                    'compd'     => trim((string)($nonSsInput['compd'] ?? '')),
                    'length'    => $nsLength,
                    'no'        => (int)($nonSsInput['no'] ?? 0),
                    'grav'      => $nsGrav,
                    'start_x'   => $nsStartX,
                    'end_x'     => $nsEndX,
                    'width_mm'  => $nsWidth,
                    'gauge_mm'  => $nsGauge,
                    'top_pts'   => $topPts,
                    'bot_pts'   => $botPts,
                    'area_mm2'  => $nsAreaMm2,
                ], $nsMetrics);

                $tableRows[] = $nonSsComputed;
            }
        }

        return [
            'errors'            => $errors,
            'sidewall_type'     => $sidewallType,
            'outer_pts'         => $outerPts,
            'segments'          => $segments,
            'total_width'       => $totalWidth,
            'total_area_cm2'    => $totalAreaMm2 / 100.0,
            'max_gauge'         => $maxGauge,
            'max_gauge_display' => $maxGaugeDisplay,
            'components'        => $computed,
            'non_ss'            => $nonSsComputed,
            'table_rows'        => $tableRows,
        ];
    }
}