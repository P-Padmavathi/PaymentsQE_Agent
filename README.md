# Agent Quick Start

A ready-to-run skeleton for building LLM-powered agents. It ships with a working UI (provider configuration, agent input, output, and a run history report) and a FastAPI backend wired to real LLM providers. Clone it, point an AI coding tool at it, and describe the agent you want — the boilerplate is already done.

---

## What's included

| Feature | Details |
|---|---|
| LLM provider config | Connect OpenAI, Claude, Gemini, Mistral, Cohere, Meta Llama, or Azure AI Foundry from the UI |
| Agent input screen | Prompt field, optional run label, animated progress while the LLM is thinking |
| Output screen | Success / failure result with execution time |
| Reports menu | Browse every past run; click one to see its prompt, output, and metadata |
| JSON database | All runs and provider configs are persisted to `backend/db/db.json` — no external DB needed |
| Encrypted API keys | Provider keys are stored with Fernet symmetric encryption |
| Auto-reload dev setup | One command starts both servers with hot-reload |

---

## Tech stack

**Backend** — Python 3.11+, FastAPI, Uvicorn, Pydantic v2, httpx, cryptography

**Frontend** — React 18, TypeScript, Vite, Tailwind CSS v4, React Router v6, Lucide icons

---

## Quick start

### Prerequisites

- Python 3.11+
- Node.js 18+
- API key for at least one supported LLM provider

### 1. Install

```bash
./install.sh
```

This creates the Python virtual environment, installs all dependencies, and copies `.env.example` → `backend/.env`.

### 2. (Optional) Set an encryption key

Open `backend/.env` and set a `SECRET_KEY` for encrypting stored API keys:

```bash
# Generate a key:
python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Paste the output into `backend/.env`:

```
SECRET_KEY=your-generated-key-here
```

If left blank a local-dev fallback key is used — fine for local testing, **not safe for any shared environment**.

### 3. Start

```bash
./dev.sh
```

| Service | URL |
|---|---|
| Frontend | http://localhost:5180 |
| Backend API | http://localhost:8020 |
| Swagger docs | http://localhost:8020/docs |

### 4. Connect a provider

Open the app → **Configuration** → click **Connect** on any provider card → enter your API key and pick a model → **Connect**.

### 5. Run the agent

Go to **Agent** → type a prompt → **Execute Agent**. Try `ping` — the default agent replies with `pong`.

### Stop

```bash
./kill.sh
```

---

## Project structure

```
agent-quick-start/
├── install.sh              # One-time setup
├── dev.sh                  # Start both servers
├── kill.sh                 # Stop both servers
│
├── backend/
│   ├── main.py             # FastAPI app entry point
│   ├── requirements.txt
│   ├── .env.example        # Copy → .env, set SECRET_KEY
│   ├── db/
│   │   └── db.json         # Flat-file database (auto-created)
│   └── app/
│       ├── api/routes/
│       │   ├── runs.py         # POST/GET /api/runs
│       │   └── providers.py    # CRUD /api/providers
│       ├── services/
│       │   ├── run_service.py  # ← YOUR AGENT LOGIC LIVES HERE
│       │   └── llm_service.py  # LLM abstraction (all providers)
│       ├── repositories/
│       │   ├── json_db.py          # Thread-safe JSON read/write
│       │   ├── run_repository.py
│       │   └── provider_repository.py
│       ├── models/         # Pydantic domain models
│       └── schemas/        # Request / response schemas
│
└── frontend/
    └── src/
        ├── modules/
        │   ├── agent/          # AgentRunForm — input + progress + result
        │   ├── configuration/  # LLMProviderConfig — provider cards + dialog
        │   └── reports/        # ReportList + ReportDetail
        ├── data/
        │   └── llm-providers.ts    # Provider catalog (models list)
        ├── pages/              # AgentPage, ConfigurationPage, ReportsPage
        └── types/index.ts      # Shared TypeScript types
```

---

## How to extend this into your own agent

### 1. Change the agent logic (backend)

Open `backend/app/services/run_service.py`. The two things to change are the system prompt and, if you need tool use or multi-step logic, the `_run_sync` function.

```python
_SYSTEM_PROMPT = (
    "You are a helpful assistant. "
    "When the user says 'ping', respond with exactly 'pong'. "
    "For any other input, respond concisely and helpfully."
)
```

Replace `_SYSTEM_PROMPT` with your agent's instructions. For more complex behaviour — tool calls, retrieval, multi-turn loops — add that logic inside `_run_sync`.

### 2. Change what the agent accepts as input

The run input currently has a `prompt` string and an optional `label`. To add extra fields:

1. Update `backend/app/models/run.py` → `RunInput`
2. Update `backend/app/schemas/run_schemas.py` → `CreateRunRequest`
3. Update `frontend/src/types/index.ts` → `AgentRun`
4. Update `frontend/src/modules/agent/AgentRunForm.tsx` to collect the new fields

### 3. Change what the agent outputs

`run.output` is a plain string. To store structured data, change the `output` field type in `Run` (model), update `RunResponse` (schema), and update `ReportDetail.tsx` to render it.

### 4. Add or remove LLM providers

Edit `frontend/src/data/llm-providers.ts` to change the provider list, model names, or logos shown on the Configuration page. The backend `llm_service.py` handles the actual API calls — add a new `_yourprovider_chat` function there and wire it into `chat_completion`.

### 5. Add new pages or API routes

- New API route: create a file in `backend/app/api/routes/` and register it in `backend/main.py`
- New frontend page: add a component under `frontend/src/pages/` and a route in `frontend/src/app.tsx`

---

## API reference

All endpoints are prefixed `/api`. Interactive docs at `http://localhost:8020/docs`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/providers` | List provider configs |
| `POST` | `/api/providers` | Create provider config |
| `PATCH` | `/api/providers/{id}` | Update provider config |
| `DELETE` | `/api/providers/{id}` | Remove provider config |
| `POST` | `/api/providers/{id}/validate` | Test provider connectivity |
| `POST` | `/api/runs` | Create and queue a run |
| `GET` | `/api/runs` | List runs (newest first, default limit 50) |
| `GET` | `/api/runs/{id}` | Get run by ID |
| `GET` | `/api/runs/{id}/status` | Poll run status only |

**Create run request body:**

```json
{
  "prompt": "What is the capital of France?",
  "label": "geography test"
}
```

**Run status values:** `queued` → `running` → `completed` | `failed`

---

## Environment variables

`backend/.env`

| Variable | Default | Description |
|---|---|---|
| `SECRET_KEY` | *(fallback dev key)* | Fernet key for encrypting stored API keys |
| `LOG_LEVEL` | `INFO` | Log verbosity: `DEBUG`, `INFO`, `WARNING`, `ERROR` |

---

## Supported LLM providers

| Provider | ID | Notes |
|---|---|---|
| OpenAI | `openai` | Requires `OPENAI_API_KEY` |
| Anthropic Claude | `claude` | Requires Anthropic API key |
| Google Gemini | `gemini` | Requires Google AI Studio key |
| Meta Llama | `llama` | Use with a compatible OpenAI-format endpoint |
| Mistral AI | `mistral` | Requires Mistral API key |
| Cohere | `cohere` | Requires Cohere API key |
| Azure AI Foundry | `azure-foundry` | Requires endpoint URL + API key; supports GPT, Claude, Llama, Mistral, DeepSeek |

---

## Prompt for AI coding tools

When handing this repo to Claude Code, GitHub Copilot, or another AI coding assistant, use a prompt like:

```
This is an agent-quick-start skeleton. The backend is FastAPI (Python) and the 
frontend is React + TypeScript + Vite. The agent logic lives in 
backend/app/services/run_service.py — specifically _SYSTEM_PROMPT and _run_sync.
The UI input form is frontend/src/modules/agent/AgentRunForm.tsx.

I want you to build an agent that [describe your use case here].

The agent should accept [describe inputs] and produce [describe output].
Use the existing LLM provider abstraction in llm_service.py — do not add new HTTP 
client code. Persist any extra data in db.json via the existing JsonDB class.
```

---

## License

MIT
