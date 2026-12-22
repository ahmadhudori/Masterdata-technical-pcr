<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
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
