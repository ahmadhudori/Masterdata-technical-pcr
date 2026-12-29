<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class UserApprovalUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * Create a new event instance.
     */
    public function __construct(
		public int $approved,
		public int $pending,
		public int $total,
		public string $type = 'approved', // 'new_user_request' | 'approved'
        public ?string $name = null,
        public ?string $role = null,
        public ?string $message = null,
        public ?string $notificationId = null,
	)
    {}

    public function broadcastOn(): Channel
    {
        return new Channel('dashboard-users');
    }

	public function broadcastAs(): string
	{
		return 'approval.updated';
	}

	public function broadcastWith(): array
    {
        return [
            'approved' => $this->approved,
            'pending' => $this->pending,
            'total' => $this->total,
            'type' => $this->type,
            'name' => $this->name,
            'role' => $this->role,
            'message' => $this->message,
            'notification_id' => $this->notificationId,
        ];
    }
}
