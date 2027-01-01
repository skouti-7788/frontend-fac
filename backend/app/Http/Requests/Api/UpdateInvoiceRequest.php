<?php

namespace App\Http\Requests\Api;

use App\Services\InvoiceService;
use Illuminate\Foundation\Http\FormRequest;

class UpdateInvoiceRequest extends FormRequest
{
    public function authorize(): bool
    {
        app(InvoiceService::class)->find((int) $this->route('id'));

        return true;
    }

    public function rules(): array
    {
        return [
            'invoice_date' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'items' => ['sometimes', 'required', 'array', 'min:1'],
            'items.*' => ['required', 'array:product_id,quantity,unit_price'],
            'items.*.product_id' => ['required', 'integer', 'min:1'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:4294967295'],
            'items.*.unit_price' => [
                'sometimes',
                'required',
                'string',
                'regex:/\A\d{1,10}(?:\.\d{1,2})?\z/',
            ],
        ];
    }
}
