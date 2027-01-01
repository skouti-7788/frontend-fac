<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\Api\IndexInvoicesRequest;
use App\Http\Requests\Api\StoreInvoiceRequest;
use App\Http\Requests\Api\UpdateInvoiceRequest;
use App\Http\Resources\Api\InvoiceResource;
use App\Services\InvoiceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class InvoiceController
{
    public function index(IndexInvoicesRequest $request, InvoiceService $invoices): AnonymousResourceCollection
    {
        $filters = $request->validated();

        return InvoiceResource::collection($invoices->all(
            $filters['per_page'] ?? 20,
            $filters['page'] ?? 1,
        ));
    }

    public function store(StoreInvoiceRequest $request, InvoiceService $invoices): JsonResponse
    {
        return (new InvoiceResource($invoices->create($request->validated())))
            ->response()
            ->setStatusCode(201);
    }

    public function show(int $id, InvoiceService $invoices): InvoiceResource
    {
        return new InvoiceResource($invoices->find($id));
    }

    public function update(UpdateInvoiceRequest $request, int $id, InvoiceService $invoices): InvoiceResource
    {
        return new InvoiceResource($invoices->updateWithItems($id, $request->validated()));
    }

    public function destroy(int $id, InvoiceService $invoices): Response
    {
        $invoices->delete($id);

        return response()->noContent();
    }
}
