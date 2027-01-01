<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\Api\StoreProductRequest;
use App\Http\Requests\Api\UpdateProductRequest;
use App\Http\Resources\Api\ProductResource;
use App\Services\ProductService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class ProductController
{
    public function index(ProductService $products): AnonymousResourceCollection
    {
        return ProductResource::collection($products->all());
    }

    public function store(StoreProductRequest $request, ProductService $products): JsonResponse
    {
        return (new ProductResource($products->create($request->validated())))
            ->response()
            ->setStatusCode(201);
    }

    public function show(int $id, ProductService $products): ProductResource
    {
        return new ProductResource($products->find($id));
    }

    public function findByBarcode(string $barcode, ProductService $products): ProductResource
    {
        return new ProductResource($products->findByBarcode($barcode));
    }

    public function update(UpdateProductRequest $request, int $id, ProductService $products): ProductResource
    {
        return new ProductResource($products->update($id, $request->validated()));
    }

    public function destroy(int $id, ProductService $products): Response
    {
        $products->delete($id);

        return response()->noContent();
    }
}
