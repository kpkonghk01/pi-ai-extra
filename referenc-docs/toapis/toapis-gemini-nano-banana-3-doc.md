# Gemini Nano Banana 3 Image Generation

> Generate, edit, split layered images (task: "layer"), create editable layered SVGs (task: "svg_layering"), and batch-upscale 1-14 images (task: "upscale") with Gemini Nano Banana 3, supporting web/image grounding, thinking level, media resolution, output format, up to 14 public reference URLs, transparent backgrounds, 14 aspect ratios with auto matching, and 1K, 2K, 4K, or 8K resolution.

**API:** POST https://api.toapis.com/v1/images/generations

Use `model: "gemini-nano-banana-3"` to invoke Gemini Nano Banana 3 for text-to-image generation, reference image editing (up to `14` reference images), transparent backgrounds, bitmap layered image generation or splitting via `task: "layer"`, editable layered SVG generation via `task: "svg_layering"`, and batch upscaling of `1-14` images via `task: "upscale"`, with up to `8K` resolution output. It also supports web and image search grounding (`metadata.grounding`), thinking level (`metadata.thinkingConfig.thinkingLevel`), reference image resolution (`metadata.media_resolution`), and top-level `output_format` control. Requests run asynchronously: submit a task to receive a task ID, then retrieve the final files via the task status endpoint or Webhook.

**Note:**

**Note for users in mainland China:** Use `https://api.toapis.cn` as the Base URL and replace `https://api.toapis.com` with `https://api.toapis.cn` in the examples below. Image URLs returned in task results and webhooks on the China mainland site automatically use the regional file domain.

**Warning:**

`image_urls` accepts only publicly accessible HTTP(S) image URLs. Base64, Data URI, `response_format: "b64_json"`, `multipart/form-data` uploads, and non-image files (such as PDF or MP4) are not supported. Upload local images first via the [Upload Image API](/docs/en/api-reference/uploads/images) to obtain public URLs.

## Model Selection

| Version | Model ID | Capabilities | Billing |
| --- | --- | --- | --- |
| Standard (this page) | `gemini-nano-banana-3` | Text-to-image, reference image editing (`0-14` images), transparent backgrounds and object cutouts, **explicit bitmap layer generation/splitting** (`task: "layer"`, standalone PNG layers up to `30` per task, `1K`/`2K`/`4K`/`8K`), **editable layered SVG** (`task: "svg_layering"`, `1K`/`2K`, returns vector SVG + PNG preview), **batch multi-image upscaling** (`task: "upscale"`, `1-14` images, `2K`/`4K`/`8K`), web and image search (`metadata.grounding`), thinking level (`thinkingLevel`), reference detail (`media_resolution`), and top-level `output_format` (no extra surcharge for grounding, thinking, or media resolution) | Per output image (`per_image`) |
| Official | [`gemini-nano-banana-3-official`](/docs/en/api-reference/images/gemini-nano-banana-3-official/generation) | Text-to-image, reference image editing, transparent backgrounds, object cutouts, prompt-driven bitmap layer decomposition, **depth/normal/segmentation maps**, **hard-mask local editing** (`mask_url`), **editable layered SVG** (`task: "svg_layering"`, up to `8K`), batch multi-image upscaling (`1-14` images), **multi-turn continuation** (`previous_task_id`), thinking level, and Google Search grounding with `grounding_metadata` citations | Per token (`per_token`) |

**Tip:**

**Choosing a version:** This Standard model is billed per output image (`per_image`) with no extra surcharge for grounding, thinking level, or media resolution, and supports explicit `task: "layer"` bitmap splitting, `1K`/`2K` editable layered SVG (`task: "svg_layering"`), and `1-14` image batch upscaling (`task: "upscale"`). Switch to [Gemini Nano Banana 3 Official](/docs/en/api-reference/images/gemini-nano-banana-3-official/generation) when you need **PNG binary mask local editing (`mask_url`)**, **depth/normal/segmentation maps**, **multi-turn continuation (`previous_task_id`)**, **`4K`/`8K` layered SVG**, or `grounding_metadata` search citation links in responses.

## Authentication

**Authorization (string, required)**

All requests require Bearer Token authentication. Obtain your access token from the [API Key Management Page](https://toapis.com/console/token) and include it in the request header:

  ```text
  Authorization: Bearer <token>
  ```


## Request Parameters

**model (string, required)**

Default: "gemini-nano-banana-3"

Platform image generation model name, fixed to `gemini-nano-banana-3`.

**prompt (string)**

Text description for image generation, editing, layer splitting, or layered SVG creation.

- Standard generation, reference image editing, and bitmap layering (`task: "layer"`): Required; must be non-empty after trimming leading and trailing whitespace
- Editable layered SVG (`task: "svg_layering"`): Required when `image_urls` is omitted; optional when `1-14` reference images are provided in `image_urls`
- Image upscaling (`task: "upscale"`): Must be omitted or empty; passing non-empty text returns `400`

**task (string)**

Allowed values: ["layer","upscale","svg_layering"]

Task mode (case-insensitive).

- Omit (default): Standard text-to-image generation or reference image editing
- `layer`: Bitmap layered generation and layer splitting mode. The model splits content into multiple independent bitmap images and returns all layers in `result.data`. Supports both text-to-layered generation (omitting `image_urls`) and image-to-layered splitting (`0-14` `image_urls`), along with `size` / `aspect_ratio`, `background`, `metadata.grounding`, `metadata.thinkingConfig.thinkingLevel`, `metadata.media_resolution`, and `1K`, `2K`, `4K`, or `8K` resolution (defaults to `1K`). `prompt` is required, `n` is fixed at `1`, and `output_format` does not support `jpeg` / `jpg`.
- `svg_layering`: Editable layered SVG generation mode supporting both text-to-SVG and image-to-SVG (`0-14` `image_urls`; `prompt` is required when no reference images are provided and optional when `image_urls` is supplied). Supports `1K` (default) and `2K` resolution (`4K` / `8K` are not supported), `size` / `aspect_ratio`, and `metadata.thinkingConfig.thinkingLevel`. `background` supports only `auto` / `opaque` (`transparent` is not supported), `metadata.media_resolution` supports only `high`, `output_format` must be omitted or `"svg"`, `metadata.grounding` is not supported, and `n` is fixed at `1`. Upon completion, `result.data` always returns `2` ordered items: item `1` is the vector SVG (`output_format: "svg"`) and item `2` is the PNG preview image (`output_format: "png"`, with `size`).
- `upscale`: Batch image upscaling mode. Requires omitting or leaving `prompt` empty and passing `1-14` image URLs in `image_urls`. Target resolution supports `2K` (default), `4K`, or `8K` (`1K` is not supported). `n` may be omitted, set to `1`, or set to match the number of `image_urls`. Top-level `output_format` (`png` / `jpeg` / `jpg`) is supported. The output automatically preserves the original aspect ratio; passing a non-`auto` `size` / `aspect_ratio` / `ratio` / `orientation`, `background`, `metadata.grounding`, `metadata.thinkingConfig`, or `metadata.media_resolution` returns `400`.

Model limits: Passing other unsupported values returns `400`. `task: "layer"` outputs multiple independent raster images, while `task: "svg_layering"` outputs an editable vector layered SVG and a PNG preview (up to `2K` on Standard; switch to `gemini-nano-banana-3-official` for `4K` / `8K` layered SVG).

**size (string)**

Default: "1:1"

Allowed values: ["auto","1:1","2:3","3:2","3:4","4:3","4:5","5:4","9:16","16:9","21:9","1:4","4:1","1:8","8:1"]

Output image aspect ratio. Defaults to `1:1`. Supported in standard generation, `task: "layer"`, and `task: "svg_layering"`.

- `auto`
- Standard ratios: `1:1`, `2:3`, `3:2`, `3:4`, `4:3`, `4:5`, `5:4`, `9:16`, `16:9`, `21:9`
- Ultra-wide and ultra-tall ratios: `1:4`, `4:1`, `1:8`, `8:1`

Model limits: `9:21` and explicit pixel dimensions (such as `1024x1024`) are not supported and return `400`. In `task: "upscale"` mode, the output automatically preserves the original image aspect ratio; omit `size` (or set it to `auto`) and do not specify a non-`auto` `size`, `aspect_ratio`, `ratio`, or `orientation` (passing one returns `400`).

Platform note: Compatible with top-level `aspect_ratio`. Passing conflicting explicit ratios in both `size` and `aspect_ratio` returns `400`.

**n (integer)**

Default: 1

Output image count parameter per request (must be an integer; do not pass the string `"1"`).

- Standard generation, reference image editing, `task: "layer"`, and `task: "svg_layering"`: Fixed at `1`; passing any other value returns `400` (if a standard generation/editing prompt triggers native multi-image output, all images are returned in `result.data` up to `30` images and billed per actual output image; `task: "layer"` determines actual layer count from content and returns all layers in `result.data`; `task: "svg_layering"` always returns `2` ordered items in `result.data`: the vector SVG and PNG preview)
- Batch upscaling (`task: "upscale"`): May be omitted, set to `1`, or set equal to the length of `image_urls` (`1-14`); passing a mismatched value returns `400`. All input images are upscaled in order and billed by delivered count.

**response_format (string)**

Default: "url"

Allowed values: ["url"]

Response output format. Defaults to `url`.

- `url` (default): Returns publicly accessible URLs for the generated files upon completion.

Platform limits: Only `url` is supported. Passing `b64_json` or any other value returns `400`.

**output_format (string)**

Allowed values: ["png","jpeg","jpg","svg"]

Output file format (case-insensitive). When omitted, the default format for the active mode is used.

- `png`: Lossless PNG format; supported in standard generation, `task: "layer"`, and `task: "upscale"`
- `jpeg` / `jpg`: JPEG format (`jpg` is automatically normalized to `jpeg`); supported in standard generation and `task: "upscale"`; unsupported when combined with `background: "transparent"` or `task: "layer"` (returns `400`)
- `svg`: Allowed only in `task: "svg_layering"` mode (in `task: "svg_layering"`, omit `output_format` or pass `svg`; passing `png` / `jpeg` / `jpg` returns `400`)

Model limits: `webp` and other formats are not supported and return `400`.

**image_urls (string[])**

Array of publicly accessible HTTP(S) image URL strings for reference editing, `task: "layer"` splitting, `task: "svg_layering"` image-to-SVG, or `task: "upscale"` batch upscaling.

- Standard editing and `task: "layer"` mode: Optional, `0-14` images; the reference image count does not represent the output image count
- Editable layered SVG mode (`task: "svg_layering"`): Optional, `0-14` images; when `1` or more reference images are provided, `prompt` may be omitted; when no reference images are provided, `prompt` is required
- Batch upscaling mode (`task: "upscale"`): Required, `1-14` images for simultaneous batch upscaling (passing an empty array or more than `14` images returns `400`)

Platform limits: Accepts only directly accessible public `http://` or `https://` image URLs (must not require login, embed credentials, or return HTML pages); rejects Base64, Data URI, and non-image files such as PDF or MP4. Maximum `20 MB` per image; supported formats: `.jpeg`, `.jpg`, `.png`, `.webp`. Upload local images via the [Upload Image API](/docs/en/api-reference/uploads/images) first.

  ```json
  ["https://example.com/reference.png"]
  ```


**background (string)**

Default: "auto"

Allowed values: ["auto","transparent","opaque"]

Background mode. Defaults to `auto`.

- `auto` (default): Automatically determined by the model; supported in standard generation, `task: "layer"`, and `task: "svg_layering"`
- `transparent`: Outputs a transparent background (RGBA PNG with alpha channel); supported in standard generation, reference cutouts, and `task: "layer"`; incompatible with `output_format: "jpeg"` / `"jpg"`, `task: "svg_layering"`, and `task: "upscale"`
- `opaque`: Outputs an opaque background; supported in standard generation, `task: "layer"`, and `task: "svg_layering"`

Model limits: Only `auto`, `transparent`, and `opaque` are supported (case-insensitive); passing other values returns `400`. `task: "svg_layering"` supports only `auto` and `opaque` (`transparent` returns `400`). `task: "upscale"` does not support `background` (passing it returns `400`).

**metadata (object)**

Additional configuration options.

**metadata**

**resolution (string)**

Default: "1K"

Allowed values: ["1K","2K","4K","8K"]

Output image resolution tier (case-insensitive; uppercase `K` is recommended). Defaults to `1K` in standard, `task: "layer"`, and `task: "svg_layering"` modes, and defaults to `2K` in `task: "upscale"` mode.

- `1K` (default): Standard HD output; supported in standard generation, editing, `task: "layer"`, and `task: "svg_layering"` (`task: "upscale"` rejects `1K` with `400`)
- `2K`: High-definition output, supported in all modes (default when omitted in `task: "upscale"`)
- `4K`: Ultra-HD output; supported in standard generation, editing, `task: "layer"`, and `task: "upscale"` (`task: "svg_layering"` rejects `4K` with `400`)
- `8K`: Maximum-resolution output; supported in standard generation, editing, `task: "layer"`, and `task: "upscale"` (`task: "svg_layering"` rejects `8K` with `400`); upscaling to `8K` in `task: "upscale"` requires a source image with at least `2,097,153` total pixels

Model limits: Only `1K`, `2K`, `4K`, and `8K` are supported; unsupported tiers such as `0.5K`, `512`, or `3K` return `400`. `task: "svg_layering"` supports only `1K` and `2K`. `task: "upscale"` supports only `2K` (default), `4K`, and `8K`; for `8K` upscaling, the source image must have total pixels `>= 2,097,153` (otherwise the request returns `400` with no charge). `8K` is a resolution tier request whose exact output pixel dimensions vary by aspect ratio and model output; inspect the delivered image file for exact dimensions.

Platform note: `metadata.resolution` is recommended. Non-conflicting top-level `resolution` and `image_size` are also accepted (defaulting to `1K` when omitted in standard, `task: "layer"`, and `task: "svg_layering"` modes, and `2K` in `task: "upscale"` mode); passing conflicting values across fields returns `400`.

**grounding (string)**

Default: "none"

Allowed values: ["none","web","image","web_image"]

Web search and image search grounding (case-insensitive). Defaults to `none`, with no extra surcharge.

- `none` (default): Disable search grounding
- `web`: Enable web search
- `image`: Enable image search
- `web_image`: Enable both web search and image search

Model limits: Supported only in standard generation and `task: "layer"`; unsupported in `task: "upscale"` and `task: "svg_layering"` (passing a non-`none` value returns `400`). Standard edition responses do not include `grounding_metadata` citation links; use `gemini-nano-banana-3-official` if citation metadata is required.

**thinkingConfig (object)**

Thinking configuration to control reasoning depth, with no extra surcharge. Supported in standard generation, `task: "layer"`, and `task: "svg_layering"`; unsupported in `task: "upscale"` (returns `400`). `includeThoughts` is not supported.

**thinkingConfig**

**thinkingLevel (string)**

Default: "auto"

Allowed values: ["min","medium","high","auto"]

Thinking intensity level (case-insensitive; accepts `minimal` as an alias for `min`). Defaults to `auto`.

- `auto` (default): Automatically chosen by the model
- `min`: Minimal thinking with lowest latency (accepts `minimal`)
- `medium`: Balanced quality and latency
- `high`: Deep reasoning for complex composition, typography, and detailed edits

**media_resolution (string)**

Allowed values: ["low","medium","high","ultra_high"]

Visual analysis fidelity for reference images (case-insensitive), with no extra surcharge.

- `low`: Low fidelity for faster processing
- `medium`: Medium fidelity
- `high`: High fidelity
- `ultra_high`: Ultra-high fidelity for fine text or dense details in reference images

Model limits: In `task: "svg_layering"` mode, only `high` is supported (passing other values returns `400`). Unsupported in `task: "upscale"` mode (returns `400`).

## Usage Limits

- **Model limits**:
  - Only the `14` aspect ratios listed above are supported; `9:21` and explicit pixel dimensions (such as `1024x1024`) are rejected with `400`. In `task: "upscale"` mode, the original aspect ratio is preserved automatically and non-`auto` `size`, `aspect_ratio`, `ratio`, or `orientation` values are rejected.
  - Only `1K`, `2K`, `4K`, and `8K` resolution tiers are supported; `0.5K`, `512`, and `3K` return `400`. `task: "svg_layering"` supports only `1K` (default) and `2K` (`4K` / `8K` are rejected). `task: "upscale"` supports only `2K` (default), `4K`, and `8K` (`1K` is rejected), and `8K` upscaling requires source images with total pixels `>= 2,097,153` (otherwise the request returns `400` with no charge). Exact pixel dimensions for `8K` outputs depend on the delivered file.
  - `n` is fixed at `1` for standard generation, reference editing, `task: "layer"` (both standard multi-image outputs and `task: "layer"` deliver all model-generated images up to a maximum delivery cap of `30` images per request), and `task: "svg_layering"` (always returns `2` ordered items: vector SVG + PNG preview). In `task: "upscale"` mode (`1-14` images), `n` may be omitted, set to `1`, or set equal to the length of `image_urls`.
- **Platform limits**:
  - Request body must use `application/json`; `multipart/form-data` uploads and `stream: true` are not supported.
  - `image_urls` accepts only directly downloadable public HTTP(S) image URLs (`.jpeg`, `.jpg`, `.png`, `.webp`, up to `20 MB` each): `0-14` images for standard editing, `task: "layer"`, and `task: "svg_layering"`, and `1-14` required images for `task: "upscale"`. Base64, Data URI, URLs with embedded credentials, and non-image inputs such as PDF or MP4 are rejected.
  - `response_format` supports only `url`; `b64_json` is rejected.
  - Conflict validation:
    - `task: "upscale"` rejects non-empty `prompt`, non-`auto` `size` / `aspect_ratio` / `ratio` / `orientation`, `background`, `1K` resolution, non-`none` `metadata.grounding`, `metadata.thinkingConfig`, `metadata.media_resolution`, or empty / `> 14` `image_urls` with `400`. Top-level `output_format` (`png` / `jpeg` / `jpg`) is supported.
    - `task: "svg_layering"` rejects `4K` / `8K` resolution, `background: "transparent"`, non-`none` `metadata.grounding`, `output_format` set to `png` / `jpeg` / `jpg` (only omitted or `svg` is allowed), `metadata.media_resolution` other than `high`, or omitting `prompt` when no `image_urls` are provided with `400`. `metadata.thinkingConfig.thinkingLevel` is supported.
    - `output_format: "jpeg"` / `"jpg"` cannot be combined with `background: "transparent"` or `task: "layer"` (returns `400`).
  - The standard edition does not support `layer_decomposition`, `layer_decomposition_options`, `metadata.safetySettings`, `metadata.systemInstruction`, `metadata.imageOutputOptions`, `metadata.personGeneration`, `metadata.thinkingConfig.includeThoughts`, `previous_task_id`, `mask_url`, or cross-model parameters (`output_compression`, `frame_count`, `frame_duration_ms`, `video_urls`, `audio_urls`), returning `400` if supplied. For binary mask local editing (`mask_url`), multi-turn conversation editing (`previous_task_id`), depth/normal/segmentation maps, `4K`/`8K` layered SVG, or `grounding_metadata` citation links, use `gemini-nano-banana-3-official`.

## Request Examples

Below are standalone, copy-paste-ready `cURL` examples for each capability. All features share the same endpoint `POST /v1/images/generations` (users in mainland China should replace `https://api.toapis.com` with `https://api.toapis.cn`).

### Text-to-Image

Omit `task`, describe the scene in `prompt`, and optionally set `size` (default `1:1`) and `metadata.resolution` (default `1K`; supports `1K`, `2K`, `4K`, `8K`) to generate a single image.

```bash
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "A blue origami crane resting on a light oak desk, soft morning light, no text",
  "size": "3:4",
  "n": 1,
  "response_format": "url",
  "metadata": {
    "resolution": "2K"
  }
}'
```

### 8K Ultra-HD Generation

Set `metadata.resolution` to `8K` for ultra-high-resolution output, ideal for posters and panoramic landscapes (for example with `21:9` or `16:9`). Actual pixel dimensions depend on the returned image file.

```bash
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "Panoramic sunrise over snow-capped mountains with a sea of clouds, ultra-fine textures",
  "size": "21:9",
  "n": 1,
  "response_format": "url",
  "metadata": {
    "resolution": "8K"
  }
}'
```

### Image-to-Image Reference Editing

Pass `1-14` publicly accessible HTTP(S) image URLs in `image_urls` and specify in `prompt` what to preserve or modify (such as changing the background, restyling materials, or compositing multiple references). Set `size` to `auto` to match the reference aspect ratio.

**Tip:**

The Standard model supports natural-language image editing and semantic adjustments. If you need **pixel-accurate local editing constrained by a binary PNG mask (`mask_url`)**, use [Gemini Nano Banana 3 Official](/docs/en/api-reference/images/gemini-nano-banana-3-official/generation).

```bash
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "Keep the main subject from the reference image and replace the background with a soft light-blue studio backdrop",
  "size": "auto",
  "n": 1,
  "response_format": "url",
  "image_urls": [
    "https://example.com/reference.png"
  ],
  "metadata": {
    "resolution": "2K"
  }
}'
```

### Transparent Background Generation

Set `background` to `transparent` to output an RGBA PNG with a native alpha channel for icons, stickers, and product assets. Supports pure text-to-image generation as well as `1-14` reference images in `image_urls` for generating or compositing transparent-background outputs.

```bash
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "A single red apple icon with crisp edges on a transparent background, no text",
  "size": "1:1",
  "n": 1,
  "background": "transparent",
  "response_format": "url",
  "metadata": {
    "resolution": "1K"
  }
}'
```

### Object Cutout

Pass `1-14` public images in `image_urls` with `"background": "transparent"` and specify in `prompt` which subject to isolate while removing surrounding objects and backgrounds to output a clean transparent RGBA PNG cutout; set `size` to `auto` to preserve the source aspect ratio.

```bash
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "Extract only the red espresso machine from the reference image onto a transparent background, keeping its original composition, lighting, and edge detail while removing shadows and other background objects",
  "size": "auto",
  "n": 1,
  "background": "transparent",
  "response_format": "url",
  "image_urls": [
    "https://example.com/kitchen-scene.jpg"
  ],
  "metadata": {
    "resolution": "2K"
  }
}'
```

### Layer Splitting: Text-to-Layers

Set `"task": "layer"` and describe the desired layer breakdown in `prompt` (such as background, main subject, and foreground layers). The model generates the scene and splits it into multiple standalone bitmap layers. Keep `n` fixed at `1` and pair with `"background": "transparent"` for clean alpha layers. When the task completes, iterate over the entire `result.data` array rather than reading only `result.data[0]`.

```bash
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "task": "layer",
  "prompt": "Generate a minimalist illustration split into separate layers: a blue sky with clouds background layer, a cute orange cat subject layer, and floating cherry blossom petals foreground layer",
  "size": "1:1",
  "n": 1,
  "background": "transparent",
  "response_format": "url",
  "metadata": {
    "resolution": "1K"
  }
}'
```

### Layer Splitting: Reference Image Decomposition

Combine `"task": "layer"` with `image_urls` (`1-14` public image URLs) and a splitting `prompt` to decompose an existing image into standalone background, subject, and foreground bitmap layers. Keep `n` at `1` and read all returned layers and their measured pixel `size` values from `result.data`. Billing settles by the actual number of output layers (4-layer deposit on submission, settled up to `30` layers). For **editable vector layered SVG**, use `task: "svg_layering"` below (supports `1K` / `2K`).

```bash
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "task": "layer",
  "prompt": "Split the reference image into separate background, main subject, and foreground element layers",
  "size": "auto",
  "n": 1,
  "background": "transparent",
  "response_format": "url",
  "image_urls": [
    "https://example.com/reference.png"
  ],
  "metadata": {
    "resolution": "2K"
  }
}'
```

### Editable Layered SVG Generation

Set `"task": "svg_layering"` to generate editable vector layered SVGs. Supports both text-to-SVG (`prompt` required) and image-to-SVG (`prompt` optional when `1-14` reference URLs are passed in `image_urls`). Supported resolutions are `1K` (default) and `2K` (`4K` / `8K` are not supported). `background` accepts only `auto` / `opaque` (`transparent` is rejected), `output_format` must be omitted or `"svg"`, `metadata.media_resolution` supports only `high`, `metadata.thinkingConfig.thinkingLevel` is supported, and `metadata.grounding` is not supported. Upon completion, `result.data` always returns `2` ordered items: item `1` is the vector SVG (`output_format: "svg"`) and item `2` is the PNG preview (`output_format: "png"`, with `size`).

```bash
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "task": "svg_layering",
  "prompt": "Minimalist specialty coffee festival poster with bold title AUTUMN ROAST 2026, clean vector badge, and warm cream background",
  "size": "3:4",
  "n": 1,
  "background": "opaque",
  "output_format": "svg",
  "response_format": "url",
  "metadata": {
    "resolution": "2K",
    "thinkingConfig": {
      "thinkingLevel": "high"
    }
  }
}'
```

### Batch Image Upscaling

Set `"task": "upscale"` to upscale `1-14` images without a prompt. Key rules: **omit or leave `prompt` empty**, pass `1-14` image URLs in `image_urls`, set `metadata.resolution` to `2K` (default), `4K`, or `8K` (`1K` is rejected; `8K` requires source images with `>= 2,097,153` total pixels, otherwise the request returns `400` with no charge), omit `n` or set it to `1` or the length of `image_urls`, and optionally set top-level `output_format` (`png` / `jpeg` / `jpg`). Do not pass non-`auto` `size`, `background`, `metadata.grounding`, `metadata.thinkingConfig`, or `metadata.media_resolution`.

```bash
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "task": "upscale",
  "image_urls": [
    "https://example.com/photo-1.png",
    "https://example.com/photo-2.jpg"
  ],
  "output_format": "png",
  "metadata": {
    "resolution": "4K"
  }
}'
```

### Grounding, Thinking Level, and Media Resolution

In standard generation and reference editing, you can enable web and image search grounding (`metadata.grounding`), tune reasoning depth (`metadata.thinkingConfig.thinkingLevel`), set reference image fidelity (`metadata.media_resolution`), and choose top-level `output_format` at no extra surcharge. Note that Standard edition responses do not return `grounding_metadata` citation links, and `output_format: "jpeg"` cannot be paired with `background: "transparent"` or `task: "layer"`.

```bash
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "Architectural night photography poster of Tokyo Skytree styled with the materials from the reference image",
  "size": "16:9",
  "n": 1,
  "output_format": "jpeg",
  "response_format": "url",
  "image_urls": [
    "https://example.com/style-ref.png"
  ],
  "metadata": {
    "resolution": "2K",
    "grounding": "web_image",
    "media_resolution": "ultra_high",
    "thinkingConfig": {
      "thinkingLevel": "high"
    }
  }
}'
```

## Response Fields

**id (string)**

Task ID used to query task status and final results.

**object (string)**

Always `generation.task`.

**model (string)**

Model ID used in the request (`gemini-nano-banana-3`).

**status (string)**

Task status: `queued`, `pending`, `in_progress`, `completed`, `failed`.

**progress (integer)**

Task progress percentage from `0` to `100`.

**created_at (integer)**

Task creation time as a Unix timestamp in seconds.

**metadata (object)**

Task metadata.

## Request Examples

```bash cURL
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "A blue origami crane resting on a light oak desk, soft morning light, no text",
  "size": "3:4",
  "n": 1,
  "response_format": "url",
  "metadata": {
    "resolution": "2K"
  }
}'
```

```bash cURL (8K)
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "Panoramic sunrise over snow-capped mountains with a sea of clouds, ultra-fine textures",
  "size": "21:9",
  "n": 1,
  "response_format": "url",
  "metadata": {
    "resolution": "8K"
  }
}'
```

```bash cURL (Image-to-Image)
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "Keep the main subject from the reference image and replace the background with a soft light-blue studio backdrop",
  "size": "auto",
  "n": 1,
  "response_format": "url",
  "image_urls": [
    "https://example.com/reference.png"
  ],
  "metadata": {
    "resolution": "2K"
  }
}'
```

```bash cURL (Transparent Background)
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "A single red apple icon with crisp edges on a transparent background, no text",
  "size": "1:1",
  "n": 1,
  "background": "transparent",
  "response_format": "url",
  "metadata": {
    "resolution": "1K"
  }
}'
```

```bash cURL (Object Cutout)
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "Extract only the red espresso machine from the reference image onto a transparent background, keeping its original composition, lighting, and edge detail while removing shadows and other background objects",
  "size": "auto",
  "n": 1,
  "background": "transparent",
  "response_format": "url",
  "image_urls": [
    "https://example.com/kitchen-scene.jpg"
  ],
  "metadata": {
    "resolution": "2K"
  }
}'
```

```bash cURL (Layered Generation)
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "task": "layer",
  "prompt": "Generate a minimalist illustration split into separate layers: a blue sky with clouds background layer, a cute orange cat subject layer, and floating cherry blossom petals foreground layer",
  "size": "1:1",
  "n": 1,
  "background": "transparent",
  "response_format": "url",
  "metadata": {
    "resolution": "1K"
  }
}'
```

```bash cURL (Image Layer Splitting)
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "task": "layer",
  "prompt": "Split the reference image into separate background, main subject, and foreground element layers",
  "size": "auto",
  "n": 1,
  "background": "transparent",
  "response_format": "url",
  "image_urls": [
    "https://example.com/reference.png"
  ],
  "metadata": {
    "resolution": "2K"
  }
}'
```

```bash cURL (Layered SVG)
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "task": "svg_layering",
  "prompt": "Minimalist specialty coffee festival poster with bold title AUTUMN ROAST 2026, clean vector badge, and warm cream background",
  "size": "3:4",
  "n": 1,
  "background": "opaque",
  "output_format": "svg",
  "response_format": "url",
  "metadata": {
    "resolution": "2K",
    "thinkingConfig": {
      "thinkingLevel": "high"
    }
  }
}'
```

```bash cURL (Batch Upscaling)
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "task": "upscale",
  "image_urls": [
    "https://example.com/photo-1.png",
    "https://example.com/photo-2.jpg"
  ],
  "output_format": "png",
  "metadata": {
    "resolution": "4K"
  }
}'
```

```bash cURL (Grounding & Thinking)
curl --request POST \
  --url https://api.toapis.com/v1/images/generations \
  --header 'Authorization: Bearer <token>' \
  --header 'Content-Type: application/json' \
  --data '{
  "model": "gemini-nano-banana-3",
  "prompt": "Architectural night photography poster of Tokyo Skytree styled with the materials from the reference image",
  "size": "16:9",
  "n": 1,
  "output_format": "jpeg",
  "response_format": "url",
  "image_urls": [
    "https://example.com/style-ref.png"
  ],
  "metadata": {
    "resolution": "2K",
    "grounding": "web_image",
    "media_resolution": "ultra_high",
    "thinkingConfig": {
      "thinkingLevel": "high"
    }
  }
}'
```

```python Python
import requests

response = requests.post(
    "https://api.toapis.com/v1/images/generations",
    headers={
        "Authorization": "Bearer <token>",
        "Content-Type": "application/json",
    },
    json={
        "model": "gemini-nano-banana-3",
        "prompt": "A blue origami crane resting on a light oak desk, soft morning light, no text",
        "size": "3:4",
        "n": 1,
        "response_format": "url",
        "metadata": {
            "resolution": "2K",
        },
    },
)
response.raise_for_status()
task = response.json()
print(task["id"])
```

```javascript JavaScript
const response = await fetch('https://api.toapis.com/v1/images/generations', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer <token>',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    model: 'gemini-nano-banana-3',
    prompt: 'A blue origami crane resting on a light oak desk, soft morning light, no text',
    size: '3:4',
    n: 1,
    response_format: 'url',
    metadata: {
      resolution: '2K'
    }
  })
});

if (!response.ok) {
  throw new Error(await response.text());
}
const task = await response.json();
console.log(task.id);
```


## Response Examples

```json 200
{
  "id": "tsk_img_abc123def456",
  "object": "generation.task",
  "model": "gemini-nano-banana-3",
  "status": "queued",
  "progress": 0,
  "created_at": 1703884800,
  "metadata": {}
}
```


## Query Results

The `id` in the submission response is the task ID. Poll the [Image Task Status API](/docs/en/api-reference/tasks/image-status) to retrieve the task status and final image URLs. Read the output image URLs from `result.data` once `status` is `completed`; note that a status query can return HTTP `200` even when the task itself has `status: "failed"`, so always rely on the JSON `status` field. See [Task Webhooks](/docs/en/api-reference/webhooks/task-webhooks) for asynchronous callbacks.

- In standard mode (when a prompt triggers native multi-image output) and `task: "layer"` mode, the model may output multiple independent images, and `result.data` returns every output image with its public `url` and measured pixel `size`. Iterate over the entire `result.data` array rather than reading only `result.data[0]`.
- In `task: "svg_layering"` mode, `result.data` always returns `2` ordered items: item `1` (`result.data[0]`) is the editable vector SVG (`output_format: "svg"`) and item `2` (`result.data[1]`) is the PNG preview image (`output_format: "png"`, with measured pixel `size`).
- In `task: "upscale"` mode, `result.data` returns all upscaled images (`1-14` items) in input order with their public `url` and measured pixel `size`, preserving each original aspect ratio. Iterate over the entire `result.data` array.
- When `metadata.grounding` is enabled, Standard edition responses do not include `grounding_metadata` citation links.
- Once settled, the task query response returns `usage` as `{"charge_type": "per_image", "results": n}` (where `n` is the actual number of delivered output images) along with the confirmed charge in `billing`.

## Billing

This model uses per-delivered-image (`per_image`) billing tiered by output resolution (`1K`, `2K`, `4K`, `8K`; omitting resolution defaults to `1K` in standard, `task: "layer"`, and `task: "svg_layering"` modes, and to `2K` in `task: "upscale"` mode), with **separate pricing for standard generation, `task: "upscale"` upscaling, and `task: "layer"` layered requests**. Enabling `metadata.grounding`, `metadata.thinkingConfig.thinkingLevel`, or `metadata.media_resolution` incurs **no extra surcharge**:

- **Standard generation / reference editing (omit `task`)**: Pre-authorizes **1 image** at the standard tier unit price on submit and settles by the actual delivered output count `n` upon completion—if your prompt triggers native multi-image output (`n > 1`), the additional images are automatically charged at the standard unit price (up to `30` images per request). Text-to-image generation and reference image editing share the same price per tier with no extra charge for input reference images.
- **Editable layered SVG (`task: "svg_layering"`)**: Supports `1K` (default) and `2K` tiers, **pre-authorized and settled at `2` images for the selected resolution tier** (`2x` the tier unit price). Input reference images incur no extra charge.
- **Batch image upscaling (`task: "upscale"`)**: Billed at dedicated upscale unit prices per output resolution tier (`2K` default, `4K`, `8K`; `1K` is not supported), **pre-authorizing by the input `image_urls` count (`1-14`) and settling by actual delivered count**, with no extra charge for input images. For `8K` upscaling, source images below `2,097,153` total pixels return `400` with no charge.
- **Bitmap layered generation / splitting (`task: "layer"`)**: Pre-authorizes a deposit for **4 images** at the layered unit price upon submission, and settles upon completion based on the actual delivered output image count `n` - if `n < 4`, the unused difference is automatically refunded; if `n > 4`, the additional difference is automatically charged (maximum delivery cap of `30` images per request). Input reference images incur no extra charge.
- **Refunds & usage**: Failed tasks are automatically refunded in full. Settled task queries return `usage` (`{"charge_type": "per_image", "results": n}`) and `billing` (`status: "settled"`). Query current rates with the same API key via `GET /v1/pricing?model=gemini-nano-banana-3` (append `&region=cn` for mainland China or `&region=global` for international) or check your console pricing. See [actual cost and task usage](/docs/en/api-reference/account/pricing/actual-cost).
