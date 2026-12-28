<?php

namespace App\Notifications;

use Illuminate\Auth\Notifications\ResetPassword;

class UsernameResetPassword extends ResetPassword
{
    protected function resetUrl($notifiable)
    {
        return url(route('password.reset', [
            'token' => $this->token,
            'username' => $notifiable->name,
        ], false));
    }
}
