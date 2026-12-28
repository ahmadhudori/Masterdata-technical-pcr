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
        Schema::create('tmsw_spec_comp', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('spec_id');
            $table->tinyInteger('sort_order');
            $table->boolean('is_main')->default(false);
            $table->string('anchor_mode', 20)->default('custom');
            $table->decimal('cl_mm', 10)->default(0);
            $table->integer('start_idx')->default(0);
            $table->string('comp_name', 80);
            $table->string('code_no', 50)->default('');
            $table->string('compd_code', 50)->default('');
            $table->decimal('length_mm', 10)->default(0);
            $table->integer('qty_no')->default(2);
            $table->decimal('grav', 8, 4)->default(1);
            $table->decimal('width_mm', 10)->default(0);
            $table->decimal('sec_area_cm2', 10, 3)->default(0);
            $table->decimal('volume_cc', 12, 3)->default(0);
            $table->decimal('weight_kg', 10, 3)->default(0);
            $table->text('widths_json')->nullable();
            $table->text('gauges_json')->nullable();

            $table->index(['spec_id', 'sort_order'], 'ix_tmsw_spec_comp_spec');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('tmsw_spec_comp');
    }
};
