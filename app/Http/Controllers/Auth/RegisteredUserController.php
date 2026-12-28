<?php

namespace App\Http\Controllers\Auth;

use App\Events\UserApprovalUpdated;
use App\Http\Controllers\Controller;
use App\Models\ReqNewUser;
use App\Models\User;
use App\Notifications\NewUserRequestNotification;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Role;

class RegisteredUserController extends Controller
{
    /**
     * Display the registration view.
     */
    public function create(): Response
    {
        $roles = Role::query()
            ->where('guard_name', 'web')
            ->select('id', 'name')
            ->orderBy('name')
            ->get();

        return Inertia::render('Auth/Register', ['roles' => $roles]);
    }

    /**
     * Handle an incoming registration request.
     *
     * @throws ValidationException
     */
    public function store(Request $request): RedirectResponse
    {
        $request->validate([
            'name' => [
                'required',
                'string',
                'min:3',
                'max:255',
                Rule::unique('users', 'name'),
                Rule::unique('req_new_users', 'name')->where(
                    fn ($query) => $query->where('approved', false)->whereNotNull('password')
                ),
            ],
            'email' => ['required', 'string', 'lowercase', 'email:dns', 'max:255'],
            'password' => ['required', 'confirmed', Rules\Password::defaults()],
            'selectedRoles' => ['required', 'array', 'size:1'],
            'selectedRoles.*' => [
                'required',
                'string',
                Rule::exists('roles', 'name')->where('guard_name', 'web'),
            ],
        ]);

        $requestNewUser = DB::transaction(function () use ($request) {
            $requestNewUser = ReqNewUser::create([
                'name' => $request->string('name')->toString(),
                'email' => $request->string('email')->toString(),
                'password' => Hash::make($request->string('password')->toString()),
                'role' => $request->input('selectedRoles.0'),
                'approved' => false,
            ]);

            $reviewers = User::role('Tech Spec')->get();
            if ($reviewers->isEmpty()) {
                throw new \RuntimeException('No active Tech Spec reviewer is available for registration requests.');
            }

            Notification::send($reviewers, NewUserRequestNotification::forRequest($requestNewUser));

            return $requestNewUser;
        });

        $this->broadcastRequestCounts();

        return redirect()->route('login')->with(
            'status',
            'Your registration request has been submitted and is waiting for Tech Spec approval.'
        );
    }

    private function broadcastRequestCounts(): void
    {
        $approved = ReqNewUser::where('approved', true)->count();
        $pending = ReqNewUser::where('approved', false)->count();
        $total = ReqNewUser::count();

        broadcast(new UserApprovalUpdated($approved, $pending, $total));
    }
}
