<?php

use App\Http\Controllers\DashboardController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PermissionController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\TireDescController;
use App\Http\Controllers\UserController;
// use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Redirect;
use Illuminate\Support\Facades\Route;

// Route::get('/', function () {
//     return Inertia::render('Welcome', [
//         'canLogin' => Route::has('login'),
//         'canRegister' => Route::has('register'),
//         'laravelVersion' => Application::VERSION,
//         'versi_php' => PHP_VERSION,
//     ]);
// });

Route::get('/', function () {
	return Redirect::route('dashboard');
});

Route::group(['middleware' => ['auth', 'verified']], function () {
	
	Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');
	Route::get('/Analytic', [DashboardController::class, 'index'])->name('Analytic');
	
	Route::get('/tire-description/export', [TireDescController::class, 'export'])
    ->name('tire-description.export');

	Route::get('/request-new-user-list', [UserController::class, 'reqNewUserList'])
        ->middleware('role:Tech Spec')
        ->name('request-new-users.list');
	Route::patch('/request-new-user/{requestNewUser}', [UserController::class, 'reqNewUserApprove'])
        ->middleware('role:Tech Spec')
        ->name('req-new-user.approve');
    Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markRead'])
        ->name('notifications.read');

	// Route Role & Permission
	Route::resource('/permissions', PermissionController::class);
	Route::resource('/roles', RoleController::class)->except('show');
	Route::resource('/users', UserController::class);
	
	// Route Profile
	Route::middleware('auth')->group(function () {
		Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
		Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
		Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');
	});
});
require __DIR__.'/auth.php';
require __DIR__.'/reportPdm.php';
require __DIR__.'/masterspec.php';
require __DIR__.'/order.php';
require __DIR__.'/safetyControlBoard.php';
