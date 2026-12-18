const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const Claim = require('../models/Claim');
const Item = require('../models/Item');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

router.post('/', protect, [
  body('itemId').isMongoId(),
  body('message').trim().isLength({ min: 10, max: 1500 }),
  body('lostItemId').optional({ checkFalsy: true }).isMongoId(),
  body('identifyingDetails').optional({ checkFalsy: true }).trim().isLength({ max: 1500 }),
  body('matchScore').optional({ checkFalsy: true }).isFloat({ min: 0, max: 100 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ message: 'Please provide a clear claim description' });
    const item = await Item.findById(req.body.itemId);
    if (!item) return res.status(404).json({ message: 'Item not found' });
    if (item.status === 'Returned') return res.status(400).json({ message: 'This item has already been returned' });
    if (await Claim.findOne({ itemId: item._id, claimantId: req.user._id, status: { $in: ['Pending', 'Under Verification', 'Approved'] } })) {
      return res.status(409).json({ message: 'An active claim already exists for this item' });
    }
    const lostItemId = req.body.lostItemId && req.body.lostItemId !== '' ? req.body.lostItemId : null;
    const claim = await Claim.create({
      itemId: item._id,
      claimantId: req.user._id,
      claimantName: req.user.name,
      claimantEmail: req.user.email,
      message: req.body.message,
      identifyingDetails: req.body.identifyingDetails || '',
      lostItemId,
      matchScore: Number.isFinite(Number(req.body.matchScore)) ? Number(req.body.matchScore) : null
    });
    item.status = 'Claim Pending';
    await item.save();
    await Notification.create({ userId: item.owner, title: 'New ownership claim', message: `${req.user.name} submitted a claim for "${item.title}".`, type: 'claim' });
    const admins = await User.find({ role: 'admin' }).select('_id');
    await Notification.insertMany(admins.map(admin => ({
      userId: admin._id,
      title: 'New claim requires review',
      message: `${req.user.name} submitted a claim for "${item.title}".`,
      type: 'claim'
    })));
    res.status(201).json({ claim });
  } catch (error) { next(error); }
});

router.get('/my', protect, async (req, res, next) => {
  try {
    const claims = await Claim.find({ claimantId: req.user._id }).populate('itemId', 'title imageUrl status type').sort({ createdAt: -1 });
    res.json({ claims });
  } catch (error) { next(error); }
});

router.get('/:id', protect, async (req, res, next) => {
  try {
    const claim = await Claim.findById(req.params.id).populate('itemId', 'title imageUrl status owner');
    if (!claim) return res.status(404).json({ message: 'Claim not found' });
    const itemOwner = claim.itemId?.owner?.toString();
    if (claim.claimantId.toString() !== req.user._id.toString() && itemOwner !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'You cannot view this claim' });
    }
    res.json({ claim });
  } catch (error) { next(error); }
});

router.patch('/:id/cancel', protect, async (req, res, next) => {
  try {
    const claim = await Claim.findById(req.params.id);
    if (!claim) return res.status(404).json({ message: 'Claim not found' });
    if (claim.claimantId.toString() !== req.user._id.toString()) return res.status(403).json({ message: 'You cannot cancel this claim' });
    if (claim.status !== 'Pending') return res.status(400).json({ message: 'Only pending claims can be cancelled' });
    claim.status = 'Rejected';
    await claim.save();
    res.json({ claim });
  } catch (error) { next(error); }
});

module.exports = router;
