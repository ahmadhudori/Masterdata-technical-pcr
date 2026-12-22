<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Cek dan hapus unique pada kolom code jika masih ada
        $hasUnique = collect(DB::select("SHOW INDEX FROM table_tire_descs WHERE Key_name = 'table_tire_descs_code_unique'"))->isNotEmpty();
        if ($hasUnique) {
            Schema::table('table_tire_descs', function (Blueprint $table) {
                $table->dropUnique('table_tire_descs_code_unique');
            });
        }

        // 2. Cek dan hapus fulltext lama jika sudah ada
        $hasFullText = collect(DB::select("SHOW INDEX FROM table_tire_descs WHERE Key_name = 'ft_tire_descs_search'"))->isNotEmpty();
        if ($hasFullText) {
            Schema::table('table_tire_descs', function (Blueprint $table) {
                $table->dropFullText('ft_tire_descs_search');
            });
        }

        // 3. Buat ulang fulltext di blok Schema::table terpisah
        Schema::table('table_tire_descs', function (Blueprint $table) {
            $table->fullText([
                'code', 'status', 'size', 'machine', 'type_machine', 'pattern', 'load_index',
                'e_reg', 'approval_number', 'mold_number', 'type_status',
                'pic_spec', 'pic_konstruksi', 'size_status', 'type_drum'
            ], 'ft_tire_descs_search');
        });
    }

    public function down(): void
    {
        Schema::table('table_tire_descs', function (Blueprint $table) {
            $table->dropFullText('ft_tire_descs_search');
        });
        Schema::table('table_tire_descs', function (Blueprint $table) {
            $table->unique('code');
        });
    }
};