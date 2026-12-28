<?php

namespace App\Notifications;

use App\Models\ReqNewUser;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class NewUserRequestNotification extends Notification
{
    use Queueable;

    public function __construct(
        private readonly int $requestId,
        private readonly string $name,
        private readonly string $email,
        private readonly string $role,
    ) {}

    public static function forRequest(ReqNewUser $request): self
    {
        return new self($request->id, $request->name, $request->email, $request->role);
    }

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return [
            'request_id' => $this->requestId,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role,
            'message' => 'A new account request is waiting for your review.',
        ];
    }
}
