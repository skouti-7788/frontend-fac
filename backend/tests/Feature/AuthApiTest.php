<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_creates_a_user_with_a_hashed_password_and_issues_a_hashed_token(): void
    {
        $response = $this->postJson('/api/register', [
            'name' => 'Amina',
            'email' => 'AMINA@example.com',
            'password' => 'secure-password-123',
            'password_confirmation' => 'secure-password-123',
        ]);

        $response->assertCreated();

        $user = User::query()->where('email', 'amina@example.com')->firstOrFail();
        $token = $response->json('token');
        [$tokenId, $plainTextToken] = explode('|', $token, 2);

        $this->assertSame(['data', 'token'], array_keys($response->json()));
        $this->assertSame(['id', 'name', 'email'], array_keys($response->json('data')));
        $this->assertSame((int) $user->id, $response->json('data.id'));
        $this->assertSame('Amina', $response->json('data.name'));
        $this->assertSame('amina@example.com', $response->json('data.email'));
        $this->assertIsString($token);
        $this->assertTrue(Hash::check('secure-password-123', $user->password));
        $this->assertNotSame('secure-password-123', $user->password);
        $this->assertDatabaseHas('personal_access_tokens', [
            'id' => (int) $tokenId,
            'token' => hash('sha256', $plainTextToken),
        ]);
        $this->assertDatabaseMissing('personal_access_tokens', ['token' => $token]);
    }

    public function test_registration_rejects_duplicate_email_addresses(): void
    {
        $payload = $this->validRegistrationPayload();

        $this->postJson('/api/register', $payload)->assertCreated();

        $this->postJson('/api/register', [
            ...$payload,
            'email' => '  WHOLESALE@example.com ',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);

        $this->assertDatabaseCount('users', 1);
    }

    public function test_registration_rejects_invalid_fields_and_password_confirmation(): void
    {
        $this->postJson('/api/register', [
            'name' => '',
            'email' => 'not-an-email',
            'password' => 'short',
            'password_confirmation' => 'different',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'email', 'password']);

        $this->assertDatabaseCount('users', 0);
    }

    public function test_login_returns_422_for_missing_or_invalid_fields(): void
    {
        $this->postJson('/api/login', [
            'email' => 'not-an-email',
            'password' => [],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_login_issues_a_bearer_token_for_valid_credentials(): void
    {
        $user = User::factory()->create([
            'email' => 'seller@example.com',
            'password' => 'correct-password-123',
        ]);

        $response = $this->postJson('/api/login', [
            'email' => ' SELLER@example.com ',
            'password' => 'correct-password-123',
        ]);

        $response->assertOk();
        $this->assertSame(['data', 'token'], array_keys($response->json()));
        $this->assertSame(['id', 'name', 'email'], array_keys($response->json('data')));
        $this->assertSame((int) $user->id, $response->json('data.id'));
        $this->assertSame('seller@example.com', $response->json('data.email'));
        $this->assertIsString($response->json('token'));
        $this->assertDatabaseCount('personal_access_tokens', 1);
    }

    public function test_invalid_credentials_return_the_same_generic_401_response(): void
    {
        User::factory()->create([
            'email' => 'seller@example.com',
            'password' => 'correct-password-123',
        ]);

        $wrongPassword = $this->postJson('/api/login', [
            'email' => 'seller@example.com',
            'password' => 'incorrect-password',
        ])->assertUnauthorized()
            ->assertExactJson(['message' => 'Invalid credentials.']);

        $unknownEmail = $this->postJson('/api/login', [
            'email' => 'unknown@example.com',
            'password' => 'incorrect-password',
        ])->assertUnauthorized()
            ->assertExactJson(['message' => 'Invalid credentials.']);

        $this->assertSame($wrongPassword->json(), $unknownEmail->json());
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_bearer_token_returns_only_the_safe_authenticated_user_resource(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('test-token')->plainTextToken;

        $this->withToken($token)->getJson('/api/user')
            ->assertOk()
            ->assertExactJson([
                'data' => [
                    'id' => (int) $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                ],
            ]);
    }

    public function test_missing_and_invalid_bearer_tokens_return_401(): void
    {
        $this->getJson('/api/user')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);

        $this->withToken('invalid-token')->getJson('/api/user')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);

        $this->postJson('/api/logout')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
    }

    public function test_logout_revokes_only_the_current_bearer_token(): void
    {
        $user = User::factory()->create();
        $currentToken = $user->createToken('current-device')->plainTextToken;
        $otherToken = $user->createToken('other-device')->plainTextToken;

        $logout = $this->withToken($currentToken)->postJson('/api/logout');
        $logout->assertNoContent();
        $this->assertSame('', $logout->getContent());
        $this->assertDatabaseCount('personal_access_tokens', 1);

        Auth::forgetGuards();
        $this->withToken($currentToken)->getJson('/api/user')->assertUnauthorized();

        Auth::forgetGuards();
        $this->withToken($otherToken)->getJson('/api/user')->assertOk();
        $this->assertDatabaseCount('personal_access_tokens', 1);
    }

    public function test_expired_bearer_tokens_are_rejected(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('expired-token');
        $token->accessToken->forceFill([
            'created_at' => now()->subDays(31),
        ])->save();

        $this->withToken($token->plainTextToken)->getJson('/api/user')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
    }

    public function test_login_is_rate_limited_per_email_and_ip(): void
    {
        User::factory()->create([
            'email' => 'seller@example.com',
            'password' => 'correct-password-123',
        ]);

        foreach (range(1, 5) as $attempt) {
            $this->postJson('/api/login', [
                'email' => 'seller@example.com',
                'password' => 'incorrect-password',
            ])->assertUnauthorized();
        }

        $this->postJson('/api/login', [
            'email' => 'seller@example.com',
            'password' => 'incorrect-password',
        ])->assertStatus(429);
    }

    public function test_registration_is_rate_limited_per_ip(): void
    {
        foreach (range(1, 5) as $attempt) {
            $this->postJson('/api/register', $this->validRegistrationPayload([
                'email' => "seller{$attempt}@example.com",
            ]))->assertCreated();
        }

        $this->postJson('/api/register', $this->validRegistrationPayload([
            'email' => 'seller6@example.com',
        ]))->assertStatus(429);
    }

    /**
     * @param  array<string, string>  $overrides
     * @return array<string, string>
     */
    private function validRegistrationPayload(array $overrides = []): array
    {
        return array_replace([
            'name' => 'Wholesale Seller',
            'email' => 'wholesale@example.com',
            'password' => 'secure-password-123',
            'password_confirmation' => 'secure-password-123',
        ], $overrides);
    }
}
