<?php

namespace App\Support;

final class Barcode
{
    public static function normalize(mixed $barcode): ?string
    {
        if (! is_string($barcode)) {
            return null;
        }

        $barcode = trim($barcode);

        return $barcode === '' ? null : $barcode;
    }

    public static function isValid(mixed $barcode): bool
    {
        if (! is_string($barcode) || preg_match('/\A[0-9]+\z/D', $barcode) !== 1) {
            return false;
        }

        return match (strlen($barcode)) {
            8 => self::hasValidGtinChecksum($barcode)
                || (($barcode[0] === '0' || $barcode[0] === '1')
                    && self::hasValidUpcEChecksum($barcode)),
            12 => self::hasValidGtinChecksum($barcode),
            13 => self::hasValidGtinChecksum($barcode),
            default => false,
        };
    }

    private static function hasValidGtinChecksum(string $barcode): bool
    {
        $sum = 0;
        $length = strlen($barcode);

        for ($index = 0; $index < $length - 1; $index++) {
            $digit = (int) $barcode[$index];
            $factor = ($length - $index) % 2 === 0 ? 3 : 1;
            $sum += $digit * $factor;
        }

        $checkDigit = (int) $barcode[$length - 1];

        return (10 - ($sum % 10)) % 10 === $checkDigit;
    }

    private static function hasValidUpcEChecksum(string $barcode): bool
    {
        $digits = str_split($barcode);
        $numberSystem = $digits[0];
        $manufacturerAndItem = array_slice($digits, 1, 6);
        $last = (int) $digits[6];

        $upcA = match (true) {
            $last <= 2 => $numberSystem
                .$manufacturerAndItem[0].$manufacturerAndItem[1].$digits[6]
                .'0000'.$manufacturerAndItem[2].$manufacturerAndItem[3].$manufacturerAndItem[4],
            $last === 3 => $numberSystem
                .$manufacturerAndItem[0].$manufacturerAndItem[1].$manufacturerAndItem[2]
                .'00000'.$manufacturerAndItem[3].$manufacturerAndItem[4],
            $last === 4 => $numberSystem
                .$manufacturerAndItem[0].$manufacturerAndItem[1].$manufacturerAndItem[2].$manufacturerAndItem[3]
                .'00000'.$manufacturerAndItem[4],
            default => $numberSystem
                .$manufacturerAndItem[0].$manufacturerAndItem[1].$manufacturerAndItem[2].$manufacturerAndItem[3].$manufacturerAndItem[4]
                .'0000'.$digits[6],
        };

        if (strlen($upcA) !== 11) {
            return false;
        }

        return self::hasValidGtinChecksum($upcA.$digits[7]);
    }

}
