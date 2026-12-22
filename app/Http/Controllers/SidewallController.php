<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Compound;
use App\Services\Sidewall\SidewallEngine;
use App\Services\Sidewall\SidewallRepository;
use App\Services\Sidewall\SidewallSvgRenderer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use InvalidArgumentException;
use Throwable;


/**
 * ============================================================================
 * CONTROLLER: SidewallController
 * ============================================================================
 * Mengatur halaman utama Die Sidewall, endpoint Live Preview, Generate T1-07,
 * serta operasi CRUD database (DBMASTER: TMSW_SPEC & TMSW_SPEC_COMP).
 */
class SidewallController extends Controller
{
    public function __construct(
        private readonly SidewallRepository $repository
    ) {}

    // ------------------------------------------------------------------------
    // ENDPOINT HALAMAN & KALKULASI REAL-TIME
    // ------------------------------------------------------------------------

    /** Menampilkan halaman utama Sidewall dengan state default kosong */
    public function index(): Response
    {
        $defaultBlack = $this->defaultBlackState();
        $defaultWhite = $this->defaultWhiteState();

        return Inertia::render('OrderDie/Sidewall/Index', [
            'defaultStates' => [
                'black' => $defaultBlack,
                'white' => $defaultWhite,
            ],
            'initialPreview'  => $this->buildEmptyPreviewPayload(),
            'initialT107'     => $this->buildEmptyT107Payload($defaultBlack),
            'activeCompounds' => $this->getActiveCompounds(),
        ]);
    }

    /** Mengambil daftar compound aktif dari TMCOMPD untuk auto-fill kolom GRAV. di Sidewall */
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

    /** Menghitung pratinjau kontur & tabel ringkas Section 5 secara langsung */
    public function livePreview(Request $request): JsonResponse
    {
        $raw = $request->all();
        if ($this->isBlankInput($raw)) {
            return response()->json(array_merge(['ok' => true], $this->buildEmptyPreviewPayload()));
        }

        $data = $this->normalizePayload($raw);
        $res  = SidewallEngine::calculate($data);

        return response()->json(array_merge(['ok' => true], $this->buildPreviewPayload($res)));
    }

    /** Menghasilkan lembar spesifikasi T1-07 (Section 6) untuk mode satuan */
    public function generateT107(Request $request): JsonResponse
    {
        $data = $this->normalizePayload($request->all());
        $res  = SidewallEngine::calculate($data);

        return response()->json([
            'ok'           => true,
            'errors'       => $res['errors'],
            't107'         => $this->buildT107Payload($data, $res),
            'generated_at' => now()->format('H:i:s'),
        ]);
    }

    /** Menyelaraskan Section 5 (Preview) dan Section 6 (T1-07) dalam 1 request */
    public function syncAll(Request $request): JsonResponse
    {
        $raw = $request->all();
        if ($this->isBlankInput($raw)) {
            return response()->json(array_merge(
                ['ok' => true],
                $this->buildEmptyPreviewPayload(),
                ['t107' => $this->buildEmptyT107Payload($raw), 'generated_at' => now()->format('H:i:s')]
            ));
        }

        $data = $this->normalizePayload($raw);
        $res  = SidewallEngine::calculate($data);

        return response()->json(array_merge(
            ['ok' => true],
            $this->buildPreviewPayload($res),
            ['t107' => $this->buildT107Payload($data, $res), 'generated_at' => now()->format('H:i:s')]
        ));
    }

    // ------------------------------------------------------------------------
    // ENDPOINT CRUD DATABASE SIDEWALL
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
            return response()->json(['ok' => false, 'message' => 'Kesalahan database: ' . $e->getMessage()], 500);
        }
    }

    /** Mengambil data spesifikasi lengkap dari DB untuk Export Excel Format B */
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

    /** Mengambil detail 1 spesifikasi dari DB beserta pasangan sisi lawannya (Black/White) bila ada */
    public function showSpec(int $id): JsonResponse
    {
        try {
            $spec = $this->repository->getSpecById($id, $this->defaultNonSs(1));
            if (!$spec) {
                return response()->json(['ok' => false, 'message' => 'Data spesifikasi tidak ditemukan di database.'], 404);
            }

            $dieNo    = (string)($spec['meta']['die_no'] ?? '');
            $pair     = $this->repository->getPairByDieNo($dieNo, $this->defaultNonSs(1));
            $combined = $pair ? $this->buildCombinedT107FromPair($dieNo, $pair) : null;

            // Sertakan data sisi lawan agar tab Black & White langsung termuat bersamaan
            $partnerSpec = null;
            if ($pair) {
                $otherKey    = ($spec['sidewall_type'] === 'white') ? 'black' : 'white';
                $partnerSpec = $pair[$otherKey] ?? null;
            }

            return response()->json([
                'ok'            => true,
                'spec'          => $spec,
                'partner_spec'  => $partnerSpec,
                'combined_t107' => $combined,
            ]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Kesalahan database: ' . $e->getMessage()], 500);
        }
    }

    /** Memvalidasi geometri lalu menyimpan spesifikasi ke DB */
    public function storeSpec(Request $request): JsonResponse
    {
        try {
            $data    = $this->normalizePayload($request->all());
            $calcRes = SidewallEngine::calculate($data);

            // Blokir simpan jika kontur luar, potongan compound, atau Non-SS belum valid
            $this->validateBeforeSave($data, $calcRes);

            $saved    = $this->repository->saveSpec($data, $calcRes);
            $combined = $this->buildCombinedT107Payload((string)$saved['die_no']);

            return response()->json([
                'ok'            => true,
                'saved'         => $saved,
                't107'          => $this->buildT107Payload($data, $calcRes),
                'combined_t107' => $combined,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json(['ok' => false, 'message' => $e->getMessage()], 422);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Kesalahan database: ' . $e->getMessage()], 500);
        }
    }

    /** Menghapus 1 spesifikasi dari database */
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

    /** Mengecek apakah suatu nilai input benar-benar kosong (angka 0 dianggap terisi) */
    private function isBlankValue(mixed $val): bool
    {
        return $val === null || (is_string($val) && trim($val) === '');
    }

    /** Mengecek apakah kontur luar masih kosong (belum ada lebar segmen > 0) */
    private function isBlankInput(array $payload): bool
    {
        foreach (($payload['segments'] ?? []) as $s) {
            if ((float)$s > 0) return false;
        }

        return true;
    }

    /** Memangkas segmen & GA kosong di ujung kanan kontur luar */
    private function trimOuterContour(array $rawSegments, array $rawGauges): array
    {
        $rawSegments = array_values($rawSegments);
        $rawGauges   = array_values($rawGauges);
        $lastFilled  = -1;

        for ($i = count($rawGauges) - 1; $i >= 0; $i--) {
            $hasGa  = !$this->isBlankValue($rawGauges[$i] ?? null);
            $hasSeg = ($i > 0) && !$this->isBlankValue($rawSegments[$i - 1] ?? null);
            if ($hasGa || $hasSeg) {
                $lastFilled = $i;
                break;
            }
        }

        if ($lastFilled < 0) return ['segments' => [], 'gauges' => []];

        return [
            'segments' => array_map('floatval', array_slice($rawSegments, 0, $lastFilled)),
            'gauges'   => array_map('floatval', array_slice($rawGauges, 0, $lastFilled + 1)),
        ];
    }

    /** Memangkas titik GA (dan Lebar untuk mode Custom) yang kosong di ujung kanan */
    private function trimComponentPoints(array $rawWidths, array $rawGauges, string $anchor): array
    {
        $rawWidths  = array_values($rawWidths);
        $rawGauges  = array_values($rawGauges);
        $isCustom   = ($anchor === 'custom');
        $lastFilled = -1;

        for ($i = count($rawGauges) - 1; $i >= 0; $i--) {
            $hasGa = !$this->isBlankValue($rawGauges[$i] ?? null);
            $hasW  = $isCustom && !$this->isBlankValue($rawWidths[$i] ?? null);
            if ($hasGa || $hasW) {
                $lastFilled = $i;
                break;
            }
        }

        if ($lastFilled < 0) return ['widths' => [], 'gauges' => []];

        return [
            'widths' => $isCustom ? array_map('floatval', array_slice($rawWidths, 0, $lastFilled + 1)) : [],
            'gauges' => array_map('floatval', array_slice($rawGauges, 0, $lastFilled + 1)),
        ];
    }

    /** Validasi ketat sebelum menyimpan data ke database */
    private function validateBeforeSave(array $data, array $calcRes): void
    {
        if (count($data['segments']) < 1 || (float)($calcRes['total_width'] ?? 0) <= 0) {
            throw new InvalidArgumentException('Width Total & GA Total wajib diisi sebelum menyimpan.');
        }

        foreach ($data['components'] as $idx => $comp) {
            if ($idx === 0) continue;
            if (count($comp['gauges']) < 2) {
                $label = ($comp['name'] !== '') ? $comp['name'] : ('Compound #' . ($idx + 1));
                throw new InvalidArgumentException("Potongan {$label} belum diisi (minimal 2 titik GA). Lengkapi GA atau hapus baris {$label} di Daftar Compd.");
            }
        }

        $nonSs = $data['non_ss'] ?? [];
        if ($data['sidewall_type'] === 'white' && !empty($nonSs['enabled'])) {
            $invalidNonSs = !empty($nonSs['is_blank']) || (float)($nonSs['width'] ?? 0) <= 0 || (float)($nonSs['gauge'] ?? 0) <= 0;
            if ($invalidNonSs) {
                throw new InvalidArgumentException('Non-Staining Sheet masih dicentang tetapi Width/Gauge belum diisi. Lengkapi ukurannya atau hilangkan centangnya.');
            }
        }

        if (!empty($calcRes['errors'])) {
            throw new InvalidArgumentException('Gagal simpan — periksa geometri kontur: ' . $calcRes['errors'][0]);
        }
    }

    // ------------------------------------------------------------------------
    // HELPER FORMAT PAYLOAD OUTPUT (SECTION 5 & SECTION 6)
    // ------------------------------------------------------------------------

    /** Payload kosong untuk Section 5 saat form belum diisi */
    private function buildEmptyPreviewPayload(): array
    {
        return [
            'is_empty'        => true,
            'errors'          => [],
            'total_width'     => '0.0',
            'total_area_cm2'  => '0.000',
            'non_ss_area_cm2' => null,
            'svg_preview'     => '',
            'summary_rows'    => [],
        ];
    }

    /** Payload kosong untuk Section 6 saat halaman pertama kali dibuka */
    private function buildEmptyT107Payload(array $data): array
    {
        return [
            'is_combined'    => false,
            'is_empty'       => true,
            'sidewall_type'  => (($data['sidewall_type'] ?? 'black') === 'white') ? 'white' : 'black',
            'assembly_label' => '',
            'die_no'         => (string)($data['meta']['die_no'] ?? ''),
            'code_no'        => (string)($data['meta']['code_no'] ?? ''),
            'table_rows'     => [],
            'svg_t107'       => '',
        ];
    }

    /** Menyingkat nama compound menjadi kode Assembly standar di kiri SVG */
    private function formatAssemblyCode(string $rawName): string
    {
        $clean = trim(preg_replace('/\s+/', ' ', $rawName) ?? '');
        if ($clean === '') return '';

        if (preg_match('/^(BSW|BLACK\s*SIDEWALL)$/i', $clean)) return 'SW';
        if (preg_match('/^BEC$/i', $clean)) return 'BEC';
        if (preg_match('/^(RIM\s*CUSH?ION|RC)$/i', $clean)) return 'RC';
        if (preg_match('/^(WHITE\s*SIDEWALL|WHITE\s*RUBBER|WSW)$/i', $clean)) return 'WSW';
        if (preg_match('/^NON[\s\-]*(SS|STAINING(\s*SHEET)?)$/i', $clean)) return 'WSQ';

        return $clean;
    }

    /** Menyusun label Assembly gabungan (contoh: SW+RC+BEC) */
    private function buildAssemblyLabel(array $tableRows): string
    {
        $codes = [];
        foreach ($tableRows as $row) {
            $code = $this->formatAssemblyCode((string)($row['name'] ?? ''));
            if ($code !== '') $codes[] = $code;
        }

        return implode('+', $codes);
    }

    /** Mendeteksi baris khusus White Sidewall (tidak perlu suffix '(White)') */
    private function isWhiteExclusiveRow(array $row): bool
    {
        if (!empty($row['is_non_ss']) || !empty($row['is_top_pocket'])) return true;

        $clean = trim(preg_replace('/\s+/', ' ', (string)($row['name'] ?? '')) ?? '');
        return (bool)preg_match('/^(WHITE\s*(SIDEWALL|RUBBER)|WSW|NON[\s\-]*(SS|STAINING(\s*SHEET)?))$/i', $clean);
    }

    /** Memformat 1 baris metrik untuk tabel lembar T1-07 */
    private function formatTableRow(array $row, ?string $displayName = null, ?int $overrideNo = null): array
    {
        $rawNo = $overrideNo ?? (int)($row['no'] ?? 0);

        return [
            'name'         => $displayName ?? (string)($row['name'] ?? ''),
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

    /** Menyusun payload JSON untuk Section 5 (Pratinjau Live) */
    private function buildPreviewPayload(array $res): array
    {
        $summaryRows = [];
        foreach ($res['table_rows'] as $row) {
            $summaryRows[] = [
                'name'         => $row['name'],
                'width_mm'     => number_format((float)$row['width_mm'], 1, '.', ''),
                'sec_area_cm2' => number_format((float)$row['sec_area_cm2'], 3, '.', ''),
                'volume_cc'    => number_format((float)$row['volume_cc'], 3, '.', ''),
                'weight_kg'    => number_format((float)$row['weight_kg'], 3, '.', ''),
            ];
        }

        return [
            'is_empty'        => false,
            'errors'          => $res['errors'],
            'total_width'     => number_format((float)$res['total_width'], 1, '.', ''),
            'total_area_cm2'  => number_format((float)$res['total_area_cm2'], 3, '.', ''),
            'non_ss_area_cm2' => !empty($res['non_ss']) ? number_format((float)$res['non_ss']['sec_area_cm2'], 3, '.', '') : null,
            'svg_preview'     => SidewallSvgRenderer::renderPreviewChart($res),
            'summary_rows'    => $summaryRows,
        ];
    }

    /** Menyusun payload lembar T1-07 mode Satuan */
    private function buildT107Payload(array $data, array $res): array
    {
        $tableRows = [];
        foreach ($res['table_rows'] as $row) {
            $tableRows[] = $this->formatTableRow($row);
        }

        return [
            'is_combined'    => false,
            'is_empty'       => false,
            'sidewall_type'  => (string)($data['sidewall_type'] ?? 'black'),
            'assembly_label' => $this->buildAssemblyLabel($res['table_rows'] ?? []),
            'die_no'         => (string)($data['meta']['die_no'] ?? ''),
            'code_no'        => (string)($data['meta']['code_no'] ?? ''),
            'table_rows'     => $tableRows,
            'svg_t107'       => SidewallSvgRenderer::renderT107($res, 't107-single'),
        ];
    }

    /** Menyusun payload lembar T1-07 mode Gabungan berdasarkan DIE NO. di database */
    private function buildCombinedT107Payload(string $dieNo): ?array
    {
        $pair = $this->repository->getPairByDieNo($dieNo, $this->defaultNonSs(1));
        if (!$pair) return null;

        return $this->buildCombinedT107FromPair($dieNo, $pair);
    }

    /** Menyusun payload lembar T1-07 mode Gabungan dari data pasangan Black & White yang sudah diambil */
    private function buildCombinedT107FromPair(string $dieNo, array $pair): ?array
    {
        $blackData = $pair['black'];
        $whiteData = $pair['white'];
        $blackRes  = SidewallEngine::calculate($blackData);
        $whiteRes  = SidewallEngine::calculate($whiteData);
        if (!empty($blackRes['errors']) || !empty($whiteRes['errors'])) return null;

        $combinedRows = [];
        foreach ($blackRes['table_rows'] as $row) {
            $baseName       = trim((string)($row['name'] ?? ''));
            $label          = (stripos($baseName, '(Non-White)') === false) ? "{$baseName} (Non-White)" : $baseName;
            $combinedRows[] = $this->formatTableRow($row, $label, 1);
        }

        foreach ($whiteRes['table_rows'] as $row) {
            $baseName       = trim((string)($row['name'] ?? ''));
            $needsSuffix    = !$this->isWhiteExclusiveRow($row) && (stripos($baseName, '(White)') === false);
            $label          = $needsSuffix ? "{$baseName} (White)" : $baseName;
            $combinedRows[] = $this->formatTableRow($row, $label, 1);
        }

        return [
            'is_combined' => true,
            'die_no'      => trim($dieNo),
            'table_rows'  => $combinedRows,
            'contours'    => [
                [
                    'title'          => 'Black Sidewall',
                    'sidewall_type'  => 'black',
                    'assembly_label' => $this->buildAssemblyLabel($blackRes['table_rows'] ?? []),
                    'die_no'         => (string)($blackData['meta']['die_no'] ?? ''),
                    'code_no'        => (string)($blackData['meta']['code_no'] ?? ''),
                    'svg_t107'       => SidewallSvgRenderer::renderT107($blackRes, 't107-black'),
                ],
                [
                    'title'          => 'White Sidewall',
                    'sidewall_type'  => 'white',
                    'assembly_label' => $this->buildAssemblyLabel($whiteRes['table_rows'] ?? []),
                    'die_no'         => (string)($whiteData['meta']['die_no'] ?? ''),
                    'code_no'        => (string)($whiteData['meta']['code_no'] ?? ''),
                    'svg_t107'       => SidewallSvgRenderer::renderT107($whiteRes, 't107-white'),
                ],
            ],
        ];
    }

    // ------------------------------------------------------------------------
    // NORMALISASI REQUEST & TEMPLATE STATE DEFAULT KOSONG
    // ------------------------------------------------------------------------

    /** Menormalkan payload dari React & memangkas segmen kosong di ujung kanan */
    private function normalizePayload(array $decoded): array
    {
        $stype = (($decoded['sidewall_type'] ?? 'black') === 'white') ? 'white' : 'black';
        $data  = ($stype === 'white') ? $this->defaultWhiteState() : $this->defaultBlackState();

        $m = $decoded['meta'] ?? [];
        $data['meta'] = [
            'die_no'  => trim((string)($m['die_no'] ?? '')),
            'code_no' => trim((string)($m['code_no'] ?? '')),
        ];

        $headerCodeNo     = $data['meta']['code_no'];
        $trimmedOuter     = $this->trimOuterContour($decoded['segments'] ?? [], $decoded['gauges'] ?? []);
        $data['segments'] = $trimmedOuter['segments'];
        $data['gauges']   = $trimmedOuter['gauges'];

        $data['components'] = [];
        foreach (($decoded['components'] ?? []) as $c) {
            $rawAnchor = (string)($c['anchor_mode'] ?? 'custom');
            $anchor    = in_array($rawAnchor, SidewallEngine::ANCHOR_MODES, true) ? $rawAnchor : 'custom';
            $trimmed   = $this->trimComponentPoints($c['widths'] ?? [], $c['gauges'] ?? [], $anchor);

            $data['components'][] = [
                'name'        => trim((string)($c['name'] ?? '')),
                'code_no'     => ($headerCodeNo !== '') ? $headerCodeNo : trim((string)($c['code_no'] ?? '')),
                'compd'       => trim((string)($c['compd'] ?? '')),
                'length'      => (float)($c['length'] ?? 0),
                'no'          => (int)($c['no'] ?? 0),
                'grav'        => (float)($c['grav'] ?? 0),
                'is_main'     => !empty($c['is_main']) ? 1 : 0,
                'anchor_mode' => $anchor,
                'cl'          => max(0.0, (float)($c['cl'] ?? 0)),
                'start_idx'   => max(0, (int)($c['start_idx'] ?? 0)),
                'widths'      => $trimmed['widths'],
                'gauges'      => $trimmed['gauges'],
            ];
        }

        // Pastikan baris Induk selalu menempati indeks 0
        if (!empty($data['components'])) {
            $firstMainIdx = null;
            foreach ($data['components'] as $i => $c) {
                if (!empty($c['is_main'])) {
                    $firstMainIdx = $i;
                    break;
                }
            }
            if ($firstMainIdx !== null && $firstMainIdx > 0) {
                $mainComp = $data['components'][$firstMainIdx];
                array_splice($data['components'], $firstMainIdx, 1);
                array_unshift($data['components'], $mainComp);
            }
            foreach ($data['components'] as $i => &$c) {
                $c['is_main'] = ($i === 0) ? 1 : 0;
                if ($i === 0) {
                    $c['anchor_mode'] = 'custom';
                    $c['cl']          = 0.0;
                    $c['start_idx']   = 0;
                    $c['widths']      = [];
                    $c['gauges']      = [];
                }
            }
            unset($c);
        }

        $ns = $decoded['non_ss'] ?? [];
        if (is_array($ns)) {
            $nsGeomBlank = $this->isBlankValue($ns['start_x'] ?? null)
                && $this->isBlankValue($ns['width'] ?? null)
                && $this->isBlankValue($ns['gauge'] ?? null);

            $data['non_ss'] = [
                'enabled'  => !empty($ns['enabled']) ? 1 : 0,
                'is_blank' => $nsGeomBlank,
                'name'     => trim((string)($ns['name'] ?? 'Non SS')),
                'code_no'  => trim((string)($ns['code_no'] ?? '')),
                'compd'    => trim((string)($ns['compd'] ?? '')),
                'length'   => (float)($ns['length'] ?? 0),
                'no'       => (int)($ns['no'] ?? 0),
                'grav'     => (float)($ns['grav'] ?? 0),
                'start_x'  => (float)($ns['start_x'] ?? 0),
                'width'    => (float)($ns['width'] ?? 0),
                'gauge'    => (float)($ns['gauge'] ?? 0),
            ];
        }

        return $data;
    }

    /** Template default Non-Staining Sheet kosong */
    private function defaultNonSs(int $enabled = 0): array
    {
        return [
            'enabled' => $enabled, 'name' => 'Non SS', 'code_no' => '', 'compd' => '',
            'length' => '', 'no' => '', 'grav' => '', 'start_x' => '', 'width' => '', 'gauge' => '',
        ];
    }

    /** Template state kosong Black Sidewall (Total 10 segmen, RC 4 segmen, BEC 3 segmen) */
    private function defaultBlackState(): array
    {
        return [
            'sidewall_type' => 'black',
            'meta'          => ['die_no' => '', 'code_no' => ''],
            'segments'      => array_fill(0, 10, ''),
            'gauges'        => array_fill(0, 11, ''),
            'components'    => [
                [
                    'name' => 'BSW', 'code_no' => '', 'compd' => '',
                    'length' => '', 'no' => '', 'grav' => '', 'is_main' => 1,
                    'anchor_mode' => 'custom', 'cl' => '', 'start_idx' => 0,
                    'widths' => [], 'gauges' => [],
                ],
                [
                    'name' => 'RimCushion', 'code_no' => '', 'compd' => '',
                    'length' => '', 'no' => '', 'grav' => '', 'is_main' => 0,
                    'anchor_mode' => 'right_cl', 'cl' => '', 'start_idx' => 0,
                    'widths' => [], 'gauges' => array_fill(0, 5, ''),
                ],
                [
                    'name' => 'BEC', 'code_no' => '', 'compd' => '',
                    'length' => '', 'no' => '', 'grav' => '', 'is_main' => 0,
                    'anchor_mode' => 'left', 'cl' => '', 'start_idx' => 0,
                    'widths' => [], 'gauges' => array_fill(0, 4, ''),
                ],
            ],
            'non_ss' => $this->defaultNonSs(0),
        ];
    }

    /** Template state kosong White Sidewall (Total 10 segmen, WSW 5, RC 4, BEC 3) */
    private function defaultWhiteState(): array
    {
        return [
            'sidewall_type' => 'white',
            'meta'          => ['die_no' => '', 'code_no' => ''],
            'segments'      => array_fill(0, 10, ''),
            'gauges'        => array_fill(0, 11, ''),
            'components'    => [
                [
                    'name' => 'SW', 'code_no' => '', 'compd' => '',
                    'length' => '', 'no' => '', 'grav' => '', 'is_main' => 1,
                    'anchor_mode' => 'custom', 'cl' => '', 'start_idx' => 0,
                    'widths' => [], 'gauges' => [],
                ],
                [
                    'name' => 'WSW', 'code_no' => '', 'compd' => '',
                    'length' => '', 'no' => '', 'grav' => '', 'is_main' => 0,
                    'anchor_mode' => 'grid', 'cl' => '', 'start_idx' => 2,
                    'widths' => [], 'gauges' => array_fill(0, 6, ''),
                ],
                [
                    'name' => 'RimCushion', 'code_no' => '', 'compd' => '',
                    'length' => '', 'no' => '', 'grav' => '', 'is_main' => 0,
                    'anchor_mode' => 'right_cl', 'cl' => '', 'start_idx' => 0,
                    'widths' => [], 'gauges' => array_fill(0, 5, ''),
                ],
                [
                    'name' => 'BEC', 'code_no' => '', 'compd' => '',
                    'length' => '', 'no' => '', 'grav' => '', 'is_main' => 0,
                    'anchor_mode' => 'left', 'cl' => '', 'start_idx' => 0,
                    'widths' => [], 'gauges' => array_fill(0, 4, ''),
                ],
            ],
            'non_ss' => $this->defaultNonSs(1),
        ];
    }
}