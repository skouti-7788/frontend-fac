<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Validation\ValidationException;

#[Fillable([
    'product_id',
    'product_reference',
    'product_name',
    'quantity',
    'unit_price',
])]
class InvoiceItem extends Model
{
    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'unit_price' => 'decimal:2',
            'line_total' => 'decimal:2',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (InvoiceItem $invoiceItem): void {
            $quantity = $invoiceItem->quantity;
            if (
                (! is_int($quantity) && (! is_string($quantity) || preg_match('/^\d+$/D', $quantity) !== 1)) ||
                (int) $quantity < 1 ||
                (int) $quantity > 4_294_967_295
            ) {
                throw ValidationException::withMessages([
                    'quantity' => 'La quantité doit être un entier strictement positif.',
                ]);
            }

            $unitPriceCents = Money::toUnitCents($invoiceItem->unit_price, 'unit_price');
            $quantity = (int) $quantity;

            if ($unitPriceCents > intdiv(Money::MAX_TOTAL_CENTS, $quantity)) {
                throw ValidationException::withMessages([
                    'quantity' => 'Le total de cette ligne dépasse la limite autorisée.',
                ]);
            }

            $invoice = Invoice::query()->find($invoiceItem->invoice_id);

            if (! $invoice instanceof Invoice) {
                throw ValidationException::withMessages([
                    'invoice_id' => 'La facture sélectionnée est invalide.',
                ]);
            }

            if ($invoiceItem->product_id !== null) {
                $product = Product::query()->find($invoiceItem->product_id);

                if (! $product instanceof Product || (string) $product->user_id !== (string) $invoice->user_id) {
                    throw ValidationException::withMessages([
                        'product_id' => 'Le produit doit appartenir au même utilisateur que la facture.',
                    ]);
                }
            }

            $invoiceItem->quantity = $quantity;
            $invoiceItem->line_total = Money::fromCents($unitPriceCents * $quantity);
        });
    }

    /** @return BelongsTo<Invoice, $this> */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    /** @return BelongsTo<Product, $this> */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
