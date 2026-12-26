"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  apiRequest,
  type AuthenticatedApiRequest,
  type ApiRequestOptions,
} from "@/lib/api/client";
import type {
  AuthenticationResponse,
  LaravelApiResource,
  SafeUser,
} from "@/lib/api/types";
import { LanguageProvider } from "@/lib/i18n";

const AUTH_TOKEN_STORAGE_KEY = "sanctum_bearer_token";

function readStoredToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeToken(token: string): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
  } catch {
    // Authentication remains available in memory if browser storage is unavailable.
  }
}

function removeStoredToken(): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    // Continue clearing in-memory authentication if browser storage is unavailable.
  }
}

type AuthContextValue = {
  login: (email: string, password: string) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
    password_confirmation: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
  authenticatedRequest: AuthenticatedApiRequest;
  user: SafeUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (context === null) {
    throw new Error("useAuth must be used inside the application Providers.");
  }

  return context;
}

export default function Providers({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const tokenRef = useRef<string | null>(null);
  const authSessionVersion = useRef(0);
  const currentAuthOperation = useRef(0);
  const pendingOperations = useRef(0);

  function beginOperation(): void {
    pendingOperations.current += 1;
    setIsLoading(true);
  }

  function endOperation(): void {
    pendingOperations.current = Math.max(0, pendingOperations.current - 1);
    setIsLoading(pendingOperations.current > 0);
  }

  function clearAuthentication(): void {
    tokenRef.current = null;
    authSessionVersion.current += 1;
    removeStoredToken();
    setUser(null);
    setIsAuthenticated(false);
  }

  function clearAuthenticationOnUnauthorized(
    error: unknown,
    operationId: number,
  ): void {
    if (
      operationId === currentAuthOperation.current &&
      error instanceof ApiError &&
      error.status === 401
    ) {
      clearAuthentication();
    }
  }

  function saveAuthentication(response: AuthenticationResponse | undefined): void {
    if (!response) {
      throw new Error("The authentication API returned an empty response.");
    }

    tokenRef.current = response.token;
    authSessionVersion.current += 1;
    storeToken(response.token);
    setUser(response.data);
    setIsAuthenticated(true);
  }

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const operationId = ++currentAuthOperation.current;
    let cancelled = false;
    pendingOperations.current += 1;

    async function restoreSession(): Promise<void> {
      const storedToken = readStoredToken();

      if (!storedToken) {
        if (!cancelled && operationId === currentAuthOperation.current) {
          clearAuthentication();
        }
        if (!cancelled) {
          endOperation();
        }
        return;
      }

      tokenRef.current = storedToken;

      try {
        const response = await apiRequest<LaravelApiResource<SafeUser>>(
          "/user",
          { token: storedToken },
        );

        if (
          !cancelled &&
          operationId === currentAuthOperation.current &&
          response
        ) {
          authSessionVersion.current += 1;
          setUser(response.data);
          setIsAuthenticated(true);
        }
      } catch {
        if (!cancelled && operationId === currentAuthOperation.current) {
          clearAuthentication();
        }
      } finally {
        if (!cancelled) {
          endOperation();
        }
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
      pendingOperations.current = Math.max(0, pendingOperations.current - 1);
    };
  }, []);

  const authenticatedRequest = useCallback(
    async <T,>(
      path: string,
      options: Omit<ApiRequestOptions, "token"> = {},
    ): Promise<T | undefined> => {
      const requestToken = tokenRef.current;
      const requestSessionVersion = authSessionVersion.current;

      if (!requestToken) {
        throw new ApiError(401, "Authentication is required or the token is invalid.");
      }

      try {
        return await apiRequest<T>(path, {
          ...options,
          token: requestToken,
        });
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.status === 401 &&
          tokenRef.current === requestToken &&
          authSessionVersion.current === requestSessionVersion
        ) {
          clearAuthentication();
        }

        throw error;
      }
    },
    [],
  );

  async function login(email: string, password: string): Promise<void> {
    const operationId = ++currentAuthOperation.current;
    beginOperation();

    try {
      const response = await apiRequest<AuthenticationResponse>("/login", {
        method: "POST",
        body: { email, password },
      });

      if (operationId === currentAuthOperation.current) {
        saveAuthentication(response);
      }
    } catch (error) {
      clearAuthenticationOnUnauthorized(error, operationId);
      throw error;
    } finally {
      endOperation();
    }
  }

  async function register(
    name: string,
    email: string,
    password: string,
    password_confirmation: string,
  ): Promise<void> {
    const operationId = ++currentAuthOperation.current;
    beginOperation();

    try {
      const response = await apiRequest<AuthenticationResponse>("/register", {
        method: "POST",
        body: { name, email, password, password_confirmation },
      });

      if (operationId === currentAuthOperation.current) {
        saveAuthentication(response);
      }
    } catch (error) {
      clearAuthenticationOnUnauthorized(error, operationId);
      throw error;
    } finally {
      endOperation();
    }
  }

  async function logout(): Promise<void> {
    const operationId = ++currentAuthOperation.current;
    const sessionToken = tokenRef.current;
    beginOperation();

    try {
      if (sessionToken) {
        await apiRequest<void>("/logout", {
          method: "POST",
          token: sessionToken,
        });
      }
    } finally {
      if (operationId === currentAuthOperation.current) {
        clearAuthentication();
      }

      endOperation();
    }
  }

  return (
    <LanguageProvider>
      <AuthContext.Provider
        value={{
          login,
          register,
          logout,
          authenticatedRequest,
          user,
          isAuthenticated,
          isLoading,
        }}
      >
        {children}
      </AuthContext.Provider>
    </LanguageProvider>
  );
}
