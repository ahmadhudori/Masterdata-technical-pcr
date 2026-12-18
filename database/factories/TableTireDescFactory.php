<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TableTireDescFactory>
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
            "code" => $this->faker->unique()->regexify('[A-Z0-9]{10}'),
			"status" => $this->faker->randomElement(['TM1', 'TM2', 'TM3']),
			"machine" => $this->faker->randomElement(['PCR_S', 'LTR_S']),
			"type_machine" => $this->faker->randomElement(['One_Stage', 'Two_Stage']),
			"size" => $this->faker->word(),
			"pattern" => $this->faker->word(),
			"load_index" => $this->faker->word(),
			"e_reg" => $this->faker->word(),
			"approval_number" => $this->faker->word(),
			"mold_number" => $this->faker->word(),
			"type_status" => $this->faker->randomElement(['Test', 'Regular']),
			"pic_spec" => $this->faker->word(),
			"pic_konstruksi" => $this->faker->word(),
			"size_status" => $this->faker->randomElement(['Active', 'Inactive']),
			"type_drum" => $this->faker->randomElement(['Tebal', 'Tipis']),
			"keterangan" => $this->faker->text(),
        ];
    }
}
