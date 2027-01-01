<?php

namespace Tests\Unit;

use App\Services\ProductService;
use Illuminate\Database\QueryException;
use PDOException;
use PHPUnit\Framework\TestCase;

class ProductServiceBarcodeConstraintTest extends TestCase
{
    public function test_recognizes_exact_mysql_barcode_constraint(): void
    {
        $previous = new PDOException(
            "Duplicate entry '42-4006381333931' for key 'products_user_id_barcode_unique'",
            1062,
        );
        $previous->errorInfo = ['23000', 1062, $previous->getMessage()];

        $exception = new QueryException(
            'mysql',
            'insert into products',
            [],
            $previous,
        );

        $this->assertTrue(ProductService::isBarcodeUniqueViolation($exception));
    }

    public function test_recognizes_exact_sqlite_barcode_unique_columns(): void
    {
        $previous = new PDOException(
            'UNIQUE constraint failed: products.user_id, products.barcode',
            1555,
        );
        $previous->errorInfo = ['23000', 1555, $previous->getMessage()];

        $exception = new QueryException(
            'sqlite',
            'insert into products',
            [],
            $previous,
        );

        $this->assertTrue(ProductService::isBarcodeUniqueViolation($exception));
    }

    public function test_does_not_translate_unrelated_database_error(): void
    {
        $previous = new PDOException(
            "Unknown column 'missing_column' in 'field list'",
            1054,
        );
        $previous->errorInfo = ['42S22', 1054, $previous->getMessage()];

        $exception = new QueryException(
            'mysql',
            'update products set missing_column = ?',
            [1],
            $previous,
        );

        $this->assertFalse(ProductService::isBarcodeUniqueViolation($exception));
    }

    public function test_does_not_translate_duplicate_entry_for_another_constraint(): void
    {
        $previous = new PDOException(
            "Duplicate entry 'R676' for key 'products_user_id_reference_unique'",
            1062,
        );
        $previous->errorInfo = ['23000', 1062, $previous->getMessage()];

        $exception = new QueryException(
            'mysql',
            'insert into products',
            [],
            $previous,
        );

        $this->assertFalse(ProductService::isBarcodeUniqueViolation($exception));
    }
}
