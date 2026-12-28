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
        Schema::create('table_compound', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->string('code', 10)->unique('uq_tmcompd_code');
            $table->text('compound_material');
            $table->text('silica_or_cb');
            $table->string('spgr', 10)->index('idx_tmcompd_active');
            $table->text('note')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('table_compound');
    }
};
