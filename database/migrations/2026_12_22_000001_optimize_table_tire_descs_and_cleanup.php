<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Membersihkan 2 tabel lama (one_stage & two_stage), menyesuaikan aturan revisi TM1-TM9,
     * serta memasang index lintas database (SQL Server & MySQL) untuk skala jutaan baris.
     */
    public function up(): void
    {
        // 1. Bersihkan tabel lama yang sudah digantikan oleh table_tire_descs
        Schema::dropIfExists('one_stage_tire_descs');
        Schema::dropIfExists('two_stage_tire_descs');

        // 2. Penyesuaian struktur & index performa pada table_tire_descs
        Schema::table('table_tire_descs', function (Blueprint $table) {
            // Lepas unique tunggal pada code agar 1 code dapat memiliki banyak status (TM1-TM9)
            // $table->dropUnique('table_tire_descs_code_unique');
			DB::statement("
				IF EXISTS (
					SELECT 1 FROM sys.indexes
					WHERE name = 'table_tire_descs_code_unique'
					AND object_id = OBJECT_ID('table_tire_descs')
				)
					DROP INDEX [table_tire_descs_code_unique] ON [table_tire_descs];
			");

            // Penanda revisi terakhir per code agar toggle "Semua History" instan tanpa GROUP BY
            if (!Schema::hasColumn('table_tire_descs', 'is_latest')) {
                $table->boolean('is_latest')->default(true)->after('size_status');
            }

            // Composite unique pengganti: kombinasi code + status tidak boleh duplikat
            $table->unique(['code', 'status'], 'td_code_status_unique');

            // Index utama untuk default sort & cursor pagination (baik Semua History ON maupun OFF)
            $table->index(['is_latest', 'code', 'id'], 'idx_td_latest_code_id');
            $table->index(['code', 'id'], 'idx_td_code_id');

            // Index kolom filter, prefix search, & sorting (aman ukuran key di SQL Server & MySQL)
            $table->index(['status', 'is_latest', 'id'], 'idx_td_status_latest_id');
            $table->index(['size', 'is_latest', 'id'], 'idx_td_size_latest_id');
            $table->index(['pattern', 'is_latest', 'id'], 'idx_td_pattern_latest_id');
            $table->index(['mold_number', 'is_latest', 'id'], 'idx_td_mold_latest_id');
            $table->index(['approval_number', 'is_latest', 'id'], 'idx_td_approval_latest_id');
            $table->index(['type_machine', 'is_latest', 'id'], 'idx_td_type_machine_latest_id');
            $table->index(['size_status', 'is_latest', 'id'], 'idx_td_size_status_latest_id');
            $table->index(['created_at', 'is_latest', 'id'], 'idx_td_created_latest_id');
        });
    }

    /**
     * Rollback index & kolom is_latest ke kondisi sebelum optimasi.
     */
    public function down(): void
    {
        Schema::table('table_tire_descs', function (Blueprint $table) {
            $table->dropIndex('idx_td_created_latest_id');
            $table->dropIndex('idx_td_size_status_latest_id');
            $table->dropIndex('idx_td_type_machine_latest_id');
            $table->dropIndex('idx_td_approval_latest_id');
            $table->dropIndex('idx_td_mold_latest_id');
            $table->dropIndex('idx_td_pattern_latest_id');
            $table->dropIndex('idx_td_size_latest_id');
            $table->dropIndex('idx_td_status_latest_id');
            $table->dropIndex('idx_td_code_id');
            $table->dropIndex('idx_td_latest_code_id');
            $table->dropUnique('td_code_status_unique');

            if (Schema::hasColumn('table_tire_descs', 'is_latest')) {
                $table->dropColumn('is_latest');
            }

            $table->unique('code', 'table_tire_descs_code_unique');
        });
    }
};