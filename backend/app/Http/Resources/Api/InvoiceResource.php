<?php

namespace App\Http\Resources\Api;

use App\Models\InvoiceItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InvoiceResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'invoice_number' => $this->invoice_number,
            'invoice_date' => $this->invoice_date->toDateString(),
            'total_quantity' => $this->total_quantity,
            'subtotal' => $this->subtotal,
            'total_amount' => $this->total_amount,
            'items' => $this->invoiceItems->map(fn (InvoiceItem $item): array => [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'product_reference' => $item->product_reference,
                'product_name' => $item->product_name,
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
                'line_total' => $item->line_total,
            ])->values(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
