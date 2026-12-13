<?php

use App\Http\Controllers\SafetyControlBoardController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/safety-control-board', [SafetyControlBoardController::class, 'index'])
        ->middleware('permission:safety control board index')
        ->name('safety-control-board.index');

    Route::post('/safety-control-board', [SafetyControlBoardController::class, 'store'])
        ->middleware(['role:Tech Spec', 'permission:safety control board create'])
        ->name('safety-control-board.store');

    Route::put('/safety-control-board/{safetyControlBoardReport}', [SafetyControlBoardController::class, 'update'])
        ->middleware(['role:Tech Spec', 'permission:safety control board edit'])
        ->name('safety-control-board.update');

    Route::delete('/safety-control-board/{safetyControlBoardReport}', [SafetyControlBoardController::class, 'destroy'])
        ->middleware(['role:Tech Spec', 'permission:safety control board delete'])
        ->name('safety-control-board.destroy');
});
