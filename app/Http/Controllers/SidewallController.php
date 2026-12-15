<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Services\Sidewall\SidewallEngine;
use Inertia\Inertia;
use Inertia\Response;
use JsonException;

class SidewallController extends Controller
{
    public function index(): Response
	{
		$data = $this->defaultData();
		return $this->renderPage($data);
	}

	public function calculate(Request $request): Response
	{
		$validated = $request->validate([
			'payload_json' => ['required', 'string'],
		]);

		try {
			$data = json_decode(
				$validated['payload_json'],
				true,
				512,
				JSON_THROW_ON_ERROR
			);
		} catch (JsonException $exception) {
			abort(422, 'Format JSON tidak valid.');
		}

		if (!is_array($data)) {
			abort(422, 'Data konfigurasi tidak valid.');
		}

		return $this->renderPage($data);
	}

	private function renderPage(array $data): Response
	{
		$result = SidewallEngine::calculate($data);

		return Inertia::render('OrderDie/Sidewall/Index', [
			'formData' => $data,
			'result' => $result,
		]);
	}

	private function defaultData(): array
	{
		return [
			'meta' => [
				'assembly' => '',
				'die_no' => '',
				'code_no' => '',
				'gt' => 'GT',
				'date' => now()->format('d-M-y'),
				'size' => '',
				'design' => '',
				'spec_no' => '',
				'rev_no' => 'T1-07 Rev. No. : 2',
			],
			'segments' => [15, 20, 15],
			'gauges' => [0.5, 2.5, 2.5, 0.5],
			'components' => [
				[
					'name' => 'SW',
					'code_no' => '',
					'compd' => '',
					'length' => 1500,
					'no' => 2,
					'grav' => 1.096,
					'is_main' => 1,
					'widths' => [],
					'gauges' => [],
				],
				[
					'name' => 'Comp 2',
					'code_no' => '',
					'compd' => '',
					'length' => 1500,
					'no' => 2,
					'grav' => 1.132,
					'is_main' => 0,
					'widths' => [0, 15],
					'gauges' => [0.5, 2.5],
				],
			],
			'show_splice_dim' => 1,
			'color_mode' => 0
		];
	}
}
