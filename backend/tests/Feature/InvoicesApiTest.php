<?php

namespace Tests\Feature;

use App\Models\InvoiceItem;
use App\Models\Product;
use App\Models\User;
use App\Services\ProductService;
use DateTimeImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InvoicesApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_all_invoice_endpoints_require_authentication(): void
    {
        $this->getJson('/api/invoices')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->postJson('/api/invoices', [])
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->getJson('/api/invoices/1')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->putJson('/api/invoices/1', [])
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->patchJson('/api/invoices/1', [])
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->deleteJson('/api/invoices/1')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
    }

    public function test_missing_invoice_returns_generic_not_found_for_show_update_and_delete(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $expected = ['message' => 'Invoice not found.'];

        $this->getJson('/api/invoices/999999')
            ->assertNotFound()
            ->assertExactJson($expected);
        $this->putJson('/api/invoices/999999', [
            'invoice_date' => '2026-12-25',
        ])->assertNotFound()
            ->assertExactJson($expected);
        $this->deleteJson('/api/invoices/999999')
            ->assertNotFound()
            ->assertExactJson($expected);
    }

    public function test_authenticated_user_can_create_list_show_update_and_delete_invoices(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $firstProduct = $this->createProduct($user, 'BAT-1', '2.50');
        $secondProduct = $this->createProduct($user, 'BAT-2', '1.25');

        $created = $this->postJson('/api/invoices', [
            'invoice_date' => '2026-12-25',
            'items' => [
                ['product_id' => $firstProduct->id, 'quantity' => 3, 'unit_price' => '2.50'],
                ['product_id' => $secondProduct->id, 'quantity' => 2],
            ],
        ])->assertCreated();

        $this->assertSame(['data'], array_keys($created->json()));
        $resource = $created->json('data');
        $this->assertExactInvoiceResourceFields($resource);
        $this->assertMatchesRegularExpression('/\AFAC-2026-\d{6}\z/', $resource['invoice_number']);
        $this->assertSame('2026-12-25', $resource['invoice_date']);
        $this->assertSame(5, $resource['total_quantity']);
        $this->assertSame('10.00', $resource['subtotal']);
        $this->assertSame('10.00', $resource['total_amount']);
        $this->assertSame('BAT-1', $resource['items'][0]['product_reference']);
        $this->assertSame('Batterie BAT-1', $resource['items'][0]['product_name']);
        $this->assertSame('2.50', $resource['items'][0]['unit_price']);
        $this->assertSame('7.50', $resource['items'][0]['line_total']);
        $this->assertSame('1.25', $resource['items'][1]['unit_price']);
        $this->assertSame('2.50', $resource['items'][1]['line_total']);
        $this->assertDatabaseHas('invoices', [
            'id' => $resource['id'],
            'user_id' => $user->id,
            'invoice_number' => $resource['invoice_number'],
        ]);

        $index = $this->getJson('/api/invoices')
            ->assertOk()
            ->assertJsonCount(1, 'data');
        $indexBody = $this->assertPaginatedInvoiceResponse($index);
        $this->assertExactInvoiceResourceFields($indexBody['data'][0]);
        $this->assertSame($resource, $indexBody['data'][0]);

        $shown = $this->getJson("/api/invoices/{$resource['id']}")
            ->assertOk();
        $this->assertSame(['data'], array_keys($shown->json()));
        $this->assertExactInvoiceResourceFields($shown->json('data'));
        $this->assertSame($resource, $shown->json('data'));

        $invalidPatch = $this->patchJson("/api/invoices/{$resource['id']}", [
            'items' => [['product_id' => $firstProduct->id, 'quantity' => 0]],
        ])->assertUnprocessable();
        $this->assertValidationErrorResponse($invalidPatch, 'items.0.quantity');

        $patched = $this->patchJson("/api/invoices/{$resource['id']}", [
            'invoice_date' => '2026-12-26',
            'invoice_number' => 'FAC-FORGED-UPDATE',
            'user_id' => 999999,
            'total_quantity' => 999,
            'subtotal' => '0.01',
            'total_amount' => '0.02',
            'items' => [
                ['product_id' => $firstProduct->id, 'quantity' => 4, 'unit_price' => '2.50'],
            ],
        ])->assertOk();
        $this->assertSame(['data'], array_keys($patched->json()));
        $this->assertExactInvoiceResourceFields($patched->json('data'));
        $this->assertSame($resource['invoice_number'], $patched->json('data.invoice_number'));
        $this->assertSame('2026-12-26', $patched->json('data.invoice_date'));
        $this->assertDatabaseHas('invoices', [
            'id' => $resource['id'],
            'user_id' => $user->id,
            'invoice_number' => $resource['invoice_number'],
            'total_quantity' => 4,
            'subtotal' => '10.00',
            'total_amount' => '10.00',
        ]);
        $this->assertSame(4, $patched->json('data.total_quantity'));
        $this->assertSame('10.00', $patched->json('data.subtotal'));
        $this->assertSame('10.00', $patched->json('data.total_amount'));
        $this->assertCount(1, $patched->json('data.items'));
        $this->assertSame('10.00', $patched->json('data.items.0.line_total'));

        $put = $this->putJson("/api/invoices/{$resource['id']}", [
            'invoice_date' => '2026-12-27',
            'items' => [
                ['product_id' => $secondProduct->id, 'quantity' => 2, 'unit_price' => '1.25'],
            ],
        ])->assertOk();
        $this->assertSame(['data'], array_keys($put->json()));
        $this->assertExactInvoiceResourceFields($put->json('data'));
        $this->assertSame('2026-12-27', $put->json('data.invoice_date'));
        $this->assertSame('2.50', $put->json('data.total_amount'));
        $this->assertSame('BAT-2', $put->json('data.items.0.product_reference'));

        $itemIds = collect($put->json('data.items'))->pluck('id');
        $deleted = $this->deleteJson("/api/invoices/{$resource['id']}")
            ->assertNoContent();
        $this->assertSame('', $deleted->getContent());
        foreach ($itemIds as $itemId) {
            $this->assertDatabaseMissing('invoice_items', ['id' => $itemId]);
        }
        $this->assertDatabaseMissing('invoices', ['id' => $resource['id']]);
    }

    public function test_invoice_index_uses_default_page_size_and_returns_standard_pagination_links(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $product = $this->createProduct($user, 'BAT-1', '1.00');
        $invoiceIds = $this->createInvoicesFor($product, 22);

        DB::table('invoices')->whereIn('id', $invoiceIds)->update([
            'created_at' => '2026-12-24 10:00:00',
        ]);
        DB::table('invoices')->where('id', $invoiceIds[0])->update([
            'created_at' => '2026-12-26 10:00:00',
        ]);
        DB::table('invoices')->whereIn('id', [$invoiceIds[1], $invoiceIds[2]])->update([
            'created_at' => '2026-12-25 10:00:00',
        ]);

        $response = $this->getJson('/api/invoices')->assertOk();
        $body = $this->assertPaginatedInvoiceResponse($response);

        $this->assertCount(20, $body['data']);
        $this->assertSame(1, $body['meta']['current_page']);
        $this->assertSame(20, $body['meta']['per_page']);
        $this->assertSame(22, $body['meta']['total']);
        $this->assertSame(2, $body['meta']['last_page']);
        $this->assertSame(1, $body['meta']['from']);
        $this->assertSame(20, $body['meta']['to']);
        $this->assertSame($invoiceIds[0], $body['data'][0]['id']);
        $this->assertSame($invoiceIds[2], $body['data'][1]['id']);
        $this->assertSame($invoiceIds[1], $body['data'][2]['id']);
        $this->assertLinkPage($body['links']['first'], 1);
        $this->assertLinkPage($body['links']['last'], 2);
        $this->assertNull($body['links']['prev']);
        $this->assertLinkPage($body['links']['next'], 2);
        foreach ($body['data'] as $invoice) {
            $this->assertExactInvoiceResourceFields($invoice);
        }
    }

    public function test_invoice_index_accepts_custom_page_size_and_validates_pagination_parameters(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $product = $this->createProduct($user, 'BAT-1', '1.00');
        $this->createInvoicesFor($product, 15);

        $response = $this->getJson('/api/invoices?per_page=7&page=2')->assertOk();
        $body = $this->assertPaginatedInvoiceResponse($response);
        $this->assertCount(7, $body['data']);
        $this->assertSame(2, $body['meta']['current_page']);
        $this->assertSame(7, $body['meta']['per_page']);
        $this->assertSame(15, $body['meta']['total']);
        $this->assertSame(3, $body['meta']['last_page']);
        $this->assertSame(8, $body['meta']['from']);
        $this->assertSame(14, $body['meta']['to']);
        $this->assertLinkPage($body['links']['first'], 1);
        $this->assertLinkPage($body['links']['last'], 3);
        $this->assertLinkPage($body['links']['prev'], 1);
        $this->assertLinkPage($body['links']['next'], 3);
        $this->assertStringContainsString('per_page=7', $body['links']['next']);

        $maximumPageSize = $this->getJson('/api/invoices?per_page=100')->assertOk();
        $this->assertSame(100, $maximumPageSize->json('meta.per_page'));
        $this->assertCount(15, $maximumPageSize->json('data'));

        foreach ([
            ['page' => '0'],
            ['page' => 'not-a-page'],
            ['per_page' => '0'],
            ['per_page' => '101'],
            ['per_page' => 'not-a-size'],
        ] as $query) {
            $invalid = $this->getJson('/api/invoices?'.http_build_query($query))
                ->assertUnprocessable()
                ->assertJsonStructure(['message', 'errors']);
            $this->assertIsString($invalid->json('message'));
            $this->assertNotEmpty($invalid->json('errors'));
        }
    }

    public function test_invoice_index_scopes_every_page_to_the_authenticated_user(): void
    {
        $owner = User::factory()->create();
        Sanctum::actingAs($owner);
        $ownerProduct = $this->createProduct($owner, 'OWNER-1', '1.00');
        $ownerInvoiceIds = $this->createInvoicesFor($ownerProduct, 21);

        $otherUser = User::factory()->create();
        Sanctum::actingAs($otherUser);
        $otherProduct = $this->createProduct($otherUser, 'OTHER-1', '2.00');
        $otherInvoice = $this->postInvoice($otherProduct, '2026-12-25')
            ->assertCreated()
            ->json('data');

        Sanctum::actingAs($owner);
        foreach ([1, 2] as $page) {
            $response = $this->getJson("/api/invoices?page={$page}&per_page=10")->assertOk();
            $body = $this->assertPaginatedInvoiceResponse($response);
            $this->assertSame(21, $body['meta']['total']);

            foreach ($body['data'] as $invoice) {
                $this->assertContains($invoice['id'], $ownerInvoiceIds);
                $this->assertNotSame($otherInvoice['id'], $invoice['id']);
            }
        }
    }

    public function test_empty_invoice_index_returns_valid_empty_pagination(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $response = $this->getJson('/api/invoices')->assertOk();
        $body = $this->assertPaginatedInvoiceResponse($response);

        $this->assertSame([], $body['data']);
        $this->assertSame(1, $body['meta']['current_page']);
        $this->assertSame(20, $body['meta']['per_page']);
        $this->assertSame(1, $body['meta']['last_page']);
        $this->assertSame(0, $body['meta']['total']);
        $this->assertNull($body['meta']['from']);
        $this->assertNull($body['meta']['to']);
        $this->assertLinkPage($body['links']['first'], 1);
        $this->assertLinkPage($body['links']['last'], 1);
        $this->assertNull($body['links']['prev']);
        $this->assertNull($body['links']['next']);
    }

    public function test_invoice_numbers_are_generated_sequentially_per_account_and_year(): void
    {
        $firstUser = User::factory()->create();
        Sanctum::actingAs($firstUser);
        $product = $this->createProduct($firstUser, 'BAT-1', '1.00');

        $first = $this->postInvoice($product, '2026-12-25')->assertCreated();
        $second = $this->postInvoice($product, '2026-12-26')->assertCreated();
        $this->assertSame('FAC-2026-000001', $first->json('data.invoice_number'));
        $this->assertSame('FAC-2026-000002', $second->json('data.invoice_number'));

        $thirdUser = User::factory()->create();
        Sanctum::actingAs($thirdUser);
        $thirdProduct = $this->createProduct($thirdUser, 'BAT-1', '1.00');
        $otherAccountInvoice = $this->postInvoice($thirdProduct, '2026-12-25')->assertCreated();
        $this->assertSame('FAC-2026-000001', $otherAccountInvoice->json('data.invoice_number'));
    }

    public function test_forged_invoice_numbers_totals_and_ownership_are_ignored(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        Sanctum::actingAs($owner);
        $product = $this->createProduct($owner, 'BAT-1', '2.50');

        $response = $this->postJson('/api/invoices', [
            'invoice_number' => 'FAC-FORGED',
            'invoice_date' => '2026-12-25',
            'user_id' => $otherUser->id,
            'subtotal' => '0.01',
            'total_quantity' => 999,
            'total_amount' => '0.02',
            'items' => [['product_id' => $product->id, 'quantity' => 3, 'unit_price' => '2.50']],
        ])->assertCreated();

        $invoice = $response->json('data');
        $this->assertSame('FAC-2026-000001', $invoice['invoice_number']);
        $this->assertSame(3, $invoice['total_quantity']);
        $this->assertSame('7.50', $invoice['subtotal']);
        $this->assertSame('7.50', $invoice['total_amount']);
        $this->assertSame('7.50', $invoice['items'][0]['line_total']);
        $this->assertArrayNotHasKey('user_id', $invoice);
        $this->assertArrayNotHasKey('subtotal', $invoice['items'][0]);
        $this->assertDatabaseHas('invoices', [
            'id' => $invoice['id'],
            'user_id' => $owner->id,
            'invoice_number' => 'FAC-2026-000001',
            'total_quantity' => 3,
            'subtotal' => '7.50',
            'total_amount' => '7.50',
        ]);
    }

    public function test_foreign_account_invoices_are_not_accessible_and_foreign_products_are_rejected(): void
    {
        $owner = User::factory()->create();
        $attacker = User::factory()->create();
        Sanctum::actingAs($owner);
        $product = $this->createProduct($owner, 'OWNER-1', '3.00');
        $invoiceResponse = $this->postInvoice($product, '2026-12-25')->assertCreated();
        $invoiceId = $invoiceResponse->json('data.id');

        Sanctum::actingAs($attacker);
        $foreignProduct = $this->createProduct($attacker, 'OTHER-1', '9.00');
        $this->getJson('/api/invoices')
            ->assertOk()
            ->assertJsonCount(0, 'data');
        $this->getJson("/api/invoices/{$invoiceId}")
            ->assertNotFound()
            ->assertExactJson(['message' => 'Invoice not found.']);
        $this->patchJson("/api/invoices/{$invoiceId}", [
            'invoice_date' => '2026-12-26',
        ])->assertNotFound()
            ->assertExactJson(['message' => 'Invoice not found.']);
        $this->deleteJson("/api/invoices/{$invoiceId}")
            ->assertNotFound()
            ->assertExactJson(['message' => 'Invoice not found.']);

        Sanctum::actingAs($owner);
        $crossAccount = $this->postInvoice($foreignProduct, '2026-12-25')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items.0.product_id');
        $this->assertValidationErrorResponse($crossAccount, 'items.0.product_id');
        $crossAccountUpdate = $this->patchJson("/api/invoices/{$invoiceId}", [
            'items' => [['product_id' => $foreignProduct->id, 'quantity' => 1]],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('items.0.product_id');
        $this->assertValidationErrorResponse($crossAccountUpdate, 'items.0.product_id');
        $this->assertIsString($crossAccount->json('message'));
        $this->assertDatabaseHas('invoices', ['id' => $invoiceId, 'user_id' => $owner->id]);
        $this->assertDatabaseHas('invoice_items', ['invoice_id' => $invoiceId]);
    }

    public function test_invalid_quantities_and_prices_return_validation_errors(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $product = $this->createProduct($user, 'BAT-1', '2.50');

        $invalidDate = $this->postJson('/api/invoices', [
            'invoice_date' => '25-12-2026',
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('invoice_date');
        $this->assertValidationErrorResponse($invalidDate, 'invoice_date');

        foreach ([0, -1, 1.5, 'not-a-number'] as $quantity) {
            $response = $this->postJson('/api/invoices', [
                'invoice_date' => '2026-12-25',
                'items' => [['product_id' => $product->id, 'quantity' => $quantity]],
            ])->assertUnprocessable()
                ->assertJsonValidationErrors('items.0.quantity');
            $this->assertValidationErrorResponse($response, 'items.0.quantity');
        }

        foreach (['-1.00', '2.501', '10000000000.00', 2.5, '3.00'] as $price) {
            $response = $this->postJson('/api/invoices', [
                'invoice_date' => '2026-12-25',
                'items' => [['product_id' => $product->id, 'quantity' => 1, 'unit_price' => $price]],
            ])->assertUnprocessable()
                ->assertJsonValidationErrors('items.0.unit_price');
            $this->assertValidationErrorResponse($response, 'items.0.unit_price');
        }

        $this->assertDatabaseCount('invoices', 0);
        $this->assertDatabaseCount('invoice_items', 0);
    }

    public function test_deleted_product_is_reported_as_null_in_invoice_item_resource(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $product = $this->createProduct($user, 'BAT-1', '2.50');
        $invoice = $this->postInvoice($product, '2026-12-25')
            ->assertCreated()
            ->json('data');

        $this->deleteJson("/api/products/{$product->id}")
            ->assertNoContent();

        $response = $this->getJson("/api/invoices/{$invoice['id']}")
            ->assertOk();
        $this->assertSame(['data'], array_keys($response->json()));
        $resource = $response->json('data');
        $this->assertExactInvoiceResourceFields($resource);
        $this->assertNull($resource['items'][0]['product_id']);
        $this->assertSame('BAT-1', $resource['items'][0]['product_reference']);
        $this->assertSame('Batterie BAT-1', $resource['items'][0]['product_name']);
        $this->assertSame('2.50', $resource['items'][0]['unit_price']);
        $this->assertSame('2.50', $resource['items'][0]['line_total']);
    }

    public function test_nested_item_ownership_and_snapshot_fields_are_rejected(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        Sanctum::actingAs($user);
        $product = $this->createProduct($user, 'BAT-1', '2.50');

        $response = $this->postJson('/api/invoices', [
            'invoice_date' => '2026-12-25',
            'items' => [[
                'product_id' => $product->id,
                'quantity' => 1,
                'unit_price' => '2.50',
                'user_id' => $otherUser->id,
                'invoice_id' => 99999,
                'line_total' => '0.01',
                'product_name' => 'Forged',
                'product_reference' => 'FORGED',
            ]],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('items.0');

        $this->assertDatabaseCount('invoices', 0);
        $this->assertDatabaseCount('invoice_items', 0);
    }

    public function test_invoice_item_snapshots_remain_unchanged_after_product_update(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $product = $this->createProduct($user, 'BAT-1', '2.50');
        $invoice = $this->postInvoice($product, '2026-12-25')->assertCreated()->json('data');

        app(ProductService::class)->update($product->id, [
            'reference' => 'BAT-1-NEW',
            'name' => 'Batterie modifiée',
            'wholesale_price' => '8.00',
        ]);

        $item = InvoiceItem::query()->where('invoice_id', $invoice['id'])->sole();
        $this->assertSame('BAT-1', $item->product_reference);
        $this->assertSame('Batterie BAT-1', $item->product_name);
        $this->assertSame('2.50', $item->unit_price);
        $this->assertSame('2.50', $item->line_total);
        $this->getJson("/api/invoices/{$invoice['id']}")
            ->assertOk()
            ->assertJsonPath('data.items.0.product_reference', 'BAT-1')
            ->assertJsonPath('data.items.0.product_name', 'Batterie BAT-1')
            ->assertJsonPath('data.items.0.unit_price', '2.50');
    }

    private function createProduct(User $owner, string $reference, string $price): Product
    {
        Sanctum::actingAs($owner);

        return app(ProductService::class)->create([
            'reference' => $reference,
            'name' => "Batterie $reference",
            'wholesale_price' => $price,
        ]);
    }

    private function postInvoice(Product $product, string $date)
    {
        return $this->postJson('/api/invoices', [
            'invoice_date' => $date,
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ]);
    }

    /**
     * @return list<int>
     */
    private function createInvoicesFor(Product $product, int $count): array
    {
        $ids = [];

        for ($index = 0; $index < $count; $index++) {
            $ids[] = $this->postInvoice($product, '2026-12-25')
                ->assertCreated()
                ->json('data.id');
        }

        return $ids;
    }

    /**
     * @param  array<string, mixed>  $resource
     */
    private function assertExactInvoiceResourceFields(array $resource): void
    {
        $fields = array_keys($resource);
        sort($fields);
        $expectedFields = [
            'id',
            'invoice_number',
            'invoice_date',
            'total_quantity',
            'subtotal',
            'total_amount',
            'items',
            'created_at',
            'updated_at',
        ];
        sort($expectedFields);
        $this->assertSame($expectedFields, $fields);

        $this->assertIsInt($resource['id']);
        $this->assertIsString($resource['invoice_number']);
        $this->assertIsString($resource['invoice_date']);
        $this->assertMatchesRegularExpression('/\A\d{4}-\d{2}-\d{2}\z/', $resource['invoice_date']);
        $this->assertIsInt($resource['total_quantity']);
        $this->assertIsString($resource['subtotal']);
        $this->assertIsString($resource['total_amount']);
        $this->assertIsArray($resource['items']);
        $this->assertNullableIsoTimestamp($resource['created_at']);
        $this->assertNullableIsoTimestamp($resource['updated_at']);
        $this->assertArrayNotHasKey('user_id', $resource);

        foreach ($resource['items'] as $item) {
            $itemFields = array_keys($item);
            sort($itemFields);
            $expectedItemFields = [
                'id',
                'product_id',
                'product_reference',
                'product_name',
                'quantity',
                'unit_price',
                'line_total',
            ];
            sort($expectedItemFields);
            $this->assertSame($expectedItemFields, $itemFields);
            $this->assertIsInt($item['id']);
            $this->assertTrue($item['product_id'] === null || is_int($item['product_id']));
            $this->assertIsString($item['product_reference']);
            $this->assertIsString($item['product_name']);
            $this->assertIsInt($item['quantity']);
            $this->assertIsString($item['unit_price']);
            $this->assertIsString($item['line_total']);
        }
    }

    private function assertValidationErrorResponse(TestResponse $response, string $field): void
    {
        $response->assertJsonStructure(['message', 'errors']);
        $this->assertNotEmpty($response->json('message'));
        $errors = $response->json('errors');
        $this->assertIsArray($errors);
        $this->assertArrayHasKey($field, $errors);
        $this->assertIsArray($errors[$field]);
        $this->assertNotEmpty($errors[$field]);
    }

    private function assertNullableIsoTimestamp(mixed $timestamp): void
    {
        if ($timestamp === null) {
            return;
        }

        $this->assertIsString($timestamp);
        $this->assertMatchesRegularExpression(
            '/\A\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z\z/',
            $timestamp,
        );

        $parsed = DateTimeImmutable::createFromFormat('Y-m-d\TH:i:s.u\Z', $timestamp);
        $this->assertInstanceOf(DateTimeImmutable::class, $parsed);
        $this->assertSame($timestamp, $parsed->format('Y-m-d\TH:i:s.u\Z'));
    }

    /**
     * @return array<string, mixed>
     */
    private function assertPaginatedInvoiceResponse(TestResponse $response): array
    {
        $body = $response->json();
        $topLevelKeys = array_keys($body);
        sort($topLevelKeys);
        $this->assertSame(['data', 'links', 'meta'], $topLevelKeys);
        $this->assertIsArray($body['data']);

        $links = $body['links'];
        $linkKeys = array_keys($links);
        sort($linkKeys);
        $this->assertSame(['first', 'last', 'next', 'prev'], $linkKeys);
        foreach ($links as $link) {
            $this->assertTrue($link === null || is_string($link));
        }

        $meta = $body['meta'];
        $metaKeys = array_keys($meta);
        sort($metaKeys);
        $this->assertSame(
            ['current_page', 'from', 'last_page', 'links', 'path', 'per_page', 'to', 'total'],
            $metaKeys,
        );
        $this->assertIsInt($meta['current_page']);
        $this->assertTrue($meta['from'] === null || is_int($meta['from']));
        $this->assertIsInt($meta['last_page']);
        $this->assertIsArray($meta['links']);
        $this->assertIsString($meta['path']);
        $this->assertIsInt($meta['per_page']);
        $this->assertTrue($meta['to'] === null || is_int($meta['to']));
        $this->assertIsInt($meta['total']);

        foreach ($meta['links'] as $link) {
            $linkKeys = array_keys($link);
            sort($linkKeys);
            $this->assertSame(['active', 'label', 'page', 'url'], $linkKeys);
            $this->assertIsBool($link['active']);
            $this->assertIsString($link['label']);
            $this->assertTrue($link['page'] === null || is_int($link['page']));
            $this->assertTrue($link['url'] === null || is_string($link['url']));
        }

        return $body;
    }

    private function assertLinkPage(?string $url, int $expectedPage): void
    {
        $this->assertIsString($url);
        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
        $this->assertSame((string) $expectedPage, $query['page'] ?? null);
    }
}
