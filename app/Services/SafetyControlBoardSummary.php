<?php

namespace App\Services;

use App\Models\SafetyControlBoardReport;
use Illuminate\Support\Collection;

class SafetyControlBoardSummary
{
    /**
     * @return array<string, mixed>
     */
    public function forPeriod(int $month, int $year): array
    {
        $yearReports = SafetyControlBoardReport::query()
            ->whereYear('report_date', $year)
            ->orderBy('report_date')
            ->get();
        $monthReports = $yearReports
            ->filter(fn (SafetyControlBoardReport $report) => $report->report_date->month === $month)
            ->values();

        $reportsByMonth = $yearReports->groupBy(
            fn (SafetyControlBoardReport $report) => $report->report_date->month,
        );

        return [
            'month' => $month,
            'year' => $year,
            'daysInMonth' => now()->setDate($year, $month, 1)->daysInMonth,
            'firstDayOffset' => now()->setDate($year, $month, 1)->dayOfWeekIso - 1,
            'reports' => $monthReports->keyBy(
                fn (SafetyControlBoardReport $report) => $report->report_date->toDateString(),
            ),
            'monthTotals' => [
                'lightModerate' => $monthReports->sum('light_moderate_count'),
                'severeFatal' => $monthReports->sum('severe_fatal_count'),
            ],
            'yearTotals' => [
                'lightModerate' => $yearReports->sum('light_moderate_count'),
                'severeFatal' => $yearReports->sum('severe_fatal_count'),
            ],
            'monthlySummary' => collect(range(1, 12))->map(
                fn (int $summaryMonth) => $this->summarizeMonth(
                    $summaryMonth,
                    $reportsByMonth->get($summaryMonth, collect()),
                ),
            ),
        ];
    }

    /**
     * @param  Collection<int, SafetyControlBoardReport>  $reports
     * @return array<string, int>
     */
    private function summarizeMonth(int $month, Collection $reports): array
    {
        return [
            'month' => $month,
            'lightModerate' => $reports->sum('light_moderate_count'),
            'severeFatal' => $reports->sum('severe_fatal_count'),
        ];
    }
}
