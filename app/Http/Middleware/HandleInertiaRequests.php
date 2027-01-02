<?php

namespace App\Http\Middleware;

use App\Models\ReqNewUser;
use App\Notifications\NewUserRequestNotification;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * Root template yang dimuat pada kunjungan halaman pertama.
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Menentukan versi aset saat ini.
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Props global yang dibagikan ke seluruh halaman Inertia.
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $isTechSpec = $user?->hasRole('Tech Spec') ?? false;
        // Panggil getUserPermissions() sebelum serialisasi user agar relasi roles ikut terbaca di Sidebar
        $permissions = $user ? $user->getUserPermissions() : [];
        $isReqNewUserPage = $user && $request->routeIs('request-new-users.*', 'req-new-user.*');

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user,
                'permissions' => $permissions,
            ],
            // Query COUNT ringan hanya untuk badge merah di Sidebar (skip total jika belum login)
            'pendingReqNewUsersCount' => fn (): int => $user
                && $isTechSpec
                ? ReqNewUser::query()
                    ->where(static function ($q) {
                        $q->where('approved', 0)->orWhereNull('approved');
                    })
                    ->count()
                : 0,
            'newUserRequestNotificationsCount' => fn (): int => $isTechSpec
                ? $user->unreadNotifications()
                    ->where('type', NewUserRequestNotification::class)
                    ->count()
                : 0,
            'newUserRequestNotifications' => fn (): array => $isTechSpec
                ? $user->unreadNotifications()
                    ->where('type', NewUserRequestNotification::class)
                    ->limit(5)
                    ->get()
                    ->map(static fn ($notification): array => [
                        'id' => $notification->id,
                        'data' => $notification->data,
                    ])
                    ->all()
                : [],
            // Daftar lengkap hanya di-query saat membuka halaman Request New User
            'reqNewUsers' => fn (): array => $isReqNewUserPage
                ? ReqNewUser::query()
                    ->latest('created_at')
                    ->get()
                    ->map(static fn (ReqNewUser $reqNewUser): array => [
                        'id' => $reqNewUser->id,
                        'name' => $reqNewUser->name,
                        'email' => $reqNewUser->email,
                        'photo_url' => $reqNewUser->photo_url,
                        'role' => $reqNewUser->role,
                        'approved' => $reqNewUser->approved,
                        'created_at' => $reqNewUser->created_at?->diffForHumans() ?? '-',
                    ])
                    ->all()
                : [],
        ];
    }
}
