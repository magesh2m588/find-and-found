# FindIt backend

## Local CLIP image matching

Image matching runs inside the Node.js backend using Transformers.js and the public `Xenova/clip-vit-base-patch32` ONNX model. CPU inference is selected; no API token, paid inference provider, cloud inference endpoint, or GPU is used. The model weights are downloaded from the public Hugging Face model repository on first inference and cached under `backend/.cache/transformers`.

Install dependencies and configure the backend:

```powershell
cd backend
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Set `MONGO_URI`, `JWT_SECRET`, and `CLIENT_URL` in `.env`. Keep the local image settings:

```dotenv
IMAGE_ANALYSIS_PROVIDER=local
LOCAL_IMAGE_EMBEDDING_MODEL=Xenova/clip-vit-base-patch32
LOCAL_IMAGE_MODEL_CACHE=.cache/transformers
```

Start the backend with `npm run dev`. The first image upload downloads the quantized model, so allow network access to the public model repository and enough disk space for the cached weights. Later inferences use the local cache.

Found- and Lost-item images are embedded when their reports are created and stored on the MongoDB item, alongside approximate dominant-photo-colour and composition characteristics. Smart Match requires only a Lost-item image; an optional category filters the candidate set but does not affect scores. It compares the image against every eligible active Found report with a photograph, reuses compatible stored embeddings, and generates and saves embeddings and visual characteristics for older Found reports as needed. Results are ranked with CLIP cosine as the primary signal (85%), plus pixel-colour histogram (10%) and photo composition (5%). Only candidates with at least 45% CLIP similarity are returned. Colour estimates describe the whole photograph and may reflect its background or lighting.

## Tests

Run unit tests:

```powershell
npm test
```

Compare actual Lost, Found, and unrelated photos with the real local model:

```powershell
npm run test:local-image -- "C:\path\to\lost.jpg" "C:\path\to\found.jpg" "C:\path\to\unrelated.jpg"
```

The script exits unsuccessfully unless the Lost/Found cosine similarity is higher than the unrelated-image similarity.
