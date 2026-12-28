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
        Schema::create('tmsw_spec', function (Blueprint $table) {
            $table->increments('id');
            $table->string('sidewall_type', 10)->default('black');
            $table->string('die_no', 50)->default('');
            $table->string('code_no', 50)->default('')->index('ix_tmsw_spec_code_no');
            $table->string('assembly_name', 150)->default('');
            $table->tinyInteger('comp_count')->default(1);
            $table->decimal('total_width_mm', 10)->default(0);
            $table->decimal('total_area_cm2', 10, 3)->default(0);
            $table->boolean('show_splice_dim')->default(true);
            $table->boolean('color_mode')->default(false);
            $table->text('outer_segments_json');
            $table->text('outer_gauges_json');
            $table->text('non_ss_json')->nullable();
            $table->dateTime('created_at')->useCurrent();
            $table->dateTime('updated_at')->useCurrent();

            $table->unique(['die_no', 'sidewall_type'], 'uq_tmsw_spec_die_type');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('tmsw_spec');
    }
};
