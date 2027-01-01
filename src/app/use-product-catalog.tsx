"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, ApiNetworkError } from "@/lib/api/client";
import {
  createProductService,
  type ProductDto,
  type ProductPayload,
} from "@/lib/api/products";
import { useAuth } from "@/app/providers";
import {
  normalizeReference,
  type Product,
  type ProductDraft,
} from "@/lib/invoice";
import { useLanguage } from "@/lib/i18n";
import { isValidBarcode, normalizeBarcode as normalizeBarcodeValue } from "@/lib/barcode";

type ProductCatalogContextValue = {
  products: ProductDto[];
  loading: boolean;
  error: string;
  actionError: string;
  clearActionError: () => void;
  retry: () => void;
  saveProduct: (draft: ProductDraft, editingProductId: number | null) => Promise<ProductDto>;
  deleteProduct: (product: ProductDto) => Promise<void>;
};

const ProductCatalogContext = createContext<ProductCatalogContextValue | null>(null);

export class ProductValidationError extends Error {}

export function toInvoiceProduct(product: ProductDto): Product {
  const priceValue = product.wholesale_price;

  if (
    typeof priceValue !== "string" ||
    !/^\d+(?:\.\d{1,2})?$/.test(priceValue)
  ) {
    throw new Error("Le catalogue contient un prix de produit invalide.");
  }

  const wholesalePrice = Number(priceValue);
  if (!Number.isFinite(wholesalePrice) || wholesalePrice < 0) {
    throw new Error("Le catalogue contient un prix de produit invalide.");
  }

  return {
    reference: product.reference,
    name: product.name,
    brand: product.brand ?? "",
    category: product.category ?? "",
    wholesalePrice,
    ...(product.barcode ? { barcode: product.barcode } : {}),
  };
}

export function getProductErrorMessage(
  error: unknown,
  action: "load" | "save" | "delete",
  t: ReturnType<typeof useLanguage>["t"],
): string {
  if (error instanceof ApiNetworkError) {
    return t("product.networkError");
  }

  if (error instanceof ApiError) {
    if (error.status === 401) {
      return t("product.sessionExpired");
    }
    if (error.status === 404) {
      return action === "load"
        ? t("product.notFound")
        : t("product.deleted");
    }
    if (error.status === 422) {
      if (error.errors?.barcode?.length) {
        const barcodeMessage = error.errors.barcode.join(" ");
        return /EAN|UPC|valide|valid/i.test(barcodeMessage)
          ? t("product.barcodeFormat")
          : t("product.barcodeExists");
      }
      if (error.errors?.reference?.length) {
        return t("product.referenceInvalid");
      }
      if (error.errors?.wholesale_price?.length) {
        return t("product.priceInvalid");
      }
      if (error.errors?.name?.length) {
        return t("product.nameInvalid");
      }
      return t("product.invalidFields");
    }
    if (error.status === 429) {
      return t("product.tooMany");
    }
  }

  if (action === "load") {
    return t("product.loadFailed");
  }
  if (action === "delete") {
    return t("product.deleteFailed");
  }
  return t("product.saveFailed");
}

export function ProductCatalogProvider({ children }: { children: ReactNode }) {
  const { authenticatedRequest } = useAuth();
  const { t } = useLanguage();
  const productService = useMemo(
    () => createProductService(authenticatedRequest),
    [authenticatedRequest],
  );
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;

    productService.getProducts()
      .then((serverProducts) => {
        serverProducts.forEach(toInvoiceProduct);
        if (!cancelled) {
          setProducts(serverProducts);
          setError("");
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setError(getProductErrorMessage(requestError, "load", t));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productService, reload, t]);

  const retry = useCallback(() => {
    setLoading(true);
    setError("");
    setReload((current) => current + 1);
  }, []);

  const clearActionError = useCallback(() => {
    setActionError("");
  }, []);

  async function saveProduct(
    draft: ProductDraft,
    editingProductId: number | null,
  ): Promise<ProductDto> {
    const reference = draft.reference.trim();
    const name = draft.name.trim();
    const brand = draft.brand.trim();
    const category = draft.category.trim();
    const priceValue = draft.wholesalePrice.trim().replace(",", ".");
    const price = Number(priceValue);
    const barcode = draft.barcode.trim();

    if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(reference)) {
      throw new ProductValidationError(t("product.referenceFormat"));
    }
    if (
      products.some(
        (product) =>
          product.id !== editingProductId &&
          normalizeReference(product.reference) === normalizeReference(reference),
      )
    ) {
      throw new ProductValidationError(t("product.referenceExists"));
    }
    if (!name) {
      throw new ProductValidationError(t("product.nameRequired"));
    }
    if (!/^\d+(?:\.\d{1,2})?$/.test(priceValue) || !Number.isFinite(price) || price < 0) {
      throw new ProductValidationError(t("product.priceFormat"));
    }
    const normalizedBarcode = normalizeBarcodeValue(barcode);
    if (normalizedBarcode && !isValidBarcode(normalizedBarcode)) {
      throw new ProductValidationError(t("product.barcodeFormat"));
    }
    if (
      normalizedBarcode &&
      products.some(
        (product) =>
          product.id !== editingProductId &&
          normalizeBarcodeValue(product.barcode ?? "") === normalizedBarcode,
      )
    ) {
      throw new ProductValidationError(t("product.barcodeExists"));
    }

    const payload: ProductPayload = {
      reference,
      name,
      wholesale_price: priceValue,
      brand: brand || null,
      category: category || null,
      barcode: normalizedBarcode || null,
    };

    setActionError("");
    const savedProduct = editingProductId === null
      ? await productService.createProduct(payload)
      : await productService.updateProduct(editingProductId, payload);

    toInvoiceProduct(savedProduct);
    setProducts((currentProducts) => editingProductId === null
      ? [...currentProducts, savedProduct]
      : currentProducts.map((product) =>
          product.id === savedProduct.id ? savedProduct : product,
        ));

    return savedProduct;
  }

  async function deleteProduct(product: ProductDto): Promise<void> {
    setActionError("");

    try {
      await productService.deleteProduct(product.id);
      setProducts((currentProducts) =>
        currentProducts.filter((currentProduct) => currentProduct.id !== product.id),
      );
    } catch (requestError) {
      setActionError(getProductErrorMessage(requestError, "delete", t));
      throw requestError;
    }
  }

  return (
    <ProductCatalogContext.Provider
      value={{
        products,
        loading,
        error,
        actionError,
        clearActionError,
        retry,
        saveProduct,
        deleteProduct,
      }}
    >
      {children}
    </ProductCatalogContext.Provider>
  );
}

export function useProductCatalog(): ProductCatalogContextValue {
  const context = useContext(ProductCatalogContext);

  if (context === null) {
    throw new Error("useProductCatalog must be used inside ProductCatalogProvider.");
  }

  return context;
}
