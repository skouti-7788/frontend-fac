<?php

namespace Tests\Unit;

use App\Support\BarcodeDuplicatePreflight;
use PHPUnit\Framework\TestCase;
use RuntimeException;

class BarcodeDuplicatePreflightTest extends TestCase
{
    public function test_allows_empty_duplicate_result(): void
    {
        BarcodeDuplicatePreflight::assertNoDuplicates([]);

        $this->addToAssertionCount(1);
    }

    public function test_fails_with_clear_duplicate_diagnostic_without_modifying_rows(): void
    {
        $duplicate = (object) [
            'user_id' => 42,
            'barcode' => '4006381333931',
            'duplicate_count' => 3,
        ];

        try {
            BarcodeDuplicatePreflight::assertNoDuplicates([$duplicate]);
            $this->fail('Duplicate barcode preflight should fail.');
        } catch (RuntimeException $exception) {
            $this->assertStringContainsString(
                BarcodeDuplicatePreflight::CONSTRAINT_NAME,
                $exception->getMessage(),
            );
            $this->assertStringContainsString('user_id=42', $exception->getMessage());
            $this->assertStringContainsString(
                'barcode="4006381333931"',
                $exception->getMessage(),
            );
            $this->assertStringContainsString('count=3', $exception->getMessage());
        }
    }
}
