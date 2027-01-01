<?php

namespace Tests\Feature;

use Tests\TestCase;

class ApiHealthTest extends TestCase
{
    public function test_health_endpoint_returns_expected_json(): void
    {
        $this->getJson('/api/health')
            ->assertOk()
            ->assertExactJson([
                'success' => true,
                'message' => 'Mobile Wholesale Invoice API is running',
            ]);
    }

    public function test_cors_allows_the_configured_frontend_origin(): void
    {
        $this->options('/api/health', [], [
            'Origin' => 'http://localhost:3000',
            'Access-Control-Request-Method' => 'GET',
            'Access-Control-Request-Headers' => 'authorization,content-type',
        ])
            ->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:3000')
            ->assertHeaderMissing('Access-Control-Allow-Credentials');
    }

    public function test_cors_does_not_reflect_an_unconfigured_origin(): void
    {
        $this->get('/api/health', [
            'Origin' => 'https://untrusted.example',
        ])
            ->assertOk()
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
    }
}
