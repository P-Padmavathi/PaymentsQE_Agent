import { useState } from "react";
import {
  CheckCircle2,
  Plus,
  Trash2,
  Edit2,
  Key,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { llmProviders } from "@/data/llm-providers";
import type { LLMProvider, ProviderConfig, CreateProviderPayload } from "@/types";
import { useProviders } from "@/context/ProvidersContext";
import { createProvider, updateProvider, validateProvider } from "./configuration.service";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { maskKey } from "@/lib/utils";

function getConnectedConfig(
  provider: LLMProvider,
  configs: ProviderConfig[],
): ProviderConfig | undefined {
  return configs.find((c) => c.provider === provider.id && c.isActive);
}

export function LLMProviderConfig() {
  const { providers, isLoading, reload, removeProvider } = useProviders();

  const [dialogProvider, setDialogProvider] = useState<LLMProvider | null>(null);
  const [editingConfig, setEditingConfig] = useState<ProviderConfig | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [selectedModel, setSelectedModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState("");
  const [validateMsg, setValidateMsg] = useState("");

  function openConnect(provider: LLMProvider) {
    setDialogProvider(provider);
    setEditingConfig(null);
    setApiKey("");
    setShowKey(false);
    setSelectedModel(provider.models[0] ?? "");
    setBaseUrl("");
    setLabel(provider.name);
    setError("");
    setValidateMsg("");
  }

  function openReconfigure(provider: LLMProvider, config: ProviderConfig) {
    setDialogProvider(provider);
    setEditingConfig(config);
    setApiKey("");
    setShowKey(false);
    setSelectedModel(config.model);
    setBaseUrl(config.baseUrl ?? "");
    setLabel(config.label);
    setError("");
    setValidateMsg("");
  }

  function closeDialog() {
    setDialogProvider(null);
    setEditingConfig(null);
    setError("");
    setValidateMsg("");
  }

  async function handleSave() {
    if (!dialogProvider) return;
    if (!apiKey && !editingConfig) {
      setError("API key is required.");
      return;
    }
    if (dialogProvider.id === "azure-foundry" && !baseUrl) {
      setError("Azure endpoint URL is required.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload: CreateProviderPayload = {
        provider: dialogProvider.id,
        label,
        model: selectedModel,
        baseUrl: dialogProvider.id === "azure-foundry" ? baseUrl : null,
        apiKey: apiKey || "unchanged",
      };

      if (editingConfig) {
        await updateProvider(editingConfig.id, payload);
      } else {
        await createProvider(payload);
      }
      await reload();
      closeDialog();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save provider.");
    } finally {
      setSaving(false);
    }
  }

  async function handleValidate() {
    if (!editingConfig) return;
    setValidating(true);
    setValidateMsg("");
    try {
      const result = await validateProvider(editingConfig.id);
      setValidateMsg(result.ok ? "✓ Connection successful" : result.message);
    } catch (err: unknown) {
      setValidateMsg(err instanceof Error ? err.message : "Validation failed.");
    } finally {
      setValidating(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner className="w-6 h-6 text-primary" />
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {llmProviders.map((provider) => {
          const config = getConnectedConfig(provider, providers);
          const connected = !!config;

          return (
            <Card key={provider.id} className={connected ? "ring-2 ring-primary/20" : ""}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <img
                      src={provider.logo}
                      alt={provider.name}
                      className="w-8 h-8 object-contain rounded"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                    <div>
                      <CardTitle>{provider.name}</CardTitle>
                    </div>
                  </div>
                  {connected && (
                    <Badge variant="success" className="shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      Connected
                    </Badge>
                  )}
                </div>
                <CardDescription className="mt-2">
                  {provider.description}
                </CardDescription>
              </CardHeader>

              <CardContent>
                {connected ? (
                  <div className="space-y-3">
                    <div className="text-xs text-muted-foreground bg-muted rounded-md p-2.5 space-y-1">
                      <div className="flex justify-between">
                        <span>Model</span>
                        <span className="font-medium text-foreground">{config.model}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>API Key</span>
                        <span className="font-mono">{config.apiKeyMasked}</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => openReconfigure(provider, config)}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Reconfigure
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="text-destructive hover:bg-red-50 border-destructive/30"
                        onClick={() => removeProvider(config.id)}
                        title="Disconnect"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => openConnect(provider)}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Connect
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Connect / Reconfigure dialog */}
      {dialogProvider && (
        <Dialog
          open
          onClose={closeDialog}
          title={editingConfig ? `Reconfigure ${dialogProvider.name}` : `Connect ${dialogProvider.name}`}
          description={`Enter your ${dialogProvider.name} credentials to enable agent features.`}
          className="max-w-lg"
        >
          <div className="space-y-4">
            {/* Label */}
            <div className="space-y-1.5">
              <Label htmlFor="provider-label">Label</Label>
              <Input
                id="provider-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={dialogProvider.name}
              />
            </div>

            {/* Azure endpoint */}
            {dialogProvider.id === "azure-foundry" && (
              <div className="space-y-1.5">
                <Label htmlFor="azure-endpoint">Azure Endpoint URL</Label>
                <Input
                  id="azure-endpoint"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://your-resource.openai.azure.com/openai/v1/"
                />
              </div>
            )}

            {/* API Key */}
            <div className="space-y-1.5">
              <Label htmlFor="api-key">
                API Key
                {editingConfig && (
                  <span className="text-muted-foreground font-normal ml-1">
                    (leave blank to keep current)
                  </span>
                )}
              </Label>
              <div className="relative">
                <Input
                  id="api-key"
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={
                    editingConfig
                      ? maskKey(editingConfig.apiKeyMasked)
                      : "Enter your API key"
                  }
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Model */}
            <div className="space-y-1.5">
              <Label htmlFor="model">Default Model</Label>
              <Select
                id="model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
              >
                {dialogProvider.models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </div>

            {/* Validate result */}
            {validateMsg && (
              <p
                className={`text-sm ${validateMsg.startsWith("✓") ? "text-success" : "text-destructive"}`}
              >
                {validateMsg}
              </p>
            )}

            {/* Error */}
            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive bg-red-50 rounded-md px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2 pt-1">
              {editingConfig && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleValidate}
                  disabled={validating}
                >
                  {validating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Key className="w-3.5 h-3.5" />
                  )}
                  Test Connection
                </Button>
              )}
              <div className="flex-1" />
              <Button variant="outline" size="sm" onClick={closeDialog}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleSave} disabled={saving}>
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingConfig ? "Save Changes" : "Connect"}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
