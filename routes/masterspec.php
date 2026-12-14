<?php

use App\Http\Controllers\TireDescController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::group(['middleware' => ['auth', 'verified'], 'prefix' => 'masterspec'], function () {
	Route::get('/input-material-tire-description', [TireDescController::class, 'index'])->name('tire-description.index');
	Route::get('/input-material-tire-description/create', [TireDescController::class, 'create'])->name('tire-description.create');
});