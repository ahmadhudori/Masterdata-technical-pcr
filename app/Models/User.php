<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use App\Models\Concerns\HasPhoto;
use App\Services\UserPhotoService;
use App\Notifications\UsernameResetPassword;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasPhoto, HasRoles, Notifiable;

    protected static function booted(): void
    {
        // file foto ikut terhapus saat user dihapus (dari menu Users maupun Profile)
        static::deleted(fn (User $user) => app(UserPhotoService::class)->delete($user->photo_path));
    }

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function getEmailForPasswordReset(): string
    {
        // Laravel uses this value as the reset-token key; username identifies the account uniquely.
        return $this->name;
    }

    public function sendPasswordResetNotification($token): void
    {
        $this->notify(new UsernameResetPassword($token));
    }

    public function getUserPermissions()
    {
        return $this->getAllPermissions()->mapWithKeys(fn ($permission) => [$permission['name'] => true]);
    }
}
