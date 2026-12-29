<?php

use App\Http\Controllers\SidewallController;
use App\Http\Controllers\TreadController;
use App\Http\Controllers\TreadRpmController;
use Illuminate\Support\Facades\Route;

// ============================================================================
// ROUTE MODUL ORDER DIE: SIDEWALL & TREAD
// ============================================================================
Route::group(['middleware' => ['auth', 'verified'], 'prefix' => 'oder-die'], function () {
    // --- SIDEWALL ---
    Route::get('/sidewall', [SidewallController::class, 'index'])->name('order-die-sidewall.index');
    Route::post('/sidewall/live-preview', [SidewallController::class, 'livePreview'])->name('order-die-sidewall.live-preview');
    Route::post('/sidewall/generate-t107', [SidewallController::class, 'generateT107'])->name('order-die-sidewall.generate-t107');
    Route::post('/sidewall/sync-all', [SidewallController::class, 'syncAll'])->name('order-die-sidewall.sync-all');

    Route::get('/sidewall/specs', [SidewallController::class, 'listSpecs'])->name('order-die-sidewall.specs.index');
    Route::get('/sidewall/specs/export', [SidewallController::class, 'exportSpecs'])->name('order-die-sidewall.specs.export');
    Route::get('/sidewall/specs/{id}', [SidewallController::class, 'showSpec'])->whereNumber('id')->name('order-die-sidewall.specs.show');
    Route::post('/sidewall/specs', [SidewallController::class, 'storeSpec'])->name('order-die-sidewall.specs.store');
    Route::delete('/sidewall/specs/{id}', [SidewallController::class, 'destroySpec'])->whereNumber('id')->name('order-die-sidewall.specs.destroy');

    // --- TREAD ---
    Route::get('/tread', [TreadController::class, 'index'])->name('order-die-tread.index');
    Route::post('/tread/live-preview', [TreadController::class, 'livePreview'])->name('order-die-tread.live-preview');
    Route::post('/tread/generate-sheet', [TreadController::class, 'generateSheet'])->name('order-die-tread.generate-sheet');
    Route::post('/tread/sync-all', [TreadController::class, 'syncAll'])->name('order-die-tread.sync-all');

    Route::get('/tread/specs', [TreadController::class, 'listSpecs'])->name('order-die-tread.specs.index');
    Route::get('/tread/specs/export', [TreadController::class, 'exportSpecs'])->name('order-die-tread.specs.export');
    Route::get('/tread/specs/{id}', [TreadController::class, 'showSpec'])->whereNumber('id')->name('order-die-tread.specs.show');
    Route::post('/tread/specs', [TreadController::class, 'storeSpec'])->name('order-die-tread.specs.store');
    Route::delete('/tread/specs/{id}', [TreadController::class, 'destroySpec'])->whereNumber('id')->name('order-die-tread.specs.destroy');

    // --- TREAD RPM & RS ---
    Route::get('/tread-rpm', [TreadRpmController::class, 'index'])->name('order-die-tread-rpm.index');
    Route::get('/tread-rpm/specs', [TreadRpmController::class, 'listSpecs'])->name('order-die-tread-rpm.specs.index');
    Route::get('/tread-rpm/specs/{specId}', [TreadRpmController::class, 'showSpec'])->whereNumber('specId')->name('order-die-tread-rpm.specs.show');
    Route::post('/tread-rpm/live-preview', [TreadRpmController::class, 'livePreview'])->name('order-die-tread-rpm.live-preview');
    Route::post('/tread-rpm/save', [TreadRpmController::class, 'saveRpm'])->name('order-die-tread-rpm.save');
    Route::delete('/tread-rpm/{id}', [TreadRpmController::class, 'destroyRpm'])->whereNumber('id')->name('order-die-tread-rpm.destroy');






    });