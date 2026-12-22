<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Compound;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

/**
 * ============================================================================
 * CONTROLLER: CompoundController
 * ============================================================================
 * Mengelola halaman Master Compound (Z), operasi CRUD tabel TMCOMPD,
 * serta endpoint lookup compound aktif untuk auto-fill GRAV. di Sidewall.
 */
class CompoundController extends Controller
{
    // ------------------------------------------------------------------------
    // HALAMAN UTAMA & ENDPOINT LOOKUP
    // ------------------------------------------------------------------------

    /** Menampilkan halaman daftar Master Compound (Z) */
    public function index(): Response
    {
        $items = Compound::query()
            ->orderBy('code_compd', 'asc')
            ->get()
            ->map(fn(Compound $c): array => $this->formatRecord($c))
            ->values()
            ->all();

        return Inertia::render('Masterspec/Compound/Index', [
            'initialCompounds' => $items,
        ]);
    }

    /** Mengambil daftar compound berstatus Active untuk autocomplete/lookup modul lain */
    public function activeOptions(): JsonResponse
    {
        try {
            $items = Compound::query()
                ->select(['id', 'code_compd', 'description', 'spgr'])
                ->where('is_active', 1)
                ->orderBy('code_compd', 'asc')
                ->get()
                ->map(static fn(Compound $c): array => [
                    'id'          => (int)$c->id,
                    'code_compd'  => (string)$c->code_compd,
                    'description' => (string)($c->description ?? ''),
                    'spgr'        => number_format((float)$c->spgr, 3, '.', ''),
                ])
                ->values()
                ->all();

            return response()->json(['ok' => true, 'items' => $items]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Gagal memuat master compound: ' . $e->getMessage()], 500);
        }
    }

    // ------------------------------------------------------------------------
    // OPERASI CRUD (ADD, EDIT, DELETE)
    // ------------------------------------------------------------------------

    /** Menyimpan data compound baru ke tabel TMCOMPD */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code_compd'  => ['required', 'string', 'max:50', Rule::unique('TMCOMPD', 'code_compd')],
            'description' => ['nullable', 'string', 'max:150'],
            'spgr'        => ['required', 'numeric', 'min:0', 'max:99.999'],
            'is_active'   => ['nullable', 'boolean'],
        ], [
            'code_compd.required' => 'CODE COMPD wajib diisi.',
            'code_compd.unique'   => 'CODE COMPD sudah terdaftar di database.',
            'spgr.required'       => 'Nilai SPGR wajib diisi.',
            'spgr.numeric'        => 'Nilai SPGR harus berupa angka.',
        ]);

        try {
            $actor = (string)($request->user()?->name ?? 'SYSTEM');
            $desc  = trim((string)($validated['description'] ?? ''));

            $compound = Compound::create([
                'code_compd'  => trim((string)$validated['code_compd']),
                'description' => ($desc !== '') ? $desc : null,
                'spgr'        => round((float)$validated['spgr'], 3),
                'is_active'   => array_key_exists('is_active', $validated) ? (bool)$validated['is_active'] : true,
                'created_by'  => $actor,
                'updated_by'  => $actor,
            ]);

            return response()->json([
                'ok'      => true,
                'message' => "Compound {$compound->code_compd} berhasil ditambahkan.",
                'item'    => $this->formatRecord($compound),
            ]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Kesalahan database: ' . $e->getMessage()], 500);
        }
    }

    /** Memperbarui data compound (termasuk perubahan SPGR & status Active / Non Active) */
    public function update(Request $request, int $id): JsonResponse
    {
        $compound = Compound::find($id);
        if (!$compound) {
            return response()->json(['ok' => false, 'message' => 'Data compound tidak ditemukan di database.'], 404);
        }

        $validated = $request->validate([
            'code_compd'  => ['required', 'string', 'max:50', Rule::unique('TMCOMPD', 'code_compd')->ignore($id)],
            'description' => ['nullable', 'string', 'max:150'],
            'spgr'        => ['required', 'numeric', 'min:0', 'max:99.999'],
            'is_active'   => ['required', 'boolean'],
        ], [
            'code_compd.required' => 'CODE COMPD wajib diisi.',
            'code_compd.unique'   => 'CODE COMPD sudah digunakan oleh data lain.',
            'spgr.required'       => 'Nilai SPGR wajib diisi.',
            'spgr.numeric'        => 'Nilai SPGR harus berupa angka.',
        ]);

        try {
            $actor = (string)($request->user()?->name ?? 'SYSTEM');
            $desc  = trim((string)($validated['description'] ?? ''));

            $compound->update([
                'code_compd'  => trim((string)$validated['code_compd']),
                'description' => ($desc !== '') ? $desc : null,
                'spgr'        => round((float)$validated['spgr'], 3),
                'is_active'   => (bool)$validated['is_active'],
                'updated_by'  => $actor,
            ]);

            $compound->refresh();

            return response()->json([
                'ok'      => true,
                'message' => "Compound {$compound->code_compd} berhasil diperbarui.",
                'item'    => $this->formatRecord($compound),
            ]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Kesalahan database: ' . $e->getMessage()], 500);
        }
    }

    /** Menghapus 1 data compound secara permanen dari tabel TMCOMPD */
    public function destroy(int $id): JsonResponse
    {
        try {
            $compound = Compound::find($id);
            if (!$compound) {
                return response()->json(['ok' => false, 'message' => 'Data compound sudah tidak ada di database.'], 404);
            }

            $code = (string)$compound->code_compd;
            $compound->delete();

            return response()->json([
                'ok'      => true,
                'message' => "Compound {$code} berhasil dihapus.",
            ]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Kesalahan database: ' . $e->getMessage()], 500);
        }
    }

    // ------------------------------------------------------------------------
    // HELPER FORMAT RECORD UNTUK FRONTEND
    // ------------------------------------------------------------------------

    /** Menyeragamkan format 1 baris TMCOMPD agar siap tampil di tabel, modal View, & Excel */
    private function formatRecord(Compound $c): array
    {
        return [
            'id'             => (int)$c->id,
            'code_compd'     => (string)$c->code_compd,
            'description'    => (string)($c->description ?? ''),
            'spgr'           => number_format((float)$c->spgr, 3, '.', ''),
            'spgr_num'       => (float)$c->spgr,
            'is_active'      => (bool)$c->is_active,
            'status_label'   => $c->is_active ? 'Active' : 'Non Active',
            'created_by'     => (string)($c->created_by ?? '-'),
            'updated_by'     => (string)($c->updated_by ?? '-'),
            'created_at_str' => $c->created_at ? $c->created_at->format('Y-m-d H:i') : '-',
            'updated_at_str' => $c->updated_at ? $c->updated_at->format('Y-m-d H:i') : '-',
        ];
    }
}