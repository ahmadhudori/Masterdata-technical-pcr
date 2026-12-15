<?php

namespace App\Http\Controllers;

use App\Events\SafetyControlBoardUpdated;
use App\Models\SafetyControlBoardReport;
use App\Services\SafetyControlBoardSummary;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SafetyControlBoardController extends Controller
{
    public function index(Request $request, SafetyControlBoardSummary $summary): Response
    {
        $validated = $request->validate([
            'month' => ['sometimes', 'integer', 'between:1,12'],
            'year' => ['sometimes', 'integer', 'between:1000,9999'],
        ]);

        $month = (int) ($validated['month'] ?? now()->month);
        $year = (int) ($validated['year'] ?? now()->year);

        return Inertia::render('SafetyControlBoard/Index', [
            ...$summary->forPeriod($month, $year),
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'report_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:1000-01-01', 'before_or_equal:9999-12-31', Rule::unique('safety_control_board_reports', 'report_date')],
            'light_moderate_count' => ['required', 'integer', 'min:0'],
            'severe_fatal_count' => ['required', 'integer', 'min:0'],
        ]);

        SafetyControlBoardReport::create($validated);
        broadcast(new SafetyControlBoardUpdated);

        return $this->redirectToReportDate($validated['report_date']);
    }

    public function update(Request $request, SafetyControlBoardReport $safetyControlBoardReport)
    {
        $validated = $request->validate([
            'report_date' => [
                'required',
                'date_format:Y-m-d',
                'after_or_equal:1000-01-01',
                'before_or_equal:9999-12-31',
                Rule::unique('safety_control_board_reports', 'report_date')->ignore($safetyControlBoardReport->id),
            ],
            'light_moderate_count' => ['required', 'integer', 'min:0'],
            'severe_fatal_count' => ['required', 'integer', 'min:0'],
        ]);

        $safetyControlBoardReport->update($validated);
        broadcast(new SafetyControlBoardUpdated);

        return $this->redirectToReportDate($validated['report_date']);
    }

    public function destroy(SafetyControlBoardReport $safetyControlBoardReport)
    {
        $reportDate = $safetyControlBoardReport->report_date->toDateString();
        $safetyControlBoardReport->delete();
        broadcast(new SafetyControlBoardUpdated);

        return $this->redirectToReportDate($reportDate);
    }

    private function redirectToReportDate(string $reportDate): RedirectResponse
    {
        $date = Carbon::parse($reportDate);

        return to_route('safety-control-board.index', [
            'month' => $date->month,
            'year' => $date->year,
        ]);
    }
}
