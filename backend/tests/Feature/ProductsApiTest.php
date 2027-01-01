<?php

namespace Tests\Feature;

use App\Models\InvoiceItem;
use App\Models\User;
use App\Services\InvoiceService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProductsApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_all_product_endpoints_require_authentication(): void
    {
        $this->getJson('/api/products')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->postJson('/api/products', [])
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->getJson('/api/products/1')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->getJson('/api/products/by-barcode/4006381333931')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->putJson('/api/products/1', [])
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->patchJson('/api/products/1', [])
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
        $this->deleteJson('/api/products/1')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
    }

    public function test_authenticated_user_can_create_list_show_update_and_delete_products(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $created = $this->postJson('/api/products', [
            'reference' => ' bat-1 ',
            'name' => 'Batterie',
            'wholesale_price' => '12.50',
            'brand' => 'Marque',
            'category' => 'Batterie',
            'barcode' => '4006381333931',
        ])->assertCreated()
            ->assertJsonPath('data.reference', 'BAT-1')
            ->assertJsonPath('data.wholesale_price', '12.50')
            ->assertJsonMissingPath('data.user_id');

        $this->assertSame(['data'], array_keys($created->json()));
        $createdResource = $created->json('data');
        $this->assertExactProductResourceFields($createdResource);
        $this->assertSame('BAT-1', $createdResource['reference']);
        $this->assertSame('Batterie', $createdResource['name']);
        $this->assertSame('12.50', $createdResource['wholesale_price']);
        $this->assertSame('Marque', $createdResource['brand']);
        $this->assertSame('Batterie', $createdResource['category']);
        $this->assertSame('4006381333931', $createdResource['barcode']);
        $this->assertGreaterThan(0, $createdResource['id']);
        $this->assertIsString($createdResource['created_at']);
        $this->assertIsString($createdResource['updated_at']);

        $productId = $created->json('data.id');
        $this->assertDatabaseHas('products', ['id' => $productId, 'user_id' => $user->id]);

        $index = $this->getJson('/api/products')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $productId);
        $this->assertSame(['data'], array_keys($index->json()));
        $this->assertExactProductResourceFields($index->json('data.0'));

        $shown = $this->getJson("/api/products/{$productId}")
            ->assertOk()
            ->assertJsonPath('data.reference', 'BAT-1');
        $this->assertSame(['data'], array_keys($shown->json()));
        $this->assertExactProductResourceFields($shown->json('data'));
        $this->assertSame($createdResource, $shown->json('data'));

        $patched = $this->patchJson("/api/products/{$productId}", [
            'name' => 'Batterie mise à jour',
            'wholesale_price' => '14.25',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Batterie mise à jour')
            ->assertJsonPath('data.wholesale_price', '14.25');
        $this->assertExactProductResourceFields($patched->json('data'));
        $this->assertSame('Batterie mise à jour', $patched->json('data.name'));
        $this->assertSame('14.25', $patched->json('data.wholesale_price'));

        $updated = $this->putJson("/api/products/{$productId}", [
            'reference' => 'BAT-1',
            'name' => 'Batterie remplacée',
            'wholesale_price' => '15.00',
            'brand' => null,
            'category' => 'Batterie',
            'barcode' => null,
        ])->assertOk()
            ->assertJsonPath('data.name', 'Batterie remplacée');
        $this->assertSame(['data'], array_keys($updated->json()));
        $this->assertExactProductResourceFields($updated->json('data'));
        $this->assertSame('BAT-1', $updated->json('data.reference'));
        $this->assertSame('Batterie remplacée', $updated->json('data.name'));
        $this->assertSame('15.00', $updated->json('data.wholesale_price'));
        $this->assertNull($updated->json('data.brand'));
        $this->assertSame('Batterie', $updated->json('data.category'));
        $this->assertNull($updated->json('data.barcode'));

        $deleted = $this->deleteJson("/api/products/{$productId}")
            ->assertNoContent();
        $this->assertSame('', $deleted->getContent());

        $this->assertDatabaseMissing('products', ['id' => $productId]);
    }

    public function test_index_returns_exact_product_fields_and_nullable_values(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/products', [
            'reference' => 'NULLABLE-1',
            'name' => 'Produit sans métadonnées',
            'wholesale_price' => '0.50',
        ])->assertCreated();
        $this->postJson('/api/products', [
            'reference' => 'FILLED-1',
            'name' => 'Produit complet',
            'wholesale_price' => '12.34',
            'brand' => 'Marque',
            'category' => 'Accessoire',
            'barcode' => '5901234123457',
        ])->assertCreated();

        $response = $this->getJson('/api/products')->assertOk();
        $body = $response->json();

        $this->assertSame(['data'], array_keys($body));
        $this->assertCount(2, $body['data']);
        $this->assertExactProductResourceFields($body['data'][0]);
        $this->assertSame('NULLABLE-1', $body['data'][0]['reference']);
        $this->assertSame('0.50', $body['data'][0]['wholesale_price']);
        $this->assertNull($body['data'][0]['brand']);
        $this->assertNull($body['data'][0]['category']);
        $this->assertNull($body['data'][0]['barcode']);

        $this->assertExactProductResourceFields($body['data'][1]);
        $this->assertSame('FILLED-1', $body['data'][1]['reference']);
        $this->assertSame('12.34', $body['data'][1]['wholesale_price']);
        $this->assertSame('Marque', $body['data'][1]['brand']);
        $this->assertSame('Accessoire', $body['data'][1]['category']);
        $this->assertSame('5901234123457', $body['data'][1]['barcode']);
    }

    public function test_user_cannot_read_update_or_delete_another_users_product(): void
    {
        $owner = User::factory()->create();
        Sanctum::actingAs($owner);
        $product = $owner->products()->create([
            'reference' => 'PRIVATE-1',
            'name' => 'Privé',
            'wholesale_price' => '1.00',
        ]);

        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/products')
            ->assertOk()
            ->assertJsonCount(0, 'data');
        $this->getJson("/api/products/{$product->id}")
            ->assertNotFound()
            ->assertJsonStructure(['message']);
        $this->patchJson("/api/products/{$product->id}", [
            'name' => 'Tentative',
        ])->assertNotFound()
            ->assertJsonStructure(['message']);
        $this->deleteJson("/api/products/{$product->id}")
            ->assertNotFound()
            ->assertJsonStructure(['message']);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'user_id' => $owner->id,
            'name' => 'Privé',
        ]);
    }

    public function test_reference_uniqueness_is_per_account_and_normalized(): void
    {
        $firstUser = User::factory()->create();
        Sanctum::actingAs($firstUser);

        $this->postJson('/api/products', [
            'reference' => '  r676 ',
            'name' => 'Batterie',
            'wholesale_price' => '2.00',
        ])->assertCreated()
            ->assertJsonPath('data.reference', 'R676');

        $this->postJson('/api/products', [
            'reference' => 'R676',
            'name' => 'Doublon',
            'wholesale_price' => '3.00',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('reference');

        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/products', [
            'reference' => 'r676',
            'name' => 'Batterie autre compte',
            'wholesale_price' => '4.00',
        ])->assertCreated()
            ->assertJsonPath('data.reference', 'R676');
    }

    public function test_barcode_validation_uniqueness_lookup_and_per_user_isolation(): void
    {
        $owner = User::factory()->create();
        Sanctum::actingAs($owner);

        $ownerProduct = $this->postJson('/api/products', [
            'reference' => 'BARCODE-1',
            'name' => 'Produit scanné',
            'wholesale_price' => '5.00',
            'barcode' => ' 4006381333931 ',
        ])->assertCreated()
            ->assertJsonPath('data.barcode', '4006381333931');

        $this->postJson('/api/products', [
            'reference' => 'BARCODE-2',
            'name' => 'Doublon',
            'wholesale_price' => '6.00',
            'barcode' => '4006381333931',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('barcode');

        $this->getJson('/api/products/by-barcode/4006381333931')
            ->assertOk()
            ->assertJsonPath('data.id', $ownerProduct->json('data.id'));

        $this->getJson('/api/products/by-barcode/5901234123457')
            ->assertNotFound();
        $this->getJson('/api/products/by-barcode/not-a-barcode')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('barcode');

        $otherUser = User::factory()->create();
        Sanctum::actingAs($otherUser);

        $this->postJson('/api/products', [
            'reference' => 'BARCODE-OTHER',
            'name' => 'Produit autre compte',
            'wholesale_price' => '7.00',
            'barcode' => '4006381333931',
        ])->assertCreated();

        $this->getJson('/api/products/by-barcode/4006381333931')
            ->assertOk()
            ->assertJsonPath('data.reference', 'BARCODE-OTHER');

        Sanctum::actingAs($owner);
        $this->getJson('/api/products/by-barcode/4006381333931')
            ->assertOk()
            ->assertJsonPath('data.reference', 'BARCODE-1');
    }

    public function test_barcode_formats_are_validated(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $valid = [
            '4006381333931',
            '96385074',
            '036000291452',
            '12345670',
        ];

        foreach ($valid as $index => $barcode) {
            $this->postJson('/api/products', [
                'reference' => "VALID-BARCODE-{$index}",
                'name' => 'Produit',
                'wholesale_price' => '1.00',
                'barcode' => $barcode,
            ])->assertCreated();
        }

        foreach (['123456', '4006381333932', '036000291451', '96385075', '12345671', 'not-a-barcode'] as $barcode) {
            $this->postJson('/api/products', [
                'reference' => 'INVALID-BARCODE-'.$barcode,
                'name' => 'Produit',
                'wholesale_price' => '1.00',
                'barcode' => $barcode,
            ])->assertUnprocessable()
                ->assertJsonValidationErrors('barcode');
        }
    }

    public function test_invalid_product_fields_return_validation_errors(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $valid = [
            'reference' => 'INVALID-CASE',
            'name' => 'Produit',
            'wholesale_price' => '1.00',
        ];

        $invalidPayloads = [
            ['reference' => ''],
            ['name' => ''],
            ['wholesale_price' => '-1.00'],
            ['wholesale_price' => '1.001'],
            ['brand' => ['not', 'a', 'string']],
            ['category' => ['not', 'a', 'string']],
            ['barcode' => ['not', 'a', 'string']],
        ];

        foreach ($invalidPayloads as $invalidFields) {
            $response = $this->postJson('/api/products', array_merge($valid, $invalidFields))
                ->assertUnprocessable()
                ->assertJsonStructure(['message', 'errors']);
            $this->assertIsString($response->json('message'));
            $this->assertNotEmpty($response->json('errors'));
        }

        $this->assertDatabaseCount('products', 0);
    }

    public function test_request_user_id_cannot_change_product_ownership(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        Sanctum::actingAs($owner);

        $created = $this->postJson('/api/products', [
            'reference' => 'OWNER-1',
            'name' => 'Produit',
            'wholesale_price' => '1.00',
            'user_id' => $otherUser->id,
        ])->assertCreated();

        $productId = $created->json('data.id');
        $this->assertDatabaseHas('products', [
            'id' => $productId,
            'user_id' => $owner->id,
        ]);

        $this->patchJson("/api/products/{$productId}", [
            'user_id' => $otherUser->id,
        ])->assertOk();

        $this->assertDatabaseHas('products', [
            'id' => $productId,
            'user_id' => $owner->id,
        ]);
        $this->assertDatabaseMissing('products', [
            'id' => $productId,
            'user_id' => $otherUser->id,
        ]);
    }

    public function test_product_deletion_preserves_invoice_item_snapshots(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $created = $this->postJson('/api/products', [
            'reference' => 'SNAP-1',
            'name' => 'Batterie snapshot',
            'wholesale_price' => '3.25',
        ])->assertCreated();
        $productId = $created->json('data.id');

        $invoice = app(InvoiceService::class)->create([
            'invoice_date' => '2026-12-25',
            'items' => [['product_id' => $productId, 'quantity' => 2]],
        ]);
        $item = $invoice->invoiceItems->sole();

        $this->deleteJson("/api/products/{$productId}")
            ->assertNoContent();

        $this->assertDatabaseHas('invoice_items', [
            'id' => $item->id,
            'product_id' => null,
            'product_reference' => 'SNAP-1',
            'product_name' => 'Batterie snapshot',
            'quantity' => 2,
            'unit_price' => '3.25',
            'line_total' => '6.50',
        ]);
        $this->assertNull(InvoiceItem::query()->findOrFail($item->id)->product);
    }

    /**
     * @param  array<string, mixed>  $resource
     */
    private function assertExactProductResourceFields(array $resource): void
    {
        $actualFields = array_keys($resource);
        sort($actualFields);

        $expectedFields = [
            'id',
            'reference',
            'name',
            'wholesale_price',
            'brand',
            'category',
            'barcode',
            'created_at',
            'updated_at',
        ];
        sort($expectedFields);

        $this->assertSame($expectedFields, $actualFields);
        $this->assertIsInt($resource['id']);
        $this->assertIsString($resource['reference']);
        $this->assertIsString($resource['name']);
        $this->assertIsString($resource['wholesale_price']);

        foreach (['brand', 'category', 'barcode'] as $nullableStringField) {
            $this->assertTrue(
                $resource[$nullableStringField] === null || is_string($resource[$nullableStringField]),
                "{$nullableStringField} must be a string or null.",
            );
        }

        $this->assertTrue($resource['created_at'] === null || is_string($resource['created_at']));
        $this->assertTrue($resource['updated_at'] === null || is_string($resource['updated_at']));
        if ($resource['created_at'] !== null) {
            $this->assertNotFalse(strtotime($resource['created_at']));
        }
        if ($resource['updated_at'] !== null) {
            $this->assertNotFalse(strtotime($resource['updated_at']));
        }
        $this->assertArrayNotHasKey('user_id', $resource);
    }
}
