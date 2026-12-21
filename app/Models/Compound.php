<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * ============================================================================
 * MODEL: Compound (Tabel SQL Server: TMCOMPD)
 * ============================================================================
 * Merepresentasikan data Master Compound (Z) beserta nilai SPGR untuk
 * kebutuhan Masterspec, Sidewall, dan modul kalkulasi berat lainnya.
 */
class Compound extends Model
{
    /** Nama tabel pada database SQL Server */
    protected $table = 'TMCOMPD';

    /** Kolom yang diizinkan untuk pengisian massal (mass assignment) */
    protected $fillable = [
        'code_compd',
        'description',
        'spgr',
        'is_active',
        'created_by',
        'updated_by',
    ];

    /** Konversi tipe data otomatis saat dibaca oleh PHP / JSON */
    protected $casts = [
        'spgr'      => 'float',
        'is_active' => 'boolean',
    ];
}