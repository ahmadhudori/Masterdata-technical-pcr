<?php

namespace Database\Seeders;

use App\Models\OneStageTireDesc;
use App\Models\TwoStageTireDesc;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class TireDescSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        OneStageTireDesc::factory()->count(10000)->create();
        TwoStageTireDesc::factory()->count(10000)->create();
    }
}
