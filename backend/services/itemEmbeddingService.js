const fs = require('fs/promises');
const path = require('path');
const Item = require('../models/Item');
const {
  analyseImage,
  analyseImageCharacteristics,
  getEmbeddingModelId,
  ImageInferenceError
} = require('./imageAnalysisService');

function isValidEmbedding(embedding, dimensions) {
  return Array.isArray(embedding) &&
    embedding.length === dimensions &&
    embedding.every(Number.isFinite);
}

function hasVisualCharacteristics(analysis) {
  const histogram = analysis?.dominantColourHistogram;
  const visual = analysis?.visualCharacteristics;
  return Array.isArray(histogram) &&
    histogram.length === 12 &&
    histogram.every(value => Number.isFinite(value) && value >= 0 && value <= 1) &&
    Math.abs(histogram.reduce((sum, value) => sum + value, 0) - 1) < 0.01 &&
    Number.isFinite(visual?.aspectRatio) && visual.aspectRatio > 0 &&
    Number.isFinite(visual?.brightness) && visual.brightness >= 0 && visual.brightness <= 1 &&
    Number.isFinite(visual?.edgeDensity) && visual.edgeDensity >= 0 && visual.edgeDensity <= 1;
}

function getImageAnalysisUpdate(modelId, characteristics) {
  return {
    'imageAnalysis.provider': 'local',
    'imageAnalysis.model': modelId,
    'imageAnalysis.mainColour': characteristics.mainColour,
    'imageAnalysis.secondaryColours': characteristics.secondaryColours,
    'imageAnalysis.shape': characteristics.shape,
    'imageAnalysis.features': characteristics.features,
    'imageAnalysis.dominantColourHistogram': characteristics.dominantColourHistogram,
    'imageAnalysis.visualCharacteristics': characteristics.visualCharacteristics
  };
}

function setImageCharacteristics(item, modelId, characteristics) {
  item.imageAnalysis = {
    ...(item.imageAnalysis || {}),
    provider: 'local',
    model: modelId,
    ...characteristics
  };
}

async function ensureFoundItemEmbedding(item, dimensions, dependencies = {}) {
  const modelId = dependencies.modelId || getEmbeddingModelId();
  const embeddingIsValid = item.imageEmbeddingModel === modelId && isValidEmbedding(item.imageEmbedding, dimensions);
  if (embeddingIsValid && hasVisualCharacteristics(item.imageAnalysis)) {
    return item.imageEmbedding;
  }

  if (typeof item.imageUrl !== 'string' || !item.imageUrl.startsWith('/uploads/')) {
    throw new ImageInferenceError('The found report does not reference a local uploaded image.', 400, 'found_image_missing');
  }
  const filename = path.basename(item.imageUrl);
  if (!filename || filename === '.' || filename === path.sep) {
    throw new ImageInferenceError('The found report image path is invalid.', 400, 'found_image_missing');
  }
  const imagePath = path.join(__dirname, '..', 'uploads', filename);
  try {
    await fs.access(imagePath);
  } catch {
    throw new ImageInferenceError('The found report image file is missing from local storage.', 400, 'found_image_missing');
  }

  const updateItem = dependencies.updateOne || Item.updateOne.bind(Item);
  const update = { $set: {} };
  let embedding = item.imageEmbedding;
  let characteristics = item.imageAnalysis;
  if (!embeddingIsValid) {
    const embedImage = dependencies.analyseImage || analyseImage;
    const result = await embedImage(imagePath);
    if (result.embeddingModel !== modelId || !isValidEmbedding(result.embedding, dimensions)) {
      throw new ImageInferenceError('The local CLIP model returned an incompatible embedding for this found item.', 503, 'invalid_embedding');
    }
    embedding = result.embedding;
    characteristics = result.characteristics || await (dependencies.analyseImageCharacteristics || analyseImageCharacteristics)(imagePath);
    update.$set.imageEmbedding = embedding;
    update.$set.imageEmbeddingModel = result.embeddingModel;
  } else if (!hasVisualCharacteristics(characteristics)) {
    characteristics = await (dependencies.analyseImageCharacteristics || analyseImageCharacteristics)(imagePath);
  }
  Object.assign(update.$set, getImageAnalysisUpdate(modelId, characteristics));
  await updateItem({ _id: item._id }, update);

  if (!embeddingIsValid) {
    item.imageEmbedding = embedding;
    item.imageEmbeddingModel = modelId;
  }
  setImageCharacteristics(item, modelId, characteristics);
  return embedding;
}

module.exports = { ensureFoundItemEmbedding };
