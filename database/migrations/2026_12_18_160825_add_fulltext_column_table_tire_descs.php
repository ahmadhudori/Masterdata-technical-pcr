<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('table_tire_descs', function (Blueprint $table) {
            // FULLTEXT index untuk pencarian cepat di 15 kolom
            $table->fullText([
                'code', 'status', 'size',
                'pattern', 'load_index', 'e_reg', 'approval_number',
                'mold_number', 'pic_spec',
                'pic_konstruksi', 'type_drum'
            ], 'ft_tire_descs_search');

            // Index standar untuk mempercepat default sorting (code + id)
            $table->index(['code', 'id'], 'idx_tire_descs_code_id');
        });
    }

    public function down(): void
    {
        Schema::table('table_tire_descs', function (Blueprint $table) {
            $table->dropFullText('ft_tire_descs_search');
            $table->dropIndex('idx_tire_descs_code_id');
        });
    }
};
