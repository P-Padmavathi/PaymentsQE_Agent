import { useLocation } from "react-router-dom";
import { Activity } from "lucide-react";
import { useProviders } from "@/context/ProvidersContext";
import { Badge } from "@/components/ui/badge";

const pageTitles: Record<string, { title: string; description: string }> = {
  "/configuration": {
    title: "Configuration",
    description: "Connect your LLM provider to enable agent features",
  },
  "/agent": {
    title: "",
    description: "",
  },
  "/reports": {
    title: "Reports",
    description: "View past agent runs and their outputs",
  },
};

export function TopNav() {
  const { pathname } = useLocation();
  const { providers, isLoading } = useProviders();
  const page = pageTitles[pathname] ?? { title: "Sample Agent", description: "" };
  const activeProvider = providers.find((p) => p.isActive);

  return (
    <header className="h-14 shrink-0 border-b border-border bg-white flex items-center px-6 gap-4">
      <div className="flex-1 min-w-0">
        <h1 className="text-base font-semibold text-foreground">{page.title}</h1>
        {page.description && (
          <p className="text-xs text-muted-foreground truncate">{page.description}</p>
        )}
      </div>

      <div className="flex items-center gap-2">
        {!isLoading && activeProvider ? (
          <Badge variant="success" className="gap-1.5">
            <Activity className="w-3 h-3" />
            {activeProvider.label}
          </Badge>
        ) : !isLoading ? (
          <Badge variant="outline" className="text-muted-foreground">
            No provider configured
          </Badge>
        ) : null}
      </div>
    </header>
  );
}
