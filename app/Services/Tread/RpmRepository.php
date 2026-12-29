<?php

declare(strict_types=1);

namespace App\Services\Tread;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * ============================================================================
 * REPOSITORY: RpmRepository
 * ============================================================================
 * Mengelola query table_tread_spec_rpm beserta status kelengkapan RPM
 * pada table_tread_spec (kompatibel SQL Server & MySQL).
 */
class RpmRepository
{
    private function formatDateTime(mixed $value): string
    {
        if ($value === null || $value === '') {
            return '';
        }

        try {
            return Carbon::parse((string)$value)->format('Y-m-d H:i');
        } catch (\Throwable) {
            return substr((string)$value, 0, 16);
        }
    }

    private function escapeLike(string $value): string
    {
        if (DB::getDriverName() === 'sqlsrv') {
            return str_replace(['[', '%', '_'], ['[[]', '[%]', '[_]'], $value);
        }

        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }

    /** Decode 1 baris DB table_tread_spec_rpm menjadi array struktur RpmEngine */
    private function hydrateRow(object $row): array
    {
        $stdRows   = json_decode((string)($row->std_rows_json ?? ''), true);
        $dte3Comp  = json_decode((string)($row->dte3_comp_json ?? ''), true);
        $dte3Speed = json_decode((string)($row->dte3_speed_json ?? ''), true);
        $dte3Tol   = json_decode((string)($row->dte3_tol_json ?? ''), true);

        return [
            'id'                    => (int)$row->id,
            'spec_id'               => (int)$row->spec_id,
            'machine'               => (string)$row->machine,
            'layout_type'           => (string)$row->layout_type,
            'code_no_tread'         => (string)$row->code_no_tread,
            'die_no_prefix'         => (string)$row->die_no_prefix,
            'type_compound'         => (string)$row->type_compound,
            'marking_code_override' => (string)$row->marking_code_override,
            'crown_width_tol'       => (string)$row->crown_width_tol,
            'total_width_tol'       => (string)$row->total_width_tol,
            'length_tol_std'        => (string)$row->length_tol_std,
            'length_tol_dte3'       => (string)$row->length_tol_dte3,
            'weight_tol_gr'         => (string)$row->weight_tol_gr,
            'camera1_val'           => (string)$row->camera1_val,
            'camera1_tol'           => (string)$row->camera1_tol,
            'camera2_val'           => (string)$row->camera2_val,
            'camera2_tol'           => (string)$row->camera2_tol,
            'rs1_val'               => (string)$row->rs1_val,
            'rs1_tol'               => (string)$row->rs1_tol,
            'rs2_val'               => (string)$row->rs2_val,
            'rs2_tol'               => (string)$row->rs2_tol,
            'unders_width_val'      => (string)$row->unders_width_val,
            'unders_width_tol'      => (string)$row->unders_width_tol,
            'unders_gauge_val'      => (string)$row->unders_gauge_val,
            'unders_gauge_tol'      => (string)$row->unders_gauge_tol,
            'set_counter_val'       => (string)$row->set_counter_val,
            'set_counter_unit'      => (string)$row->set_counter_unit,
            'std_rows'              => is_array($stdRows) ? $stdRows : [],
            'cement_shoulder_code'  => (string)$row->cement_shoulder_code,
            'cement_shoulder_set'   => (string)$row->cement_shoulder_set,
            'cement_splice_code'    => (string)$row->cement_splice_code,
            'cement_splice_set'     => (string)$row->cement_splice_set,
            'dte3_comp'             => is_array($dte3Comp) ? $dte3Comp : [],
            'dte3_speed'            => is_array($dte3Speed) ? $dte3Speed : [],
            'dte3_tol'              => is_array($dte3Tol) ? $dte3Tol : [],
            'remark'                => (string)($row->remark ?? ''),
            'spec_no'               => (string)$row->spec_no,
            'issued_date'           => (string)$row->issued_date,
            'approved_name'         => (string)$row->approved_name,
            'engineer_name'         => (string)$row->engineer_name,
            'form_code'             => (string)$row->form_code,
            'updated_at_str'        => $this->formatDateTime($row->updated_at ?? null),
        ];
    }

    /** Daftar Die Tread dilengkapi status RPM (Menunggu RPM / Lengkap (+RPM)) & badge mesin */
    public function listSpecsWithRpmStatus(
        string $keyword = '',
        string $status = 'all',
        string $machine = '',
        int $limit = 100
    ): array {
        $safeLimit = max(1, min(200, $limit));
        $kw        = trim($keyword);
        $machClean = strtoupper(str_replace(' ', '', trim($machine)));

        $query = DB::table('table_tread_spec as h')->select([
            'h.id',
            'h.tread_type',
            'h.die_no',
            'h.code_no',
            'h.total_width_mm',
            'h.crown_width_mm',
            'h.total_area_cm2',
            'h.total_weight_kg',
            'h.antenna_enabled',
            'h.updated_at',
        ]);

        if ($kw !== '') {
            $like = '%' . $this->escapeLike($kw) . '%';
            $query->where(function ($q) use ($like) {
                $q->where('h.die_no', 'LIKE', $like)
                    ->orWhere('h.code_no', 'LIKE', $like)
                    ->orWhere('h.marking_summary', 'LIKE', $like)
                    ->orWhereExists(function ($sub) use ($like) {
                        $sub->select(DB::raw(1))
                            ->from('table_tread_spec_compd as d')
                            ->whereColumn('d.spec_id', 'h.id')
                            ->where('d.compd_code', 'LIKE', $like);
                    })
                    ->orWhereExists(function ($sub) use ($like) {
                        $sub->select(DB::raw(1))
                            ->from('table_tread_spec_rpm as r')
                            ->whereColumn('r.spec_id', 'h.id')
                            ->where(function ($rq) use ($like) {
                                $rq->where('r.code_no_tread', 'LIKE', $like)
                                    ->orWhere('r.spec_no', 'LIKE', $like);
                            });
                    });
            });
        }

        if ($status === 'menunggu_rpm') {
            $query->whereNotExists(function ($sub) {
                $sub->select(DB::raw(1))
                    ->from('table_tread_spec_rpm as r')
                    ->whereColumn('r.spec_id', 'h.id');
            });
        } elseif ($status === 'lengkap') {
            $query->whereExists(function ($sub) {
                $sub->select(DB::raw(1))
                    ->from('table_tread_spec_rpm as r')
                    ->whereColumn('r.spec_id', 'h.id');
            });
        }

        if ($machClean !== '' && in_array($machClean, RpmEngine::MACHINES, true)) {
            $query->whereExists(function ($sub) use ($machClean) {
                $sub->select(DB::raw(1))
                    ->from('table_tread_spec_rpm as r')
                    ->whereColumn('r.spec_id', 'h.id')
                    ->where('r.machine', $machClean);
            });
        }

        if ($kw !== '') {
            $query->orderBy('h.die_no', 'asc')->orderBy('h.code_no', 'asc')->orderBy('h.id', 'desc');
        } else {
            $query->orderBy('h.updated_at', 'desc')->orderBy('h.die_no', 'asc')->orderBy('h.id', 'desc');
        }

        $rows = $query->limit($safeLimit)->get();
        if ($rows->isEmpty()) {
            return [];
        }

        // Ambil daftar mesin tersimpan secara batched (hindari N+1 & dialect SQL)
        $specIds = $rows->pluck('id')->map(static fn($v): int => (int)$v)->all();
        $rpmRows = DB::table('table_tread_spec_rpm')
            ->select(['id', 'spec_id', 'machine', 'updated_at'])
            ->whereIn('spec_id', $specIds)
            ->orderBy('updated_at', 'desc')
            ->get();

        $rpmMap = [];
        foreach ($rpmRows as $rr) {
            $sid = (int)$rr->spec_id;
            if (!isset($rpmMap[$sid])) {
                $rpmMap[$sid] = [
                    'machines'   => [],
                    'latest_upd' => $rr->updated_at,
                ];
            }
            $rpmMap[$sid]['machines'][] = [
                'id'             => (int)$rr->id,
                'machine'        => (string)$rr->machine,
                'updated_at_str' => $this->formatDateTime($rr->updated_at ?? null),
            ];
        }

        $machineOrder = array_flip(RpmEngine::MACHINES);

        return $rows->map(function ($row) use ($rpmMap, $machineOrder): array {
            $sid      = (int)$row->id;
            $saved    = $rpmMap[$sid]['machines'] ?? [];
            usort($saved, static fn(array $a, array $b): int => ($machineOrder[$a['machine']] ?? 99) <=> ($machineOrder[$b['machine']] ?? 99));
            $rpmCount = count($saved);

            return [
                'id'                 => $sid,
                'tread_type'         => (string)$row->tread_type,
                'die_no'             => (string)$row->die_no,
                'code_no'            => (string)$row->code_no,
                'total_width_mm'     => (float)$row->total_width_mm,
                'crown_width_mm'     => (float)$row->crown_width_mm,
                'total_area_cm2'     => (float)$row->total_area_cm2,
                'total_weight_kg'    => (float)$row->total_weight_kg,
                'preformer'          => !empty($row->antenna_enabled) ? 'ANTENNA' : 'NON ANTENNA',
                'updated_at_str'     => $this->formatDateTime($row->updated_at ?? null),
                'rpm_count'          => $rpmCount,
                'rpm_status'         => $rpmCount > 0 ? 'lengkap' : 'menunggu_rpm',
                'rpm_status_label'   => $rpmCount > 0 ? 'Lengkap (+RPM)' : 'Menunggu RPM',
                'rpm_machines'       => $saved,
                'rpm_updated_at_str' => isset($rpmMap[$sid]['latest_upd'])
                    ? $this->formatDateTime($rpmMap[$sid]['latest_upd'])
                    : '',
            ];
        })->all();
    }

    /** Ambil semua setting RPM milik 1 spec_id (diindeks berdasarkan nama mesin) */
    public function getRpmsBySpecId(int $specId): array
    {
        $rows = DB::table('table_tread_spec_rpm')
            ->where('spec_id', $specId)
            ->orderBy('updated_at', 'desc')
            ->get();

        $result = [];
        foreach ($rows as $row) {
            $hydrated                       = $this->hydrateRow($row);
            $result[$hydrated['machine']]   = $hydrated;
        }

        return $result;
    }

    /** Ambil 1 setting RPM berdasarkan (spec_id, machine) */
    public function getRpmBySpecAndMachine(int $specId, string $machine): ?array
    {
        $mach = RpmEngine::normalizeMachine($machine);
        $row  = DB::table('table_tread_spec_rpm')
            ->where('spec_id', $specId)
            ->where('machine', $mach)
            ->first();

        return $row ? $this->hydrateRow($row) : null;
    }

    /** Simpan atau perbarui setting RPM untuk pasangan unik (spec_id, machine) */
    public function upsertRpm(int $specId, array $rpmClean, ?int $userId = null): array
    {
        $machine    = RpmEngine::normalizeMachine((string)($rpmClean['machine'] ?? 'KTE2'));
        $layoutType = RpmEngine::resolveLayoutType($machine);
        $now        = now();

        $payload = [
            'layout_type'           => $layoutType,
            'code_no_tread'         => (string)($rpmClean['code_no_tread'] ?? ''),
            'die_no_prefix'         => (string)($rpmClean['die_no_prefix'] ?? '(D)'),
            'type_compound'         => (string)($rpmClean['type_compound'] ?? ''),
            'marking_code_override' => (string)($rpmClean['marking_code_override'] ?? ''),
            'crown_width_tol'       => (string)($rpmClean['crown_width_tol'] ?? '3'),
            'total_width_tol'       => (string)($rpmClean['total_width_tol'] ?? '3'),
            'length_tol_std'        => (string)($rpmClean['length_tol_std'] ?? '3'),
            'length_tol_dte3'       => (string)($rpmClean['length_tol_dte3'] ?? '5'),
            'weight_tol_gr'         => (string)($rpmClean['weight_tol_gr'] ?? '80'),
            'camera1_val'           => (string)($rpmClean['camera1_val'] ?? ''),
            'camera1_tol'           => (string)($rpmClean['camera1_tol'] ?? '2'),
            'camera2_val'           => (string)($rpmClean['camera2_val'] ?? ''),
            'camera2_tol'           => (string)($rpmClean['camera2_tol'] ?? '2'),
            'rs1_val'               => (string)($rpmClean['rs1_val'] ?? ''),
            'rs1_tol'               => (string)($rpmClean['rs1_tol'] ?? ''),
            'rs2_val'               => (string)($rpmClean['rs2_val'] ?? ''),
            'rs2_tol'               => (string)($rpmClean['rs2_tol'] ?? ''),
            'unders_width_val'      => (string)($rpmClean['unders_width_val'] ?? ''),
            'unders_width_tol'      => (string)($rpmClean['unders_width_tol'] ?? '1,0'),
            'unders_gauge_val'      => (string)($rpmClean['unders_gauge_val'] ?? ''),
            'unders_gauge_tol'      => (string)($rpmClean['unders_gauge_tol'] ?? '0.2'),
            'set_counter_val'       => (string)($rpmClean['set_counter_val'] ?? 'BARCODE'),
            'set_counter_unit'      => (string)($rpmClean['set_counter_unit'] ?? 'pcs'),
            'std_rows_json'         => json_encode($rpmClean['std_rows'] ?? [], JSON_UNESCAPED_UNICODE),
            'cement_shoulder_code'  => (string)($rpmClean['cement_shoulder_code'] ?? 'CM1'),
            'cement_shoulder_set'   => (string)($rpmClean['cement_shoulder_set'] ?? 'OFF'),
            'cement_splice_code'    => (string)($rpmClean['cement_splice_code'] ?? 'CM 3'),
            'cement_splice_set'     => (string)($rpmClean['cement_splice_set'] ?? 'ON'),
            'dte3_comp_json'        => json_encode($rpmClean['dte3_comp'] ?? [], JSON_UNESCAPED_UNICODE),
            'dte3_speed_json'       => json_encode($rpmClean['dte3_speed'] ?? [], JSON_UNESCAPED_UNICODE),
            'dte3_tol_json'         => json_encode($rpmClean['dte3_tol'] ?? [], JSON_UNESCAPED_UNICODE),
            'remark'                => (string)($rpmClean['remark'] ?? ''),
            'spec_no'               => (string)($rpmClean['spec_no'] ?? ''),
            'issued_date'           => (string)($rpmClean['issued_date'] ?? ''),
            'approved_name'         => (string)($rpmClean['approved_name'] ?? ''),
            'engineer_name'         => (string)($rpmClean['engineer_name'] ?? ''),
            'form_code'             => (string)($rpmClean['form_code'] ?? ''),
            'updated_by'            => $userId,
            'updated_at'            => $now,
        ];

        return DB::transaction(function () use ($specId, $machine, $layoutType, $payload, $now): array {
            $existing = DB::table('table_tread_spec_rpm')
                ->select(['id'])
                ->where('spec_id', $specId)
                ->where('machine', $machine)
                ->first();

            if ($existing) {
                DB::table('table_tread_spec_rpm')
                    ->where('id', (int)$existing->id)
                    ->update($payload);

                return [
                    'id'             => (int)$existing->id,
                    'spec_id'        => $specId,
                    'machine'        => $machine,
                    'layout_type'    => $layoutType,
                    'action'         => 'updated',
                    'updated_at_str' => $now->format('Y-m-d H:i'),
                ];
            }

            $newId = (int)DB::table('table_tread_spec_rpm')->insertGetId(array_merge($payload, [
                'spec_id'    => $specId,
                'machine'    => $machine,
                'created_at' => $now,
            ]));

            return [
                'id'             => $newId,
                'spec_id'        => $specId,
                'machine'        => $machine,
                'layout_type'    => $layoutType,
                'action'         => 'created',
                'updated_at_str' => $now->format('Y-m-d H:i'),
            ];
        });
    }

    /** Hapus 1 setting RPM untuk mesin tertentu */
    public function deleteRpm(int $id): bool
    {
        return DB::table('table_tread_spec_rpm')->where('id', $id)->delete() > 0;
    }
}