// ============================================
// MINI-CHAT - CHAT FUNCTIONALITY
// Complete chat implementation with real-time messaging
// ============================================

// Global variables
let currentUser = null;
let chatRef = null;
let messagesListener = null;
let usersRef = null;
let usersListener = null;
let typingRef = null;
let typingTimeout = null;
let lastMessageId = null;
let isTyping = false;
let isOnline = false;
let connectionRef = null;

// DOM Elements
let chatContainer, chatInput, sendBtn, typingIndicator;
let userPhoneEl, connectionStatusEl, userAvatarEl;
let loadingMessagesEl, noMessagesEl;
let usersPanel, usersList;
let logoutModal, clearChatModal, fileModal;
let statusMessageEl;

// Initialization
class ChatManager {
    static async initialize() {
        try {
            // Initialize Firebase
            const initResult = await FirebaseManager.initialize();
            if (!initResult.success) {
                throw new Error('Failed to initialize Firebase');
            }

            // Get current user
            currentUser = await AuthHelpers.getCurrentUser();
            if (!currentUser) {
                this.showStatus('You are not logged in. Redirecting...', 'error');
                setTimeout(() => window.location.href = 'index.html', 2000);
                return;
            }

            // Initialize DOM elements
            this.initDOM();

            // Update user info
            this.updateUserInfo();

            // Initialize chat database
            this.initDatabase();

            // Set up event listeners
            this.setupEventListeners();

            // Set up connection monitoring
            this.setupConnectionMonitoring();

            // Load messages
            this.loadMessages();

            // Set user as online
            await this.setUserOnline(true);

            // Listen for typing indicators
            this.listenForTyping();

            // Listen for online users
            this.listenForOnlineUsers();

            this.showStatus('Chat initialized successfully!', 'success', 2000);

        } catch (error) {
            console.error('Chat initialization failed:', error);
            this.showStatus(`Initialization failed: ${error.message}`, 'error');
        }
    }

    static initDOM() {
        chatContainer = document.getElementById('chat-container');
        chatInput = document.getElementById('chat-input');
        sendBtn = document.getElementById('send-btn');
        typingIndicator = document.getElementById('typing-indicator');
        userPhoneEl = document.getElementById('user-phone');
        connectionStatusEl = document.getElementById('connection-status');
        userAvatarEl = document.getElementById('user-avatar');
        loadingMessagesEl = document.getElementById('loading-messages');
        noMessagesEl = document.getElementById('no-messages');
        usersPanel = document.getElementById('users-panel');
        usersList = document.getElementById('users-list');
        logoutModal = document.getElementById('logout-modal');
        clearChatModal = document.getElementById('clear-chat-modal');
        fileModal = document.getElementById('file-modal');
        statusMessageEl = document.getElementById('status-message');
    }

    static updateUserInfo() {
        if (!currentUser) return;

        // Update phone number display
        userPhoneEl.textContent = this.formatPhoneNumber(currentUser.phoneNumber);

        // Update avatar
        const initials = this.getUserInitials(currentUser.phoneNumber);
        userAvatarEl.innerHTML = `<span>${initials}</span>`;
        userAvatarEl.style.background = this.getUserColor(currentUser.phoneNumber);
    }

    static initDatabase() {
        const db = FirebaseManager.getDatabase();
        
        // Main chat messages reference
        chatRef = db.ref('messages');
        
        // Online users reference
        usersRef = db.ref('onlineUsers');
        
        // Typing indicator reference
        typingRef = db.ref('typing');
        
        // Connection status reference
        connectionRef = db.ref('.info/connected');
    }

    static setupEventListeners() {
        // Input events
        chatInput.addEventListener('input', () => {
            this.handleInputChange();
            this.updateSendButton();
        });

        // Focus events
        chatInput.addEventListener('focus', () => {
            this.setTypingStatus(true);
        });

        chatInput.addEventListener('blur', () => {
            this.setTypingStatus(false);
        });

        // Before unload (user leaves)
        window.addEventListener('beforeunload', () => {
            this.cleanup();
        });

        // Visibility change (tab switch)
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.setTypingStatus(false);
            }
        });

        // Scroll to bottom when new messages arrive
        chatContainer.addEventListener('DOMNodeInserted', () => {
            this.scrollToBottom();
        });
    }

    static setupConnectionMonitoring() {
        if (!connectionRef) return;

        connectionRef.on('value', (snapshot) => {
            isOnline = snapshot.val() === true;
            const status = isOnline ? 'Online' : 'Offline';
            const color = isOnline ? '#4CAF50' : '#f44336';
            
            connectionStatusEl.textContent = status;
            connectionStatusEl.style.color = color;
            
            // Update user online status
            this.setUserOnline(isOnline);
        });
    }

    static async setUserOnline(online) {
        if (!currentUser || !usersRef) return;

        const userStatusRef = usersRef.child(currentUser.uid);
        
        if (online) {
            const userData = {
                phoneNumber: currentUser.phoneNumber,
                lastSeen: Firebase.database.ServerValue.TIMESTAMP,
                online: true,
                uid: currentUser.uid
            };
            await userStatusRef.set(userData);
            
            // Set onDisconnect to remove user when they go offline
            userStatusRef.onDisconnect().set({
                phoneNumber: currentUser.phoneNumber,
                lastSeen: Firebase.database.ServerValue.TIMESTAMP,
                online: false,
                uid: currentUser.uid
            });
        } else {
            await userStatusRef.update({
                online: false,
                lastSeen: Firebase.database.ServerValue.TIMESTAMP
            });
        }
    }

    static async setTypingStatus(typing) {
        if (!currentUser || !typingRef || isTyping === typing) return;

        isTyping = typing;
        const typingRefChild = typingRef.child(currentUser.uid);

        if (typing) {
            await typingRefChild.set({
                phoneNumber: currentUser.phoneNumber,
                timestamp: Firebase.database.ServerValue.TIMESTAMP
            });
            
            // Clear typing status after 3 seconds of inactivity
            if (typingTimeout) clearTimeout(typingTimeout);
            typingTimeout = setTimeout(() => {
                this.setTypingStatus(false);
            }, 3000);
        } else {
            await typingRefChild.remove();
            if (typingTimeout) clearTimeout(typingTimeout);
        }
    }

    static listenForTyping() {
        if (!typingRef || !currentUser) return;

        typingRef.on('value', (snapshot) => {
            const typingData = snapshot.val();
            const typingUsers = [];
            
            if (typingData) {
                Object.keys(typingData).forEach(uid => {
                    if (uid !== currentUser.uid) {
                        typingUsers.push(typingData[uid].phoneNumber);
                    }
                });
            }
            
            // Show/hide typing indicator
            if (typingUsers.length > 0) {
                const names = typingUsers.map(p => this.formatPhoneNumber(p)).join(', ');
                typingIndicator.innerHTML = `
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                    <span style="margin-left: 10px;">${names} is typing...</span>
                `;
                typingIndicator.style.display = 'inline-flex';
            } else {
                typingIndicator.style.display = 'none';
            }
        });
    }

    static listenForOnlineUsers() {
        if (!usersRef) return;

        usersListener = usersRef.on('value', (snapshot) => {
            const usersData = snapshot.val();
            const onlineUsers = [];
            
            if (usersData) {
                Object.keys(usersData).forEach(uid => {
                    if (uid !== currentUser.uid && usersData[uid].online) {
                        onlineUsers.push(usersData[uid]);
                    }
                });
            }
            
            this.updateOnlineUsersList(onlineUsers);
        });
    }

    static updateOnlineUsersList(users) {
        if (!usersList) return;

        if (users.length === 0) {
            usersList.innerHTML = '<p style="text-align: center; color: #666; padding: 20px;">No other users online</p>';
            return;
        }

        usersList.innerHTML = users.map(user => `
            <div class="user-item">
                <div class="user-avatar-sm" style="background: ${this.getUserColor(user.phoneNumber)};">
                    ${this.getUserInitials(user.phoneNumber)}
                </div>
                <div class="user-details">
                    <div class="user-name">${this.formatPhoneNumber(user.phoneNumber)}</div>
                    <div class="user-status">
                        <span class="status-dot" style="background: #4CAF50;"></span>
                        Online
                    </div>
                </div>
            </div>
        `).join('');
    }

    static loadMessages() {
        if (!chatRef) return;

        // Remove existing listener
        if (messagesListener) {
            chatRef.off('child_added', messagesListener);
        }

        // Show loading
        loadingMessagesEl.style.display = 'block';
        noMessagesEl.style.display = 'none';

        // Listen for new messages
        messagesListener = chatRef.limitToLast(50).on('child_added', (snapshot) => {
            const message = snapshot.val();
            this.displayMessage(message, snapshot.key);
            
            // Hide loading and show no messages if empty
            loadingMessagesEl.style.display = 'none';
            if (chatContainer.children.length === 2) { // Loading + no messages
                noMessagesEl.style.display = 'block';
            }
        });
    }

    static displayMessage(message, messageId) {
        if (!message || messageId === lastMessageId) return;
        
        lastMessageId = messageId;
        
        // Skip if message is from current user but not confirmed sent
        if (message.senderId === currentUser.uid && message.status === 'sending') {
            return;
        }

        const isSelf = message.senderId === currentUser.uid;
        const timestamp = message.timestamp ? new Date(message.timestamp) : new Date();
        const dateString = timestamp.toLocaleDateString();
        const timeString = timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        // Check if we need a date separator
        const lastMessage = chatContainer.lastElementChild;
        const lastDate = lastMessage?.dataset?.date;
        
        if (lastDate !== dateString && lastMessage?.classList?.contains('message')) {
            this.addDateSeparator(dateString);
        }

        // Create message element
        const messageEl = document.createElement('div');
        messageEl.className = `message ${isSelf ? 'self' : 'other'}`;
        messageEl.dataset.id = messageId;
        messageEl.dataset.date = dateString;

        let contentHtml = '';
        
        if (message.type === 'file') {
            contentHtml = `
                <div class="message-content">
                    <i class="fas fa-file"></i> ${message.fileName || 'File'}
                    ${message.text ? `<br><small>${message.text}</small>` : ''}
                </div>
            `;
        } else if (message.type === 'image') {
            contentHtml = `
                <div class="message-content">
                    <img src="${message.content}" alt="Shared image" style="max-width: 100%; border-radius: 10px;">
                    ${message.text ? `<br><small>${message.text}</small>` : ''}
                </div>
            `;
        } else {
            contentHtml = `
                <div class="message-content">${this.escapeHtml(message.content || message.text)}</div>
            `;
        }

        messageEl.innerHTML = `
            <div class="message-header">
                <span>${isSelf ? 'You' : this.formatPhoneNumber(message.senderPhone)}</span>
                <span>${timeString}</span>
            </div>
            ${contentHtml}
            <div class="message-footer">
                <div class="message-status">
                    ${isSelf ? this.getMessageStatusIcon(message.status) : ''}
                </div>
            </div>
        `;

        chatContainer.appendChild(messageEl);
        
        // Scroll to bottom if user is near bottom
        this.scrollToBottomIfNeeded();
    }

    static addDateSeparator(dateString) {
        const today = new Date().toLocaleDateString();
        const yesterday = new Date(Date.now() - 86400000).toLocaleDateString();
        
        let displayDate = dateString;
        if (dateString === today) displayDate = 'Today';
        else if (dateString === yesterday) displayDate = 'Yesterday';

        const separator = document.createElement('div');
        separator.className = 'date-separator';
        separator.innerHTML = `<span>${displayDate}</span>`;
        chatContainer.appendChild(separator);
    }

    static async sendMessage(content, type = 'text', metadata = {}) {
        if (!content?.trim() && type === 'text') {
            this.showStatus('Message cannot be empty', 'warning');
            return;
        }

        if (!currentUser || !chatRef) {
            this.showStatus('Cannot send message. Please check connection.', 'error');
            return;
        }

        try {
            const messageId = chatRef.push().key;
            const timestamp = Firebase.database.ServerValue.TIMESTAMP;
            
            const messageData = {
                senderId: currentUser.uid,
                senderPhone: currentUser.phoneNumber,
                content: content,
                type: type,
                timestamp: timestamp,
                status: 'sending',
                ...metadata
            };

            // Clear input
            chatInput.value = '';
            this.updateSendButton();
            this.setTypingStatus(false);

            // Show optimistic update
            this.displayMessage({
                ...messageData,
                timestamp: Date.now()
            }, messageId + '_temp');

            // Send to database
            await chatRef.child(messageId).set(messageData);
            
            // Update status to sent
            await chatRef.child(messageId).update({
                status: 'sent'
            });

            // Update the optimistic message
            const tempMsg = chatContainer.querySelector(`[data-id="${messageId}_temp"]`);
            if (tempMsg) {
                tempMsg.dataset.id = messageId;
                const statusIcon = tempMsg.querySelector('.message-status');
                if (statusIcon) {
                    statusIcon.innerHTML = this.getMessageStatusIcon('sent');
                }
            }

            this.showStatus('Message sent', 'success', 1000);

        } catch (error) {
            console.error('Send message failed:', error);
            this.showStatus('Failed to send message', 'error');
        }
    }

    static async sendFile(file) {
        if (!file) return;

        // Check file size (max 5MB)
        if (file.size > 5 * 1024 * 1024) {
            this.showStatus('File size must be less than 5MB', 'error');
            return;
        }

        try {
            this.showStatus('Uploading file...', 'info');
            
            const storage = FirebaseManager.getStorage();
            const timestamp = Date.now();
            const fileName = `${timestamp}_${file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`;
            const storageRef = storage.ref(`chat_files/${fileName}`);
            
            // Upload file
            const snapshot = await storageRef.put(file);
            const downloadURL = await snapshot.ref.getDownloadURL();
            
            // Determine file type
            const fileType = file.type.startsWith('image/') ? 'image' : 'file';
            
            // Send message with file
            await this.sendMessage(downloadURL, fileType, {
                fileName: file.name,
                fileSize: file.size,
                fileType: file.type
            });
            
            this.showStatus('File sent successfully', 'success', 2000);
            hideFileModal();
            
        } catch (error) {
            console.error('File upload failed:', error);
            this.showStatus('Failed to upload file', 'error');
        }
    }

    static async clearChat() {
        if (!currentUser || !chatRef) return;

        try {
            this.showStatus('Clearing chat...', 'info');
            
            // Remove all messages
            await chatRef.remove();
            
            // Clear local container
            chatContainer.innerHTML = `
                <div class="no-messages" id="no-messages" style="display: block;">
                    <i class="fas fa-comments"></i>
                    <h3>Chat cleared</h3>
                    <p>Start a new conversation!</p>
                </div>
            `;
            
            this.showStatus('Chat cleared successfully', 'success', 2000);
            hideClearChatModal();
            
        } catch (error) {
            console.error('Clear chat failed:', error);
            this.showStatus('Failed to clear chat', 'error');
        }
    }

    static async logout() {
        try {
            // Set user offline
            await this.setUserOnline(false);
            
            // Sign out from Firebase
            await AuthManager.signOut();
            
            // Cleanup
            this.cleanup();
            
            this.showStatus('Logged out successfully', 'success', 1000);
            
            // Redirect to login page
            setTimeout(() => {
                window.location.href = 'index.html';
            }, 1500);
            
        } catch (error) {
            console.error('Logout failed:', error);
            this.showStatus('Logout failed', 'error');
        }
    }

    static cleanup() {
        // Remove listeners
        if (messagesListener) {
            chatRef.off('child_added', messagesListener);
        }
        
        if (usersListener) {
            usersRef.off('value', usersListener);
        }
        
        // Clear typing status
        this.setTypingStatus(false);
        
        // Set user offline
        this.setUserOnline(false);
        
        // Clear timeouts
        if (typingTimeout) clearTimeout(typingTimeout);
    }

    // Helper methods
    static formatPhoneNumber(phone) {
        if (!phone) return 'Unknown';
        
        // Format: +234 XXX XXX XXXX
        const cleaned = phone.replace(/\D/g, '');
        if (cleaned.startsWith('234') && cleaned.length === 13) {
            return `+${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6, 9)} ${cleaned.slice(9)}`;
        }
        return phone;
    }

    static getUserInitials(phone) {
        if (!phone) return '?';
        // Use last 4 digits for avatar
        const digits = phone.replace(/\D/g, '');
        return digits.slice(-2) || '??';
    }

    static getUserColor(phone) {
        // Generate consistent color from phone number
        let hash = 0;
        for (let i = 0; i < phone.length; i++) {
            hash = phone.charCodeAt(i) + ((hash << 5) - hash);
        }
        
        const colors = [
            'linear-gradient(135deg, #667eea, #764ba2)',
            'linear-gradient(135deg, #f093fb, #f5576c)',
            'linear-gradient(135deg, #4facfe, #00f2fe)',
            'linear-gradient(135deg, #43e97b, #38f9d7)',
            'linear-gradient(135deg, #fa709a, #fee140)',
            'linear-gradient(135deg, #a8edea, #fed6e3)'
        ];
        
        return colors[Math.abs(hash) % colors.length];
    }

    static escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    static getMessageStatusIcon(status) {
        const icons = {
            sending: '<i class="fas fa-clock" title="Sending..."></i>',
            sent: '<i class="fas fa-check" title="Sent"></i>',
            delivered: '<i class="fas fa-check-double" title="Delivered"></i>',
            read: '<i class="fas fa-check-double" style="color: #4CAF50;" title="Read"></i>'
        };
        return icons[status] || icons.sent;
    }

    static handleInputChange() {
        if (chatInput.value.trim()) {
            this.setTypingStatus(true);
        }
    }

    static updateSendButton() {
        if (sendBtn) {
            sendBtn.disabled = !chatInput.value.trim();
        }
    }

    static scrollToBottom() {
        chatContainer.scrollTop = chatContainer.scrollHeight;
    }

    static scrollToBottomIfNeeded() {
        // Only scroll if user is near bottom (within 100px)
        const threshold = 100;
        const distanceFromBottom = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight;
        
        if (distanceFromBottom <= threshold) {
            this.scrollToBottom();
        }
    }

    static showStatus(message, type = 'info', duration = 3000) {
        if (!statusMessageEl) return;

        statusMessageEl.textContent = message;
        statusMessageEl.className = `status-message ${type}`;
        statusMessageEl.style.display = 'block';

        if (duration > 0) {
            setTimeout(() => {
                statusMessageEl.style.display = 'none';
            }, duration);
        }
    }

    static handleKeyPress(event) {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            sendMessage();
        }
    }
}

// ============================================
// PUBLIC FUNCTIONS (Called from HTML)
// ============================================

function sendMessage() {
    const content = chatInput.value.trim();
    if (content) {
        ChatManager.sendMessage(content);
    }
}

function handleKeyPress(event) {
    ChatManager.handleKeyPress(event);
}

function toggleUsersPanel() {
    usersPanel.classList.toggle('open');
}

function showLogoutModal() {
    logoutModal.style.display = 'flex';
}

function hideLogoutModal() {
    logoutModal.style.display = 'none';
}

function logout() {
    ChatManager.logout();
}

function clearChat() {
    clearChatModal.style.display = 'flex';
}

function hideClearChatModal() {
    clearChatModal.style.display = 'none';
}

function confirmClearChat() {
    ChatManager.clearChat();
}

function attachFile() {
    fileModal.style.display = 'flex';
}

function hideFileModal() {
    fileModal.style.display = 'none';
    document.getElementById('file-input').value = '';
}

function uploadFile() {
    const fileInput = document.getElementById('file-input');
    const file = fileInput.files[0];
    
    if (file) {
        ChatManager.sendFile(file);
    } else {
        ChatManager.showStatus('Please select a file', 'warning');
    }
}

function toggleEmojiPicker() {
    // Simple emoji picker - you can enhance this with a proper emoji library
    const emojis = ['😀', '😂', '🥰', '😎', '🤔', '👍', '❤️', '🔥', '🎉', '🙏'];
    const picker = document.getElementById('emoji-picker') || (() => {
        const div = document.createElement('div');
        div.id = 'emoji-picker';
        div.style.cssText = `
            position: fixed;
            bottom: 80px;
            right: 20px;
            background: white;
            border-radius: 10px;
            padding: 10px;
            box-shadow: 0 5px 20px rgba(0,0,0,0.2);
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
            z-index: 1000;
        `;
        document.body.appendChild(div);
        return div;
    })();
    
    if (picker.style.display === 'flex') {
        picker.style.display = 'none';
        return;
    }
    
    picker.innerHTML = emojis.map(emoji => `
        <button onclick="insertEmoji('${emoji}')" style="font-size: 24px; background: none; border: none; cursor: pointer; padding: 5px;">
            ${emoji}
        </button>
    `).join('');
    picker.style.display = 'flex';
}

function insertEmoji(emoji) {
    chatInput.value += emoji;
    chatInput.focus();
    ChatManager.updateSendButton();
    
    // Hide picker
    const picker = document.getElementById('emoji-picker');
    if (picker) picker.style.display = 'none';
}

// Close emoji picker when clicking outside
document.addEventListener('click', (event) => {
    const picker = document.getElementById('emoji-picker');
    if (picker && !picker.contains(event.target) && event.target.id !== 'emoji-btn') {
        picker.style.display = 'none';
    }
});

// ============================================
// INITIALIZATION
// ============================================

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', async () => {
    // Check if user is logged in
    const savedUser = localStorage.getItem('chat_user');
    if (!savedUser) {
        window.location.href = 'index.html';
        return;
    }
    
    // Initialize chat manager
    await ChatManager.initialize();
});

// Handle page visibility changes
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ChatManager) {
        // Refresh online status when page becomes visible
        ChatManager.setUserOnline(true);
    }
});

// ============================================
// GLOBAL EXPORTS (for Acode)
// ============================================

if (typeof window !== 'undefined') {
    window.ChatManager = ChatManager;
    window.sendMessage = sendMessage;
    window.handleKeyPress = handleKeyPress;
    window.toggleUsersPanel = toggleUsersPanel;
    window.showLogoutModal = showLogoutModal;
    window.hideLogoutModal = hideLogoutModal;
    window.logout = logout;
    window.clearChat = clearChat;
    window.hideClearChatModal = hideClearChatModal;
    window.confirmClearChat = confirmClearChat;
    window.attachFile = attachFile;
    window.hideFileModal = hideFileModal;
    window.uploadFile = uploadFile;
    window.toggleEmojiPicker = toggleEmojiPicker;
    window.insertEmoji = insertEmoji;
}