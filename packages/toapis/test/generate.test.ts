import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createModels } from "@earendil-works/pi-ai";
import {
  assertRateTable,
  bytesResponse,
  createFakeFetch,
  dataUrl,
  GIF_BYTES,
  jsonResponse,
  PNG_BYTES,
  type FakeRoute,
  type RecordedRequest,
} from "@hk01/pi-ai-extra-internal/testing";
import { generateToapisImage, isPiAiExtraError, TOAPIS_IMAGE_MODELS, type ToapisImageRequest } from "../src/index.ts";
import { createToapisProvider, TOAPIS_CHAT_MODELS } from "../src/pi-ai/index.ts";

const HOST = "https://api.toapis.com";
const UPLOAD_URL = `${HOST}/v1/uploads/images`;
const SUBMIT_URL = `${HOST}/v1/images/generations`;
const STATUS_URL = /^https:\/\/api\.toapis\.com\/v1\/images\/generations\/tsk_1$/;
const RESULT_URL = "https://files.toapis.com/generated/1.png";
const FAST_POLL = { initialDelayMs: 1, maxDelayMs: 2 };

const status = (value: string, extra: Record<string, unknown> = {}) => () =>
  jsonResponse({ id: "tsk_1", object: "generation.task", status: value, ...extra });
const completed = status("completed", { result: { type: "image", data: [{ url: RESULT_URL }] } });

let uploads = 0;
function routes(overrides: Partial<Record<"upload" | "submit" | "status" | "result", FakeRoute["respond"]>> = {}): FakeRoute[] {
  return [
    {
      method: "POST",
      url: UPLOAD_URL,
      respond:
        overrides.upload ??
        (() => {
          uploads += 1;
          return jsonResponse({ success: true, message: "", data: { id: `up_${uploads}`, url: `https://files.toapis.com/uploads/${uploads}.png` } });
        }),
    },
    { method: "POST", url: SUBMIT_URL, respond: overrides.submit ?? (() => jsonResponse({ id: "tsk_1", status: "pending" })) },
    { method: "GET", url: STATUS_URL, respond: overrides.status ?? [status("queued"), status("in_progress"), completed] },
    { method: "GET", url: RESULT_URL, respond: overrides.result ?? (() => bytesResponse(PNG_BYTES, "image/png")) },
  ];
}

const bodyOf = (request: RecordedRequest | undefined) => {
  assert.ok(request, "expected request");
  return JSON.parse(String(request.body)) as Record<string, unknown>;
};
const base = { apiKey: "toapis-key", poll: FAST_POLL };
const isCode = (code: string) => (error: unknown) => isPiAiExtraError(error) && error.code === code && error.provider === "toapis";

describe("generateToapisImage", () => {
  it("builds provider-native bodies per model", async () => {
    const cases: Array<[ToapisImageRequest, Record<string, unknown>]> = [
      [
        { ...base, model: "gpt-image-2", prompt: "p", aspectRatio: "16:9", resolution: "2K", background: "transparent", referenceImages: ["https://cdn.example.com/a.png"] },
        { model: "gpt-image-2", prompt: "p", n: 1, size: "16:9", resolution: "2k", background: "transparent", response_format: "url", reference_images: ["https://cdn.example.com/a.png"] },
      ],
      [
        { ...base, model: "gpt-image-2.5-sunburst", prompt: "p", aspectRatio: "1:1", resolution: "4K" },
        { model: "gpt-image-2.5-sunburst", prompt: "p", n: 1, size: "1:1", resolution: "4K" },
      ],
      [
        { ...base, model: "gemini-nano-banana-2.1", prompt: "p", aspectRatio: "4:5", resolution: "2K", referenceImages: ["https://cdn.example.com/a.png"] },
        { model: "gemini-nano-banana-2.1", prompt: "p", n: 1, size: "4:5", image_urls: ["https://cdn.example.com/a.png"], metadata: { resolution: "2K" } },
      ],
      [
        {
          ...base,
          model: "gemini-nano-banana-3",
          prompt: "p",
          aspectRatio: "auto",
          resolution: "8K",
          background: "transparent",
          outputFormat: "png",
          referenceImages: ["https://cdn.example.com/a.png"],
        },
        {
          model: "gemini-nano-banana-3",
          prompt: "p",
          n: 1,
          size: "auto",
          image_urls: ["https://cdn.example.com/a.png"],
          background: "transparent",
          output_format: "png",
          metadata: { resolution: "8K" },
        },
      ],
      [
        { ...base, model: "gemini-nano-banana-3", prompt: "p" },
        { model: "gemini-nano-banana-3", prompt: "p", n: 1 },
      ],
      [
        { ...base, model: "doubao-seedream-5-0-pro", prompt: "p", resolution: "1K", watermark: false },
        { model: "doubao-seedream-5-0-pro", prompt: "p", n: 1, metadata: { resolution: "1K", watermark: false } },
      ],
      [
        { ...base, model: "gpt-image-2.6-flare", prompt: "p", aspectRatio: "16:9", resolution: "2K", background: "transparent", referenceImages: ["https://cdn.example.com/a.png"] },
        { model: "gpt-image-2.6-flare", prompt: "p", n: 1, size: "16:9", resolution: "2K", background: "transparent", reference_images: ["https://cdn.example.com/a.png"] },
      ],
      [
        { ...base, model: "gpt-image-2.6-sunburst", prompt: "p", aspectRatio: "21:9", resolution: "4K" },
        { model: "gpt-image-2.6-sunburst", prompt: "p", n: 1, size: "21:9", resolution: "4K" },
      ],
      [
        { ...base, model: "doubao-seedream-5-5", prompt: "p" },
        { model: "doubao-seedream-5-5", prompt: "p", n: 1 },
      ],
      [
        { ...base, model: "doubao-seedream-5-5", prompt: "p", aspectRatio: "auto", resolution: "1K", referenceImages: ["https://cdn.example.com/a.png"] },
        { model: "doubao-seedream-5-5", prompt: "p", n: 1, size: "1K", image_urls: ["https://cdn.example.com/a.png"] },
      ],
      [
        { ...base, model: "doubao-seedream-5-5", prompt: "p", aspectRatio: "16:9", resolution: "1K", background: "transparent", outputFormat: "png", watermark: false },
        { model: "doubao-seedream-5-5", prompt: "p", n: 1, size: "1424x800", metadata: { output_format: "png", background: "transparent", watermark: false } },
      ],
      [
        { ...base, model: "doubao-seedream-5-5", prompt: "p", aspectRatio: "21:9" },
        { model: "doubao-seedream-5-5", prompt: "p", n: 1, size: "3136x1344" },
      ],
    ];
    for (const [request, expected] of cases) {
      const fake = createFakeFetch(routes());
      const result = await generateToapisImage({ ...request, fetch: fake.fetch });
      assert.deepEqual(bodyOf(fake.callsTo(SUBMIT_URL)[0]), expected, request.model);
      assert.equal(fake.callsTo(SUBMIT_URL)[0]?.headers.authorization, "Bearer toapis-key");
      assert.equal(result.taskId, "tsk_1");
      assert.equal(result.images[0]?.mimeType, "image/png");
    }
  });

  it("uploads inline references as multipart through ToAPIs only, preserving order", async () => {
    uploads = 0;
    const fake = createFakeFetch(routes());
    await generateToapisImage({
      ...base,
      model: "gpt-image-2",
      prompt: "p",
      referenceImages: [dataUrl(PNG_BYTES, "image/png"), "https://cdn.example.com/b.png", dataUrl(PNG_BYTES, "image/png")],
      fetch: fake.fetch,
    });
    const uploadCalls = fake.callsTo(UPLOAD_URL);
    assert.equal(uploadCalls.length, 2);
    const file = (uploadCalls[0]?.body as FormData).get("file");
    assert.ok(file instanceof Blob);
    assert.equal(file.type, "image/png");
    const refs = bodyOf(fake.callsTo(SUBMIT_URL)[0]).reference_images as string[];
    assert.equal(refs[1], "https://cdn.example.com/b.png");
    assert.ok(refs[0]?.startsWith("https://files.toapis.com/uploads/") && refs[2]?.startsWith("https://files.toapis.com/uploads/"));
    assert.ok(fake.calls.every((call) => new URL(call.url).host.endsWith("toapis.com")));
  });

  it("rejects limit and parameter violations before any network call", async () => {
    const fake = createFakeFetch(routes());
    const refs = (count: number) => Array.from({ length: count }, (_, index) => `https://cdn.example.com/${index}.png`);
    const cases: Array<[ToapisImageRequest, string]> = [
      [{ ...base, model: "gemini-nano-banana-2.1", prompt: "p", referenceImages: refs(15) }, "reference_limit"],
      [{ ...base, model: "gpt-image-2", prompt: "p", referenceImages: refs(15) }, "reference_limit"],
      [{ ...base, model: "doubao-seedream-5-0-pro", prompt: "p", referenceImages: refs(11) }, "reference_limit"],
      [{ ...base, model: "doubao-seedream-5-0-pro", prompt: "p", referenceImages: [dataUrl(GIF_BYTES, "image/gif")] }, "invalid_reference"],
      [{ ...base, model: "doubao-seedream-5-0-pro", prompt: "p", resolution: "4K" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gpt-image-2", prompt: "p", background: "opaque" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gemini-2.5-flash-image-preview", prompt: "p" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gemini-3.1-flash-image-preview", prompt: "p" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gemini-3.1-flash-image", prompt: "p" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gpt-image-2.6-flare", prompt: "p", referenceImages: refs(11) }, "reference_limit"],
      [{ ...base, model: "gpt-image-2.6-sunburst", prompt: "p", aspectRatio: "9:21" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gpt-image-2.6-flare", prompt: "p", aspectRatio: "auto" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gpt-image-2.6-flare", prompt: "p", outputFormat: "gif" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "doubao-seedream-5-5", prompt: "p", referenceImages: refs(11) }, "reference_limit"],
      [{ ...base, model: "doubao-seedream-5-5", prompt: "p", referenceImages: [dataUrl(GIF_BYTES, "image/gif")] }, "invalid_reference"],
      [{ ...base, model: "doubao-seedream-5-5", prompt: "p", resolution: "4K" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "doubao-seedream-5-5", prompt: "p", resolution: "1.5K" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "doubao-seedream-5-5", prompt: "p", aspectRatio: "9:21" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "doubao-seedream-5-5", prompt: "p", background: "transparent", outputFormat: "jpeg" }, "invalid_request"],
      [{ ...base, model: "gemini-nano-banana-3", prompt: "p", referenceImages: refs(15) }, "reference_limit"],
      [{ ...base, model: "gemini-nano-banana-3", prompt: "p", background: "transparent", outputFormat: "jpeg" }, "invalid_request"],
      [{ ...base, model: "gemini-nano-banana-3", prompt: "p", background: "transparent", outputFormat: "jpg" }, "invalid_request"],
      [{ ...base, model: "gemini-nano-banana-3", prompt: "p", outputFormat: "svg" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gemini-nano-banana-3", prompt: "p", outputFormat: "webp" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gemini-nano-banana-3", prompt: "p", aspectRatio: "9:21" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gemini-nano-banana-3", prompt: "p", resolution: "0.5K" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gemini-nano-banana-3", prompt: "p", task: "upscale" } as unknown as ToapisImageRequest, "invalid_request"],
      [{ ...base, model: "gemini-nano-banana-3", prompt: "p", referenceImages: [dataUrl(GIF_BYTES, "image/gif")] }, "invalid_reference"],
    ];
    for (const [request, code] of cases) {
      await assert.rejects(generateToapisImage({ ...request, fetch: fake.fetch }), isCode(code), `${request.model} → ${code}`);
    }
    assert.equal(fake.calls.length, 0);
  });

  it("sends up to 14 reference images to GPT Image 2 and Gemini Nano Banana 2.1", async () => {
    const urls = Array.from({ length: 14 }, (_, index) => `https://cdn.example.com/${index}.png`);
    for (const [model, field] of [["gpt-image-2", "reference_images"], ["gemini-nano-banana-2.1", "image_urls"]] as const) {
      const fake = createFakeFetch(routes());
      await generateToapisImage({ ...base, model, prompt: "p", referenceImages: urls, fetch: fake.fetch });
      assert.deepEqual(bodyOf(fake.callsTo(SUBMIT_URL)[0])[field], urls, model);
    }
  });

  it("does not list or accept temperature or a system instruction (undocumented by ToAPIs)", async () => {
    for (const model of TOAPIS_IMAGE_MODELS) {
      assert.equal(model.temperature, undefined, model.id);
      assert.equal(model.systemInstruction, undefined, model.id);
    }
    const fake = createFakeFetch(routes());
    for (const extra of [{ temperature: 0.7 }, { systemInstruction: "rules" }]) {
      const request = { ...base, model: "gemini-nano-banana-2.1", prompt: "p", ...extra } as unknown as ToapisImageRequest;
      await assert.rejects(generateToapisImage({ ...request, fetch: fake.fetch }), isCode("invalid_request"), JSON.stringify(extra));
    }
    assert.equal(fake.calls.length, 0);
  });

  it("imposes no package-side reference cap on GPT Image 2.5 (undocumented)", async () => {
    const fake = createFakeFetch(routes());
    const referenceImages = Array.from({ length: 20 }, (_, index) => `https://cdn.example.com/${index}.png`);
    await generateToapisImage({ ...base, model: "gpt-image-2.5-flare", prompt: "p", referenceImages, fetch: fake.fetch });
    assert.equal((bodyOf(fake.callsTo(SUBMIT_URL)[0]).reference_images as string[]).length, 20);
  });

  it("surfaces submission errors directly: no retry, no other model, no other host", async () => {
    const fake = createFakeFetch(routes({ submit: () => jsonResponse({ error: { code: "circuit_broken", message: "所有渠道当前不可用" } }, 503) }));
    await assert.rejects(
      generateToapisImage({ ...base, model: "gpt-image-2.5-flare", prompt: "p", fetch: fake.fetch }),
      (error: unknown) => isCode("http")(error) && (error as { status?: number }).status === 503 && /所有渠道当前不可用/.test((error as Error).message),
    );
    assert.equal(fake.calls.length, 1);
  });

  it("reports failed tasks, flags safety blocks, and rejects unknown statuses", async () => {
    const failed = createFakeFetch(routes({ status: status("failed", { error: { code: "generation_failed", message: "upstream returned status 422" } }) }));
    await assert.rejects(generateToapisImage({ ...base, model: "gpt-image-2", prompt: "p", fetch: failed.fetch }), (error: unknown) => {
      return isCode("task_failed")(error) && (error as { taskId?: string }).taskId === "tsk_1" && (error as { providerCode?: string }).providerCode === "generation_failed";
    });

    const blocked = createFakeFetch(routes({ status: status("failed", { error: { code: "content_policy", message: "blocked by safety review" } }) }));
    await assert.rejects(generateToapisImage({ ...base, model: "gpt-image-2", prompt: "p", fetch: blocked.fetch }), isCode("content_blocked"));

    const unknown = createFakeFetch(routes({ status: status("succeeded") }));
    await assert.rejects(generateToapisImage({ ...base, model: "gpt-image-2", prompt: "p", fetch: unknown.fetch }), isCode("invalid_response"));
  });

  it("uses an explicitly chosen host for every request", async () => {
    const fake = createFakeFetch([
      { method: "POST", url: "https://api.toapis.cn/v1/images/generations", respond: () => jsonResponse({ id: "tsk_1" }) },
      { method: "GET", url: "https://api.toapis.cn/v1/images/generations/tsk_1", respond: completed },
      { method: "GET", url: RESULT_URL, respond: () => bytesResponse(PNG_BYTES, "image/png") },
    ]);
    await generateToapisImage({ ...base, baseUrl: "https://api.toapis.cn/", model: "gpt-image-2", prompt: "p", fetch: fake.fetch });
    assert.equal(fake.calls.length, 3);
  });

  it("downloads results from resultBaseUrl, keeping each result's path and query", async () => {
    const fake = createFakeFetch([
      { method: "POST", url: SUBMIT_URL, respond: () => jsonResponse({ id: "tsk_1" }) },
      {
        method: "GET",
        url: STATUS_URL,
        respond: status("completed", { result: { type: "image", data: [{ url: `${RESULT_URL}?sig=1` }] } }),
      },
      { method: "GET", url: "https://files.toapis.cn/generated/1.png?sig=1", respond: () => bytesResponse(PNG_BYTES, "image/png") },
    ]);
    const result = await generateToapisImage({
      ...base,
      resultBaseUrl: "https://files.toapis.cn/",
      model: "gpt-image-2",
      prompt: "p",
      fetch: fake.fetch,
    });
    assert.equal(result.images.length, 1);
    assert.equal(fake.calls.at(-1)?.url, "https://files.toapis.cn/generated/1.png?sig=1");
  });

  it("keeps resultBaseUrl's path but not its own query or fragment", async () => {
    const fake = createFakeFetch([
      { method: "POST", url: SUBMIT_URL, respond: () => jsonResponse({ id: "tsk_1" }) },
      { method: "GET", url: STATUS_URL, respond: completed },
      { method: "GET", url: "https://proxy.example/toapis/generated/1.png", respond: () => bytesResponse(PNG_BYTES, "image/png") },
    ]);
    await generateToapisImage({
      ...base,
      resultBaseUrl: "https://proxy.example/toapis/?x=1#f",
      model: "gpt-image-2",
      prompt: "p",
      fetch: fake.fetch,
    });
    assert.equal(fake.calls.at(-1)?.url, "https://proxy.example/toapis/generated/1.png");
  });
});

describe("ToAPIs catalogue and pi-ai adapters", () => {
  it("exposes Gemini Nano Banana 2.1 and 3 (not 3.1 Flash Image) and the documented limits", () => {
    const limits = Object.fromEntries(TOAPIS_IMAGE_MODELS.map((model) => [model.id, model.referenceImages.max]));
    assert.deepEqual(limits, {
      "gemini-nano-banana-2.1": 14,
      "gemini-nano-banana-3": 14,
      "gpt-image-2": 14,
      "gpt-image-2.5-flare": null,
      "gpt-image-2.5-sunburst": null,
      "gpt-image-2.6-flare": 10,
      "gpt-image-2.6-sunburst": 10,
      "doubao-seedream-5-0-pro": 10,
      "doubao-seedream-5-5": 10,
    });
  });

  it("offers Gemini Nano Banana 3's documented options: auto and 14 ratios, 1K to 8K, background and output format", () => {
    const model = TOAPIS_IMAGE_MODELS.find((entry) => entry.id === "gemini-nano-banana-3");
    assert.ok(model);
    assert.deepEqual(model.aspectRatio, {
      values: ["auto", "1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "5:4", "4:5", "21:9", "1:4", "4:1", "1:8", "8:1"],
      default: "1:1",
      required: false,
    });
    assert.deepEqual(model.resolution, { values: ["1K", "2K", "4K", "8K"], default: "1K", required: false });
    assert.deepEqual(model.background, { values: ["auto", "transparent", "opaque"], default: "auto", required: false });
    assert.deepEqual(model.outputFormat, { values: ["png", "jpeg", "jpg"], default: null, required: false });
    assert.deepEqual(model.referenceImages.acceptedMimeTypes, ["image/png", "image/jpeg", "image/webp"]);
  });

  it("declares each ToAPIs operation as its own unified family", () => {
    for (const model of TOAPIS_IMAGE_MODELS) {
      assert.equal(model.familyId, model.id);
      assert.equal(model.familyName, model.name);
      assert.equal(model.operationRole, "unified");
    }
  });

  it("generates through pi-ai Models.generateImages", async () => {
    const fake = createFakeFetch(routes());
    const models = createModels();
    models.setProvider(createToapisProvider({ apiKey: "toapis-key", imageSettings: { poll: FAST_POLL } }));
    const model = models.getModelOfType("image", "toapis", "doubao-seedream-5-0-pro");
    assert.ok(model);
    const result = await models.generateImages(model, { input: [{ type: "text", text: "panda" }] }, { fetch: fake.fetch, metadata: { resolution: "1K" } });
    assert.equal(result.stopReason, "stop");
    assert.equal(result.responseId, "tsk_1");
  });

  it("registers Codex on Responses and Gemini on Chat Completions (host/v1), and Claude on Messages (host)", () => {
    const provider = createToapisProvider({ apiKey: "toapis-key" });
    const byId = new Map(provider.getModels().map((model) => [model.id, model]));
    assert.equal(byId.get("gpt-5.3-codex-official")?.baseUrl, "https://api.toapis.com/v1");
    assert.equal(byId.get("claude-sonnet-4-6")?.baseUrl, "https://api.toapis.com");
    assert.equal(byId.get("claude-sonnet-4-6")?.api, "anthropic-messages");
    assert.equal(byId.get("gemini-4-argon-official")?.baseUrl, "https://api.toapis.com/v1");
    assert.equal(byId.get("gemini-4-argon-official")?.api, "openai-completions");
    assert.deepEqual(
      provider.getModels().map((model) => model.id),
      [
        "gpt-5.3-codex-official",
        "claude-opus-4-6",
        "claude-sonnet-4-6",
        "claude-haiku-4-5",
        "gemini-3.8-flash-official",
        "gemini-4-argon-official",
        "gemini-4-carbon-official",
        "gemini-4-hydrogen-official",
      ],
    );
    const cn = createToapisProvider({ apiKey: "toapis-key", baseUrl: "https://api.toapis.cn" });
    assert.equal(cn.getModels().find((model) => model.id === "gemini-4-argon-official")?.baseUrl, "https://api.toapis.cn/v1");
  });

  it("prices chat models from the pricing API ratios", () => {
    assertRateTable(createToapisProvider({ apiKey: "toapis-key" }).getModels(), {
      // id: [input, output, cacheRead, cacheWrite] in USD per 1M tokens. A Gemini cache read is
      // cache_ratio × input where ToAPIs publishes it; every other cache rate is derived by the
      // cache fill-in rule (see toModelCost).
      "gpt-5.3-codex-official": [1.4, 11.2, 1.4, 1.75],
      "claude-opus-4-6": [1.5, 7.5, 1.5, 1.875],
      "claude-sonnet-4-6": [0.9, 4.5, 0.9, 1.125],
      "claude-haiku-4-5": [0.3, 1.5, 0.3, 0.375],
      "gemini-3.8-flash-official": [1.2, 6, 0.12, 1.5],
      "gemini-4-argon-official": [1.6, 8, 0.08, 2],
      "gemini-4-carbon-official": [1.6, 8, 0.08, 2],
      "gemini-4-hydrogen-official": [1.2, 6, 1.2, 1.5],
    });
  });

  it("offers only priced chat models by default (an unpublished rate is no rate, never a zero rate)", () => {
    for (const model of createToapisProvider({ apiKey: "toapis-key" }).getModels()) {
      assert.ok(model.cost.input > 0 && model.cost.output > 0, model.id);
    }
    assert.equal(TOAPIS_CHAT_MODELS.every((model) => model.rate !== undefined), true);
  });

  it("still serves an unpriced Codex id that the consumer passes in models", () => {
    const provider = createToapisProvider({
      apiKey: "toapis-key",
      models: [...TOAPIS_CHAT_MODELS, { id: "gpt-5.3-codex", protocol: "openai-responses" }],
    });
    const codex = provider.getModels().find((model) => model.id === "gpt-5.3-codex");
    assert.equal(codex?.api, "openai-responses");
    assert.equal(codex?.baseUrl, "https://api.toapis.com/v1");
  });
});
