<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class SafetyControlBoardUpdated implements ShouldBroadcast
{
    use Dispatchable, SerializesModels;

    public function broadcastOn(): array
    {
        return [
            new Channel('dashboard-users'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'safety-report.updated';
    }
}
