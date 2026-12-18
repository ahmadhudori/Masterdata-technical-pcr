<?php

namespace App\Http\Controllers;

use App\Models\TableTireDesc;
use Illuminate\Http\Request;
use Inertia\Inertia;

class TireDescController extends Controller
{
    public function index()
	{
		$tableTireDesc = TableTireDesc::all();
		return Inertia::render('TireDescription/index', [
			'tableTireDesc' => $tableTireDesc,
		]);

	}

	public function create()
	{
		return Inertia::render('TireDescription/AddFormTireDesc');
	}
}
