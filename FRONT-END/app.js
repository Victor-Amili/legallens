// ============================================
// LegalLens Frontend - Connected to Backend
// Free: Real Gemini AI + Ads + 3 docs/month
// Premium: Unlimited AI + No Ads ($9.99/mo)
// ============================================

const API_URL = "http://localhost:5000/api";
let currentUser = null;
let currentAnalysis = null;
let showAds = false;

// Demo document
const demoDocument = `TERMS OF SERVICE AGREEMENT

Last Updated: January 1, 2026

1. AUTOMATIC RENEWAL AND BILLING
Your subscription will automatically renew every month unless cancelled. By providing your payment information, you authorize us to charge your payment method immediately upon signup and automatically at the beginning of each billing cycle. You may cancel anytime, but NO REFUNDS will be provided for partial months. We reserve the right to change pricing with 30 days notice, continued use constitutes acceptance of new rates.

2. DATA COLLECTION AND PRIVACY
We collect personal information including but not limited to: name, email, phone number, location data, browsing history, device identifiers, and payment details. We may share your data with third-party partners for marketing purposes. Your data may be transferred to and processed in countries outside your jurisdiction with different data protection laws. We retain your data for 7 years after account closure.

3. LIMITATION OF LIABILITY
To the maximum extent permitted by law, our liability is limited to the amount you paid in the last 12 months. We are not liable for indirect, incidental, special, consequential, or punitive damages. This includes lost profits, data loss, or business interruption, even if advised of the possibility.

4. ARBITRATION AND CLASS ACTION WAIVER
Any dispute will be resolved through binding individual arbitration. You waive the right to participate in class actions or representative proceedings. Arbitration will be conducted in Delaware under AAA rules. You have 30 days to opt-out by written notice.

5. CONTENT LICENSE
By uploading content, you grant us a perpetual, irrevocable, worldwide, royalty-free license to use, modify, reproduce, and distribute your content for any purpose. This license survives termination of your account.

6. TERMINATION
We may suspend or terminate your account immediately without notice for any reason, including violation of these terms. Upon termination, all licenses granted to you will cease immediately.`;

// Character counter
document.getElementById("documentInput").addEventListener("input", function () {
  document.getElementById("charCount").textContent = this.value.length;
});

// File upload handling
document.getElementById("fileInput").addEventListener("change", function (e) {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = function (e) {
      document.getElementById("documentInput").value = e.target.result;
      document.getElementById("charCount").textContent = e.target.result.length;
      switchTab("paste");
    };
    reader.readAsText(file);
  }
});

function switchTab(tab) {
  document
    .getElementById("input-paste")
    .classList.toggle("hidden", tab !== "paste");
  document
    .getElementById("input-upload")
    .classList.toggle("hidden", tab !== "upload");
  document
    .querySelectorAll(".tab")
    .forEach((t) => t.classList.remove("active"));
  document.getElementById("tab-" + tab).classList.add("active");
}

function loadDemo() {
  document.getElementById("documentInput").value = demoDocument;
  document.getElementById("charCount").textContent = demoDocument.length;
  switchTab("paste");
  analyzeDocument();
}

// ============================================
// MAIN ANALYSIS - REQUIRES LOGIN
// ============================================
// Store text while ad plays
let pendingAnalysisText = null;
let adIntervals = [];

// ============================================
// MAIN ANALYSIS - WITH AD FOR FREE USERS
// ============================================
async function analyzeDocument() {
  const text = document.getElementById("documentInput").value.trim();
  if (!text) {
    alert("Please enter a document to analyze");
    return;
  }

  // Must be logged in
  if (!currentUser) {
    showAuthModal("login");
    return;
  }

  // Check if premium
  const isPremium =
    currentUser.tier === "premium" &&
    currentUser.subscriptionStatus === "active";

  if (!isPremium) {
    // Free user: show ad first
    pendingAnalysisText = text;
    showAdModal();
  } else {
    // Premium: analyze immediately
    await analyzeWithAPI(text);
  }
}

// ============================================
// AD MODAL LOGIC
// ============================================
function showAdModal() {
  const modal = document.getElementById("adModal");
  const skipBtn = document.getElementById("adSkipBtn");
  const skipText = document.getElementById("skipText");
  const timerLabel = document.getElementById("adTimer");
  const progressBar = document.getElementById("adProgressBar");

  modal.classList.remove("hidden");
  skipBtn.disabled = true;

  let secondsLeft = 5;
  const totalTime = 5000;
  const startTime = Date.now();

  // Clear any old intervals
  adIntervals.forEach(clearInterval);
  adIntervals = [];

  // Animate progress bar
  const progressInterval = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const progress = Math.min((elapsed / totalTime) * 100, 100);
    progressBar.style.width = progress + "%";
  }, 50);
  adIntervals.push(progressInterval);

  // Countdown
  const timerInterval = setInterval(() => {
    secondsLeft--;

    if (secondsLeft > 0) {
      skipText.textContent = `Skip ad in ${secondsLeft}...`;
      timerLabel.textContent = `Skip in ${secondsLeft}s`;
    } else {
      clearInterval(timerInterval);
      clearInterval(progressInterval);
      progressBar.style.width = "100%";

      skipBtn.disabled = false;
      skipText.textContent = "Skip ad →";
      timerLabel.textContent = "Skip available";
    }
  }, 1000);
  adIntervals.push(timerInterval);
}

function closeAdAndAnalyze() {
  const modal = document.getElementById("adModal");

  // Clear all intervals
  adIntervals.forEach(clearInterval);
  adIntervals = [];

  modal.classList.add("hidden");

  // Now do the actual analysis
  if (pendingAnalysisText) {
    analyzeWithAPI(pendingAnalysisText);
    pendingAnalysisText = null;
  }
}

function closeAdModal() {
  const modal = document.getElementById("adModal");
  const skipBtn = document.getElementById("adSkipBtn");

  // Only allow close if skip is enabled
  if (!skipBtn.disabled) {
    closeAdAndAnalyze();
  }
  // If disabled, user must wait — clicking backdrop does nothing
}
// ============================================
// API ANALYSIS - REAL GEMINI AI
// ============================================
async function analyzeWithAPI(text) {
  const btn = document.getElementById("analyzeBtn");
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Analyzing with AI...';
  document.getElementById("progressContainer").classList.remove("hidden");

  // Simulate progress while waiting for AI
  let progress = 0;
  const progressInterval = setInterval(() => {
    progress += Math.random() * 10;
    if (progress > 90) progress = 90;
    document.getElementById("progressBar").style.width = progress + "%";
    document.getElementById("progressPercent").textContent =
      Math.floor(progress) + "%";
  }, 300);

  try {
    const response = await fetch(`${API_URL}/documents/analyze`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${localStorage.getItem("token")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        fileName: "document.txt",
        fileType: "text/plain",
        fileSize: text.length,
      }),
    });

    clearInterval(progressInterval);

    if (response.status === 403) {
      const data = await response.json();
      if (data.upgradeRequired) {
        showUpgradeModal();
        resetUI();
        return;
      }
    }

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || "Analysis failed");
    }

    // Set ads flag from backend
    showAds = data.showAds;

    // Complete progress bar
    document.getElementById("progressBar").style.width = "100%";
    document.getElementById("progressPercent").textContent = "100%";

    setTimeout(() => {
      showResults(data.analysis, text);
      renderAds(); // Show ads if free user
      resetUI();
    }, 500);
  } catch (error) {
    clearInterval(progressInterval);
    alert("Analysis failed: " + error.message);
    resetUI();
  }
}

function resetUI() {
  document.getElementById("analyzeBtn").disabled = false;
  document.getElementById("analyzeBtn").innerHTML =
    '<i class="fas fa-search-plus"></i> Analyze Document';
  document.getElementById("progressContainer").classList.add("hidden");
  document.getElementById("progressBar").style.width = "0%";
  document.getElementById("progressPercent").textContent = "0%";
}

// ============================================
// ADS SYSTEM - FREE USERS ONLY
// ============================================
function renderAds() {
  if (!showAds) {
    hideAds();
    return;
  }

  const adContainer = document.getElementById("adContainer");
  if (!adContainer) return;

  adContainer.innerHTML = `
        <div style="
            background: linear-gradient(135deg, #3b82f6, #8b5cf6);
            border-radius: 16px;
            padding: 1.25rem;
            margin-bottom: 1.5rem;
            color: white;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
            flex-wrap: wrap;
        ">
            <div>
                <p style="font-size: 0.75rem; opacity: 0.8; margin-bottom: 0.25rem;">Sponsored</p>
                <p style="font-weight: 700; font-size: 1.1rem; margin-bottom: 0.25rem;">Upgrade to LegalLens Premium</p>
                <p style="font-size: 0.85rem; opacity: 0.9;">Remove ads, get unlimited analysis, and priority support</p>
            </div>
            <button onclick="showUpgradeModal()" style="
                background: white;
                color: #3b82f6;
                border: none;
                padding: 0.6rem 1.25rem;
                border-radius: 8px;
                font-weight: 600;
                cursor: pointer;
                white-space: nowrap;
            ">Upgrade $9.99/mo</button>
        </div>
    `;
  adContainer.classList.remove("hidden");
}

function hideAds() {
  const adContainer = document.getElementById("adContainer");
  if (adContainer) {
    adContainer.classList.add("hidden");
    adContainer.innerHTML = "";
  }
}

// ============================================
// DISPLAY RESULTS
// ============================================
function showResults(analysis, originalText) {
  currentAnalysis = analysis;

  // Update counts
  const criticalCount =
    analysis.risks?.filter(
      (r) => r.severity === "high" || r.severity === "critical",
    ).length || 0;
  const warningCount =
    analysis.risks?.filter((r) => r.severity === "medium").length || 0;
  const infoCount = analysis.keyTerms?.length || 0;

  document.getElementById("criticalCount").textContent = criticalCount;
  document.getElementById("warningCount").textContent = warningCount;
  document.getElementById("infoCount").textContent = infoCount;

  // Render summary
  const summaryContainer = document.getElementById("summaryContent");
  summaryContainer.innerHTML = "";
  if (analysis.summary) {
    summaryContainer.innerHTML = `
            <div class="summary-item">
                <i class="fas fa-check-circle" style="color: var(--accent-blue); margin-top: 0.2rem;"></i>
                <p style="color: var(--text-secondary); font-size: 0.9rem;">${analysis.summary}</p>
            </div>
        `;
  }

  // Render key terms
  if (analysis.keyTerms && analysis.keyTerms.length > 0) {
    analysis.keyTerms.forEach((term) => {
      summaryContainer.innerHTML += `
                <div class="summary-item">
                    <i class="fas fa-tag" style="color: var(--accent-purple); margin-top: 0.2rem;"></i>
                    <div>
                        <p style="color: var(--text-primary); font-weight: 600; font-size: 0.9rem;">${term.term}</p>
                        <p style="color: var(--text-secondary); font-size: 0.85rem;">${term.definition}</p>
                    </div>
                </div>
            `;
    });
  }

  // Render red flags from AI risks
  const flagsContainer = document.getElementById("redFlagsContent");
  flagsContainer.innerHTML = "";

  if (analysis.risks && analysis.risks.length > 0) {
    analysis.risks.forEach((risk) => {
      const severityColor =
        risk.severity === "high" || risk.severity === "critical"
          ? "var(--risk-critical)"
          : "var(--risk-warning)";
      flagsContainer.innerHTML += `
                <div class="flag-item" style="border-left-color: ${severityColor};">
                    <h4 style="color: var(--text-primary); font-size: 0.95rem; margin-bottom: 0.35rem;">
                        <i class="fas fa-exclamation-circle" style="color: ${severityColor}; margin-right: 0.5rem;"></i>
                        ${risk.risk}
                    </h4>
                    <p style="color: var(--text-secondary); font-size: 0.85rem; margin-bottom: 0.5rem;">${risk.explanation || risk.mitigation}</p>
                    <div class="flag-snippet">
                        <strong>Severity:</strong> ${risk.severity.toUpperCase()} | 
                        <strong>Mitigation:</strong> ${risk.mitigation}
                    </div>
                </div>
            `;
    });
  }

  // Render compliance
  if (analysis.compliance && analysis.compliance.length > 0) {
    analysis.compliance.forEach((item) => {
      const statusColor =
        item.status === "compliant"
          ? "var(--success)"
          : item.status === "partial"
            ? "var(--risk-warning)"
            : "var(--risk-critical)";
      flagsContainer.innerHTML += `
                <div class="flag-item" style="border-left-color: ${statusColor};">
                    <h4 style="color: var(--text-primary); font-size: 0.95rem; margin-bottom: 0.35rem;">
                        <i class="fas fa-clipboard-check" style="color: ${statusColor}; margin-right: 0.5rem;"></i>
                        ${item.requirement}
                    </h4>
                    <p style="color: var(--text-secondary); font-size: 0.85rem;">${item.details}</p>
                    <div class="flag-snippet">Status: ${item.status.toUpperCase()}</div>
                </div>
            `;
    });
  }

  // Render recommendations
  if (analysis.recommendations && analysis.recommendations.length > 0) {
    analysis.recommendations.forEach((rec) => {
      flagsContainer.innerHTML += `
                <div class="flag-item" style="border-left-color: var(--accent-blue);">
                    <h4 style="color: var(--text-primary); font-size: 0.95rem; margin-bottom: 0.35rem;">
                        <i class="fas fa-lightbulb" style="color: var(--accent-blue); margin-right: 0.5rem;"></i>
                        ${rec.recommendation}
                    </h4>
                    <div class="flag-snippet">Priority: ${rec.priority.toUpperCase()}</div>
                </div>
            `;
    });
  }

  // Render annotated document
  const docContainer = document.getElementById("annotatedDoc");
  docContainer.innerHTML = generateAnnotatedHtml(originalText, analysis);

  // Show results
  document.getElementById("resultsSection").classList.remove("hidden");
  document
    .getElementById("resultsSection")
    .scrollIntoView({ behavior: "smooth" });
}

function generateAnnotatedHtml(text, analysis) {
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");

  // Highlight risk keywords
  if (analysis.risks) {
    analysis.risks.forEach((risk) => {
      const keywords = [
        "liability",
        "indemnify",
        "warranty",
        "penalty",
        "forfeit",
        "termination",
        "breach",
        "confidential",
        "proprietary",
        "arbitration",
        "waive",
        "no refunds",
        "automatic.*renew",
        "perpetual",
        "irrevocable",
        "worldwide.*license",
        "data.*share",
        "third.*party",
      ];
      keywords.forEach((kw) => {
        try {
          const regex = new RegExp(`(${kw})`, "gi");
          const isCritical =
            risk.severity === "high" || risk.severity === "critical";
          const color = isCritical
            ? "rgba(239,68,68,0.3)"
            : "rgba(245,158,11,0.3)";
          const border = isCritical ? "#ef4444" : "#f59e0b";
          html = html.replace(
            regex,
            `<mark style="background:${color};border-bottom:2px solid ${border};border-radius:3px;padding:0 2px;" title="${risk.risk}: ${risk.mitigation}">$1</mark>`,
          );
        } catch (e) {}
      });
    });
  }

  return html;
}

// ============================================
// DOWNLOAD REPORT
// ============================================
function downloadReport() {
  if (!currentAnalysis) return;

  let report = "LEGAL DOCUMENT ANALYSIS REPORT\n";
  report += "Generated by LegalLens AI\n";
  report += "================================\n\n";

  report += "SUMMARY\n";
  report += "-------\n";
  report += currentAnalysis.summary + "\n\n";

  if (currentAnalysis.overallScore !== undefined) {
    report += `Overall Score: ${currentAnalysis.overallScore}/100\n`;
    report += `Risk Level: ${currentAnalysis.riskLevel?.toUpperCase()}\n\n`;
  }

  if (currentAnalysis.keyTerms && currentAnalysis.keyTerms.length > 0) {
    report += "KEY TERMS\n";
    report += "---------\n";
    currentAnalysis.keyTerms.forEach((t) => {
      report += `${t.term}: ${t.definition} [${t.importance}]\n`;
    });
    report += "\n";
  }

  if (currentAnalysis.risks && currentAnalysis.risks.length > 0) {
    report += "RISKS IDENTIFIED\n";
    report += "----------------\n";
    currentAnalysis.risks.forEach((r) => {
      report += `[${r.severity.toUpperCase()}] ${r.risk}\n`;
      report += `    Mitigation: ${r.mitigation}\n\n`;
    });
  }

  if (currentAnalysis.compliance && currentAnalysis.compliance.length > 0) {
    report += "COMPLIANCE\n";
    report += "----------\n";
    currentAnalysis.compliance.forEach((c) => {
      report += `[${c.status.toUpperCase()}] ${c.requirement}\n`;
      report += `    ${c.details}\n\n`;
    });
  }

  if (
    currentAnalysis.recommendations &&
    currentAnalysis.recommendations.length > 0
  ) {
    report += "RECOMMENDATIONS\n";
    report += "---------------\n";
    currentAnalysis.recommendations.forEach((r) => {
      report += `[${r.priority.toUpperCase()}] ${r.recommendation}\n`;
    });
  }

  report += "\n================================\n";
  report +=
    "Disclaimer: This analysis is for informational purposes only and does not constitute legal advice.\n";

  const blob = new Blob([report], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "legallens-analysis-report.txt";
  a.click();
  URL.revokeObjectURL(url);
}

function askQuestion() {
  const q = prompt("What would you like to know about this document?");
  if (q) alert('AI Chat feature coming soon! Your question: "' + q + '"');
}

function resetApp() {
  document.getElementById("resultsSection").classList.add("hidden");
  document.getElementById("documentInput").value = "";
  document.getElementById("charCount").textContent = "0";
  hideAds();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ============================================
// AUTH MODAL
// ============================================
function showAuthModal(type) {
  const modal = document.getElementById("authModal");
  modal.classList.remove("hidden");
  switchAuthTab(type || "login");
}
function closeAuthModal() {
  document.getElementById("authModal").classList.add("hidden");
  // Reset forms
  document.getElementById("loginEmail").value = "";
  document.getElementById("loginPassword").value = "";
  document.getElementById("registerEmail").value = "";
  document.getElementById("registerPassword").value = "";
  document.getElementById("registerName").value = "";
}

function switchAuthTab(tab) {
  const loginForm = document.getElementById("auth-login");
  const registerForm = document.getElementById("auth-register");
  const loginTab = document.getElementById("auth-tab-login");
  const registerTab = document.getElementById("auth-tab-register");
  const slider = document.getElementById("tabSlider");

  if (tab === "login") {
    loginForm.classList.remove("hidden");
    registerForm.classList.add("hidden");
    loginTab.classList.add("active");
    registerTab.classList.remove("active");
    slider.classList.remove("right");
  } else {
    loginForm.classList.add("hidden");
    registerForm.classList.remove("hidden");
    loginTab.classList.remove("active");
    registerTab.classList.add("active");
    slider.classList.add("right");
  }
}

// Toggle password visibility
function togglePassword(inputId) {
  const input = document.getElementById(inputId);
  const icon = input.parentElement.querySelector(".toggle-password i");
  if (input.type === "password") {
    input.type = "text";
    icon.classList.remove("fa-eye");
    icon.classList.add("fa-eye-slash");
  } else {
    input.type = "password";
    icon.classList.remove("fa-eye-slash");
    icon.classList.add("fa-eye");
  }
}

// ============================================
// UPGRADE MODAL
// ============================================
function showUpgradeModal() {
  document.getElementById("upgradeModal").classList.remove("hidden");
}

function closeUpgradeModal() {
  document.getElementById("upgradeModal").classList.add("hidden");
}

// ============================================
// AUTH HANDLERS
// ============================================
async function handleRegister() {
  const email = document.getElementById("registerEmail").value;
  const password = document.getElementById("registerPassword").value;
  const name = document.getElementById("registerName").value;

  if (!email || !password || !name) {
    alert("Please fill in all fields");
    return;
  }

  try {
    const response = await fetch(`${API_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, name }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Registration failed");
    }

    localStorage.setItem("token", data.token);
    setCurrentUser(data.user);
    closeAuthModal();
    alert("Account created! You can now analyze documents with AI.");
  } catch (e) {
    alert(e.message || "Registration failed");
  }
}

async function handleLogin() {
  const email = document.getElementById("loginEmail").value;
  const password = document.getElementById("loginPassword").value;

  if (!email || !password) {
    alert("Please fill in all fields");
    return;
  }

  try {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Login failed");
    }

    localStorage.setItem("token", data.token);
    setCurrentUser(data.user);
    closeAuthModal();
    alert("Welcome back!");
  } catch (e) {
    alert(e.message || "Login failed");
  }
}

function setCurrentUser(user) {
  currentUser = user;
  updateNavForUser();
}

function updateNavForUser() {
  const navLinks = document.getElementById("navLinks");
  if (!navLinks) return;

  if (currentUser) {
    const isPremium =
      currentUser.tier === "premium" &&
      currentUser.subscriptionStatus === "active";
    navLinks.innerHTML = `
            <a href="#features">Features</a>
            <a href="#how-it-works">How It Works</a>
            <span style="color: var(--text-secondary); font-size: 0.85rem;">${currentUser.name}</span>
            <span class="badge" style="background: ${isPremium ? "rgba(245,158,11,0.2)" : "rgba(59,130,246,0.2)"}; color: ${isPremium ? "var(--risk-warning)" : "var(--accent-blue)"}; font-size: 0.75rem;">
                ${isPremium ? "Premium" : "Free"}
            </span>
            <button class="btn btn-secondary" onclick="logout()" style="font-size: 0.85rem; padding: 0.4rem 0.8rem;">Logout</button>
        `;
  } else {
    navLinks.innerHTML = `
            <a href="#features">Features</a>
            <a href="#how-it-works">How It Works</a>
            <button class="btn btn-primary" onclick="showAuthModal('login')">Sign In</button>
        `;
  }
}

function logout() {
  localStorage.removeItem("token");
  currentUser = null;
  hideAds();
  updateNavForUser();
  location.reload();
}

// ============================================
// STRIPE UPGRADE
// ============================================
async function handleUpgrade() {
  if (!currentUser) {
    showAuthModal("register");
    return;
  }

  try {
    const response = await fetch(`${API_URL}/subscriptions/create-checkout`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${localStorage.getItem("token")}`,
        "Content-Type": "application/json",
      },
    });

    const data = await response.json();

    if (data.url) {
      window.location.href = data.url;
    } else {
      throw new Error("Could not start checkout");
    }
  } catch (e) {
    alert(e.message || "Could not start checkout");
  }
}

// ============================================
// CHECK SESSION ON LOAD
// ============================================
async function checkSession() {
  const token = localStorage.getItem("token");
  if (!token) {
    updateNavForUser();
    return;
  }

  try {
    const response = await fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new Error("Session expired");
    }

    const data = await response.json();
    setCurrentUser(data);

    // Check for Stripe redirect
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("success") === "true") {
      alert("Payment successful! Welcome to Premium!");
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    if (urlParams.get("canceled") === "true") {
      alert("Payment canceled. You can upgrade anytime!");
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  } catch (e) {
    localStorage.removeItem("token");
    updateNavForUser();
  }
}

// ============================================
// MOBILE NAV
// ============================================
function toggleNav() {
  const nav = document.getElementById("navLinks");
  nav.classList.toggle("active");
}

// Start
checkSession();
