<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasIndex('users', 'users_email_unique')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropUnique('users_email_unique');
            });
        }

        if (Schema::hasColumn('password_reset_tokens', 'email')) {
            // Invalidate tokens created under the old email-based reset flow.
            DB::table('password_reset_tokens')->delete();
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('password_reset_tokens', 'email')) {
            DB::table('password_reset_tokens')->delete();
        }
    }
};
