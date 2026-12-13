<?php

use App\Events\SafetyControlBoardUpdated;
use App\Models\SafetyControlBoardReport;
use App\Models\User;
use Illuminate\Support\Facades\Event;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

beforeEach(function () {
    app(PermissionRegistrar::class)->forgetCachedPermissions();

    foreach (['index', 'create', 'edit', 'delete'] as $action) {
        Permission::firstOrCreate([
            'name' => "safety control board {$action}",
            'guard_name' => 'web',
        ]);
    }

    Role::create(['name' => 'Tech Spec', 'guard_name' => 'web'])
        ->givePermissionTo(Permission::all());
    Role::create(['name' => 'Tech Konstruksi', 'guard_name' => 'web'])
        ->givePermissionTo('safety control board index');
    Role::create(['name' => 'No Safety Access', 'guard_name' => 'web']);
});

function safetyBoardUser(string $role): User
{
    $user = User::factory()->create(['email_verified_at' => now()]);
    $user->assignRole($role);

    return $user;
}

it('shows daily statuses and aggregates for the selected month and year', function () {
    $this->actingAs(safetyBoardUser('Tech Spec'));

    SafetyControlBoardReport::create([
        'report_date' => '2026-03-01',
        'light_moderate_count' => 2,
        'severe_fatal_count' => 0,
    ]);
    SafetyControlBoardReport::create([
        'report_date' => '2026-03-02',
        'light_moderate_count' => 1,
        'severe_fatal_count' => 1,
    ]);
    SafetyControlBoardReport::create([
        'report_date' => '2026-04-01',
        'light_moderate_count' => 0,
        'severe_fatal_count' => 3,
    ]);

    $this->get(route('safety-control-board.index', ['month' => 3, 'year' => 2026]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('SafetyControlBoard/Index')
            ->where('monthTotals.lightModerate', 3)
            ->where('monthTotals.severeFatal', 1)
            ->where('yearTotals.lightModerate', 3)
            ->where('yearTotals.severeFatal', 4)
            ->where('reports.2026-03-01.day_status', 'yellow')
            ->where('reports.2026-03-02.day_status', 'red')
            ->where('monthlySummary.2.lightModerate', 3)
            ->where('monthlySummary.3.severeFatal', 3));
});

it('provides Safety Board data to Control Board for the selected period', function () {
    $this->actingAs(safetyBoardUser('Tech Spec'));
    SafetyControlBoardReport::create([
        'report_date' => '2026-03-01',
        'light_moderate_count' => 4,
        'severe_fatal_count' => 1,
    ]);

    $this->get(route('dashboard', ['month' => 3, 'year' => 2026]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('MyDashboard')
            ->where('safetyBoard.month', 3)
            ->where('safetyBoard.year', 2026)
            ->where('safetyBoard.monthTotals.lightModerate', 4)
            ->where('safetyBoard.monthTotals.severeFatal', 1)
            ->where('safetyBoard.monthlySummary.2.lightModerate', 4)
            ->where('safetyBoard.reports.2026-03-01.day_status', 'red'));
});

it('allows Tech Spec to create, update and delete a daily report', function () {
    Event::fake([SafetyControlBoardUpdated::class]);
    $this->actingAs(safetyBoardUser('Tech Spec'));

    $this->post(route('safety-control-board.store'), [
        'report_date' => '2026-03-15',
        'light_moderate_count' => 0,
        'severe_fatal_count' => 0,
    ])->assertRedirect(route('safety-control-board.index', ['month' => 3, 'year' => 2026]));
    Event::assertDispatched(SafetyControlBoardUpdated::class);

    $report = SafetyControlBoardReport::firstOrFail();
    expect($report->day_status)->toBe('green');

    $this->put(route('safety-control-board.update', $report), [
        'report_date' => '2026-03-15',
        'light_moderate_count' => 2,
        'severe_fatal_count' => 0,
    ])->assertRedirect(route('safety-control-board.index', ['month' => 3, 'year' => 2026]));
    Event::assertDispatched(SafetyControlBoardUpdated::class);

    expect($report->fresh()->day_status)->toBe('yellow');

    $this->delete(route('safety-control-board.destroy', $report))
        ->assertRedirect(route('safety-control-board.index', ['month' => 3, 'year' => 2026]));
    Event::assertDispatched(SafetyControlBoardUpdated::class);

    $this->assertDatabaseMissing('safety_control_board_reports', ['id' => $report->id]);
});

it('validates daily counts as non-negative integers and dates as unique', function () {
    $this->actingAs(safetyBoardUser('Tech Spec'));

    SafetyControlBoardReport::create([
        'report_date' => '2026-03-15',
        'light_moderate_count' => 1,
        'severe_fatal_count' => 0,
    ]);

    $this->post(route('safety-control-board.store'), [
        'report_date' => '2026-03-15',
        'light_moderate_count' => 0,
        'severe_fatal_count' => 0,
    ])->assertSessionHasErrors('report_date');

    $this->from(route('safety-control-board.index'))
        ->post(route('safety-control-board.store'), [
            'report_date' => '2026-03-16',
            'light_moderate_count' => -1,
            'severe_fatal_count' => 'not-a-number',
        ])
        ->assertRedirect(route('safety-control-board.index'))
        ->assertSessionHasErrors([
            'light_moderate_count',
            'severe_fatal_count',
        ]);
});

it('allows other roles to view but not manage reports', function () {
    $user = safetyBoardUser('Tech Konstruksi');
    $this->actingAs($user);

    $this->get(route('safety-control-board.index'))->assertOk();
    $this->actingAs(safetyBoardUser('No Safety Access'))
        ->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('safetyBoard', null));

    $this->actingAs($user);
    $user->givePermissionTo('safety control board create');
    $this->post(route('safety-control-board.store'), [
        'report_date' => '2026-03-15',
        'light_moderate_count' => 1,
        'severe_fatal_count' => 0,
    ])->assertForbidden();
});
