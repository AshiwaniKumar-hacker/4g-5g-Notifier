// DOM Elements
const statusIcon = document.getElementById('statusIcon');
const statusText = document.getElementById('statusText');
const networkTypeEl = document.getElementById('networkType');
const networkSpeedEl = document.getElementById('networkSpeed');
const historyList = document.getElementById('historyList');
const enableBtn = document.getElementById('enableNotifications');
const notificationStatus = document.getElementById('notificationStatus');

// Variables
let previousNetworkType = null;
let notificationPermission = false;
let swRegistration = null;

// Speed threshold for 5G (Mbps)
const THRESHOLD_5G = 100;

/**
 * Determine if speed indicates 5G
 */
function is5GBySpeed(speed) {
    return speed && speed > THRESHOLD_5G;
}

/**
 * Get network type based on connection info
 */
function getNetworkType(connection) {
    const effectiveType = connection.effectiveType;
    const downlink = connection.downlink;
    const isCellular = connection.type === 'cellular';
    
    // If it's cellular and speed > 100 Mbps -> 5G
    if (isCellular && downlink && is5GBySpeed(downlink)) {
        return '5G';
    }
    
    // Check effective type
    if (effectiveType === '4g') {
        return '4G';
    }
    if (effectiveType === '3g') {
        return '3G';
    }
    if (effectiveType === '2g') {
        return '2G';
    }
    
    return effectiveType ? effectiveType.toUpperCase() : 'Unknown';
}

/**
 * Send browser notification
 */
async function sendNotification(title, message) {
    if (!notificationPermission) {
        console.log('Notifications not enabled');
        return;
    }
    
    // Use simple notification if service worker not available
    if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(title, {
            body: message,
            icon: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"%3E%3Ccircle cx="50" cy="50" r="50" fill="%23667eea"/%3E%3Ctext x="50" y="67" text-anchor="middle" fill="white" font-size="50" font-family="Arial"%3E📡%3C/text%3E%3C/svg%3E',
            vibrate: [200, 100, 200]
        });
    }
    
    // Also use service worker if available
    if (swRegistration && swRegistration.active) {
        await swRegistration.showNotification(title, {
            body: message,
            vibrate: [200, 100, 200],
            requireInteraction: true
        });
    }
}

/**
 * Add entry to history
 */
function addToHistory(message, isAlert = false) {
    const li = document.createElement('li');
    const timestamp = new Date().toLocaleTimeString();
    li.innerHTML = `[${timestamp}] ${message}`;
    
    if (isAlert) {
        li.style.color = '#ff4444';
        li.style.fontWeight = 'bold';
    } else {
        li.style.color = '#00c853';
    }
    
    historyList.insertBefore(li, historyList.firstChild);
    
    // Keep only last 20 entries
    while (historyList.children.length > 20) {
        historyList.removeChild(historyList.lastChild);
    }
}

/**
 * Update UI with network information
 */
function updateUI(networkType, speed) {
    networkTypeEl.textContent = networkType || 'Unknown';
    
    if (speed) {
        networkSpeedEl.textContent = `${speed} Mbps`;
    } else {
        networkSpeedEl.textContent = '—';
    }
    
    // Update status icon and text
    if (networkType === '5G') {
        statusIcon.textContent = '🚀';
        statusText.textContent = 'Ultra-fast 5G connection';
        networkTypeEl.style.color = '#ff6b35';
    } else if (networkType === '4G') {
        statusIcon.textContent = '📱';
        statusText.textContent = '4G mobile connection';
        networkTypeEl.style.color = '#00ff88';
    } else {
        statusIcon.textContent = '📶';
        statusText.textContent = 'Connected';
        networkTypeEl.style.color = '#aaa';
    }
}

/**
 * Handle network change - MAIN LOGIC
 */
function handleNetworkChange() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    
    if (!connection) {
        networkTypeEl.textContent = 'Not Supported';
        statusText.textContent = 'Network API not supported';
        return;
    }
    
    const downlink = connection.downlink;
    const currentNetworkType = getNetworkType(connection);
    
    // Update UI
    updateUI(currentNetworkType, downlink);
    
    // CRITICAL: Check for 5G to 4G switch
    if (previousNetworkType === '5G' && currentNetworkType === '4G') {
        const alertMessage = `⚠️ ALERT: Switched from 5G to 4G! Current speed: ${downlink || '?'} Mbps`;
        addToHistory(alertMessage, true);
        sendNotification('📡 Network Downgrade Detected!', alertMessage);
        
        // Visual feedback
        document.body.style.backgroundColor = '#ffebee';
        setTimeout(() => {
            document.body.style.backgroundColor = '';
        }, 1000);
    }
    // 4G to 5G switch - just info
    else if (previousNetworkType === '4G' && currentNetworkType === '5G') {
        addToHistory(`✅ Upgraded: 4G → 5G! Speed: ${downlink} Mbps`, false);
    }
    // First detection or other changes
    else if (previousNetworkType !== currentNetworkType && previousNetworkType !== null) {
        addToHistory(`Network changed: ${previousNetworkType} → ${currentNetworkType} (${downlink} Mbps)`, false);
    }
    
    previousNetworkType = currentNetworkType;
}

/**
 * Register Service Worker (optional, for better notifications)
 */
async function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        try {
            const registration = await navigator.serviceWorker.register('/sw.js');
            swRegistration = registration;
            console.log('Service Worker registered');
        } catch (error) {
            console.log('Service Worker registration failed:', error);
        }
    }
}

/**
 * Request notification permission
 */
async function requestNotificationPermission() {
    if (!('Notification' in window)) {
        notificationStatus.textContent = '❌ This browser does not support notifications';
        notificationStatus.style.color = 'red';
        return false;
    }
    
    const permission = await Notification.requestPermission();
    
    if (permission === 'granted') {
        notificationPermission = true;
        notificationStatus.innerHTML = '✅ Notifications enabled! You will be alerted on 5G → 4G switches.';
        notificationStatus.style.color = 'green';
        enableBtn.textContent = '✅ Notifications Enabled';
        return true;
    } else {
        notificationPermission = false;
        notificationStatus.innerHTML = '❌ Notification denied. Please enable in browser settings.';
        notificationStatus.style.color = 'red';
        return false;
    }
}

/**
 * Initialize network monitoring
 */
function initNetworkMonitoring() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    
    if (connection) {
        // Initial check
        handleNetworkChange();
        
        // Listen for changes
        connection.addEventListener('change', handleNetworkChange);
        addToHistory('🚀 Network monitoring started! Watching for 5G → 4G switches...', false);
    } else {
        networkTypeEl.textContent = 'Not Supported';
        statusText.textContent = 'Network API not supported in this browser';
        addToHistory('❌ Network API not supported in this browser', true);
    }
}

/**
 * Check browser support
 */
function checkSupport() {
    const supported = 'connection' in navigator;
    
    if (!supported) {
        const warningDiv = document.createElement('div');
        warningDiv.className = 'info-box';
        warningDiv.style.background = '#ffebee';
        warningDiv.style.color = '#c62828';
        warningDiv.style.marginTop = '20px';
        warningDiv.innerHTML = `
            <h4>⚠️ Browser Not Supported</h4>
            <p>Your browser does not support the Network Information API.</p>
            <p>For best results, use Chrome or Edge on a mobile device.</p>
        `;
        document.querySelector('.container').appendChild(warningDiv);
    }
    
    return supported;
}

// Event Listeners
enableBtn.addEventListener('click', requestNotificationPermission);

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
    checkSupport();
    initNetworkMonitoring();
    registerServiceWorker();
    
    // Check if notifications already granted
    if ('Notification' in window && Notification.permission === 'granted') {
        notificationPermission = true;
        notificationStatus.innerHTML = '✅ Notifications enabled';
        notificationStatus.style.color = 'green';
        enableBtn.textContent = '✅ Notifications Enabled';
    }
});