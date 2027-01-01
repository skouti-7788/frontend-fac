<?php

use App\Support\BarcodeDuplicatePreflight;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $duplicates = DB::table('products')
            ->select('user_id', 'barcode')
            ->selectRaw('COUNT(*) AS duplicate_count')
            ->whereNotNull('barcode')
            ->groupBy('user_id', 'barcode')
            ->havingRaw('COUNT(*) > 1')
            ->orderBy('user_id')
            ->orderBy('barcode')
            ->limit(20)
            ->get();

        BarcodeDuplicatePreflight::assertNoDuplicates($duplicates);

        Schema::table('products', function (Blueprint $table): void {
            $table->unique(
                ['user_id', 'barcode'],
                BarcodeDuplicatePreflight::CONSTRAINT_NAME,
            );
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->dropUnique(BarcodeDuplicatePreflight::CONSTRAINT_NAME);
        });
    }
};
