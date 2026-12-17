<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class TireDescController extends Controller
{
    public function index(Request $request)
	{
		$validated = $request->validate([
			'search' => ['nullable', 'string', 'max:50'],
			'sort' => ['nullable', 'in:code,status,machine,size,pattern,load_index,e_reg,approval_number,mold_number,tipe_status,size_status,tipe_drum,pic_spec,pic_konstruksi,created_at,updated_at'],
			'direction' => ['nullable', 'in:asc,desc'],
			'per_page' => ['nullable', 'integer', 'in:10,25,50,100'],
		]);

		$search = trim($validated['search'] ?? '');
		$sort = $validated['sort'] ?? 'code';
		$direction = $validated['direction'] ?? 'asc';
		$perPage = (int) ($validated['per_page'] ?? 25);

		// $oneStageQuery = DB::table('one_stage_tire_descs')
		// 	->select([
		// 		'id',
		// 		'code',
		// 		'status',
		// 		'machine',
		// 		'size',
		// 		'pattern',
		// 		'load_index',
		// 		'e_reg',
		// 		'approval_number',
		// 		'mold_number',
		// 		DB::raw('type_status AS tipe_status'),
		// 		'size_status',
		// 		'pic_spec',
		// 		'pic_konstruksi',
		// 		DB::raw('NULL AS tipe_drum'),
		// 		'created_at',
		// 		'updated_at',
		// 		DB::raw("'One Stage' AS stage"),
		// 	]);

		// 	$twoStageQuery = DB::table('two_stage_tire_descs')
		// 	->select([
		// 		'id',
		// 		'code',
		// 		'status',
		// 		'machine',
		// 		'size',
		// 		'pattern',
		// 		'load_index',
		// 		'e_reg',
		// 		'approval_number',
		// 		'mold_number',
		// 		DB::raw('type_status AS tipe_status'),
		// 		'size_status',
		// 		'pic_spec',
		// 		'pic_konstruksi',
		// 		DB::raw('drum AS tipe_drum'),
		// 		'created_at',
		// 		'updated_at',
		// 		DB::raw("'Two Stage' AS stage"),
		// 	]);

		// 	$unionQuery = $oneStageQuery->unionAll($twoStageQuery);

		$tireDescriptions = DB::table('table_tire_descs')->select([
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

			$query = DB::query()->fromSub($tireDescriptions, 'tire_descriptions');

			if ($search !== '') {
				$searchableColumns = [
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
				];

				$query->where(function ($q) use ($searchableColumns, $search) {
					foreach ($searchableColumns as $column) {
						$q->orWhere(
							$column, 'LIKE', "%{$search}%"
						);
					}
				});
			}

			$query->orderBy($sort, $direction);

			$query->orderBy('stage')->orderBy('id');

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
}
