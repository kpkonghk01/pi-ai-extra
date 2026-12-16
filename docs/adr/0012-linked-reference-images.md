# ADR 0012: Take Linked references in Image kit, behind a Reference host allow-list

- Status: Accepted
- Date: 2026-12-11
- Related: [ADR 0006](0006-image-kit-package.md), [DATA-4780](https://hk01-digital.atlassian.net/browse/DATA-4780)

## Context

Image kit's `ImagePart` takes only `inlineData`, and `prepare()` refuses a reference that is not a base64 data URL. So every consumer sends image bytes in its request, even when the image already has a public link.

data-gen-ai-portal (DATA-4780) shows the cost:

- CMS editors pick images that already sit in the media library behind a CDN, but the CMS has to encode them as base64 in a JSON body.
- That body passes a Next.js proxy that buffers at most 10 MB, so the portal caps a message's reference images at 7 MB in total.
- A Gem with built-in reference images (a channel's logo, a layout template) would read each image from S3 and upload it to the provider again on every turn.

The provider packages already take https links. Only Image kit stands in the way.

- ToAPIs' and KIE's task APIs take only URLs. Their packages upload an inline image to the provider first, then pass the provider's link. A link the caller gives goes to the provider as is.
- The Google package downloads a link and sends the image inline.

The server fetches a link in two places: the Google package's reference download, and any check Image kit makes before a turn. Two facts bear on that:

- **Redirects:** `internal`'s download follows redirects (fetch's default), so a host the application allows could redirect it anywhere.
- **Presigned links:** an S3 presigned link is signed for GET, so a HEAD request on it fails with 403.

## Decision

Image kit 0.6.0 takes a Linked reference wherever it takes an Inline reference.

- **Part.** `ImagePart` gains `fileData: { fileUri, mimeType? }`, Gemini's name for a linked part, beside `inlineData`. Parts of both kinds mix in prompt order.
- **Reference host allow-list.** `ImageClientConfig.referenceHosts: readonly string[] | "any"`:
  - Unset or empty: every Linked reference is refused, so an application opts in.
  - A list: exact hostnames only.
  - `"any"`: every host, for an application that takes links from anywhere, such as another site's Open Graph image.

  Whatever the setting, a link must be `https:`, name a host (never an IP address) and use the default port. Image kit enforces the list. The provider packages do not, and trust their caller as before.
- **Probe.** Before any provider call, Image kit fetches each Linked reference with `GET` and `Range: bytes=0-31`, and does not follow redirects. The response must meet three conditions:
  - It is a 200 or a 206.
  - The first bytes identify a type in the model's `acceptedMimeTypes`. This reads the image itself, so it does not depend on the `content-type` header.
  - The size (the `Content-Range` total, else `Content-Length`) is no more than the model's `maxInlineBytes`.

  Image kit cancels the body once it has the headers and those bytes. It probes every Linked reference, whatever the provider, so it needs no record of which providers take links.
- **Hand-off.** A Linked reference reaches its provider package as the https link.
  - ToAPIs and KIE pass it to the provider.
  - The Google package downloads it. Image kit tells it not to follow redirects for that download, through a new option whose default keeps the package's current behaviour. Downloads of results are unchanged.
- **Errors.** Every problem Image kit finds with a Linked reference is `invalid_reference` (HTTP 400), before any provider call. For a host that is not allowed, the message names the host. A link that changes after the probe fails later, with the provider package's error: for example, Google's refused redirect is `http` with the 3xx status.
- **Size.** `maxInlineBytes` caps a Linked reference too. `ImageModelView` exposes it as `maxReferenceBytes`, so a consumer can check an image before sending it.

## Considered options

- **The allow-list in the provider packages** (in `internal`'s reference resolution). Rejected: every application that calls a package directly would then have to pass a list as well.
- **An allow-list only for the links the server fetches.** Rejected: one rule for every link is simpler to reason about. It also keeps a caller from making a provider fetch arbitrary content in the application's name.
- **A HEAD probe.** Rejected: an S3 presigned GET link answers HEAD with 403.
- **No probe.** Rejected: ToAPIs refuses some types, such as AVIF, which a CMS media library holds, only after the task exists. By then the task may be billed.
- **Image kit downloads every link and sends it inline.** Rejected: ToAPIs and KIE would lose the point of a link, and the catalogue does not record which providers take links.
- **A `"*"` entry in the host list.** Rejected in favour of `"any"`: a list such as `["*", "cdn.example.com"]` reads two ways.
- **Following redirects and checking each hop's host.** Rejected for now: a refused redirect costs only a different link, and checking each hop needs the allow-list wherever the download runs.

## Consequences

- **Existing applications keep working unchanged.** No Linked reference can reach Image kit today, and the default allow-list refuses them.
- **Smaller requests:** a consumer can send links to images it already hosts. Its request body stops carrying them, and ToAPIs and KIE skip the upload.
- **One extra request per link:** each Linked reference costs a small ranged GET before the turn. For Google, the full download still follows.
- **The risk an application takes with `"any"`:** the server then fetches links its users choose.
  - These rules keep plain-http endpoints and redirects out of reach: https with certificate checks, no IP addresses and no redirects. Cloud metadata endpoints, which serve plain http, fall in that group.
  - What remains is a public hostname that the server's DNS resolves to an internal https service holding a valid certificate for that name. An application that chooses `"any"` accepts that risk.
- **Releases:**
  - the google package, a minor version, for the redirect option;
  - image-kit 0.6.0, whose google peer range rises to that version.

  toapis and kie are unchanged.
