<?php

use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::group(['middleware' => ['auth', 'verified'], 'prefix' => 'masterspec'], function () {
	Route::get('/input-material-tire-description',  function () {
		return Inertia::render('TireDescription/index');
	})->name('tire-description.index');
});