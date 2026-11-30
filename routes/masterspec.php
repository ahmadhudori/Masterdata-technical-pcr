<?php

use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;

Route::group(['middleware' => ['auth', 'verified'], 'prefix' => 'masterspec'], function () {
	Route::get('/input-material-tire-description',  function () {
		return Application::VERSION;
	})->name('tire-description.index');
});