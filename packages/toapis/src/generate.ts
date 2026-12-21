import { z } from "zod";
import {
  assertApiKey,
  assertSupportedModel,
  createOperationContext,
  emitProgress,
  httpUrlSchema,
  parseRequest,
  pollSchedule,
  resolveReferenceImages,
  runAsyncImageTask,
  splitHelperOptions,
  taskSettingsShape,
  withoutTrailingSlash,
  type ImageGenerationResult,
  type ImageHelperOptions,
  type PollDefaults,
} from "@hk01/pi-ai-extra-internal";
import { createToapisTask, uploadToToapis } from "./client.ts";
import { TOAPIS_BASE_URL, TOAPIS_PROVIDER_ID } from "./constants.ts";
import {
  TOAPIS_IMAGE_MODEL_IDS,
  toapisModelDefinition,
  type ToapisGeminiAspectRatio,
  type ToapisGeminiNanoBanana3AspectRatio,
  type ToapisGeminiNanoBanana3Background,
  type ToapisGeminiNanoBanana3OutputFormat,
  type ToapisGeminiNanoBanana3Resolution,
  type ToapisGptImage25AspectRatio,
  type ToapisGptImage26AspectRatio,
  type ToapisGptImage2AspectRatio,
  type ToapisImageModelId,
  type ToapisResolution,
  type ToapisSeedream55AspectRatio,
  type ToapisSeedream55Background,
  type ToapisSeedream55OutputFormat,
  type ToapisSeedreamAspectRatio,
  type ToapisSeedreamResolution,
} from "./models.ts";
import { waitForToapisTask } from "./task.ts";

/** Advanced transport settings. Defaults follow ToAPIs' documentation. */
export interface ToapisImageSettings {
  /** Host for uploads and image tasks. Default `https://api.toapis.com`; mainland China users may set `https://api.toapis.cn`. */
  baseUrl?: string | undefined;
  /**
   * Base URL for downloading result images: each result is fetched from this URL's origin and path
   * plus the result's own path and query, instead of the host ToAPIs returned (for example
   * `https://files.toapis.cn` with `baseUrl` `https://api.toapis.cn`). Default: the host ToAPIs returned.
   */
  resultBaseUrl?: string | undefined;
  /** Status polling cadence. Default: 5 s, growing 1.5x up to 10 s, with jitter. */
  poll?: { initialDelayMs?: number | undefined; maxDelayMs?: number | undefined } | undefined;
  /**
   * Caller-side business id sent as top-level `client_business_id` (for example
   * `open-graph-single:req-123`), so ToAPIs records can be attributed to an app or request.
   * The task can also be looked up by it. Non-empty, at most 128 characters, no control
   * characters or surrounding whitespace. Use a unique value per request.
   */
  clientBusinessId?: string | undefined;
}

interface ToapisRequestBase extends ImageHelperOptions, ToapisImageSettings {
  prompt: string;
  /**
   * Data URLs (uploaded through ToAPIs `/v1/uploads/images`) or public http(s) URLs (passed through).
   * The count must be within the model's documented limit; nothing is dropped.
   */
  referenceImages?: readonly string[] | undefined;
}

export interface ToapisGeminiNanoBanana21Request extends ToapisRequestBase {
  model: "gemini-nano-banana-2.1";
  aspectRatio?: ToapisGeminiAspectRatio | undefined;
  resolution?: ToapisResolution | undefined;
}

export interface ToapisGeminiNanoBanana3Request extends ToapisRequestBase {
  model: "gemini-nano-banana-3";
  /** Default 1:1. */
  aspectRatio?: ToapisGeminiNanoBanana3AspectRatio | undefined;
  /**
   * 8K is ToAPIs'; the image kit's resolutions stop at 4K. At 8K ask for outputFormat jpeg: an 8K JPEG
   * was 38 MB on 2026-12-21, and a PNG (the default) can pass the 50 MB maxOutputBytes default.
   */
  resolution?: ToapisGeminiNanoBanana3Resolution | undefined;
  /** transparent requires outputFormat png. */
  background?: ToapisGeminiNanoBanana3Background | undefined;
  outputFormat?: ToapisGeminiNanoBanana3OutputFormat | undefined;
}

export interface ToapisGptImage2Request extends ToapisRequestBase {
  model: "gpt-image-2";
  aspectRatio?: ToapisGptImage2AspectRatio | undefined;
  resolution?: ToapisResolution | undefined;
  /** Set `transparent` for a transparent background; omit for a normal image. */
  background?: "transparent" | undefined;
}

export interface ToapisGptImage25Request extends ToapisRequestBase {
  model: "gpt-image-2.5-flare" | "gpt-image-2.5-sunburst";
  aspectRatio?: ToapisGptImage25AspectRatio | undefined;
  resolution?: ToapisResolution | undefined;
  background?: "transparent" | undefined;
}

export interface ToapisSeedreamRequest extends ToapisRequestBase {
  model: "doubao-seedream-5-0-pro";
  aspectRatio?: ToapisSeedreamAspectRatio | undefined;
  resolution?: ToapisSeedreamResolution | undefined;
  /** Default false. */
  watermark?: boolean | undefined;
}

export interface ToapisGptImage26Request extends ToapisRequestBase {
  model: "gpt-image-2.6-flare" | "gpt-image-2.6-sunburst";
  aspectRatio?: ToapisGptImage26AspectRatio | undefined;
  resolution?: ToapisResolution | undefined;
  background?: "transparent" | undefined;
}

export interface ToapisSeedream55Request extends ToapisRequestBase {
  model: "doubao-seedream-5-5";
  /** `auto` (default) sends only the resolution; an explicit ratio is sent as Seedream's pixels for it. */
  aspectRatio?: ToapisSeedream55AspectRatio | undefined;
  resolution?: ToapisSeedreamResolution | undefined;
  /** `transparent` requires `outputFormat` png. */
  background?: ToapisSeedream55Background | undefined;
  outputFormat?: ToapisSeedream55OutputFormat | undefined;
  /** Default false. */
  watermark?: boolean | undefined;
}

export type ToapisImageRequest =
  | ToapisGeminiNanoBanana21Request
  | ToapisGeminiNanoBanana3Request
  | ToapisGptImage2Request
  | ToapisGptImage25Request
  | ToapisGptImage26Request
  | ToapisSeedreamRequest
  | ToapisSeedream55Request;

/** ToAPIs recommends waiting at least 5-10 s with jitter between status queries. */
const POLL_DEFAULTS: PollDefaults = { initialDelayMs: 5_000, maxDelayMs: 10_000, factor: 1.5, jitterRatio: 0.2, timeoutMs: 6 * 60_000 };

export const CLIENT_BUSINESS_ID_MAX_LENGTH = 128;

const clientBusinessIdSchema = z
  .string()
  .min(1, "clientBusinessId must not be empty")
  .max(CLIENT_BUSINESS_ID_MAX_LENGTH, `clientBusinessId must be at most ${CLIENT_BUSINESS_ID_MAX_LENGTH} characters`)
  .refine((value) => value === value.trim(), "clientBusinessId must not start or end with whitespace")
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), "clientBusinessId must not contain control characters");

const settingsSchema = z.strictObject({
  ...taskSettingsShape,
  baseUrl: httpUrlSchema.optional(),
  resultBaseUrl: httpUrlSchema.optional(),
  clientBusinessId: clientBusinessIdSchema.optional(),
});

/** `url`'s path and query on `resultBaseUrl` (its origin and path; its own query and fragment are ignored). */
function rebaseResultUrl(url: string, resultBaseUrl: string): string {
  const base = new URL(resultBaseUrl);
  const { pathname, search } = new URL(url);
  return `${base.origin}${withoutTrailingSlash(base.pathname)}${pathname}${search}`;
}

/**
 * Generates or edits an image with one ToAPIs model: validates the request, uploads
 * inline references through ToAPIs only, creates the task, polls the same task until
 * completed/failed/timeout/cancellation, downloads the result and returns data URLs.
 */
export async function generateToapisImage(request: ToapisImageRequest): Promise<ImageGenerationResult> {
  const ctx = createOperationContext({
    provider: TOAPIS_PROVIDER_ID,
    model: String(request.model),
    signal: request.signal,
    fetch: request.fetch,
    onProgress: request.onProgress,
  });
  assertSupportedModel(ctx, request.model, TOAPIS_IMAGE_MODEL_IDS);
  assertApiKey(ctx, request.apiKey);

  const { settings, payload } = splitHelperOptions(request);
  const { baseUrl, resultBaseUrl, poll, clientBusinessId, ...modelPayload } = payload;
  const options = parseRequest(ctx, settingsSchema, {
    baseUrl,
    resultBaseUrl,
    poll,
    clientBusinessId,
    timeoutMs: settings.timeoutMs,
    maxOutputBytes: settings.maxOutputBytes,
  });
  const definition = toapisModelDefinition(request.model as ToapisImageModelId);
  const parsed = parseRequest(ctx, definition.schema, modelPayload);
  const references = resolveReferenceImages(ctx, parsed.referenceImages, definition.info.referenceImages);
  emitProgress(ctx, { type: "validated", referenceImageCount: references.length });

  const apiKey = request.apiKey;
  const host = withoutTrailingSlash(options.baseUrl ?? TOAPIS_BASE_URL);
  const attribution = options.clientBusinessId === undefined ? {} : { client_business_id: options.clientBusinessId };
  return runAsyncImageTask(ctx, {
    references,
    upload: (reference) => uploadToToapis(ctx, apiKey, host, reference),
    submit: (imageUrls) => createToapisTask(ctx, apiKey, host, { ...definition.buildBody(parsed, imageUrls), ...attribution }),
    wait: async (taskId) => {
      const done = await waitForToapisTask(ctx, apiKey, host, taskId, pollSchedule(POLL_DEFAULTS, options));
      const base = options.resultBaseUrl;
      return base === undefined ? done : { ...done, resultUrls: done.resultUrls.map((url) => rebaseResultUrl(url, base)) };
    },
    maxOutputBytes: options.maxOutputBytes,
  });
}
