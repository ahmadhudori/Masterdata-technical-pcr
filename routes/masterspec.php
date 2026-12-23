<?php

use App\Http\Controllers\CompoundController;
use App\Http\Controllers\TireDescController;
use Illuminate\Support\Facades\Route;

// ============================================================================
// ROUTE MODUL MASTERSPEC — INPUT MATERIAL
// ============================================================================
Route::group(['middleware' => ['auth', 'verified'], 'prefix' => 'masterspec'], function () {
    // Tire Description (Skala Jutaan Baris — Tabel: table_tire_descs)
    Route::get('/input-material-tire-description', [TireDescController::class, 'index'])->name('tire-description.index');
    Route::get('/input-material-tire-description/create', [TireDescController::class, 'create'])->name('tire-description.create');
    Route::get('/input-material-tire-description/filter-options', [TireDescController::class, 'filterOptions'])->name('tire-description.filter-options');
    Route::get('/input-material-tire-description/export', [TireDescController::class, 'export'])->name('tire-description.export');
    Route::delete('/input-material-tire-description/{id}', [TireDescController::class, 'destroy'])->whereNumber('id')->name('tire-description.destroy');

    // Compound (Z) — Master Compd (Tabel SQL Server: TMCOMPD)
    Route::get('/input-material-compound', [CompoundController::class, 'index'])->name('compound.index');
    Route::get('/input-material-compound/active-options', [CompoundController::class, 'activeOptions'])->name('compound.active-options');
    Route::post('/input-material-compound', [CompoundController::class, 'store'])->name('compound.store');
    Route::put('/input-material-compound/{id}', [CompoundController::class, 'update'])->whereNumber('id')->name('compound.update');
    Route::delete('/input-material-compound/{id}', [CompoundController::class, 'destroy'])->whereNumber('id')->name('compound.destroy');
});