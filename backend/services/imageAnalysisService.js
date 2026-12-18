const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const MODEL_ID = process.env.LOCAL_IMAGE_EMBEDDING_MODEL || 'Xenova/clip-vit-base-patch32';
const COLOUR_BUCKETS = ['black', 'white', 'gray', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink', 'brown'];
let transformersPromise;
let imagePipelinePromise;

class ImageInferenceError extends Error {
  constructor(message, status = 503, code = 'image_inference_failed') {
    super(message);
    this.name = 'ImageInferenceError';
    this.status = status;
    this.code = code;
  }
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return null;
  let dot = 0, left = 0, right = 0;
  for (let i = 0; i < a.length; i++) {
    if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) return null;
    dot += a[i] * b[i];
    left += a[i] * a[i];
    right += b[i] * b[i];
  }
  if (!left || !right) return null;
  const similarity = dot / (Math.sqrt(left) * Math.sqrt(right));
  return Number.isFinite(similarity) ? Math.max(-1, Math.min(1, similarity)) : null;
}

function getTransformers() {
  if (!transformersPromise) {
    transformersPromise = import('@huggingface/transformers').catch(error => {
      transformersPromise = null;
      throw new ImageInferenceError(`Could not load Transformers.js: ${error.message}`, 503, 'runtime_load_failed');
    });
  }
  return transformersPromise;
}

function getImagePipeline(transformers) {
  if (!imagePipelinePromise) {
    const cacheDirectory = path.resolve(
      __dirname,
      '..',
      process.env.LOCAL_IMAGE_MODEL_CACHE || '.cache/transformers'
    );
    transformers.env.cacheDir = cacheDirectory;
    transformers.env.allowRemoteModels = true;
    transformers.env.useFSCache = true;
    transformers.env.backends.onnx.wasm.numThreads = Math.max(1, Math.min(4, os.cpus().length));

    imagePipelinePromise = transformers.pipeline(
      'image-feature-extraction',
      MODEL_ID,
      { device: 'cpu', dtype: 'q8' }
    ).catch(error => {
      imagePipelinePromise = null;
      throw new ImageInferenceError(
        `Could not load local CLIP model "${MODEL_ID}". Check network access for its first download and available disk space. ${error.message}`,
        503,
        'model_load_failed'
      );
    });
  }
  return imagePipelinePromise;
}

function classifyColour(red, green, blue) {
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  if (maximum < 45) return 'black';
  if (minimum > 220) return 'white';
  if (maximum - minimum < 24) return 'gray';

  const delta = maximum - minimum;
  let hue;
  if (maximum === red) hue = 60 * (((green - blue) / delta) % 6);
  else if (maximum === green) hue = 60 * ((blue - red) / delta + 2);
  else hue = 60 * ((red - green) / delta + 4);
  if (hue < 0) hue += 360;

  if (hue < 15 || hue >= 345) return 'red';
  if (hue < 40) return maximum < 150 ? 'brown' : 'orange';
  if (hue < 70) return 'yellow';
  if (hue < 160) return 'green';
  if (hue < 200) return 'cyan';
  if (hue < 260) return 'blue';
  if (hue < 300) return 'purple';
  return 'pink';
}

function extractImageCharacteristics(image) {
  const rgbImage = image.rgb();
  const { data, width, height, channels } = rgbImage;
  const counts = Array(COLOUR_BUCKETS.length).fill(0);
  const sampleWidth = Math.min(64, width);
  const sampleHeight = Math.min(64, height);
  const luminance = [];
  let brightnessTotal = 0;
  let sampleCount = 0;

  for (let sampleY = 0; sampleY < sampleHeight; sampleY++) {
    const y = Math.floor(sampleY * height / sampleHeight);
    for (let sampleX = 0; sampleX < sampleWidth; sampleX++) {
      const x = Math.floor(sampleX * width / sampleWidth);
      const offset = (y * width + x) * channels;
      const red = data[offset];
      const green = data[offset + 1];
      const blue = data[offset + 2];
      const light = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
      counts[COLOUR_BUCKETS.indexOf(classifyColour(red, green, blue))]++;
      brightnessTotal += light;
      luminance.push(light);
      sampleCount++;
    }
  }

  let edgeCount = 0;
  let edgeTotal = 0;
  for (let y = 0; y < sampleHeight; y++) {
    for (let x = 0; x < sampleWidth; x++) {
      const index = y * sampleWidth + x;
      if (x + 1 < sampleWidth) {
        edgeTotal++;
        if (Math.abs(luminance[index] - luminance[index + 1]) >= 0.12) edgeCount++;
      }
      if (y + 1 < sampleHeight) {
        edgeTotal++;
        if (Math.abs(luminance[index] - luminance[index + sampleWidth]) >= 0.12) edgeCount++;
      }
    }
  }

  const rankedColours = COLOUR_BUCKETS
    .map((colour, index) => ({ colour, count: counts[index] }))
    .filter(entry => entry.count > 0)
    .sort((left, right) => right.count - left.count);
  const aspectRatio = width / height;
  const shape = aspectRatio < 0.88 ? 'portrait photo composition'
    : aspectRatio > 1.12 ? 'landscape photo composition'
      : 'square photo composition';
  const brightness = brightnessTotal / sampleCount;
  const edgeDensity = edgeTotal ? edgeCount / edgeTotal : 0;
  const brightnessDescription = brightness < 0.32 ? 'dark overall appearance'
    : brightness > 0.72 ? 'bright overall appearance'
      : 'balanced overall brightness';
  const detailDescription = edgeDensity < 0.12 ? 'low visual detail'
    : edgeDensity > 0.32 ? 'high visual detail'
      : 'moderate visual detail';

  return {
    mainColour: rankedColours[0]?.colour || '',
    secondaryColours: rankedColours.slice(1, 3).map(entry => entry.colour),
    shape,
    features: [shape, brightnessDescription, detailDescription],
    dominantColourHistogram: counts.map(count => count / sampleCount),
    visualCharacteristics: { aspectRatio, brightness, edgeDensity }
  };
}

async function readImage(filePath, transformers) {
  try {
    return await transformers.RawImage.read(filePath);
  } catch {
    throw new ImageInferenceError('The uploaded file is not a valid, supported image.', 400, 'invalid_image');
  }
}

async function analyseImageCharacteristics(filePath) {
  const transformers = await getTransformers();
  const image = await readImage(filePath, transformers);
  return extractImageCharacteristics(image);
}

async function analyseImage(filePath) {
  if ((process.env.IMAGE_ANALYSIS_PROVIDER || 'local') !== 'local') {
    throw new ImageInferenceError('Image matching is configured for local inference. Set IMAGE_ANALYSIS_PROVIDER=local.', 503, 'local_mode_required');
  }
  if (!filePath) {
    throw new ImageInferenceError('Please select a valid image.', 400, 'missing_image');
  }

  let stats;
  try {
    stats = await fs.stat(filePath);
  } catch {
    throw new ImageInferenceError('The uploaded image could not be read.', 400, 'invalid_image');
  }
  if (!stats.isFile() || !stats.size || stats.size > 5 * 1024 * 1024) {
    throw new ImageInferenceError('The image must be a non-empty JPG, PNG or WebP file no larger than 5 MB.', 400, 'invalid_image');
  }

  const transformers = await getTransformers();
  const image = await readImage(filePath, transformers);
  let characteristics;
  try {
    characteristics = extractImageCharacteristics(image);
  } catch (error) {
    throw new ImageInferenceError(`Image characteristics could not be calculated: ${error.message}`, 400, 'invalid_image');
  }

  const extractor = await getImagePipeline(transformers);
  let output;
  try {
    output = await extractor(image);
  } catch (error) {
    throw new ImageInferenceError(`Local CLIP image inference failed: ${error.message}`, 503, 'image_inference_failed');
  }

  const vector = output?.data ? Array.from(output.data) : [];
  if (!vector.length || vector.some(value => !Number.isFinite(value))) {
    throw new ImageInferenceError('The local CLIP model returned an invalid image embedding.', 503, 'invalid_embedding');
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (!norm) {
    throw new ImageInferenceError('The local CLIP model returned an empty image embedding.', 503, 'invalid_embedding');
  }

  return {
    embedding: vector.map(value => value / norm),
    embeddingModel: MODEL_ID,
    characteristics
  };
}

module.exports = {
  analyseImage,
  analyseImageCharacteristics,
  extractImageCharacteristics,
  cosineSimilarity,
  getEmbeddingModelId: () => MODEL_ID,
  ImageInferenceError
};
