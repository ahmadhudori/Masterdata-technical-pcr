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
        Schema::table('table_tire_descs', function (Blueprint $table) {
            $table->string('machine')->change();
            $table->string('type_machine')->change();
            $table->string('type_status')->change();
            $table->string('size_status')->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('table_tire_descs', function (Blueprint $table) {
            $table->enum('type_machine', ['One_Stage','Two_Stage'])->change();
            $table->enum('machine', ['PCR S', 'LTR S'])->nullable()->change();
            $table->enum('type_status', ['Test', 'Regular'])->change();
            $table->enum('size_status', ['Active', 'Inactive'])->change();
        });
    }
};
