# Google - Nano Banana 3

## OpenAPI Specification

```yaml
openapi: 3.0.1
info:
  title: ''
  description: ''
  version: 1.0.0
paths:
  /api/v1/jobs/createTask:
    post:
      summary: Google - Nano Banana 3
      deprecated: false
      description: >-
        Generate and edit images with Nano Banana 3, Google's image generation
        and editing model. Send only a `prompt` for text-to-image, or add
        reference images in `image_input` for image-to-image. The model uses the
        parameter `"model": "nano-banana-3"`.


        ## Capabilities


        - Text-to-image and image editing with up to 14 reference images
        (`image_input`)

        - Output from 1K up to 8K (`resolution`)

        - Transparent PNG assets with a real alpha channel (`background`)

        - A video as reference, from a public YouTube link or a video file
        (`video_url`)

        - Mask editing that changes only the white area of a mask (`mask_url`)

        - Output as JPEG, PNG, or WebP (`output_format`)


        ## Video Reference


        Set `video_url` to a video for the model to draw from: a public YouTube
        link (`youtube.com` or `youtu.be`), or the URL of an MP4, MOV, or WebM
        file (up to 100 MB and 10 minutes; the file must include duration
        information). `video_url` can be used together with `image_input` to
        combine a video with reference images. Longer videos take a few minutes
        to process.


        ## Mask Editing


        To change only part of an image, put the image to edit first in
        `image_input` and pass a mask in `mask_url`:


        - The mask is a PNG with the same width and height as the first image in
        `image_input`

        - white = editable area, black = keep

        - `aspect_ratio` must be `auto`

        - `mask_url` cannot be used together with `background` set to
        `transparent` or `opaque`, or with `video_url`

        - With a mask, `image_input` takes up to 13 images; the images after the
        first are used as references


        ## Output


        Each task returns one image, in `resultJson.resultUrls` (see Get Task
        Details or the callback).


        `output_format` sets the file format. With the default `auto` the image
        is usually a JPEG, and a PNG when `background` is `transparent`; `png`
        and `webp` return that format, and `jpg` and `jpeg` both return a JPEG.
        With a transparent background, use `png` or `webp` (WebP keeps the
        transparency). With `auto`, read the file type from the returned file
        instead of assuming a fixed extension.


        ## Query Task Status


        After submitting a task, use the unified query endpoint to check
        progress and retrieve results:


        <Card title="Get Task Details" icon="lucide-list-checks"
        href="/market/common/get-task-detail">
          Learn how to query task status and retrieve generation results
        </Card>


        ::: tip[]

        For production use, we recommend using the `callBackUrl` parameter to
        receive automatic notifications when generation completes, rather than
        polling the status endpoint.

        :::


        ## Related Resources


        <CardGroup cols={2}>
          <Card title="Market Overview" icon="lucide-store" href="/market/quickstart">
            Explore all available models
          </Card>
          <Card title="Common API" icon="lucide-cog" href="/common-api/get-account-credits">
            Check credits and account usage
          </Card>
        </CardGroup>
      operationId: nano-banana-3
      tags:
        - docs/en/Market/Image    Models/Google
      parameters: []
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required:
                - model
                - input
              properties:
                model:
                  type: string
                  description: |-
                    The model name to use for this task. Required field.

                    - Must be `nano-banana-3` for this endpoint
                  enum:
                    - nano-banana-3
                  default: nano-banana-3
                  examples:
                    - nano-banana-3
                callBackUrl:
                  type: string
                  format: uri
                  description: >-
                    The URL to receive task completion updates. Optional but
                    recommended for production use.


                    - System will POST task status and results to this URL when
                    the task completes

                    - Callback includes generated content URLs and task
                    information

                    - Your callback endpoint should accept POST requests with
                    JSON payload containing results

                    - Alternatively, use the Get Task Details endpoint to poll
                    task status

                    - To ensure callback security, see [Webhook Verification
                    Guide](/common-api/webhook-verification) for signature
                    verification implementation
                  examples:
                    - https://your-domain.com/api/callback
                input:
                  type: object
                  description: Input parameters for the task
                  required:
                    - prompt
                  properties:
                    prompt:
                      type: string
                      maxLength: 20000
                      description: >-
                        Text instructions for the image to generate or the edit
                        to make. Required.


                        - Up to 20,000 characters

                        - Describe the subject, scene, style, and any text to
                        render in the image; for edits, say what to change and
                        what to keep

                        - Edits such as recoloring by color value or changing
                        fonts are also described in the prompt


                        Related parameters:

                        - `image_input`: refer to reference images by their
                        order, for example "the first image" or "Image 2"
                    image_input:
                      type: array
                      items:
                        type: string
                        format: uri
                      maxItems: 14
                      default: []
                      description: >-
                        URLs of reference images to edit, combine, or draw from.
                        Optional; leave it empty for text-to-image.


                        - Up to 14 images: up to 10 object images reproduced
                        with high fidelity and up to 4 character images for
                        character consistency

                        - Accepted types: JPEG, PNG, WEBP; max 50 MB per file

                        - Pass file URLs (after upload), not file contents

                        - Default: `[]`


                        Related parameters:

                        - `background`: when `background` is `transparent` or
                        `opaque`, only PNG and JPEG reference images are
                        accepted

                        - `mask_url`: with a mask, the first image is the one to
                        edit and up to 13 images are accepted

                        - `video_url`: can be used together with `image_input`
                    aspect_ratio:
                      type: string
                      enum:
                        - '1:1'
                        - '2:3'
                        - '3:2'
                        - '1:4'
                        - '4:1'
                        - '3:4'
                        - '4:3'
                        - '4:5'
                        - '5:4'
                        - '1:8'
                        - '8:1'
                        - '9:16'
                        - '16:9'
                        - '21:9'
                        - auto
                      default: auto
                      description: >-
                        Aspect ratio of the output image. Optional.


                        - `auto`: follows the input image's aspect ratio when an
                        input image is provided; otherwise 1:1

                        - Standard ratios: `1:1`, `2:3`, `3:2`, `3:4`, `4:3`,
                        `4:5`, `5:4`, `9:16`, `16:9`, `21:9`

                        - Extra-tall and extra-wide ratios: `1:4`, `4:1`, `1:8`,
                        `8:1`

                        - Default: `auto`


                        Related parameters:

                        - `mask_url`: must be `auto` when `mask_url` is set
                    resolution:
                      type: string
                      enum:
                        - 1K
                        - 2K
                        - 4K
                        - 8K
                      default: 1K
                      description: >-
                        Resolution tier of the output image. Optional.


                        - `1K`: 1024×1024 at 1:1

                        - `2K`: 2048×2048 at 1:1

                        - `4K`: 4096×4096 at 1:1

                        - `8K`: 8192×8192 at 1:1

                        - Tiers are defined by pixel area, so other aspect
                        ratios keep about the same area (for example, 16:9 at 8K
                        is 10880×6120)

                        - Use an uppercase `K`

                        - Default: `1K`

                        - Higher tiers take longer to generate
                    background:
                      type: string
                      enum:
                        - auto
                        - transparent
                        - opaque
                      default: auto
                      description: >-
                        Background of the output image. Optional.


                        - `auto`: the model decides the background

                        - `transparent`: keeps only the subject on a fully
                        transparent background and returns a PNG with an alpha
                        channel (a WebP when `output_format` is `webp`)

                        - `opaque`: a solid, non-transparent background

                        - Default: `auto`

                        - The file format follows `output_format`: with the
                        default `auto`, `transparent` returns a PNG and other
                        cases usually a JPEG. With `auto`, read the file type
                        from the returned file instead of assuming a fixed
                        extension

                        - Use `transparent` for product images, icons, stickers,
                        and other assets you place on your own designs; use
                        `opaque` when the result must have a solid background,
                        for example when placing a transparent subject into a
                        new scene

                        - With `transparent`, describe only the subject in the
                        prompt and leave out background words such as
                        "checkerboard" or "white background"


                        Related parameters:

                        - `image_input`: when `background` is `transparent` or
                        `opaque`, reference images must be PNG or JPEG

                        - `output_format`: with a transparent background, use
                        `png` or `webp`

                        - `mask_url`: `transparent` and `opaque` cannot be used
                        together with `mask_url`
                    video_url:
                      type: string
                      format: uri
                      description: >-
                        URL of a reference video for the model to draw from.
                        Optional.


                        - A public YouTube link (`youtube.com` or `youtu.be`;
                        the video must be public), or the URL of a video file

                        - Video files: MP4, MOV, or WebM; max 100 MB and 10
                        minutes; the file must include duration information

                        - Must be an `http` or `https` URL

                        - Longer videos take a few minutes to process


                        Related parameters:

                        - `image_input`: can be used together with `video_url`
                        (video plus reference images)

                        - `mask_url`: cannot be used together with `video_url`
                    mask_url:
                      type: string
                      format: uri
                      description: >-
                        URL of a mask image, to change only part of the image.
                        Optional.


                        - PNG only, max 50 MB, with the same width and height as
                        the first image in `image_input`

                        - white = editable area, black = keep

                        - Requires `image_input`: the first image is the one to
                        edit; any others are used as references

                        - Sizes are compared as the image is displayed; for
                        phone photos, use the displayed orientation

                        - Must be an `http` or `https` URL


                        Related parameters:

                        - `image_input`: up to 13 images when `mask_url` is set

                        - `aspect_ratio`: must be `auto` when `mask_url` is set

                        - `background`: cannot be `transparent` or `opaque` when
                        `mask_url` is set

                        - `video_url`: cannot be used together with `mask_url`
                    output_format:
                      type: string
                      enum:
                        - auto
                        - png
                        - jpeg
                        - jpg
                        - webp
                      default: auto
                      description: >-
                        File format of the output image. Optional.


                        - `auto`: usually a JPEG; a PNG when `background` is
                        `transparent`

                        - `png`, `webp`: return the image in that format

                        - `jpg` and `jpeg` both return a JPEG

                        - Default: `auto`


                        Related parameters:

                        - `background`: with a transparent background, use `png`
                        or `webp` (WebP keeps the transparency)
                  x-apidog-orders:
                    - prompt
                    - image_input
                    - aspect_ratio
                    - resolution
                    - background
                    - video_url
                    - mask_url
                    - output_format
                  x-apidog-ignore-properties: []
              x-apidog-orders:
                - model
                - callBackUrl
                - input
              x-apidog-ignore-properties: []
            example:
              model: nano-banana-3
              callBackUrl: https://your-domain.com/api/callback
              input:
                prompt: >-
                  A hand-drawn travel map of a small coastal town at golden
                  hour: winding cobblestone streets, a lighthouse on the cliff,
                  fishing boats in the harbor, and a decorative compass rose in
                  the lower corner. Title the map 'Harbor Lane' in elegant serif
                  lettering.
                image_input: []
                aspect_ratio: '4:3'
                resolution: 2K
                background: auto
      responses:
        '200':
          description: Request successful.
          content:
            application/json:
              schema:
                type: object
                required:
                  - data
                properties:
                  code:
                    type: integer
                    description: >-
                      Status code of the request. The HTTP status is 200 even
                      when the request fails, so always check this field: 200
                      means success; any other value means the request failed
                      and msg describes the reason. Common values: 401 invalid
                      or missing API key; 402 insufficient credits; 429 rate
                      limit exceeded; 422 or 500 the request could not be
                      processed (read msg and check your parameters before
                      retrying).
                    enum:
                      - 200
                      - 401
                      - 402
                      - 404
                      - 422
                      - 429
                      - 433
                      - 455
                      - 500
                      - 501
                      - 505
                  msg:
                    type: string
                    description: Response message, error description upon failure
                    examples:
                      - success
                  data:
                    type: object
                    required:
                      - taskId
                    properties:
                      taskId:
                        type: string
                        description: >-
                          The task ID can be used with the "Get Task Details"
                          endpoint to query the task status.
                        examples:
                          - 7f3c2a9e5b1d4c8fa6e0b2d9c4a1f357
                    x-apidog-orders:
                      - taskId
                    x-apidog-ignore-properties: []
                x-apidog-orders:
                  - code
                  - msg
                  - data
                x-apidog-ignore-properties: []
              example:
                code: 200
                msg: success
                data:
                  taskId: 7f3c2a9e5b1d4c8fa6e0b2d9c4a1f357
          headers: {}
          x-apidog-name: Success
        '500':
          description: Server error.
          content:
            application/json:
              schema:
                type: object
                properties:
                  code:
                    type: integer
                    description: >-
                      Response status code


                      - **200**: Success - Request has been processed
                      successfully

                      - **401**: Unauthorized - Authentication credentials are
                      missing or invalid

                      - **402**: Insufficient Credits - Account does not have
                      enough credits to perform the operation

                      - **404**: Not Found - The requested resource or endpoint
                      does not exist

                      - **408**: Timeout - No result has been returned for over
                      10 minutes.

                      - **422**: Validation Error - The request parameters
                      failed validation checks

                      - **429**: Rate Limited - Request limit has been exceeded
                      for this resource

                      - **455**: Service Unavailable - System is currently
                      undergoing maintenance

                      - **500**: Server Error - An unexpected error occurred
                      while processing the request

                      - **501**: Generation Failed - Content generation task
                      failed

                      - **505**: Feature Disabled - The requested feature is
                      currently disabled
                  msg:
                    type: string
                    description: Response message, error description when failed
                  data:
                    type: object
                    properties: {}
                    x-apidog-orders: []
                    x-apidog-ignore-properties: []
                x-apidog-orders:
                  - code
                  - msg
                  - data
                required:
                  - code
                  - msg
                  - data
                x-apidog-ignore-properties: []
              example:
                code: 500
                msg: >-
                  Server Error - An unexpected error occurred while processing
                  the request
                data: null
          headers: {}
          x-apidog-name: Error
      security:
        - BearerAuth: []
          x-apidog:
            required: true
            schemeGroups:
              - id: _K68pFi7DJw9f1w8M0nIP
                schemeIds:
                  - BearerAuth
            use:
              id: _K68pFi7DJw9f1w8M0nIP
      callbacks:
        onImageGenerated:
          '{$request.body#/callBackUrl}':
            post:
              summary: Image Generation Callback
              description: Sent when the task succeeds or fails.
              requestBody:
                required: true
                content:
                  application/json:
                    schema:
                      type: object
                      properties:
                        code:
                          type: integer
                          description: >-
                            200: success. 501: failure; see data.failCode and
                            data.failMsg.
                          enum:
                            - 200
                            - 501
                        msg:
                          type: string
                          description: Status message
                          example: Playground task completed successfully.
                        data:
                          type: object
                          properties:
                            taskId:
                              type: string
                              description: Task ID
                              example: 7f3c2a9e5b1d4c8fa6e0b2d9c4a1f357
                            model:
                              type: string
                              description: Model used for the task
                              example: nano-banana-3
                            state:
                              type: string
                              enum:
                                - success
                                - fail
                              description: Task status
                              example: success
                            param:
                              type: string
                              description: >-
                                Parameters submitted when creating the task, in
                                JSON string format
                              example: >-
                                {"input":"{\"prompt\":\"A hand-drawn travel map
                                of a small coastal town at golden hour: winding
                                cobblestone streets, a lighthouse on the cliff,
                                fishing boats in the harbor, and a decorative
                                compass rose in the lower corner. Title the map
                                'Harbor Lane' in elegant serif
                                lettering.\",\"image_input\":[],\"aspect_ratio\":\"4:3\",\"resolution\":\"2K\",\"background\":\"auto\"}","callBackUrl":"https://your-domain.com/api/callback","model":"nano-banana-3"}
                            resultJson:
                              type: string
                              description: >-
                                Result in JSON string format. Present only when
                                state is success. After parsing, resultUrls
                                contains the generated image; each task returns
                                one image. The file format follows
                                output_format: with the default auto, the image
                                is a PNG when background is transparent and
                                usually a JPEG otherwise.
                              example: >-
                                {"resultUrls":["https://example.com/results/nb3-harbor-lane-map.jpg"]}
                            completeTime:
                              type: integer
                              format: int64
                              description: >-
                                Task completion time, represented as a Unix
                                timestamp in milliseconds
                            createTime:
                              type: integer
                              format: int64
                              description: >-
                                Task creation time, represented as a Unix
                                timestamp in milliseconds
                            costTime:
                              type: integer
                              description: >-
                                Processing time in seconds. Present on both
                                success and failure callbacks.
                            creditsConsumed:
                              type: number
                              format: double
                              description: >-
                                Credits consumed by the task; 0 for failed
                                tasks.
                            updateTime:
                              type: integer
                              format: int64
                              description: >-
                                Use completeTime as the completion time;
                                updateTime may equal createTime.
                            failCode:
                              type: string
                              description: >-
                                Failure code, a numeric string such as "400" or
                                "500". Present only when state is fail.
                              example: '500'
                            failMsg:
                              type: string
                              description: Failure reason. Present only when state is fail.
                              example: <error detail>
                    examples:
                      success:
                        summary: Success
                        value:
                          code: 200
                          msg: Playground task completed successfully.
                          data:
                            taskId: 7f3c2a9e5b1d4c8fa6e0b2d9c4a1f357
                            model: nano-banana-3
                            state: success
                            param: >-
                              {"input":"{\"prompt\":\"A hand-drawn travel map of
                              a small coastal town at golden hour: winding
                              cobblestone streets, a lighthouse on the cliff,
                              fishing boats in the harbor, and a decorative
                              compass rose in the lower corner. Title the map
                              'Harbor Lane' in elegant serif
                              lettering.\",\"image_input\":[],\"aspect_ratio\":\"4:3\",\"resolution\":\"2K\",\"background\":\"auto\"}","callBackUrl":"https://your-domain.com/api/callback","model":"nano-banana-3"}
                            resultJson: >-
                              {"resultUrls":["https://example.com/results/nb3-harbor-lane-map.jpg"]}
                      failure:
                        summary: Failure
                        value:
                          code: 501
                          msg: Playground task failed.
                          data:
                            taskId: 7f3c2a9e5b1d4c8fa6e0b2d9c4a1f357
                            model: nano-banana-3
                            state: fail
                            param: >-
                              {"input":"{\"prompt\":\"A hand-drawn travel map of
                              a small coastal town at golden hour: winding
                              cobblestone streets, a lighthouse on the cliff,
                              fishing boats in the harbor, and a decorative
                              compass rose in the lower corner. Title the map
                              'Harbor Lane' in elegant serif
                              lettering.\",\"image_input\":[],\"aspect_ratio\":\"4:3\",\"resolution\":\"2K\",\"background\":\"auto\"}","callBackUrl":"https://your-domain.com/api/callback","model":"nano-banana-3"}
                            failCode: '500'
                            failMsg: <error detail>
                            creditsConsumed: 0
              responses:
                '200':
                  description: Callback received successfully
      x-apidog-folder: docs/en/Market/Image    Models/Google
      x-apidog-status: released
      x-run-in-apidog: https://app.apidog.com/web/project/1184766/apis/api-48214922-run
components:
  schemas: {}
  securitySchemes:
    BearerAuth:
      type: bearer
      scheme: bearer
      bearerFormat: API Key
      description: >-
        All API requests require a Bearer Token. Add the header `Authorization:
        Bearer YOUR_API_KEY` to authenticate requests.
    BearerAuth1:
      type: bearer
      scheme: bearer
      bearerFormat: API Key
      description: >-
        所有 API 请求都需要 Bearer Token。请在请求头中添加 `Authorization: Bearer YOUR_API_KEY`
        进行身份验证。
servers:
  - url: https://api.kie.ai
    description: 正式环境
security:
  - BearerAuth: []
    x-apidog:
      schemeGroups:
        - id: kn8M4YUlc5i0A0179ezwx
          schemeIds:
            - BearerAuth
      required: true
      use:
        id: kn8M4YUlc5i0A0179ezwx
      scopes:
        kn8M4YUlc5i0A0179ezwx:
          BearerAuth: []

```
