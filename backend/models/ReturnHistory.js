const mongoose = require('mongoose');

const returnHistorySchema = new mongoose.Schema({
  claimId: { type: mongoose.Schema.Types.ObjectId, ref: 'Claim', required: true, unique: true },
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  lostItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', default: null },
  claimantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  handoverDate: { type: Date, required: true },
  handoverNotes: { type: String, trim: true, maxlength: 1000, default: '' }
}, { timestamps: true });

returnHistorySchema.index({ itemId: 1 });
returnHistorySchema.index({ createdAt: -1 });
module.exports = mongoose.model('ReturnHistory', returnHistorySchema);
