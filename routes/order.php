<?php

use App\Http\Controllers\SidewallController;
use Illuminate\Support\Facades\Route;

// ============================================================================
// ROUTE MODUL ORDER DIE: SIDEWALL
// ============================================================================
Route::group(['middleware' => ['auth', 'verified'], 'prefix' => 'oder-die'], function () {
    // Halaman utama workspace Sidewall
    Route::get('/sidewall', [SidewallController::class, 'index'])->name('order-die-sidewall.index');

    // Endpoint kalkulasi & sinkronisasi real-time (AJAX JSON)
    Route::post('/sidewall/live-preview', [SidewallController::class, 'livePreview'])->name('order-die-sidewall.live-preview');
    Route::post('/sidewall/generate-t107', [SidewallController::class, 'generateT107'])->name('order-die-sidewall.generate-t107');
    Route::post('/sidewall/sync-all', [SidewallController::class, 'syncAll'])->name('order-die-sidewall.sync-all');

    // Endpoint CRUD & Export Excel database TMSW_SPEC
    Route::get('/sidewall/specs', [SidewallController::class, 'listSpecs'])->name('order-die-sidewall.specs.index');
    Route::get('/sidewall/specs/export', [SidewallController::class, 'exportSpecs'])->name('order-die-sidewall.specs.export');
    Route::get('/sidewall/specs/{id}', [SidewallController::class, 'showSpec'])->whereNumber('id')->name('order-die-sidewall.specs.show');
    Route::post('/sidewall/specs', [SidewallController::class, 'storeSpec'])->name('order-die-sidewall.specs.store');
    Route::delete('/sidewall/specs/{id}', [SidewallController::class, 'destroySpec'])->whereNumber('id')->name('order-die-sidewall.specs.destroy');
});