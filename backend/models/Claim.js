const mongoose = require('mongoose');

const claimSchema = new mongoose.Schema({
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  claimantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  claimantName: { type: String, required: true, trim: true },
  claimantEmail: { type: String, required: true, lowercase: true, trim: true },
  message: { type: String, required: true, trim: true, maxlength: 1500 },
  lostItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', default: null },
  identifyingDetails: { type: String, trim: true, maxlength: 1500, default: '' },
  matchScore: { type: Number, min: 0, max: 100, default: null },
  status: { type: String, enum: ['Pending', 'Under Verification', 'Approved', 'Rejected', 'Completed'], default: 'Pending' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  rejectionReason: { type: String, trim: true, maxlength: 1000, default: '' },
  handover: {
    date: { type: Date, default: null },
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    notes: { type: String, trim: true, maxlength: 1000, default: '' }
  }
}, { timestamps: true });

claimSchema.index({ claimantId: 1, status: 1, createdAt: -1 });
claimSchema.index({ itemId: 1, status: 1 });
module.exports = mongoose.model('Claim', claimSchema);
