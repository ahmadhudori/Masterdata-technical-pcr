<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\StreamedJsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class TireDescController extends Controller
{
    public function index(Request $request)
	{
		$validated = $request->validate([
			'search' => ['nullable', 'string', 'max:50'],
			'sort' => ['nullable', 'in:code,status,machine,size,pattern,load_index,e_reg,approval_number,mold_number,type_status,size_status,type_drum,pic_spec,pic_konstruksi,created_at,updated_at'],
			'direction' => ['nullable', 'in:asc,desc'],
			'per_page' => ['nullable', 'integer', 'in:10,25,50,100'],
		]);

		$search = trim($validated['search'] ?? '');
		$sort = $validated['sort'] ?? 'code';
		$direction = $validated['direction'] ?? 'asc';
		$perPage = (int) ($validated['per_page'] ?? 25);

		$query = DB::table('table_tire_descs')
            ->select([
                'id',
                'code',
                'status',
                'machine',
                'type_machine',
                'size',
                'pattern',
                'load_index',
                'e_reg',
                'approval_number',
                'mold_number',
                'type_status',
                'pic_spec',
                'pic_konstruksi',
                'size_status',
                'type_drum',
                'keterangan',
                'created_at',
                'updated_at',
                DB::raw("'Two Stage' AS stage"),
            ]);

			if ($search !== '') {
            // Membersihkan karakter khusus agar tidak error di boolean mode
            $searchTerm = preg_replace('/[+\-><\(\)~*\"@]+/', ' ', $search);
            $terms = array_filter(explode(' ', trim($searchTerm)));
            
            if (!empty($terms)) {
                // Format menjadi +kata1* +kata2* agar mendukung pencarian sebagian (prefix)
                $booleanQuery = implode(' ', array_map(fn($term) => "+{$term}*", $terms));

                $query->whereRaw(
                    "MATCH(code, status, machine, type_machine, size, pattern, load_index, e_reg, approval_number, mold_number, type_status, pic_spec, pic_konstruksi, size_status, type_drum) AGAINST(? IN BOOLEAN MODE)",
                    [$booleanQuery]
                );
				}
			}

			$query->orderBy($sort, $direction)->orderBy('id', $direction);

			$tireData = $query->paginate($perPage)->withQueryString();

			return Inertia::render('TireDescription/index', [
				'tireData' => $tireData,
				'filters' => [
					'search' => $search,
					'sort' => $sort,
					'direction' => $direction,
					'per_page' => $perPage,
				],
			]);
	}

	public function create()
	{
		return Inertia::render('TireDescription/AddFormTireDesc');
	}

	public function edit(int $id)
	{
		$tireDesc = DB::table('table_tire_descs')->where('id', $id)->firstOrFail();

		return Inertia::render('TireDescription/EditFormTireDesc', [
			'tireDesc' => $tireDesc,
		]);
	}

	public function copy(int $id)
	{
		$tireDesc = DB::table('table_tire_descs')->where('id', $id)->firstOrFail();

		return Inertia::render('TireDescription/CopyFormTireDesc', [
			'tireDesc' => $tireDesc,
		]);
	}

	public function view(int $id)
	{
		$tireDesc = DB::table('table_tire_descs')->where('id', $id)->firstOrFail();

		return Inertia::render('TireDescription/ViewFormTireDesc', [
			'tireDesc' => $tireDesc,
		]);
	}

	public function deleteForm(int $id)
	{
		$tireDesc = DB::table('table_tire_descs')->where('id', $id)->firstOrFail();

		return Inertia::render('TireDescription/DeleteFormTireDesc', [
			'tireDesc' => $tireDesc,
		]);
	}

	public function destroy(Request $request, $id)
{
	$user = $request->user();

	$deleted = DB::transaction(function () use ($id, $user) {
		$record = DB::table('table_tire_descs')->where('id', $id)->first();

		if (!$record) {
			return false;
		}

		// Pastikan data dikonversi menjadi array
		$backup = (array) $record;
		$backup['original_id'] = $backup['id'] ?? $id;
		$backup['deleted_at'] = now();
		$backup['deleted_by'] = (string) ($user?->name ?? $user?->email ?? $user?->id ?? 'SYSTEM');
		unset($backup['id'], $backup['stage']);

$targetColumns = Schema::getColumnListing('table_tire_descs_delete');
$filteredBackup = array_intersect_key($backup, array_flip($targetColumns));

DB::table('table_tire_descs_delete')->insert($filteredBackup);
		DB::table('table_tire_descs')->where('id', $id)->delete();

		return true;
	});

	if (!$deleted) {
		return to_route('tire-description.index')
			->with('error', 'Data Tire Description tidak ditemukan.');
	}

	return to_route('tire-description.index')
		->with('success', 'Tire Description berhasil dihapus.');
}

	public function store(Request $request)
	{
		$validated = $request->validate([
			'code' => ['required', 'string', 'max:255'],
			'status' => ['required', 'string', 'max:255'],
			'machine' => ['nullable', 'string', 'max:255'],
			'type_machine' => ['required', 'string', 'max:255'],
			'size' => ['required', 'string', 'max:255'],
			'pattern' => ['required', 'string', 'max:255'],
			'load_index' => ['required', 'string', 'max:255'],
			'e_reg' => ['required', 'string', 'max:255'],
			'approval_number' => ['required', 'string', 'max:255'],
			'mold_number' => ['required', 'string', 'max:255'],
			'type_status' => ['required', 'string', 'max:255'],
			'size_status' => ['required', 'string', 'max:255'],
			'type_drum' => ['nullable', 'string', 'max:255'],
			'pic_spec' => ['required', 'string', 'max:255'],
			'pic_konstruksi' => ['required', 'string', 'max:255'],
			'keterangan' => ['nullable', 'string'],
		]);

		$duplicateQuery = DB::table('table_tire_descs');
		foreach ($validated as $column => $value) {
			$duplicateQuery = is_null($value)
				? $duplicateQuery->whereNull($column)
				: $duplicateQuery->where($column, $value);
		}

		if ($duplicateQuery->exists()) {
			return back()
				->withInput()
				->withErrors(['duplicate' => 'Data sudah ada. Gunakan nilai yang berbeda sebelum menyimpan.']);
		}

		$now = now();
		$validated['created_at'] = $now;
		$validated['updated_at'] = $now;

		DB::table('table_tire_descs')->insert($validated);

		return to_route('tire-description.index')
			->with('success', 'Tire Description berhasil disimpan.');
	}

	public function update(Request $request, int $id)
	{
		$validated = $request->validate([
			'code' => ['required', 'string', 'max:255'],
			'status' => ['required', 'string', 'max:255'],
			'machine' => ['nullable', 'string', 'max:255'],
			'type_machine' => ['required', 'string', 'max:255'],
			'size' => ['required', 'string', 'max:255'],
			'pattern' => ['required', 'string', 'max:255'],
			'load_index' => ['required', 'string', 'max:255'],
			'e_reg' => ['required', 'string', 'max:255'],
			'approval_number' => ['required', 'string', 'max:255'],
			'mold_number' => ['required', 'string', 'max:255'],
			'type_status' => ['required', 'string', 'max:255'],
			'size_status' => ['required', 'string', 'max:255'],
			'type_drum' => ['nullable', 'string', 'max:255'],
			'pic_spec' => ['required', 'string', 'max:255'],
			'pic_konstruksi' => ['required', 'string', 'max:255'],
			'keterangan' => ['nullable', 'string'],
		]);

		$validated['updated_at'] = now();

		DB::table('table_tire_descs')->where('id', $id)->update($validated);

		return to_route('tire-description.index')
			->with('success', 'Tire Description berhasil diperbarui.');
	}

    public function export(Request $request): StreamedResponse
    {
        $allowedColumns = [
            'code'            => 'CODE',
            'status'          => 'STATUS',
            'machine'         => 'MACHINE',
            'type_machine'    => 'TYPE MACHINE',
            'size'            => 'SIZE',
            'pattern'         => 'PATTERN',
            'load_index'      => 'LOAD INDEX',
            'e_reg'           => 'E REG',
            'approval_number' => 'APPROVAL NUMBER',
            'mold_number'     => 'MOLD NUMBER',
            'type_status'     => 'TYPE STATUS',
            'size_status'     => 'SIZE STATUS',
            'pic_spec'        => 'PIC SPEC',
            'pic_konstruksi'  => 'PIC KONSTRUKSI',
            'type_drum'       => 'TYPE DRUM',
            'keterangan'      => 'KETERANGAN',
            'created_at'      => 'CREATE AT',
            'updated_at'      => 'UPDATE AT',
        ];

        // Ambil kolom yang dikirim dari frontend, fallback ke semua kolom
        $requested = array_filter(explode(',', (string) $request->query('columns', '')));
        $selectedKeys = array_values(array_intersect($requested, array_keys($allowedColumns)));
        if (empty($selectedKeys)) {
            $selectedKeys = array_keys($allowedColumns);
        }

        $sort = array_key_exists($request->query('sort'), $allowedColumns)
            ? $request->query('sort')
            : 'code';
        $direction = strtolower($request->query('direction', 'asc')) === 'desc' ? 'desc' : 'asc';
        $search = trim((string) $request->query('search', ''));

        $fileName = 'tire-description-' . now()->format('Ymd_His') . '.csv';

        return response()->streamDownload(function () use ($selectedKeys, $allowedColumns, $search, $sort, $direction) {
            $handle = fopen('php://output', 'w');

            // BOM UTF-8 agar Excel membaca karakter & pemisah dengan benar
            fwrite($handle, "\xEF\xBB\xBF");

            // Header CSV
            fputcsv($handle, array_map(fn ($key) => $allowedColumns[$key], $selectedKeys));

            // Sesuaikan query/filter ini dengan query di method index() Anda
            $query = DB::table('table_tire_descs')
                ->select($selectedKeys);

            if ($search !== '') {
                $query->whereRaw(
                    'MATCH(code, status, machine, type_machine, size, pattern, load_index, e_reg, approval_number, mold_number, pic_spec, pic_konstruksi) AGAINST(? IN BOOLEAN MODE)',
                    [$search . '*']
                );
            }

            $query->orderBy($sort, $direction)
                ->orderBy('id', 'asc');

            // cursor() membaca baris satu per satu sehingga hemat RAM
            foreach ($query->cursor() as $row) {
                fputcsv($handle, array_map(fn ($key) => $row->{$key} ?? '', $selectedKeys));
            }

            fclose($handle);
        }, $fileName, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
