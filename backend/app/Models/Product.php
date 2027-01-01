<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

#[Fillable(['reference', 'name', 'wholesale_price', 'brand', 'category', 'barcode'])]
class Product extends Model
{
    protected static function booted(): void
    {
        static::saving(function (Product $product): void {
            if (! is_string($product->reference) || trim($product->reference) === '') {
                throw ValidationException::withMessages([
                    'reference' => 'La référence du produit est obligatoire.',
                ]);
            }

            $product->reference = Str::upper(trim($product->reference));
            $product->wholesale_price = Money::fromCents(
                Money::toUnitCents($product->wholesale_price, 'wholesale_price'),
            );
        });
    }

    protected function casts(): array
    {
        return [
            'wholesale_price' => 'decimal:2',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<InvoiceItem, $this> */
    public function invoiceItems(): HasMany
    {
        return $this->hasMany(InvoiceItem::class);
    }
}
