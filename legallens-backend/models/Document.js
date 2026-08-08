const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fileName: { type: String, required: true },
  fileType: { type: String, required: true },
  fileSize: { type: Number },
  extractedText: { type: String },
  analysis: {
    summary: { type: String },
    keyTerms: [{ term: String, definition: String, importance: String }],
    risks: [{ risk: String, severity: String, mitigation: String }],
    compliance: [{ requirement: String, status: String, details: String }],
    recommendations: [{ recommendation: String, priority: String }],
    overallScore: { type: Number, min: 0, max: 100 },
    riskLevel: { type: String, enum: ['low', 'medium', 'high', 'critical'] }
  },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Document', documentSchema);