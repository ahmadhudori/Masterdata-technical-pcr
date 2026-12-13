<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;

class SafetyControlBoardReport extends Model
{
    protected $fillable = [
        'report_date',
        'light_moderate_count',
        'severe_fatal_count',
    ];

    protected $casts = [
        'light_moderate_count' => 'integer',
        'severe_fatal_count' => 'integer',
    ];

    protected $appends = ['day_status'];

    public function getReportDateAttribute(string $value): Carbon
    {
        return Carbon::parse($value);
    }

    public function getDayStatusAttribute(): string
    {
        if ($this->severe_fatal_count > 0) {
            return 'red';
        }

        if ($this->light_moderate_count > 0) {
            return 'yellow';
        }

        return 'green';
    }
}
