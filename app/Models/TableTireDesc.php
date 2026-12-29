<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class TableTireDesc extends Model
{
    /** @use HasFactory<\Database\Factories\TableTireDescFactory> */
    use HasFactory;

    protected $table = 'table_tire_descs';

    protected $fillable = [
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
        'is_latest',
        'type_drum',
        'keterangan',
    ];

    protected function casts(): array
    {
        return [
            'is_latest' => 'boolean',
        ];
    }
}
