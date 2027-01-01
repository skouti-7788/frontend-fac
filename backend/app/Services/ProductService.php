<?php

namespace App\Services;

use App\Models\Product;
use App\Models\User;
use App\Support\Barcode;
use App\Support\Money;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\Database\QueryException;
use PDOException;

class ProductService
{
    public function all(): Collection
    {
        return $this->authenticatedUser()->products()->orderBy('id')->get();
    }

    public function find(int $productId): Product
    {
        return $this->authenticatedUser()->products()->findOrFail($productId);
    }

    public function create(array $attributes): Product
    {
        $owner = $this->authenticatedUser();
        $attributes = $this->normalize($attributes);
        $validated = $this->validate($owner, $attributes);

        try {
            return $owner->products()->create($validated);
        } catch (QueryException $exception) {
            $this->throwBarcodeConstraintValidation($exception);
            throw $exception;
        }
    }

    public function update(int $productId, array $attributes): Product
    {
        $owner = $this->authenticatedUser();
        $product = $owner->products()->findOrFail($productId);
        $attributes = $this->normalize(array_merge(
            $product->only(['reference', 'name', 'wholesale_price', 'brand', 'category', 'barcode']),
            $attributes,
        ));

        $product->fill($this->validate($owner, $attributes, $product));
        try {
            $product->save();
        } catch (QueryException $exception) {
            $this->throwBarcodeConstraintValidation($exception);
            throw $exception;
        }

        return $product;
    }

    public function delete(int $productId): void
    {
        $this->authenticatedUser()->products()->findOrFail($productId)->delete();
    }

    public function findByReference(string $reference): ?Product
    {
        return $this->authenticatedUser()->products()
            ->where('reference', $this->normalizeReference($reference))
            ->first();
    }

    public function findByBarcode(string $barcode): Product
    {
        $barcode = Barcode::normalize($barcode);

        if (! is_string($barcode) || ! Barcode::isValid($barcode)) {
            throw ValidationException::withMessages([
                'barcode' => 'Le code-barres n’est pas valide.',
            ]);
        }

        return $this->authenticatedUser()->products()
            ->where('barcode', $barcode)
            ->firstOrFail();
    }

    private function authenticatedUser(): User
    {
        $user = Auth::user();

        if (! $user instanceof User) {
            throw new AuthenticationException;
        }

        return $user;
    }

    private function validate(User $owner, array $attributes, ?Product $product = null): array
    {
        $uniqueReference = Rule::unique('products', 'reference')
            ->where('user_id', $owner->getKey());

        if ($product !== null) {
            $uniqueReference->ignore($product->getKey());
        }

        $uniqueBarcode = Rule::unique('products', 'barcode')
            ->where('user_id', $owner->getKey());

        if ($product !== null) {
            $uniqueBarcode->ignore($product->getKey());
        }

        return Validator::make($attributes, [
            'reference' => ['required', 'string', 'max:64', $uniqueReference],
            'name' => ['required', 'string', 'max:255'],
            'wholesale_price' => ['required', 'string'],
            'brand' => ['nullable', 'string', 'max:255'],
            'category' => ['nullable', 'string', 'max:255'],
            'barcode' => [
                'nullable',
                'string',
                'max:128',
                function (string $attribute, mixed $value, \Closure $fail) use ($uniqueBarcode): void {
                    if ($value === null || $value === '') {
                        return;
                    }

                    if (! Barcode::isValid($value)) {
                        $fail('Le code-barres doit être un EAN-13, EAN-8, UPC-A ou UPC-E valide.');
                    }
                },
                $uniqueBarcode,
            ],
        ])->validate();
    }

    private function throwBarcodeConstraintValidation(QueryException $exception): void
    {
        if (self::isBarcodeUniqueViolation($exception)) {
            throw ValidationException::withMessages([
                'barcode' => 'Ce code-barres est déjà utilisé dans votre catalogue.',
            ]);
        }
    }

    public static function isBarcodeUniqueViolation(QueryException $exception): bool
    {
        $constraintName = 'products_user_id_barcode_unique';
        $message = (string) $exception->getMessage();
        $previous = $exception->getPrevious();
        $errorInfo = is_array($exception->errorInfo ?? null)
            ? $exception->errorInfo
            : [];
        $sqlState = strtoupper((string) ($errorInfo[0] ?? ''));

        if (str_contains($message, $constraintName)) {
            if ($previous instanceof PDOException) {
                return in_array($sqlState, ['23000', '23505', '2601', '2627'], true);
            }

            return true;
        }

        if ($sqlState === '23505') {
            return str_contains($message, $constraintName);
        }

        if ($sqlState === '23000') {
            return str_contains(
                strtolower($message),
                'unique constraint failed: products.user_id, products.barcode',
            );
        }

        return false;
    }

    private function normalize(array $attributes): array
    {
        if (array_key_exists('reference', $attributes) && is_string($attributes['reference'])) {
            $attributes['reference'] = $this->normalizeReference($attributes['reference']);
        }

        if (array_key_exists('wholesale_price', $attributes)) {
            $attributes['wholesale_price'] = Money::fromCents(
                Money::toUnitCents($attributes['wholesale_price'], 'wholesale_price'),
            );
        }

        if (array_key_exists('barcode', $attributes)) {
            $attributes['barcode'] = Barcode::normalize($attributes['barcode']);
        }

        return $attributes;
    }

    private function normalizeReference(string $reference): string
    {
        return Str::upper(trim($reference));
    }
}
