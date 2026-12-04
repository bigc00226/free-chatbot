# Free AI Chatbot

A ChatGPT-style chatbot built with **Next.js 16** that talks to **free AI APIs only**.
It works right away with no key (Pollinations), and you can add free keys for faster providers in **Settings**.
In the chat box you can switch the API and the model at any time, even in the middle of a conversation.

- Streaming answers, Markdown and code blocks with copy buttons, and a collapsible "thinking" section for reasoning models
- Conversation history, regenerate or retry, and a stop button
- Settings: saved APIs and keys, a system prompt and temperature, plus backup, restore and reset
- **Database:** none to set up. Everything is saved in the browser's `localStorage` (see [Data storage](#data-storage))
- Ready for Vercel: no environment variables and no database service needed

## Free APIs included

| API type | Key needed? | Get a free key | Free tier (Dec 2026) |
| --- | --- | --- | --- |
| **Pollinations** | No | — | Works out of the box. Slow and rate-limited by IP (about 1 request every 15–20 s) |
| **Groq** | Yes | [console.groq.com/keys](https://console.groq.com/keys) | No card. Very fast. About 30 requests/min and 1,000/day per model |
| **Google Gemini** | Yes | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | No card. Limits are shown per project in AI Studio |
| **OpenRouter** | Yes | [openrouter.ai/keys](https://openrouter.ai/keys) | No card. Only `:free` models are listed. About 20 requests/min and 50/day |
| **Cloudflare Workers AI** | Token + account ID | [dash.cloudflare.com](https://dash.cloudflare.com/profile/api-tokens) | No card. 10,000 "neurons"/day |
| **Z.ai (GLM Flash)** | Yes | [z.ai](https://z.ai/manage-apikey/apikey-list) | The GLM "Flash" models are free |
| **NVIDIA NIM** | Yes | [build.nvidia.com](https://build.nvidia.com/settings/api-keys) | Free with the Developer Program. For prototyping only |
| **Custom** | Optional | — | Any OpenAI-compatible server, such as Ollama or LM Studio running on your own computer |

Free tiers change often. Mistral, Hugging Face, Cerebras and GitHub Models were left out because they ended their free API access in 2026.
Model lists are loaded live from each provider (press ↻ in the model picker to reload them), so new free models show up on their own.
You can also type any model ID into the model picker.

**Tip:** the quickest upgrade from the default is a free **Groq** key: open Settings, choose **Add API**, then **Groq**, paste the key, and click **Test & save**.

## Run it locally

Requires Node.js 20 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy to Vercel

1. Push this folder to a GitHub repository.
2. On [vercel.com/new](https://vercel.com/new), import the repository. Vercel detects Next.js automatically, so keep the default settings.
3. Click **Deploy**. No environment variables are needed.

Alternatively, run `npx vercel` from this folder.

Each visitor adds their own keys in Settings. Those keys stay in their browser.
Your deployment only relays requests to the provider and never stores keys.

## Data storage

The "database" is a single JSON document in the browser's `localStorage`, managed by [src/lib/db.ts](src/lib/db.ts).
It holds saved APIs and keys, conversations and settings.

- **Why:** this is the simplest database that also works on Vercel. Vercel's servers have no permanent disk, so a JSON or SQLite file on the server would be wiped.
- **What that means:** data belongs to one browser on one device. Clearing site data erases it. Use **Settings → Data → Download backup** to move it to another browser, and keep that file private because it contains your keys.
- `localStorage` holds about 5 MB, which is thousands of normal chats. Delete old chats if it fills up.

## How it works

```
Browser (React UI + localStorage)
   │  POST /api/chat   { provider, key, model, messages }
   ▼
Next.js route handler  ── streams ──►  provider's OpenAI-compatible /chat/completions
```

Every included provider speaks the OpenAI chat format, so a single server route handles all of them.
The route exists because most providers block direct calls from browsers (CORS).

```
src/
  app/
    page.tsx              the chat page
    api/chat/route.ts     streaming proxy to the selected provider
    api/models/route.ts   lists a provider's chat models (also used by "Test & save")
  components/             ChatApp, Sidebar, MessageList, ChatInput, ModelPicker, SettingsModal
  lib/
    providers.ts          the list of free API types: URLs, key links, default models
    db.ts                 localStorage database
    chat-client.ts        browser side: streaming parser and model fetching
    server/upstream.ts    server side: builds provider URLs and headers, and formats errors
```

### Adding another provider

If a provider has an OpenAI-compatible API, add an entry to `PROVIDERS` in [src/lib/providers.ts](src/lib/providers.ts) and its id to `ProviderId` in [src/lib/types.ts](src/lib/types.ts).
Until then, you can use it straight away through the **Custom (OpenAI-compatible)** type.

## Notes

- Local servers (Ollama at `http://localhost:11434/v1`, LM Studio at `http://localhost:1234/v1`) work only when you run the app on your own computer. For safety, the deployed app refuses private network addresses.
- The free tiers are shared and rate-limited. If you see a `429` error, wait a moment or switch to another API or model from the chat box.
