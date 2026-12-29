<?php

use App\Models\ReqNewUser;
use App\Models\User;
use App\Notifications\NewUserRequestNotification;
use App\Notifications\UsernameResetPassword;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Spatie\Permission\Models\Role;

beforeEach(function () {
    foreach (['Tech Spec', 'Tech Konstruksi', 'Tech Material'] as $roleName) {
        Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web']);
    }

    $this->techSpec = User::factory()->create([
        'name' => 'reviewer',
        'email' => 'reviewer@example.com',
    ]);
    $this->techSpec->assignRole('Tech Spec');
});

function registrationPayload(array $overrides = []): array
{
    return array_merge([
        'name' => 'New Applicant',
        'email' => 'applicant@example.com',
        'password' => 'SecurePassword123!',
        'password_confirmation' => 'SecurePassword123!',
        'selectedRoles' => ['Tech Material'],
    ], $overrides);
}

test('registration screen shows roles and can be rendered', function () {
    $this->get('/register')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('Auth/Register')
            ->where('roles.0.name', 'Tech Konstruksi')
            ->has('roles', 3));
});

test('registration creates a pending request and notifies Tech Spec without creating a user', function () {
    $response = $this->post('/register', registrationPayload());

    $response->assertRedirect(route('login'));
    $response->assertSessionHas('status', 'Your registration request has been submitted and is waiting for Tech Spec approval.');
    $this->assertGuest();

    $request = ReqNewUser::where('email', 'applicant@example.com')->firstOrFail();
    expect(Hash::check('SecurePassword123!', $request->password))->toBeTrue();
    $this->assertDatabaseMissing('users', ['email' => 'applicant@example.com']);
    $this->assertDatabaseHas('notifications', [
        'notifiable_id' => $this->techSpec->id,
        'type' => NewUserRequestNotification::class,
    ]);

    $notificationSql = null;
    DB::listen(function ($query) use (&$notificationSql) {
        if (str_contains($query->sql, 'notifications') && str_contains($query->sql, 'limit 5')) {
            $notificationSql = $query->sql;
        }
    });

    $this->actingAs($this->techSpec)
        ->get(route('request-new-users.list'))
        ->assertInertia(fn ($page) => $page
            ->where('newUserRequestNotificationsCount', 1)
            ->where('newUserRequestNotifications.0.data.name', 'New Applicant'));

    expect($notificationSql)->not->toBeNull()
        ->and(substr_count($notificationSql, 'created_at'))->toBe(1);
});

test('pending registration cannot log in, then approved registration can log in with the requested role', function () {
    $this->post('/register', registrationPayload());
    $request = ReqNewUser::where('email', 'applicant@example.com')->firstOrFail();

    $this->post(route('login'), [
        'name' => 'New Applicant',
        'password' => 'SecurePassword123!',
    ])->assertSessionHasErrors('name');

    $this->actingAs($this->techSpec)
        ->patch(route('req-new-user.approve', $request))
        ->assertRedirect(route('request-new-users.list'));

    $request->refresh();
    $approvedUser = User::where('email', 'applicant@example.com')->firstOrFail();
    expect($request->approved)->toBeTrue()
        ->and($request->password)->toBeNull()
        ->and($approvedUser->hasRole('Tech Material'))->toBeTrue()
        ->and(Hash::check('SecurePassword123!', $approvedUser->password))->toBeTrue();

    $this->post(route('logout'));
    $this->post(route('login'), [
        'name' => 'New Applicant',
        'password' => 'SecurePassword123!',
    ])->assertRedirect(route('dashboard', absolute: false));

    $this->assertAuthenticatedAs($approvedUser);
});

test('registration rejects duplicate usernames and unknown roles', function () {
    $this->post('/register', registrationPayload())->assertRedirect(route('login'));

    $this->post('/register', registrationPayload([
        'name' => 'Another Applicant',
    ]))->assertRedirect(route('login'));

    $this->from('/register')->post('/register', registrationPayload([
        'email' => 'other@example.com',
    ]))->assertRedirect('/register')->assertSessionHasErrors('name');

    $this->from('/register')->post('/register', registrationPayload([
        'name' => 'Applicant With Invalid Role',
        'email' => 'invalid-role@example.com',
        'selectedRoles' => ['Not a role'],
    ]))->assertRedirect('/register')->assertSessionHasErrors('selectedRoles.0');
});

test('different usernames can register and be approved with the same email address', function () {
    $this->post('/register', registrationPayload([
        'email' => 'shared@example.com',
    ]))->assertRedirect(route('login'));

    $this->post('/register', registrationPayload([
        'name' => 'Second Applicant',
        'email' => 'shared@example.com',
    ]))->assertRedirect(route('login'));

    $requests = ReqNewUser::where('email', 'shared@example.com')->get();
    expect($requests)->toHaveCount(2);

    foreach ($requests as $request) {
        $this->actingAs($this->techSpec)
            ->patch(route('req-new-user.approve', $request))
            ->assertRedirect(route('request-new-users.list'));
    }

    expect(User::where('email', 'shared@example.com')->count())->toBe(2);
});

test('Tech Spec requests are only assigned after an existing Tech Spec approves them', function () {
    $this->post('/register', registrationPayload([
        'name' => 'Future Tech Spec',
        'email' => 'future-spec@example.com',
        'selectedRoles' => ['Tech Spec'],
    ]))->assertRedirect(route('login'));

    $request = ReqNewUser::where('email', 'future-spec@example.com')->firstOrFail();
    $this->assertDatabaseMissing('users', ['email' => 'future-spec@example.com']);

    $this->actingAs($this->techSpec)
        ->patch(route('req-new-user.approve', $request))
        ->assertRedirect(route('request-new-users.list'));

    expect(User::where('email', 'future-spec@example.com')->firstOrFail()->hasRole('Tech Spec'))->toBeTrue();
});

test('only Tech Spec can view and approve registration requests', function () {
    $request = ReqNewUser::create([
        'name' => 'Pending Applicant',
        'email' => 'pending@example.com',
        'password' => Hash::make('SecurePassword123!'),
        'role' => 'Tech Material',
        'approved' => false,
    ]);
    $ordinaryUser = User::factory()->create(['email' => 'ordinary@example.com']);
    $ordinaryUser->assignRole('Tech Material');

    $this->actingAs($ordinaryUser)
        ->get(route('request-new-users.list'))
        ->assertForbidden();

    $this->actingAs($ordinaryUser)
        ->patch(route('req-new-user.approve', $request))
        ->assertForbidden();

    $this->assertDatabaseMissing('users', ['email' => 'pending@example.com']);
    expect($request->fresh()->approved)->toBeFalse();
});

test('users cannot mark another account notification as read', function () {
    $this->post('/register', registrationPayload());
    $notification = $this->techSpec->unreadNotifications()->firstOrFail();
    $ordinaryUser = User::factory()->create(['email' => 'ordinary@example.com']);

    $this->actingAs($ordinaryUser)
        ->patch(route('notifications.read', $notification->id))
        ->assertNotFound();

    $this->actingAs($this->techSpec)
        ->patch(route('notifications.read', $notification->id))
        ->assertRedirect();

    expect($notification->fresh()->read_at)->not->toBeNull();
});

test('password reset is username-based and targets the selected account for shared emails', function () {
    $user = User::factory()->create([
        'name' => 'Reset User',
        'email' => 'reset@example.com',
    ]);
    $otherUser = User::factory()->create([
        'name' => 'Other Reset User',
        'email' => 'reset@example.com',
    ]);
    Notification::fake();

    $this->post(route('password.email'), ['username' => $user->name])
        ->assertSessionHas('status', 'If an account exists for that username, a password reset link has been sent.');

    $token = null;
    Notification::assertSentTo($user, UsernameResetPassword::class, function ($notification) use (&$token) {
        $token = $notification->token;

        return true;
    });

    $this->post(route('password.store'), [
        'token' => $token,
        'username' => $user->name,
        'password' => 'ReplacementPassword123!',
        'password_confirmation' => 'ReplacementPassword123!',
    ])->assertRedirect(route('login'));

    expect(Hash::check('ReplacementPassword123!', $user->fresh()->password))->toBeTrue()
        ->and(Hash::check('password', $otherUser->fresh()->password))->toBeTrue();

    $this->post(route('password.email'), ['username' => 'unknown-user'])
        ->assertSessionHas('status', 'If an account exists for that username, a password reset link has been sent.')
        ->assertSessionDoesntHaveErrors('username');
});
