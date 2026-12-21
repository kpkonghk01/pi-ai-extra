import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bytesResponse,
  createFakeFetch,
  dataUrl,
  GIF_BYTES,
  JPEG_BYTES,
  jsonResponse,
  PNG_BYTES,
  redirectingResponder,
} from "@hk01/pi-ai-extra-internal/testing";
import {
  AppImageError,
  createImageClient,
  imageErrorBody,
  imageErrorStatus,
  partsToPrompt,
  type CataloguePolicy,
  type ImageClientConfig,
  type ImagePart,
  type ImageRequest,
  type ImageUsage,
} from "../src/server.ts";
import type { OutputResolution } from "../src/models.ts";

const POLICY: CataloguePolicy = { scopes: { test: {} } };
const KEYS = {
  GEMINI_API_KEY: "gemini-key",
  KIE_API_KEY: "kie-key",
  TOAPIS_API_KEY: "toapis-key",
};
const PNG = dataUrl(PNG_BYTES, "image/png");
const JPEG = dataUrl(JPEG_BYTES, "image/jpeg");
/** RIFF....WEBP header; enough for format detection. */
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50,
  0x38, 0x20,
]);
const WEBP = dataUrl(WEBP_BYTES, "image/webp");
/** An AVIF file's first box (`ftyp`, brand `avif`): an image no model here takes. */
const AVIF_BYTES = new Uint8Array([
  0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0,
]);
/** A Linked reference on a host the tests allow (`referenceHosts: ["cdn.example.com"]`). */
const LINK = "https://cdn.example.com/a.png";
const linked = (fileUri: string): ImagePart => ({ fileData: { fileUri } });

function client(overrides: Partial<Omit<ImageClientConfig, "policy">> = {}) {
  return createImageClient({
    app: "test-app",
    policy: POLICY,
    env: KEYS,
    ...overrides,
  }).forScope("test");
}

function imagePart(url: string): ImagePart {
  const [header, data] = url.split(",");
  return {
    inlineData: {
      mimeType: header?.slice(5, header.indexOf(";")) ?? "",
      data: data ?? "",
    },
  };
}

function request(
  overrides: { [K in keyof ImageRequest]?: ImageRequest[K] | undefined } = {},
): ImageRequest {
  const merged = {
    appModelId: "google:gemini-3-pro-image",
    parts: [{ text: "TEMPLATE:" }, imagePart(PNG), { text: "Make a card." }],
    aspectRatio: "4:5",
    ...overrides,
  };
  return Object.fromEntries(
    Object.entries(merged).filter(([, value]) => value !== undefined),
  ) as unknown as ImageRequest;
}

/**
 * A host's answer to `Range: bytes=0-31`: a 206 with the first bytes, and the whole size as the
 * Content-Range total (`*` when the host does not say).
 */
function partial(bytes: Uint8Array, total: number | "*"): Response {
  const head = bytes.subarray(0, 32);
  return new Response(new Uint8Array(head), {
    status: 206,
    headers: {
      "content-type": "application/octet-stream",
      "content-range": `bytes 0-${head.byteLength - 1}/${total}`,
      "content-length": String(head.byteLength),
    },
  });
}

async function rejectsWith(
  promise: Promise<unknown>,
  code: string,
  httpStatus: number,
): Promise<AppImageError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(
      error instanceof AppImageError,
      `expected AppImageError, got ${String(error)}`,
    );
    assert.equal(error.details.code, code);
    assert.equal(error.httpStatus, httpStatus);
    return error;
  }
  assert.fail(`expected ${code}`);
}

describe("createImageClient", () => {
  it("requires a route-owned configured scope", () => {
    const root = createImageClient({ app: "x", policy: POLICY, env: {} });
    assert.throws(
      () => root.forScope("missing"),
      /unknown model scope "missing"/,
    );
  });

  it("rejects a stale policy at startup, before any route asks for its scope", () => {
    const policy: CataloguePolicy = {
      scopes: { test: {}, edit: { exclude: ["kie:removed-model"] } },
    };
    assert.throws(
      () => createImageClient({ app: "x", policy, env: {} }),
      /edit references unknown model family "kie:removed-model"/,
    );
  });

  it("applies default overrides, then scope overrides per field", () => {
    const policy: CataloguePolicy = {
      overrides: {
        "kie:gpt-image-2": {
          label: "GPT Image 2 (KIE)",
          maskEditing: "supported",
        },
      },
      scopes: {
        test: {},
        edit: {
          overrides: {
            "kie:gpt-image-2": {
              maskEditing: "reference-only",
              price: {
                perImageUsd: { "1K": 0.03 },
                inputPerMillionTokensUsd: 0,
              },
            },
          },
        },
      },
    };
    const root = createImageClient({ app: "x", policy, env: KEYS });
    const base = root.forScope("test").findModel("kie:gpt-image-2");
    const edit = root.forScope("edit").findModel("kie:gpt-image-2");
    assert.equal(base?.label, "GPT Image 2 (KIE)");
    assert.equal(base?.maskEditing, "supported");
    assert.equal(base?.price, null);
    assert.equal(edit?.label, "GPT Image 2 (KIE)");
    assert.equal(edit?.maskEditing, "reference-only");
    assert.deepEqual(edit?.price, {
      perImageUsd: { "1K": 0.03 },
      inputPerMillionTokensUsd: 0,
    });
  });
});

describe("listModels", () => {
  it("derives all installed provider families under canonical IDs", () => {
    const models = client().listModels();
    assert.deepEqual(
      models.map((model) => model.id),
      [
        "google:gemini-nano-banana-2.1",
        "google:gemini-3-pro-image",
        "toapis:gemini-nano-banana-2.1",
        "toapis:gemini-nano-banana-3",
        "toapis:gpt-image-2",
        "toapis:gpt-image-2.5-flare",
        "toapis:gpt-image-2.5-sunburst",
        "toapis:gpt-image-2.6-flare",
        "toapis:gpt-image-2.6-sunburst",
        "toapis:doubao-seedream-5-0-pro",
        "toapis:doubao-seedream-5-5",
        "kie:grok-imagine-image-2-0",
        "kie:gpt-image-2",
        "kie:nano-banana-2-1",
        "kie:nano-banana-3",
        "kie:seedream-5-5",
      ],
    );
    const byId = new Map(models.map((model) => [model.id, model]));
    assert.deepEqual(byId.get("google:gemini-nano-banana-2.1")?.resolutions, [
      "1K",
      "2K",
      "4K",
    ]);
    assert.deepEqual(byId.get("toapis:gemini-nano-banana-2.1")?.referenceLimit, {
      min: 0,
      max: 14,
    });
    assert.deepEqual(byId.get("kie:nano-banana-2-1")?.referenceLimit, {
      min: 0,
      max: 10,
    });
    assert.deepEqual(byId.get("kie:gpt-image-2")?.referenceLimit, {
      min: 0,
      max: 16,
    });
    // Nano Banana 3 serves 8K, which the kit does not offer: its resolutions stop at 4K.
    for (const id of ["toapis:gemini-nano-banana-3", "kie:nano-banana-3"]) {
      assert.deepEqual(byId.get(id)?.resolutions, ["1K", "2K", "4K"], id);
      assert.deepEqual(byId.get(id)?.referenceLimit, { min: 0, max: 14 }, id);
    }
    assert.equal(
      byId.get("kie:gpt-image-2")?.providerModel,
      "gpt-image-2-image-to-image",
    );
    assert.equal(byId.get("toapis:gpt-image-2")?.providerLabel, "ToAPIs 提供");
    assert.equal(
      byId.get("kie:grok-imagine-image-2-0")?.maskEditing,
      "reference-only",
    );
  });

  it("rejects a policy that still names a removed Nano Banana 2 family", () => {
    for (const key of [
      "google:gemini-3.1-flash-image",
      "toapis:gemini-3.1-flash-image-preview",
      "kie:nano-banana-2",
    ] as const) {
      const policy: CataloguePolicy = {
        overrides: { [key]: { label: "Nano Banana 2" } },
        scopes: { test: {} },
      };
      assert.throws(
        () =>
          createImageClient({ app: "test-app", policy, env: KEYS })
            .forScope("test")
            .listModels(),
        new RegExp(`unknown model family "${key}"`),
        key,
      );
    }
  });

  it("gives each model the largest reference image it takes, inline or linked", () => {
    const byId = new Map(client().listModels().map((model) => [model.id, model]));
    assert.equal(byId.get("google:gemini-3-pro-image")?.maxReferenceBytes, 20 * 1024 * 1024);
    assert.equal(byId.get("toapis:doubao-seedream-5-5")?.maxReferenceBytes, 10 * 1024 * 1024);
    assert.equal(byId.get("kie:gpt-image-2")?.maxReferenceBytes, 10 * 1024 * 1024);
  });

  it("marks providers without a key as unavailable", () => {
    const models = client({ env: { GEMINI_API_KEY: "g" } }).listModels();
    assert.equal(
      models.find((model) => model.id === "kie:nano-banana-2-1")?.available,
      false,
    );
    assert.equal(
      models.find((model) => model.id === "kie:nano-banana-2-1")
        ?.unavailableReason,
      "伺服器未設定 KIE_API_KEY",
    );
    assert.equal(
      models.find((model) => model.id === "google:gemini-nano-banana-2.1")
        ?.available,
      true,
    );
  });

  it("reads alternative secret names in order", () => {
    const toapis = client({
      env: { TOAPI_API_KEY: "legacy" },
      secretNames: { toapis: ["TOAPIS_API_KEY", "TOAPI_API_KEY"] },
    }).findModel("toapis:gpt-image-2");
    assert.equal(toapis?.available, true);
  });
});

describe("prepare: validation before any provider call", () => {
  it("rejects unknown model IDs", async () => {
    await rejectsWith(
      client().prepare(request({ appModelId: "openrouter:gpt-image-2" })),
      "unsupported_model",
      400,
    );
  });

  it("rejects a provider without a key with 503", async () => {
    const error = await rejectsWith(
      client({ env: {} }).prepare(request({ appModelId: "kie:nano-banana-2-1" })),
      "missing_key",
      503,
    );
    assert.match(error.message, /KIE_API_KEY/);
  });

  it("accepts temperature only where the catalogue lists it, within its range", async () => {
    const prepared = await client().prepare(request({ temperature: 0.7 }));
    assert.equal(prepared.temperature, 0.7);
    await rejectsWith(
      client().prepare(
        request({ appModelId: "kie:nano-banana-2-1", temperature: 0.7 }),
      ),
      "temperature_unsupported",
      400,
    );
    await rejectsWith(
      client().prepare(request({ temperature: "0.7" })),
      "invalid_request",
      400,
    );
    await rejectsWith(
      client().prepare(request({ temperature: 2.5 })),
      "invalid_request",
      400,
    );
  });

  it("never drops reference images", async () => {
    const six = Array.from({ length: 6 }, () => imagePart(PNG));
    const error = await rejectsWith(
      client().prepare(
        request({
          appModelId: "kie:grok-imagine-image-2-0",
          parts: [{ text: "x" }, ...six],
        }),
      ),
      "reference_limit",
      400,
    );
    assert.match(error.message, /1–5 張/);
  });

  it("chooses family operations without exposing text-to-image or image-to-image to consumers", async () => {
    const text = await client().prepare(
      request({
        appModelId: "kie:gpt-image-2",
        parts: [{ text: "a car" }],
        aspectRatio: "4:5",
      }),
    );
    assert.equal(text.info.id, "gpt-image-2-text-to-image");
    const edit = await client().prepare(
      request({ appModelId: "kie:gpt-image-2" }),
    );
    assert.equal(edit.info.id, "gpt-image-2-image-to-image");
    const seedreamText = await client().prepare(
      request({ appModelId: "kie:seedream-5-5", parts: [{ text: "a car" }], aspectRatio: "1200:630" }),
    );
    assert.deepEqual([seedreamText.info.id, seedreamText.aspectRatio], ["seedream/5-5-text-to-image", "16:9"]);
    const seedreamEdit = await client().prepare(request({ appModelId: "kie:seedream-5-5" }));
    assert.equal(seedreamEdit.info.id, "seedream/5-5-image-to-image");
  });

  it("rejects a prompt over the selected operation limit before calling the provider", async () => {
    const long = "x".repeat(8_001);
    const error = await rejectsWith(
      client().prepare(
        request({
          appModelId: "kie:grok-imagine-image-2-0",
          parts: [imagePart(PNG), { text: long }],
        }),
      ),
      "prompt_too_long",
      400,
    );
    assert.match(error.message, /8,000 字元/);
  });
});

describe("prepare: resolution, aspect ratio and reference format", () => {
  it("returns the resolution it will send as an OutputResolution", async () => {
    const prepared = await client().prepare(
      request({
        appModelId: "kie:gpt-image-2",
        aspectRatio: "1:1",
        resolution: "2K",
      }),
    );
    const resolution: OutputResolution | undefined = prepared.resolution;
    assert.equal(resolution, "2K");
  });

  it("never sends a resolution the kit does not offer, even to a model that lists it (such as 8K)", async () => {
    for (const appModelId of ["kie:nano-banana-3", "toapis:gemini-nano-banana-3"]) {
      // A JSON body reaches prepare() without narrowing, so it can carry any string.
      const body = request({ appModelId, aspectRatio: "16:9" });
      const prepared = await client().prepare({ ...body, resolution: "8K" } as unknown as ImageRequest);
      assert.equal(prepared.resolution, undefined, appModelId);
    }
    // 4K is still refused, not dropped, on a model without it (Seedream 5.5 stops at 2K).
    await rejectsWith(
      client().prepare(request({ appModelId: "kie:seedream-5-5", aspectRatio: "16:9", resolution: "4K" })),
      "resolution_unsupported",
      400,
    );
  });

  it("uses a native ratio or the nearest supported ratio", async () => {
    const aspect = async (
      appModelId: string,
      aspectRatio: string,
      resolution?: "1K" | "2K" | "4K",
    ) =>
      (await client().prepare(request({ appModelId, aspectRatio, resolution })))
        .aspectRatio;
    assert.equal(
      await aspect("google:gemini-nano-banana-2.1", "300x250"),
      "5:4",
    );
    assert.equal(
      await aspect("toapis:doubao-seedream-5-0-pro", "300x250"),
      "4:3",
    );
    assert.equal(await aspect("kie:gpt-image-2", "4:5", "2K"), "3:4");
    assert.equal(await aspect("kie:gpt-image-2", "1:1", "4K"), "1:1");
    assert.equal(await aspect("kie:seedream-5-5", "1200:630"), "16:9");
    assert.equal(await aspect("toapis:doubao-seedream-5-5", "300x250"), "4:3");
    assert.equal(await aspect("toapis:gpt-image-2.6-flare", "1200:630"), "16:9");
  });

  it("keeps the input aspect where the chosen family operation supports it", async () => {
    const keep = async (
      appModelId: string,
      aspectRatio?: string,
      resolution?: "1K" | "2K",
    ) =>
      (
        await client().prepare(
          request({
            appModelId,
            keepInputAspect: true,
            aspectRatio,
            resolution,
          }),
        )
      ).aspectRatio;
    assert.equal(await keep("google:gemini-nano-banana-2.1"), undefined);
    assert.equal(await keep("kie:nano-banana-2-1"), "auto");
    assert.equal(await keep("kie:nano-banana-3"), "auto");
    assert.equal(await keep("toapis:gemini-nano-banana-3"), "auto");
    assert.equal(await keep("kie:gpt-image-2", "1200:675", "2K"), "auto");
    assert.equal(await keep("kie:seedream-5-5"), "auto");
    assert.equal(await keep("toapis:doubao-seedream-5-5"), "auto");
    assert.equal(await keep("toapis:gpt-image-2.6-sunburst", "1200:675"), "16:9");
  });

  it("refuses keepInputAspect without a ratio where the aspect cannot be kept", async () => {
    const cases: Array<[appModelId: string, parts: readonly ImagePart[]]> = [
      // Neither omits the ratio, like Google, nor takes "auto".
      ["toapis:gpt-image-2.6-sunburst", [imagePart(PNG), { text: "Make a card." }]],
      // No reference image, or more than one: no single aspect to keep.
      ["kie:nano-banana-2-1", [{ text: "Make a card." }]],
      ["kie:nano-banana-2-1", [imagePart(PNG), imagePart(PNG), { text: "Make a card." }]],
    ];
    for (const [appModelId, parts] of cases) {
      const error = await rejectsWith(
        client().prepare(
          request({ appModelId, parts, keepInputAspect: true, aspectRatio: undefined }),
        ),
        "invalid_request",
        400,
      );
      assert.match(error.message, /無法判斷圖片比例/);
    }
  });

  it("converts references only where the selected family operation cannot accept them", async () => {
    const seen: string[] = [];
    const convertReference = async (
      url: string,
      target: { acceptedMimeTypes: readonly string[] },
    ) => {
      seen.push(url);
      assert.deepEqual(target.acceptedMimeTypes, ["image/png", "image/jpeg"]);
      return JPEG;
    };
    const prepared = await client({ convertReference }).prepare(
      request({
        appModelId: "toapis:doubao-seedream-5-0-pro",
        parts: [imagePart(PNG), imagePart(WEBP)],
      }),
    );
    assert.deepEqual(prepared.referenceImages, [PNG, JPEG]);
    assert.deepEqual(seen, [WEBP]);
    await rejectsWith(
      client().prepare(
        request({
          appModelId: "toapis:doubao-seedream-5-0-pro",
          parts: [imagePart(dataUrl(GIF_BYTES, "image/gif"))],
        }),
      ),
      "invalid_reference",
      400,
    );
  });
});

describe("prepare: Linked references", () => {
  it("refuses every link while the Reference host allow-list is unset or empty", async () => {
    for (const referenceHosts of [undefined, []]) {
      const fake = createFakeFetch([]);
      const error = await rejectsWith(
        client({ fetch: fake.fetch, ...(referenceHosts ? { referenceHosts } : {}) }).prepare(
          request({ parts: [linked(LINK), { text: "Make a card." }] }),
        ),
        "invalid_reference",
        400,
      );
      assert.match(error.message, /cdn\.example\.com/);
      assert.equal(fake.calls.length, 0);
    }
  });

  it("takes a link from a listed host once a ranged GET shows an accepted image within the size limit", async () => {
    const fake = createFakeFetch([
      { method: "GET", url: LINK, respond: () => partial(PNG_BYTES, 2_000_000) },
    ]);
    const prepared = await client({
      fetch: fake.fetch,
      referenceHosts: ["cdn.example.com"],
    }).prepare(request({ parts: [linked(LINK), { text: "Make a card." }] }));
    assert.deepEqual(prepared.referenceImages, [LINK]);
    assert.equal(fake.calls.length, 1);
    assert.equal(fake.calls[0]?.headers.range, "bytes=0-31");
  });

  it("matches listed hosts exactly, and takes every host with \"any\"", async () => {
    const image = () => partial(PNG_BYTES, 2_000_000);
    const fake = createFakeFetch([{ method: "GET", url: /^https:\/\//, respond: image }]);
    const listed = client({ fetch: fake.fetch, referenceHosts: ["cdn.example.com"] });
    for (const link of ["https://img.cdn.example.com/a.png", "https://example.com/a.png"]) {
      const error = await rejectsWith(
        listed.prepare(request({ parts: [linked(link)] })),
        "invalid_reference",
        400,
      );
      assert.match(error.message, new RegExp(new URL(link).hostname.replaceAll(".", "\\.")));
    }
    assert.equal(fake.calls.length, 0);
    const any = client({ fetch: fake.fetch, referenceHosts: "any" });
    const prepared = await any.prepare(
      request({ parts: [linked("https://photos.example.org/a.png")] }),
    );
    assert.deepEqual(prepared.referenceImages, ["https://photos.example.org/a.png"]);
  });

  it("refuses a link that is not https to a named host on the default port, whatever the list", async () => {
    const fake = createFakeFetch([
      { method: "GET", url: /./, respond: () => partial(PNG_BYTES, 2_000_000) },
    ]);
    for (const link of [
      "http://cdn.example.com/a.png",
      "https://cdn.example.com:8443/a.png",
      "https://203.0.113.7/a.png",
      "https://2130706433/a.png",
      "https://[::1]/a.png",
      "not a link",
      PNG,
    ]) {
      await rejectsWith(
        client({ fetch: fake.fetch, referenceHosts: "any" }).prepare(
          request({ parts: [linked(link)] }),
        ),
        "invalid_reference",
        400,
      );
    }
    assert.equal(fake.calls.length, 0);
  });

  it("refuses a link that redirects, without following it", async () => {
    const fake = createFakeFetch([
      {
        method: "GET",
        url: LINK,
        respond: redirectingResponder(() => partial(PNG_BYTES, 2_000_000)),
      },
    ]);
    const error = await rejectsWith(
      client({ fetch: fake.fetch, referenceHosts: ["cdn.example.com"] }).prepare(
        request({ parts: [linked(LINK)] }),
      ),
      "invalid_reference",
      400,
    );
    assert.match(error.message, /轉址/);
    assert.equal(fake.calls.length, 1);
  });

  it("refuses a link that answers with neither 200 nor 206", async () => {
    for (const status of [403, 404, 500]) {
      const fake = createFakeFetch([
        { method: "GET", url: LINK, respond: () => new Response("<Error/>", { status }) },
      ]);
      const error = await rejectsWith(
        client({ fetch: fake.fetch, referenceHosts: ["cdn.example.com"] }).prepare(
          request({ parts: [linked(LINK)] }),
        ),
        "invalid_reference",
        400,
      );
      assert.match(error.message, new RegExp(`HTTP ${status}`));
    }
  });

  it("refuses an image whose first bytes show a type the model does not take", async () => {
    const cases: Array<[appModelId: string, bytes: Uint8Array, problem: RegExp]> = [
      ["toapis:doubao-seedream-5-0-pro", WEBP_BYTES, /image\/webp/],
      ["google:gemini-3-pro-image", AVIF_BYTES, /無法辨識/],
    ];
    for (const [appModelId, bytes, problem] of cases) {
      const fake = createFakeFetch([
        // The header claims PNG: only the bytes count.
        {
          method: "GET",
          url: LINK,
          respond: () => {
            const response = partial(bytes, 2_000_000);
            response.headers.set("content-type", "image/png");
            return response;
          },
        },
      ]);
      const error = await rejectsWith(
        client({ fetch: fake.fetch, referenceHosts: ["cdn.example.com"] }).prepare(
          request({ appModelId, parts: [linked(LINK)] }),
        ),
        "invalid_reference",
        400,
      );
      assert.match(error.message, problem);
    }
  });

  it("takes the size from the Content-Range total, or a 200's Content-Length, and refuses one it cannot learn or over the limit", async () => {
    const limit = 10 * 1024 * 1024; // ToAPIs maxInlineBytes
    const whole = (length?: number) =>
      new Response(new Uint8Array(PNG_BYTES), {
        status: 200,
        headers: length === undefined ? {} : { "content-length": String(length) },
      });
    const cases: Array<[answer: () => Response, problem: RegExp | null]> = [
      [() => partial(PNG_BYTES, limit), null],
      [() => whole(PNG_BYTES.byteLength), null],
      [() => partial(PNG_BYTES, limit + 1), /超過上限 10 MB/],
      [() => whole(limit + 1), /超過上限 10 MB/],
      [() => partial(PNG_BYTES, "*"), /無法得知大小/],
      [() => whole(), /無法得知大小/],
    ];
    for (const [answer, problem] of cases) {
      const fake = createFakeFetch([{ method: "GET", url: LINK, respond: answer }]);
      const prepare = client({
        fetch: fake.fetch,
        referenceHosts: ["cdn.example.com"],
      }).prepare(
        request({ appModelId: "toapis:gpt-image-2", parts: [linked(LINK)] }),
      );
      if (problem === null) {
        assert.deepEqual((await prepare).referenceImages, [LINK]);
        continue;
      }
      const error = await rejectsWith(prepare, "invalid_reference", 400);
      assert.match(error.message, problem);
    }
  });

  it("keeps Inline and Linked references in prompt order, converting only Inline ones", async () => {
    const converted: string[] = [];
    const fake = createFakeFetch([
      { method: "GET", url: LINK, respond: () => partial(JPEG_BYTES, 2_000_000) },
    ]);
    const prepared = await client({
      fetch: fake.fetch,
      referenceHosts: ["cdn.example.com"],
      convertReference: async (url) => {
        converted.push(url);
        return JPEG;
      },
    }).prepare(
      request({
        appModelId: "toapis:doubao-seedream-5-0-pro",
        parts: [imagePart(WEBP), linked(LINK), imagePart(PNG)],
      }),
    );
    assert.deepEqual(prepared.referenceImages, [JPEG, LINK, PNG]);
    assert.deepEqual(converted, [WEBP]);
  });

  it("refuses a link it cannot reach", async () => {
    const fake = createFakeFetch([
      {
        method: "GET",
        url: LINK,
        respond: () => {
          throw new TypeError("fetch failed");
        },
      },
    ]);
    const error = await rejectsWith(
      client({ fetch: fake.fetch, referenceHosts: ["cdn.example.com"] }).prepare(
        request({ parts: [linked(LINK)] }),
      ),
      "invalid_reference",
      400,
    );
    assert.match(error.message, /無法讀取連結.*fetch failed/);
  });

  it("refuses a link whose body fails after the headers", async () => {
    const fake = createFakeFetch([
      {
        method: "GET",
        url: LINK,
        respond: () =>
          new Response(
            new ReadableStream({
              pull(controller) {
                controller.error(new TypeError("terminated"));
              },
            }),
            { status: 206, headers: { "content-range": "bytes 0-31/2000000" } },
          ),
      },
    ]);
    const error = await rejectsWith(
      client({ fetch: fake.fetch, referenceHosts: ["cdn.example.com"] }).prepare(
        request({ parts: [linked(LINK)] }),
      ),
      "invalid_reference",
      400,
    );
    assert.match(error.message, /無法讀取連結.*terminated/);
  });
});

describe("ImageRequest", () => {
  /** Type-level checks: this function is compiled, never called. */
  function requests(parts: ImagePart[], keep: boolean): ImageRequest[] {
    return [
      { appModelId: "kie:gpt-image-2", parts, aspectRatio: "16:9" },
      { appModelId: "kie:gpt-image-2", parts, keepInputAspect: true },
      { appModelId: "kie:gpt-image-2", parts, aspectRatio: "16:9", keepInputAspect: true },
      { appModelId: "kie:gpt-image-2", parts, aspectRatio: "16:9", keepInputAspect: false },
      { appModelId: "kie:gpt-image-2", parts, aspectRatio: "16:9", keepInputAspect: keep },
      // @ts-expect-error neither a ratio nor keepInputAspect: prepare() refuses it with HTTP 400
      { appModelId: "kie:gpt-image-2", parts },
      // @ts-expect-error keepInputAspect: false does not stand in for a ratio
      { appModelId: "kie:gpt-image-2", parts, keepInputAspect: false },
      // @ts-expect-error nor does a boolean that may be false: pass aspectRatio as well
      { appModelId: "kie:gpt-image-2", parts, keepInputAspect: keep },
    ];
  }

  it("needs an aspect ratio in its type, unless it keeps the input aspect (checked by tsc)", () => {
    assert.equal(typeof requests, "function");
  });

  it("still refuses a request without a ratio that came in untyped, such as a JSON body", async () => {
    const body: unknown = JSON.parse('{"appModelId":"kie:gpt-image-2","parts":[{"text":"a car"}]}');
    const error = await rejectsWith(client().prepare(body as ImageRequest), "invalid_request", 400);
    assert.match(error.message, /無法判斷圖片比例/);
  });
});

describe("partsToPrompt", () => {
  it("numbers images in order and keeps the text labels", () => {
    const { prompt, referenceImages } = partsToPrompt([
      { text: "A" },
      imagePart(PNG),
      { text: "B" },
      imagePart(JPEG),
    ]);
    assert.equal(
      prompt,
      "A\n\n[Reference image 1]\n\nB\n\n[Reference image 2]",
    );
    assert.deepEqual(referenceImages, [PNG, JPEG]);
  });

  it("keeps Linked references as their links, in order with Inline references", () => {
    const { prompt, referenceImages } = partsToPrompt([
      { fileData: { fileUri: "https://cdn.example.com/a.png" } },
      { text: "B" },
      imagePart(PNG),
    ]);
    assert.equal(prompt, "[Reference image 1]\n\nB\n\n[Reference image 2]");
    assert.deepEqual(referenceImages, ["https://cdn.example.com/a.png", PNG]);
  });
});

describe("run", () => {
  const GOOGLE_URL =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent";

  it("returns the generated image and sends app headers to Google", async () => {
    const fake = createFakeFetch([
      {
        method: "POST",
        url: GOOGLE_URL,
        respond: () =>
          jsonResponse({
            responseId: "r1",
            candidates: [
              {
                finishReason: "STOP",
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "image/png",
                        data: PNG.split(",")[1],
                      },
                    },
                  ],
                },
              },
            ],
          }),
      },
    ]);
    const kit = client({
      fetch: fake.fetch,
      googleHeaders: { "User-Agent": "aistudio-build" },
    });
    const result = await kit.run(
      await kit.prepare(request({ temperature: 0.4 })),
    );
    assert.equal(result.dataUrl, PNG);
    assert.equal(result.provider, "google");
    const call = fake.calls[0];
    assert.equal(call?.headers["user-agent"], "aistudio-build");
    const body = JSON.parse(String(call?.body)) as {
      generationConfig: {
        temperature: number;
        imageConfig: { aspectRatio: string };
      };
    };
    assert.equal(body.generationConfig.temperature, 0.4);
    assert.equal(body.generationConfig.imageConfig.aspectRatio, "4:5");
  });

  it("returns the usage the provider reported, and none when it reported nothing", async () => {
    const answer = (usageMetadata?: unknown) => () =>
      jsonResponse({
        responseId: "r1",
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                { inlineData: { mimeType: "image/png", data: PNG.split(",")[1] } },
              ],
            },
          },
        ],
        ...(usageMetadata === undefined ? {} : { usageMetadata }),
      });
    const fake = createFakeFetch([
      {
        method: "POST",
        url: GOOGLE_URL,
        respond: [
          answer({
            promptTokenCount: 8,
            candidatesTokenCount: 2,
            totalTokenCount: 10,
          }),
          answer(),
        ],
      },
    ]);
    const kit = client({ fetch: fake.fetch });
    const reported = await kit.run(await kit.prepare(request()));
    const usage: ImageUsage | undefined = reported.usage;
    assert.deepEqual(usage, {
      tokens: { input: 8, output: 2, total: 10 },
    });
    const unreported = await kit.run(await kit.prepare(request()));
    assert.equal(unreported.usage, undefined);
  });

  it("has Google download a Linked reference, refusing a redirect the link gained after the probe", async () => {
    const answer = () =>
      jsonResponse({
        responseId: "r1",
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ inlineData: { mimeType: "image/png", data: PNG.split(",")[1] } }] },
          },
        ],
      });
    const fake = (redirectDownload: boolean) =>
      createFakeFetch([
        {
          method: "GET",
          url: LINK,
          // The probe (ranged) always gets the image; the download may meet a redirect.
          respond: (call, signal) =>
            call.headers.range
              ? partial(PNG_BYTES, PNG_BYTES.byteLength)
              : (redirectDownload ? redirectingResponder(download) : download)(call, signal),
        },
        { method: "POST", url: GOOGLE_URL, respond: answer },
      ]);
    const download = () => bytesResponse(PNG_BYTES, "image/png");
    const parts: ImagePart[] = [linked(LINK), { text: "Make a card." }];

    const plain = fake(false);
    const kit = client({ fetch: plain.fetch, referenceHosts: ["cdn.example.com"] });
    await kit.run(await kit.prepare(request({ parts })));
    const sent = JSON.parse(String(plain.callsTo(GOOGLE_URL)[0]?.body)) as {
      contents: Array<{ parts: unknown[] }>;
    };
    assert.deepEqual(
      sent.contents[0]?.parts.filter((part) => Object.hasOwn(part as object, "inlineData")),
      [{ inlineData: { mimeType: "image/png", data: PNG.split(",")[1] } }],
    );

    const moved = fake(true);
    const movedKit = client({ fetch: moved.fetch, referenceHosts: ["cdn.example.com"] });
    await assert.rejects(
      movedKit.run(await movedKit.prepare(request({ parts }))),
      (error: unknown) => error instanceof AppImageError && error.details.code === "http" && error.details.status === 302,
    );
    assert.equal(moved.callsTo(GOOGLE_URL).length, 0);
  });

  it("passes a Linked reference to ToAPIs as the link, without uploading it", async () => {
    const fake = createFakeFetch([
      { method: "GET", url: LINK, respond: () => partial(PNG_BYTES, PNG_BYTES.byteLength) },
      {
        method: "POST",
        url: "https://api.toapis.com/v1/images/generations",
        respond: () => jsonResponse({ id: "tsk_1" }),
      },
      {
        method: "GET",
        url: "https://api.toapis.com/v1/images/generations/tsk_1",
        respond: () =>
          jsonResponse({
            id: "tsk_1",
            object: "generation.task",
            status: "completed",
            result: { type: "image", data: [{ url: "https://files.toapis.com/generated/1.png" }] },
          }),
      },
      {
        method: "GET",
        url: "https://files.toapis.com/generated/1.png",
        respond: () => bytesResponse(PNG_BYTES, "image/png"),
      },
    ]);
    const kit = client({ fetch: fake.fetch, referenceHosts: ["cdn.example.com"] });
    await kit.run(
      await kit.prepare(
        request({
          appModelId: "toapis:gpt-image-2",
          parts: [linked(LINK), { text: "Make a card." }],
        }),
      ),
    );
    const body = JSON.parse(
      String(fake.callsTo("https://api.toapis.com/v1/images/generations")[0]?.body),
    ) as Record<string, unknown>;
    assert.ok(JSON.stringify(body).includes(LINK), JSON.stringify(body));
    assert.deepEqual(
      fake.calls.map((call) => call.url).filter((url) => url.includes("upload")),
      [],
    );
  });

  it("sends ToAPIs requests to the configured hosts", async () => {
    const fake = createFakeFetch([
      {
        method: "POST",
        url: "https://api.toapis.cn/v1/images/generations",
        respond: () => jsonResponse({ id: "tsk_1" }),
      },
      {
        method: "GET",
        url: "https://api.toapis.cn/v1/images/generations/tsk_1",
        respond: () =>
          jsonResponse({
            id: "tsk_1",
            object: "generation.task",
            status: "completed",
            result: {
              type: "image",
              data: [{ url: "https://files.toapis.com/generated/1.png" }],
            },
          }),
      },
      {
        method: "GET",
        url: "https://files.toapis.cn/generated/1.png",
        respond: () => bytesResponse(PNG_BYTES, "image/png"),
      },
    ]);
    const kit = client({
      fetch: fake.fetch,
      toapis: {
        baseUrl: "https://api.toapis.cn",
        resultBaseUrl: "https://files.toapis.cn",
      },
    });
    const result = await kit.run(
      await kit.prepare(
        request({
          appModelId: "toapis:gpt-image-2",
          parts: [{ text: "Make a card." }],
          aspectRatio: "16:9",
        }),
      ),
    );
    assert.equal(result.dataUrl, PNG);
    assert.deepEqual(
      fake.calls.map((call) => call.url),
      [
        "https://api.toapis.cn/v1/images/generations",
        "https://api.toapis.cn/v1/images/generations/tsk_1",
        "https://files.toapis.cn/generated/1.png",
      ],
    );
  });

  it("turns package errors into messages that name provider, model and canonical family ID", async () => {
    const fake = createFakeFetch([
      {
        method: "POST",
        url: GOOGLE_URL,
        respond: () =>
          jsonResponse({ error: { message: "API key not valid" } }, 401),
      },
    ]);
    const kit = client({ fetch: fake.fetch });
    await assert.rejects(
      kit.run(await kit.prepare(request())),
      (error: unknown) => {
        assert.ok(error instanceof AppImageError);
        assert.match(
          error.message,
          /^google\/gemini-3-pro-image 金鑰無效或未授權/,
        );
        assert.deepEqual(
          { ...error.details },
          {
            appModelId: "google:gemini-3-pro-image",
            provider: "google",
            model: "gemini-3-pro-image",
            code: "auth",
            status: 401,
          },
        );
        assert.equal(imageErrorStatus(error), 500);
        assert.equal(imageErrorBody(error).details.code, "auth");
        return true;
      },
    );
  });
});
