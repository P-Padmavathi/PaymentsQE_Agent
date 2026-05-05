import type { LLMProvider } from "@/types";

export const llmProviders: LLMProvider[] = [
  {
    id: "openai",
    name: "OpenAI",
    description: "GPT-4 and GPT-5 models via api.openai.com",
    logo: "https://static.vecteezy.com/system/resources/previews/022/841/109/non_2x/chatgpt-logo-transparent-background-free-png.png",
    models: ["gpt-5.4", "gpt-5.4-mini", "gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-3.5-turbo"],
  },
  {
    id: "gemini",
    name: "Google Gemini",
    description: "Google's multimodal AI model with powerful reasoning",
    logo: "https://www.gstatic.com/lamda/images/gemini_sparkle_v002_d4735304ff6292a690345.svg",
    models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
  },
  {
    id: "claude",
    name: "Anthropic Claude",
    description: "Constitutional AI for safe and helpful responses",
    logo: "https://cyclr.com/wp-content/uploads/2025/05/Claude-ai-logo.png",
    models: ["claude-sonnet-4-6", "claude-opus-4-6", "claude-haiku-4-5"],
  },
  {
    id: "llama",
    name: "Meta Llama",
    description: "Open-source large language model from Meta",
    logo: "https://brandlogos.net/wp-content/uploads/2025/08/meta_ai-logo_brandlogos.net_xjwry-512x504.png",
    models: ["llama-3.3-70b", "llama-3.1-8b"],
  },
  {
    id: "mistral",
    name: "Mistral AI",
    description: "Efficient and powerful open-weight models",
    logo: "https://raw.githubusercontent.com/lobehub/lobe-icons/refs/heads/master/packages/static-png/dark/mistral-color.png",
    models: ["mistral-large-latest", "mistral-medium-latest"],
  },
  {
    id: "cohere",
    name: "Cohere",
    description: "Enterprise-focused language AI platform",
    logo: "https://pbs.twimg.com/profile_images/1650250832909152260/760DZ0cv_400x400.png",
    models: ["command-r-plus", "command-r"],
  },
  {
    id: "azure-foundry",
    name: "Azure AI Foundry",
    description: "Unified access to all models in your Azure AI Foundry resource",
    logo: "https://azure.microsoft.com/svghandler/ai-services/?width=96",
    models: [
      "gpt-5.4", "gpt-5.4-mini", "gpt-4o", "gpt-4o-mini", "gpt-4-turbo",
      "claude-opus-4-6", "claude-sonnet-4-6", "claude-haiku-4-5",
      "Llama-3.3-70B-Instruct", "Llama-3.1-70B-Instruct",
      "Mistral-Large-2", "codestral-latest",
      "grok-4.2", "deepseek-r1",
    ],
  },
];
