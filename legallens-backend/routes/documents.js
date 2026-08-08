const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const Document = require('../models/Document');
const User = require('../models/User');
const { analyzeDocument } = require('../services/gemini');

// Analyze document - ALL users get REAL Gemini AI
// Free: 3/month with ads
// Premium: unlimited, no ads
router.post('/analyze', auth, async (req, res) => {
  try {
    const { text, fileName, fileType, fileSize } = req.body;
    
    if (!text || !fileName) {
      return res.status(400).json({ error: 'Text and fileName are required' });
    }

    const user = await User.findById(req.user._id);
    
    // Check monthly limit for free users
    let showAds = false;
    let limitReached = false;
    let remaining = Infinity;
    
    if (user.tier !== 'premium' || user.subscriptionStatus !== 'active') {
      const currentMonth = new Date();
      const monthStart = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
      
      const docsThisMonth = await Document.countDocuments({
        userId: user._id,
        createdAt: { $gte: monthStart }
      });
      
      remaining = Math.max(0, user.monthlyLimit - docsThisMonth);
      
      if (docsThisMonth >= user.monthlyLimit) {
        limitReached = true;
      } else {
        showAds = true; // Free user gets AI but sees ads
      }
    }
    
    if (limitReached) {
      return res.status(403).json({ 
        error: 'Monthly document limit reached',
        limit: user.monthlyLimit,
        used: user.monthlyLimit,
        remaining: 0,
        upgradeRequired: true
      });
    }

    // REAL Gemini AI for EVERYONE (free + premium)
    const analysis = await analyzeDocument(text, fileName);

    // Save to database
    const document = new Document({
      userId: user._id,
      fileName,
      fileType: fileType || 'unknown',
      fileSize: fileSize || 0,
      extractedText: text.substring(0, 50000),
      analysis
    });
    await document.save();

    // Update user document count
    await User.findByIdAndUpdate(user._id, {
      $inc: { documentsAnalyzed: 1 }
    });

    res.json({
      success: true,
      documentId: document._id,
      analysis,
      showAds,        // true for free users, false for premium
      remaining: remaining - 1,
      tier: user.tier,
      subscriptionStatus: user.subscriptionStatus
    });
  } catch (err) {
    console.error('Analyze error:', err);
    res.status(500).json({ error: 'Analysis failed' });
  }
});

// Get user's document history
router.get('/history', auth, async (req, res) => {
  try {
    const documents = await Document.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .select('-extractedText');
    
    res.json(documents);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

// Get single document
router.get('/:id', auth, async (req, res) => {
  try {
    const document = await Document.findOne({
      _id: req.params.id,
      userId: req.user._id
    });
    
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }
    
    res.json(document);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch document' });
  }
});

module.exports = router;