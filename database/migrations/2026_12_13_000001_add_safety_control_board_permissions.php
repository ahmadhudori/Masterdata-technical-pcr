<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private array $permissions = [
        'safety control board index',
        'safety control board create',
        'safety control board edit',
        'safety control board delete',
    ];

    public function up(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach ($this->permissions as $name) {
            Permission::firstOrCreate([
                'name' => $name,
                'guard_name' => 'web',
            ]);
        }

        $rolePermissions = [
            'Tech Spec' => $this->permissions,
            'Tech Konstruksi' => ['safety control board index'],
            'Tech Material' => ['safety control board index'],
            'Tech Curing & Building' => ['safety control board index'],
        ];

        foreach ($rolePermissions as $roleName => $permissionNames) {
            $role = Role::query()
                ->where('name', $roleName)
                ->where('guard_name', 'web')
                ->first();

            if ($role) {
                $role->givePermissionTo(Permission::query()->whereIn('name', $permissionNames)->get());
            }
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        foreach ($this->permissions as $name) {
            Permission::query()
                ->where('name', $name)
                ->where('guard_name', 'web')
                ->delete();
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
