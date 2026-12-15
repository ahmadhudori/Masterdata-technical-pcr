<?php

use App\Http\Controllers\SidewallController;
use Illuminate\Support\Facades\Route;

Route::group(['middleware' => ['auth', 'verified'], 'prefix' => 'oder-die'], function () {
	Route::get('/sidewall', [SidewallController::class, 'index'])->name('order-die-sidewall.index');
	Route::post('/sidewall/calculate', [SidewallController::class, 'calculate'])->name('order-die-sidewall.calculate');
});