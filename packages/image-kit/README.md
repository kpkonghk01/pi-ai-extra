# @hk01/pi-ai-extra-image-kit

Consumer-side image client for Google AI Studio apps. It derives selectable image **model families** from installed Google, KIE, and ToAPIs catalogues, applies the app's tool-scoped catalogue policy, validates one selected provider operation, streams its result, and provides browser selector/error UI.

| Import | Runs in | Contents |
| --- | --- | --- |
| `@hk01/pi-ai-extra-image-kit` | server and browser | Model-view types and pure checks such as `modelIssue()` and `ratioValue()` |
| `@hk01/pi-ai-extra-image-kit/server` | **server only** | Catalogue policy, `createImageClient()`, `handleImageRequest()`, NDJSON stream and errors |
| `@hk01/pi-ai-extra-image-kit/browser` | browser | `postImageRequest()`, scoped `fetchImageModels()`, `reportError()` |
| `@hk01/pi-ai-extra-image-kit/react` | browser | Scoped `useImageModels()`, selector, issue hint and `ErrorPanel` |

Only `/server` imports provider packages, so browser bundles never contain provider code or keys.

## Install

Install matching pinned release assets. A provider release adds its catalogue models; image-kit 0.2 derives non-excluded families automatically.

```json
"@hk01/pi-ai-extra-google": "https://github.com/kpkonghk01/pi-ai-extra/releases/download/google-v0.11.0/hk01-pi-ai-extra-google-0.11.0.tgz",
"@hk01/pi-ai-extra-image-kit": "https://github.com/kpkonghk01/pi-ai-extra/releases/download/image-kit-v0.6.0/hk01-pi-ai-extra-image-kit-0.6.0.tgz",
"@hk01/pi-ai-extra-kie": "https://github.com/kpkonghk01/pi-ai-extra/releases/download/kie-v0.11.0/hk01-pi-ai-extra-kie-0.11.0.tgz",
"@hk01/pi-ai-extra-toapis": "https://github.com/kpkonghk01/pi-ai-extra/releases/download/toapis-v0.11.0/hk01-pi-ai-extra-toapis-0.11.0.tgz"
```

## Catalogue policy

Provider catalogues declare a family and operation role for every operation. A family is one user-visible model. A unified operation accepts text with or without reference images; paired text-to-image and image-to-image operations are selected internally from whether the request contains reference images.

The app does **not** maintain a complete allowlist. It owns a default policy and route-owned scopes:

- every family in the installed provider catalogues is included by default;
- generated app model IDs are canonical family keys such as `google:gemini-nano-banana-2.1` and `kie:gpt-image-2`;
- a scope's `exclude` list is additive to the default exclusion list and cannot re-include a default-excluded family;
- `overrides` are limited to app presentation data: label, description, verified price and mask-editing guidance;
- unknown families use catalogue name/notes, `price: null`, and `maskEditing: 'reference-only'`.
- a policy key that no installed catalogue declares (for example after a provider drops a family) makes `createImageClient()` throw at startup; remove the stale key.

The selector order is Google, ToAPIs, then KIE. Models within a provider keep provider catalogue declaration order.

### Upgrading to 0.6

- Requires `@hk01/pi-ai-extra-google` 0.11.0 or later. The kit tells Google not to follow redirects when it downloads a reference, an option older releases reject.
- `ImageModelView` has a new field, `maxReferenceBytes`. Code that reads views needs no change. Code that builds one itself, such as a test double, must set it.
- [Linked references](#linked-references) are new and off by default: nothing changes until the app sets `referenceHosts`.
- Breaking type change: `ImageRequest` needs `aspectRatio` unless it sets `keepInputAspect: true`. Before, the type said `aspectRatio` was optional, but `prepare()` refused a request without one with HTTP 400 (`invalid_request`). Now such a request fails to type-check.
- The type checks that a ratio is there, not that `prepare()` can read it. These still get the 400: a request read from a JSON body without narrowing; a ratio such as `""`, `"auto"` or `String(undefined)`; and, under `strict: false` (as in AI Studio apps), an `aspectRatio` that may be `undefined`.
- With `keepInputAspect: true`, a model that cannot keep the reference image's aspect still needs `aspectRatio`. This happens when the request has no reference image or more than one, and on a model that neither omits the ratio (Google) nor takes `"auto"` (KIE, and ToAPIs Seedream 5.5 and Gemini Nano Banana 3): today, the other ToAPIs models. For edits, pass the reference image's own W:H as well.
- Without a ratio, `keepInputAspect` must be the literal `true`. A `boolean` variable, such as a checkbox's value, does not type-check: pass `aspectRatio` as well, which a model that cannot keep the aspect needs anyway.
- `ImageRequest` is now a type alias for a union, so an `interface` cannot `extends` it. Use an intersection instead: `ImageRequest & { … }`. `Omit` and `Pick` do not distribute over the union, so `Omit<ImageRequest, "appModelId">` makes `aspectRatio` optional again. Omit from each member instead: `type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never`.

### Upgrading to 0.5

- `PreparedImageRequest.resolution` is now `OutputResolution | undefined` instead of `string | undefined`. Code that reads it needs no change. Code that builds one itself, such as a test double, needs the literal type: an object literal without a type annotation infers `string`, so annotate it or use `satisfies`.
- `/server` exports `ImageUsage`, the type of `ImageResult.usage`, and `BillingStatus`, the type of its `billingStatus`, so an app can type what it records without importing a provider package.
- The main entry, which is safe in the browser, exports `OUTPUT_RESOLUTIONS` (`["1K", "2K", "4K"]`), and `OutputResolution` is derived from it. Like pi-ai's `THINKING_LEVELS`, it is for `z.enum(OUTPUT_RESOLUTIONS)`, which checks a stored or posted resolution and narrows it to `OutputResolution`; `OUTPUT_RESOLUTIONS.includes()` takes no plain `string`.

### Upgrading to 0.4

- Requires `@hk01/pi-ai-extra-toapis` 0.10.0 or later.
- `toapis: { baseUrl, resultBaseUrl }` sets the ToAPIs hosts, for example `https://api.toapis.cn` and `https://files.toapis.cn` on a mainland China network. Without it the kit uses ToAPIs' own hosts, as before.

### Migrating from 0.1

- `models: ImageModelOption[]` is replaced by `policy: CataloguePolicy`; `ImageModelOption` is no longer exported.
- `createImageClient()` returns a root client. Call `forScope(scope)` and pass the scoped client to `listModels()`, `findModel()`, `prepare()`, `run()` and `handleImageRequest()`.
- `GET /api/image-models` takes `?scope=`; use `fetchImageModels(scope, url?)` and `useImageModels(scope)`.
- Model IDs are canonical `provider:familyId`. Stored 0.1 IDs no longer match; reset them to the app default.

## Server

```ts
import {
  createImageClient,
  handleImageRequest,
  imageErrorBody,
  imageErrorStatus,
  type CataloguePolicy,
  type ImagePart,
} from '@hk01/pi-ai-extra-image-kit/server';

const policy: CataloguePolicy = {
  scopes: {
    collage: {
      exclude: ['kie:grok-imagine-image-2-0'],
    },
    edit: {
      exclude: ['kie:grok-imagine-image-2-0'],
    },
  },
};

const imageClient = createImageClient({
  app: 'auto-og',
  policy,
  env: process.env,
  googleHeaders: { 'User-Agent': 'aistudio-build' },
  // On a mainland China network: toapis: { baseUrl: 'https://api.toapis.cn', resultBaseUrl: 'https://files.toapis.cn' },
});

// The route owns its scope. Do not copy scope from a browser POST body.
const collageClient = imageClient.forScope('collage');

app.get('/api/image-models', (req, res) => {
  const scope = typeof req.query.scope === 'string' ? req.query.scope : '';
  try {
    res.json({ models: imageClient.forScope(scope).listModels() });
  } catch (error) {
    res.status(400).json(imageErrorBody(error));
  }
});

app.post('/api/generate', async (req, res) => {
  const parts: ImagePart[] = [{ text: 'TEMPLATE:' }, { inlineData: { mimeType, data } }, { text: prompt }];
  await handleImageRequest(
    res,
    collageClient,
    { appModelId: req.body.modelId, parts, aspectRatio: '4:5', resolution: '2K' },
    async (image) => ({ imageUrl: await resize(image.dataUrl) }),
  );
});
```

A browser may request a scope's model list, but a generation route remains pinned to its own scoped client. The browser cannot select a broader policy by changing its request body.

`run()`, and `finish` in `handleImageRequest()`, get an `ImageResult`: the image's `dataUrl`, the `provider` and `model` that made it, the provider's `taskId`, and `usage` (an `ImageUsage`), the usage and billing the provider reported. `usage` is never estimated and is `undefined` when the provider reported nothing (ADR 0005). To record spend, keep one record per `taskId`. ToAPIs billing may still be `pending`, so re-read the task with `getToapisTask()` from `@hk01/pi-ai-extra-toapis`, passing the same `baseUrl` as `toapis.baseUrl`, before treating the amount as final. For a price estimate instead, use `estimateImageCostUsd()`.

### Linked references

A reference image can be an https link instead of its bytes: an `ImagePart` with `fileData: { fileUri }`, Gemini's name for a linked part. Linked and inline parts mix in prompt order. The app allows the hosts links may come from ([ADR 0012](../../docs/adr/0012-linked-reference-images.md)):

```ts
import { createImageClient, type CataloguePolicy, type ImagePart } from '@hk01/pi-ai-extra-image-kit/server';

const policy: CataloguePolicy = { scopes: { chat: {} } };
const imageClient = createImageClient({
  app: 'gem-chat',
  policy,
  env: process.env,
  referenceHosts: ['cdn.example.com'],
});

const parts: ImagePart[] = [{ fileData: { fileUri: 'https://cdn.example.com/logo.png' } }, { text: prompt }];
```

- `referenceHosts` is the Reference host allow-list: exact hostnames in lowercase, as a URL writes them, or `"any"` for every host. Unset or empty, every Linked reference is refused.
- Whatever the setting, a link must be https, name a host (never an IP address) and use the default port.
- Before any provider call, `prepare()` reads each link's first 32 bytes with a ranged GET (`Range: bytes=0-31`), without following redirects, and gives each link 15 seconds. The link must answer 200 or 206. Its first bytes must show a type in the model's `acceptedMimeTypes`; the `content-type` header is not read. Its size, the `Content-Range` total or else a 200's `Content-Length`, must be known and no more than the model's `maxReferenceBytes`.
- Every problem `prepare()` finds with a link is `invalid_reference` (HTTP 400), before any provider call. For a host that is not allowed, the message names the host. A link that changes after `prepare()` fails in `run()` with the provider's error instead: for example, one that now redirects fails Google's download with `http` and the 3xx status.
- `convertReference` converts Inline references only. A Linked reference the model cannot take, for example WebP for Seedream, is refused.
- ToAPIs and KIE get the link as is, with no upload, and fetch it themselves. Google downloads it, refusing redirects, and sends it inline. An S3 presigned GET link works (a HEAD on it would fail): sign it for at least as long as the whole request takes, since the provider fetches it after `prepare()`.
- With `"any"`, the server fetches links your users choose. The https, IP and redirect rules keep plain-http endpoints, such as cloud metadata, out of reach. They do not stop a public hostname that your server's DNS resolves to an internal https service.

## Browser

```tsx
import { postImageRequest, reportError } from '@hk01/pi-ai-extra-image-kit/browser';
import { ErrorPanel, ImageModelIssue, ImageModelSelector, findImageModel, useImageModels } from '@hk01/pi-ai-extra-image-kit/react';

const { models, loading, failed, reload } = useImageModels('collage');
const needs = { referenceCount: 3, resolution: '2K' as const };
const defaultModelId = 'google:gemini-nano-banana-2.1';

<>
  <ImageModelSelector
    models={models}
    loading={loading}
    failed={failed}
    onReload={reload}
    value={modelId}
    onChange={setModelId}
    defaultModelId={defaultModelId}
    needs={needs}
    className="…"
  />
  <ImageModelIssue model={findImageModel(models, modelId)} needs={needs} />
</>

try {
  const { imageUrl } = await postImageRequest('/api/generate', body, abortController.signal);
} catch (error) {
  reportError(error, '圖片生成', { model: modelId });
}

// Mount once outside screens and modals that can unmount.
<ErrorPanel />
```

Known incompatibility is displayed before request submission through a disabled selector option and `ImageModelIssue`. If the server rejects a race or direct request, `postImageRequest()` receives structured JSON/NDJSON details and `reportError()` opens `ErrorPanel`; no provider call has been made for validation errors.

## Guarantees

- One request, one provider operation: no provider/model fallback and no billed retry.
- Reference images are never dropped. Dynamic reference count, prompt length, image format, resolution, temperature and key failures are rejected before a provider call and are visible to the user.
- Linked references come only from the hosts the app allows, and are checked before a provider call.
- Aspect ratio uses the selected operation's native ratio where possible, otherwise its nearest supported ratio. Edits can keep input aspect where supported.
- Long tasks stream NDJSON (`start`, 10-second `ping`, `complete` or `error`). Browser disconnect aborts polling, but a task already submitted can still be billed.
- Errors retain canonical app model family ID, actual provider operation, code, HTTP status and task ID.

## Development

`pnpm run check` type-checks source and migration artifacts. `pnpm --filter @hk01/pi-ai-extra-image-kit run test` builds provider dependencies and runs image-kit tests against built catalogue entries with fake fetch.
