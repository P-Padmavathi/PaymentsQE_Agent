import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import type { ProviderConfig } from "@/types";
import { api } from "@/lib/api";

interface ProvidersContextValue {
  providers: ProviderConfig[];
  isLoading: boolean;
  hasProvider: boolean;
  reload: () => Promise<void>;
  removeProvider: (id: string) => Promise<void>;
}

const ProvidersContext = createContext<ProvidersContextValue | null>(null);

export function ProvidersProvider({ children }: { children: ReactNode }) {
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const reload = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await api.get<ProviderConfig[]>("/providers");
      setProviders(data ?? []);
    } catch {
      setProviders([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const removeProvider = useCallback(
    async (id: string) => {
      await api.delete(`/providers/${id}`);
      await reload();
    },
    [reload],
  );

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <ProvidersContext.Provider
      value={{
        providers,
        isLoading,
        hasProvider: providers.some((p) => p.isActive),
        reload,
        removeProvider,
      }}
    >
      {children}
    </ProvidersContext.Provider>
  );
}

export function useProviders() {
  const ctx = useContext(ProvidersContext);
  if (!ctx) throw new Error("useProviders must be used inside ProvidersProvider");
  return ctx;
}
