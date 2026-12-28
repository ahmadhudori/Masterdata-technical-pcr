<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const TABLE = 'table_tire_descs';

    private const SEARCH_COLUMNS = [
        'code',
        'status',
        'type_machine',
        'machine',
        'size',
        'pattern',
        'load_index',
        'e_reg',
        'approval_number',
        'mold_number',
        'type_status',
        'pic_spec',
        'pic_konstruksi',
        'size_status',
        'type_drum',
    ];

    private const INDEX = 'table_tire_descs_search_text_fulltext';

    private const INSERT_TRIGGER = 'table_tire_descs_search_text_insert';

    private const UPDATE_TRIGGER = 'table_tire_descs_search_text_update';

    public function up(): void
    {
        Schema::create(self::TABLE, function (Blueprint $table) {
            $table->id();
            $table->string('code');
            $table->string('status');
            $table->string('type_machine');
            $table->string('machine')->nullable();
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
            $table->boolean('is_latest')->default(true);
            $table->text('keterangan')->nullable();
            $table->text('search_text')->nullable();
            $table->timestamps();

            $table->unique(['code', 'status'], 'td_code_status_unique');
            $table->index(['is_latest', 'code', 'id'], 'idx_td_latest_code_id');
            $table->index(['code', 'id'], 'idx_td_code_id');
            $table->index(['status', 'is_latest', 'id'], 'idx_td_status_latest_id');
            $table->index(['size', 'is_latest', 'id'], 'idx_td_size_latest_id');
            $table->index(['pattern', 'is_latest', 'id'], 'idx_td_pattern_latest_id');
            $table->index(['mold_number', 'is_latest', 'id'], 'idx_td_mold_latest_id');
            $table->index(['approval_number', 'is_latest', 'id'], 'idx_td_approval_latest_id');
            $table->index(['type_machine', 'is_latest', 'id'], 'idx_td_type_machine_latest_id');
            $table->index(['size_status', 'is_latest', 'id'], 'idx_td_size_status_latest_id');
            $table->index(['created_at', 'is_latest', 'id'], 'idx_td_created_latest_id');
        });

        if (DB::connection()->getDriverName() !== 'mysql') {
            return;
        }

        DB::unprepared('DROP TRIGGER IF EXISTS `'.self::INSERT_TRIGGER.'`');
        DB::unprepared('DROP TRIGGER IF EXISTS `'.self::UPDATE_TRIGGER.'`');
        DB::unprepared($this->createTriggerSql(self::INSERT_TRIGGER, 'INSERT'));
        DB::unprepared($this->createTriggerSql(self::UPDATE_TRIGGER, 'UPDATE'));

        $lastId = (int) DB::table(self::TABLE)->max('id');
        $searchText = $this->searchTextExpression();
        $chunkSize = 10000;

        for ($firstId = 1; $firstId <= $lastId; $firstId += $chunkSize) {
            DB::table(self::TABLE)
                ->whereBetween('id', [$firstId, $firstId + $chunkSize - 1])
                ->update(['search_text' => DB::raw($searchText)]);
        }

        $indexExists = DB::table('information_schema.statistics')
            ->where('table_schema', DB::connection()->getDatabaseName())
            ->where('table_name', self::TABLE)
            ->where('index_name', self::INDEX)
            ->exists();

        if (! $indexExists) {
            DB::unprepared(
                'ALTER TABLE `'.self::TABLE.'` ADD FULLTEXT INDEX `'.self::INDEX.'` (`search_text`) WITH PARSER ngram'
            );
        }
    }

    public function down(): void
    {
        if (DB::connection()->getDriverName() === 'mysql') {
            DB::unprepared('DROP TRIGGER IF EXISTS `'.self::INSERT_TRIGGER.'`');
            DB::unprepared('DROP TRIGGER IF EXISTS `'.self::UPDATE_TRIGGER.'`');

            $indexExists = DB::table('information_schema.statistics')
                ->where('table_schema', DB::connection()->getDatabaseName())
                ->where('table_name', self::TABLE)
                ->where('index_name', self::INDEX)
                ->exists();

            if ($indexExists) {
                DB::unprepared('ALTER TABLE `'.self::TABLE.'` DROP INDEX `'.self::INDEX.'`');
            }
        }

        Schema::dropIfExists(self::TABLE);
    }

    private function createTriggerSql(string $name, string $event): string
    {
        $columns = implode(', ', array_map(
            fn ($column) => 'NEW.`'.$column.'`',
            self::SEARCH_COLUMNS
        ));

        return 'CREATE TRIGGER `'.$name.'` BEFORE '.$event.' ON `'.self::TABLE.'` '
            .'FOR EACH ROW SET NEW.`search_text` = CONCAT_WS(\' \', '.$columns.')';
    }

    private function searchTextExpression(): string
    {
        $columns = implode(', ', array_map(
            fn ($column) => '`'.$column.'`',
            self::SEARCH_COLUMNS
        ));

        return 'CONCAT_WS(\' \', '.$columns.')';
    }
};