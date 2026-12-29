<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

test('login screen can be rendered', function () {
    $response = $this->get('/login');

    $response->assertStatus(200);
});

test('users can authenticate using the login screen', function () {
    $user = User::factory()->create();

    $response = $this->post('/login', [
        'name' => $user->name,
        'password' => 'password',
    ]);

    $this->assertAuthenticated();
    $response->assertRedirect(route('dashboard', absolute: false));
});

test('legacy plaintext passwords are rehashed and remain usable', function () {
    $now = now();
    $userId = DB::table('users')->insertGetId([
        'name' => 'Legacy User',
        'email' => 'legacy@example.com',
        'password' => 'legacy-plaintext-password',
        'created_at' => $now,
        'updated_at' => $now,
    ]);

    $migration = require database_path('migrations/2026_12_26_000005_hash_legacy_user_passwords.php');
    $migration->up();

    $user = User::findOrFail($userId);
    expect($user->password)->not->toBe('legacy-plaintext-password')
        ->and(Hash::check('legacy-plaintext-password', $user->password))->toBeTrue();

    $this->post('/login', [
        'name' => 'Legacy User',
        'password' => 'legacy-plaintext-password',
    ])->assertRedirect(route('dashboard', absolute: false));

    $this->assertAuthenticatedAs($user);
});

test('users can not authenticate with invalid password', function () {
    $user = User::factory()->create();

    $this->post('/login', [
        'name' => $user->name,
        'password' => 'wrong-password',
    ]);

    $this->assertGuest();
});

test('users can logout', function () {
    $user = User::factory()->create();

    $response = $this->actingAs($user)->post('/logout');

    $this->assertGuest();
    $response->assertRedirect('/');
});
