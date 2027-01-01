import {
  ApiError,
  type AuthenticatedApiRequest,
} from "./client";
import type { LaravelApiResource } from "./types";

export type ProductDto = {
  id: number;
  reference: string;
  name: string;
  wholesale_price: string;
  brand: string | null;
  category: string | null;
  barcode: string | null;
  created_at: string | null;
  updated_at: string | null;
};

export type ProductPayload = {
  reference: string;
  name: string;
  wholesale_price: string;
  brand?: string | null;
  category?: string | null;
  barcode?: string | null;
};

function unwrapResource<T>(
  response: LaravelApiResource<T> | undefined,
): T {
  if (
    typeof response !== "object" ||
    response === null ||
    !("data" in response)
  ) {
    throw new ApiError(500, "The API returned an invalid product response.");
  }

  return response.data;
}

function productPath(id: number): string {
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new RangeError("Product id must be a positive integer.");
  }

  return `/products/${id}`;
}

export function createProductService(request: AuthenticatedApiRequest) {
  return {
    async getProducts(): Promise<ProductDto[]> {
      const response = await request<LaravelApiResource<ProductDto[]>>(
        "/products",
      );

      return unwrapResource(response);
    },

    async getProduct(id: number): Promise<ProductDto> {
      const response = await request<LaravelApiResource<ProductDto>>(
        productPath(id),
      );

      return unwrapResource(response);
    },

    async getProductByBarcode(barcode: string): Promise<ProductDto> {
      const response = await request<LaravelApiResource<ProductDto>>(
        `/products/by-barcode/${encodeURIComponent(barcode)}`,
      );

      return unwrapResource(response);
    },

    async createProduct(payload: ProductPayload): Promise<ProductDto> {
      const response = await request<LaravelApiResource<ProductDto>>(
        "/products",
        {
          method: "POST",
          body: payload,
        },
      );

      return unwrapResource(response);
    },

    async updateProduct(
      id: number,
      payload: ProductPayload,
    ): Promise<ProductDto> {
      const response = await request<LaravelApiResource<ProductDto>>(
        productPath(id),
        {
          method: "PUT",
          body: payload,
        },
      );

      return unwrapResource(response);
    },

    async deleteProduct(id: number): Promise<void> {
      await request<void>(productPath(id), { method: "DELETE" });
    },
  };
}
