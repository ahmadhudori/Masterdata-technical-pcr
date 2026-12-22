<?php

declare(strict_types=1);

namespace App\Services\Sidewall;

use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * ============================================================================
 * REPOSITORY: SidewallRepository
 * ============================================================================
 * Menangani seluruh query database SQL Server untuk modul Die Sidewall:
 * - Tabel Header : TMSW_SPEC      (1 baris per DIE NO. + tipe Black/White)
 * - Tabel Detail : TMSW_SPEC_COMP (daftar compound penyusun per spec_id)
 */
class SidewallRepository
{
    /** Mengambil daftar ringkas spesifikasi untuk modal Find (maksimal 200 baris) */
    public function listSpecs(string $keyword = '', string $type = '', int $limit = 100): array
    {
        $safeLimit = max(1, min(200, $limit));
        $kw        = trim($keyword);

        $query = DB::table('TMSW_SPEC as h')->select([
            'h.id',
            'h.sidewall_type',
            'h.die_no',
            'h.code_no',
            'h.assembly_name',
            'h.comp_count',
            'h.total_width_mm',
            'h.total_area_cm2',
            DB::raw('CONVERT(VARCHAR(16), h.updated_at, 120) AS updated_at_str'),
        ]);

        // Filter kata kunci pada DIE NO., CODE NO., ASSEMBLY, maupun kode COMPD detail
        if ($kw !== '') {
            $like = '%' . $kw . '%';
            $query->where(function ($q) use ($like) {
                $q->where('h.die_no', 'LIKE', $like)
                    ->orWhere('h.code_no', 'LIKE', $like)
                    ->orWhere('h.assembly_name', 'LIKE', $like)
                    ->orWhereExists(function ($sub) use ($like) {
                        $sub->select(DB::raw(1))
                            ->from('TMSW_SPEC_COMP as d')
                            ->whereColumn('d.spec_id', 'h.id')
                            ->where('d.compd_code', 'LIKE', $like);
                    });
            });
        }

        if ($type === 'black' || $type === 'white') {
            $query->where('h.sidewall_type', $type);
        }

        // Saat mencari, urutkan berdasarkan DIE NO.; jika tidak, tampilkan yang terbaru diubah
        if ($kw !== '') {
            $query->orderBy('h.die_no', 'asc')->orderBy('h.sidewall_type', 'asc')->orderBy('h.id', 'desc');
        } else {
            $query->orderBy('h.updated_at', 'desc')->orderBy('h.die_no', 'asc')->orderBy('h.sidewall_type', 'asc')->orderBy('h.id', 'desc');
        }

        return $query->limit($safeLimit)->get()
            ->map(static fn($row): array => (array)$row)
            ->all();
    }

    /** Menghitung nomor revisi DIE NO. berikutnya untuk tipe sidewall yang sama (contoh: SW511-0 -> SW511-1) */
    public function getNextRevisionDieNo(string $dieNo, string $sidewallType = 'black'): string
    {
        $clean = trim($dieNo);
        if ($clean === '') return '';

        $stype = ($sidewallType === 'white') ? 'white' : 'black';

        if (preg_match('/^(.+)-(\d+)$/', $clean, $m)) {
            $prefix   = $m[1];
            $startRev = (int)$m[2];
        } else {
            $prefix   = $clean;
            $startRev = 0;
        }

        // Escape wildcard khusus SQL Server sebelum query LIKE
        $escapedPrefix = str_replace(['[', '%', '_'], ['[[]', '[%]', '[_]'], $prefix);

        $existingDies = DB::table('TMSW_SPEC')
            ->where('die_no', 'LIKE', $escapedPrefix . '-%')
            ->where('sidewall_type', $stype)
            ->pluck('die_no');

        $maxRev  = $startRev;
        $pattern = '/^' . preg_quote($prefix, '/') . '-(\d+)$/i';

        foreach ($existingDies as $existingDie) {
            if (preg_match($pattern, trim((string)$existingDie), $rm)) {
                $maxRev = max($maxRev, (int)$rm[1]);
            }
        }

        return $prefix . '-' . ($maxRev + 1);
    }

    /** Mengambil detail lengkap 1 spesifikasi beserta seluruh compound penyusunnya */
    public function getSpecById(int $id, array $defaultNonSs): ?array
    {
        $hdr = DB::table('TMSW_SPEC')
            ->select([
                'id', 'sidewall_type', 'die_no', 'code_no',
                'outer_segments_json', 'outer_gauges_json', 'non_ss_json',
                DB::raw('CONVERT(VARCHAR(16), updated_at, 120) AS updated_at_str'),
            ])
            ->where('id', $id)
            ->first();

        if (!$hdr) return null;

        $compRows = DB::table('TMSW_SPEC_COMP')
            ->select([
                'sort_order', 'is_main', 'anchor_mode', 'cl_mm', 'start_idx',
                'comp_name', 'code_no', 'compd_code', 'length_mm', 'qty_no', 'grav',
                'widths_json', 'gauges_json',
            ])
            ->where('spec_id', $id)
            ->orderBy('sort_order', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        $components = [];
        foreach ($compRows as $r) {
            $widths = json_decode((string)($r->widths_json ?? '[]'), true);
            $gauges = json_decode((string)($r->gauges_json ?? '[]'), true);
            $lenVal = (float)$r->length_mm;
            $qtyVal = (int)$r->qty_no;
            $grvVal = (float)$r->grav;
            $clVal  = (float)$r->cl_mm;

            $components[] = [
                'name'        => (string)$r->comp_name,
                'code_no'     => (string)$r->code_no,
                'compd'       => (string)$r->compd_code,
                'length'      => $lenVal > 0 ? $lenVal : '',
                'no'          => $qtyVal > 0 ? $qtyVal : '',
                'grav'        => $grvVal > 0 ? $grvVal : '',
                'is_main'     => !empty($r->is_main) ? 1 : 0,
                'anchor_mode' => (string)$r->anchor_mode,
                'cl'          => $clVal > 0 ? $clVal : '',
                'start_idx'   => (int)$r->start_idx,
                'widths'      => is_array($widths) ? array_map('floatval', $widths) : [],
                'gauges'      => is_array($gauges) ? array_map('floatval', $gauges) : [],
            ];
        }

        $segments = json_decode((string)$hdr->outer_segments_json, true);
        $gauges   = json_decode((string)$hdr->outer_gauges_json, true);
        $nonSs    = json_decode((string)($hdr->non_ss_json ?? ''), true);
        $dieNo    = (string)$hdr->die_no;
        $stype    = ((string)$hdr->sidewall_type === 'white') ? 'white' : 'black';

        // Bersihkan flag runtime lama bila ada lalu gabungkan dengan default Non-SS
        if (is_array($nonSs)) {
            unset($nonSs['is_blank']);
            foreach (['length', 'no', 'grav', 'start_x', 'width', 'gauge'] as $numKey) {
                if (isset($nonSs[$numKey]) && (float)$nonSs[$numKey] <= 0 && empty($nonSs['enabled'])) {
                    $nonSs[$numKey] = '';
                }
            }
        }

        return [
            'record_id'     => (int)$hdr->id,
            'updated_at'    => (string)$hdr->updated_at_str,
            'next_die_no'   => $this->getNextRevisionDieNo($dieNo, $stype),
            'sidewall_type' => $stype,
            'meta'          => ['die_no' => $dieNo, 'code_no' => (string)$hdr->code_no],
            'segments'      => is_array($segments) ? array_map('floatval', $segments) : [],
            'gauges'        => is_array($gauges) ? array_map('floatval', $gauges) : [],
            'components'    => $components,
            'non_ss'        => is_array($nonSs) ? array_merge($defaultNonSs, $nonSs) : $defaultNonSs,
        ];
    }

    /** Mengambil pasangan lengkap Black + White yang memiliki DIE NO. sama untuk cetak Gabungan */
    public function getPairByDieNo(string $dieNo, array $defaultNonSs): ?array
    {
        $cleanDie = trim($dieNo);
        if ($cleanDie === '') return null;

        $rows = DB::table('TMSW_SPEC')
            ->select(['id', 'sidewall_type'])
            ->where('die_no', $cleanDie)
            ->whereIn('sidewall_type', ['black', 'white'])
            ->get()
            ->keyBy('sidewall_type');

        if (!$rows->has('black') || !$rows->has('white')) return null;

        $blackSpec = $this->getSpecById((int)$rows->get('black')->id, $defaultNonSs);
        $whiteSpec = $this->getSpecById((int)$rows->get('white')->id, $defaultNonSs);
        if (!$blackSpec || !$whiteSpec) return null;

        return ['black' => $blackSpec, 'white' => $whiteSpec];
    }

    /** Menyimpan spesifikasi baru (Header + Detail) secara atomik di dalam transaksi DB */
    public function saveSpec(array $data, array $calcResult): array
    {
        $dieNo  = trim((string)($data['meta']['die_no'] ?? ''));
        $codeNo = trim((string)($data['meta']['code_no'] ?? ''));
        $stype  = (($data['sidewall_type'] ?? 'black') === 'white') ? 'white' : 'black';

        if ($dieNo === '') throw new InvalidArgumentException('DIE NO. wajib diisi sebagai kunci penyimpanan.');
        if ($codeNo === '') throw new InvalidArgumentException('CODE NO. wajib diisi sebelum menyimpan ke database.');
        if (!empty($calcResult['errors'])) throw new InvalidArgumentException('Data belum dapat disimpan karena masih ada error validasi kontur.');

        // Cek duplikasi kunci unik (DIE NO. + sidewall_type)
        $exists = DB::table('TMSW_SPEC')->where('die_no', $dieNo)->where('sidewall_type', $stype)->exists();
        if ($exists) {
            $nextRev   = $this->getNextRevisionDieNo($dieNo, $stype);
            $typeLabel = ($stype === 'white') ? 'White Sidewall' : 'Black Sidewall';
            throw new InvalidArgumentException(
                "DIE NO. '{$dieNo}' ({$typeLabel}) sudah ada di database. Naikkan revisi menjadi '{$nextRev}' untuk menyimpan perubahan sebagai data baru."
            );
        }

        // Susun label assembly mentah untuk pencarian & daftar modal Find
        $compNames = [];
        foreach (($data['components'] ?? []) as $c) {
            $nm = trim((string)($c['name'] ?? ''));
            if ($nm !== '') $compNames[] = $nm;
        }
        $assemblyName  = implode('+', $compNames);
        $computedComps = array_values($calcResult['components'] ?? []);
        $now           = now();

        // Bersihkan flag internal 'is_blank' sebelum menyimpan JSON Non-SS ke DB
        $nonSsToStore = $data['non_ss'] ?? null;
        if (is_array($nonSsToStore)) unset($nonSsToStore['is_blank']);

        $savedId = DB::transaction(function () use ($stype, $dieNo, $codeNo, $assemblyName, $computedComps, $calcResult, $data, $nonSsToStore, $now) {
            $specId = (int)DB::table('TMSW_SPEC')->insertGetId([
                'sidewall_type'       => $stype,
                'die_no'              => $dieNo,
                'code_no'             => $codeNo,
                'assembly_name'       => $assemblyName,
                'comp_count'          => count($computedComps),
                'total_width_mm'      => round((float)$calcResult['total_width'], 2),
                'total_area_cm2'      => round((float)$calcResult['total_area_cm2'], 3),
                'show_splice_dim'     => 1,
                'color_mode'          => 0,
                'outer_segments_json' => json_encode(array_values($data['segments'] ?? []), JSON_UNESCAPED_UNICODE),
                'outer_gauges_json'   => json_encode(array_values($data['gauges'] ?? []), JSON_UNESCAPED_UNICODE),
                'non_ss_json'         => json_encode($nonSsToStore, JSON_UNESCAPED_UNICODE),
                'created_at'          => $now,
                'updated_at'          => $now,
            ]);

            $detailRows = [];
            foreach ($computedComps as $idx => $c) {
                $detailRows[] = [
                    'spec_id'      => $specId,
                    'sort_order'   => $idx,
                    'is_main'      => !empty($c['is_main']) ? 1 : 0,
                    'anchor_mode'  => (string)($c['anchor_mode'] ?? 'custom'),
                    'cl_mm'        => round((float)($c['cl'] ?? 0), 2),
                    'start_idx'    => (int)($c['start_idx'] ?? 0),
                    'comp_name'    => (string)($c['name'] ?? ''),
                    'code_no'      => (string)($c['code_no'] ?? $codeNo),
                    'compd_code'   => (string)($c['compd'] ?? ''),
                    'length_mm'    => round((float)($c['length'] ?? 0), 2),
                    'qty_no'       => (int)($c['no'] ?? 0),
                    'grav'         => round((float)($c['grav'] ?? 0), 4),
                    'width_mm'     => round((float)($c['width_mm'] ?? 0), 2),
                    'sec_area_cm2' => round((float)($c['sec_area_cm2'] ?? 0), 3),
                    'volume_cc'    => round((float)($c['volume_cc'] ?? 0), 3),
                    'weight_kg'    => round((float)($c['weight_kg'] ?? 0), 3),
                    'widths_json'  => json_encode(array_values($c['widths'] ?? []), JSON_UNESCAPED_UNICODE),
                    'gauges_json'  => json_encode(array_values($c['gauges'] ?? []), JSON_UNESCAPED_UNICODE),
                ];
            }

            if (!empty($detailRows)) DB::table('TMSW_SPEC_COMP')->insert($detailRows);

            return $specId;
        });

        return [
            'id'            => $savedId,
            'sidewall_type' => $stype,
            'die_no'        => $dieNo,
            'code_no'       => $codeNo,
            'next_die_no'   => $this->getNextRevisionDieNo($dieNo, $stype),
            'assembly_name' => $assemblyName,
            'saved_at'      => $now->format('Y-m-d H:i'),
        ];
    }

    /** Menghapus 1 record header spesifikasi (detail compound ikut terhapus via cascade) */
    public function deleteSpec(int $id): bool
    {
        return DB::table('TMSW_SPEC')->where('id', $id)->delete() > 0;
    }

    /** Mengambil data lengkap seluruh spesifikasi beserta detail compound untuk Export Excel Format B */
        public function exportSpecs(string $keyword = '', string $type = ''): array
        {
            $kw    = trim($keyword);
            $query = DB::table('TMSW_SPEC as h')->select([
                'h.id',
                'h.sidewall_type',
                'h.die_no',
                'h.code_no',
                'h.assembly_name',
                'h.comp_count',
                'h.total_width_mm',
                'h.total_area_cm2',
                'h.outer_segments_json',
                'h.outer_gauges_json',
                'h.non_ss_json',
                DB::raw('CONVERT(VARCHAR(16), h.updated_at, 120) AS updated_at_str'),
            ]);

            if ($kw !== '') {
                $like = '%' . $kw . '%';
                $query->where(function ($q) use ($like) {
                    $q->where('h.die_no', 'LIKE', $like)
                        ->orWhere('h.code_no', 'LIKE', $like)
                        ->orWhere('h.assembly_name', 'LIKE', $like)
                        ->orWhereExists(function ($sub) use ($like) {
                            $sub->select(DB::raw(1))
                                ->from('TMSW_SPEC_COMP as d')
                                ->whereColumn('d.spec_id', 'h.id')
                                ->where('d.compd_code', 'LIKE', $like);
                        });
                });
            }

            if ($type === 'black' || $type === 'white') {
                $query->where('h.sidewall_type', $type);
            }

            $headers = $query->orderBy('h.die_no', 'asc')
                ->orderBy('h.sidewall_type', 'asc')
                ->orderBy('h.id', 'asc')
                ->get();

            if ($headers->isEmpty()) return [];

            // Ambil seluruh detail compound secara batch (chunk 500 untuk batas parameter SQL Server)
            $specIds      = $headers->pluck('id')->map(static fn($v): int => (int)$v)->all();
            $compsBySpec  = [];
            foreach (array_chunk($specIds, 500) as $idChunk) {
                $rows = DB::table('TMSW_SPEC_COMP')
                    ->select([
                        'spec_id', 'sort_order', 'is_main', 'anchor_mode', 'cl_mm', 'start_idx',
                        'comp_name', 'code_no', 'compd_code', 'length_mm', 'qty_no', 'grav',
                        'width_mm', 'sec_area_cm2', 'volume_cc', 'weight_kg', 'widths_json', 'gauges_json',
                    ])
                    ->whereIn('spec_id', $idChunk)
                    ->orderBy('sort_order', 'asc')
                    ->orderBy('id', 'asc')
                    ->get();

                foreach ($rows as $r) {
                    $sid    = (int)$r->spec_id;
                    $widths = json_decode((string)($r->widths_json ?? '[]'), true);
                    $gauges = json_decode((string)($r->gauges_json ?? '[]'), true);

                    $compsBySpec[$sid][] = [
                        'is_main'      => !empty($r->is_main) ? 1 : 0,
                        'anchor_mode'  => (string)$r->anchor_mode,
                        'cl_mm'        => (float)$r->cl_mm,
                        'start_idx'    => (int)$r->start_idx,
                        'comp_name'    => (string)$r->comp_name,
                        'code_no'      => (string)$r->code_no,
                        'compd_code'   => (string)$r->compd_code,
                        'width_mm'     => (float)$r->width_mm,
                        'length_mm'    => (float)$r->length_mm,
                        'sec_area_cm2' => (float)$r->sec_area_cm2,
                        'volume_cc'    => (float)$r->volume_cc,
                        'weight_kg'    => (float)$r->weight_kg,
                        'qty_no'       => (int)$r->qty_no,
                        'grav'         => (float)$r->grav,
                        'widths'       => is_array($widths) ? array_map('floatval', $widths) : [],
                        'gauges'       => is_array($gauges) ? array_map('floatval', $gauges) : [],
                    ];
                }
            }

            // Gabungkan header dan detail menjadi struktur siap ekspor Excel
            $result = [];
            foreach ($headers as $h) {
                $sid      = (int)$h->id;
                $segments = json_decode((string)($h->outer_segments_json ?? '[]'), true);
                $gauges   = json_decode((string)($h->outer_gauges_json ?? '[]'), true);
                $nonSs    = json_decode((string)($h->non_ss_json ?? ''), true);

                $result[] = [
                    'id'             => $sid,
                    'die_no'         => (string)$h->die_no,
                    'code_no'        => (string)$h->code_no,
                    'sidewall_type'  => ((string)$h->sidewall_type === 'white') ? 'white' : 'black',
                    'assembly_name'  => (string)($h->assembly_name ?? ''),
                    'comp_count'     => (int)$h->comp_count,
                    'total_width_mm' => (float)$h->total_width_mm,
                    'total_area_cm2' => (float)$h->total_area_cm2,
                    'updated_at_str' => (string)($h->updated_at_str ?? ''),
                    'segments'       => is_array($segments) ? array_map('floatval', $segments) : [],
                    'gauges'         => is_array($gauges) ? array_map('floatval', $gauges) : [],
                    'components'     => $compsBySpec[$sid] ?? [],
                    'non_ss'         => is_array($nonSs) ? $nonSs : null,
                ];
            }

            return $result;
        }

    }