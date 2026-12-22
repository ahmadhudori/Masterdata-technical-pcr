<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * ============================================================================
 * MIGRATION: Tabel Master Compound (TMCOMPD)
 * ============================================================================
 * Menyimpan master kode compound (Z), deskripsi, nilai Specific Gravity (SPGR),
 * status aktif/non-aktif, serta informasi audit pembuat & pengubah data.
 */
return new class extends Migration
{
    /** Membuat tabel TMCOMPD pada SQL Server */
    public function up(): void
    {
        Schema::create('TMCOMPD', function (Blueprint $table) {
            $table->id();
            $table->string('code_compd', 50)->unique('UQ_TMCOMPD_CODE');
            $table->string('description', 150)->nullable();
            $table->decimal('spgr', 8, 3)->default(0);
            $table->boolean('is_active')->default(true);
            $table->string('created_by', 100)->nullable();
            $table->string('updated_by', 100)->nullable();
            $table->timestamps();

            $table->index('is_active', 'IDX_TMCOMPD_ACTIVE');
        });
    }

    /** Menghapus tabel TMCOMPD saat rollback */
    public function down(): void
    {
        Schema::dropIfExists('TMCOMPD');
    }
};