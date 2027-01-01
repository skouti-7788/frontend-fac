<?php

namespace App\Http\Requests\Api;

use App\Services\ProductService;
use App\Support\Barcode;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class UpdateProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        app(ProductService::class)->find((int) $this->route('id'));

        return true;
    }

    protected function prepareForValidation(): void
    {
        $reference = $this->input('reference');
        $barcode = $this->input('barcode');

        if (is_string($reference)) {
            $this->merge(['reference' => Str::upper(trim($reference))]);
        }

        if (is_string($barcode)) {
            $this->merge(['barcode' => Barcode::normalize($barcode)]);
        }
    }

    public function rules(): array
    {
        return [
            'reference' => [
                'sometimes',
                'required',
                'string',
                'max:64',
                Rule::unique('products', 'reference')
                    ->where('user_id', $this->user()->getAuthIdentifier())
                    ->ignore($this->route('id')),
            ],
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'wholesale_price' => [
                'sometimes',
                'required',
                'string',
                Rule::regex('/\A\d{1,10}(?:\.\d{1,2})?\z/'),
            ],
            'brand' => ['sometimes', 'nullable', 'string', 'max:255'],
            'category' => ['sometimes', 'nullable', 'string', 'max:255'],
            'barcode' => [
                'sometimes',
                'nullable',
                'string',
                'max:128',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if ($value !== null && $value !== '' && ! Barcode::isValid($value)) {
                        $fail('Le code-barres doit être un EAN-13, EAN-8, UPC-A ou UPC-E valide.');
                    }
                },
                Rule::unique('products', 'barcode')
                    ->where('user_id', $this->user()->getAuthIdentifier())
                    ->ignore($this->route('id')),
            ],
        ];
    }
}
