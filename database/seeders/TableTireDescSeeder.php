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

        $total = 10000;      // Total data yang diinginkan
        $chunkSize = 100;   // Proses per 1.00 baris

        for ($i = 0; $i < $total; $i += $chunkSize) {
            // make() hanya membuat array data tanpa menyimpan objek ke DB/Collection besar
            $records = TableTireDesc::factory()
                ->count($chunkSize)
                ->make()
                ->toArray();

            // Langsung insert batch ke database
            DB::table('table_tire_descs')->insert($records);
            
            // Bersihkan variabel dari memori setiap selesai 1 batch
            unset($records);
        }

    }
}
