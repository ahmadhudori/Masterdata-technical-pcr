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
        Schema::create('table_tire_descs_delete', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->string('code');
            $table->string('status');
            $table->string('machine');
            $table->string('type_machine');
            $table->string('size');
            $table->string('pattern');
            $table->string('load_index');
            $table->string('e_reg');
            $table->string('approval_number');
            $table->string('mold_number');
            $table->string('type_status');
            $table->string('pic_spec');
            $table->string('pic_konstruksi');
            $table->string('size_status');
            $table->string('type_drum')->nullable();
            $table->text('keterangan')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->string('deleted_by')->nullable();

            $table->index(['code', 'status', 'size', 'machine', 'type_machine', 'pattern', 'load_index', 'e_reg', 'approval_number', 'mold_number', 'type_status', 'pic_spec', 'pic_konstruksi', 'size_status', 'type_drum'], 'ft_tire_descs_search');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('table_tire_descs_delete');
    }
};
