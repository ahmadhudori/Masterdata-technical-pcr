<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('TMSW_SPEC', function (Blueprint $table) {
            $table->increments('id');
            $table->string('sidewall_type', 10)->default('black');
            $table->string('die_no', 50)->default('');
            $table->string('code_no', 50)->default('');
            $table->string('assembly_name', 150)->default('');
            $table->tinyInteger('comp_count')->default(1);
            $table->decimal('total_width_mm', 10, 2)->default(0);
            $table->decimal('total_area_cm2', 10, 3)->default(0);
            $table->boolean('show_splice_dim')->default(true);
            $table->boolean('color_mode')->default(false);
            $table->text('outer_segments_json');
            $table->text('outer_gauges_json');
            $table->text('non_ss_json')->nullable();
            $table->dateTime('created_at')->useCurrent();
            $table->dateTime('updated_at')->useCurrent();

            $table->unique(['die_no', 'sidewall_type'], 'UQ_TMSW_SPEC_DIE_TYPE');
            $table->index('code_no', 'IX_TMSW_SPEC_CODE_NO');
        });

        Schema::create('TMSW_SPEC_COMP', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('spec_id');
            $table->tinyInteger('sort_order');
            $table->boolean('is_main')->default(false);
            $table->string('anchor_mode', 20)->default('custom');
            $table->decimal('cl_mm', 10, 2)->default(0);
            $table->integer('start_idx')->default(0);
            $table->string('comp_name', 80);
            $table->string('code_no', 50)->default('');
            $table->string('compd_code', 50)->default('');
            $table->decimal('length_mm', 10, 2)->default(0);
            $table->integer('qty_no')->default(2);
            $table->decimal('grav', 8, 4)->default(1.0000);
            $table->decimal('width_mm', 10, 2)->default(0);
            $table->decimal('sec_area_cm2', 10, 3)->default(0);
            $table->decimal('volume_cc', 12, 3)->default(0);
            $table->decimal('weight_kg', 10, 3)->default(0);
            $table->text('widths_json')->nullable();
            $table->text('gauges_json')->nullable();

            $table->foreign('spec_id', 'FK_TMSW_SPEC_COMP_SPEC')
                ->references('id')
                ->on('TMSW_SPEC')
                ->onDelete('cascade');

            $table->index(['spec_id', 'sort_order'], 'IX_TMSW_SPEC_COMP_SPEC');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('TMSW_SPEC_COMP');
        Schema::dropIfExists('TMSW_SPEC');
    }
};