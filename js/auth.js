/**
 * FFDE Exam Platform - Authentication Module
 * Handles user registration, login, and session management
 * Uses localStorage for multi-user support
 */

// Simple hash function for password storage (not cryptographically secure, but suitable for client-side demo)
function simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return 'h' + Math.abs(hash).toString(36);
}

// Get all registered users
function getUsers() {
    const users = localStorage.getItem('ffde_users');
    return users ? JSON.parse(users) : [];
}

// Save users to localStorage
function saveUsers(users) {
    localStorage.setItem('ffde_users', JSON.stringify(users));
}

// Get current logged-in user
function getCurrentUser() {
    const user = sessionStorage.getItem('ffde_current_user');
    return user ? JSON.parse(user) : null;
}

// Set current user session
function setCurrentUser(user) {
    sessionStorage.setItem('ffde_current_user', JSON.stringify(user));
}

// Clear current user session
function clearCurrentUser() {
    sessionStorage.removeItem('ffde_current_user');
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

// Handle registration
function handleRegister(event) {
    event.preventDefault();
    
    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim().toLowerCase();
    const password = document.getElementById('reg-password').value;
    const confirm = document.getElementById('reg-confirm').value;
    const btn = document.getElementById('register-btn');

    // Validation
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

    // Check if email already exists
    const users = getUsers();
    if (users.some(u => u.email === email)) {
        showError('An account with this email already exists. Please sign in instead.');
        return false;
    }

    btn.disabled = true;
    btn.textContent = 'Creating Account...';

    // Create new user
    const newUser = {
        id: 'u_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        name: name,
        email: email,
        passwordHash: simpleHash(password),
        createdAt: new Date().toISOString(),
        examHistory: []
    };

    users.push(newUser);
    saveUsers(users);

    // Auto-login after registration
    const sessionUser = { id: newUser.id, name: newUser.name, email: newUser.email };
    setCurrentUser(sessionUser);

    setTimeout(() => {
        window.location.href = 'exam.html';
    }, 500);

    return false;
}

// Handle login
function handleLogin(event) {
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

    const users = getUsers();
    const user = users.find(u => u.email === email);

    if (!user) {
        showError('No account found with this email. Please register first.');
        btn.disabled = false;
        btn.textContent = 'Sign In';
        return false;
    }

    if (user.passwordHash !== simpleHash(password)) {
        showError('Incorrect password. Please try again.');
        btn.disabled = false;
        btn.textContent = 'Sign In';
        return false;
    }

    // Login successful
    const sessionUser = { id: user.id, name: user.name, email: user.email };
    setCurrentUser(sessionUser);

    setTimeout(() => {
        window.location.href = 'exam.html';
    }, 500);

    return false;
}

// Logout function
function logout() {
    clearCurrentUser();
    window.location.href = 'index.html';
}

// Check if user is logged in (for exam.html)
function requireAuth() {
    const user = getCurrentUser();
    if (!user) {
        window.location.href = 'index.html';
        return null;
    }
    return user;
}

// Redirect to login if accessing exam.html without auth
if (window.location.pathname.includes('exam.html')) {
    // This runs when exam.html loads
    window.addEventListener('DOMContentLoaded', () => {
        const user = getCurrentUser();
        if (!user) {
            window.location.href = 'index.html';
        }
    });
}
