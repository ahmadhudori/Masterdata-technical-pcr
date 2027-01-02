<?php

namespace App\Models\Concerns;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Support\Facades\Storage;

trait HasPhoto
{
    public function initializeHasPhoto(): void
    {
        $this->mergeFillable(['photo_path']);
        $this->append('photo_url');
    }

    protected function photoUrl(): Attribute
    {
        return Attribute::get(
            fn () => $this->photo_path ? Storage::disk('public')->url($this->photo_path) : null
        );
    }
}
