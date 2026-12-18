const router = require('express').Router();
const fs = require('fs/promises');
const { body, validationResult } = require('express-validator');
const Item = require('../models/Item');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { scoreMatch } = require('../services/matchingService');
const { analyseImage } = require('../services/imageAnalysisService');

const validateItem = [
  body('title').trim().isLength({ min: 2, max: 120 }),
  body('description').trim().isLength({ min: 10, max: 2000 }),
  body('type').isIn(['Lost', 'Found']),
  body('category').trim().notEmpty(),
  body('location').trim().isLength({ min: 2, max: 180 }),
  body('date').isISO8601()
];

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 12));
    const filter = { status: { $ne: 'Inactive' } };
    if (req.query.type) filter.type = req.query.type;
    if (req.query.category) filter.category = req.query.category;
    if (req.query.location) filter.location = { $regex: req.query.location, $options: 'i' };
    if (req.query.search) {
      const terms = req.query.search.trim();
      filter.$or = [
        { title: { $regex: terms, $options: 'i' } },
        { description: { $regex: terms, $options: 'i' } },
        { location: { $regex: terms, $options: 'i' } }
      ];
    }
    if (req.query.status) filter.status = req.query.status;
    if (req.query.from || req.query.to) {
      filter.date = {};
      if (req.query.from) filter.date.$gte = new Date(req.query.from);
      if (req.query.to) filter.date.$lte = new Date(req.query.to);
    }
    const [items, total] = await Promise.all([
      Item.find(filter).select('-contactDetails -resolvedBy -resolvedAt -resolutionNotes -approvedClaimId').populate('owner', 'name').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Item.countDocuments(filter)
    ]);
    res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.post('/', protect, upload.single('image'), validateItem, async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ message: 'Please check the submitted details', errors: errors.array() });
    const itemData = {
      title: req.body.title,
      description: req.body.description,
      type: req.body.type,
      category: req.body.category,
      location: req.body.location,
      date: req.body.date,
      contactDetails: req.body.contactDetails || '',
      owner: req.user._id,
      imageUrl: req.file ? `/uploads/${req.file.filename}` : ''
    };
    if (req.file) {
      const imageResult = await analyseImage(req.file.path);
      itemData.imageAnalysis = {
        provider: 'local',
        model: imageResult.embeddingModel,
        ...imageResult.characteristics
      };
      itemData.imageEmbedding = imageResult.embedding;
      itemData.imageEmbeddingModel = imageResult.embeddingModel;
    }
    const item = await Item.create(itemData);

    const oppositeType = item.type === 'Lost' ? 'Found' : 'Lost';
    const candidates = await Item.find({ type: oppositeType, status: { $nin: ['Returned', 'Inactive'] }, _id: { $ne: item._id } }).limit(100);
    for (const candidate of candidates) {
      const match = scoreMatch(item.type === 'Lost' ? item : candidate, item.type === 'Found' ? item : candidate);
      if (match.score >= 45) {
        await Notification.create({
          userId: candidate.owner,
          title: 'Possible item match found',
          message: `A ${item.type.toLowerCase()} report may match "${item.title}" (${match.score}% similarity).`,
          type: 'match'
        });
      }
    }
    res.status(201).json({ item });
  } catch (error) {
    if (Number.isInteger(error.status)) {
      if (req.file) {
        try {
          await fs.unlink(req.file.path);
        } catch (cleanupError) {
          if (cleanupError.code !== 'ENOENT') console.error('Unable to remove failed image upload:', cleanupError);
        }
      }
      return res.status(error.status).json({ message: error.message, code: error.code });
    }
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id).select('-contactDetails -resolvedBy -resolvedAt -resolutionNotes -approvedClaimId').populate('owner', 'name');
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json({ item });
  } catch (error) { next(error); }
});

router.get('/:id/matches', protect, async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });
    if (item.status === 'Returned' || item.status === 'Inactive') return res.json({ matches: [] });
    const opposite = await Item.find({ type: item.type === 'Lost' ? 'Found' : 'Lost', status: { $nin: ['Returned', 'Inactive'] }, _id: { $ne: item._id } }).select('-contactDetails -resolvedBy -resolvedAt -resolutionNotes -approvedClaimId').populate('owner', 'name').limit(100);
    const matches = opposite.map(candidate => {
      const match = scoreMatch(item.type === 'Lost' ? item : candidate, item.type === 'Found' ? item : candidate);
      return { item: candidate, score: match.score, reasons: match.reasons };
    }).filter(match => match.score > 0).sort((a, b) => b.score - a.score);
    res.json({ matches });
  } catch (error) { next(error); }
});

router.put('/:id', protect, upload.single('image'), validateItem, async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ message: 'Please check the submitted details', errors: errors.array() });
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });
    if (item.owner.toString() !== req.user._id.toString() && req.user.role !== 'admin') return res.status(403).json({ message: 'You cannot modify this report' });
    ['title', 'description', 'type', 'category', 'location', 'date', 'contactDetails'].forEach(field => {
      if (req.body[field] !== undefined) item[field] = req.body[field];
    });
    if (req.file) {
      const imageResult = await analyseImage(req.file.path);
      item.imageUrl = `/uploads/${req.file.filename}`;
      item.imageAnalysis = {
        provider: 'local',
        model: imageResult.embeddingModel,
        ...imageResult.characteristics
      };
      item.imageEmbedding = imageResult.embedding;
      item.imageEmbeddingModel = imageResult.embeddingModel;
    }
    await item.save();
    res.json({ item });
  } catch (error) {
    if (Number.isInteger(error.status)) {
      if (req.file) {
        try {
          await fs.unlink(req.file.path);
        } catch (cleanupError) {
          if (cleanupError.code !== 'ENOENT') console.error('Unable to remove failed image upload:', cleanupError);
        }
      }
      return res.status(error.status).json({ message: error.message, code: error.code });
    }
    next(error);
  }
});

router.delete('/:id', protect, async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });
    if (item.owner.toString() !== req.user._id.toString() && req.user.role !== 'admin') return res.status(403).json({ message: 'You cannot delete this report' });
    item.status = 'Inactive';
    await item.save();
    res.json({ message: 'Report removed' });
  } catch (error) { next(error); }
});

module.exports = router;
