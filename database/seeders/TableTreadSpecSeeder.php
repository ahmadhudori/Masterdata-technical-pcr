<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Compound;
use App\Services\Tread\TreadEngine;
use App\Services\Tread\TreadRepository;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * ============================================================================
 * SEEDER: TableTreadSpecSeeder
 * ============================================================================
 * Mengisi 30 data dummy spesifikasi Die Tread yang realistis ke tabel
 * table_tread_spec & table_tread_spec_compd sesuai aturan revisi awal (-0).
 *
 * Jalankan:
 *   php artisan db:seed --class=TableTreadSpecSeeder
 */
class TableTreadSpecSeeder extends Seeder
{
    /** Fallback SPGR bila kode compound belum tersedia di tabel TMCOMPD */
    private const FALLBACK_SPGR = [
        '26A16E' => 1.195,
        '26A39'  => 1.175,
        'Z003'   => 1.188,
        'Z015E'  => 1.165,
        'Z050'   => 1.115,
        'Z066'   => 1.206,
        'Z072'   => 1.182,
        'Z088'   => 1.190,
        'Z140'   => 1.098,
        'Z140E'  => 1.105,
        'Z147'   => 1.142,
        'Z148'   => 1.135,
        'Z149E'  => 1.138,
        'Z150'   => 1.137,
        'Z155'   => 1.128,
        'Z163'   => 1.158,
        'DZ140'  => 1.102,
        'DZ148'  => 1.134,
        'DZ168'  => 1.156,
        'DZ179'  => 1.164,
        'Z205'   => 1.148,
        'Z218'   => 1.152,
    ];

    public function run(): void
    {
        $repo    = app(TreadRepository::class);
        $spgrMap = $this->loadSpgrMap();
        $specs   = $this->buildDummySpecs($spgrMap);

        $inserted = 0;
        $skipped  = 0;
        $failed   = 0;

        foreach ($specs as $spec) {
            $dieNo  = strtoupper(trim($spec['meta']['die_no']));
            $codeNo = strtoupper(trim($spec['meta']['code_no']));

            $exists = DB::table('table_tread_spec')
                ->where('die_no', $dieNo)
                ->where('code_no', $codeNo)
                ->exists();

            if ($exists) {
                $skipped++;
                continue;
            }

            $calc = TreadEngine::calculate($spec);
            if (!empty($calc['errors'])) {
                $failed++;
                $this->command?->warn("Lewati {$dieNo} ({$codeNo}): " . implode(' | ', $calc['errors']));
                continue;
            }

            try {
                $outcome = $repo->saveSpec($spec, $calc, true, true);
                if (!empty($outcome['saved'])) {
                    $inserted++;
                } else {
                    $failed++;
                    $this->command?->warn("Butuh konfirmasi {$dieNo} ({$codeNo}): " . ($outcome['message'] ?? 'Unknown'));
                }
            } catch (\Throwable $e) {
                $failed++;
                $this->command?->warn("Gagal simpan {$dieNo} ({$codeNo}): " . $e->getMessage());
            }
        }

        $this->command?->info(
            "TableTreadSpecSeeder selesai — Masuk: {$inserted}, Sudah Ada (dilewati): {$skipped}, Gagal: {$failed}."
        );
    }

    /** Mengambil map SPGR aktif dari TMCOMPD agar GRAV. sinkron dengan Master Compound */
    private function loadSpgrMap(): array
    {
        $map = self::FALLBACK_SPGR;

        try {
            $rows = Compound::query()
                ->select(['code_compd', 'spgr'])
                ->where('is_active', 1)
                ->get();

            foreach ($rows as $r) {
                $code = strtoupper(trim((string)$r->code_compd));
                if ($code !== '' && (float)$r->spgr > 0) {
                    $map[$code] = round((float)$r->spgr, 3);
                }
            }
        } catch (\Throwable) {
            // Gunakan fallback bila tabel TMCOMPD belum diisi
        }

        return $map;
    }

    /** Helper menyusun array cap_gas sesuai jumlah segmen (Simetris / Asimetris) */
    private function buildCapGas(string $treadType, array $crownCapGas, int $crownStop, float $tipGa): array
    {
        if ($crownStop <= 0) {
            return $crownCapGas;
        }

        $midZeros = array_fill(0, max(0, $crownStop - 1), 0.0);

        if ($treadType === 'asymmetric') {
            return array_merge([$tipGa], $midZeros, $crownCapGas, $midZeros, [$tipGa]);
        }

        return array_merge($crownCapGas, $midZeros, [$tipGa]);
    }

    /** Helper menyusun 1 payload lengkap Tread siap dihitung oleh TreadEngine */
    private function makeSpec(array $cfg, array $spgrMap): array
    {
        $treadType = ($cfg['tread_type'] ?? 'symmetric') === 'asymmetric' ? 'asymmetric' : 'symmetric';
        $wtEn      = (int)($cfg['wt_enabled'] ?? 1);
        $cs        = $wtEn ? (int)($cfg['crown_stop'] ?? 2) : 0;
        $tipGa     = $wtEn ? (float)($cfg['wt_tip_ga'] ?? 0.5) : 0.0;
        $codeNo    = strtoupper((string)$cfg['code_no']);
        $length    = (float)($cfg['length'] ?? 2100);
        $compCodes = $cfg['compds'] ?? [];

        $resolveComp = static function (string $key) use ($compCodes, $codeNo, $length, $spgrMap): array {
            $code = strtoupper(trim((string)($compCodes[$key] ?? '')));
            $grav = $code !== '' ? (float)($spgrMap[$code] ?? 1.150) : 0.0;

            return [
                'code_no' => $codeNo,
                'compd'   => $code,
                'length'  => $length,
                'no'      => 1,
                'grav'    => $grav,
            ];
        };

        $mkSlots = $cfg['marking_slots'] ?? [[28, 'MERAH'], [8, 'ORANGE'], [0, 'HIJAU']];
        $grSlots = $cfg['groove_slots'] ?? [16, 28];

        return [
            'tread_type'   => $treadType,
            'meta'         => [
                'die_no'       => strtoupper((string)$cfg['die_no']),
                'code_no'      => $codeNo,
                'cap_extruder' => (string)($cfg['cap_extruder'] ?? '200'),
            ],
            'ut_enabled'   => (int)($cfg['ut_enabled'] ?? 1),
            'ut_ga'        => (float)($cfg['ut_ga'] ?? 1.0),
            'base_enabled' => (int)($cfg['base_enabled'] ?? 0),
            'base_ga'      => (float)($cfg['base_ga'] ?? 0.0),
            'wt_enabled'   => $wtEn,
            'crown_stop'   => $cs,
            'wing_same'    => (int)($cfg['wing_same'] ?? 1),
            'wt_bottom_r'  => $wtEn ? (float)($cfg['wt_bottom_r'] ?? 8.0) : 0.0,
            'wt_bottom_l'  => $wtEn ? (float)($cfg['wt_bottom_l'] ?? ($cfg['wt_bottom_r'] ?? 8.0)) : 0.0,
            'wt_tip_ga'    => $tipGa,
            'segments'     => array_values($cfg['segments']),
            'cap_gas'      => $this->buildCapGas($treadType, $cfg['crown_cap_gas'], $cs, $tipGa),
            'antenna'      => [
                'enabled'   => (int)($cfg['ant_enabled'] ?? 0),
                'mode'      => (string)($cfg['ant_mode'] ?? 'merge_ut'),
                'offset_cl' => (float)($cfg['ant_offset'] ?? 0.0),
                'width'     => (float)($cfg['ant_width'] ?? 0.0),
            ],
            'marking'      => [
                'enabled' => (int)($cfg['marking_enabled'] ?? 1),
                'side'    => (string)($cfg['marking_side'] ?? 'right'),
                'slots'   => [
                    ['distance' => (float)($mkSlots[0][0] ?? 0), 'color' => (string)($mkSlots[0][1] ?? 'MERAH')],
                    ['distance' => (float)($mkSlots[1][0] ?? 0), 'color' => (string)($mkSlots[1][1] ?? 'ORANGE')],
                    ['distance' => (float)($mkSlots[2][0] ?? 0), 'color' => (string)($mkSlots[2][1] ?? 'HIJAU')],
                ],
                'groove'  => [
                    'enabled' => (int)($cfg['groove_enabled'] ?? 1),
                    'width'   => (float)($cfg['groove_width'] ?? 6.0),
                    'slots'   => [
                        ['distance' => (float)($grSlots[0] ?? 0)],
                        ['distance' => (float)($grSlots[1] ?? 0)],
                    ],
                ],
            ],
            'compounds'    => [
                'ant'  => $resolveComp('ant'),
                'base' => $resolveComp('base'),
                'cap'  => $resolveComp('cap'),
                'ut'   => $resolveComp('ut'),
                'wt'   => $resolveComp('wt'),
            ],
        ];
    }

    /** Daftar 30 spesifikasi Tread realistis (berurutan -0 -> -1 untuk seri revisi & multi CODE NO.) */
    private function buildDummySpecs(array $spgrMap): array
    {
        $segTas471 = [8, 10, 10, 10, 12, 10, 10, 8, 18, 12, 18, 18, 12, 18, 8, 10, 10, 12, 10, 10, 10, 8];
        $gaTas471  = [8.5, 8.5, 8.3, 7.0, 6.3, 5.7, 5.7, 6.0, 6.0, 6.5, 6.0, 6.0, 5.7, 5.7, 6.3, 7.0, 8.3, 8.5, 8.5];

        $segTxe055 = [6, 13, 13, 14, 15, 23, 19, 19, 23, 15, 14, 13, 13, 6];
        $gaTxe055  = [2.2, 5.3, 5.3, 3.9, 3.4, 3.4, 3.4, 3.9, 5.3, 5.3, 2.2];

        $segTb892  = [13, 10, 10, 8, 8, 9, 12, 7, 11, 8];
        $gaTb892   = [5.8, 5.8, 5.5, 5.5, 4.5, 6.0, 6.9, 6.9, 6.0];

        $rawList = [
            // --- 1-3: SERI TTA3328 (-0 -> -1 + MULTI CODE NO. TXE055 & TXE056) ---
            [
                // 1. Revisi awal TTA3328-0 (UT 1.8 mm)
                'die_no' => 'TTA3328-0', 'code_no' => 'TXE055', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.8, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 6.0, 'wt_tip_ga' => 0.5, 'length' => 1905,
                'ant_enabled' => 1, 'ant_mode' => 'merge_ut', 'ant_offset' => 5.0, 'ant_width' => 2.0,
                'segments' => $segTxe055, 'crown_cap_gas' => $gaTxe055,
                'compds' => ['cap' => '26A16E', 'ut' => 'Z149E', 'wt' => 'Z140E'],
                'marking_side' => 'right', 'groove_width' => 6, 'groove_slots' => [18, 26],
                'marking_slots' => [[30, 'MERAH'], [7, 'PUTIH'], [0, 'HIJAU']],
            ],
            [
                // 2. Revisi naik TTA3328-1 (GitiSport S2 TXE055 — UT 2.1 mm)
                'die_no' => 'TTA3328-1', 'code_no' => 'TXE055', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 2.1, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 6.0, 'wt_tip_ga' => 0.5, 'length' => 1905,
                'ant_enabled' => 1, 'ant_mode' => 'merge_ut', 'ant_offset' => 5.0, 'ant_width' => 2.0,
                'segments' => $segTxe055, 'crown_cap_gas' => $gaTxe055,
                'compds' => ['cap' => '26A16E', 'ut' => 'Z149E', 'wt' => 'Z140E'],
                'marking_side' => 'right', 'groove_width' => 6, 'groove_slots' => [18, 26],
                'marking_slots' => [[30, 'MERAH'], [7, 'PUTIH'], [0, 'HIJAU']],
            ],
            [
                // 3. Multi CODE NO. pada TTA3328-1 (TXE056, kontur & COMP'D identik)
                'die_no' => 'TTA3328-1', 'code_no' => 'TXE056', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 2.1, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 6.0, 'wt_tip_ga' => 0.5, 'length' => 1955,
                'ant_enabled' => 1, 'ant_mode' => 'merge_ut', 'ant_offset' => 5.0, 'ant_width' => 2.0,
                'segments' => $segTxe055, 'crown_cap_gas' => $gaTxe055,
                'compds' => ['cap' => '26A16E', 'ut' => 'Z149E', 'wt' => 'Z140E'],
                'marking_side' => 'right', 'groove_width' => 6, 'groove_slots' => [18, 26],
                'marking_slots' => [[29, 'HIJAU'], [8, 'MERAH'], [0, 'PUTIH']],
            ],

            // --- 4-6: SERI TTA3194 (-0 -> -1 + MULTI CODE NO. TAS471 & TAS472) ---
            [
                // 4. Revisi awal TTA3194-0 (GA lebih tipis 0.3 mm)
                'die_no' => 'TTA3194-0', 'code_no' => 'TAS471', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.0, 'wt_tip_ga' => 0.5, 'length' => 2230,
                'ant_enabled' => 1, 'ant_mode' => 'merge_ut', 'ant_offset' => 5.0, 'ant_width' => 2.0,
                'segments' => $segTas471,
                'crown_cap_gas' => [8.2, 8.2, 8.0, 6.8, 6.0, 5.4, 5.4, 5.7, 5.7, 6.2, 5.7, 5.7, 5.4, 5.4, 6.0, 6.8, 8.0, 8.2, 8.2],
                'compds' => ['cap' => 'Z066', 'ut' => 'Z150', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 5, 'groove_slots' => [24, 24],
                'marking_slots' => [[33, 'ORANGE'], [7, 'ORANGE'], [0, 'HIJAU']],
            ],
            [
                // 5. Revisi naik TTA3194-1 (Confidence All Season TAS471)
                'die_no' => 'TTA3194-1', 'code_no' => 'TAS471', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.0, 'wt_tip_ga' => 0.5, 'length' => 2230,
                'ant_enabled' => 1, 'ant_mode' => 'merge_ut', 'ant_offset' => 5.0, 'ant_width' => 2.0,
                'segments' => $segTas471, 'crown_cap_gas' => $gaTas471,
                'compds' => ['cap' => 'Z066', 'ut' => 'Z150', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 5, 'groove_slots' => [24, 24],
                'marking_slots' => [[33, 'ORANGE'], [7, 'ORANGE'], [0, 'HIJAU']],
            ],
            [
                // 6. Multi CODE NO. pada TTA3194-1 (TAS472, kontur & COMP'D identik)
                'die_no' => 'TTA3194-1', 'code_no' => 'TAS472', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.0, 'wt_tip_ga' => 0.5, 'length' => 2285,
                'ant_enabled' => 1, 'ant_mode' => 'merge_ut', 'ant_offset' => 5.0, 'ant_width' => 2.0,
                'segments' => $segTas471, 'crown_cap_gas' => $gaTas471,
                'compds' => ['cap' => 'Z066', 'ut' => 'Z150', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 5, 'groove_slots' => [24, 24],
                'marking_slots' => [[32, 'BIRU'], [8, 'KUNING'], [0, 'HIJAU']],
            ],

            // --- 7-8: SERI TTA2118 (-0 -> -1, Dextero DAT1 TAA118AC) ---
            [
                // 7. Revisi awal TTA2118-0
                'die_no' => 'TTA2118-0', 'code_no' => 'TAA118AC', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 12.0, 'wt_tip_ga' => 0.5, 'length' => 2220,
                'segments' => [8, 10, 10, 15, 12, 12, 8, 12, 7, 10, 13],
                'crown_cap_gas' => [8.0, 8.0, 7.9, 7.7, 7.7, 6.4, 8.0, 10.2, 10.2, 10.2],
                'compds' => ['cap' => 'Z163', 'ut' => 'Z148', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 7, 'groove_slots' => [22, 26],
                'marking_slots' => [[35, 'KUNING'], [6, 'HIJAU'], [0, 'MERAH']],
            ],
            [
                // 8. Revisi naik TTA2118-1
                'die_no' => 'TTA2118-1', 'code_no' => 'TAA118AC', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 0.8, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 13.0, 'wt_tip_ga' => 0.5, 'length' => 2220,
                'segments' => [8, 10, 10, 15, 12, 12, 8, 12, 7, 10, 13],
                'crown_cap_gas' => [8.2, 8.2, 8.1, 7.9, 7.9, 6.6, 8.2, 10.5, 10.5, 10.5],
                'compds' => ['cap' => 'Z163', 'ut' => 'Z148', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 7, 'groove_slots' => [22, 26],
                'marking_slots' => [[35, 'KUNING'], [6, 'HIJAU'], [0, 'MERAH']],
            ],

            // --- 9-10: SERI DTT3234-0 (MULTI CODE NO. TB892 & TB893) ---
            [
                // 9. TB892 — Simetris 3 Compd Non-Antena
                'die_no' => 'DTT3234-0', 'code_no' => 'TB892', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.0, 'wt_tip_ga' => 0.5, 'length' => 1975,
                'segments' => $segTb892, 'crown_cap_gas' => $gaTb892,
                'compds' => ['cap' => 'DZ168', 'ut' => 'DZ148', 'wt' => 'DZ140'],
                'marking_side' => 'right', 'groove_width' => 6, 'groove_slots' => [18, 24],
                'marking_slots' => [[28, 'HIJAU'], [8, 'PUTIH'], [0, 'MERAH']],
            ],
            [
                // 10. TB893 — Multi CODE NO. pada DTT3234-0
                'die_no' => 'DTT3234-0', 'code_no' => 'TB893', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.0, 'wt_tip_ga' => 0.5, 'length' => 2020,
                'segments' => $segTb892, 'crown_cap_gas' => $gaTb892,
                'compds' => ['cap' => 'DZ168', 'ut' => 'DZ148', 'wt' => 'DZ140'],
                'marking_side' => 'left', 'groove_width' => 6, 'groove_slots' => [18, 24],
                'marking_slots' => [[28, 'MERAH'], [7, 'BIRU'], [0, 'HIJAU']],
            ],

            // --- 11-14: PROFIL ACUAN SPEC PABRIK LAINNYA (REVISI AWAL -0) ---
            [
                // 11. GitiControl P10 (TXS429AQ) — Asimetris 4 Compd (+Antena Terpisah)
                'die_no' => 'TTA3429-0', 'code_no' => 'TXS429AQ', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 2.0, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 5.0, 'wt_tip_ga' => 0.5, 'length' => 2295,
                'ant_enabled' => 1, 'ant_mode' => 'standalone', 'ant_offset' => 5.0, 'ant_width' => 2.0,
                'segments' => [5, 3, 10, 10, 10, 19, 23, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 23, 19, 10, 10, 10, 3, 5],
                'crown_cap_gas' => [1.0, 4.8, 6.3, 7.7, 7.7, 5.4, 5.0, 5.0, 5.0, 5.0, 5.0, 5.0, 5.0, 5.0, 5.0, 5.4, 7.7, 7.7, 6.3, 4.8, 1.0],
                'compds' => ['ant' => '26A39', 'cap' => 'Z003', 'ut' => 'Z147', 'wt' => 'Z050'],
                'marking_side' => 'right', 'groove_width' => 8, 'groove_slots' => [20, 30],
                'marking_slots' => [[34, 'ORANGE'], [8, 'BIRU'], [0, 'HIJAU']],
            ],
            [
                // 12. GitiVan HD1 (TBE61D) — Asimetris 3 Compd + Antena offset +15
                'die_no' => 'TTA3610-0', 'code_no' => 'TBE61D', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.5, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 11.0, 'wt_tip_ga' => 0.5, 'length' => 2120,
                'ant_enabled' => 1, 'ant_mode' => 'merge_ut', 'ant_offset' => 15.0, 'ant_width' => 2.0,
                'segments' => [11, 8, 8, 10, 10, 10, 10, 18, 20, 20, 18, 10, 10, 10, 10, 8, 8, 11],
                'crown_cap_gas' => [5.5, 6.2, 6.8, 7.8, 7.8, 6.0, 6.0, 6.0, 6.0, 6.0, 7.8, 7.8, 6.8, 6.2, 5.5],
                'compds' => ['cap' => 'Z015E', 'ut' => 'Z149E', 'wt' => 'Z140E'],
                'marking_side' => 'right', 'groove_width' => 6, 'groove_slots' => [19, 25],
                'marking_slots' => [[31, 'MERAH'], [7, 'KUNING'], [0, 'HIJAU']],
            ],
            [
                // 13. Profil 5 Compd (UT 1.0 + Base 2.0 + Antena Terpisah W 3, offset +5)
                'die_no' => 'TTA5010-0', 'code_no' => 'TCX501', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 1, 'base_ga' => 2.0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 7.0, 'wt_tip_ga' => 0.5, 'length' => 2180,
                'ant_enabled' => 1, 'ant_mode' => 'standalone', 'ant_offset' => 5.0, 'ant_width' => 3.0,
                'segments' => [50, 20, 21, 13, 9, 7],
                'crown_cap_gas' => [3.4, 3.4, 5.5, 5.5, 4.0],
                'compds' => ['ant' => '26A39', 'base' => 'Z155', 'cap' => 'Z066', 'ut' => 'Z150', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 7, 'groove_slots' => [20, 28],
                'marking_slots' => [[32, 'BIRU'], [7, 'MERAH'], [7, 'PUTIH']],
            ],
            [
                // 14. TB367 — Simetris 3 Compd Non-Antena
                'die_no' => 'D2TK11-0', 'code_no' => 'TB367', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.5, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.0, 'wt_tip_ga' => 0.5, 'length' => 1970,
                'segments' => [20, 20, 15, 15, 10, 8, 10, 8],
                'crown_cap_gas' => [8.4, 9.5, 7.9, 10.1, 10.4, 10.2, 7.5],
                'compds' => ['cap' => 'DZ179', 'ut' => 'DZ148', 'wt' => 'DZ140'],
                'marking_side' => 'right', 'groove_width' => 7, 'groove_slots' => [20, 24],
                'marking_slots' => [[30, 'MERAH'], [7, 'HIJAU'], [0, 'KUNING']],
            ],

            // --- 15-19: SIMETRIS 3 COMPD (UKURAN PCR COMPACT - SUV, Ø150 & Ø200) ---
            [
                // 15. PCR Compact 175/65 R14 — Extruder Ø 150
                'die_no' => 'TTA1401-0', 'code_no' => 'TPA141', 'tread_type' => 'symmetric', 'cap_extruder' => '150',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 7.0, 'wt_tip_ga' => 0.5, 'length' => 1760,
                'segments' => [14, 14, 14, 12, 12, 9, 8],
                'crown_cap_gas' => [6.2, 6.2, 6.0, 6.8, 7.0, 6.6],
                'compds' => ['cap' => 'Z163', 'ut' => 'Z148', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 5, 'groove_slots' => [16, 22],
                'marking_slots' => [[27, 'MERAH'], [0, 'ORANGE'], [0, 'HIJAU']],
            ],
            [
                // 16. PCR Sedan 185/65 R15 — Extruder Ø 150, Marking Kiri CL
                'die_no' => 'TTA1508-0', 'code_no' => 'TPA158', 'tread_type' => 'symmetric', 'cap_extruder' => '150',
                'ut_enabled' => 1, 'ut_ga' => 1.2, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 7.5, 'wt_tip_ga' => 0.5, 'length' => 1890,
                'segments' => [15, 15, 14, 14, 12, 10, 9],
                'crown_cap_gas' => [6.5, 6.6, 6.3, 7.1, 7.4, 7.0],
                'compds' => ['cap' => 'DZ168', 'ut' => 'DZ148', 'wt' => 'DZ140'],
                'marking_side' => 'left', 'groove_width' => 6, 'groove_slots' => [17, 23],
                'marking_slots' => [[29, 'BIRU'], [7, 'PUTIH'], [0, 'HIJAU']],
            ],
            [
                // 17. PCR MPV 195/65 R15 — Simetris 3 Compd
                'die_no' => 'TTA1522-0', 'code_no' => 'TPB195', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.5, 'wt_tip_ga' => 0.5, 'length' => 1965,
                'segments' => [16, 16, 15, 15, 14, 10, 9],
                'crown_cap_gas' => [7.0, 7.0, 6.8, 7.5, 7.8, 7.4],
                'compds' => ['cap' => 'Z072', 'ut' => 'Z148', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 6, 'groove_slots' => [18, 24],
                'marking_slots' => [[30, 'HIJAU'], [6, 'KUNING'], [6, 'MERAH']],
            ],
            [
                // 18. PCR SUV 225/65 R17 — Simetris 3 Compd Lebar 224 mm
                'die_no' => 'TTA1730-0', 'code_no' => 'TSV225', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.4, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 10.0, 'wt_tip_ga' => 0.5, 'length' => 2240,
                'segments' => [18, 18, 16, 16, 14, 10, 10, 10],
                'crown_cap_gas' => [8.0, 8.1, 7.8, 8.6, 9.2, 9.4, 8.8],
                'compds' => ['cap' => 'Z088', 'ut' => 'Z150', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 7, 'groove_slots' => [20, 27],
                'marking_slots' => [[34, 'ORANGE'], [8, 'PUTIH'], [0, 'HIJAU']],
            ],
            [
                // 19. LTR Cargo 215/75 R16C — Simetris 3 Compd GA Tebal
                'die_no' => 'TTA1690-0', 'code_no' => 'TLT215', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.6, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 11.5, 'wt_tip_ga' => 0.5, 'length' => 2265,
                'segments' => [16, 16, 15, 15, 14, 12, 11, 12],
                'crown_cap_gas' => [9.4, 9.5, 9.2, 10.0, 10.6, 10.8, 10.2],
                'compds' => ['cap' => 'DZ179', 'ut' => 'DZ148', 'wt' => 'DZ140'],
                'marking_side' => 'right', 'groove_width' => 8, 'groove_slots' => [22, 28],
                'marking_slots' => [[36, 'MERAH'], [7, 'BIRU'], [0, 'KUNING']],
            ],

            // --- 20-22: 4 COMPD (+BASE TREAD, NON-ANTENA) ---
            [
                // 20. Simetris 4 Compd (+Base 1.5 mm, UT 1.0 mm)
                'die_no' => 'TTB2010-0', 'code_no' => 'TBS205', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 1, 'base_ga' => 1.5, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.0, 'wt_tip_ga' => 0.5, 'length' => 2010,
                'segments' => [18, 18, 16, 14, 14, 10, 9, 8],
                'crown_cap_gas' => [5.6, 5.8, 5.4, 6.2, 6.6, 6.8, 6.0],
                'compds' => ['base' => 'Z155', 'cap' => 'Z066', 'ut' => 'Z150', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 6, 'groove_slots' => [19, 25],
                'marking_slots' => [[31, 'UNGU'], [7, 'KUNING'], [0, 'MERAH']],
            ],
            [
                // 21. Simetris 4 Compd (+Base 2.0 mm, SUV 235/60 R18)
                'die_no' => 'TTB2318-0', 'code_no' => 'TBS235', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.2, 'base_enabled' => 1, 'base_ga' => 2.0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 9.5, 'wt_tip_ga' => 0.5, 'length' => 2290,
                'segments' => [20, 20, 18, 16, 16, 12, 10, 10],
                'crown_cap_gas' => [5.8, 6.0, 5.7, 6.5, 7.0, 7.2, 6.5],
                'compds' => ['base' => 'Z205', 'cap' => 'Z088', 'ut' => 'Z147', 'wt' => 'Z140'],
                'marking_side' => 'left', 'groove_width' => 7, 'groove_slots' => [21, 27],
                'marking_slots' => [[35, 'HIJAU'], [7, 'ORANGE'], [0, 'PUTIH']],
            ],
            [
                // 22. Asimetris 4 Compd (+Base 1.5 mm, Non-Antena)
                'die_no' => 'TTB2450-0', 'code_no' => 'TBA245', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 1, 'base_ga' => 1.5, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.5, 'wt_tip_ga' => 0.5, 'length' => 2160,
                'segments' => [9, 9, 14, 16, 20, 22, 22, 22, 20, 16, 14, 9, 9],
                'crown_cap_gas' => [5.4, 6.6, 6.8, 6.0, 5.6, 5.8, 6.2, 6.9, 6.7, 5.5],
                'compds' => ['base' => 'Z218', 'cap' => 'Z072', 'ut' => 'Z150', 'wt' => 'Z140E'],
                'marking_side' => 'right', 'groove_width' => 6, 'groove_slots' => [18, 25],
                'marking_slots' => [[30, 'PINK'], [7, 'BIRU'], [0, 'HIJAU']],
            ],

            // --- 23-25: 4 COMPD (+ANTENA TERPISAH, OFFSET + / - / 0) ---
            [
                // 23. Simetris + Antena Terpisah tepat di CL (offset = 0)
                'die_no' => 'TTC4010-0', 'code_no' => 'TAN401', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.2, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 7.5, 'wt_tip_ga' => 0.5, 'length' => 2050,
                'ant_enabled' => 1, 'ant_mode' => 'standalone', 'ant_offset' => 0.0, 'ant_width' => 2.5,
                'segments' => [16, 16, 16, 15, 14, 12, 9, 8],
                'crown_cap_gas' => [6.4, 6.5, 6.2, 7.0, 7.6, 7.6, 6.8],
                'compds' => ['ant' => '26A39', 'cap' => 'Z003', 'ut' => 'Z147', 'wt' => 'Z050'],
                'marking_side' => 'right', 'groove_width' => 6, 'groove_slots' => [18, 26],
                'marking_slots' => [[31, 'MERAH'], [7, 'HIJAU'], [0, 'KUNING']],
            ],
            [
                // 24. Asimetris + Antena Terpisah offset Kiri CL (-8 mm)
                'die_no' => 'TTC4125-0', 'code_no' => 'TAN412', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.5, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.0, 'wt_tip_ga' => 0.5, 'length' => 2190,
                'ant_enabled' => 1, 'ant_mode' => 'standalone', 'ant_offset' => -8.0, 'ant_width' => 2.0,
                'segments' => [8, 9, 12, 15, 18, 20, 22, 22, 20, 18, 15, 12, 9, 8],
                'crown_cap_gas' => [5.8, 7.2, 7.6, 6.4, 6.0, 6.1, 6.0, 6.5, 7.5, 7.1, 5.6],
                'compds' => ['ant' => '26A39', 'cap' => 'Z066', 'ut' => 'Z150', 'wt' => 'Z140'],
                'marking_side' => 'left', 'groove_width' => 6, 'groove_slots' => [20, 26],
                'marking_slots' => [[33, 'ORANGE'], [7, 'HITAM'], [0, 'PUTIH']],
            ],
            [
                // 25. Asimetris 4 Compd (+Antena Terpisah), Extruder Ø 150
                'die_no' => 'TTC4150-0', 'code_no' => 'TAN150', 'tread_type' => 'asymmetric', 'cap_extruder' => '150',
                'ut_enabled' => 1, 'ut_ga' => 1.3, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 6.5, 'wt_tip_ga' => 0.5, 'length' => 1935,
                'ant_enabled' => 1, 'ant_mode' => 'standalone', 'ant_offset' => 6.0, 'ant_width' => 2.0,
                'segments' => [7, 8, 12, 14, 18, 20, 20, 18, 14, 12, 8, 7],
                'crown_cap_gas' => [5.0, 6.4, 6.6, 5.8, 5.6, 5.8, 6.5, 6.3, 4.9],
                'compds' => ['ant' => '26A39', 'cap' => '26A16E', 'ut' => 'Z149E', 'wt' => 'Z140E'],
                'marking_side' => 'right', 'groove_width' => 5, 'groove_slots' => [17, 23],
                'marking_slots' => [[28, 'COKLAT'], [7, 'KUNING'], [0, 'MERAH']],
            ],

            // --- 26-27: 5 COMPD (ASIMETRIS & SPLIT WING TIP KIRI != KANAN) ---
            [
                // 26. Asimetris 5 Compd UHP 255/45 R19 (UT + Base + WT + Antena Terpisah)
                'die_no' => 'TTE5255-0', 'code_no' => 'TUH255', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.2, 'base_enabled' => 1, 'base_ga' => 1.8, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 7.0, 'wt_tip_ga' => 0.5, 'length' => 2270,
                'ant_enabled' => 1, 'ant_mode' => 'standalone', 'ant_offset' => 6.0, 'ant_width' => 2.5,
                'segments' => [8, 9, 14, 16, 20, 22, 24, 24, 24, 22, 20, 16, 14, 9, 8],
                'crown_cap_gas' => [4.5, 6.0, 6.4, 5.4, 5.0, 5.1, 5.0, 5.2, 5.5, 6.5, 6.1, 4.6],
                'compds' => ['ant' => '26A39', 'base' => 'Z155', 'cap' => 'Z003', 'ut' => 'Z147', 'wt' => 'Z050'],
                'marking_side' => 'right', 'groove_width' => 7, 'groove_slots' => [20, 28],
                'marking_slots' => [[34, 'MERAH'], [7, 'BIRU'], [7, 'HIJAU']],
            ],
            [
                // 27. Asimetris 5 Compd dengan Split Wing Tip (Width L = 7 mm, Width R = 10 mm)
                'die_no' => 'TTE5265-0', 'code_no' => 'TUH265', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.0, 'base_enabled' => 1, 'base_ga' => 1.5, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wing_same' => 0, 'wt_bottom_l' => 7.0, 'wt_bottom_r' => 10.0, 'wt_tip_ga' => 0.5, 'length' => 2310,
                'ant_enabled' => 1, 'ant_mode' => 'standalone', 'ant_offset' => -6.0, 'ant_width' => 2.5,
                'segments' => [7, 8, 15, 18, 22, 24, 24, 24, 22, 18, 15, 10, 11],
                'crown_cap_gas' => [4.8, 6.2, 6.6, 5.5, 5.2, 5.3, 5.4, 6.4, 6.0, 4.7],
                'compds' => ['ant' => '26A39', 'base' => 'Z205', 'cap' => 'Z066', 'ut' => 'Z150', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 7, 'groove_slots' => [21, 27],
                'marking_slots' => [[35, 'UNGU'], [7, 'ORANGE'], [0, 'HIJAU']],
            ],

            // --- 28-30: VARIAN KHUSUS (ASIMETRIS NON-ANTENA, TANPA WT, & TANPA UT) ---
            [
                // 28. Asimetris 3 Compd Non-Antena (Carbon Black)
                'die_no' => 'TTA3810-0', 'code_no' => 'TAS381', 'tread_type' => 'asymmetric', 'cap_extruder' => '200',
                'ut_enabled' => 1, 'ut_ga' => 1.1, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 9.0, 'wt_tip_ga' => 0.5, 'length' => 2140,
                'segments' => [9, 10, 14, 16, 18, 20, 20, 20, 18, 16, 14, 10, 9],
                'crown_cap_gas' => [6.5, 7.8, 8.0, 7.0, 6.6, 6.8, 7.2, 8.1, 7.7, 6.4],
                'compds' => ['cap' => 'Z163', 'ut' => 'Z148', 'wt' => 'Z140'],
                'marking_side' => 'left', 'groove_width' => 6, 'groove_slots' => [18, 26],
                'marking_slots' => [[31, 'KUNING'], [7, 'MERAH'], [0, 'BIRU']],
            ],
            [
                // 29. Simetris Tanpa Wing Tip (2 Compd: Cap + UT saja, untuk uji toggle WT OFF)
                'die_no' => 'TTN9010-0', 'code_no' => 'TNW901', 'tread_type' => 'symmetric', 'cap_extruder' => '150',
                'ut_enabled' => 1, 'ut_ga' => 1.2, 'base_enabled' => 0, 'wt_enabled' => 0, 'crown_stop' => 0,
                'wt_bottom_r' => 0.0, 'wt_tip_ga' => 0.0, 'length' => 1850,
                'segments' => [18, 18, 16, 16, 14, 12],
                'crown_cap_gas' => [6.8, 6.8, 6.5, 7.2, 7.4, 6.2, 1.5],
                'compds' => ['cap' => 'DZ168', 'ut' => 'DZ148'],
                'marking_side' => 'right', 'groove_width' => 5, 'groove_slots' => [16, 22],
                'marking_slots' => [[27, 'HIJAU'], [6, 'PUTIH'], [0, 'MERAH']],
            ],
            [
                // 30. Simetris Tanpa Under Tread (Cap + WT + Antena Terpisah, uji UT OFF)
                'die_no' => 'TTN9020-0', 'code_no' => 'TNU902', 'tread_type' => 'symmetric', 'cap_extruder' => '200',
                'ut_enabled' => 0, 'ut_ga' => 0.0, 'base_enabled' => 0, 'wt_enabled' => 1, 'crown_stop' => 2,
                'wt_bottom_r' => 8.0, 'wt_tip_ga' => 0.5, 'length' => 2030,
                'ant_enabled' => 1, 'ant_mode' => 'standalone', 'ant_offset' => 4.0, 'ant_width' => 2.0,
                'segments' => [18, 18, 16, 16, 14, 10, 9, 8],
                'crown_cap_gas' => [7.8, 7.9, 7.6, 8.4, 8.8, 8.5, 7.2],
                'compds' => ['ant' => '26A39', 'cap' => 'Z072', 'wt' => 'Z140'],
                'marking_side' => 'right', 'groove_width' => 6, 'groove_slots' => [19, 25],
                'marking_slots' => [[32, 'MERAH'], [7, 'ORANGE'], [7, 'KUNING']],
            ],
        ];

        return array_map(fn(array $cfg): array => $this->makeSpec($cfg, $spgrMap), $rawList);
    }
}