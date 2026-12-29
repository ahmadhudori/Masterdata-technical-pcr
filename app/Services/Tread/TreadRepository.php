<?php

declare(strict_types=1);

namespace App\Services\Tread;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * ============================================================================
 * REPOSITORY: TreadRepository
 * ============================================================================
 * Menangani seluruh query database untuk modul Die Tread:
 * - Tabel Header : table_tread_spec       (1 baris per DIE NO. + CODE NO.)
 * - Tabel Detail : table_tread_spec_compd (daftar compound aktif per spec_id)
 */
class TreadRepository
{
    /** Memformat nilai timestamp dari DB ke string Y-m-d H:i (kompatibel SQL Server & MySQL) */
    private function formatDateTime(mixed $value): string
    {
        if ($value === null || $value === '') return '';
        try {
            return Carbon::parse((string)$value)->format('Y-m-d H:i');
        } catch (\Throwable) {
            return substr((string)$value, 0, 16);
        }
    }

    /** Escape wildcard LIKE sesuai driver database (sqlsrv vs mysql/lainnya) */
    private function escapeLikePrefix(string $prefix): string
    {
        if (DB::getDriverName() === 'sqlsrv') {
            return str_replace(['[', '%', '_'], ['[[]', '[%]', '[_]'], $prefix);
        }

        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $prefix);
    }

    /**
     * Menghitung sidik jari (SHA-256) kanonik dari geometri kontur Tread.
     * Hanya mencakup bentuk & ketebalan kontur (tidak termasuk COMPD/GRAV/LENGTH/Marking).
     */
    public function computeContourHash(array $data): string
    {
        $fmt3       = static fn(float $v): string => number_format(round($v, 3), 3, '.', '');
        $treadType  = (($data['tread_type'] ?? 'symmetric') === 'asymmetric') ? 'asymmetric' : 'symmetric';
        $isSym      = ($treadType === 'symmetric');
        $utEn       = !empty($data['ut_enabled']) ? 1 : 0;
        $baseEn     = !empty($data['base_enabled']) ? 1 : 0;
        $wtEn       = !empty($data['wt_enabled']) ? 1 : 0;
        $crownStop  = $wtEn ? max(0, (int)($data['crown_stop'] ?? 0)) : 0;
        $wingSame   = $isSym ? 1 : (!empty($data['wing_same']) ? 1 : 0);
        $wtBotR     = $wtEn ? max(0.0, (float)($data['wt_bottom_r'] ?? 0)) : 0.0;
        $wtBotL     = $wtEn ? ($wingSame ? $wtBotR : max(0.0, (float)($data['wt_bottom_l'] ?? 0))) : 0.0;
        $wtTipGa    = $wtEn ? max(0.0, (float)($data['wt_tip_ga'] ?? 0)) : 0.0;

        $segs   = array_values(array_map('floatval', $data['segments'] ?? []));
        $capGas = array_values(array_map('floatval', $data['cap_gas'] ?? []));
        $nSeg   = count($segs);

        // Normalisasi titik CAP GA di luar area Crown (zona WT) ke 0 agar tidak memicu false mismatch
        $hasWingR = $wtEn && $crownStop > 0;
        $hasWingL = !$isSym && $wtEn && $crownStop > 0;
        $idxShL   = $hasWingL ? $crownStop : 0;
        $idxShR   = $hasWingR ? max(0, $nSeg - $crownStop) : $nSeg;

        $cleanCapGas = [];
        foreach ($capGas as $i => $cg) {
            $inCrown       = ($i >= $idxShL && $i <= $idxShR);
            $cleanCapGas[] = $fmt3($inCrown ? max(0.0, $cg) : 0.0);
        }

        $ant   = $data['antenna'] ?? [];
        $antEn = !empty($ant['enabled']) ? 1 : 0;

        $canonical = [
            'tread_type' => $treadType,
            'ut'         => [$utEn, $fmt3($utEn ? max(0.0, (float)($data['ut_ga'] ?? 0)) : 0.0)],
            'base'       => [$baseEn, $fmt3($baseEn ? max(0.0, (float)($data['base_ga'] ?? 0)) : 0.0)],
            'wt'         => [$wtEn, $crownStop, $fmt3($wtBotR), $fmt3($wtBotL), $fmt3($wtTipGa)],
            'antenna'    => $antEn
                ? [1, (($ant['mode'] ?? 'merge_ut') === 'standalone') ? 'standalone' : 'merge_ut', $fmt3((float)($ant['offset_cl'] ?? 0)), $fmt3(max(0.0, (float)($ant['width'] ?? 0)))]
                : [0],
            'segments'   => array_map($fmt3, $segs),
            'cap_gas'    => $cleanCapGas,
        ];

        return hash('sha256', (string)json_encode($canonical));
    }

    /** Menyusun ringkasan singkat posisi marking untuk kolom marking_summary */
    private function buildMarkingSummary(array $calcResult): string
    {
        $mk = $calcResult['marking'] ?? [];
        if (empty($mk['enabled']) || empty($mk['slots'])) return '';

        $parts = [];
        foreach ($mk['slots'] as $s) {
            $cum     = rtrim(rtrim(number_format((float)($s['cum_cl'] ?? 0), 1, '.', ''), '0'), '.');
            $parts[] = ($s['color'] ?? '') . ' ' . $cum;
        }
        $sideTag = (($mk['side'] ?? 'right') === 'left') ? 'Kiri CL' : 'Kanan CL';

        return mb_substr(implode(' / ', $parts) . " ({$sideTag})", 0, 150);
    }

    /** Mengambil daftar ringkas spesifikasi Tread untuk modal Find (maksimal 200 baris) */
    public function listSpecs(string $keyword = '', string $treadType = '', int $limit = 100): array
    {
        $safeLimit = max(1, min(200, $limit));
        $kw        = trim($keyword);

        $query = DB::table('table_tread_spec as h')->select([
            'h.id',
            'h.tread_type',
            'h.die_no',
            'h.code_no',
            'h.cap_extruder',
            'h.comp_count',
            'h.total_width_mm',
            'h.total_area_cm2',
            'h.total_weight_kg',
            'h.marking_summary',
            'h.updated_at',
        ]);

        if ($kw !== '') {
            $like = '%' . $kw . '%';
            $query->where(function ($q) use ($like) {
                $q->where('h.die_no', 'LIKE', $like)
                    ->orWhere('h.code_no', 'LIKE', $like)
                    ->orWhere('h.marking_summary', 'LIKE', $like)
                    ->orWhereExists(function ($sub) use ($like) {
                        $sub->select(DB::raw(1))
                            ->from('table_tread_spec_compd as d')
                            ->whereColumn('d.spec_id', 'h.id')
                            ->where('d.compd_code', 'LIKE', $like);
                    });
            });
        }

        if ($treadType === 'symmetric' || $treadType === 'asymmetric') {
            $query->where('h.tread_type', $treadType);
        }

        if ($kw !== '') {
            $query->orderBy('h.die_no', 'asc')->orderBy('h.code_no', 'asc')->orderBy('h.id', 'desc');
        } else {
            $query->orderBy('h.updated_at', 'desc')->orderBy('h.die_no', 'asc')->orderBy('h.id', 'desc');
        }

        return $query->limit($safeLimit)->get()
            ->map(function ($row): array {
                $arr                   = (array)$row;
                $arr['updated_at_str'] = $this->formatDateTime($row->updated_at ?? null);
                unset($arr['updated_at']);
                return $arr;
            })
            ->all();
    }

    /** Menghitung nomor revisi DIE NO. berikutnya (contoh: TTA3328-2 -> TTA3328-3) */
    public function getNextRevisionDieNo(string $dieNo): string
    {
        $clean = trim($dieNo);
        if ($clean === '') return '';

        if (preg_match('/^(.+)-(\d+)$/', $clean, $m)) {
            $prefix   = $m[1];
            $startRev = (int)$m[2];
        } else {
            $prefix   = $clean;
            $startRev = 0;
        }

        $escapedPrefix = $this->escapeLikePrefix($prefix);

        $existingDies = DB::table('table_tread_spec')
            ->where('die_no', 'LIKE', $escapedPrefix . '-%')
            ->pluck('die_no');

        $maxRev  = $startRev;
        $pattern = '/^' . preg_quote($prefix, '/') . '-(\d+)$/i';

        foreach ($existingDies as $existingDie) {
            if (preg_match($pattern, trim((string)$existingDie), $rm)) {
                $maxRev = max($maxRev, (int)$rm[1]);
            }
        }

        return strtoupper($prefix) . '-' . ($maxRev + 1);
    }

    /** Mengambil detail lengkap 1 spesifikasi Tread beserta seluruh compound penyusunnya */
    public function getSpecById(int $id): ?array
    {
        $hdr = DB::table('table_tread_spec')
            ->where('id', $id)
            ->first();

        if (!$hdr) return null;

        $compRows = DB::table('table_tread_spec_compd')
            ->where('spec_id', $id)
            ->orderBy('sort_order', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        $codeNo    = (string)$hdr->code_no;
        $compounds = [];
        foreach (['ant', 'base', 'cap', 'ut', 'wt'] as $k) {
            $compounds[$k] = [
                'code_no' => $codeNo,
                'compd'   => '',
                'length'  => '',
                'no'      => 1,
                'grav'    => '',
            ];
        }

        foreach ($compRows as $r) {
            $key = (string)$r->comp_key;
            if (!isset($compounds[$key])) continue;

            $lenVal          = (float)$r->length_mm;
            $qtyVal          = (int)$r->qty_no;
            $grvVal          = (float)$r->grav;
            $compounds[$key] = [
                'code_no' => (string)($r->code_no ?: $codeNo),
                'compd'   => (string)$r->compd_code,
                'length'  => $lenVal > 0 ? $lenVal : '',
                'no'      => $qtyVal > 0 ? $qtyVal : 1,
                'grav'    => $grvVal > 0 ? number_format($grvVal, 3, '.', '') : '',
            ];
        }

        $segments = json_decode((string)$hdr->segments_json, true);
        $capGas   = json_decode((string)$hdr->cap_gas_json, true);
        $marking  = json_decode((string)($hdr->marking_json ?? ''), true);
        $dieNo    = (string)$hdr->die_no;
        $tType    = ((string)$hdr->tread_type === 'asymmetric') ? 'asymmetric' : 'symmetric';

        $utEn   = !empty($hdr->ut_enabled) ? 1 : 0;
        $baseEn = !empty($hdr->base_enabled) ? 1 : 0;
        $wtEn   = !empty($hdr->wt_enabled) ? 1 : 0;
        $antEn  = !empty($hdr->antenna_enabled) ? 1 : 0;

        return [
            'record_id'    => (int)$hdr->id,
            'updated_at'   => $this->formatDateTime($hdr->updated_at ?? null),
            'next_die_no'  => $this->getNextRevisionDieNo($dieNo),
            'tread_type'   => $tType,
            'meta'         => [
                'die_no'       => $dieNo,
                'code_no'      => $codeNo,
                'cap_extruder' => ((string)$hdr->cap_extruder === '150') ? '150' : '200',
            ],
            'ut_enabled'   => $utEn,
            'ut_ga'        => $utEn && (float)$hdr->ut_ga > 0 ? (float)$hdr->ut_ga : '',
            'base_enabled' => $baseEn,
            'base_ga'      => $baseEn && (float)$hdr->base_ga > 0 ? (float)$hdr->base_ga : '',
            'wt_enabled'   => $wtEn,
            'crown_stop'   => (int)$hdr->crown_stop,
            'wing_same'    => !empty($hdr->wing_same) ? 1 : 0,
            'wt_bottom_r'  => $wtEn && (float)$hdr->wt_bottom_r > 0 ? (float)$hdr->wt_bottom_r : '',
            'wt_bottom_l'  => $wtEn && (float)$hdr->wt_bottom_l > 0 ? (float)$hdr->wt_bottom_l : '',
            'wt_tip_ga'    => (float)$hdr->wt_tip_ga,
            'segments'     => is_array($segments) ? array_map('floatval', $segments) : [],
            'cap_gas'      => is_array($capGas) ? array_map('floatval', $capGas) : [],
            'antenna'      => [
                'enabled'   => $antEn,
                'mode'      => ((string)$hdr->antenna_mode === 'standalone') ? 'standalone' : 'merge_ut',
                'offset_cl' => $antEn ? (float)$hdr->antenna_offset_cl : '',
                'width'     => $antEn && (float)$hdr->antenna_width > 0 ? (float)$hdr->antenna_width : '',
            ],
            'marking'      => is_array($marking) ? $marking : [
                'enabled' => !empty($hdr->marking_enabled) ? 1 : 0,
                'side'    => ((string)$hdr->marking_side === 'left') ? 'left' : 'right',
                'slots'   => [
                    ['distance' => '', 'color' => 'MERAH'],
                    ['distance' => '', 'color' => 'ORANGE'],
                    ['distance' => '', 'color' => 'HIJAU'],
                ],
                'groove'  => [
                    'enabled' => 1,
                    'width'   => '',
                    'slots'   => [['distance' => ''], ['distance' => '']],
                ],
            ],
            'compounds'    => $compounds,
        ];
    }

    /** Memecah DIE NO. menjadi prefix seri dan nomor revisi (wajib format PREFIX-ANGKA, misal TTA3328-0) */
    private function parseDieNo(string $dieNo): ?array
    {
        if (!preg_match('/^(.+)-(\d+)$/', trim($dieNo), $m)) {
            return null;
        }

        return [
            'prefix' => strtoupper(trim($m[1])),
            'rev'    => (int)$m[2],
        ];
    }

    /** Menyusun tanda tangan daftar COMP'D aktif dari payload input untuk deteksi perubahan compound */
    private function computeCompSignatureFromCalc(array $calcResult): string
    {
        $parts = [];
        foreach (($calcResult['table_rows'] ?? []) as $row) {
            $key     = strtolower(trim((string)($row['key'] ?? '')));
            $compd   = strtoupper(trim((string)($row['compd'] ?? '')));
            $parts[] = "{$key}:{$compd}";
        }
        sort($parts);

        return implode('|', $parts);
    }

    /** Mengambil tanda tangan daftar COMP'D dari 1 spec_id yang sudah tersimpan di DB */
    private function getCompSignatureBySpecId(int $specId): string
    {
        $rows = DB::table('table_tread_spec_compd')
            ->select(['comp_key', 'compd_code'])
            ->where('spec_id', $specId)
            ->get();

        $parts = [];
        foreach ($rows as $r) {
            $key     = strtolower(trim((string)$r->comp_key));
            $compd   = strtoupper(trim((string)$r->compd_code));
            $parts[] = "{$key}:{$compd}";
        }
        sort($parts);

        return implode('|', $parts);
    }

    /** Menyisipkan 1 baris header + detail compound ke DB (dipanggil di dalam DB::transaction) */
    private function insertSpecRecord(array $data, array $calcResult, string $contourHash, Carbon $now): int
    {
        $dieNo  = strtoupper(trim((string)($data['meta']['die_no'] ?? '')));
        $codeNo = strtoupper(trim((string)($data['meta']['code_no'] ?? '')));
        $tType          = (($data['tread_type'] ?? 'symmetric') === 'asymmetric') ? 'asymmetric' : 'symmetric';
        $tableRows      = array_values($calcResult['table_rows'] ?? []);
        $markingSummary = $this->buildMarkingSummary($calcResult);
        $ant            = $data['antenna'] ?? [];
        $mk             = $data['marking'] ?? [];

        $specId = (int)DB::table('table_tread_spec')->insertGetId([
            'tread_type'        => $tType,
            'die_no'            => $dieNo,
            'code_no'           => $codeNo,
            'cap_extruder'      => (string)($data['meta']['cap_extruder'] ?? '200'),
            'comp_count'        => count($tableRows),
            'total_width_mm'    => round((float)$calcResult['total_width'], 2),
            'crown_width_mm'    => round((float)$calcResult['crown_width'], 2),
            'ut_width_mm'       => round((float)$calcResult['ut_width'], 2),
            'base_width_mm'     => round((float)$calcResult['base_width'], 2),
            'total_area_cm2'    => round((float)$calcResult['total_area_cm2'], 3),
            'total_weight_kg'   => round((float)$calcResult['total_weight_kg'], 3),
            'ut_enabled'        => !empty($data['ut_enabled']) ? 1 : 0,
            'ut_ga'             => round((float)($data['ut_ga'] ?? 0), 2),
            'base_enabled'      => !empty($data['base_enabled']) ? 1 : 0,
            'base_ga'           => round((float)($data['base_ga'] ?? 0), 2),
            'wt_enabled'        => !empty($data['wt_enabled']) ? 1 : 0,
            'crown_stop'        => (int)($data['crown_stop'] ?? 0),
            'wing_same'         => !empty($data['wing_same']) ? 1 : 0,
            'wt_bottom_r'       => round((float)($data['wt_bottom_r'] ?? 0), 2),
            'wt_bottom_l'       => round((float)($data['wt_bottom_l'] ?? 0), 2),
            'wt_tip_ga'         => round((float)($data['wt_tip_ga'] ?? 0), 2),
            'antenna_enabled'   => !empty($ant['enabled']) ? 1 : 0,
            'antenna_mode'      => (string)($ant['mode'] ?? 'merge_ut'),
            'antenna_offset_cl' => round((float)($ant['offset_cl'] ?? 0), 2),
            'antenna_width'     => round((float)($ant['width'] ?? 0), 2),
            'marking_enabled'   => !empty($mk['enabled']) ? 1 : 0,
            'marking_side'      => (($mk['side'] ?? 'right') === 'left') ? 'left' : 'right',
            'marking_summary'   => $markingSummary,
            'contour_hash'      => $contourHash,
            'segments_json'     => json_encode(array_values($data['segments'] ?? []), JSON_UNESCAPED_UNICODE),
            'cap_gas_json'      => json_encode(array_values($data['cap_gas'] ?? []), JSON_UNESCAPED_UNICODE),
            'marking_json'      => json_encode($mk, JSON_UNESCAPED_UNICODE),
            'created_at'        => $now,
            'updated_at'        => $now,
        ]);

        $detailRows = [];
        foreach ($tableRows as $idx => $row) {
            $detailRows[] = [
                'spec_id'      => $specId,
                'sort_order'   => $idx,
                'comp_key'     => (string)($row['key'] ?? ''),
                'comp_name'    => (string)($row['name'] ?? ''),
                'code_no'      => (string)($row['code_no'] ?? $codeNo),
                'compd_code'   => (string)($row['compd'] ?? ''),
                'length_mm'    => round((float)($row['length'] ?? 0), 2),
                'qty_no'       => (int)($row['no'] ?? 1),
                'grav'         => round((float)($row['grav'] ?? 0), 4),
                'width_mm'     => round((float)($row['width_mm'] ?? 0), 2),
                'sec_area_cm2' => round((float)($row['sec_area_cm2'] ?? 0), 3),
                'volume_cc'    => round((float)($row['volume_cc'] ?? 0), 3),
                'weight_kg'    => round((float)($row['weight_kg'] ?? 0), 3),
            ];
        }

        if (!empty($detailRows)) {
            DB::table('table_tread_spec_compd')->insert($detailRows);
        }

        return $specId;
    }

    /**
     * Menyimpan spesifikasi Tread (Header + Detail) dengan aturan validasi revisi manual:
     * 1. Format DIE NO. wajib PREFIX-ANGKA; DIE baru wajib berakhiran -0.
     * 2. Perubahan COMP'D wajib menggunakan DIE NO. baru (-0).
     * 3. Perubahan kontur pada seri DIE sama wajib menaikkan revisi secara manual.
     * 4. Kenaikan revisi pada DIE yang dipakai multi CODE NO. meminta konfirmasi propagasi.
     */
    public function saveSpec(
        array $data,
        array $calcResult,
        bool $forceDuplicateContour = false,
        bool $propagateRevision = false
    ): array {
        $dieNo  = strtoupper(trim((string)($data['meta']['die_no'] ?? '')));
        $codeNo = strtoupper(trim((string)($data['meta']['code_no'] ?? '')));
        $tType  = (($data['tread_type'] ?? 'symmetric') === 'asymmetric') ? 'asymmetric' : 'symmetric';

        if ($dieNo === '') {
            throw new InvalidArgumentException('DIE NO. wajib diisi.');
        }
        if ($codeNo === '') {
            throw new InvalidArgumentException('CODE NO. wajib diisi.');
        }
        if (!empty($calcResult['errors'])) {
            throw new InvalidArgumentException('Data belum dapat disimpan karena masih ada error validasi kontur.');
        }

        // 1. Validasi format DIE NO. wajib PREFIX-ANGKA (misal TTA3328-0)
        $parsed = $this->parseDieNo($dieNo);
        if (!$parsed) {
            throw new InvalidArgumentException(
                "Format DIE NO. '{$dieNo}' tidak valid. Wajib menggunakan akhiran revisi angka, contoh: '{$dieNo}-0'."
            );
        }

        $prefix      = $parsed['prefix'];
        $rev         = $parsed['rev'];
        $contourHash = $this->computeContourHash($data);
        $compSig     = $this->computeCompSignatureFromCalc($calcResult);

        // 2. Cek duplikasi pasangan unik (DIE NO. + CODE NO.)
        $pairExists = DB::table('table_tread_spec')
            ->where('die_no', $dieNo)
            ->where('code_no', $codeNo)
            ->exists();

        if ($pairExists) {
            $nextRev = $this->getNextRevisionDieNo($dieNo);
            throw new InvalidArgumentException(
                "DIE NO. '{$dieNo}' dengan CODE NO. '{$codeNo}' sudah ada. Jika ada perubahan GA & Lebar, naikkan revisi menjadi '{$nextRev}'."
            );
        }

        // 3. Ambil seluruh record pada seri prefix yang sama untuk cek aturan -0, COMP'D, & kontur
        $escapedPrefix = $this->escapeLikePrefix($prefix);
        $seriesRows    = DB::table('table_tread_spec')
            ->select(['id', 'die_no', 'code_no', 'contour_hash'])
            ->where('die_no', 'LIKE', $escapedPrefix . '-%')
            ->get()
            ->filter(function ($r) use ($prefix): bool {
                $p = $this->parseDieNo((string)$r->die_no);
                return $p !== null && $p['prefix'] === $prefix;
            })
            ->values();

        $siblingIdsToPropagate = [];

        if ($seriesRows->isEmpty()) {
            // Seri DIE benar-benar baru -> wajib diawali -0
            if ($rev !== 0) {
                throw new InvalidArgumentException(
                    "DIE NO. baru wajib diawali revisi '-0'. Gunakan '{$prefix}-0' sebagai revisi awal."
                );
            }

            // Cek apakah kontur identik sudah dipakai DIE NO. lain -> minta konfirmasi 409
            if (!$forceDuplicateContour) {
                $dupContourRow = DB::table('table_tread_spec')
                    ->select(['die_no', 'code_no'])
                    ->where('contour_hash', $contourHash)
                    ->where('die_no', '!=', $dieNo)
                    ->first();

                if ($dupContourRow) {
                    return [
                        'confirm_duplicate_contour' => true,
                        'existing_die_no'           => (string)$dupContourRow->die_no,
                        'existing_code_no'          => (string)$dupContourRow->code_no,
                        'message'                   => "Profil lebar & GA kontur ini identik dengan DIE NO. '{$dupContourRow->die_no}' (CODE NO. {$dupContourRow->code_no}). Jika memang berbeda COMP'D dan memakai DIE NO. baru '{$dieNo}', pilih Tetap Simpan.",
                    ];
                }
            }
        } else {
            // Seri DIE sudah pernah ada di database
            $maxRev     = -1;
            $latestRow  = null;
            $sameDieRow = null;

            foreach ($seriesRows as $r) {
                $p = $this->parseDieNo((string)$r->die_no);
                if ($p && $p['rev'] > $maxRev) {
                    $maxRev    = $p['rev'];
                    $latestRow = $r;
                }
                if (strcasecmp(trim((string)$r->die_no), $dieNo) === 0) {
                    $sameDieRow = $r;
                }
            }

            // Cek kesamaan daftar COMP'D terhadap referensi seri ini
            $refRow     = $sameDieRow ?? $latestRow;
            $refCompSig = $this->getCompSignatureBySpecId((int)$refRow->id);
            if ($refCompSig !== '' && $refCompSig !== $compSig) {
                throw new InvalidArgumentException(
                    "Daftar COMP'D berbeda dari DIE NO. '{$refRow->die_no}'. Perubahan COMP'D harus menggunakan DIE NO. baru."
                );
            }

            if ($sameDieRow) {
                // Cegah penambahan CODE NO. baru ke revisi lama jika sudah ada revisi lebih baru
                if ($rev < $maxRev) {
                    throw new InvalidArgumentException(
                        "DIE NO. '{$dieNo}' bukan revisi terakhir. Revisi terakhir seri '{$prefix}' adalah '{$prefix}-{$maxRev}', gunakan revisi terakhir tersebut."
                    );
                }

                // Memakai DIE NO. yang sudah ada untuk CODE NO. lain -> kontur wajib identik
                if ((string)$sameDieRow->contour_hash !== '' && (string)$sameDieRow->contour_hash !== $contourHash) {
                    $nextRev = $this->getNextRevisionDieNo($dieNo);
                    throw new InvalidArgumentException(
                        "Kontur berubah dari DIE NO. '{$dieNo}' (CODE NO. {$sameDieRow->code_no}). Naikkan revisi DIE NO. menjadi '{$nextRev}'."
                    );
                }
            } else {
                // Menyimpan nomor revisi baru pada seri yang sudah ada
                $expectedRev = $maxRev + 1;
                if ($rev !== $expectedRev) {
                    throw new InvalidArgumentException(
                        "Revisi terakhir untuk seri '{$prefix}' adalah '{$prefix}-{$maxRev}'. Gunakan '{$prefix}-{$expectedRev}' untuk revisi berikutnya."
                    );
                }

                if ($latestRow && (string)$latestRow->contour_hash === $contourHash) {
                    throw new InvalidArgumentException(
                        "Profil kontur & COMP'D masih sama dengan revisi terakhir '{$latestRow->die_no}'. Tidak perlu naik revisi — gunakan '{$latestRow->die_no}'."
                    );
                }

                // Cek CODE NO. lain yang masih memakai revisi terakhir (sebelum naik revisi ini)
                $prevDieNo   = (string)$latestRow->die_no;
                $siblingRows = $seriesRows->filter(
                    static fn($r): bool => strcasecmp(trim((string)$r->die_no), $prevDieNo) === 0
                        && strcasecmp(trim((string)$r->code_no), $codeNo) !== 0
                )->values();

                if ($siblingRows->isNotEmpty()) {
                    $siblingCodes = $siblingRows->pluck('code_no')->unique()->values()->all();
                    if (!$propagateRevision) {
                        return [
                            'confirm_propagate_revision' => true,
                            'prev_die_no'                => $prevDieNo,
                            'new_die_no'                 => $dieNo,
                            'sibling_codes'              => $siblingCodes,
                            'message'                    => "DIE NO. revisi sebelumnya ('{$prevDieNo}') juga dipakai oleh CODE NO.: " . implode(', ', $siblingCodes) . ". Ikut naikkan revisi semua CODE NO. tersebut ke '{$dieNo}'? (Length & Marking masing-masing tetap sama.)",
                        ];
                    }

                    $siblingIdsToPropagate = $siblingRows->pluck('id')->map(static fn($v): int => (int)$v)->all();
                }
            }
        }

        $now             = now();
        $propagatedCodes = [];

        $savedId = DB::transaction(function () use ($data, $calcResult, $contourHash, $now, $siblingIdsToPropagate, $dieNo, &$propagatedCodes) {
            $primaryId = $this->insertSpecRecord($data, $calcResult, $contourHash, $now);

            // Propagasi revisi baru ke CODE NO. lain yang memakai revisi sebelumnya
            foreach ($siblingIdsToPropagate as $sibId) {
                $sibSpec = $this->getSpecById($sibId);
                if (!$sibSpec) continue;

                $sibCode = trim((string)($sibSpec['meta']['code_no'] ?? ''));
                if ($sibCode === '') continue;

                // Cek jaga-jaga agar tidak duplikat
                $already = DB::table('table_tread_spec')
                    ->where('die_no', $dieNo)
                    ->where('code_no', $sibCode)
                    ->exists();
                if ($already) continue;

                $sibPayload                    = $data;
                $sibPayload['meta']['die_no']  = $dieNo;
                $sibPayload['meta']['code_no'] = $sibCode;
                $sibPayload['marking']         = $sibSpec['marking'] ?? $data['marking'];

                foreach (['ant', 'base', 'cap', 'ut', 'wt'] as $ck) {
                    $origComp                           = $sibSpec['compounds'][$ck] ?? [];
                    $sibPayload['compounds'][$ck]['code_no'] = $sibCode;
                    if (!empty($origComp['length']) && (float)$origComp['length'] > 0) {
                        $sibPayload['compounds'][$ck]['length'] = (float)$origComp['length'];
                    }
                    if (!empty($origComp['no']) && (int)$origComp['no'] > 0) {
                        $sibPayload['compounds'][$ck]['no'] = (int)$origComp['no'];
                    }
                }

                $sibCalc = TreadEngine::calculate($sibPayload);
                if (empty($sibCalc['errors'])) {
                    $this->insertSpecRecord($sibPayload, $sibCalc, $contourHash, $now);
                    $propagatedCodes[] = $sibCode;
                }
            }

            return $primaryId;
        });

        return [
            'confirm_duplicate_contour'  => false,
            'confirm_propagate_revision' => false,
            'saved'                      => [
                'id'               => $savedId,
                'tread_type'       => $tType,
                'die_no'           => $dieNo,
                'code_no'          => $codeNo,
                'next_die_no'      => $this->getNextRevisionDieNo($dieNo),
                'propagated_codes' => $propagatedCodes,
                'saved_at'         => $now->format('Y-m-d H:i'),
            ],
        ];
    }

    /** Menghapus 1 record spesifikasi Tread (detail compound ikut terhapus via cascade) */
    public function deleteSpec(int $id): bool
    {
        return DB::table('table_tread_spec')->where('id', $id)->delete() > 0;
    }
}