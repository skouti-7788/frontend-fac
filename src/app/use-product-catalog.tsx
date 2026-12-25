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
): string {
  if (error instanceof ApiNetworkError) {
    return "Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.";
  }

  if (error instanceof ApiError) {
    if (error.status === 401) {
      return "Votre session a expiré. Redirection en cours.";
    }
    if (error.status === 404) {
      return action === "load"
        ? "Le catalogue est introuvable."
        : "Ce produit n’existe plus dans le catalogue. Rechargez la liste.";
    }
    if (error.status === 422) {
      if (error.errors?.reference?.length) {
        return "Cette référence est déjà utilisée ou n’est pas valide.";
      }
      if (error.errors?.wholesale_price?.length) {
        return "Le prix de gros n’est pas valide.";
      }
      if (error.errors?.name?.length) {
        return "Le nom du produit n’est pas valide.";
      }
      return "Certaines informations du produit ne sont pas valides.";
    }
    if (error.status === 429) {
      return "Trop de demandes. Veuillez réessayer dans un instant.";
    }
  }

  if (action === "load") {
    return "Impossible de charger le catalogue. Réessayez.";
  }
  if (action === "delete") {
    return "Impossible de supprimer ce produit. Réessayez.";
  }
  return "Impossible d’enregistrer ce produit. Vérifiez les informations et réessayez.";
}

export function ProductCatalogProvider({ children }: { children: ReactNode }) {
  const { authenticatedRequest } = useAuth();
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
          setError(getProductErrorMessage(requestError, "load"));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productService, reload]);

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
      throw new ProductValidationError(
        "La référence doit contenir des lettres ou chiffres et peut inclure -, _, . ou /.",
      );
    }
    if (
      products.some(
        (product) =>
          product.id !== editingProductId &&
          normalizeReference(product.reference) === normalizeReference(reference),
      )
    ) {
      throw new ProductValidationError("Cette référence existe déjà dans le catalogue.");
    }
    if (!name) {
      throw new ProductValidationError("Renseignez le nom du produit.");
    }
    if (!/^\d+(?:\.\d{1,2})?$/.test(priceValue) || !Number.isFinite(price) || price < 0) {
      throw new ProductValidationError(
        "Saisissez un prix égal ou supérieur à 0, avec deux décimales maximum.",
      );
    }

    const payload: ProductPayload = {
      reference,
      name,
      wholesale_price: priceValue,
      brand: brand || null,
      category: category || null,
      barcode: barcode || null,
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
      setActionError(getProductErrorMessage(requestError, "delete"));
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
