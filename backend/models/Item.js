const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  type: { type: String, required: true, enum: ['Lost', 'Found'] },
  category: { type: String, required: true, trim: true },
  location: { type: String, required: true, trim: true, maxlength: 180 },
  date: { type: Date, required: true },
  imageUrl: { type: String, default: '' },
  contactDetails: { type: String, maxlength: 250, select: false },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['Active', 'Claim Pending', 'Under Verification', 'Returned', 'Inactive'], default: 'Active' },
  caseStatus: { type: String, enum: ['Current', 'Rectified'], default: 'Current', index: true },
  returnedToOwner: { type: Boolean, default: false },
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  resolvedAt: { type: Date, default: null },
  resolutionNotes: { type: String, trim: true, maxlength: 1000, default: '' },
  approvedClaimId: { type: mongoose.Schema.Types.ObjectId, ref: 'Claim', default: null },
  imageAnalysis: {
    provider: { type: String, default: '' },
    model: { type: String, default: '' },
    objectName: { type: String, default: '' },
    category: { type: String, default: '' },
    mainColour: { type: String, default: '' },
    secondaryColours: [{ type: String }],
    shape: { type: String, default: '' },
    features: [{ type: String }],
    dominantColourHistogram: [{ type: Number }],
    visualCharacteristics: {
      aspectRatio: { type: Number, default: 0 },
      brightness: { type: Number, default: 0 },
      edgeDensity: { type: Number, default: 0 }
    },
    detectedText: { type: String, default: '' },
    caption: { type: String, default: '' }
  },
  imageEmbedding: [{ type: Number, select: false }],
  imageEmbeddingModel: { type: String, default: '' }
}, { timestamps: true });

itemSchema.index({ title: 'text', description: 'text', location: 'text', category: 'text' });
itemSchema.index({ type: 1, status: 1, category: 1, createdAt: -1 });
module.exports = mongoose.model('Item', itemSchema);
