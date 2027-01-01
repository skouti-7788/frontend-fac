<?php

namespace App\Support;

use RuntimeException;

final class BarcodeDuplicatePreflight
{
    public const CONSTRAINT_NAME = 'products_user_id_barcode_unique';

    public static function assertNoDuplicates(iterable $duplicates): void
    {
        $duplicates = is_array($duplicates) ? $duplicates : iterator_to_array($duplicates);

        if ($duplicates === []) {
            return;
        }

        $details = [];

        foreach (array_slice($duplicates, 0, 20) as $duplicate) {
            $details[] = sprintf(
                'user_id=%s, barcode=%s, count=%s',
                (string) ($duplicate->user_id ?? '?'),
                self::formatBarcode($duplicate->barcode ?? null),
                (string) ($duplicate->duplicate_count ?? '?'),
            );
        }

        throw new RuntimeException(
            'Cannot add unique constraint '.self::CONSTRAINT_NAME
            .' because duplicate non-null barcodes exist for the same user: '
            .implode('; ', $details),
        );
    }

    private static function formatBarcode(mixed $barcode): string
    {
        if (! is_string($barcode)) {
            return 'null';
        }

        return '"'.str_replace(['"', "\r", "\n"], ['\\"', ' ', ' '], $barcode).'"';
    }
}
