// ============================================
// FIREBASE CONFIGURATION FOR MINI-CHAT APP
// Optimized for Acode - Fixed initialization issue
// ============================================

// Firebase SDK imports (compat version for Acode compatibility)
const FIREBASE_SCRIPTS = [
  'https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/9.23.0/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/9.23.0/firebase-database-compat.js',
  'https://www.gstatic.com/firebasejs/9.23.0/firebase-storage-compat.js'
];

// Firebase configuration
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyB1FbJcEPyTzyEL2d-1qqugzEO7tPFKv4E",
  authDomain: "mini-chat-260a5.firebaseapp.com",
  databaseURL: "https://mini-chat-260a5-default-rtdb.firebaseio.com",
  projectId: "mini-chat-260a5",
  storageBucket: "mini-chat-260a5.firebasestorage.app",
  messagingSenderId: "697410621485",
  appId: "1:697410621485:web:0c455715002e7620fee8a4"
};

// App state
let isFirebaseInitialized = false;
let initializationPromise = null;
let initializationAttempts = 0;
const MAX_INIT_ATTEMPTS = 3;

// Firebase services
let firebaseApp = null;
let auth = null;
let db = null;
let storage = null;

// ============================================
// FIREBASE MANAGER - FIXED INITIALIZATION
// ============================================

const FirebaseManager = {
  // Singleton initialization
  async initialize() {
    // Return existing promise if already initializing
    if (initializationPromise) {
      return initializationPromise;
    }
    
    // If already initialized, return success
    if (isFirebaseInitialized) {
      return Promise.resolve({ success: true, app: firebaseApp });
    }
    
    // Create initialization promise
    initializationPromise = this._initializeFirebase();
    return initializationPromise;
  },
  
  async _initializeFirebase() {
    initializationAttempts++;
    
    if (initializationAttempts > MAX_INIT_ATTEMPTS) {
      return { 
        success: false, 
        error: new Error(`Maximum initialization attempts (${MAX_INIT_ATTEMPTS}) exceeded`) 
      };
    }
    
    try {
      console.log(`Initializing Firebase (attempt ${initializationAttempts}/${MAX_INIT_ATTEMPTS})`);
      
      // 1. Load Firebase scripts if needed
      if (typeof firebase === 'undefined') {
        await this._loadFirebaseScripts();
      }
      
      // 2. Initialize Firebase app
      if (firebase.apps.length > 0) {
        firebaseApp = firebase.apps[0];
        console.log('Using existing Firebase app');
      } else {
        firebaseApp = firebase.initializeApp(FIREBASE_CONFIG);
        console.log('New Firebase app initialized');
      }
      
      // 3. Initialize services
      auth = firebase.auth();
      db = firebase.database();
      storage = firebase.storage();
      
      // 4. Set persistence
      await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
      
      // 5. Enable database persistence
      try {
        await db.setPersistenceEnabled(true);
        console.log('Database persistence enabled');
      } catch (e) {
        console.warn('Could not enable database persistence:', e.message);
      }
      
      // 6. Set connection listener
      const connectedRef = db.ref('.info/connected');
      connectedRef.on('value', (snap) => {
        const isConnected = snap.val() === true;
        console.log(`Database connection: ${isConnected ? 'connected' : 'disconnected'}`);
        
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('firebase-connection', {
            detail: { connected: isConnected }
          }));
        }
      });
      
      isFirebaseInitialized = true;
      console.log('Firebase initialization complete!');
      
      // Dispatch initialization event
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('firebase-initialized'));
      }
      
      return { success: true, app: firebaseApp };
      
    } catch (error) {
      console.error('Firebase initialization failed:', error);
      
      // Reset for retry
      initializationPromise = null;
      
      // Auto-retry with exponential backoff
      if (initializationAttempts < MAX_INIT_ATTEMPTS) {
        const delay = Math.min(1000 * Math.pow(2, initializationAttempts), 10000);
        console.log(`Retrying in ${delay}ms...`);
        
        await new Promise(resolve => setTimeout(resolve, delay));
        return this._initializeFirebase();
      }
      
      return { success: false, error };
    }
  },
  
  async _loadFirebaseScripts() {
    return new Promise((resolve, reject) => {
      let loadedCount = 0;
      
      FIREBASE_SCRIPTS.forEach(src => {
        // Check if already loaded
        if (document.querySelector(`script[src="${src}"]`)) {
          loadedCount++;
          if (loadedCount === FIREBASE_SCRIPTS.length) resolve();
          return;
        }
        
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        
        script.onload = () => {
          loadedCount++;
          console.log(`Loaded: ${src}`);
          if (loadedCount === FIREBASE_SCRIPTS.length) resolve();
        };
        
        script.onerror = (error) => {
          console.error(`Failed to load: ${src}`, error);
          reject(new Error(`Failed to load Firebase script: ${src}`));
        };
        
        document.head.appendChild(script);
      });
    });
  },
  
  // Getters with automatic initialization
  getAuth() {
    if (!isFirebaseInitialized) {
      throw new Error('Firebase not initialized. Call FirebaseManager.initialize() first.');
    }
    return auth;
  },
  
  getDatabase() {
    if (!isFirebaseInitialized) {
      throw new Error('Firebase not initialized. Call FirebaseManager.initialize() first.');
    }
    return db;
  },
  
  getStorage() {
    if (!isFirebaseInitialized) {
      throw new Error('Firebase not initialized. Call FirebaseManager.initialize() first.');
    }
    return storage;
  },
  
  getApp() {
    if (!isFirebaseInitialized) {
      throw new Error('Firebase not initialized. Call FirebaseManager.initialize() first.');
    }
    return firebaseApp;
  },
  
  // Status
  getStatus() {
    return {
      initialized: isFirebaseInitialized,
      attempts: initializationAttempts,
      services: {
        auth: !!auth,
        database: !!db,
        storage: !!storage
      }
    };
  },
  
  // Reset
  async reset() {
    if (firebaseApp) {
      try {
        await firebaseApp.delete();
      } catch (error) {
        console.error('Error deleting app:', error);
      }
    }
    
    isFirebaseInitialized = false;
    initializationPromise = null;
    initializationAttempts = 0;
    firebaseApp = null;
    auth = null;
    db = null;
    storage = null;
    
    console.log('Firebase reset complete');
  }
};

// ============================================
// HELPER FUNCTIONS
// ============================================

// Auth helper
const AuthHelper = {
  async getCurrentUser() {
    if (!isFirebaseInitialized) return null;
    return new Promise((resolve) => {
      const auth = FirebaseManager.getAuth();
      const unsubscribe = auth.onAuthStateChanged((user) => {
        unsubscribe();
        resolve(user);
      });
    });
  }
};

// Database helper
const DatabaseHelper = {
  generateId() {
    return FirebaseManager.getDatabase().ref().push().key;
  },
  
  async writeWithRetry(ref, data, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await ref.set(data);
        return true;
      } catch (error) {
        if (attempt === maxRetries) throw error;
        await new Promise(resolve => setTimeout(resolve, attempt * 200));
      }
    }
  }
};

// ============================================
// GLOBAL EXPORTS FOR ACODE
// ============================================

// Make available globally for Acode
window.FirebaseManager = FirebaseManager;
window.AuthHelper = AuthHelper;
window.DatabaseHelper = DatabaseHelper;

// Auto-initialize when loaded (for easier usage)
document.addEventListener('DOMContentLoaded', () => {
  console.log('DOM loaded, Firebase ready to initialize');
  
  // Optional: Auto-initialize if there's a firebase element on page
  if (document.querySelector('#recaptcha-container') || document.querySelector('#chat-input')) {
    console.log('Auto-initializing Firebase...');
    FirebaseManager.initialize().catch(error => {
      console.error('Auto-initialization failed:', error);
    });
  }
});

// Export for Node.js (if needed)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FirebaseManager, AuthHelper, DatabaseHelper, FIREBASE_CONFIG };
}