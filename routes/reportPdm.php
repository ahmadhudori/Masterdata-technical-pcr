<?php

use App\Http\Controllers\ReportPdmController;
use Illuminate\Support\Facades\Route;

Route::group(['middleware' => ['auth', 'verified']], function () {
	Route::resource('/report-pdm', ReportPdmController::class);

	// Route Report PDM Konstruksi
	Route::get('/report-pdm/{id}/edit-konstruksi', [ReportPdmController::class, 'editKonstruksi'])->name('report-pdm.edit-konstruksi');
	Route::put('/report-pdm/{id}/update-konstruksi', [ReportPdmController::class, 'updateKonstruksi'])->name('report-pdm.update-konstruksi');

	// Route Report PDM Material
	Route::get('/report-pdm/{id}/edit-material', [ReportPdmController::class, 'editMaterial'])->name('report-pdm.edit.material');
	Route::put('/report-pdm/{id}/update-material', [ReportPdmController::class, 'updateMaterial'])->name('report-pdm.update.material');

	// Route Report PDM Curing & Building
	Route::get('/report-pdm/{id}/edit-curing-building', [ReportPdmController::class, 'editCuringBuilding'])->name('report-pdm.edit.curing-building');
	Route::put('/report-pdm/{id}/update-curing-building', [ReportPdmController::class, 'updateCuringBuilding'])->name('report-pdm.update.curing-building');
});