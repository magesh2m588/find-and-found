const router = require('express').Router();
const { protect, adminOnly } = require('../middleware/auth');
const User = require('../models/User');
const Item = require('../models/Item');
const Claim = require('../models/Claim');
const Activity = require('../models/Activity');
const Notification = require('../models/Notification');
const ReturnHistory = require('../models/ReturnHistory');
const { body, validationResult } = require('express-validator');

router.use(protect, adminOnly);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function currentProblemFilter() {
  return {
    status: { $ne: 'Inactive' },
    returnedToOwner: { $ne: true },
    $and: [
      { $or: [{ caseStatus: 'Current' }, { caseStatus: { $exists: false } }] },
      { status: { $ne: 'Returned' } }
    ]
  };
}

function rectifiedProblemFilter() {
  return {
    $or: [
      { caseStatus: 'Rectified' },
      { returnedToOwner: true },
      { status: 'Returned' }
    ]
  };
}

async function closeProblem({ itemId, claimId, adminId, handoverDate, resolutionNotes }) {
  const session = await Item.startSession();
  let closedItem;
  try {
    await session.withTransaction(async () => {
      const item = await Item.findById(itemId).session(session);
      if (!item) {
        const error = new Error('Problem not found');
        error.status = 404;
        throw error;
      }
      if (!['Lost', 'Found'].includes(item.type)) {
        const error = new Error('Only Lost or Found reports can be closed');
        error.status = 400;
        throw error;
      }
      if (item.caseStatus === 'Rectified' || item.returnedToOwner || ['Returned', 'Inactive'].includes(item.status)) {
        const error = new Error('This problem is already rectified');
        error.status = 409;
        throw error;
      }

      const claimFilter = {
        _id: claimId,
        status: 'Approved',
        reviewedBy: { $ne: null }
      };
      if (item.type === 'Found') claimFilter.itemId = item._id;
      else claimFilter.lostItemId = item._id;
      const claim = await Claim.findOne(claimFilter).populate('claimantId', 'name email').session(session);
      if (!claim) {
        const error = new Error('A reviewed, approved claim linked to this report is required');
        error.status = 400;
        throw error;
      }
      if (item.type === 'Lost' && item.owner.toString() !== claim.claimantId._id.toString()) {
        const error = new Error('The approved claimant does not own this lost-item report');
        error.status = 400;
        throw error;
      }
      if (await ReturnHistory.exists({ claimId: claim._id }).session(session)) {
        const error = new Error('Return history already exists for this claim');
        error.status = 409;
        throw error;
      }

      const foundItem = await Item.findOne({ _id: claim.itemId, type: 'Found' }).session(session);
      if (!foundItem) {
        const error = new Error('The approved claim is not linked to an available found-item report');
        error.status = 400;
        throw error;
      }
      let lostItem = null;
      if (claim.lostItemId) {
        lostItem = await Item.findOne({ _id: claim.lostItemId, type: 'Lost', owner: claim.claimantId._id }).session(session);
        if (!lostItem) {
          const error = new Error('The linked lost report does not belong to the verified claimant');
          error.status = 400;
          throw error;
        }
        if (lostItem.caseStatus === 'Rectified' || lostItem.returnedToOwner || ['Returned', 'Inactive'].includes(lostItem.status)) {
          const error = new Error('The linked lost report is already resolved');
          error.status = 409;
          throw error;
        }
      }
      if (item.type === 'Lost' && (!lostItem || lostItem._id.toString() !== item._id.toString())) {
        const error = new Error('The approved claim does not link this lost report to its found report');
        error.status = 400;
        throw error;
      }

      const resolvedAt = new Date();
      const update = {
        caseStatus: 'Rectified',
        returnedToOwner: true,
        resolvedBy: adminId,
        resolvedAt,
        resolutionNotes,
        approvedClaimId: claim._id,
        status: 'Returned'
      };
      const changedFound = await Item.findOneAndUpdate({
        _id: foundItem._id,
        type: 'Found',
        status: { $nin: ['Returned', 'Inactive'] },
        returnedToOwner: { $ne: true },
        caseStatus: { $ne: 'Rectified' }
      }, { $set: update }, { returnDocument: 'after', session });
      if (!changedFound) {
        const error = new Error('This problem was closed by another request');
        error.status = 409;
        throw error;
      }
      let changedLost = null;
      if (lostItem) {
        changedLost = await Item.findOneAndUpdate({
          _id: lostItem._id,
          type: 'Lost',
          owner: claim.claimantId._id,
          status: { $nin: ['Returned', 'Inactive'] },
          returnedToOwner: { $ne: true },
          caseStatus: { $ne: 'Rectified' }
        }, { $set: update }, { returnDocument: 'after', session });
        if (!changedLost) {
          const error = new Error('The linked lost report was resolved by another request');
          error.status = 409;
          throw error;
        }
      }

      claim.status = 'Completed';
      claim.reviewedBy = adminId;
      claim.reviewedAt = resolvedAt;
      claim.handover = { date: handoverDate, adminId, notes: resolutionNotes };
      await claim.save({ session });
      await ReturnHistory.create([{
        claimId: claim._id,
        itemId: item._id,
        lostItemId: lostItem?._id || null,
        claimantId: claim.claimantId._id,
        adminId,
        handoverDate,
        handoverNotes: resolutionNotes
      }], { session });
      await Notification.create([{
        userId: claim.claimantId._id,
        title: 'Item received by owner',
        message: `The case for "${item.title}" was closed after the item was handed to you.`,
        type: 'return'
      }], { session });
      await Activity.create([{
        adminId,
        action: 'Closed problem as rectified',
        description: `Closed "${item.title}" after verified physical handover`
      }], { session });
      closedItem = item.type === 'Lost' ? changedLost : changedFound;
    });
    return closedItem;
  } catch (error) {
    if (error.code === 11000) {
      const duplicate = new Error('Return history already exists for this claim');
      duplicate.status = 409;
      throw duplicate;
    }
    if (/Transaction numbers are only allowed|replica set|mongos/i.test(error.message || '')) {
      error.status = 503;
      error.message = 'Case closure requires a MongoDB replica set or Atlas transaction support; no changes were committed.';
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

router.get('/dashboard', async (_req, res, next) => {
  try {
    const [users, reports, lost, found, active, pendingClaims, verificationClaims, approvedClaims, rejectedClaims, returned, recentReports, recentClaims, recentReturns, activity, currentProblems, currentLost, currentFound, rectifiedProblems, rectifiedLost, rectifiedFound] = await Promise.all([
      User.countDocuments(),
      Item.countDocuments({ status: { $ne: 'Inactive' } }),
      Item.countDocuments({ type: 'Lost', status: { $ne: 'Inactive' } }),
      Item.countDocuments({ type: 'Found', status: { $ne: 'Inactive' } }),
      Item.countDocuments({ status: { $in: ['Active', 'Claim Pending', 'Under Verification'] } }),
      Claim.countDocuments({ status: 'Pending' }),
      Claim.countDocuments({ status: 'Under Verification' }),
      Claim.countDocuments({ status: 'Approved' }),
      Claim.countDocuments({ status: 'Rejected' }),
      Item.countDocuments({ status: 'Returned' }),
      Item.find({ status: { $ne: 'Inactive' } }).populate('owner', 'name').sort({ createdAt: -1 }).limit(8),
      Claim.find().populate('claimantId', 'name email').populate('itemId', 'title status').sort({ createdAt: -1 }).limit(8),
      ReturnHistory.find().populate('claimantId', 'name email').populate('adminId', 'name').populate('itemId', 'title').sort({ createdAt: -1 }).limit(8),
      Activity.find().populate('adminId', 'name').sort({ createdAt: -1 }).limit(10),
      Item.countDocuments(currentProblemFilter()),
      Item.countDocuments({ ...currentProblemFilter(), type: 'Lost' }),
      Item.countDocuments({ ...currentProblemFilter(), type: 'Found' }),
      Item.countDocuments(rectifiedProblemFilter()),
      Item.countDocuments({ ...rectifiedProblemFilter(), type: 'Lost' }),
      Item.countDocuments({ ...rectifiedProblemFilter(), type: 'Found' })
    ]);
    res.json({
      stats: { users, reports, lost, found, active, pendingClaims, verificationClaims, approvedClaims, rejectedClaims, returned, currentProblems, currentLost, currentFound, rectifiedProblems, rectifiedLost, rectifiedFound },
      recentReports,
      recentClaims,
      recentReturns,
      activity
    });
  } catch (error) { next(error); }
});

router.get('/users', async (req, res, next) => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Math.min(30, Number(req.query.limit) || 12);
    const [users, total] = await Promise.all([
      User.find().select('-passwordHash').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      User.countDocuments()
    ]);
    res.json({ users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.get('/reports', async (req, res, next) => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Math.min(30, Number(req.query.limit) || 12);
    const [items, total] = await Promise.all([
      Item.find().populate('owner', 'name email').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Item.countDocuments()
    ]);
    res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.get('/problems/current', async (req, res, next) => {
  try {
    if (req.query.type && !['Lost', 'Found'].includes(req.query.type)) return res.status(400).json({ message: 'Type must be Lost or Found' });
    if (req.query.status && !['Active', 'Claim Pending', 'Under Verification'].includes(req.query.status)) return res.status(400).json({ message: 'Invalid current problem status' });
    const filter = currentProblemFilter();
    if (req.query.type) filter.type = req.query.type;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) {
      const search = new RegExp(escapeRegex(String(req.query.search).slice(0, 100)), 'i');
      filter.$or = [{ title: search }, { category: search }, { location: search }, { description: search }];
    }
    const items = await Item.find(filter)
      .populate('owner', 'name email')
      .populate('resolvedBy', 'name email')
      .populate({ path: 'approvedClaimId', select: 'claimantId claimantName claimantEmail status reviewedBy reviewedAt', populate: { path: 'claimantId', select: 'name email' } })
      .sort({ createdAt: -1 })
      .limit(250);
    const itemIds = items.map(item => item._id);
    const claims = await Claim.find({ $or: [{ itemId: { $in: itemIds } }, { lostItemId: { $in: itemIds } }] })
      .populate('claimantId', 'name email')
      .sort({ createdAt: -1 });
    const byItem = new Map();
    for (const claim of claims) {
      for (const relatedItemId of [claim.itemId, claim.lostItemId].filter(Boolean)) {
        const key = relatedItemId.toString();
        if (!byItem.has(key)) byItem.set(key, []);
        byItem.get(key).push(claim);
      }
    }
    res.json({ items: items.map(item => ({ ...item.toObject(), claims: byItem.get(item._id.toString()) || [] })) });
  } catch (error) { next(error); }
});

router.get('/problems/rectified', async (req, res, next) => {
  try {
    if (req.query.type && !['Lost', 'Found'].includes(req.query.type)) return res.status(400).json({ message: 'Type must be Lost or Found' });
    if (req.query.status && req.query.status !== 'Returned') return res.status(400).json({ message: 'Invalid rectified problem status' });
    const filter = rectifiedProblemFilter();
    if (req.query.type) filter.type = req.query.type;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) {
      const search = new RegExp(escapeRegex(String(req.query.search).slice(0, 100)), 'i');
      filter.$and = [{ $or: filter.$or }, { $or: [{ title: search }, { category: search }, { location: search }, { resolutionNotes: search }] }];
      delete filter.$or;
    }
    const items = await Item.find(filter)
      .populate('owner', 'name email')
      .populate('resolvedBy', 'name email')
      .populate({ path: 'approvedClaimId', select: 'claimantId claimantName claimantEmail status reviewedBy reviewedAt', populate: { path: 'claimantId', select: 'name email' } })
      .sort({ resolvedAt: -1, updatedAt: -1 })
      .limit(250);
    res.json({ items });
  } catch (error) { next(error); }
});

router.get('/problems/:id', async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ message: 'Invalid problem ID' });
    const item = await Item.findById(req.params.id)
      .populate('owner', 'name email')
      .populate('resolvedBy', 'name email')
      .populate('approvedClaimId');
    if (!item) return res.status(404).json({ message: 'Problem not found' });
    const claims = await Claim.find({ $or: [{ itemId: item._id }, { lostItemId: item._id }] })
      .populate('claimantId', 'name email')
      .sort({ createdAt: -1 });
    res.json({ item, claims });
  } catch (error) { next(error); }
});

router.post('/problems/:id/close', [
  body('approvedClaimId').isMongoId(),
  body('handoverDate').isISO8601(),
  body('resolutionNotes').trim().isLength({ max: 1000 }),
  body('confirmed').custom(value => value === true || value === 'true')
], async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ message: 'Invalid problem ID' });
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ message: 'Valid approved claim, handover time and confirmation are required', errors: errors.array() });
    const item = await closeProblem({
      itemId: req.params.id,
      claimId: req.body.approvedClaimId,
      adminId: req.user._id,
      handoverDate: new Date(req.body.handoverDate),
      resolutionNotes: req.body.resolutionNotes
    });
    res.json({ item, message: 'Problem closed and moved to Rectified Problems' });
  } catch (error) { next(error); }
});

router.get('/claims', async (_req, res, next) => {
  try {
    const claims = await Claim.find().populate('itemId', 'title status owner').populate('claimantId', 'name email').sort({ createdAt: -1 });
    res.json({ claims });
  } catch (error) { next(error); }
});

router.patch('/claims/:id', [
  body('status').isIn(['Under Verification', 'Approved', 'Rejected']),
  body('rejectionReason').optional({ checkFalsy: true }).trim().isLength({ max: 1000 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ message: 'Invalid claim review details' });
    if (req.body.status === 'Rejected' && !req.body.rejectionReason?.trim()) {
      return res.status(400).json({ message: 'A rejection reason is required' });
    }
    const claim = await Claim.findById(req.params.id).populate('itemId');
    if (!claim) return res.status(404).json({ message: 'Claim not found' });
    if (claim.status === 'Completed') return res.status(400).json({ message: 'A completed claim cannot be changed' });
    if (claim.itemId?.caseStatus === 'Rectified' || claim.itemId?.status === 'Returned') return res.status(409).json({ message: 'Claims on a rectified problem cannot be changed' });
    claim.status = req.body.status;
    claim.reviewedBy = req.user._id;
    claim.reviewedAt = new Date();
    if (req.body.status === 'Rejected') claim.rejectionReason = req.body.rejectionReason.trim();
    await claim.save();
    if (req.body.status === 'Under Verification') {
      claim.itemId.status = 'Under Verification';
      await claim.itemId.save();
    } else if (req.body.status === 'Approved') {
      claim.itemId.status = 'Claim Pending';
      await claim.itemId.save();
    } else if (claim.itemId.status === 'Claim Pending') {
      const pending = await Claim.findOne({ itemId: claim.itemId._id, status: { $in: ['Pending', 'Under Verification', 'Approved'] }, _id: { $ne: claim._id } });
      if (!pending) {
        claim.itemId.status = 'Active';
        await claim.itemId.save();
      }
    }
    const reviewMessage = req.body.status === 'Rejected'
      ? `Your claim for "${claim.itemId.title}" was rejected. Reason: ${claim.rejectionReason}`
      : req.body.status === 'Under Verification'
        ? `Your claim for "${claim.itemId.title}" is now under verification.`
        : `Your claim for "${claim.itemId.title}" was approved.`;
    await Notification.create({
      userId: claim.claimantId,
      title: `Claim ${req.body.status.toLowerCase()}`,
      message: reviewMessage,
      type: 'claim'
    });
    await Activity.create({ adminId: req.user._id, action: `${req.body.status} claim`, description: `Claim ${claim._id} was ${req.body.status.toLowerCase()}` });
    res.json({ claim });
  } catch (error) { next(error); }
});

router.post('/claims/:id/return', [
  body('handoverDate').isISO8601(),
  body('confirmed').equals('true'),
  body('notes').optional({ checkFalsy: true }).trim().isLength({ max: 1000 })
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ message: 'Confirmation and a valid handover date are required' });
    const claim = await Claim.findById(req.params.id);
    if (!claim) return res.status(404).json({ message: 'Claim not found' });
    const item = await closeProblem({
      itemId: claim.itemId,
      claimId: claim._id,
      adminId: req.user._id,
      handoverDate: new Date(req.body.handoverDate),
      resolutionNotes: req.body.notes || ''
    });
    const completedClaim = await Claim.findById(claim._id);
    res.json({ item, claim: completedClaim, message: 'Return completed and recorded' });
  } catch (error) { next(error); }
});

router.get('/returns', async (_req, res, next) => {
  try {
    const returns = await ReturnHistory.find()
      .populate('claimantId', 'name email')
      .populate('adminId', 'name email')
      .populate('itemId', 'title category location')
      .populate('lostItemId', 'title category location')
      .sort({ createdAt: -1 });
    res.json({ returns });
  } catch (error) { next(error); }
});

router.patch('/items/:id/status', async (req, res, next) => {
  try {
    if (!['Active', 'Claim Pending', 'Under Verification', 'Inactive'].includes(req.body.status)) return res.status(400).json({ message: 'Invalid item status; use the approved-claim closure action to mark an item returned' });
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });
    if (item.caseStatus === 'Rectified' || item.returnedToOwner) return res.status(409).json({ message: 'A rectified problem cannot be reopened' });
    item.status = req.body.status;
    await item.save();
    await Activity.create({ adminId: req.user._id, action: 'Updated report status', description: `${item.title} changed to ${item.status}` });
    res.json({ item });
  } catch (error) { next(error); }
});

module.exports = router;
