<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\ProductController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class);

Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:register');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
Route::get('/user', [AuthController::class, 'user'])->middleware('auth:sanctum');
Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth:sanctum');

Route::middleware('auth:sanctum')->get('/products/by-barcode/{barcode}', [ProductController::class, 'findByBarcode']);

Route::middleware('auth:sanctum')->apiResource('products', ProductController::class)
    ->parameters(['products' => 'id']);

Route::middleware('auth:sanctum')->apiResource('invoices', InvoiceController::class)
    ->parameters(['invoices' => 'id']);
