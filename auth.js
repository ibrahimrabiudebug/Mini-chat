// ============================================
// PHONE AUTH FOR MINI-CHAT - SIMPLIFIED VERSION
// Fixed initialization issue
// ============================================

// Global variables
let recaptchaVerifier = null;
let verificationId = null;
let currentPhoneNumber = null;
let resendTimer = null;
let resendCountdown = 60;
const MAX_OTP_ATTEMPTS = 5;
let otpAttempts = 0;

// DOM elements
let phoneInput, otpInput, recaptchaContainer;
let loginSection, otpSection;
let resendBtn, backBtn;
let statusMessage;

// Initialize UI
function initUI() {
  phoneInput = document.getElementById('phone');
  otpInput = document.getElementById('otp');
  recaptchaContainer = document.getElementById('recaptcha-container');
  loginSection = document.getElementById('login-section');
  otpSection = document.getElementById('otp-section');
  
  // Create status message if not exists
  if (!document.getElementById('status-message')) {
    statusMessage = document.createElement('div');
    statusMessage.id = 'status-message';
    statusMessage.style.cssText = `
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      padding: 10px 20px;
      border-radius: 5px;
      background: #333;
      color: white;
      z-index: 1000;
      display: none;
      font-size: 14px;
      max-width: 90%;
      text-align: center;
    `;
    document.body.appendChild(statusMessage);
  } else {
    statusMessage = document.getElementById('status-message');
  }
  
  // Add resend button if not exists
  if (!document.getElementById('resend-btn')) {
    resendBtn = document.createElement('button');
    resendBtn.id = 'resend-btn';
    resendBtn.textContent = `Resend OTP (60s)`;
    resendBtn.style.cssText = `
      margin-top: 10px;
      padding: 8px 15px;
      background: #666;
      color: white;
      border: none;
      border-radius: 5px;
      cursor: pointer;
      font-size: 14px;
    `;
    resendBtn.onclick = resendOTP;
    resendBtn.disabled = true;
    otpSection.appendChild(resendBtn);
  }
  
  // Add back button if not exists
  if (!document.getElementById('back-btn')) {
    backBtn = document.createElement('button');
    backBtn.id = 'back-btn';
    backBtn.textContent = '← Back';
    backBtn.style.cssText = `
      margin-top: 10px;
      padding: 8px 15px;
      background: transparent;
      color: #8e2de2;
      border: 1px solid #8e2de2;
      border-radius: 5px;
      cursor: pointer;
      font-size: 14px;
    `;
    backBtn.onclick = goBackToPhone;
    otpSection.appendChild(backBtn);
  }
  
  // Auto-focus phone input
  setTimeout(() => phoneInput?.focus(), 100);
}

// Show status message
function showStatus(message, type = 'info', duration = 3000) {
  if (!statusMessage) return;
  
  const colors = {
    info: '#2196F3',
    success: '#4CAF50',
    warning: '#ff9800',
    error: '#f44336'
  };
  
  statusMessage.textContent = message;
  statusMessage.style.background = colors[type] || colors.info;
  statusMessage.style.display = 'block';
  
  if (duration > 0) {
    setTimeout(() => {
      statusMessage.style.display = 'none';
    }, duration);
  }
}

// Validate phone number
function validatePhoneNumber(phone) {
  if (!phone || phone.trim() === '') {
    throw new Error('Phone number is required');
  }
  
  // Basic E.164 validation
  const phoneRegex = /^\+[1-9]\d{1,14}$/;
  if (!phoneRegex.test(phone)) {
    throw new Error('Please enter a valid phone number with country code (e.g., +2348000000000)');
  }
  
  return phone.trim();
}

// Initialize reCAPTCHA
async function initRecaptcha() {
  return new Promise((resolve, reject) => {
    try {
      // Clear previous reCAPTCHA
      if (recaptchaVerifier) {
        recaptchaVerifier.clear();
      }
      
      const auth = FirebaseManager.getAuth();
      
      recaptchaVerifier = new firebase.auth.RecaptchaVerifier(recaptchaContainer, {
        'size': 'normal',
        'callback': (response) => {
          console.log('reCAPTCHA solved');
          resolve(response);
        },
        'expired-callback': () => {
          showStatus('reCAPTCHA expired. Please solve again.', 'warning');
          reject(new Error('reCAPTCHA expired'));
        }
      });
      
      recaptchaVerifier.render().then(resolve).catch(reject);
      
    } catch (error) {
      console.error('reCAPTCHA init failed:', error);
      reject(error);
    }
  });
}

// Send OTP - FIXED VERSION WITH PROPER INITIALIZATION
async function sendOTP() {
  try {
    // Step 1: Get phone number
    const phone = phoneInput.value.trim();
    if (!phone) {
      showStatus('Please enter your phone number', 'warning');
      phoneInput.focus();
      return;
    }
    
    // Step 2: Validate phone
    currentPhoneNumber = validatePhoneNumber(phone);
    
    // Step 3: ENSURE FIREBASE IS INITIALIZED FIRST
    showStatus('Initializing Firebase...', 'info');
    console.log('Initializing Firebase before sending OTP...');
    
    const initResult = await FirebaseManager.initialize();
    if (!initResult.success) {
      throw new Error('Failed to initialize Firebase');
    }
    
    // Step 4: Initialize reCAPTCHA
    showStatus('Setting up verification...', 'info');
    await initRecaptcha();
    
    // Step 5: Send OTP
    showStatus('Sending OTP...', 'info');
    
    const auth = FirebaseManager.getAuth();
    const provider = new firebase.auth.PhoneAuthProvider(auth);
    
    verificationId = await provider.verifyPhoneNumber(
      currentPhoneNumber,
      recaptchaVerifier
    );
    
    // Step 6: Show OTP section
    loginSection.style.display = 'none';
    otpSection.style.display = 'block';
    
    // Start resend timer
    startResendTimer();
    
    showStatus(`OTP sent to ${currentPhoneNumber}`, 'success');
    console.log('OTP sent successfully');
    
    // Auto-focus OTP input
    setTimeout(() => otpInput?.focus(), 100);
    
  } catch (error) {
    console.error('Send OTP error:', error);
    
    // Handle specific errors
    let errorMessage = 'Failed to send OTP';
    
    if (error.code === 'auth/invalid-phone-number') {
      errorMessage = 'Invalid phone number format';
    } else if (error.code === 'auth/quota-exceeded') {
      errorMessage = 'Too many attempts. Please try again later';
    } else if (error.code === 'auth/too-many-requests') {
      errorMessage = 'Too many requests. Please wait before trying again';
    } else if (error.message.includes('Firebase not initialized')) {
      errorMessage = 'System initialization failed. Please refresh the page';
    } else {
      errorMessage = error.message || error;
    }
    
    showStatus(errorMessage, 'error');
    
    // Clear reCAPTCHA on error
    if (recaptchaVerifier) {
      try {
        recaptchaVerifier.clear();
        recaptchaVerifier = null;
      } catch (e) {
        console.warn('Could not clear reCAPTCHA:', e);
      }
    }
  }
}

// Verify OTP
async function verifyOTP() {
  try {
    otpAttempts++;
    
    if (otpAttempts > MAX_OTP_ATTEMPTS) {
      throw new Error('Too many OTP attempts. Please request a new OTP');
    }
    
    const otp = otpInput.value.trim();
    if (!otp || otp.length < 6) {
      showStatus('Please enter a valid 6-digit OTP', 'warning');
      otpInput.focus();
      return;
    }
    
    if (!verificationId) {
      throw new Error('No verification in progress. Please request a new OTP');
    }
    
    showStatus('Verifying OTP...', 'info');
    
    const auth = FirebaseManager.getAuth();
    const credential = firebase.auth.PhoneAuthProvider.credential(verificationId, otp);
    
    const userCredential = await auth.signInWithCredential(credential);
    
    // Save user info
    const user = userCredential.user;
    const userData = {
      uid: user.uid,
      phoneNumber: user.phoneNumber,
      lastLogin: new Date().toISOString()
    };
    
    localStorage.setItem('chat_user', JSON.stringify(userData));
    
    showStatus('Login successful! Redirecting...', 'success');
    console.log('User logged in:', user.phoneNumber);
    
    // Clear OTP attempts
    otpAttempts = 0;
    
    // Redirect to chat
    setTimeout(() => {
      window.location.href = 'chat.html';
    }, 1500);
    
  } catch (error) {
    console.error('Verify OTP error:', error);
    
    let errorMessage = 'OTP verification failed';
    
    if (error.code === 'auth/invalid-verification-code') {
      errorMessage = 'Invalid OTP code';
      otpInput.value = '';
      otpInput.focus();
    } else if (error.code === 'auth/code-expired') {
      errorMessage = 'OTP has expired. Please request a new one';
    } else if (error.code === 'auth/session-expired') {
      errorMessage = 'Session expired. Please try again';
    }
    
    showStatus(errorMessage, 'error');
  }
}

// Resend OTP
async function resendOTP() {
  try {
    if (!currentPhoneNumber) {
      throw new Error('No phone number available');
    }
    
    // Clear previous reCAPTCHA
    if (recaptchaVerifier) {
      recaptchaVerifier.clear();
      recaptchaVerifier = null;
    }
    
    // Clear verification ID
    verificationId = null;
    
    showStatus('Resending OTP...', 'info');
    
    // Send new OTP
    await sendOTP();
    
  } catch (error) {
    console.error('Resend OTP error:', error);
    showStatus('Failed to resend OTP: ' + error.message, 'error');
  }
}

// Go back to phone input
function goBackToPhone() {
  otpSection.style.display = 'none';
  loginSection.style.display = 'block';
  
  // Clear OTP input
  otpInput.value = '';
  
  // Clear reCAPTCHA
  if (recaptchaVerifier) {
    recaptchaVerifier.clear();
    recaptchaVerifier = null;
  }
  
  // Clear timer
  clearResendTimer();
  
  // Focus phone input
  setTimeout(() => phoneInput?.focus(), 100);
}

// Timer functions
function startResendTimer() {
  clearResendTimer();
  resendCountdown = 60;
  
  resendBtn.disabled = true;
  updateResendButton();
  
  resendTimer = setInterval(() => {
    resendCountdown--;
    updateResendButton();
    
    if (resendCountdown <= 0) {
      clearResendTimer();
      resendBtn.disabled = false;
      resendBtn.textContent = 'Resend OTP';
    }
  }, 1000);
}

function clearResendTimer() {
  if (resendTimer) {
    clearInterval(resendTimer);
    resendTimer = null;
  }
}

function updateResendButton() {
  if (resendBtn) {
    resendBtn.textContent = `Resend OTP (${resendCountdown}s)`;
  }
}

// Logout function
function logout() {
  try {
    const auth = FirebaseManager.getAuth();
    auth.signOut();
    localStorage.removeItem('chat_user');
    window.location.href = 'index.html';
  } catch (error) {
    console.error('Logout error:', error);
  }
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
  console.log('Auth page loaded');
  
  // Initialize UI
  initUI();
  
  // Check if already logged in
  const savedUser = localStorage.getItem('chat_user');
  if (savedUser) {
    try {
      const userData = JSON.parse(savedUser);
      showStatus(`Welcome back! Redirecting...`, 'info', 2000);
      
      setTimeout(() => {
        window.location.href = 'chat.html';
      }, 2000);
    } catch (e) {
      localStorage.removeItem('chat_user');
    }
  }
  
  // Auto-format phone input
  if (phoneInput) {
    phoneInput.addEventListener('input', function(e) {
      let value = e.target.value.replace(/\D/g, '');
      
      // Auto-add +234 for Nigerian numbers
      if (!value.startsWith('+')) {
        if (value.startsWith('234')) {
          value = '+' + value;
        } else if (value.length <= 10) {
          value = '+234' + value;
        } else {
          value = '+' + value;
        }
      }
      
      e.target.value = value;
    });
    
    // Enter key support
    phoneInput.addEventListener('keypress', function(e) {
      if (e.key === 'Enter') {
        sendOTP();
      }
    });
  }
  
  // OTP input handling
  if (otpInput) {
    otpInput.addEventListener('input', function(e) {
      // Only allow numbers
      e.target.value = e.target.value.replace(/\D/g, '');
      
      // Auto-submit on 6 digits
      if (e.target.value.length === 6) {
        verifyOTP();
      }
    });
    
    // Enter key support
    otpInput.addEventListener('keypress', function(e) {
      if (e.key === 'Enter') {
        verifyOTP();
      }
    });
  }
});

// Make functions globally available
window.sendOTP = sendOTP;
window.verifyOTP = verifyOTP;
window.resendOTP = resendOTP;
window.goBackToPhone = goBackToPhone;
window.logout = logout;