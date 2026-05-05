import { LLMProviderConfig } from "@/modules/configuration/LLMProviderConfig";

export function ConfigurationPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">LLM Providers</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Connect an LLM provider to power the agent.
        </p>
      </div>
      <LLMProviderConfig />
    </div>
  );
}
