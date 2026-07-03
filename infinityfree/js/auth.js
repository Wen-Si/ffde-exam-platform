/**
 * FFDE Exam Platform - Authentication Module (PHP API version)
 * Uses PHP backend with MySQL for user management
 */

// API base URL
const API_BASE = '';

// Get auth token from storage
function getToken() {
    return localStorage.getItem('ffde_token') || sessionStorage.getItem('ffde_token') || '';
}

// Set auth token
function setToken(token) {
    localStorage.setItem('ffde_token', token);
    sessionStorage.setItem('ffde_token', token);
}

// Get current user from storage
function getCurrentUser() {
    const user = localStorage.getItem('ffde_user') || sessionStorage.getItem('ffde_user');
    return user ? JSON.parse(user) : null;
}

// Set current user
function setCurrentUser(user) {
    localStorage.setItem('ffde_user', JSON.stringify(user));
    sessionStorage.setItem('ffde_user', JSON.stringify(user));
}

// Clear session
function clearSession() {
    localStorage.removeItem('ffde_token');
    localStorage.removeItem('ffde_user');
    sessionStorage.removeItem('ffde_token');
    sessionStorage.removeItem('ffde_user');
}

// Show error message
function showError(msg) {
    const errEl = document.getElementById('auth-error');
    errEl.textContent = msg;
    errEl.classList.add('show');
    setTimeout(() => errEl.classList.remove('show'), 5000);
}

// Switch between login and register tabs
function switchTab(tab) {
    const loginTab = document.getElementById('tab-login');
    const registerTab = document.getElementById('tab-register');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const errEl = document.getElementById('auth-error');
    errEl.classList.remove('show');

    if (tab === 'login') {
        loginTab.classList.add('active');
        registerTab.classList.remove('active');
        loginForm.style.display = 'block';
        registerForm.style.display = 'none';
    } else {
        loginTab.classList.remove('active');
        registerTab.classList.add('active');
        loginForm.style.display = 'none';
        registerForm.style.display = 'block';
    }
}

// Handle registration - calls PHP API
async function handleRegister(event) {
    event.preventDefault();

    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim().toLowerCase();
    const password = document.getElementById('reg-password').value;
    const confirm = document.getElementById('reg-confirm').value;
    const btn = document.getElementById('register-btn');

    if (!name || name.length < 2) {
        showError('Please enter your full name.');
        return false;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError('Please enter a valid email address.');
        return false;
    }
    if (password.length < 6) {
        showError('Password must be at least 6 characters long.');
        return false;
    }
    if (password !== confirm) {
        showError('Passwords do not match.');
        return false;
    }

    btn.disabled = true;
    btn.textContent = 'Creating Account...';

    try {
        const response = await fetch(API_BASE + 'api/register.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
        });
        const data = await response.json();

        if (!response.ok) {
            showError(data.error || 'Registration failed. Please try again.');
            btn.disabled = false;
            btn.textContent = 'Create Account';
            return false;
        }

        // Save session
        setToken(data.token);
        setCurrentUser(data.user);

        setTimeout(() => {
            window.location.href = 'exam.html';
        }, 500);
    } catch (err) {
        showError('Network error. Please check your connection and try again.');
        btn.disabled = false;
        btn.textContent = 'Create Account';
    }

    return false;
}

// Handle login - calls PHP API
async function handleLogin(event) {
    event.preventDefault();

    const email = document.getElementById('login-email').value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('login-btn');

    if (!email || !password) {
        showError('Please enter both email and password.');
        return false;
    }

    btn.disabled = true;
    btn.textContent = 'Signing In...';

    try {
        const response = await fetch(API_BASE + 'api/login.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await response.json();

        if (!response.ok) {
            showError(data.error || 'Login failed. Please try again.');
            btn.disabled = false;
            btn.textContent = 'Sign In';
            return false;
        }

        setToken(data.token);
        setCurrentUser(data.user);

        setTimeout(() => {
            window.location.href = 'exam.html';
        }, 500);
    } catch (err) {
        showError('Network error. Please check your connection and try again.');
        btn.disabled = false;
        btn.textContent = 'Sign In';
    }

    return false;
}

// Logout
function logout() {
    clearSession();
    window.location.href = 'index.html';
}

// Require auth for exam page
function requireAuth() {
    const user = getCurrentUser();
    if (!user || !getToken()) {
        window.location.href = 'index.html';
        return null;
    }
    return user;
}

// Redirect if accessing exam.html without auth
if (window.location.pathname.includes('exam.html')) {
    window.addEventListener('DOMContentLoaded', () => {
        const user = getCurrentUser();
        if (!user || !getToken()) {
            window.location.href = 'index.html';
        }
    });
}
