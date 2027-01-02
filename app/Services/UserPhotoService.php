<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\Format;
use Intervention\Image\ImageManager;

class UserPhotoService
{
    public static function rules(): array
    {
        return ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:max_width=5000,max_height=5000'];
    }

    public function store(?UploadedFile $file): ?string
    {
        if (! $file) {
            return null;
        }

        $image = ImageManager::usingDriver(Driver::class)
            ->decode($file)
            ->cover(512, 512)
            ->encodeUsingFormat(Format::WEBP, quality: 80);

        $path = 'avatars/'.Str::ulid().'.webp';
        Storage::disk('public')->put($path, (string) $image);

        return $path;
    }

    public function delete(?string $path): void
    {
        if ($path) {
            Storage::disk('public')->delete($path);
        }
    }
}
