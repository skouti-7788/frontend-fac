<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\InvoiceService;
use App\Services\ProductService;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProductInvoiceSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_product_references_are_normalized_and_unique_per_user(): void
    {
        $firstUser = User::factory()->create();
        $secondUser = User::factory()->create();
        $products = app(ProductService::class);

        $this->authenticateAs($firstUser);
        $product = $products->create([
            'reference' => '  bat-1 ',
            'name' => 'Batterie',
            'wholesale_price' => '12.50',
            'user_id' => $secondUser->id,
        ]);

        $this->assertSame('BAT-1', $product->reference);
        $this->assertSame($firstUser->id, $product->user_id);
        $this->assertTrue($products->findByReference(' bat-1 ')->is($product));

        $this->authenticateAs($secondUser);
        $otherAccountProduct = $products->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie',
            'wholesale_price' => '12.50',
        ]);
        $this->assertSame($secondUser->id, $otherAccountProduct->user_id);

        $this->authenticateAs($firstUser);
        try {
            $products->create([
                'reference' => ' bat-1 ',
                'name' => 'Doublon',
                'wholesale_price' => '1.00',
            ]);
            $this->fail('A normalized duplicate reference must be rejected.');
        } catch (ValidationException) {
            $this->assertDatabaseCount('products', 2);
        }
    }

    public function test_invoice_creation_is_scoped_and_calculates_decimal_totals_and_snapshots(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $products = app(ProductService::class);
        $this->authenticateAs($owner);
        $firstProduct = $products->create([
            'reference' => 'bat-1',
            'name' => 'Batterie A',
            'wholesale_price' => '0.10',
        ]);
        $secondProduct = $products->create([
            'reference' => 'BAT-2',
            'name' => 'Batterie B',
            'wholesale_price' => '0.20',
        ]);

        $invoice = app(InvoiceService::class)->create([
            'user_id' => $otherUser->id,
            'invoice_date' => '2026-12-25',
            'total_amount' => '999999.99',
            'items' => [
                ['product_id' => $firstProduct->id, 'quantity' => 3],
                ['product_id' => $secondProduct->id, 'quantity' => 2],
            ],
        ]);

        $this->assertSame($owner->id, $invoice->user_id);
        $this->assertSame('FAC-2026-000001', $invoice->invoice_number);
        $this->assertSame(5, $invoice->total_quantity);
        $this->assertSame('0.70', $invoice->subtotal);
        $this->assertSame('0.70', $invoice->total_amount);
        $this->assertSame(['0.30', '0.40'], $invoice->invoiceItems->pluck('line_total')->all());

        $updatedProduct = $products->update($firstProduct->id, [
            'reference' => ' bat-1-new ',
            'name' => 'Batterie modifiée',
            'wholesale_price' => '9.99',
        ]);

        $this->assertSame('BAT-1-NEW', $updatedProduct->reference);
        $firstItem = $invoice->invoiceItems->first();
        $this->assertSame('BAT-1', $firstItem->product_reference);
        $this->assertSame('Batterie A', $firstItem->product_name);
        $this->assertSame('0.10', $firstItem->unit_price);

        $products->delete($firstProduct->id);
        $this->assertDatabaseHas('invoice_items', [
            'id' => $firstItem->id,
            'product_id' => null,
            'product_reference' => 'BAT-1',
            'product_name' => 'Batterie A',
            'unit_price' => '0.10',
        ]);
    }

    public function test_forged_invoice_financial_fields_are_ignored_and_nested_item_fields_are_rejected(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $this->authenticateAs($owner);

        $product = app(ProductService::class)->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie',
            'wholesale_price' => '2.50',
        ]);

        $invoice = app(InvoiceService::class)->create([
            'invoice_number' => 'FAC-FORGED-TOTALS',
            'invoice_date' => '2026-12-25',
            'subtotal' => '0.01',
            'total_quantity' => 1,
            'total_amount' => '0.02',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 3],
            ],
        ]);

        $this->assertSame($owner->id, $invoice->user_id);
        $this->assertSame(3, $invoice->total_quantity);
        $this->assertSame('7.50', $invoice->subtotal);
        $this->assertSame('7.50', $invoice->total_amount);
        $this->assertSame('7.50', $invoice->invoiceItems->sole()->line_total);

        try {
            app(InvoiceService::class)->create([
                'invoice_date' => '2026-12-25',
                'user_id' => $otherUser->id,
                'subtotal' => '0.00',
                'total_quantity' => 0,
                'total_amount' => '0.00',
                'items' => [
                    [
                        'product_id' => $product->id,
                        'quantity' => 1,
                        'user_id' => $otherUser->id,
                        'invoice_id' => 999999,
                        'line_total' => '0.01',
                        'unit_price' => '0.01',
                        'product_name' => 'Forged name',
                        'product_reference' => 'FORGED',
                        'product_user_id' => $otherUser->id,
                        'owner_id' => $otherUser->id,
                    ],
                ],
            ]);
            $this->fail('Protected invoice-item attributes must be rejected.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('items.0', $exception->errors());
        }

        $this->assertDatabaseCount('invoices', 1);
        $this->assertDatabaseCount('invoice_items', 1);
        $this->assertDatabaseHas('invoice_items', [
            'invoice_id' => $invoice->id,
            'product_id' => $product->id,
            'product_reference' => 'BAT-1',
            'product_name' => 'Batterie',
            'quantity' => 3,
            'unit_price' => '2.50',
            'line_total' => '7.50',
        ]);
    }

    public function test_invoice_service_generates_numbers_and_updates_cannot_change_them(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $this->authenticateAs($owner);
        $product = app(ProductService::class)->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie',
            'wholesale_price' => '2.50',
        ]);
        $invoices = app(InvoiceService::class);

        $first = $invoices->create([
            'invoice_number' => 'FAC-FORGED-CREATE',
            'invoice_date' => '2026-12-25',
            'user_id' => $otherUser->id,
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ]);
        $this->assertSame('FAC-2026-000001', $first->invoice_number);
        $this->assertSame($owner->id, $first->user_id);

        $updated = $invoices->update($first->id, [
            'invoice_number' => 'FAC-FORGED-UPDATE',
            'invoice_date' => '2026-12-26',
        ]);
        $this->assertSame('FAC-2026-000001', $updated->invoice_number);

        $updatedWithItems = $invoices->updateWithItems($first->id, [
            'invoice_number' => 'FAC-FORGED-REPLACE',
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
        ]);
        $this->assertSame('FAC-2026-000001', $updatedWithItems->invoice_number);

        $second = $invoices->create([
            'invoice_number' => 'FAC-ALSO-FORGED',
            'invoice_date' => '2026-12-25',
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ]);
        $this->assertSame('FAC-2026-000002', $second->invoice_number);

        $this->authenticateAs($otherUser);
        $otherProduct = app(ProductService::class)->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie autre compte',
            'wholesale_price' => '1.00',
        ]);
        $otherInvoice = $invoices->create([
            'invoice_number' => 'FAC-ATTACK-OTHER-ACCOUNT',
            'invoice_date' => '2026-12-25',
            'items' => [['product_id' => $otherProduct->id, 'quantity' => 1]],
        ]);
        $this->assertSame('FAC-2026-000001', $otherInvoice->invoice_number);
    }

    public function test_product_updates_and_deletes_are_scoped_to_the_owner(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $products = app(ProductService::class);
        $this->authenticateAs($owner);
        $product = $products->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie',
            'wholesale_price' => '1.00',
        ]);

        $this->authenticateAs($otherUser);
        try {
            $products->update($product->id, ['name' => 'Intrusion']);
            $this->fail('A user must not update another account’s product.');
        } catch (ModelNotFoundException) {
            $this->assertSame('Batterie', $product->fresh()->name);
        }

        try {
            $products->delete($product->id);
            $this->fail('A user must not delete another account’s product.');
        } catch (ModelNotFoundException) {
            $this->assertDatabaseHas('products', ['id' => $product->id]);
        }
    }

    public function test_invoice_items_reject_products_from_other_accounts(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $this->authenticateAs($otherUser);
        $product = app(ProductService::class)->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie',
            'wholesale_price' => '12.50',
        ]);

        $this->authenticateAs($owner);
        try {
            app(InvoiceService::class)->create([
                'invoice_date' => '2026-12-25',
                'items' => [['product_id' => $product->id, 'quantity' => 1]],
            ]);
            $this->fail('An invoice must not use another account’s product.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('items.0.product_id', $exception->errors());
        }

        $ownedProduct = app(ProductService::class)->create([
            'reference' => 'BAT-2',
            'name' => 'Batterie',
            'wholesale_price' => '12.50',
        ]);
        $invoice = app(InvoiceService::class)->create([
            'invoice_date' => '2026-12-25',
            'items' => [['product_id' => $ownedProduct->id, 'quantity' => 1]],
        ]);

        $this->expectException(ValidationException::class);
        $invoice->invoiceItems()->create([
            'product_id' => $product->id,
            'product_reference' => $product->reference,
            'product_name' => $product->name,
            'quantity' => 1,
            'unit_price' => $product->wholesale_price,
        ]);
    }

    public function test_invoice_items_can_be_replaced_and_invoice_writes_are_scoped(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $this->authenticateAs($owner);
        $product = app(ProductService::class)->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie',
            'wholesale_price' => '0.15',
        ]);
        $invoices = app(InvoiceService::class);
        $invoice = $invoices->create([
            'invoice_date' => '2026-12-25',
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
        ]);

        $updated = $invoices->replaceItems($invoice->id, [
            ['product_id' => $product->id, 'quantity' => 4],
        ]);
        $this->assertSame(4, $updated->total_quantity);
        $this->assertSame('0.60', $updated->subtotal);
        $this->assertSame('0.60', $updated->invoiceItems->sole()->line_total);

        $this->authenticateAs($otherUser);
        try {
            $invoices->update($invoice->id, ['invoice_number' => 'FAC-HACK']);
            $this->fail('A user must not update another account’s invoice.');
        } catch (ModelNotFoundException) {
            $this->assertSame('FAC-2026-000001', $invoice->fresh()->invoice_number);
        }

        try {
            $invoices->delete($invoice->id);
            $this->fail('A user must not delete another account’s invoice.');
        } catch (ModelNotFoundException) {
            $this->assertDatabaseHas('invoices', ['id' => $invoice->id]);
        }
    }

    public function test_quantities_and_prices_are_validated_and_total_overflow_is_rejected(): void
    {
        $owner = User::factory()->create();
        $products = app(ProductService::class);
        $this->authenticateAs($owner);

        try {
            $products->create([
                'reference' => 'BAD-PRICE',
                'name' => 'Batterie',
                'wholesale_price' => '-0.01',
            ]);
            $this->fail('Negative prices must be rejected.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('wholesale_price', $exception->errors());
        }

        try {
            $products->create([
                'reference' => 'FLOAT-PRICE',
                'name' => 'Batterie',
                'wholesale_price' => 1.25,
            ]);
            $this->fail('Floating-point prices must be rejected.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('wholesale_price', $exception->errors());
        }

        $product = $products->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie',
            'wholesale_price' => '9999999999.99',
        ]);
        $invoices = app(InvoiceService::class);

        foreach ([0, -1, 1.5] as $invalidQuantity) {
            try {
                $invoices->create([
                    'invoice_date' => '2026-12-25',
                    'items' => [['product_id' => $product->id, 'quantity' => $invalidQuantity]],
                ]);
                $this->fail('Invalid quantities must be rejected.');
            } catch (ValidationException $exception) {
                $this->assertArrayHasKey('items.0.quantity', $exception->errors());
            }
        }

        try {
            $invoices->create([
                'invoice_date' => '2026-12-25',
                'items' => [['product_id' => $product->id, 'quantity' => 101]],
            ]);
            $this->fail('A line total outside DECIMAL(14,2) must be rejected.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('items.0.quantity', $exception->errors());
        }
    }

    public function test_services_reject_unauthenticated_reads_and_writes(): void
    {
        try {
            app(ProductService::class)->all();
            $this->fail('Unauthenticated product reads must be rejected.');
        } catch (AuthenticationException) {
            $this->assertTrue(true);
        }

        try {
            app(ProductService::class)->create([
                'reference' => 'UNAUTH',
                'name' => 'Batterie',
                'wholesale_price' => '1.00',
            ]);
            $this->fail('Unauthenticated product writes must be rejected.');
        } catch (AuthenticationException) {
            $this->assertTrue(true);
        }

        try {
            app(InvoiceService::class)->all();
            $this->fail('Unauthenticated invoice reads must be rejected.');
        } catch (AuthenticationException) {
            $this->assertTrue(true);
        }

        try {
            app(InvoiceService::class)->create([
                'invoice_date' => '2026-12-25',
                'items' => [],
            ]);
            $this->fail('Unauthenticated invoice writes must be rejected.');
        } catch (AuthenticationException) {
            $this->assertTrue(true);
        }

        $productService = app(ProductService::class);
        $this->assertAuthenticationRequired(fn () => $productService->find(1));
        $this->assertAuthenticationRequired(fn () => $productService->findByReference('BAT-1'));
        $this->assertAuthenticationRequired(fn () => $productService->update(1, []));
        $this->assertAuthenticationRequired(fn () => $productService->delete(1));

        $invoiceService = app(InvoiceService::class);
        $this->assertAuthenticationRequired(fn () => $invoiceService->find(1));
        $this->assertAuthenticationRequired(fn () => $invoiceService->update(1, []));
        $this->assertAuthenticationRequired(
            fn () => $invoiceService->replaceItems(1, [['product_id' => 1, 'quantity' => 1]]),
        );
        $this->assertAuthenticationRequired(fn () => $invoiceService->delete(1));
    }

    public function test_deleting_an_invoice_cascades_only_to_its_own_items(): void
    {
        $firstUser = User::factory()->create();
        $secondUser = User::factory()->create();
        $products = app(ProductService::class);
        $invoices = app(InvoiceService::class);

        $this->authenticateAs($firstUser);
        $firstProduct = $products->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie A',
            'wholesale_price' => '1.00',
        ]);
        $firstInvoice = $invoices->create([
            'invoice_date' => '2026-12-25',
            'items' => [['product_id' => $firstProduct->id, 'quantity' => 2]],
        ]);

        $this->authenticateAs($secondUser);
        $secondProduct = $products->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie B',
            'wholesale_price' => '2.00',
        ]);
        $secondInvoice = $invoices->create([
            'invoice_date' => '2026-12-25',
            'items' => [['product_id' => $secondProduct->id, 'quantity' => 3]],
        ]);
        $secondItemId = $secondInvoice->invoiceItems->sole()->id;

        $this->authenticateAs($firstUser);
        $invoices->delete($firstInvoice->id);

        $this->assertDatabaseMissing('invoices', ['id' => $firstInvoice->id]);
        $this->assertDatabaseMissing('invoice_items', ['invoice_id' => $firstInvoice->id]);
        $this->assertDatabaseHas('invoices', [
            'id' => $secondInvoice->id,
            'user_id' => $secondUser->id,
        ]);
        $this->assertDatabaseHas('invoice_items', [
            'id' => $secondItemId,
            'invoice_id' => $secondInvoice->id,
            'product_id' => $secondProduct->id,
        ]);
    }

    public function test_read_methods_only_expose_the_authenticated_accounts_records(): void
    {
        $firstUser = User::factory()->create();
        $secondUser = User::factory()->create();
        $products = app(ProductService::class);
        $invoices = app(InvoiceService::class);

        $this->authenticateAs($firstUser);
        $firstProduct = $products->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie A',
            'wholesale_price' => '1.00',
        ]);
        $firstInvoice = $invoices->create([
            'invoice_date' => '2026-12-25',
            'items' => [['product_id' => $firstProduct->id, 'quantity' => 1]],
        ]);

        $this->authenticateAs($secondUser);
        $secondProduct = $products->create([
            'reference' => 'BAT-1',
            'name' => 'Batterie B',
            'wholesale_price' => '2.00',
        ]);
        $secondInvoice = $invoices->create([
            'invoice_date' => '2026-12-25',
            'items' => [['product_id' => $secondProduct->id, 'quantity' => 1]],
        ]);

        $this->authenticateAs($firstUser);
        $this->assertSame([$firstProduct->id], $products->all()->modelKeys());
        $this->assertSame([$firstInvoice->id], $invoices->all()->getCollection()->modelKeys());
        $this->assertTrue($products->find($firstProduct->id)->is($firstProduct));
        $this->assertTrue($invoices->find($firstInvoice->id)->is($firstInvoice));
        $this->assertNull($products->findByReference('BAT-OTHER'));

        try {
            $products->find($secondProduct->id);
            $this->fail('A user must not read another account’s product by ID.');
        } catch (ModelNotFoundException) {
            $this->assertTrue(true);
        }

        try {
            $invoices->find($secondInvoice->id);
            $this->fail('A user must not read another account’s invoice by ID.');
        } catch (ModelNotFoundException) {
            $this->assertTrue(true);
        }
    }

    private function authenticateAs(User $user): void
    {
        Sanctum::actingAs($user);
    }

    private function assertAuthenticationRequired(callable $operation): void
    {
        try {
            $operation();
            $this->fail('An unauthenticated operation must be rejected.');
        } catch (AuthenticationException) {
            $this->assertTrue(true);
        }
    }
}
