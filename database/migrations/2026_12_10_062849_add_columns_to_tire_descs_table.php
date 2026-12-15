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
        Schema::table('one_stage_tire_descs', function (Blueprint $table) {
            $table->enum('type_status', ['Test', 'Regular'])->after('mold_number');
			$table->enum('size_status', ['Active', 'Inactive'])->after('type_status');
			$table->string('pic_spec')->after('type_status');
			$table->string('pic_konstruksi')->after('pic_spec');
        });
        Schema::table('two_stage_tire_descs', function (Blueprint $table) {
            $table->enum('type_status', ['Test', 'Regular'])->after('mold_number');
			$table->enum('size_status', ['Active', 'Inactive'])->after('type_status');
			$table->string('pic_spec')->after('type_status');
			$table->string('pic_konstruksi')->after('pic_spec');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('one_stage_tire_descs', function (Blueprint $table) {
            $table->dropColumn(['type_status', 'size_status', 'pic_spec', 'pic_konstruksi']);
        });
        Schema::table('two_stage_tire_descs', function (Blueprint $table) {
            $table->dropColumn(['type_status', 'size_status', 'pic_spec', 'pic_konstruksi']);
        });
    }
};
