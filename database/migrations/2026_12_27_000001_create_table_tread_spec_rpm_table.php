<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('table_tread_spec_rpm', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('spec_id');
            // Identitas Mesin & Layout (1 Die Tread = maksimal 1 setting aktif per mesin)
            $table->string('machine', 10);                  // KTE1, KTE2, KTE3, DTE1, DTE2, DTE3, DTE4
            $table->string('layout_type', 20)->default('standard'); // standard | dte3

            // Header Cetak & Identitas
            $table->string('code_no_tread', 50)->default('');
            $table->string('die_no_prefix', 20)->default('(D)');
            $table->string('type_compound', 80)->default('');
            $table->string('marking_code_override', 80)->default('');

            // Toleransi Dimensi
            $table->string('crown_width_tol', 20)->default('3');
            $table->string('total_width_tol', 20)->default('3');
            $table->string('length_tol_std', 20)->default('3');
            $table->string('length_tol_dte3', 20)->default('5');
            $table->string('weight_tol_gr', 20)->default('80');

            // Camera & Running Scale (dipakai bersama di kedua layout)
            $table->string('camera1_val', 30)->default('');
            $table->string('camera1_tol', 20)->default('2');
            $table->string('camera2_val', 30)->default('');
            $table->string('camera2_tol', 20)->default('2');
            $table->string('rs1_val', 30)->default('');
            $table->string('rs1_tol', 20)->default('');
            $table->string('rs2_val', 30)->default('');
            $table->string('rs2_tol', 20)->default('');

            // Parameter Khusus Layout Standar (KTE1-3 & DTE1,2,4)
            $table->string('unders_width_val', 30)->default('');
            $table->string('unders_width_tol', 20)->default('1,0');
            $table->string('unders_gauge_val', 30)->default('');
            $table->string('unders_gauge_tol', 20)->default('0.2');
            $table->string('set_counter_val', 40)->default('BARCODE');
            $table->string('set_counter_unit', 20)->default('pcs');
            $table->text('std_rows_json')->nullable();

            // Parameter Khusus Layout DTE 3
            $table->string('cement_shoulder_code', 30)->default('CM1');
            $table->string('cement_shoulder_set', 10)->default('OFF');
            $table->string('cement_splice_code', 30)->default('CM 3');
            $table->string('cement_splice_set', 10)->default('ON');
            $table->text('dte3_comp_json')->nullable();
            $table->text('dte3_speed_json')->nullable();
            $table->text('dte3_tol_json')->nullable();

            // Remark & Footer Dokumen
            $table->text('remark')->nullable();
            $table->string('spec_no', 100)->default('');
            $table->string('issued_date', 50)->default('');
            $table->string('approved_name', 80)->default('');
            $table->string('engineer_name', 80)->default('');
            $table->string('form_code', 60)->default('');

            $table->unsignedBigInteger('updated_by')->nullable();
            $table->timestamps();

            $table->foreign('spec_id', 'fk_tread_spec_rpm_spec')
                ->references('id')
                ->on('table_tread_spec')
                ->onDelete('cascade');

            $table->unique(['spec_id', 'machine'], 'uq_tread_spec_rpm_spec_machine');
            $table->index('machine', 'idx_tread_spec_rpm_machine');
            $table->index('code_no_tread', 'idx_tread_spec_rpm_code');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('table_tread_spec_rpm');
    }
};