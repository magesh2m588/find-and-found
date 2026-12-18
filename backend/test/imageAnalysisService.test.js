const assert = require('node:assert/strict');
const fs = require('fs/promises');
const path = require('path');
const { randomUUID } = require('crypto');
const { test } = require('node:test');
const {
  cosineSimilarity,
  analyseImage,
  extractImageCharacteristics,
  ImageInferenceError
} = require('../services/imageAnalysisService');
const { ensureFoundItemEmbedding } = require('../services/itemEmbeddingService');

test('cosine similarity compares equal, orthogonal and incompatible embeddings', () => {
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([1, 0], [1]), null);
  assert.equal(cosineSimilarity([0, 0], [1, 0]), null);
});

test('pixel analysis estimates dominant photo colour and composition', () => {
  const image = {
    rgb: () => ({
      data: new Uint8ClampedArray(Array(4).fill([220, 20, 20]).flat()),
      width: 2,
      height: 2,
      channels: 3
    })
  };
  const characteristics = extractImageCharacteristics(image);

  assert.equal(characteristics.mainColour, 'red');
  assert.deepEqual(characteristics.secondaryColours, []);
  assert.equal(characteristics.shape, 'square photo composition');
  assert.equal(characteristics.dominantColourHistogram.reduce((sum, value) => sum + value, 0), 1);
  assert.equal(characteristics.visualCharacteristics.aspectRatio, 1);
});

test('invalid image paths fail explicitly without loading the model', async () => {
  await assert.rejects(
    analyseImage('missing-local-image.jpg'),
    error => error instanceof ImageInferenceError && error.status === 400 && error.code === 'invalid_image'
  );
});

test('found-item embeddings are saved once and reused for the same model', async () => {
  const filename = `embedding-test-${randomUUID()}.jpg`;
  const imagePath = path.join(__dirname, '..', 'uploads', filename);
  const item = {
    _id: 'found-item-id',
    imageUrl: `/uploads/${filename}`,
    imageEmbedding: [0.1],
    imageEmbeddingModel: 'old-model'
  };
  let inferenceCount = 0;
  let updateCount = 0;
  await fs.writeFile(imagePath, Buffer.from('image placeholder'));
  try {
    const dependencies = {
      modelId: 'local-clip',
      analyseImage: async () => {
        inferenceCount++;
        return {
          embedding: [0.25, 0.75],
          embeddingModel: 'local-clip',
          characteristics: {
            mainColour: 'black',
            secondaryColours: [],
            shape: 'square photo composition',
            features: ['square photo composition'],
            dominantColourHistogram: [1, ...Array(11).fill(0)],
            visualCharacteristics: { aspectRatio: 1, brightness: 0.1, edgeDensity: 0.2 }
          }
        };
      },
      updateOne: async (filter, update) => {
        updateCount++;
        assert.deepEqual(filter, { _id: 'found-item-id' });
        assert.deepEqual(update.$set.imageEmbedding, [0.25, 0.75]);
        assert.deepEqual(update.$set['imageAnalysis.dominantColourHistogram'], [1, ...Array(11).fill(0)]);
      }
    };
    const first = await ensureFoundItemEmbedding(item, 2, dependencies);
    const second = await ensureFoundItemEmbedding(item, 2, {
      ...dependencies,
      analyseImage: async () => { throw new Error('Stored vectors should be reused'); },
      updateOne: async () => { throw new Error('Stored vectors should not be written again'); }
    });

    assert.deepEqual(first, [0.25, 0.75]);
    assert.deepEqual(second, first);
    assert.equal(item.imageEmbeddingModel, 'local-clip');
    assert.equal(inferenceCount, 1);
    assert.equal(updateCount, 1);
  } finally {
    await fs.unlink(imagePath);
  }
});

test('existing Found-item embeddings backfill photo analysis without running CLIP again', async () => {
  const filename = `visual-analysis-test-${randomUUID()}.jpg`;
  const imagePath = path.join(__dirname, '..', 'uploads', filename);
  const histogram = [0.6, 0.4, ...Array(10).fill(0)];
  const characteristics = {
    mainColour: 'black',
    secondaryColours: ['white'],
    shape: 'portrait photo composition',
    features: ['portrait photo composition'],
    dominantColourHistogram: histogram,
    visualCharacteristics: { aspectRatio: 0.6, brightness: 0.2, edgeDensity: 0.3 }
  };
  const item = {
    _id: 'found-item-id',
    imageUrl: `/uploads/${filename}`,
    imageEmbedding: [0.25, 0.75],
    imageEmbeddingModel: 'local-clip'
  };
  let updateCount = 0;
  await fs.writeFile(imagePath, Buffer.from('image placeholder'));
  try {
    const result = await ensureFoundItemEmbedding(item, 2, {
      modelId: 'local-clip',
      analyseImage: async () => { throw new Error('A compatible stored embedding should be reused'); },
      analyseImageCharacteristics: async () => characteristics,
      updateOne: async (_filter, update) => {
        updateCount++;
        assert.equal(update.$set.imageEmbedding, undefined);
        assert.deepEqual(update.$set['imageAnalysis.dominantColourHistogram'], histogram);
      }
    });

    assert.deepEqual(result, [0.25, 0.75]);
    assert.equal(item.imageAnalysis.mainColour, 'black');
    assert.equal(updateCount, 1);
  } finally {
    await fs.unlink(imagePath);
  }
});
