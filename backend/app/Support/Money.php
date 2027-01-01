<?php

namespace App\Support;

use Illuminate\Validation\ValidationException;

final class Money
{
    public const MAX_UNIT_CENTS = 999_999_999_999;

    public const MAX_TOTAL_CENTS = 99_999_999_999_999;

    public static function toUnitCents(mixed $value, string $field): int
    {
        return self::parseCents($value, $field, self::MAX_UNIT_CENTS);
    }

    public static function toTotalCents(mixed $value, string $field): int
    {
        return self::parseCents($value, $field, self::MAX_TOTAL_CENTS);
    }

    public static function fromCents(int $cents): string
    {
        return intdiv($cents, 100).'.'.str_pad((string) ($cents % 100), 2, '0', STR_PAD_LEFT);
    }

    private static function parseCents(mixed $value, string $field, int $maximum): int
    {
        if (is_int($value)) {
            $value = (string) $value;
        }

        if (! is_string($value) || preg_match('/^\d{1,12}(?:\.\d{1,2})?$/D', $value) !== 1) {
            throw ValidationException::withMessages([
                $field => 'Le montant doit être positif ou nul et comporter au plus deux décimales.',
            ]);
        }

        [$whole, $fraction] = array_pad(explode('.', $value, 2), 2, '');
        $cents = ((int) $whole * 100) + (int) str_pad($fraction, 2, '0');

        if ($cents > $maximum) {
            throw ValidationException::withMessages([
                $field => 'Le montant dépasse la limite autorisée.',
            ]);
        }

        return $cents;
    }
}
