<?php

namespace Database\Factories;

use App\Models\TwoStageTireDesc;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<TwoStageTireDesc>
 */
class TwoStageTireDescFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            "code" => $this->faker->unique()->bothify('??-#####'),
			"status" => $this->faker->randomElement(['TM1', 'TM2', 'TM3']),
			"machine" => $this->faker->word(),
			"size" => $this->faker->word(),
			"pattern" => $this->faker->word(),
			"load_index" => $this->faker->word(),
			"e_reg" => $this->faker->word(),
			"approval_number" => $this->faker->word(),
			"mold_number" => $this->faker->word(),
			"drum" => $this->faker->word(),
            "pic_konstruksi" => $this->faker->word(),
            "type_status" => fake()->randomElement(['Regular','Test']),
            "size_status" => fake()->randomElement(['Inactive','Active']),
            "pic_spec" => $this->faker->word(),
        ];
    }
}
