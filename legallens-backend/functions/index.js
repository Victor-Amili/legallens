const {onRequest} = require("firebase-functions/v2/https");
const {initializeApp} = require("firebase-admin/app");
const {getFirestore} = require("firebase-admin/firestore");
const {getAuth} = require("firebase-admin/auth");
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const cors = require("cors")({origin: true});

initializeApp();

const db = getFirestore();
const auth = getAuth();

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent";

// ============================================
// AUTH HELPERS
// ============================================

async function verifyAuth(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new Error("Unauthorized - No token provided");
  }
  const idToken = authHeader.split("Bearer ")[1];
  return await auth.verifyIdToken(idToken);
}

// ============================================
// 1. ANALYZE DOCUMENT
// ============================================

exports.analyzeDocument = onRequest({cors: true, maxInstances: 10}, async (req, res) => {
  cors(req, res, async () => {
    if (req.method !== "POST") {
      return res.status(405).json({error: "Method Not Allowed"});
    }

    try {
      const decodedToken = await verifyAuth(req);
      const userId = decodedToken.uid;
      const {text, fileName, fileType, fileSize} = req.body;

      if (!text || !fileName) {
        return res.status(400).json({error: "Text and fileName are required"});
      }

      // Get user data
      const userRef = db.collection("users").doc(userId);
      const userDoc = await userRef.get();
      let userData = userDoc.exists ? userDoc.data() : {
        tier: "free",
        documentsAnalyzed: 0,
        monthlyLimit: 3,
        subscriptionStatus: "none",
        createdAt: new Date()
      };

      // Check monthly limit for free users
      let showAds = false;
      let limitReached = false;
      let remaining = Infinity;

      if (userData.tier !== "premium" || userData.subscriptionStatus !== "active") {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

        const docsSnapshot = await db.collection("documents")
          .where("userId", "==", userId)
          .where("createdAt", ">=", monthStart)
          .count().get();

        const docsThisMonth = docsSnapshot.data().count;
        remaining = Math.max(0, userData.monthlyLimit - docsThisMonth);

        if (docsThisMonth >= userData.monthlyLimit) {
          limitReached = true;
        } else {
          showAds = true;
        }
      }

      if (limitReached) {
        return res.status(403).json({
          error: "Monthly document limit reached",
          limit: userData.monthlyLimit,
          remaining: 0,
          upgradeRequired: true
        });
      }

      // Call Gemini AI
      const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
      if (!GEMINI_API_KEY) {
        throw new Error("Gemini API key not configured");
      }

      const isAuthKey = GEMINI_API_KEY.startsWith("AQ.");

      const headers = {"Content-Type": "application/json"};
      let url = GEMINI_URL;

      if (isAuthKey) {
        headers["x-goog-api-key"] = GEMINI_API_KEY;
      } else {
        url = `${GEMINI_URL}?key=${GEMINI_API_KEY}`;
      }

      const prompt = `You are a legal document analysis AI. Analyze the following legal document and provide a structured analysis.

Document Name: ${fileName}
Document Content:
${text.substring(0, 15000)}

Please provide a JSON response with this exact structure:
{
  "summary": "Brief executive summary (2-3 sentences)",
  "keyTerms": [{"term": "...", "definition": "...", "importance": "high/medium/low"}],
  "risks": [{"risk": "...", "severity": "high/medium/low", "mitigation": "..."}],
  "compliance": [{"requirement": "...", "status": "compliant/non-compliant/partial", "details": "..."}],
  "recommendations": [{"recommendation": "...", "priority": "high/medium/low"}],
  "overallScore": 75,
  "riskLevel": "medium"
}

Return ONLY valid JSON. No markdown formatting, no code blocks.`;

      const geminiRes = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          contents: [{parts: [{text: prompt}]}],
          generationConfig: {temperature: 0.2, maxOutputTokens: 4000}
        })
      });

      const geminiData = await geminiRes.json();

      if (!geminiRes.ok) {
        throw new Error(geminiData.error?.message || `Gemini API Error: ${geminiRes.status}`);
      }

      let analysis;
      try {
        let jsonStr = geminiData.candidates[0].content.parts[0].text;
        if (jsonStr.includes("\`\`\`json")) {
          jsonStr = jsonStr.split("\`\`\`json")[1].split("\`\`\`")[0].trim();
        } else if (jsonStr.includes("\`\`\`")) {
          jsonStr = jsonStr.split("\`\`\`")[1].split("\`\`\`")[0].trim();
        }
        analysis = JSON.parse(jsonStr);
      } catch (e) {
        analysis = {
          summary: `Analysis of ${fileName}: Standard legal provisions. Please review carefully.`,
          keyTerms: [{term: "Document", definition: "Legal document requiring review", importance: "high"}],
          risks: [{risk: "Unable to perform full AI analysis", severity: "medium", mitigation: "Manual review recommended"}],
          compliance: [{requirement: "General compliance", status: "partial", details: "AI analysis incomplete"}],
          recommendations: [{recommendation: "Consult a legal professional", priority: "high"}],
          overallScore: 50,
          riskLevel: "medium"
        };
      }

      // Save to Firestore
      const docRef = await db.collection("documents").add({
        userId,
        fileName,
        fileType: fileType || "unknown",
        fileSize: fileSize || 0,
        extractedText: text.substring(0, 50000),
        analysis,
        createdAt: new Date()
      });

      // Update user count
      await userRef.set({
        ...userData,
        documentsAnalyzed: (userData.documentsAnalyzed || 0) + 1
      }, {merge: true});

      res.json({
        success: true,
        documentId: docRef.id,
        analysis,
        showAds,
        remaining: remaining - 1,
        tier: userData.tier,
        subscriptionStatus: userData.subscriptionStatus
      });

    } catch (error) {
      console.error("Analyze error:", error);
      res.status(500).json({error: error.message || "Analysis failed"});
    }
  });
});

// ============================================
// 2. GET DOCUMENT HISTORY
// ============================================

exports.getHistory = onRequest({cors: true, maxInstances: 10}, async (req, res) => {
  cors(req, res, async () => {
    if (req.method !== "GET") {
      return res.status(405).json({error: "Method Not Allowed"});
    }

    try {
      const decodedToken = await verifyAuth(req);
      const userId = decodedToken.uid;

      const snapshot = await db.collection("documents")
        .where("userId", "==", userId)
        .orderBy("createdAt", "desc")
        .limit(50)
        .get();

      const documents = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate().toISOString()
      }));

      res.json(documents);
    } catch (error) {
      console.error("History error:", error);
      res.status(500).json({error: error.message});
    }
  });
});

// ============================================
// 3. GET SINGLE DOCUMENT
// ============================================

exports.getDocument = onRequest({cors: true, maxInstances: 10}, async (req, res) => {
  cors(req, res, async () => {
    if (req.method !== "GET") {
      return res.status(405).json({error: "Method Not Allowed"});
    }

    try {
      const decodedToken = await verifyAuth(req);
      const userId = decodedToken.uid;
      const docId = req.query.id;

      if (!docId) {
        return res.status(400).json({error: "Document ID required"});
      }

      const docRef = db.collection("documents").doc(docId);
      const doc = await docRef.get();

      if (!doc.exists) {
        return res.status(404).json({error: "Document not found"});
      }

      const data = doc.data();
      if (data.userId !== userId) {
        return res.status(403).json({error: "Access denied"});
      }

      res.json({
        id: doc.id,
        ...data,
        createdAt: data.createdAt?.toDate().toISOString()
      });
    } catch (error) {
      console.error("Get document error:", error);
      res.status(500).json({error: error.message});
    }
  });
});

// ============================================
// 4. DELETE DOCUMENT
// ============================================

exports.deleteDocument = onRequest({cors: true, maxInstances: 10}, async (req, res) => {
  cors(req, res, async () => {
    if (req.method !== "DELETE") {
      return res.status(405).json({error: "Method Not Allowed"});
    }

    try {
      const decodedToken = await verifyAuth(req);
      const userId = decodedToken.uid;
      const docId = req.query.id;

      if (!docId) {
        return res.status(400).json({error: "Document ID required"});
      }

      const docRef = db.collection("documents").doc(docId);
      const doc = await docRef.get();

      if (!doc.exists) {
        return res.status(404).json({error: "Document not found"});
      }

      const data = doc.data();
      if (data.userId !== userId) {
        return res.status(403).json({error: "Access denied"});
      }

      await docRef.delete();
      res.json({success: true, message: "Document deleted"});
    } catch (error) {
      console.error("Delete error:", error);
      res.status(500).json({error: error.message});
    }
  });
});

// ============================================
// 5. STRIPE CHECKOUT
// ============================================

exports.createCheckout = onRequest({cors: true, maxInstances: 10}, async (req, res) => {
  cors(req, res, async () => {
    if (req.method !== "POST") {
      return res.status(405).json({error: "Method Not Allowed"});
    }

    try {
      const decodedToken = await verifyAuth(req);
      const userId = decodedToken.uid;

      const userRef = db.collection("users").doc(userId);
      const userDoc = await userRef.get();
      const userData = userDoc.data() || {};

      let customerId = userData.stripeCustomerId;
      if (!customerId) {
        const customer = await stripe.customers.create({
          email: decodedToken.email,
          metadata: {firebaseUid: userId}
        });
        customerId = customer.id;
        await userRef.set({stripeCustomerId: customerId}, {merge: true});
      }

      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        payment_method_types: ["card"],
        line_items: [{
          price_data: {
            currency: "usd",
            product_data: {
              name: "LegalLens Premium",
              description: "Unlimited AI document analysis - No Ads"
            },
            unit_amount: 999,
            recurring: {interval: "month"}
          },
          quantity: 1
        }],
        mode: "subscription",
        success_url: `${req.headers.origin || "https://your-domain.com"}/?success=true`,
        cancel_url: `${req.headers.origin || "https://your-domain.com"}/?canceled=true`,
        metadata: {firebaseUid: userId}
      });

      res.json({url: session.url});
    } catch (error) {
      console.error("Stripe checkout error:", error);
      res.status(500).json({error: "Failed to create checkout session"});
    }
  });
});

// ============================================
// 6. STRIPE WEBHOOK
// ============================================

exports.stripeWebhook = onRequest({cors: true, maxInstances: 10}, async (req, res) => {
  cors(req, res, async () => {
    if (req.method !== "POST") {
      return res.status(405).json({error: "Method Not Allowed"});
    }

    const sig = req.headers["stripe-signature"];
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!endpointSecret) {
      console.error("STRIPE_WEBHOOK_SECRET not set");
      return res.status(500).json({error: "Webhook secret not configured"});
    }

    let event;
    try {
      event = stripe.webhooks.constructEvent(req.rawBody, sig, endpointSecret);
    } catch (err) {
      console.error("Webhook signature verification failed:", err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    console.log("Webhook received:", event.type);

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        const userId = session.metadata?.firebaseUid;
        if (userId) {
          await db.collection("users").doc(userId).set({
            tier: "premium",
            subscriptionStatus: "active",
            stripeSubscriptionId: session.subscription,
            updatedAt: new Date()
          }, {merge: true});
          console.log(`User ${userId} upgraded to premium`);
        }
        break;
      }
      case "invoice.payment_failed": {
        const invoice = event.data.object;
        const userId = invoice.metadata?.firebaseUid;
        if (userId) {
          await db.collection("users").doc(userId).set({
            subscriptionStatus: "past_due"
          }, {merge: true});
        }
        break;
      }
      case "customer.subscription.deleted": {
        const subscription = event.data.object;
        try {
          const customers = await stripe.customers.list({
            limit: 1,
            email: subscription.customer
          });
          const customer = customers.data[0];
          const userId = customer?.metadata?.firebaseUid;
          if (userId) {
            await db.collection("users").doc(userId).set({
              tier: "free",
              subscriptionStatus: "canceled",
              stripeSubscriptionId: null
            }, {merge: true});
            console.log(`User ${userId} downgraded to free`);
          }
        } catch (e) {
          console.error("Error handling subscription deletion:", e);
        }
        break;
      }
    }

    res.json({received: true});
  });
});

// ============================================
// 7. GET USER STATUS
// ============================================

exports.getUserStatus = onRequest({cors: true, maxInstances: 10}, async (req, res) => {
  cors(req, res, async () => {
    if (req.method !== "GET") {
      return res.status(405).json({error: "Method Not Allowed"});
    }

    try {
      const decodedToken = await verifyAuth(req);
      const userId = decodedToken.uid;

      const userDoc = await db.collection("users").doc(userId).get();
      const userData = userDoc.data() || {};

      // Calculate remaining docs this month
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      let remaining = Infinity;
      if (userData.tier !== "premium" || userData.subscriptionStatus !== "active") {
        const docsSnapshot = await db.collection("documents")
          .where("userId", "==", userId)
          .where("createdAt", ">=", monthStart)
          .count().get();
        remaining = Math.max(0, (userData.monthlyLimit || 3) - docsSnapshot.data().count);
      }

      res.json({
        id: userId,
        email: decodedToken.email,
        name: decodedToken.name || userData.name || decodedToken.email,
        tier: userData.tier || "free",
        documentsAnalyzed: userData.documentsAnalyzed || 0,
        monthlyLimit: userData.monthlyLimit || 3,
        remaining,
        subscriptionStatus: userData.subscriptionStatus || "none",
        subscriptionExpiry: userData.subscriptionExpiry?.toDate?.() || null
      });
    } catch (error) {
      console.error("User status error:", error);
      res.status(401).json({error: error.message});
    }
  });
});

// ============================================
// 8. UPDATE USER PROFILE
// ============================================

exports.updateProfile = onRequest({cors: true, maxInstances: 10}, async (req, res) => {
  cors(req, res, async () => {
    if (req.method !== "PUT") {
      return res.status(405).json({error: "Method Not Allowed"});
    }

    try {
      const decodedToken = await verifyAuth(req);
      const userId = decodedToken.uid;
      const {name} = req.body;

      await db.collection("users").doc(userId).set({
        name: name || decodedToken.email,
        updatedAt: new Date()
      }, {merge: true});

      res.json({success: true, message: "Profile updated"});
    } catch (error) {
      console.error("Update profile error:", error);
      res.status(500).json({error: error.message});
    }
  });
});
