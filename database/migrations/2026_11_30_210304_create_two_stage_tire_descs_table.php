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
        Schema::create('two_stage_tire_descs', function (Blueprint $table) {
            $table->id();
			$table->string('code')->unique();
			$table->string('status');
			$table->string('machine');
			$table->string('size');
			$table->string('pattern');
			$table->string('load_index');
			$table->string('e_reg');
			$table->string('approval_number');
			$table->string('mold_number');
			$table->string('drum');
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('two_stage_tire_descs');
    }
};
