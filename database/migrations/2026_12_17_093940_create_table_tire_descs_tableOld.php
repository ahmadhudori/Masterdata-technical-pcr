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
        Schema::create('table_tire_descs', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
			$table->string('status');
			$table->enum('machine', ['PCR S', 'LTR S'])->nullable();
			$table->enum('type_machine', ['One Stage', 'Two Stage'])->nullable();
			$table->string('size');
			$table->string('pattern');
			$table->string('load_index');
			$table->string('e_reg');
			$table->string('approval_number');
			$table->string('mold_number');
			$table->enum('type_status', ['Test', 'Regular']);
			$table->string('pic_spec');
			$table->string('pic_konstruksi');
			$table->enum('size_status', ['Active', 'Inactive']);
			$table->string('type_drum')->nullable();
			$table->text('keterangan')->nullable();
            $table->timestamps();
        }); 
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('table_tire_descs');
    }
};
