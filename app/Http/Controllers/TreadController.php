<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Compound;
use App\Services\Tread\TreadEngine;
use App\Services\Tread\TreadRepository;
use App\Services\Tread\TreadSvgRenderer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use InvalidArgumentException;
use Throwable;

/**
 * ============================================================================
 * CONTROLLER: TreadController
 * ============================================================================
 * Mengatur halaman utama Die Tread, endpoint Live Preview, Generate Sheet,
 * serta operasi CRUD spesifikasi Tread (via database table_tread_spec & table_tread_spec_compd).
 */
class TreadController extends Controller
{
    public function __construct(
        private readonly TreadRepository $repository
    ) {}

    // ------------------------------------------------------------------------
    // ENDPOINT HALAMAN & KALKULASI REAL-TIME
    // ------------------------------------------------------------------------

    /** Menampilkan halaman utama Die Tread dengan state default kosong */
    public function index(): Response
    {
        $defaultState = $this->defaultEmptyState();

        return Inertia::render('OrderDie/Tread/Index', [
            'defaultState'    => $defaultState,
            'markingColors'   => array_keys(TreadEngine::MARKING_COLORS),
            'initialPreview'  => $this->buildEmptyPreviewPayload(),
            'initialSheet'    => $this->buildEmptySheetPayload($defaultState),
            'activeCompounds' => $this->getActiveCompounds(),
        ]);
    }

    /** Mengambil daftar compound aktif dari TMCOMPD untuk auto-fill kolom GRAV. (SPGR) */
    private function getActiveCompounds(): array
    {
        return Compound::query()
            ->select(['code_compd', 'description', 'spgr'])
            ->where('is_active', 1)
            ->orderBy('code_compd', 'asc')
            ->get()
            ->map(static fn(Compound $c): array => [
                'code_compd'  => (string)$c->code_compd,
                'description' => (string)($c->description ?? ''),
                'spgr'        => number_format((float)$c->spgr, 3, '.', ''),
            ])
            ->values()
            ->all();
    }

    /** Menghitung pratinjau kontur, tabel ringkas, dan marking secara langsung */
    public function livePreview(Request $request): JsonResponse
    {
        $raw = $request->all();
        if ($this->isBlankInput($raw)) {
            return response()->json(array_merge(['ok' => true], $this->buildEmptyPreviewPayload()));
        }

        $data = $this->normalizePayload($raw);
        $res  = TreadEngine::calculate($data);

        return response()->json(array_merge(['ok' => true], $this->buildPreviewPayload($res)));
    }

    /** Menghasilkan payload lembar spesifikasi cetak A4 Portrait */
    public function generateSheet(Request $request): JsonResponse
    {
        $raw = $request->all();
        if ($this->isBlankInput($raw)) {
            return response()->json([
                'ok'           => true,
                'errors'       => [],
                'sheet'        => $this->buildEmptySheetPayload($raw),
                'generated_at' => now()->format('H:i:s'),
            ]);
        }

        $data = $this->normalizePayload($raw);
        $res  = TreadEngine::calculate($data);

        return response()->json([
            'ok'           => true,
            'errors'       => $res['errors'],
            'sheet'        => $this->buildSheetPayload($data, $res),
            'generated_at' => now()->format('H:i:s'),
        ]);
    }

    /** Menyelaraskan Preview dan Lembar Cetak dalam 1 request */
    public function syncAll(Request $request): JsonResponse
    {
        $raw = $request->all();
        if ($this->isBlankInput($raw)) {
            return response()->json(array_merge(
                ['ok' => true],
                $this->buildEmptyPreviewPayload(),
                ['sheet' => $this->buildEmptySheetPayload($raw), 'generated_at' => now()->format('H:i:s')]
            ));
        }

        $data = $this->normalizePayload($raw);
        $res  = TreadEngine::calculate($data);

        return response()->json(array_merge(
            ['ok' => true],
            $this->buildPreviewPayload($res),
            ['sheet' => $this->buildSheetPayload($data, $res), 'generated_at' => now()->format('H:i:s')]
        ));
    }

    // ------------------------------------------------------------------------
    //  ENDPOINT CRUD SPEC TREAD (DATABASE)
    // ------------------------------------------------------------------------

    /** Menampilkan daftar spesifikasi tersimpan untuk modal Find */
    public function listSpecs(Request $request): JsonResponse
    {
        try {
            $keyword = (string)$request->query('keyword', '');
            $type    = (string)$request->query('type', '');
            $items   = $this->repository->listSpecs($keyword, $type, 100);

            return response()->json(['ok' => true, 'items' => $items]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Gagal membaca daftar spec: ' . $e->getMessage()], 500);
        }
    }

    /** Mengambil data spesifikasi Tread lengkap dari DB untuk Export Excel Format B */
    public function exportSpecs(Request $request): JsonResponse
    {
        try {
            $keyword = (string)$request->query('keyword', '');
            $type    = (string)$request->query('type', '');
            $items   = $this->repository->exportSpecs($keyword, $type);

            return response()->json(['ok' => true, 'items' => $items]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Kesalahan database: ' . $e->getMessage()], 500);
        }
    }

    /** Mengambil detail 1 spesifikasi Tread berdasarkan ID database */
    public function showSpec(int $id): JsonResponse
    {
        try {
            $spec = $this->repository->getSpecById($id);
            if (!$spec) {
                return response()->json(['ok' => false, 'message' => 'Data spesifikasi Tread tidak ditemukan di database.'], 404);
            }

            $calcInput = $this->normalizePayload($spec);
            $res       = TreadEngine::calculate($calcInput);

            return response()->json([
                'ok'      => true,
                'spec'    => $spec,
                'preview' => $this->buildPreviewPayload($res),
                'sheet'   => $this->buildSheetPayload($calcInput, $res),
            ]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Kesalahan database: ' . $e->getMessage()], 500);
        }
    }

   /** Memvalidasi geometri & aturan 3 parameter (GA, Lebar, COMP'D) lalu menyimpan spesifikasi Tread ke database */
    public function storeSpec(Request $request): JsonResponse
    {
        try {
            $data    = $this->normalizePayload($request->all());
            $calcRes = TreadEngine::calculate($data);
            $propRev = $request->boolean('propagate_revision', false);

            $this->validateBeforeSave($data, $calcRes);

            $outcome = $this->repository->saveSpec($data, $calcRes, $propRev);

            if (!empty($outcome['confirm_propagate_revision'])) {
                return response()->json([
                    'ok'                         => false,
                    'confirm_propagate_revision' => true,
                    'prev_die_no'                => $outcome['prev_die_no'],
                    'new_die_no'                 => $outcome['new_die_no'],
                    'sibling_codes'              => $outcome['sibling_codes'],
                    'message'                    => $outcome['message'],
                ], 409);
            }

            return response()->json([
                'ok'      => true,
                'saved'   => $outcome['saved'],
                'preview' => $this->buildPreviewPayload($calcRes),
                'sheet'   => $this->buildSheetPayload($data, $calcRes),
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json(['ok' => false, 'message' => $e->getMessage()], 422);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Kesalahan database: ' . $e->getMessage()], 500);
        }
    }

    /** Menghapus 1 spesifikasi Tread dari database */
    public function destroySpec(int $id): JsonResponse
    {
        try {
            $deleted = $this->repository->deleteSpec($id);

            return response()->json([
                'ok'      => $deleted,
                'message' => $deleted ? 'Data berhasil dihapus.' : 'Data sudah tidak ada di database.',
            ]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Kesalahan database: ' . $e->getMessage()], 500);
        }
    }

    // ------------------------------------------------------------------------
    // HELPER VALIDASI & PEMANGKASAN SEGMEN KOSONG (AUTO-TRIM)
    // ------------------------------------------------------------------------

    private function isBlankValue(mixed $val): bool
    {
        return $val === null || (is_string($val) && trim($val) === '');
    }

    private function isBlankInput(array $payload): bool
    {
        foreach (($payload['segments'] ?? []) as $s) {
            if ((float)$s > 0) return false;
        }

        return true;
    }

    private function trimContour(array $rawSegments, array $rawCapGas): array
    {
        $rawSegments = array_values($rawSegments);
        $rawCapGas   = array_values($rawCapGas);
        $lastFilled  = -1;

        for ($i = count($rawCapGas) - 1; $i >= 0; $i--) {
            $hasGa  = !$this->isBlankValue($rawCapGas[$i] ?? null);
            $hasSeg = ($i > 0) && !$this->isBlankValue($rawSegments[$i - 1] ?? null);
            if ($hasGa || $hasSeg) {
                $lastFilled = $i;
                break;
            }
        }

        if ($lastFilled < 0) return ['segments' => [], 'cap_gas' => []];

        return [
            'segments' => array_map('floatval', array_slice($rawSegments, 0, $lastFilled)),
            'cap_gas'  => array_map('floatval', array_slice($rawCapGas, 0, $lastFilled + 1)),
        ];
    }

    private function validateBeforeSave(array $data, array $calcRes): void
    {
        if (trim((string)($data['meta']['die_no'] ?? '')) === '') {
            throw new InvalidArgumentException('DIE NO. wajib diisi sebelum menyimpan spesifikasi.');
        }

        if (trim((string)($data['meta']['code_no'] ?? '')) === '') {
            throw new InvalidArgumentException('CODE NO. wajib diisi sebelum menyimpan spesifikasi.');
        }

        if (count($data['segments']) < 1 || (float)($calcRes['total_width'] ?? 0) <= 0) {
            throw new InvalidArgumentException('Profil Lebar Total & CAP GA wajib diisi sebelum menyimpan.');
        }

        if (!empty($calcRes['errors'])) {
            throw new InvalidArgumentException('Gagal simpan — periksa geometri kontur: ' . $calcRes['errors'][0]);
        }
    }

    // ------------------------------------------------------------------------
    // HELPER FORMAT PAYLOAD OUTPUT (PREVIEW & LEMBAR CETAK)
    // ------------------------------------------------------------------------

    private function buildEmptyPreviewPayload(): array
    {
        return [
            'is_empty'         => true,
            'errors'           => [],
            'warnings'         => [],
            'antenna_mode'     => 'merge_ut',
            'total_width'      => '0.0',
            'crown_width'      => '0.0',
            'ut_width'         => '0.0',
            'base_width'       => '0.0',
            'total_area_cm2'   => '0.000',
            'total_weight_kg'  => '0.000',
            'antenna_area_cm2' => '0.000',
            'svg_preview'      => '',
            'summary_rows'     => [],
        ];
    }

    private function buildEmptySheetPayload(array $data): array
    {
        return [
            'is_empty'          => true,
            'tread_type'        => (($data['tread_type'] ?? 'symmetric') === 'asymmetric') ? 'asymmetric' : 'symmetric',
            'is_half_draw'      => true,
            'meta'              => [
                'die_no'       => (string)($data['meta']['die_no'] ?? ''),
                'code_no'      => (string)($data['meta']['code_no'] ?? ''),
                'cap_extruder' => (string)($data['meta']['cap_extruder'] ?? '200'),
            ],
            'total_width'       => '0.0',
            'crown_width'       => '0.0',
            'total_area_cm2'    => '0.000',
            'total_weight_kg'   => '0.000',
            'table_rows'        => [],
            'marking'           => [
                'enabled'    => false,
                'side'       => 'right',
                'big_code'   => '',
                'slots'      => [],
                'max_cum'    => 0.0,
                'groove'     => ['enabled' => false, 'width' => 0.0, 'slots' => [], 'max_cum' => 0.0],
                'collisions' => [],
                'warning'    => '',
            ],
            'svg_sheet'         => '',
            'svg_marking_print' => '',

            'ut_enabled'        => false,
            'ut_ga'             => 0.0,
            'ut_width'          => '0',
            'base_enabled'      => false,
            'base_ga'           => 0.0,
            'base_width'        => '0',
        ];
    }

    private function formatTableRow(array $row): array
    {
        $rawNo = (int)($row['no'] ?? 0);

        return [
            'key'          => (string)($row['key'] ?? ''),
            'name'         => (string)($row['name'] ?? ''),
            'code_no'      => (string)($row['code_no'] ?? ''),
            'compd'        => (string)($row['compd'] ?? ''),
            'width_mm'     => number_format((float)$row['width_mm'], 1, '.', ''),
            'length'       => number_format((float)$row['length'], 0, '.', ''),
            'sec_area_cm2' => number_format((float)$row['sec_area_cm2'], 3, '.', ''),
            'volume_cc'    => number_format((float)$row['volume_cc'], 3, '.', ''),
            'weight_kg'    => number_format((float)$row['weight_kg'], 3, '.', ''),
            'no'           => $rawNo > 0 ? $rawNo : '',
            'grav'         => number_format((float)$row['grav'], 3, '.', ''),
        ];
    }

    private function buildPreviewPayload(array $res): array
    {
        $summaryRows = [];
        foreach ($res['table_rows'] as $row) {
            $summaryRows[] = [
                'key'          => $row['key'],
                'name'         => $row['name'],
                'width_mm'     => number_format((float)$row['width_mm'], 1, '.', ''),
                'sec_area_cm2' => number_format((float)$row['sec_area_cm2'], 3, '.', ''),
                'volume_cc'    => number_format((float)$row['volume_cc'], 3, '.', ''),
                'weight_kg'    => number_format((float)$row['weight_kg'], 3, '.', ''),
            ];
        }

        return [
            'is_empty'         => false,
            'errors'           => $res['errors'],
            'warnings'         => $res['warnings'] ?? [],
            'antenna_mode'     => $res['antenna_mode'],
            'total_width'      => number_format((float)$res['total_width'], 1, '.', ''),
            'crown_width'      => number_format((float)$res['crown_width'], 1, '.', ''),
            'ut_width'         => number_format((float)$res['ut_width'], 1, '.', ''),
            'base_width'       => number_format((float)$res['base_width'], 1, '.', ''),
            'total_area_cm2'   => number_format((float)$res['total_area_cm2'], 3, '.', ''),
            'total_weight_kg'  => number_format((float)$res['total_weight_kg'], 3, '.', ''),
            'antenna_area_cm2' => number_format((float)$res['antenna_area_cm2'], 3, '.', ''),
            'svg_preview'      => TreadSvgRenderer::renderPreviewChart($res),
            'summary_rows'     => $summaryRows,
        ];
    }

    private function buildSheetPayload(array $data, array $res): array
    {
        $tableRows = [];
        foreach ($res['table_rows'] as $row) {
            $tableRows[] = $this->formatTableRow($row);
        }

        return [
            'is_empty'          => false,
            'tread_type'        => (string)($res['tread_type'] ?? 'symmetric'),
            'is_half_draw'      => (bool)($res['is_half_draw'] ?? true),
            'meta'              => [
                'die_no'       => (string)($data['meta']['die_no'] ?? ''),
                'code_no'      => (string)($data['meta']['code_no'] ?? ''),
                'cap_extruder' => (string)($res['cap_extruder'] ?? '200'),
            ],
            'ut_enabled'        => (bool)$res['ut_enabled'],
            'ut_ga'             => (float)$res['ut_ga'],
            'ut_width'          => rtrim(rtrim(number_format((float)$res['ut_width'], 1, '.', ''), '0'), '.'),
            'base_enabled'      => (bool)$res['base_enabled'],
            'base_ga'           => (float)$res['base_ga'],
            'base_width'        => rtrim(rtrim(number_format((float)$res['base_width'], 1, '.', ''), '0'), '.'),
            'wt_enabled'        => (bool)$res['wt_enabled'],
            'antenna_enabled'   => (bool)$res['antenna_enabled'],
            'antenna_mode'      => (string)$res['antenna_mode'],
            'total_width'       => number_format((float)$res['total_width'], 1, '.', ''),
            'crown_width'       => number_format((float)$res['crown_width'], 1, '.', ''),
            'total_area_cm2'    => number_format((float)$res['total_area_cm2'], 3, '.', ''),
            'total_weight_kg'   => number_format((float)$res['total_weight_kg'], 3, '.', ''),
            'table_rows'        => $tableRows,
            'marking'           => $res['marking'],
            'svg_sheet'         => TreadSvgRenderer::renderSpecSheet($res),
            'svg_marking_print' => TreadSvgRenderer::renderMarkingBlock($res, true),
        ];
    }

    // ------------------------------------------------------------------------
    // NORMALISASI REQUEST & TEMPLATE STATE DEFAULT KOSONG
    // ------------------------------------------------------------------------

    private function normalizePayload(array $decoded): array
    {
        $data               = $this->defaultEmptyState();
        $data['tread_type'] = (($decoded['tread_type'] ?? 'symmetric') === 'asymmetric') ? 'asymmetric' : 'symmetric';

        $m            = $decoded['meta'] ?? [];
        $data['meta'] = [
            'die_no'       => strtoupper(trim((string)($m['die_no'] ?? ''))),
            'code_no'      => strtoupper(trim((string)($m['code_no'] ?? ''))),
            'cap_extruder' => (($m['cap_extruder'] ?? '200') === '150') ? '150' : '200',
        ];

        $data['ut_enabled']   = !empty($decoded['ut_enabled']) ? 1 : 0;
        $data['ut_ga']        = max(0.0, (float)($decoded['ut_ga'] ?? 0));
        $data['base_enabled'] = !empty($decoded['base_enabled']) ? 1 : 0;
        $data['base_ga']      = max(0.0, (float)($decoded['base_ga'] ?? 0));
        $data['wt_enabled']   = array_key_exists('wt_enabled', $decoded) ? (!empty($decoded['wt_enabled']) ? 1 : 0) : 1;
        $data['crown_stop']   = max(0, (int)($decoded['crown_stop'] ?? 2));
        $data['wing_same']    = array_key_exists('wing_same', $decoded) ? (!empty($decoded['wing_same']) ? 1 : 0) : 1;
        $data['wt_bottom_r']  = max(0.0, (float)($decoded['wt_bottom_r'] ?? 0));
        $data['wt_bottom_l']  = max(0.0, (float)($decoded['wt_bottom_l'] ?? $data['wt_bottom_r']));
        $data['wt_tip_ga']    = max(0.0, (float)($decoded['wt_tip_ga'] ?? 0.5));

        if (isset($decoded['cap_gas']) && is_array($decoded['cap_gas'])) {
            $trimmed          = $this->trimContour($decoded['segments'] ?? [], $decoded['cap_gas']);
            $data['segments'] = $trimmed['segments'];
            $data['cap_gas']  = $trimmed['cap_gas'];
        } elseif (isset($decoded['tot_gas']) && is_array($decoded['tot_gas'])) {
            // Kompatibilitas dengan file JSON lama yang masih menyimpan tot_gas
            $trimmed = $this->trimContour($decoded['segments'] ?? [], $decoded['tot_gas']);
            $lowerGa = ($data['ut_enabled'] ? $data['ut_ga'] : 0.0) + ($data['base_enabled'] ? $data['base_ga'] : 0.0);
            $totArr  = $trimmed['cap_gas'];
            if (!array_key_exists('wt_tip_ga', $decoded) && !empty($totArr)) {
                $data['wt_tip_ga'] = max(0.0, (float)end($totArr));
            }
            $data['segments'] = $trimmed['segments'];
            $data['cap_gas']  = array_map(static fn(float $tg): float => round(max(0.0, $tg - $lowerGa), 2), $totArr);
        } else {
            $data['segments'] = [];
            $data['cap_gas']  = [];
        }

        $ant             = $decoded['antenna'] ?? [];
        $data['antenna'] = [
            'enabled'   => !empty($ant['enabled']) ? 1 : 0,
            'mode'      => (($ant['mode'] ?? 'merge_ut') === 'standalone') ? 'standalone' : 'merge_ut',
            'offset_cl' => (float)($ant['offset_cl'] ?? 0),
            'width'     => max(0.0, (float)($ant['width'] ?? 0)),
        ];

        $mk       = $decoded['marking'] ?? $data['marking'];
        $rawSlots = is_array($mk['slots'] ?? null) ? array_values($mk['slots']) : [];
        $defCols  = ['MERAH', 'ORANGE', 'HIJAU'];
        $slots    = [];
        for ($i = 0; $i < 3; $i++) {
            $s   = $rawSlots[$i] ?? [];
            $col = strtoupper(trim((string)($s['color'] ?? $defCols[$i])));
            if ($col === 'ORANYE') $col = 'ORANGE';
            $slots[] = [
                'distance' => max(0.0, (float)($s['distance'] ?? 0)),
                'color'    => $col,
            ];
        }

        $gr          = is_array($mk['groove'] ?? null) ? $mk['groove'] : [];
        $rawGrSlots  = is_array($gr['slots'] ?? null) ? array_values($gr['slots']) : [];
        $grooveSlots = [];
        for ($i = 0; $i < 2; $i++) {
            $gs            = $rawGrSlots[$i] ?? [];
            $grooveSlots[] = [
                'distance' => max(0.0, (float)($gs['distance'] ?? 0)),
            ];
        }

        $data['marking'] = [
            'enabled' => array_key_exists('enabled', $mk) ? (!empty($mk['enabled']) ? 1 : 0) : 1,
            'side'    => (($mk['side'] ?? 'right') === 'left') ? 'left' : 'right',
            'slots'   => $slots,
            'groove'  => [
                'enabled' => array_key_exists('enabled', $gr) ? (!empty($gr['enabled']) ? 1 : 0) : 1,
                'width'   => max(0.0, (float)($gr['width'] ?? 0)),
                'slots'   => $grooveSlots,
            ],
        ];
        $headerCode = $data['meta']['code_no'];
        $comps      = $decoded['compounds'] ?? [];
        foreach (['ant', 'base', 'cap', 'ut', 'wt'] as $ck) {
            $c                      = $comps[$ck] ?? [];
            $data['compounds'][$ck] = [
                'code_no' => $headerCode !== '' ? $headerCode : strtoupper(trim((string)($c['code_no'] ?? ''))),
                'compd'   => strtoupper(trim((string)($c['compd'] ?? ''))),
                'length'  => (float)($c['length'] ?? 0),
                'no'      => (int)($c['no'] ?? 1),
                'grav'    => (float)($c['grav'] ?? 0),
            ];
        }

        return $data;
    }

    /** Template state default kosong untuk halaman awal Die Tread (mirip Sidewall) */
    private function defaultEmptyState(): array
    {
        return [
            'tread_type'   => 'symmetric',
            'meta'         => ['die_no' => '', 'code_no' => '', 'cap_extruder' => '200'],
            'ut_enabled'   => 1,
            'ut_ga'        => '',
            'base_enabled' => 0,
            'base_ga'      => '',
            'wt_enabled'   => 1,
            'crown_stop'   => 2,
            'wing_same'    => 1,
            'wt_bottom_r'  => '',
            'wt_bottom_l'  => '',
            'wt_tip_ga'    => 0.5,
            'segments'     => array_fill(0, 7, ''),
            'cap_gas'      => array_fill(0, 8, ''),
            'antenna'      => ['enabled' => 0, 'mode' => 'merge_ut', 'offset_cl' => '', 'width' => ''],
            'marking'      => [
                'enabled' => 1,
                'side'    => 'right',
                'slots'   => [
                    ['distance' => '', 'color' => 'MERAH'],
                    ['distance' => '', 'color' => 'ORANGE'],
                    ['distance' => '', 'color' => 'HIJAU'],
                ],
                'groove'  => [
                    'enabled' => 1,
                    'width'   => '',
                    'slots'   => [
                        ['distance' => ''],
                        ['distance' => ''],
                    ],
                ],
            ],
            'compounds'    => [
                'ant'  => ['code_no' => '', 'compd' => '', 'length' => '', 'no' => 1, 'grav' => ''],
                'base' => ['code_no' => '', 'compd' => '', 'length' => '', 'no' => 1, 'grav' => ''],
                'cap'  => ['code_no' => '', 'compd' => '', 'length' => '', 'no' => 1, 'grav' => ''],
                'ut'   => ['code_no' => '', 'compd' => '', 'length' => '', 'no' => 1, 'grav' => ''],
                'wt'   => ['code_no' => '', 'compd' => '', 'length' => '', 'no' => 1, 'grav' => ''],
            ],
        ];
    }
}