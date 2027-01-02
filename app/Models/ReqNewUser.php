<?php

namespace App\Models;

use App\Models\Concerns\HasPhoto;
use Illuminate\Database\Eloquent\Model;

class ReqNewUser extends Model
{
    use HasPhoto;

    protected $table = 'req_new_users';

    protected $fillable = [
        'name',
        'email',
        'password',
        'role',
        'approved',
    ];

    protected $hidden = [
        'password',
    ];

    protected $casts = [
        'approved' => 'boolean',
    ];
}
