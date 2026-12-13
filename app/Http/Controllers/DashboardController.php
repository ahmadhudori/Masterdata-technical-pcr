<?php

namespace App\Http\Controllers;

use App\Models\ReqNewUser;
use App\Services\SafetyControlBoardSummary;
use Illuminate\Http\Request;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index(Request $request, SafetyControlBoardSummary $summary)
    {
        $validated = $request->validate([
            'month' => ['sometimes', 'integer', 'between:1,12'],
            'year' => ['sometimes', 'integer', 'between:1000,9999'],
        ]);

        $month = (int) ($validated['month'] ?? now()->month);
        $year = (int) ($validated['year'] ?? now()->year);
        $safetyBoard = $request->user()->can('safety control board index')
            ? $summary->forPeriod($month, $year)
            : null;

        return Inertia::render('MyDashboard', [
            'approved' => ReqNewUser::where('approved', true)->count(),
            'pending' => ReqNewUser::where('approved', false)->count(),
            'total' => ReqNewUser::count(),
            'safetyBoard' => $safetyBoard,
        ]);
    }
}
