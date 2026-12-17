<?php

namespace Database\Factories;

use App\Models\TableTireDesc;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TableTireDesc>
 */
class TableTireDescFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            "code" => $this->faker->unique()->regexify('[A-Z]{3}-[0-9]{6}'),
			"status" => $this->faker->randomElement(['TM1', 'TM2', 'TM3']),
			"machine" => $this->faker->randomElement(['PCR S', 'LTR S']),
			"type_machine" => $this->faker->randomElement(['One Stage', 'Two Stage']),
			"size" => $this->faker->word(),
			"pattern" => $this->faker->word(),
			"load_index" => $this->faker->word(),
			"e_reg" => $this->faker->word(),
			"approval_number" => $this->faker->word(),
			"mold_number" => $this->faker->word(),
			"type_status" => $this->faker->randomElement(['Test', 'Regular']),
			"pic_spec" => $this->faker->name(),
			"pic_konstruksi" => $this->faker->name(),
			"size_status" => $this->faker->randomElement(['Active', 'Inactive']),
			"type_drum" => $this->faker->word(),
			"keterangan" => $this->faker->sentence(),
			];
    }
}
