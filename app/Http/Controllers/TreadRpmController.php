<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Services\Tread\RpmEngine;
use App\Services\Tread\RpmRepository;
use App\Services\Tread\TreadEngine;
use App\Services\Tread\TreadRepository;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class TreadRpmController extends Controller
{
    public function __construct(
        private readonly TreadRepository $treadRepo,
        private readonly RpmRepository $rpmRepo
    ) {
    }

    /** Halaman utama modul RPM & RS Tread */
    public function index(Request $request): Response
    {
        $specList      = $this->rpmRepo->listSpecsWithRpmStatus('', 'all', '', 100);
        $reqSpecId     = (int)$request->query('spec_id', 0);
        $reqMachine    = trim((string)$request->query('machine', ''));
        $initialSpecId = $reqSpecId > 0
            ? $reqSpecId
            : (!empty($specList) ? (int)$specList[0]['id'] : null);

        return Inertia::render('OrderDie/Rpm/Index', [
            'machines'            => RpmEngine::MACHINES,
            'typeCompoundOptions' => RpmEngine::TYPE_COMPOUND_OPTIONS,
            'initialSpecs'        => $specList,
            'initialSpecId'       => $initialSpecId,
            'initialMachine'      => $reqMachine !== '' ? RpmEngine::normalizeMachine($reqMachine) : null,
        ]);
    }

    /** Daftar Die Tread dengan filter keyword, status RPM, dan mesin */
    public function listSpecs(Request $request): JsonResponse
    {
        $keyword = trim((string)$request->query('q', ''));
        $status  = trim((string)$request->query('status', 'all'));
        $machine = trim((string)$request->query('machine', ''));
        $limit   = (int)$request->query('limit', 100);

        $rows = $this->rpmRepo->listSpecsWithRpmStatus($keyword, $status, $machine, $limit);

        return response()->json([
            'ok'   => true,
            'rows' => $rows,
        ]);
    }

    /** Memuat detail 1 Die Tread + seluruh setting RPM tersimpan + viewModel cetak */
    public function showSpec(Request $request, int $specId): JsonResponse
    {
        $specState = $this->treadRepo->getSpecById($specId);
        if (!$specState) {
            return response()->json([
                'ok'    => false,
                'error' => 'Data Die Tread tidak ditemukan.',
            ], 404);
        }

        $treadRes  = TreadEngine::calculate($specState);
        $savedRpms = $this->rpmRepo->getRpmsBySpecId($specId);
        $reqMach   = trim((string)$request->query('machine', ''));

        if ($reqMach !== '') {
            $activeMachine = RpmEngine::normalizeMachine($reqMach);
        } elseif (!empty($savedRpms)) {
            $activeMachine = (string)array_key_first($savedRpms);
        } else {
            $activeMachine = 'KTE2';
        }

        $hasSavedForMachine = isset($savedRpms[$activeMachine]);
        $rawInput           = $hasSavedForMachine ? $savedRpms[$activeMachine] : ['machine' => $activeMachine];
        $rpmClean           = RpmEngine::normalizeRpm($rawInput, $treadRes, $activeMachine);
        $viewModel          = RpmEngine::buildPrintViewModel($specState, $treadRes, $rpmClean);

        $savedMachines = [];
        foreach (RpmEngine::MACHINES as $m) {
            if (isset($savedRpms[$m])) {
                $savedMachines[] = [
                    'id'             => $savedRpms[$m]['id'],
                    'machine'        => $m,
                    'updated_at_str' => $savedRpms[$m]['updated_at_str'],
                ];
            }
        }

        return response()->json([
            'ok'                        => true,
            'spec_id'                   => $specId,
            'spec_meta'                 => [
                'die_no'     => $specState['meta']['die_no'] ?? '',
                'code_no'    => $specState['meta']['code_no'] ?? '',
                'tread_type' => $specState['tread_type'] ?? 'symmetric',
                'updated_at' => $specState['updated_at'] ?? '',
            ],
            'active_machine'            => $activeMachine,
            'has_saved_rpm_for_machine' => $hasSavedForMachine,
            'active_rpm_id'             => $hasSavedForMachine ? $savedRpms[$activeMachine]['id'] : null,
            'active_updated_at'         => $hasSavedForMachine ? $savedRpms[$activeMachine]['updated_at_str'] : '',
            'has_any_rpm'               => !empty($savedRpms),
            'saved_machines'            => $savedMachines,
            'rpm'                       => $rpmClean,
            'view_model'                => $viewModel,
        ]);
    }

    /** Regenerasi SVG Marking / Barcode / Profile saat override marking atau mesin berubah */
    public function livePreview(Request $request): JsonResponse
    {
        $specId    = (int)$request->input('spec_id', 0);
        $rpmInput  = is_array($request->input('rpm')) ? $request->input('rpm') : [];
        $specState = $specId > 0 ? $this->treadRepo->getSpecById($specId) : null;

        if (!$specState) {
            return response()->json([
                'ok'    => false,
                'error' => 'Data Die Tread tidak ditemukan.',
            ], 404);
        }

        $treadRes  = TreadEngine::calculate($specState);
        $rpmClean  = RpmEngine::normalizeRpm($rpmInput, $treadRes);
        $viewModel = RpmEngine::buildPrintViewModel($specState, $treadRes, $rpmClean);

        return response()->json([
            'ok'         => true,
            'rpm'        => $rpmClean,
            'view_model' => $viewModel,
        ]);
    }

    /** Simpan / perbarui setting RPM untuk (spec_id, machine) */
    public function saveRpm(Request $request): JsonResponse
    {
        $specId    = (int)$request->input('spec_id', 0);
        $rpmInput  = is_array($request->input('rpm')) ? $request->input('rpm') : [];
        $specState = $specId > 0 ? $this->treadRepo->getSpecById($specId) : null;

        if (!$specState) {
            return response()->json([
                'ok'    => false,
                'error' => 'Data Die Tread tidak ditemukan.',
            ], 404);
        }

        $treadRes  = TreadEngine::calculate($specState);
        $rpmClean  = RpmEngine::normalizeRpm($rpmInput, $treadRes);
        $saved     = $this->rpmRepo->upsertRpm($specId, $rpmClean, $request->user()?->id);
        $savedRpms = $this->rpmRepo->getRpmsBySpecId($specId);
        $viewModel = RpmEngine::buildPrintViewModel($specState, $treadRes, $rpmClean);

        $savedMachines = [];
        foreach (RpmEngine::MACHINES as $m) {
            if (isset($savedRpms[$m])) {
                $savedMachines[] = [
                    'id'             => $savedRpms[$m]['id'],
                    'machine'        => $m,
                    'updated_at_str' => $savedRpms[$m]['updated_at_str'],
                ];
            }
        }

        return response()->json([
            'ok'             => true,
            'saved'          => $saved,
            'saved_machines' => $savedMachines,
            'rpm'            => $rpmClean,
            'view_model'     => $viewModel,
        ]);
    }

    /** Hapus setting RPM 1 mesin tertentu */
    public function destroyRpm(int $id): JsonResponse
    {
        $deleted = $this->rpmRepo->deleteRpm($id);
        if (!$deleted) {
            return response()->json([
                'ok'    => false,
                'error' => 'Setting RPM tidak ditemukan atau sudah terhapus.',
            ], 404);
        }

        return response()->json([
            'ok' => true,
        ]);
    }
}