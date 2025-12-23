/**
 * LOKUSMD Dashboard JavaScript
 * Handles all dashboard interactions and API calls
 */

// API Configuration
const API_BASE = '/api';
let accessToken = localStorage.getItem('access_token');
let currentUser = null;

// Initialize dashboard
document.addEventListener('DOMContentLoaded', async () => {
    // Check authentication
    if (!accessToken) {
        window.location.href = '/';
        return;
    }

    // Load user data
    await loadCurrentUser();

    // Setup navigation
    setupNavigation();

    // Setup logout
    setupLogout();

    // Load initial data
    await loadOverviewData();

    // Setup refresh interval
    setInterval(loadOverviewData, 60000); // Refresh every minute
});

/**
 * API Request Helper
 */
async function apiRequest(endpoint, options = {}) {
    const defaultOptions = {
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`
        }
    };

    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...defaultOptions,
        ...options,
        headers: {
            ...defaultOptions.headers,
            ...options.headers
        }
    });

    if (response.status === 401) {
        // Token expired, try to refresh
        const refreshed = await refreshToken();
        if (refreshed) {
            // Retry request
            return apiRequest(endpoint, options);
        } else {
            // Refresh failed, redirect to login
            localStorage.clear();
            window.location.href = '/';
            return null;
        }
    }

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || 'API request failed');
    }

    return data;
}

/**
 * Refresh access token
 */
async function refreshToken() {
    const refreshToken = localStorage.getItem('refresh_token');
    if (!refreshToken) return false;

    try {
        const response = await fetch(`${API_BASE}/auth/refresh`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ refresh_token: refreshToken })
        });

        if (response.ok) {
            const data = await response.json();
            accessToken = data.data.access_token;
            localStorage.setItem('access_token', accessToken);
            return true;
        }
    } catch (error) {
        console.error('Token refresh failed:', error);
    }

    return false;
}

/**
 * Load current user
 */
async function loadCurrentUser() {
    try {
        const data = await apiRequest('/auth/me');
        currentUser = data.data;

        // Update UI
        document.getElementById('userName').textContent = currentUser.username;
        document.getElementById('userRole').textContent = currentUser.role.toUpperCase();

        if (currentUser.avatar_url) {
            document.getElementById('userAvatar').src = currentUser.avatar_url;
        } else {
            document.getElementById('userAvatar').src = `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.username)}&background=6C5CE7&color=fff`;
        }
    } catch (error) {
        console.error('Failed to load user:', error);
        showToast('Failed to load user data', 'error');
    }
}

/**
 * Load overview data
 */
async function loadOverviewData() {
    try {
        const data = await apiRequest('/analytics/overview');
        const overview = data.data;

        // Update stats
        document.getElementById('stat-members').textContent = overview.members.total.toLocaleString();
        document.getElementById('stat-messages').textContent = overview.activity.messages_today.toLocaleString();
        document.getElementById('stat-tickets').textContent = overview.tickets.open.toLocaleString();
        document.getElementById('stat-warnings').textContent = overview.moderation.warnings_today.toLocaleString();

        // Load recent activity
        await loadRecentActivity();
    } catch (error) {
        console.error('Failed to load overview data:', error);
        showToast('Failed to load dashboard data', 'error');
    }
}

/**
 * Load recent activity
 */
async function loadRecentActivity() {
    try {
        const data = await apiRequest('/analytics/realtime');
        const activityContainer = document.getElementById('recentActivity');

        if (data.data.recent_activity && data.data.recent_activity.length > 0) {
            activityContainer.innerHTML = data.data.recent_activity.map(activity => `
                <div class="flex items-start space-x-3 p-4 bg-darker rounded-lg hover:bg-darker/80 transition">
                    <div class="flex-shrink-0">
                        <div class="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
                            <span class="text-primary text-lg">${getActivityIcon(activity.type)}</span>
                        </div>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="text-sm font-medium text-white">${activity.description}</p>
                        <p class="text-xs text-gray-400 mt-1">${formatTimestamp(activity.timestamp)}</p>
                    </div>
                </div>
            `).join('');
        } else {
            activityContainer.innerHTML = `
                <div class="text-center py-8 text-gray-400">
                    <svg class="w-12 h-12 mx-auto mb-2 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"></path>
                    </svg>
                    <p>No recent activity</p>
                </div>
            `;
        }
    } catch (error) {
        console.error('Failed to load recent activity:', error);
    }
}

/**
 * Get activity icon
 */
function getActivityIcon(type) {
    const icons = {
        'ticket': '🎫',
        'warning': '⚠️',
        'ban': '🔨',
        'user_join': '👋',
        'message': '💬',
        'level_up': '⬆️',
        'achievement': '🏆',
        'default': '📋'
    };
    return icons[type] || icons.default;
}

/**
 * Format timestamp
 */
function formatTimestamp(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;

    // Less than 1 minute
    if (diff < 60000) {
        return 'Just now';
    }
    // Less than 1 hour
    if (diff < 3600000) {
        const minutes = Math.floor(diff / 60000);
        return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    }
    // Less than 24 hours
    if (diff < 86400000) {
        const hours = Math.floor(diff / 3600000);
        return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    }
    // More than 24 hours
    return date.toLocaleDateString();
}

/**
 * Setup navigation
 */
function setupNavigation() {
    const navLinks = document.querySelectorAll('.nav-link');
    const sections = document.querySelectorAll('.section-content');

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();

            const sectionId = link.dataset.section;

            // Update active link
            navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');

            // Show selected section
            sections.forEach(section => {
                if (section.id === `section-${sectionId}`) {
                    section.classList.remove('hidden');
                } else {
                    section.classList.add('hidden');
                }
            });

            // Update page title
            updatePageTitle(sectionId);

            // Load section data
            loadSectionData(sectionId);
        });
    });
}

/**
 * Update page title
 */
function updatePageTitle(section) {
    const titles = {
        'overview': {
            title: 'Dashboard Overview',
            subtitle: 'Monitor your server metrics and activity'
        },
        'analytics': {
            title: 'Analytics',
            subtitle: 'Detailed insights and statistics'
        },
        'tickets': {
            title: 'Ticket Management',
            subtitle: 'View and manage support tickets'
        },
        'moderation': {
            title: 'Moderation',
            subtitle: 'Moderation actions and logs'
        },
        'users': {
            title: 'User Management',
            subtitle: 'Manage server members'
        },
        'config': {
            title: 'Settings',
            subtitle: 'Configure bot settings'
        }
    };

    const pageData = titles[section] || titles.overview;
    document.getElementById('pageTitle').textContent = pageData.title;
    document.getElementById('pageSubtitle').textContent = pageData.subtitle;
}

/**
 * Load section data
 */
async function loadSectionData(section) {
    switch (section) {
        case 'overview':
            await loadOverviewData();
            break;
        case 'analytics':
            await loadAnalyticsData();
            break;
        case 'tickets':
            await loadTicketsData();
            break;
        case 'moderation':
            await loadModerationData();
            break;
        case 'users':
            await loadUsersData();
            break;
        case 'config':
            await loadConfigData();
            break;
    }
}

/**
 * Load tickets data
 */
async function loadTicketsData() {
    try {
        const data = await apiRequest('/tickets?limit=20');
        const ticketsList = document.getElementById('ticketsList');

        if (data.data && data.data.length > 0) {
            ticketsList.innerHTML = `
                <div class="overflow-x-auto">
                    <table class="w-full">
                        <thead>
                            <tr>
                                <th>Ticket #</th>
                                <th>User</th>
                                <th>Category</th>
                                <th>Status</th>
                                <th>Priority</th>
                                <th>Created</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${data.data.map(ticket => `
                                <tr>
                                    <td><span class="badge badge-primary">${ticket.ticket_number}</span></td>
                                    <td>${ticket.user_name || 'Unknown'}</td>
                                    <td>${ticket.category}</td>
                                    <td><span class="badge badge-${getStatusColor(ticket.status)}">${ticket.status}</span></td>
                                    <td><span class="badge badge-${getPriorityColor(ticket.priority)}">${ticket.priority}</span></td>
                                    <td>${new Date(ticket.created_at).toLocaleDateString()}</td>
                                    <td>
                                        <button class="btn btn-primary btn-sm" onclick="viewTicket(${ticket.id})">View</button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        } else {
            ticketsList.innerHTML = '<p class="text-gray-400 text-center py-8">No tickets found</p>';
        }
    } catch (error) {
        console.error('Failed to load tickets:', error);
        showToast('Failed to load tickets', 'error');
    }
}

/**
 * Helper functions for status and priority colors
 */
function getStatusColor(status) {
    const colors = {
        'open': 'warning',
        'in_progress': 'info',
        'resolved': 'success',
        'closed': 'secondary'
    };
    return colors[status] || 'secondary';
}

function getPriorityColor(priority) {
    const colors = {
        'low': 'info',
        'medium': 'warning',
        'high': 'danger',
        'critical': 'danger',
        'emergency': 'danger'
    };
    return colors[priority] || 'secondary';
}

/**
 * Placeholder functions for other sections
 */
async function loadAnalyticsData() {
    console.log('Loading analytics data...');
}

async function loadModerationData() {
    console.log('Loading moderation data...');
}

async function loadUsersData() {
    console.log('Loading users data...');
}

async function loadConfigData() {
    console.log('Loading config data...');
}

/**
 * Setup logout
 */
function setupLogout() {
    document.getElementById('logoutBtn').addEventListener('click', async () => {
        try {
            await apiRequest('/auth/logout', { method: 'POST' });
        } catch (error) {
            console.error('Logout error:', error);
        } finally {
            // Clear local storage and redirect
            localStorage.clear();
            window.location.href = '/';
        }
    });
}

/**
 * Show toast notification
 */
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <div class="flex items-center justify-between">
            <span>${message}</span>
            <button class="ml-4 text-gray-400 hover:text-white" onclick="this.parentElement.parentElement.remove()">
                <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"></path>
                </svg>
            </button>
        </div>
    `;

    document.body.appendChild(toast);

    // Auto remove after 5 seconds
    setTimeout(() => {
        toast.remove();
    }, 5000);
}
