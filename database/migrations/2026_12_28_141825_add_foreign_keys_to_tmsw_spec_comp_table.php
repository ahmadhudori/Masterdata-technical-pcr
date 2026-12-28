<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('tmsw_spec_comp', function (Blueprint $table) {
            $table->foreign(['spec_id'], 'FK_TMSW_SPEC_COMP_SPEC')->references(['id'])->on('tmsw_spec')->onUpdate('no action')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('tmsw_spec_comp', function (Blueprint $table) {
            $table->dropForeign('FK_TMSW_SPEC_COMP_SPEC');
        });
    }
};
