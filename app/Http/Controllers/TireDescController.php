<?php

namespace App\Http\Controllers;

use App\Models\OneStageTireDesc;
use App\Models\TwoStageTireDesc;
use Illuminate\Http\Request;
use Inertia\Inertia;

class TireDescController extends Controller
{
    public function index()
	{
		$oneStageData = OneStageTireDesc::all();
		$twoStageData = TwoStageTireDesc::all();
		return Inertia::render('TireDescription/index', [
			'oneStageData' => $oneStageData,
			'twoStageData' => $twoStageData
		]);
	}

	public function create()
	{
		return Inertia::render('TireDescription/AddFormTireDesc');
	}
}
