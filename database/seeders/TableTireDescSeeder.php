<?php

namespace Database\Seeders;

use App\Models\TableTireDesc;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class TableTireDescSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        DB::connection()->disableQueryLog();

		$totalRows = 500000;
		$chunkSize = 500;
		$now = now();

        $factory = TableTireDesc::factory();
        $rows = [];

        for ($i = 1; $i <= $totalRows; $i++) {
            // Reset unique generator tiap awal chunk
            if (($i - 1) % $chunkSize === 0) {
                fake()->unique(true);
            }

            $attributes = $factory->definition();

            // Dijamin unik hingga 500.000 baris & lebih cepat daripada unique()->regexify()
            $attributes['code'] = sprintf('SPC-%06d', $i);
            $attributes['created_at'] = $now;
            $attributes['updated_at'] = $now;

            $rows[] = $attributes;

            if (count($rows) === $chunkSize) {
                DB::table('table_tire_descs')->insert($rows);
                $rows = [];
            }
        }

        if ($rows !== []) {
            DB::table('table_tire_descs')->insert($rows);
        }
    }
}
