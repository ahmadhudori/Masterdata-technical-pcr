<?php

declare(strict_types=1);

namespace App\Services\Tread;

/**
 * ============================================================================
 * SERVICE: RpmEngine
 * ============================================================================
 * Pemetaan Data Extruding RPM, Layout Standar (KTE1-3 & DTE1,2,4) vs DTE3,
 * perhitungan toleransi 3%, dan generator Barcode Code 128B (SVG).
 */
class RpmEngine
{
    public const MACHINES = ['KTE1', 'KTE2', 'KTE3', 'DTE1', 'DTE2', 'DTE3', 'DTE4'];

    public const TYPE_COMPOUND_OPTIONS = [
        '(CB) Carbon Black',
        '(S) Silica',
        '(HS) High Silica',
    ];

    /** Pola standar ISO/IEC 15417 Code 128 (simbol 0..106) */
    private const CODE128_PATTERNS = [
        '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
        '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
        '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
        '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
        '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
        '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
        '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
        '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
        '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
        '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
        '114131','311141','411131','211412','211214','211232','2331112',
    ];

    public static function normalizeMachine(string $machine, string $fallback = 'KTE2'): string
    {
        $clean = strtoupper(str_replace(' ', '', trim($machine)));
        return in_array($clean, self::MACHINES, true) ? $clean : $fallback;
    }

    public static function isDte3Layout(string $machine): bool
    {
        return self::normalizeMachine($machine) === 'DTE3';
    }

    public static function resolveLayoutType(string $machine): string
    {
        return self::isDte3Layout($machine) ? 'dte3' : 'standard';
    }

    public static function formatIndoDate(?int $timestamp = null): string
    {
        $ts = $timestamp ?? time();
        $months = [
            1 => 'Januari', 2 => 'Februari', 3 => 'Maret', 4 => 'April',
            5 => 'Mei', 6 => 'Juni', 7 => 'Juli', 8 => 'Agustus',
            9 => 'September', 10 => 'Oktober', 11 => 'November', 12 => 'Desember',
        ];
        $d = (int)date('j', $ts);
        $m = (int)date('n', $ts);
        $y = (int)date('Y', $ts);

        return "{$d} {$months[$m]} {$y}";
    }

    public static function fmtClean(float $val, int $maxDec = 2): string
    {
        return rtrim(rtrim(number_format($val, $maxDec, '.', ''), '0'), '.');
    }

    /** Ambil map compound by key (kompatibel baik rows_by_key maupun table_rows) */
    private static function rowsByKey(array $treadRes): array
    {
        if (!empty($treadRes['rows_by_key']) && is_array($treadRes['rows_by_key'])) {
            return $treadRes['rows_by_key'];
        }

        $map = [];
        foreach (($treadRes['table_rows'] ?? []) as $row) {
            $k = strtolower(trim((string)($row['key'] ?? '')));
            if ($k !== '') {
                $map[$k] = $row;
            }
        }

        return $map;
    }

    /** Ambil panjang tread (mm) dari lapisan aktif hasil TreadEngine::calculate() */
    public static function extractLength(array $treadRes): float
    {
        $rows = self::rowsByKey($treadRes);
        foreach (['cap', 'ut', 'base', 'wt', 'ant'] as $k) {
            if (!empty($rows[$k]['length']) && (float)$rows[$k]['length'] > 0) {
                return (float)$rows[$k]['length'];
            }
        }

        return 0.0;
    }

    /** Hitung toleransi 3% dalam gram, dibulatkan ke kelipatan 10 gr terdekat */
    public static function calcTol3PctGr(float $weightKg): int
    {
        if ($weightKg <= 0) {
            return 0;
        }

        return (int)(round(($weightKg * 1000.0 * 0.03) / 10.0) * 10);
    }

    /** Susun nilai default RPM dari hasil perhitungan TreadEngine */
    public static function getDefaultRpm(array $treadRes, string $machine = 'KTE2'): array
    {
        $meta       = $treadRes['meta'] ?? [];
        $rows       = self::rowsByKey($treadRes);
        $codeNo     = trim((string)($meta['code_no'] ?? ''));
        $antEnabled = !empty($treadRes['antenna_enabled']);
        $weightKg   = (float)($treadRes['total_weight_kg'] ?? 0.0);
        $weightTol  = self::calcTol3PctGr($weightKg);

        $compWt   = trim((string)($rows['wt']['compd'] ?? ''));
        $compCap  = trim((string)($rows['cap']['compd'] ?? ''));
        $compUt   = trim((string)($rows['ut']['compd'] ?? ''));
        $compBase = trim((string)($rows['base']['compd'] ?? ''));

        return [
            'machine'               => self::normalizeMachine($machine),
            'code_no_tread'         => $codeNo,
            'die_no_prefix'         => '(D)',
            'type_compound'         => $antEnabled ? '(S) Silica' : '(CB) Carbon Black',
            'marking_code_override' => '',

            // Dimensi / toleransi tambahan
            'crown_width_tol' => '3',
            'total_width_tol' => '3',
            'length_tol_std'  => '3',
            'length_tol_dte3' => '5',
            'weight_tol_gr'   => $weightTol > 0 ? (string)$weightTol : '80',

            // Input bersama (Camera & Running Scale)
            'camera1_val' => '',
            'camera1_tol' => '2',
            'camera2_val' => '',
            'camera2_tol' => '2',
            'rs1_val'     => '',
            'rs1_tol'     => '',
            'rs2_val'     => '',
            'rs2_tol'     => '',

            // Input khusus Layout Standar (KTE1-3 & DTE1,2,4)
            'unders_width_val' => '',
            'unders_width_tol' => '1,0',
            'unders_gauge_val' => '',
            'unders_gauge_tol' => '0.2',
            'set_counter_val'  => 'BARCODE',
            'set_counter_unit' => 'pcs',
            'std_rows' => [
                'conveyor' => ['label' => 'CONVEYOR SPEED', 'comp' => '-',      's1' => '',  's2' => '',  'tol' => '± 3.0', 'unit' => 'm/mnt'],
                'upper'    => ['label' => 'UPPER 120',      'comp' => $compWt,  's1' => '',  's2' => '',  'tol' => '± 2.0', 'unit' => 'rpm'],
                'middle1'  => ['label' => 'MIDDLE 200',     'comp' => $compCap, 's1' => '',  's2' => '',  'tol' => '± 0.5', 'unit' => 'rpm'],
                'middle2'  => ['label' => 'MIDDLE 200',     'comp' => ($compBase !== '' ? $compBase : 'OFF'), 's1' => ($compBase !== '' ? '' : 'OFF'), 's2' => ($compBase !== '' ? '' : 'OFF'), 'tol' => '± 0.5', 'unit' => 'rpm'],
                'lower'    => ['label' => 'LOWER 150',      'comp' => $compUt,  's1' => '',  's2' => '',  'tol' => '± 0.5', 'unit' => 'rpm'],
                'cal_ext'  => ['label' => 'CAL. EXT. 90',   'comp' => '-',      's1' => '-', 's2' => '-', 'tol' => '± 0.5', 'unit' => 'rpm'],
                'calender' => ['label' => 'CALENDER',       'comp' => '-',      's1' => '',  's2' => '-', 'tol' => '± 0.1', 'unit' => 'rpm'],
            ],

            // Input khusus Layout DTE 3
            'cement_shoulder_code' => 'CM1',
            'cement_shoulder_set'  => 'OFF',
            'cement_splice_code'   => 'CM 3',
            'cement_splice_set'    => 'ON',
            'dte3_comp' => [
                'upper'  => $compWt,
                'middle' => $compCap,
                'lower'  => $compUt,
            ],
            'dte3_speed' => [
                'upper'      => '',
                'middle'     => '',
                'lower'      => '',
                'line_speed' => '',
                'booking'    => 'Big Roll',
                'skiver'     => 'Big Roll',
            ],
            'dte3_tol' => [
                'upper'      => '± 0.5',
                'middle'     => '± 0.3',
                'lower'      => '± 0.3',
                'line_speed' => '± 2.0',
                'booking'    => '± 3',
                'skiver'     => '± 5',
            ],

            // Dokumen & Footer
            'remark'        => '',
            'spec_no'       => $codeNo !== '' ? ($codeNo . ' - 01 TM1') : '',
            'issued_date'   => self::formatIndoDate(),
            'approved_name' => '',
            'engineer_name' => '',
            'form_code'     => '',
        ];
    }

    /** Gabungkan dan normalisasi input RPM agar struktur selalu konsisten */
    public static function normalizeRpm(array $input, array $treadRes, string $defaultMachine = 'KTE2'): array
    {
        $machine = self::normalizeMachine((string)($input['machine'] ?? $defaultMachine), $defaultMachine);
        $def     = self::getDefaultRpm($treadRes, $machine);

        $out            = $def;
        $out['machine'] = $machine;

        $scalarKeys = [
            'code_no_tread', 'die_no_prefix', 'type_compound', 'marking_code_override',
            'crown_width_tol', 'total_width_tol', 'length_tol_std', 'length_tol_dte3', 'weight_tol_gr',
            'camera1_val', 'camera1_tol', 'camera2_val', 'camera2_tol',
            'rs1_val', 'rs1_tol', 'rs2_val', 'rs2_tol',
            'unders_width_val', 'unders_width_tol', 'unders_gauge_val', 'unders_gauge_tol',
            'set_counter_val', 'set_counter_unit',
            'cement_shoulder_code', 'cement_shoulder_set', 'cement_splice_code', 'cement_splice_set',
            'remark', 'spec_no', 'issued_date', 'approved_name', 'engineer_name', 'form_code',
        ];

        foreach ($scalarKeys as $k) {
            if (array_key_exists($k, $input)) {
                $out[$k] = trim((string)$input[$k]);
            }
        }

        if ($out['code_no_tread'] === '') {
            $out['code_no_tread'] = $def['code_no_tread'];
        }
        if ($out['issued_date'] === '') {
            $out['issued_date'] = $def['issued_date'];
        }

        // Normalisasi baris tabel Standar (KTE1-3 / DTE1,2,4)
        $inStd = is_array($input['std_rows'] ?? null) ? $input['std_rows'] : [];
        foreach ($def['std_rows'] as $rk => $rDef) {
            $rIn = is_array($inStd[$rk] ?? null) ? $inStd[$rk] : [];
            $out['std_rows'][$rk] = [
                'label' => trim((string)($rIn['label'] ?? $rDef['label'])) ?: $rDef['label'],
                'comp'  => trim((string)($rIn['comp']  ?? $rDef['comp'])),
                's1'    => trim((string)($rIn['s1']    ?? $rDef['s1'])),
                's2'    => trim((string)($rIn['s2']    ?? $rDef['s2'])),
                'tol'   => trim((string)($rIn['tol']   ?? $rDef['tol'])),
                'unit'  => trim((string)($rIn['unit']  ?? $rDef['unit'])),
            ];
        }

        // Normalisasi tabel DTE 3
        foreach (['dte3_comp', 'dte3_speed', 'dte3_tol'] as $groupKey) {
            $inGrp = is_array($input[$groupKey] ?? null) ? $input[$groupKey] : [];
            foreach ($def[$groupKey] as $gk => $gDef) {
                $out[$groupKey][$gk] = array_key_exists($gk, $inGrp) ? trim((string)$inGrp[$gk]) : $gDef;
            }
        }

        return $out;
    }

    /** Siapkan paket data terpadu untuk komponen cetak ExtrudingSpecSheet.jsx */
    public static function buildPrintViewModel(array $specState, array $treadRes, array $rpm): array
    {
        $isDte3     = self::isDte3Layout($rpm['machine']);
        $dieNoRaw   = trim((string)($treadRes['meta']['die_no'] ?? $specState['meta']['die_no'] ?? ''));
        $prefix     = trim((string)($rpm['die_no_prefix'] ?? ''));
        $dieNoPrint = ($prefix !== '' && $dieNoRaw !== '' && stripos($dieNoRaw, $prefix) !== 0)
            ? ($prefix . $dieNoRaw)
            : $dieNoRaw;

        $crownWidth = (float)($treadRes['crown_width'] ?? 0);
        $totalWidth = (float)($treadRes['total_width'] ?? 0);
        $lengthMm   = self::extractLength($treadRes);
        $weightKg   = (float)($treadRes['total_weight_kg'] ?? 0);
        $preformer  = !empty($treadRes['antenna_enabled']) ? 'ANTENNA' : 'NON ANTENNA';

        // Override teks besar marking bila diisi di form RPM (atau fallback ke code_no_tread)
        $treadResForMarking = $treadRes;
        if (!empty($rpm['marking_code_override'])) {
            $treadResForMarking['marking']['big_code'] = $rpm['marking_code_override'];
        } elseif (empty($treadResForMarking['marking']['big_code']) && $rpm['code_no_tread'] !== '') {
            $treadResForMarking['marking']['big_code'] = $rpm['code_no_tread'];
        }

        return [
            'layout'          => $isDte3 ? 'dte3' : 'standard',
            'machine'         => $rpm['machine'],
            'code_no_tread'   => $rpm['code_no_tread'],
            'die_no_raw'      => $dieNoRaw,
            'die_no_print'    => $dieNoPrint,
            'preformer'       => $preformer,
            'crown_width'     => $crownWidth,
            'crown_width_str' => self::fmtClean($crownWidth),
            'total_width'     => $totalWidth,
            'total_width_str' => self::fmtClean($totalWidth),
            'length_mm'       => $lengthMm,
            'length_str'      => self::fmtClean($lengthMm, 0),
            'weight_kg'       => $weightKg,
            'weight_str'      => number_format($weightKg, 2, '.', ''),
            'total_area_str'  => number_format((float)($treadRes['total_area_cm2'] ?? 0), 3, '.', ''),
            'barcode_svg'     => self::renderBarcodeSvg($rpm['code_no_tread']),
            'profile_svg'     => TreadSvgRenderer::renderSpecSheet($treadRes),
            'marking_svg'     => TreadSvgRenderer::renderMarkingBlock($treadResForMarking, true),
        ];
    }

    /** Render Barcode Code 128B sebagai SVG murni */
    public static function renderBarcodeSvg(string $text): string
    {
        $clean = preg_replace('/[^\x20-\x7E]/', '', trim($text)) ?? '';
        if ($clean === '') {
            return '';
        }

        $codes    = [104]; // Start Code B
        $checksum = 104;
        $len      = strlen($clean);

        for ($i = 0; $i < $len; $i++) {
            $val      = ord($clean[$i]) - 32;
            $codes[]  = $val;
            $checksum += $val * ($i + 1);
        }
        $codes[] = $checksum % 103;
        $codes[] = 106; // Stop Code

        $quietZone = 6;
        $x         = $quietZone;
        $bars      = [];

        foreach ($codes as $codeVal) {
            $pattern = self::CODE128_PATTERNS[$codeVal] ?? '';
            $pLen    = strlen($pattern);
            for ($j = 0; $j < $pLen; $j++) {
                $w = (int)$pattern[$j];
                if ($j % 2 === 0) {
                    $bars[] = "<rect x='{$x}' y='0' width='{$w}' height='28' fill='#111'/>";
                }
                $x += $w;
            }
        }

        $totalW = $x + $quietZone;

        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' . $totalW . ' 28" preserveAspectRatio="none" class="barcode-svg">'
            . implode('', $bars)
            . '</svg>';
    }
}