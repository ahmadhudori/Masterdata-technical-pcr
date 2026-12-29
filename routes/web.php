<?php

use App\Http\Controllers\DashboardController;
use App\Http\Controllers\PermissionController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\TireDescController;
use App\Http\Controllers\UserController;
// use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Redirect;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Spatie\Permission\Models\Role;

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
	
	
	Route::get('/tire-description/filter-options', [TireDescController::class, 'filterOptions'])->name('tire-description.filter-options');
Route::get('/tire-description/export', [TireDescController::class, 'export'])->name('tire-description.export');
Route::get('/tire-description/create', [TireDescController::class, 'create'])->name('tire-description.create');

Route::get('/tire-description/{id}', [TireDescController::class, 'view'])
    ->whereNumber('id')
    ->name('tire-description.show');
Route::get('/tire-description/{id}/edit', [TireDescController::class, 'edit'])
    ->whereNumber('id')
    ->name('tire-description.edit');
Route::get('/tire-description/{id}/copy', [TireDescController::class, 'copy'])
    ->whereNumber('id')
    ->name('tire-description.copy');
Route::get('/tire-description/{id}/delete', [TireDescController::class, 'deleteForm'])
    ->whereNumber('id')
    ->name('tire-description.delete');	

	Route::get('/request-new-user-list', [UserController::class, 'reqNewUserList'])->name('request-new-users.list');
	Route::patch('/request-new-user/{requestNewUser}', [UserController::class, 'reqNewUserApprove'])->name('req-new-user.approve');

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


// Route without middleware
Route::get('/request-new-user', function () {
	$roles = Role::select('id', 'name')->get();
	return Inertia::render('Auth/RequestNewUser', [
		'roles' => $roles
	]);
	})->name('ReqNewUser');

Route::post('/request-new-user', [UserController::class, 'reqNewUser'])->name('ReqNewUser.submit');

require __DIR__.'/auth.php';
require __DIR__.'/reportPdm.php';
require __DIR__.'/masterspec.php';
require __DIR__.'/order.php';
require __DIR__.'/safetyControlBoard.php';
