// ============================================
// LegalLens - Frontend Application
// Firebase Auth + Cloud Functions Backend
// ============================================

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";

// ============================================
// CONFIGURATION
// ============================================

// Replace with your Firebase Cloud Functions URL
const API_URL = 'https://us-central1-YOUR-PROJECT.cloudfunctions.net';
// Or if using Firebase Hosting rewrite: const API_URL = '/api';

let currentUser = null;
let userData = null;
let currentAnalysis = null;
let adTimer = null;

// ============================================
// AUTH STATE LISTENER
// ============================================

onAuthStateChanged(window.firebaseAuth, async (user) => {
  currentUser = user;
  if (user) {
    updateUIForUser(user);
    await loadUserData();
  } else {
    updateUIForGuest();
  }
});

function updateUIForUser(user) {
  document.getElementById('navAuth').classList.add('hidden');
  document.getElementById('navUser').classList.remove('hidden');
  document.getElementById('userName').textContent = user.displayName || user.email;
}

function updateUIForGuest() {
  document.getElementById('navAuth').classList.remove('hidden');
  document.getElementById('navUser').classList.add('hidden');
  document.getElementById('limitBanner').classList.add('hidden');
  document.getElementById('premiumBadge').classList.add('hidden');
  document.getElementById('adContainer').classList.remove('hidden');
}

// ============================================
// USER DATA
// ============================================

async function loadUserData() {
  if (!currentUser) return;

  try {
    const token = await currentUser.getIdToken();
    const res = await fetch(`${API_URL}/getUserStatus`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!res.ok) throw new Error('Failed to load user data');

    userData = await res.json();

    // Update UI based on tier
    if (userData.tier === 'premium' && userData.subscriptionStatus === 'active') {
      document.getElementById('premiumBadge').classList.remove('hidden');
      document.getElementById('limitBanner').classList.add('hidden');
      document.getElementById('adContainer').classList.add('hidden');
    } else {
      document.getElementById('premiumBadge').classList.add('hidden');
      document.getElementById('limitBanner').classList.remove('hidden');
      document.getElementById('remainingCount').textContent = userData.remaining;
      document.getElementById('adContainer').classList.remove('hidden');
    }
  } catch (error) {
    console.error('Load user data error:', error);
  }
}

// ============================================
// AUTH FUNCTIONS
// ============================================

async function handleRegister(event) {
  event.preventDefault();
  const btn = event.target.querySelector('button[type="submit"]');
  const spinner = btn.querySelector('.spinner');
  const btnText = btn.querySelector('.btn-text');
  const errorEl = document.getElementById('registerError');

  const name = document.getElementById('registerName').value;
  const email = document.getElementById('registerEmail').value;
  const password = document.getElementById('registerPassword').value;

  btn.disabled = true;
  spinner.classList.remove('hidden');
  btnText.classList.add('hidden');
  errorEl.classList.add('hidden');

  try {
    const userCredential = await createUserWithEmailAndPassword(window.firebaseAuth, email, password);
    await updateProfile(userCredential.user, { displayName: name });

    // Save name to Firestore via backend
    const token = await userCredential.user.getIdToken();
    await fetch(`${API_URL}/updateProfile`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ name })
    });

    closeAuthModal();
    showToast('Account created successfully!');
  } catch (error) {
    console.error('Register error:', error);
    errorEl.textContent = getAuthErrorMessage(error.code);
    errorEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    spinner.classList.add('hidden');
    btnText.classList.remove('hidden');
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const btn = event.target.querySelector('button[type="submit"]');
  const spinner = btn.querySelector('.spinner');
  const btnText = btn.querySelector('.btn-text');
  const errorEl = document.getElementById('loginError');

  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;

  btn.disabled = true;
  spinner.classList.remove('hidden');
  btnText.classList.add('hidden');
  errorEl.classList.add('hidden');

  try {
    await signInWithEmailAndPassword(window.firebaseAuth, email, password);
    closeAuthModal();
    showToast('Welcome back!');
  } catch (error) {
    console.error('Login error:', error);
    errorEl.textContent = getAuthErrorMessage(error.code);
    errorEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    spinner.classList.add('hidden');
    btnText.classList.remove('hidden');
  }
}

async function handleLogout() {
  try {
    await signOut(window.firebaseAuth);
    userData = null;
    showToast('Logged out successfully');
  } catch (error) {
    showToast('Error logging out', 'error');
  }
}

function getAuthErrorMessage(code) {
  const messages = {
    'auth/email-already-in-use': 'Email already registered. Please sign in.',
    'auth/invalid-email': 'Invalid email address.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/wrong-password': 'Incorrect password.',
    'auth/invalid-credential': 'Invalid email or password.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.'
  };
  return messages[code] || 'Authentication failed. Please try again.';
}

// ============================================
// AUTH MODAL
// ============================================

function openAuthModal(tab = 'login') {
  document.getElementById('authModal').classList.remove('hidden');
  switchAuthTab(tab);
  document.body.style.overflow = 'hidden';
}

function closeAuthModal() {
  document.getElementById('authModal').classList.add('hidden');
  document.body.style.overflow = '';
  document.getElementById('loginForm').reset();
  document.getElementById('registerForm').reset();
  document.getElementById('loginError').classList.add('hidden');
  document.getElementById('registerError').classList.add('hidden');
}

function switchAuthTab(tab) {
  const loginTab = document.getElementById('loginTab');
  const registerTab = document.getElementById('registerTab');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  if (tab === 'login') {
    loginTab.classList.add('active');
    registerTab.classList.remove('active');
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
  } else {
    loginTab.classList.remove('active');
    registerTab.classList.add('active');
    loginForm.classList.add('hidden');
    registerForm.classList.remove('hidden');
  }
}

// ============================================
// UPGRADE MODAL
// ============================================

function openUpgradeModal() {
  document.getElementById('upgradeModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeUpgradeModal() {
  document.getElementById('upgradeModal').classList.add('hidden');
  document.body.style.overflow = '';
}

async function startCheckout() {
  if (!currentUser) {
    closeUpgradeModal();
    openAuthModal('register');
    return;
  }

  const btn = document.getElementById('checkoutBtn');
  const spinner = btn.querySelector('.spinner');
  const btnText = btn.querySelector('.btn-text');

  btn.disabled = true;
  spinner.classList.remove('hidden');
  btnText.classList.add('hidden');

  try {
    const token = await currentUser.getIdToken();
    const res = await fetch(`${API_URL}/createCheckout`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    });

    const data = await res.json();
    if (data.url) {
      window.location.href = data.url;
    } else {
      throw new Error('No checkout URL returned');
    }
  } catch (error) {
    console.error('Checkout error:', error);
    showToast('Failed to start checkout. Please try again.', 'error');
  } finally {
    btn.disabled = false;
    spinner.classList.add('hidden');
    btnText.classList.remove('hidden');
  }
}

// ============================================
// FILE UPLOAD & ANALYSIS
// ============================================

const uploadArea = document.getElementById('uploadArea');
if (uploadArea) {
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    uploadArea.addEventListener(eventName, preventDefaults, false);
  });

  function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  ['dragenter', 'dragover'].forEach(eventName => {
    uploadArea.addEventListener(eventName, () => uploadArea.classList.add('dragover'), false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    uploadArea.addEventListener(eventName, () => uploadArea.classList.remove('dragover'), false);
  });

  uploadArea.addEventListener('drop', handleDrop, false);
}

function handleDrop(e) {
  const dt = e.dataTransfer;
  const files = dt.files;
  if (files.length) handleFile(files[0]);
}

function handleFileSelect(event) {
  const file = event.target.files[0];
  if (file) handleFile(file);
}

async function handleFile(file) {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }

  const allowedTypes = ['application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'];
  const allowedExts = ['.pdf', '.txt', '.docx', '.doc'];
  const ext = '.' + file.name.split('.').pop().toLowerCase();

  if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
    showToast('Please upload PDF, DOCX, or TXT files', 'error');
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    showToast('File size must be under 10MB', 'error');
    return;
  }

  let text = '';
  try {
    if (file.type === 'application/pdf' || ext === '.pdf') {
      text = await extractPDFText(file);
    } else if (file.type === 'text/plain' || ext === '.txt') {
      text = await file.text();
    } else {
      showToast('DOCX support coming soon. Please convert to PDF or paste text.', 'error');
      return;
    }
  } catch (error) {
    showToast('Error reading file', 'error');
    return;
  }

  await analyzeDocument(text, file.name, file.type, file.size);
}

async function extractPDFText(file) {
  const arrayBuffer = await file.arrayBuffer();
  const text = new TextDecoder('utf-8').decode(arrayBuffer);

  const streams = text.match(/stream\r?\n([\s\S]*?)\r?\nendstream/g);
  if (streams) {
    let extracted = '';
    for (const stream of streams) {
      const content = stream.replace(/stream\r?\n/, '').replace(/\r?\nendstream/, '');
      const clean = content.replace(/[^\x20-\x7E\n\r\t]/g, '');
      extracted += clean + ' ';
    }
    if (extracted.length > 100) return extracted;
  }

  return text.replace(/<<[^>>]*>>/g, '').replace(/\/[^\s]*\s/g, ' ').replace(/[^\x20-\x7E\n\r\t]/g, ' ').substring(0, 50000);
}

// Text input
const textInput = document.getElementById('textInput');
const analyzeTextBtn = document.getElementById('analyzeTextBtn');
const charCount = document.getElementById('charCount');

if (textInput) {
  textInput.addEventListener('input', () => {
    const len = textInput.value.length;
    charCount.textContent = `${len.toLocaleString()} characters`;
    analyzeTextBtn.disabled = len < 50;
  });
}

async function analyzeText() {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }

  const text = textInput.value.trim();
  if (text.length < 50) {
    showToast('Please enter at least 50 characters', 'error');
    return;
  }

  await analyzeDocument(text, 'Pasted Text', 'text/plain', text.length);
}

async function analyzeDocument(text, fileName, fileType, fileSize) {
  const shouldShowAd = !userData || (userData.tier !== 'premium' || userData.subscriptionStatus !== 'active');

  if (shouldShowAd) {
    await showInterstitialAd();
  }

  const btn = document.getElementById('analyzeTextBtn');
  const spinner = btn.querySelector('.spinner');
  const btnText = btn.querySelector('.btn-text');

  btn.disabled = true;
  spinner.classList.remove('hidden');
  btnText.classList.add('hidden');

  try {
    const token = await currentUser.getIdToken();
    const res = await fetch(`${API_URL}/analyzeDocument`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        text: text.substring(0, 50000),
        fileName,
        fileType,
        fileSize
      })
    });

    const data = await res.json();

    if (!res.ok) {
      if (data.upgradeRequired) {
        openUpgradeModal();
        throw new Error('Monthly limit reached. Upgrade to continue.');
      }
      throw new Error(data.error || 'Analysis failed');
    }

    currentAnalysis = data.analysis;
    displayResults(data.analysis, fileName);

    if (data.remaining !== undefined && data.remaining !== Infinity) {
      document.getElementById('remainingCount').textContent = Math.max(0, data.remaining);
    }

    showToast('Analysis complete!');
  } catch (error) {
    console.error('Analysis error:', error);
    showToast(error.message, 'error');
  } finally {
    btn.disabled = false;
    spinner.classList.add('hidden');
    btnText.classList.remove('hidden');
  }
}

// ============================================
// INTERSTITIAL AD
// ============================================

function showInterstitialAd() {
  return new Promise((resolve) => {
    const modal = document.getElementById('adModal');
    const timerText = document.getElementById('timerText');
    const timerCircle = document.getElementById('timerCircle');
    const continueBtn = document.getElementById('continueAfterAd');
    const countdownSpan = document.getElementById('adCountdown');

    modal.classList.remove('hidden');
    let seconds = 5;
    timerText.textContent = seconds;
    countdownSpan.textContent = `(${seconds})`;
    continueBtn.disabled = true;

    timerCircle.style.strokeDashoffset = '0';
    timerCircle.style.transition = 'stroke-dashoffset 5s linear';
    setTimeout(() => {
      timerCircle.style.strokeDashoffset = '100';
    }, 50);

    adTimer = setInterval(() => {
      seconds--;
      timerText.textContent = seconds;
      countdownSpan.textContent = `(${seconds})`;

      if (seconds <= 0) {
        clearInterval(adTimer);
        continueBtn.disabled = false;
        continueBtn.textContent = 'Continue to Results';
        timerText.textContent = '✓';
        timerCircle.style.stroke = '#22c55e';
      }
    }, 1000);

    window._adResolve = resolve;
  });
}

function continueAfterAd() {
  document.getElementById('adModal').classList.add('hidden');
  if (window._adResolve) {
    window._adResolve();
    window._adResolve = null;
  }
}

function skipAdAndUpgrade() {
  clearInterval(adTimer);
  document.getElementById('adModal').classList.add('hidden');
  openUpgradeModal();
  if (window._adResolve) {
    window._adResolve();
    window._adResolve = null;
  }
}

// ============================================
// DISPLAY RESULTS
// ============================================

function displayResults(analysis, fileName) {
  const resultsSection = document.getElementById('resultsSection');
  resultsSection.classList.remove('hidden');
  resultsSection.scrollIntoView({ behavior: 'smooth' });

  const score = analysis.overallScore || 50;
  const scoreProgress = document.getElementById('scoreProgress');
  const scoreNumber = document.getElementById('scoreNumber');
  const riskBadge = document.getElementById('riskBadge');
  const scoreSummary = document.getElementById('scoreSummary');

  scoreProgress.style.strokeDasharray = `${score}, 100`;
  scoreNumber.textContent = score;

  const riskLevel = analysis.riskLevel || 'medium';
  riskBadge.textContent = riskLevel.toUpperCase() + ' RISK';
  riskBadge.className = 'risk-badge ' + riskLevel;

  scoreSummary.textContent = analysis.summary || `Analysis of ${fileName}`;

  document.getElementById('summaryContent').textContent = analysis.summary || 'No summary available.';

  const termsList = document.getElementById('termsList');
  termsList.innerHTML = '';
  if (analysis.keyTerms && analysis.keyTerms.length) {
    analysis.keyTerms.forEach(term => {
      const importance = (term.importance || 'medium').toLowerCase();
      termsList.innerHTML += `
        <div class="term-item ${importance}">
          <div class="term-header">
            <span class="term-name">${escapeHtml(term.term)}</span>
            <span class="importance-badge ${importance}">${term.importance || 'Medium'}</span>
          </div>
          <p class="term-definition">${escapeHtml(term.definition || '')}</p>
        </div>
      `;
    });
  } else {
    termsList.innerHTML = '<p class="result-content">No key terms identified.</p>';
  }

  const risksList = document.getElementById('risksList');
  risksList.innerHTML = '';
  if (analysis.risks && analysis.risks.length) {
    analysis.risks.forEach(risk => {
      const severity = (risk.severity || 'medium').toLowerCase();
      risksList.innerHTML += `
        <div class="risk-item">
          <div class="risk-header">
            <span class="risk-name">${escapeHtml(risk.risk)}</span>
            <span class="severity-badge ${severity}">${risk.severity || 'Medium'}</span>
          </div>
          <p class="risk-mitigation"><strong>Mitigation:</strong> ${escapeHtml(risk.mitigation || 'Review carefully')}</p>
        </div>
      `;
    });
  } else {
    risksList.innerHTML = '<p class="result-content">No significant risks identified.</p>';
  }

  const complianceList = document.getElementById('complianceList');
  complianceList.innerHTML = '';
  if (analysis.compliance && analysis.compliance.length) {
    analysis.compliance.forEach(item => {
      const status = (item.status || 'partial').toLowerCase().replace('-', '');
      complianceList.innerHTML += `
        <div class="compliance-item">
          <div class="compliance-header">
            <span class="compliance-req">${escapeHtml(item.requirement)}</span>
            <span class="status-badge ${status}">${item.status || 'Partial'}</span>
          </div>
          <p class="compliance-details">${escapeHtml(item.details || '')}</p>
        </div>
      `;
    });
  } else {
    complianceList.innerHTML = '<p class="result-content">No compliance items identified.</p>';
  }

  const recommendationsList = document.getElementById('recommendationsList');
  recommendationsList.innerHTML = '';
  if (analysis.recommendations && analysis.recommendations.length) {
    analysis.recommendations.forEach(rec => {
      const priority = (rec.priority || 'medium').toLowerCase();
      recommendationsList.innerHTML += `
        <div class="recommendation-item">
          <div class="rec-header">
            <span class="rec-text">${escapeHtml(rec.recommendation)}</span>
            <span class="priority-badge ${priority}">${rec.priority || 'Medium'}</span>
          </div>
        </div>
      `;
    });
  } else {
    recommendationsList.innerHTML = '<p class="result-content">No recommendations available.</p>';
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function resetAnalyzer() {
  document.getElementById('resultsSection').classList.add('hidden');
  document.getElementById('textInput').value = '';
  document.getElementById('charCount').textContent = '0 characters';
  document.getElementById('analyzeTextBtn').disabled = true;
  document.getElementById('fileInput').value = '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function scrollToAnalyzer() {
  if (!currentUser) {
    openAuthModal('register');
    return;
  }
  document.getElementById('analyzer').scrollIntoView({ behavior: 'smooth' });
}

// ============================================
// RESULT ACTIONS
// ============================================

function copyResults() {
  if (!currentAnalysis) return;

  const text = formatResultsForCopy(currentAnalysis);
  navigator.clipboard.writeText(text).then(() => {
    showToast('Results copied to clipboard!');
  }).catch(() => {
    showToast('Failed to copy', 'error');
  });
}

function downloadResults() {
  if (!currentAnalysis) return;

  const text = formatResultsForCopy(currentAnalysis);
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `legallens-analysis-${new Date().toISOString().split('T')[0]}.txt`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Report downloaded!');
}

function formatResultsForCopy(analysis) {
  let text = 'LEGAL LENS - DOCUMENT ANALYSIS REPORT\n';
  text += '='.repeat(50) + '\n\n';
  text += `Overall Score: ${analysis.overallScore || 'N/A'}/100\n`;
  text += `Risk Level: ${(analysis.riskLevel || 'Medium').toUpperCase()}\n\n`;

  text += 'EXECUTIVE SUMMARY\n';
  text += '-'.repeat(30) + '\n';
  text += (analysis.summary || 'No summary available.') + '\n\n';

  if (analysis.keyTerms?.length) {
    text += 'KEY TERMS\n';
    text += '-'.repeat(30) + '\n';
    analysis.keyTerms.forEach(t => {
      text += `• ${t.term} (${t.importance || 'Medium'}): ${t.definition || ''}\n`;
    });
    text += '\n';
  }

  if (analysis.risks?.length) {
    text += 'RISK ASSESSMENT\n';
    text += '-'.repeat(30) + '\n';
    analysis.risks.forEach(r => {
      text += `• ${r.risk} [${r.severity || 'Medium'}]\n`;
      text += `  Mitigation: ${r.mitigation || 'Review carefully'}\n`;
    });
    text += '\n';
  }

  if (analysis.compliance?.length) {
    text += 'COMPLIANCE STATUS\n';
    text += '-'.repeat(30) + '\n';
    analysis.compliance.forEach(c => {
      text += `• ${c.requirement} [${c.status || 'Partial'}]\n`;
      text += `  ${c.details || ''}\n`;
    });
    text += '\n';
  }

  if (analysis.recommendations?.length) {
    text += 'RECOMMENDATIONS\n';
    text += '-'.repeat(30) + '\n';
    analysis.recommendations.forEach(r => {
      text += `• ${r.recommendation} [${r.priority || 'Medium'}]\n`;
    });
  }

  text += '\n' + '='.repeat(50) + '\n';
  text += 'Generated by LegalLens AI | Not legal advice\n';
  return text;
}

// ============================================
// DOCUMENT HISTORY
// ============================================

async function showHistory() {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }

  const historySection = document.getElementById('historySection');
  const historyList = document.getElementById('historyList');

  historySection.classList.remove('hidden');
  historyList.innerHTML = '<div class="history-empty">Loading...</div>';
  historySection.scrollIntoView({ behavior: 'smooth' });

  try {
    const token = await currentUser.getIdToken();
    const res = await fetch(`${API_URL}/getHistory`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    const documents = await res.json();

    if (!documents.length) {
      historyList.innerHTML = '<div class="history-empty">No documents analyzed yet</div>';
      return;
    }

    historyList.innerHTML = '';
    documents.forEach(doc => {
      const score = doc.analysis?.overallScore || 0;
      const date = new Date(doc.createdAt).toLocaleDateString();

      const item = document.createElement('div');
      item.className = 'history-item';
      item.innerHTML = `
        <div class="history-info">
          <h4>${escapeHtml(doc.fileName)}</h4>
          <div class="history-meta">${date} &bull; ${doc.fileType || 'Unknown'}</div>
        </div>
        <div class="history-score" style="color: ${score >= 70 ? '#4ade80' : score >= 40 ? '#fbbf24' : '#f87171'}">${score}</div>
      `;
      item.onclick = () => {
        currentAnalysis = doc.analysis;
        displayResults(doc.analysis, doc.fileName);
        closeHistory();
      };
      historyList.appendChild(item);
    });
  } catch (error) {
    console.error('History error:', error);
    historyList.innerHTML = '<div class="history-empty">Error loading history</div>';
  }
}

function closeHistory() {
  document.getElementById('historySection').classList.add('hidden');
}

// ============================================
// TOAST NOTIFICATIONS
// ============================================

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  const toastIcon = document.getElementById('toastIcon');
  const toastMessage = document.getElementById('toastMessage');

  toastIcon.textContent = type === 'error' ? '!' : '✓';
  toastMessage.textContent = message;
  toast.classList.remove('hidden');

  setTimeout(() => {
    toast.classList.add('hidden');
  }, 4000);
}

// ============================================
// CLOSE MODALS ON BACKDROP CLICK
// ============================================

document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      overlay.classList.add('hidden');
      document.body.style.overflow = '';
      if (overlay.id === 'adModal' && adTimer) {
        clearInterval(adTimer);
        if (window._adResolve) {
          window._adResolve();
          window._adResolve = null;
        }
      }
    }
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.classList.add('hidden');
    });
    document.body.style.overflow = '';
  }
});

// ============================================
// URL PARAMS (Stripe redirect)
// ============================================

const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('success') === 'true') {
  showToast('Welcome to Premium! Your subscription is active.');
  window.history.replaceState({}, document.title, window.location.pathname);
}
if (urlParams.get('canceled') === 'true') {
  showToast('Subscription canceled. You can upgrade anytime.', 'error');
  window.history.replaceState({}, document.title, window.location.pathname);
}

// ============================================
// EXPOSE FUNCTIONS TO GLOBAL SCOPE
// ============================================

window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;
window.switchAuthTab = switchAuthTab;
window.handleLogin = handleLogin;
window.handleRegister = handleRegister;
window.handleLogout = handleLogout;
window.openUpgradeModal = openUpgradeModal;
window.closeUpgradeModal = closeUpgradeModal;
window.startCheckout = startCheckout;
window.handleFileSelect = handleFileSelect;
window.analyzeText = analyzeText;
window.resetAnalyzer = resetAnalyzer;
window.scrollToAnalyzer = scrollToAnalyzer;
window.copyResults = copyResults;
window.downloadResults = downloadResults;
window.showHistory = showHistory;
window.closeHistory = closeHistory;
window.continueAfterAd = continueAfterAd;
window.skipAdAndUpgrade = skipAdAndUpgrade;

console.log('LegalLens app loaded');
