# @hk01/pi-ai-extra-toapis

Server-only extension to `@earendil-works/pi-ai`: ToAPIs chat (Codex, Claude and Gemini, a chat provider with a live model list) and image generation. Image models: Gemini Nano Banana 2.1 (`gemini-nano-banana-2.1`), Gemini Nano Banana 3 (`gemini-nano-banana-3`), GPT Image 2 (`gpt-image-2`), GPT Image 2.5 (`gpt-image-2.5-flare`, `gpt-image-2.5-sunburst`), GPT Image 2.6 (`gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`), Seedream 5.0 Pro (`doubao-seedream-5-0-pro`) and Seedream 5.5 (`doubao-seedream-5-5`). The default host is `https://api.toapis.com` (mainland China: `https://api.toapis.cn`). Result images are downloaded from the host ToAPIs returns; set `resultBaseUrl` to download them from another host instead (mainland China: `https://files.toapis.cn`).

- Main entry (CommonJS and ESM): `generateToapisImage()`, `getToapisTask()`, `TOAPIS_IMAGE_MODELS`, `PiAiExtraError` / `isPiAiExtraError`.
- `/pi-ai` subpath (ESM only, needs `@earendil-works/pi-ai@1.6.0`): `createToapisProvider()`, one chat provider (a pi-ai `Provider` with the chat kit's `chatKit` traits and a live model list) serving the chat models and `TOAPIS_IMAGE_MODELS` (image settings in `imageSettings`).

Chat: Codex on OpenAI Responses (`https://api.toapis.com/v1`), Claude on Anthropic Messages (`https://api.toapis.com`) and Gemini (`gemini-3.8-flash-official`, `gemini-4-argon-official`, `gemini-4-carbon-official`, `gemini-4-hydrogen-official`) on OpenAI Chat Completions (`https://api.toapis.com/v1`), each with ToAPIs' published `rate` (USD per 1M tokens). Gemini is offered as ToAPIs' `-official` ids only ([ADR 0011](https://github.com/kpkonghk01/pi-ai-extra/blob/main/docs/adr/0011-toapis-gemini-official-chat-completions.md)). Usage: `billing` (status, decimal-string credits/cost) and token `usage`; billing can be `pending` at completion, so re-read with `getToapisTask` and record one value per task id. `clientBusinessId` is sent as `client_business_id`.

```ts
import { generateToapisImage } from "@hk01/pi-ai-extra-toapis";

const result = await generateToapisImage({
  apiKey: process.env.TOAPIS_API_KEY!, // server-side secret, passed explicitly
  model: "gpt-image-2.5-flare",
  prompt: "An Open Graph cover for a technology story",
  aspectRatio: "16:9",
  resolution: "2K",
  clientBusinessId: "open-graph-single:req-123",
});
const { dataUrl } = result.images[0]!;
```

API keys are always explicit arguments; the package never reads a key or setting of its own from environment variables (the SDKs underneath read a few; the [root README](https://github.com/kpkonghk01/pi-ai-extra#chat-providers-and-createchatkit) lists them, and says which the chat kit suppresses; used without the chat kit, none is suppressed) and must not be imported into browser code. There is no provider, model or storage fallback, and reference images over a model's limit are rejected, never dropped.

Install the pinned GitHub Release asset (`toapis-vX.Y.Z`). The full guide covers options, errors, usage/billing, pi-ai integration and Google AI Studio setup: https://github.com/kpkonghk01/pi-ai-extra#readme
