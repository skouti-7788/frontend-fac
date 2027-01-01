<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('invoice_number', 40);
            $table->date('invoice_date');
            $table->unsignedBigInteger('total_quantity');
            $table->decimal('subtotal', 14, 2);
            $table->decimal('total_amount', 14, 2);
            $table->unique(['user_id', 'invoice_number']);
            $table->index(['user_id', 'invoice_date']);
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('invoices');
    }
};
