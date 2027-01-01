<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\Api\LoginRequest;
use App\Http\Requests\Api\RegisterRequest;
use App\Http\Resources\Api\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController
{
    public function register(RegisterRequest $request): JsonResponse
    {
        return $this->issueToken(User::create($request->validated()), 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $guard = Auth::guard('web');

        if (! $guard->once($request->validated())) {
            return response()->json(['message' => 'Invalid credentials.'], 401);
        }

        $user = $guard->user();

        if (! $user instanceof User) {
            return response()->json(['message' => 'Invalid credentials.'], 401);
        }

        return $this->issueToken($user, 200);
    }

    public function user(Request $request): UserResource
    {
        return new UserResource($request->user());
    }

    public function logout(Request $request): Response
    {
        $token = $request->user()->currentAccessToken();

        if ($token instanceof PersonalAccessToken) {
            $token->delete();
        }

        return response()->noContent();
    }

    private function issueToken(User $user, int $status): JsonResponse
    {
        $plainTextToken = $user->createToken('auth-token')->plainTextToken;

        return (new UserResource($user))
            ->additional(['token' => $plainTextToken])
            ->response()
            ->setStatusCode($status);
    }
}
