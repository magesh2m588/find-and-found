const router = require('express').Router();
const fs = require('fs/promises');
const Item = require('../models/Item');
const upload = require('../middleware/upload');
const { protect } = require('../middleware/auth');
const {
  analyseImage,
  cosineSimilarity,
  getEmbeddingModelId,
  ImageInferenceError
} = require('../services/imageAnalysisService');
const { ensureFoundItemEmbedding } = require('../services/itemEmbeddingService');
const { scoreImageMatch } = require('../services/matchingService');

const MIN_CLIP_SIMILARITY = 45;

router.post('/analyse', protect, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Please select an image', code: 'missing_image' });

    let category = '';
    if (req.body?.category !== undefined && req.body.category !== '') {
      if (typeof req.body.category !== 'string' || req.body.category.trim().length > 80) {
        throw new ImageInferenceError('Choose a valid category filter.', 400, 'invalid_category');
      }
      category = req.body.category.trim();
    }

    const queryResult = await analyseImage(req.file.path);
    const candidateFilter = {
      type: 'Found',
      status: 'Active',
      caseStatus: { $ne: 'Rectified' },
      returnedToOwner: { $ne: true },
      imageUrl: { $exists: true, $nin: ['', null] }
    };
    if (category) candidateFilter.category = category;

    const candidates = await Item.find(candidateFilter).select('+imageEmbedding');
    const modelId = getEmbeddingModelId();
    const matches = [];
    const warnings = [];
    let comparedCount = 0;

    for (const item of candidates) {
      try {
        const foundEmbedding = await ensureFoundItemEmbedding(item, queryResult.embedding.length, { modelId });
        const clipCosineSimilarity = cosineSimilarity(queryResult.embedding, foundEmbedding);
        if (clipCosineSimilarity === null) {
          warnings.push(`Skipped "${item.title}": its stored image embedding is invalid.`);
          continue;
        }
        comparedCount++;
        const imageMatch = scoreImageMatch(queryResult.characteristics, item.imageAnalysis, clipCosineSimilarity);
        if (imageMatch.clipSimilarity >= MIN_CLIP_SIMILARITY) {
          const itemData = item.toObject();
          delete itemData.imageEmbedding;
          delete itemData.imageEmbeddingModel;
          delete itemData.imageAnalysis;
          matches.push({ item: itemData, ...imageMatch });
        }
      } catch (error) {
        if (error.code === 'invalid_image' || error.code === 'found_image_missing') {
          warnings.push(`Skipped "${item.title}": ${error.message}`);
          continue;
        }
        throw error;
      }
    }

    matches.sort((left, right) =>
      right.visualSimilarity - left.visualSimilarity ||
      right.clipSimilarity - left.clipSimilarity
    );

    res.json({
      analysis: {
        provider: 'local',
        model: queryResult.embeddingModel,
        vectorDimensions: queryResult.embedding.length,
        categoryFilter: category || null,
        minimumClipSimilarity: MIN_CLIP_SIMILARITY
      },
      comparedCount,
      warnings,
      matches
    });
  } catch (error) {
    if (Number.isInteger(error.status)) {
      return res.status(error.status).json({ message: error.message, code: error.code });
    }
    next(error);
  } finally {
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') console.error('Unable to remove Smart Match upload:', cleanupError);
      }
    }
  }
});

module.exports = router;
