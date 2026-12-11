// The values the README snippets use without defining them: an app's own keys, inputs, data and
// helpers. Each has the type an app would give it, so a snippet that misuses one fails the check.
import type { Api, Context, createModels, Message, Model } from "@earendil-works/pi-ai";
import type { ChatDocument, ChatKit } from "@hk01/pi-ai-extra-chat-kit";
import type { ImageRouteResponse } from "@hk01/pi-ai-extra-image-kit/server";

/** The parts of an Express request the snippets read. */
interface ExpressRequest {
  query: Record<string, unknown>;
  body: { modelId: string };
}

/** The parts of an Express response the snippets use. */
interface ExpressResponse extends ImageRouteResponse {
  status(code: number): ExpressResponse;
  json(body: unknown): ExpressResponse;
}

type ExpressHandler = (req: ExpressRequest, res: ExpressResponse) => unknown;

declare global {
  // Server-side secrets, passed explicitly.
  const apiKey: string;
  const kieApiKey: string;
  const kieKey: string;
  const toapisKey: string;
  const geminiKey: string;
  const openRouterKey: string;
  const agentPlatformKey: string;

  // Image inputs and tasks.
  const templateDataUrl: string;
  const photoDataUrl: string;
  const sourceDataUrl: string;
  const mimeType: string;
  const data: string;
  const prompt: string;
  const taskId: string;
  const kieTaskId: string;

  // An Express server and the browser code that calls it.
  const app: { get(path: string, handler: ExpressHandler): void; post(path: string, handler: ExpressHandler): void };
  const res: ExpressResponse;
  const body: Record<string, unknown>;
  const abortController: AbortController;
  const signal: AbortSignal;
  const modelId: string;
  function setModelId(id: string): void;

  // pi-ai and the chat kit.
  const models: ReturnType<typeof createModels>;
  const model: Model<Api>;
  const context: Context;
  const chat: ChatKit;
  const systemPrompt: string;
  const messages: Message[];
  const history: Message[];
  const documents: ChatDocument[];
  const userMessage: string;
  const userId: string;

  // The app's own data and helpers.
  const gem: { instructions: string; files: { name: string; mimeType: string; publicUrl: string; bytes: number; key: string }[] };
  const blobStore: { read(key: string): Promise<Uint8Array> };
  const replyJsonSchema: Record<string, unknown>;
  const usageLog: { record(usage: unknown): Promise<void> };
  const ledger: { upsert(record: unknown): Promise<void> };
  function showError(...details: unknown[]): void;
  function render(...details: unknown[]): void;
  function resize(dataUrl: string): Promise<string>;
}
