<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('table_tread_spec', function (Blueprint $table) {
            $table->increments('id');
            $table->string('tread_type', 15)->default('symmetric');
            $table->string('die_no', 50)->default('');
            $table->string('code_no', 50)->default('');
            $table->string('cap_extruder', 10)->default('200');
            $table->tinyInteger('comp_count')->default(3);

            // Ringkasan hasil kalkulasi (untuk daftar Find, Masterlist, & pencarian cepat)
            $table->decimal('total_width_mm', 10, 2)->default(0);
            $table->decimal('crown_width_mm', 10, 2)->default(0);
            $table->decimal('ut_width_mm', 10, 2)->default(0);
            $table->decimal('base_width_mm', 10, 2)->default(0);
            $table->decimal('total_area_cm2', 10, 3)->default(0);
            $table->decimal('total_weight_kg', 10, 3)->default(0);

            // Konfigurasi lapisan kontur
            $table->boolean('ut_enabled')->default(true);
            $table->decimal('ut_ga', 8, 2)->default(0);
            $table->boolean('base_enabled')->default(false);
            $table->decimal('base_ga', 8, 2)->default(0);
            $table->boolean('wt_enabled')->default(true);
            $table->integer('crown_stop')->default(2);
            $table->boolean('wing_same')->default(true);
            $table->decimal('wt_bottom_r', 8, 2)->default(0);
            $table->decimal('wt_bottom_l', 8, 2)->default(0);
            $table->decimal('wt_tip_ga', 8, 2)->default(0.50);
            $table->boolean('antenna_enabled')->default(false);
            $table->string('antenna_mode', 15)->default('merge_ut');
            $table->decimal('antenna_offset_cl', 8, 2)->default(0);
            $table->decimal('antenna_width', 8, 2)->default(0);

            // Ringkasan Marking & sidik jari geometri kontur (SHA-256)
            $table->boolean('marking_enabled')->default(true);
            $table->string('marking_side', 10)->default('right');
            $table->string('marking_summary', 150)->default('');
            $table->string('contour_hash', 64)->default('');

            // Data mentah array kontur, groove, & marking
            $table->text('segments_json');
            $table->text('cap_gas_json');
            $table->text('marking_json')->nullable();

            $table->dateTime('created_at')->useCurrent();
            $table->dateTime('updated_at')->useCurrent();

            $table->unique(['die_no', 'code_no'], 'UQ_TREAD_SPEC_DIE_CODE');
            $table->index('die_no', 'IX_TREAD_SPEC_DIE_NO');
            $table->index('code_no', 'IX_TREAD_SPEC_CODE_NO');
            $table->index('contour_hash', 'IX_TREAD_SPEC_CONTOUR_HASH');
        });

        Schema::create('table_tread_spec_compd', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('spec_id');
            $table->tinyInteger('sort_order');
            $table->string('comp_key', 10);
            $table->string('comp_name', 80);
            $table->string('code_no', 50)->default('');
            $table->string('compd_code', 50)->default('');
            $table->decimal('length_mm', 10, 2)->default(0);
            $table->integer('qty_no')->default(1);
            $table->decimal('grav', 8, 4)->default(0);
            $table->decimal('width_mm', 10, 2)->default(0);
            $table->decimal('sec_area_cm2', 10, 3)->default(0);
            $table->decimal('volume_cc', 12, 3)->default(0);
            $table->decimal('weight_kg', 10, 3)->default(0);

            $table->foreign('spec_id', 'FK_TREAD_SPEC_COMPD_SPEC')
                ->references('id')
                ->on('table_tread_spec')
                ->onDelete('cascade');

            $table->index(['spec_id', 'sort_order'], 'IX_TREAD_SPEC_COMPD_SPEC');
            $table->index('compd_code', 'IX_TREAD_SPEC_COMPD_CODE');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('table_tread_spec_compd');
        Schema::dropIfExists('table_tread_spec');
    }
};