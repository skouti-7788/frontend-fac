<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\Product;
use App\Models\User;
use App\Support\Money;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class InvoiceService
{
    public function all(int $perPage = 20, int $page = 1): LengthAwarePaginator
    {
        return $this->authenticatedUser()->invoices()
            ->with('invoiceItems')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage, ['*'], 'page', $page)
            ->appends(['per_page' => $perPage]);
    }

    public function find(int $invoiceId): Invoice
    {
        return $this->authenticatedUser()->invoices()
            ->with('invoiceItems')
            ->findOrFail($invoiceId);
    }

    public function create(array $attributes): Invoice
    {
        $owner = $this->authenticatedUser();
        $header = $this->validateInvoiceDate($attributes);
        $items = $this->validateItems($attributes['items'] ?? null);

        return DB::transaction(function () use ($owner, $header, $items): Invoice {
            $lockedOwner = User::query()
                ->whereKey($owner->getKey())
                ->lockForUpdate()
                ->firstOrFail();
            $header['invoice_number'] = $this->nextInvoiceNumber($lockedOwner, $header['invoice_date']);

            return $this->persistNewInvoice($lockedOwner, $header, $items);
        });
    }

    public function update(int $invoiceId, array $attributes): Invoice
    {
        return $this->updateWithItems($invoiceId, $attributes);
    }

    public function replaceItems(int $invoiceId, array $items): Invoice
    {
        $owner = $this->authenticatedUser();
        $items = $this->validateItems($items);

        return DB::transaction(function () use ($owner, $invoiceId, $items): Invoice {
            $invoice = $owner->invoices()->whereKey($invoiceId)->lockForUpdate()->firstOrFail();
            $this->replaceValidatedItems($invoice, $owner, $items);

            return $invoice->load('invoiceItems');
        });
    }

    public function updateWithItems(int $invoiceId, array $attributes): Invoice
    {
        $owner = $this->authenticatedUser();
        $existingInvoice = $owner->invoices()->findOrFail($invoiceId);
        $header = $this->validateInvoiceDate([
            'invoice_date' => $attributes['invoice_date'] ?? $existingInvoice->invoice_date->toDateString(),
        ]);
        $items = array_key_exists('items', $attributes)
            ? $this->validateItems($attributes['items'])
            : null;

        return DB::transaction(function () use ($owner, $invoiceId, $header, $items): Invoice {
            $invoice = $owner->invoices()->whereKey($invoiceId)->lockForUpdate()->firstOrFail();

            if ($items !== null) {
                $this->replaceValidatedItems($invoice, $owner, $items);
            }

            $invoice->fill($header);
            $invoice->save();

            return $invoice->load('invoiceItems');
        });
    }

    public function delete(int $invoiceId): void
    {
        $this->authenticatedUser()->invoices()->findOrFail($invoiceId)->delete();
    }

    private function authenticatedUser(): User
    {
        $user = Auth::user();

        if (! $user instanceof User) {
            throw new AuthenticationException;
        }

        return $user;
    }

    private function validateInvoiceDate(array $attributes): array
    {
        return Validator::make($attributes, [
            'invoice_date' => ['required', 'date_format:Y-m-d'],
        ])->validate();
    }

    private function validateItems(mixed $items): array
    {
        return Validator::make(['items' => $items], [
            'items' => ['required', 'array', 'min:1'],
            'items.*' => ['required', 'array:product_id,quantity,unit_price'],
            'items.*.product_id' => ['required', 'integer', 'min:1'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:4294967295'],
            'items.*.unit_price' => [
                'sometimes',
                'required',
                'string',
                'regex:/\A\d{1,10}(?:\.\d{1,2})?\z/',
            ],
        ])->validate()['items'];
    }

    private function prepareItems(User $owner, array $items): array
    {
        $preparedItems = [];
        $totalQuantity = 0;
        $totalCents = 0;

        foreach ($items as $index => $item) {
            $product = $owner->products()
                ->whereKey((int) $item['product_id'])
                ->lockForUpdate()
                ->first();

            if (! $product instanceof Product) {
                throw ValidationException::withMessages([
                    "items.$index.product_id" => 'Le produit sélectionné ne vous appartient pas.',
                ]);
            }

            $quantity = (int) $item['quantity'];
            $unitCents = Money::toUnitCents($product->wholesale_price, "items.$index.unit_price");

            if (array_key_exists('unit_price', $item)) {
                $submittedUnitCents = Money::toUnitCents($item['unit_price'], "items.$index.unit_price");

                if ($submittedUnitCents !== $unitCents) {
                    throw ValidationException::withMessages([
                        "items.$index.unit_price" => 'Le prix doit correspondre au prix de gros enregistré.',
                    ]);
                }
            }

            if ($unitCents > intdiv(Money::MAX_TOTAL_CENTS, $quantity)) {
                throw ValidationException::withMessages([
                    "items.$index.quantity" => 'Le total de cette ligne dépasse la limite autorisée.',
                ]);
            }

            $lineCents = $unitCents * $quantity;

            if ($lineCents > Money::MAX_TOTAL_CENTS - $totalCents) {
                throw ValidationException::withMessages([
                    'items' => 'Le montant total de la facture dépasse la limite autorisée.',
                ]);
            }

            if ($quantity > PHP_INT_MAX - $totalQuantity) {
                throw ValidationException::withMessages([
                    'items' => 'La quantité totale dépasse la limite autorisée.',
                ]);
            }

            $preparedItems[] = [
                'product' => $product,
                'quantity' => $quantity,
                'unit_price' => Money::fromCents($unitCents),
                'line_total' => Money::fromCents($lineCents),
            ];
            $totalQuantity += $quantity;
            $totalCents += $lineCents;
        }

        return [$preparedItems, $totalQuantity, $totalCents];
    }

    private function persistNewInvoice(User $owner, array $header, array $items): Invoice
    {
        [$preparedItems, $totalQuantity, $totalCents] = $this->prepareItems($owner, $items);

        $invoice = $owner->invoices()->make($header);
        $invoice->forceFill([
            'total_quantity' => $totalQuantity,
            'subtotal' => Money::fromCents($totalCents),
            'total_amount' => Money::fromCents($totalCents),
        ]);
        $invoice->save();

        foreach ($preparedItems as $itemData) {
            $this->addItem($invoice, $itemData);
        }

        return $invoice->load('invoiceItems');
    }

    private function replaceValidatedItems(Invoice $invoice, User $owner, array $items): void
    {
        [$preparedItems, $totalQuantity, $totalCents] = $this->prepareItems($owner, $items);

        $invoice->invoiceItems()->delete();

        foreach ($preparedItems as $itemData) {
            $this->addItem($invoice, $itemData);
        }

        $invoice->forceFill([
            'total_quantity' => $totalQuantity,
            'subtotal' => Money::fromCents($totalCents),
            'total_amount' => Money::fromCents($totalCents),
        ]);
        $invoice->save();
    }

    private function nextInvoiceNumber(User $owner, string $invoiceDate): string
    {
        $year = substr($invoiceDate, 0, 4);
        $prefix = "FAC-$year-";
        $lastSequence = 0;

        foreach ($owner->invoices()
            ->where('invoice_number', 'like', "$prefix%")
            ->pluck('invoice_number') as $existingNumber) {
            if (preg_match('/\AFAC-'.preg_quote($year, '/').'-([0-9]{6})\z/', $existingNumber, $matches) === 1) {
                $lastSequence = max($lastSequence, (int) $matches[1]);
            }
        }

        if ($lastSequence >= 999999) {
            throw ValidationException::withMessages([
                'invoice_date' => 'Le nombre maximal de factures pour cette année est atteint.',
            ]);
        }

        return $prefix.str_pad((string) ($lastSequence + 1), 6, '0', STR_PAD_LEFT);
    }

    private function addItem(Invoice $invoice, array $itemData): void
    {
        /** @var Product $product */
        $product = $itemData['product'];

        $item = new InvoiceItem;
        $item->fill([
            'product_id' => $product->getKey(),
            'product_reference' => $product->reference,
            'product_name' => $product->name,
            'quantity' => $itemData['quantity'],
            'unit_price' => $itemData['unit_price'],
        ]);
        $item->setAttribute('line_total', $itemData['line_total']);

        $invoice->invoiceItems()->save($item);
    }
}
