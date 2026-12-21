import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createModels } from "@earendil-works/pi-ai";
import {
  assertRateTable,
  bytesResponse,
  createFakeFetch,
  dataUrl,
  jsonResponse,
  PNG_BYTES,
  type FakeRoute,
  type RecordedRequest,
} from "@hk01/pi-ai-extra-internal/testing";
import { generateKieImage, isPiAiExtraError, KIE_IMAGE_MODELS, type ImageProgressEvent, type KieImageRequest } from "../src/index.ts";
import { createKieProvider } from "../src/pi-ai/index.ts";

const UPLOAD_URL = "https://kieai.redpandaai.co/api/file-base64-upload";
const CREATE_URL = "https://api.kie.ai/api/v1/jobs/createTask";
const RECORD_URL = /^https:\/\/api\.kie\.ai\/api\/v1\/jobs\/recordInfo\?taskId=/;
const RESULT_URL = "https://tempfile.aiquickdraw.com/r/result.png";
const FAST_POLL = { initialDelayMs: 1, maxDelayMs: 2 };
/** A WebP file's first bytes (RIFF ... WEBP): enough for the type check. */
const WEBP_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x1a, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);

const record = (state: string, extra: Record<string, unknown> = {}) => () =>
  jsonResponse({ code: 200, msg: "success", data: { taskId: "task_1", state, ...extra } });
const success = record("success", { resultJson: JSON.stringify({ resultUrls: [RESULT_URL] }) });

function kieRoutes(overrides: Partial<Record<"upload" | "create" | "record" | "result", FakeRoute["respond"]>> = {}): FakeRoute[] {
  return [
    { method: "POST", url: UPLOAD_URL, respond: overrides.upload ?? ((request) => uploaded(request)) },
    { method: "POST", url: CREATE_URL, respond: overrides.create ?? (() => jsonResponse({ code: 200, msg: "success", data: { taskId: "task_1" } })) },
    { method: "GET", url: RECORD_URL, respond: overrides.record ?? [record("waiting"), record("generating"), success] },
    { method: "GET", url: RESULT_URL, respond: overrides.result ?? (() => bytesResponse(PNG_BYTES, "image/png")) },
  ];
}

let uploadCount = 0;
function uploaded(_request: RecordedRequest) {
  uploadCount += 1;
  return jsonResponse({ success: true, code: 200, msg: "ok", data: { downloadUrl: `https://tempfile.redpandaai.co/u/${uploadCount}.png` } });
}

function bodyOf(request: RecordedRequest | undefined): Record<string, unknown> {
  assert.ok(request, "expected request");
  return JSON.parse(String(request.body)) as Record<string, unknown>;
}

const base = { apiKey: "kie-key", poll: FAST_POLL };
const isCode = (code: string) => (error: unknown) => isPiAiExtraError(error) && error.code === code && error.provider === "kie";

describe("generateKieImage", () => {
  it("runs text-to-image: submit, poll the same task, download, return a data URL", async () => {
    const fake = createFakeFetch(kieRoutes());
    const events: ImageProgressEvent[] = [];
    const result = await generateKieImage({
      ...base,
      model: "grok-imagine-image-2-0/text-to-image",
      prompt: "a lighthouse",
      aspectRatio: "16:9",
      fetch: fake.fetch,
      onProgress: (event) => events.push(event),
    });

    assert.deepEqual(bodyOf(fake.callsTo(CREATE_URL)[0]), {
      model: "grok-imagine-image-2-0/text-to-image",
      input: { prompt: "a lighthouse", aspect_ratio: "16:9" },
    });
    assert.equal(fake.callsTo(CREATE_URL)[0]?.headers.authorization, "Bearer kie-key");
    assert.equal(fake.callsTo(UPLOAD_URL).length, 0);
    assert.equal(result.taskId, "task_1");
    assert.equal(result.images[0]?.mimeType, "image/png");
    assert.equal(result.images[0]?.sourceUrl, RESULT_URL);
    assert.ok(result.images[0]?.dataUrl.startsWith("data:image/png;base64,"));
    assert.deepEqual(
      events.map((event) => event.type),
      ["validated", "task_submitted", "task_status", "task_status", "download_started", "completed"],
    );
  });

  it("uploads inline references through KIE only and keeps reference order", async () => {
    uploadCount = 0;
    const fake = createFakeFetch(kieRoutes());
    await generateKieImage({
      ...base,
      model: "nano-banana-2-1",
      prompt: "combine",
      referenceImages: [dataUrl(PNG_BYTES, "image/png"), "https://cdn.example.com/logo.png", dataUrl(PNG_BYTES, "image/png")],
      resolution: "2K",
      outputFormat: "png",
      fetch: fake.fetch,
    });

    const uploads = fake.callsTo(UPLOAD_URL);
    assert.equal(uploads.length, 2);
    assert.match(String(bodyOf(uploads[0]).base64Data), /^data:image\/png;base64,/);
    const created = bodyOf(fake.callsTo(CREATE_URL)[0]);
    assert.equal(created.model, "nano-banana-2-1");
    const input = created.input as Record<string, unknown>;
    assert.deepEqual((input.image_input as string[]).map((url) => url.replace(/\/\d+\.png$/, "/N.png")), [
      "https://tempfile.redpandaai.co/u/N.png",
      "https://cdn.example.com/logo.png",
      "https://tempfile.redpandaai.co/u/N.png",
    ]);
    assert.equal(input.resolution, "2K");
    assert.equal(input.output_format, "png");
    const hosts = new Set(fake.calls.map((call) => new URL(call.url).host));
    assert.deepEqual([...hosts].sort(), ["api.kie.ai", "kieai.redpandaai.co", "tempfile.aiquickdraw.com"]);
  });

  it("maps GPT Image 2 image-to-image to input_urls", async () => {
    const fake = createFakeFetch(kieRoutes());
    await generateKieImage({
      ...base,
      model: "gpt-image-2-image-to-image",
      prompt: "restyle",
      referenceImages: ["https://cdn.example.com/a.png"],
      aspectRatio: "16:9",
      resolution: "2K",
      fetch: fake.fetch,
    });
    assert.deepEqual(bodyOf(fake.callsTo(CREATE_URL)[0]).input, {
      prompt: "restyle",
      input_urls: ["https://cdn.example.com/a.png"],
      aspect_ratio: "16:9",
      resolution: "2K",
    });
  });

  it("maps Seedream 5.5 text-to-image to aspect_ratio and size", async () => {
    const fake = createFakeFetch(kieRoutes());
    await generateKieImage({
      ...base,
      model: "seedream/5-5-text-to-image",
      prompt: "a harbour at night",
      aspectRatio: "16:9",
      resolution: "1K",
      background: "transparent",
      outputFormat: "png",
      fetch: fake.fetch,
    });
    assert.deepEqual(bodyOf(fake.callsTo(CREATE_URL)[0]), {
      model: "seedream/5-5-text-to-image",
      input: { prompt: "a harbour at night", aspect_ratio: "16:9", size: "1K", background: "transparent", output_format: "png" },
    });
  });

  it("maps Seedream 5.5 image-to-image to image_urls and leaves KIE's defaults unset", async () => {
    const fake = createFakeFetch(kieRoutes());
    await generateKieImage({
      ...base,
      model: "seedream/5-5-image-to-image",
      prompt: "make it snow",
      referenceImages: ["https://cdn.example.com/a.png", "https://cdn.example.com/b.png"],
      fetch: fake.fetch,
    });
    assert.deepEqual(bodyOf(fake.callsTo(CREATE_URL)[0]).input, {
      prompt: "make it snow",
      image_urls: ["https://cdn.example.com/a.png", "https://cdn.example.com/b.png"],
    });
  });

  it("maps Nano Banana 3 to image_input, aspect_ratio, resolution up to 8K, background and output_format", async () => {
    const fake = createFakeFetch(kieRoutes());
    await generateKieImage({
      ...base,
      model: "nano-banana-3",
      prompt: "a sticker of the logo",
      referenceImages: ["https://cdn.example.com/logo.png"],
      aspectRatio: "21:9",
      resolution: "8K",
      background: "transparent",
      outputFormat: "webp",
      fetch: fake.fetch,
    });
    assert.deepEqual(bodyOf(fake.callsTo(CREATE_URL)[0]), {
      model: "nano-banana-3",
      input: {
        prompt: "a sticker of the logo",
        image_input: ["https://cdn.example.com/logo.png"],
        aspect_ratio: "21:9",
        resolution: "8K",
        background: "transparent",
        output_format: "webp",
      },
    });
  });

  it("leaves Nano Banana 3's defaults to KIE on text-to-image", async () => {
    const fake = createFakeFetch(kieRoutes());
    await generateKieImage({ ...base, model: "nano-banana-3", prompt: "a lighthouse", fetch: fake.fetch });
    assert.deepEqual(bodyOf(fake.callsTo(CREATE_URL)[0]).input, { prompt: "a lighthouse", image_input: [] });
  });

  it("takes a WebP reference on Nano Banana 3 unless background is transparent or opaque", async () => {
    for (const background of [undefined, "auto"] as const) {
      const fake = createFakeFetch(kieRoutes());
      await generateKieImage({
        ...base,
        model: "nano-banana-3",
        prompt: "restyle",
        referenceImages: [dataUrl(WEBP_BYTES, "image/webp")],
        background,
        fetch: fake.fetch,
      });
      assert.equal(fake.callsTo(UPLOAD_URL).length, 1, String(background));
    }
  });

  it("accepts GPT Image 2 at 1:1 in 4K and auto (or no ratio) at 2K and 4K, as KIE's docs now allow", async () => {
    const cases = [["1:1", "4K"], ["auto", "2K"], ["auto", "4K"], [undefined, "2K"], [undefined, "4K"]] as const;
    for (const [aspectRatio, resolution] of cases) {
      const fake = createFakeFetch(kieRoutes());
      await generateKieImage({ ...base, model: "gpt-image-2-text-to-image", prompt: "a fox", aspectRatio, resolution, fetch: fake.fetch });
      const expected = aspectRatio === undefined ? { prompt: "a fox", resolution } : { prompt: "a fox", aspect_ratio: aspectRatio, resolution };
      assert.deepEqual(bodyOf(fake.callsTo(CREATE_URL)[0]).input, expected, `${aspectRatio ?? "no ratio"} at ${resolution}`);
    }
  });

  it("rejects reference-count and parameter violations before any network call", async () => {
    const fake = createFakeFetch(kieRoutes());
    const refs = (count: number) => Array.from({ length: count }, (_, index) => `https://cdn.example.com/${index}.png`);
    const cases: Array<[KieImageRequest, string]> = [
      [{ ...base, model: "grok-imagine-image-2-0/image-edit", prompt: "x", aspectRatio: "auto", referenceImages: refs(6) }, "reference_limit"],
      [{ ...base, model: "gpt-image-2-image-to-image", prompt: "x" }, "reference_limit"],
      [{ ...base, model: "grok-imagine-image-2-0/text-to-image", prompt: "x", aspectRatio: "1:1", referenceImages: refs(1) }, "reference_limit"],
      [{ ...base, model: "gpt-image-2-text-to-image", prompt: "x", aspectRatio: "3:1", resolution: "4K" }, "invalid_request"],
      [{ ...base, model: "gpt-image-2-text-to-image", prompt: "x", aspectRatio: "9:21", resolution: "2K" }, "invalid_request"],
      [{ ...base, model: "grok-imagine-image-2-0/text-to-image", prompt: "x".repeat(8_001), aspectRatio: "1:1" }, "invalid_request"],
      [{ ...base, model: "gpt-image-2-text-to-image", prompt: "x", aspectRatio: "16:9", resolution: "2K", background: "transparent" }, "invalid_request"],
      [{ ...base, model: "nano-banana-2-1", prompt: "x", aspect_ratio: "1:1" } as unknown as KieImageRequest, "invalid_request"],
      [{ ...base, model: "nano-banana-2-1", prompt: "x", referenceImages: refs(11) }, "reference_limit"],
      [{ ...base, model: "nano-banana-pro", prompt: "x" } as unknown as KieImageRequest, "invalid_request"],
      [{ ...base, model: "nano-banana-2", prompt: "x" } as unknown as KieImageRequest, "invalid_request"],
      [{ ...base, apiKey: " ", model: "nano-banana-2-1", prompt: "x" }, "invalid_request"],
      [{ ...base, model: "seedream/5-5-text-to-image", prompt: "a fox" } as unknown as KieImageRequest, "invalid_request"],
      [{ ...base, model: "seedream/5-5-text-to-image", prompt: "a fox", aspectRatio: "auto" } as unknown as KieImageRequest, "invalid_request"],
      [{ ...base, model: "seedream/5-5-text-to-image", prompt: "a fox", aspectRatio: "1:1", resolution: "4K" } as unknown as KieImageRequest, "invalid_request"],
      [{ ...base, model: "seedream/5-5-text-to-image", prompt: "a fox", aspectRatio: "1:1", background: "transparent", outputFormat: "jpeg" }, "invalid_request"],
      [{ ...base, model: "seedream/5-5-text-to-image", prompt: "a fox", aspectRatio: "1:1", outputFormat: "jpg" } as unknown as KieImageRequest, "invalid_request"],
      [{ ...base, model: "seedream/5-5-text-to-image", prompt: "a fox", aspectRatio: "1:1", referenceImages: refs(1) }, "reference_limit"],
      [{ ...base, model: "seedream/5-5-image-to-image", prompt: "a fox" }, "reference_limit"],
      [{ ...base, model: "seedream/5-5-image-to-image", prompt: "a fox", referenceImages: refs(11) }, "reference_limit"],
      [{ ...base, model: "seedream/5-5-image-to-image", prompt: "x".repeat(5_001), referenceImages: refs(1) }, "invalid_request"],
      [{ ...base, model: "seedream/5-5-text-to-image", prompt: "fox", aspectRatio: "1:1" }, "invalid_request"],
      [{ ...base, model: "nano-banana-3", prompt: "x", referenceImages: refs(15) }, "reference_limit"],
      [{ ...base, model: "nano-banana-3", prompt: "x".repeat(20_001) }, "invalid_request"],
      [{ ...base, model: "nano-banana-3", prompt: "x", resolution: "16K" } as unknown as KieImageRequest, "invalid_request"],
      [{ ...base, model: "nano-banana-3", prompt: "x", background: "transparent", outputFormat: "jpeg" }, "invalid_request"],
      [{ ...base, model: "nano-banana-3", prompt: "x", background: "transparent", outputFormat: "jpg" }, "invalid_request"],
      [{ ...base, model: "nano-banana-3", prompt: "x", background: "opaque", referenceImages: [dataUrl(WEBP_BYTES, "image/webp")] }, "invalid_reference"],
      [{ ...base, model: "nano-banana-3", prompt: "x", background: "transparent", referenceImages: [dataUrl(WEBP_BYTES, "image/webp")] }, "invalid_reference"],
      [{ ...base, model: "nano-banana-3", prompt: "x", referenceImages: refs(1), maskUrl: "https://cdn.example.com/mask.png" } as unknown as KieImageRequest, "invalid_request"],
      [{ ...base, model: "nano-banana-3", prompt: "x", videoUrl: "https://youtu.be/abc" } as unknown as KieImageRequest, "invalid_request"],
    ];
    for (const [request, code] of cases) {
      await assert.rejects(generateKieImage({ ...request, fetch: fake.fetch }), isCode(code), `${request.model} should fail with ${code}`);
    }
    assert.equal(fake.calls.length, 0);
  });

  it("does not list or accept temperature or a system instruction (undocumented by KIE)", async () => {
    for (const model of KIE_IMAGE_MODELS) {
      assert.equal(model.temperature, undefined, model.id);
      assert.equal(model.systemInstruction, undefined, model.id);
    }
    const fake = createFakeFetch(kieRoutes());
    for (const extra of [{ temperature: 0.7 }, { systemInstruction: "rules" }]) {
      const request = { ...base, model: "nano-banana-2-1", prompt: "x", ...extra } as unknown as KieImageRequest;
      await assert.rejects(generateKieImage({ ...request, fetch: fake.fetch }), isCode("invalid_request"), JSON.stringify(extra));
    }
    assert.equal(fake.calls.length, 0);
  });

  it("treats undefined-valued options as unset but still rejects misspelled keys with values", async () => {
    const fake = createFakeFetch(kieRoutes());
    const request = { ...base, model: "gpt-image-2-image-to-image", prompt: "x", referenceImages: ["https://cdn.example.com/a.png"], outputFormat: undefined, resolution: undefined };
    await generateKieImage({ ...request, fetch: fake.fetch } as unknown as KieImageRequest);
    assert.deepEqual(bodyOf(fake.callsTo(CREATE_URL)[0]).input, { prompt: "x", input_urls: ["https://cdn.example.com/a.png"] });

    await assert.rejects(
      generateKieImage({ ...request, outputFormat: "png", fetch: fake.fetch } as unknown as KieImageRequest),
      isCode("invalid_request"),
    );
  });

  it("surfaces KIE envelope errors on submission without retrying or falling back", async () => {
    const fake = createFakeFetch(kieRoutes({ create: () => jsonResponse({ code: 402, msg: "Credits insufficient", data: null }) }));
    await assert.rejects(
      generateKieImage({ ...base, model: "nano-banana-2-1", prompt: "x", fetch: fake.fetch }),
      (error: unknown) => isCode("insufficient_credits")(error) && /Credits insufficient/.test((error as Error).message),
    );
    assert.equal(fake.callsTo(CREATE_URL).length, 1);
    assert.equal(fake.calls.length, 1);
  });

  it("stops at the first failed upload without submitting a task", async () => {
    const fake = createFakeFetch(kieRoutes({ upload: () => jsonResponse({ success: false, code: 500, msg: "storage down" }, 500) }));
    await assert.rejects(
      generateKieImage({ ...base, model: "nano-banana-2-1", prompt: "x", referenceImages: [dataUrl(PNG_BYTES, "image/png")], fetch: fake.fetch }),
      isCode("http"),
    );
    assert.equal(fake.callsTo(CREATE_URL).length, 0);
    assert.ok(fake.calls.every((call) => call.url === UPLOAD_URL));
  });

  it("reports task failure with KIE's failMsg, failCode and the task id", async () => {
    const fake = createFakeFetch(kieRoutes({ record: record("fail", { failCode: "501", failMsg: "upstream timeout" }) }));
    await assert.rejects(generateKieImage({ ...base, model: "nano-banana-2-1", prompt: "x", fetch: fake.fetch }), (error: unknown) => {
      return (
        isCode("task_failed")(error) &&
        (error as { taskId?: string }).taskId === "task_1" &&
        (error as { providerCode?: string }).providerCode === "501" &&
        /upstream timeout/.test((error as Error).message)
      );
    });

    const blocked = createFakeFetch(kieRoutes({ record: record("fail", { failCode: "400", failMsg: "The content violates our policy" }) }));
    await assert.rejects(generateKieImage({ ...base, model: "nano-banana-2-1", prompt: "x", fetch: blocked.fetch }), isCode("content_blocked"));
  });

  it("rejects unknown task states and malformed results instead of guessing", async () => {
    const unknownState = createFakeFetch(kieRoutes({ record: record("paused") }));
    await assert.rejects(generateKieImage({ ...base, model: "nano-banana-2-1", prompt: "x", fetch: unknownState.fetch }), isCode("invalid_response"));

    const noUrls = createFakeFetch(kieRoutes({ record: record("success", { resultJson: JSON.stringify({ images: [RESULT_URL] }) }) }));
    await assert.rejects(generateKieImage({ ...base, model: "nano-banana-2-1", prompt: "x", fetch: noUrls.fetch }), isCode("invalid_response"));
  });

  it("cancels while polling and reports the task id", async () => {
    const controller = new AbortController();
    const fake = createFakeFetch(kieRoutes({ record: record("generating") }));
    const pending = generateKieImage({
      ...base,
      poll: { initialDelayMs: 5, maxDelayMs: 5 },
      model: "nano-banana-2-1",
      prompt: "x",
      fetch: fake.fetch,
      signal: controller.signal,
      onProgress: (event) => {
        if (event.type === "task_status") controller.abort();
      },
    });
    await assert.rejects(pending, (error: unknown) => isCode("aborted")(error) && (error as { taskId?: string }).taskId === "task_1");
  });
});

describe("KIE catalogue and pi-ai adapters", () => {
  it("documents reference limits per model operation", () => {
    const limits = Object.fromEntries(KIE_IMAGE_MODELS.map((model) => [model.id, [model.referenceImages.min, model.referenceImages.max]]));
    assert.deepEqual(limits, {
      "grok-imagine-image-2-0/text-to-image": [0, 0],
      "grok-imagine-image-2-0/image-edit": [1, 5],
      "gpt-image-2-text-to-image": [0, 0],
      "gpt-image-2-image-to-image": [1, 16],
      "nano-banana-2-1": [0, 10],
      "nano-banana-3": [0, 14],
      "seedream/5-5-text-to-image": [0, 0],
      "seedream/5-5-image-to-image": [1, 10],
    });
  });

  it("declares the GPT Image 2, Grok and Seedream 5.5 operation families, and Nano Banana as unified", () => {
    assert.deepEqual(
      KIE_IMAGE_MODELS.map((model) => [model.id, model.familyId, model.operationRole]),
      [
        ["grok-imagine-image-2-0/text-to-image", "grok-imagine-image-2-0", "text-to-image"],
        ["grok-imagine-image-2-0/image-edit", "grok-imagine-image-2-0", "image-to-image"],
        ["gpt-image-2-text-to-image", "gpt-image-2", "text-to-image"],
        ["gpt-image-2-image-to-image", "gpt-image-2", "image-to-image"],
        ["nano-banana-2-1", "nano-banana-2-1", "unified"],
        ["nano-banana-3", "nano-banana-3", "unified"],
        ["seedream/5-5-text-to-image", "seedream-5-5", "text-to-image"],
        ["seedream/5-5-image-to-image", "seedream-5-5", "image-to-image"],
      ],
    );
  });

  it("offers Nano Banana 3's documented options: 15 ratios with auto, 1K to 8K, background and output format", () => {
    const model = KIE_IMAGE_MODELS.find((entry) => entry.id === "nano-banana-3");
    assert.ok(model);
    assert.deepEqual(model.aspectRatio, {
      values: ["1:1", "2:3", "3:2", "1:4", "4:1", "3:4", "4:3", "4:5", "5:4", "1:8", "8:1", "9:16", "16:9", "21:9", "auto"],
      default: "auto",
      required: false,
    });
    assert.deepEqual(model.resolution, { values: ["1K", "2K", "4K", "8K"], default: "1K", required: false });
    assert.deepEqual(model.background, { values: ["auto", "transparent", "opaque"], default: "auto", required: false });
    assert.deepEqual(model.outputFormat, { values: ["auto", "png", "jpeg", "jpg", "webp"], default: "auto", required: false });
    assert.equal(model.promptMaxLength, 20_000);
    assert.deepEqual(model.referenceImages.acceptedMimeTypes, ["image/png", "image/jpeg", "image/webp"]);
  });

  it("generates through pi-ai Models.generateImages with validated metadata", async () => {
    const fake = createFakeFetch(kieRoutes());
    const models = createModels();
    models.setProvider(createKieProvider({ apiKey: "kie-key", imageSettings: { poll: FAST_POLL } }));
    const model = models.getModelOfType("image", "kie", "nano-banana-2-1");
    assert.ok(model);
    assert.equal(models.getModel("kie", "nano-banana-2-1"), undefined);

    const ok = await models.generateImages(model, { input: [{ type: "text", text: "a fox" }] }, { fetch: fake.fetch, metadata: { aspectRatio: "16:9" } });
    assert.equal(ok.stopReason, "stop");
    assert.equal(ok.output[0]?.type, "image");
    assert.equal((bodyOf(fake.callsTo(CREATE_URL)[0]).input as Record<string, unknown>).aspect_ratio, "16:9");

    const bad = await models.generateImages(model, { input: [{ type: "text", text: "a fox" }] }, { fetch: fake.fetch, metadata: { ratio: "16:9" } });
    assert.equal(bad.stopReason, "error");
    assert.match(bad.errorMessage ?? "", /\[kie\/nano-banana-2-1\].*ratio/);
  });

  it("registers Codex on OpenAI Responses and Claude on Anthropic Messages with KIE base URLs", () => {
    const provider = createKieProvider({ apiKey: "kie-key" });
    const byId = new Map(provider.getModels().map((model) => [model.id, model]));
    assert.deepEqual(
      provider.getModels().filter((model) => model.api === "openai-responses").map((model) => model.id),
      ["gpt-6-1-sol", "gpt-6-astra", "gpt-6-sol", "gpt-6-luna", "gpt-5-6-sol", "gpt-5-6-terra", "gpt-5-6-luna"],
    );
    assert.equal(byId.get("gpt-5-6-sol")?.baseUrl, "https://api.kie.ai/openai/v1");
    assert.equal(byId.get("claude-sonnet-5")?.api, "anthropic-messages");
    assert.equal(byId.get("claude-sonnet-5")?.baseUrl, "https://api.kie.ai/anthropic");
    assert.throws(() => createKieProvider({ apiKey: "" }), /apiKey is required/);
  });

  it("takes Codex capability metadata from pi-ai's dotted catalogue ids and KIE's 272K context window", () => {
    const byId = new Map(createKieProvider({ apiKey: "kie-key" }).getModels().map((model) => [model.id, model]));
    for (const id of ["gpt-6-1-sol", "gpt-6-astra", "gpt-6-sol", "gpt-6-luna", "gpt-5-6-sol", "gpt-5-6-terra", "gpt-5-6-luna"]) {
      assert.equal(byId.get(id)?.contextWindow, 272_000, id);
      assert.equal(byId.get(id)?.thinkingLevelMap?.xhigh, "xhigh", id);
    }
    assert.equal(byId.get("gpt-5-6-sol")?.thinkingLevelMap?.max, "max");
  });

  it("prices chat models from KIE's published credits (1 credit = $0.005 per 1M tokens)", (t) => {
    // Model.cost is the period in force when the provider is created; the Gemini discounts end later.
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-11-03T00:00:00Z") });
    assertRateTable(createKieProvider({ apiKey: "kie-key" }).getModels(), {
      // id: [input, output, cacheRead, cacheWrite] in USD per 1M tokens. Codex cache rates are
      // published; Claude's are derived by the cache fill-in rule (see toModelCost).
      "gpt-6-1-sol": [0.6, 3, 0.03, 0.75],
      "gpt-6-astra": [2.8, 14, 0.28, 3.5],
      "gpt-6-sol": [0.6, 3, 0.06, 0.75],
      "gpt-6-luna": [0.03, 0.15, 0.003, 0.0375],
      "gpt-5-6-sol": [1.4, 8.4, 0.14, 1.75],
      "gpt-5-6-terra": [0.56, 3.36, 0.056, 0.7],
      "gpt-5-6-luna": [0.056, 0.336, 0.0056, 0.07],
      "claude-opus-5-5": [1.6, 8, 1.6, 2],
      "claude-sonnet-5-5": [0.8, 4, 0.8, 1],
      "claude-haiku-5-5": [0.06, 0.3, 0.06, 0.075],
      "claude-fable-5": [4, 20, 4, 5],
      "claude-opus-5": [2, 10, 2, 2.5],
      "claude-opus-4-8": [2, 10, 2, 2.5],
      "claude-opus-4-7": [1.425, 7.15, 1.425, 1.78125],
      "claude-opus-4-6": [1.425, 7.15, 1.425, 1.78125],
      "claude-opus-4-5": [1.425, 7.15, 1.425, 1.78125],
      "claude-sonnet-5": [0.85, 4.275, 0.85, 1.0625],
      "claude-sonnet-4-6": [0.85, 4.275, 0.85, 1.0625],
      "claude-sonnet-4-5": [0.85, 4.275, 0.85, 1.0625],
      "claude-haiku-4-5": [0.275, 1.425, 0.275, 0.34375],
      // Gemini 3.8 and 3.6 Flash publish input and output only (45 / 225 credits), so their cache rates are
      // derived. Gemini 4 publishes cached input too; its cache write is derived.
      "gemini-3-8-flash": [0.225, 1.125, 0.225, 0.28125],
      "gemini-3-6-flash": [0.225, 1.125, 0.225, 0.28125],
      "gemini-4-argon": [0.8, 4, 0.04, 1],
      "gemini-4-neon": [1.2, 6, 0.06, 1.5],
      "gemini-4-hydrogen": [0.6, 3, 0.03, 0.75],
      "gemini-4-carbon": [0.8, 4, 0.04, 1],
    });
  });

  it("streams Codex through /openai/v1 and still turns a KIE HTTP-200 envelope into an error", async () => {
    const urls: string[] = [];
    const fetch = async (input: string | URL | Request) => {
      urls.push(String(input instanceof Request ? input.url : input));
      return new Response(JSON.stringify({ code: 402, msg: "Insufficient credits" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };
    const models = createModels();
    models.setProvider(createKieProvider({ apiKey: "kie-key" }));
    const model = models.getModel("kie", "gpt-5-6-sol");
    assert.ok(model);
    const message = await models.complete(model, { messages: [{ role: "user", content: "hi", timestamp: 0 }] }, { fetch, maxRetries: 0 });
    assert.equal(message.stopReason, "error");
    assert.match(message.errorMessage ?? "", /KIE code 402: Insufficient credits/);
    assert.deepEqual(urls, ["https://api.kie.ai/openai/v1/responses"]);
  });

  it("sends Claude to /anthropic/v1/messages with Bearer auth only", async () => {
    const requests: { url: string; headers: Headers }[] = [];
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      const request = new Request(input, init);
      requests.push({ url: request.url, headers: request.headers });
      // KIE's /anthropic route answers an invalid key with a real HTTP 401 carrying its envelope.
      return new Response(JSON.stringify({ code: 401, msg: "Unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
    };
    const models = createModels();
    models.setProvider(createKieProvider({ apiKey: "kie-key" }));
    const model = models.getModel("kie", "claude-sonnet-5");
    assert.ok(model);
    const message = await models.complete(model, { messages: [{ role: "user", content: "hi", timestamp: 0 }] }, { fetch, maxRetries: 0 });
    assert.equal(message.stopReason, "error");
    assert.equal(requests.length, 1);
    // pi-ai's Anthropic adapter uses the SDK's beta Messages client, which adds `?beta=true`.
    assert.equal(requests[0]?.url.split("?")[0], "https://api.kie.ai/anthropic/v1/messages");
    assert.equal(requests[0]?.headers.get("authorization"), "Bearer kie-key");
    assert.equal(requests[0]?.headers.get("x-api-key"), null);
  });
});
