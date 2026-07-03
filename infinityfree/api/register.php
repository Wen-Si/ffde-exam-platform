<?php
/**
 * User Registration API
 */
require_once __DIR__ . '/../db.php';

$data = getJsonInput();

$name = trim($data['name'] ?? '');
$email = trim(strtolower($data['email'] ?? ''));
$password = $data['password'] ?? '';

// Validation
if (empty($name) || strlen($name) < 2) {
    sendJson(['error' => 'Please enter your full name.'], 400);
}
if (empty($email) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    sendJson(['error' => 'Please enter a valid email address.'], 400);
}
if (strlen($password) < 6) {
    sendJson(['error' => 'Password must be at least 6 characters long.'], 400);
}

$db = getDB();

// Check if email already exists
$stmt = $db->prepare("SELECT id FROM users WHERE email = ?");
$stmt->execute([$email]);
if ($stmt->fetch()) {
    sendJson(['error' => 'An account with this email already exists. Please sign in instead.'], 409);
}

// Create user
$userId = 'u_' . time() . '_' . bin2hex(random_bytes(4));
$hash = hashPassword($password);

$stmt = $db->prepare("INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, NOW())");
$stmt->execute([$userId, $name, $email, $hash]);

// Create session
$token = generateToken();
$expiresAt = date('Y-m-d H:i:s', time() + 86400 * 7); // 7 days
$stmt = $db->prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)");
$stmt->execute([$token, $userId, $expiresAt]);

sendJson([
    'success' => true,
    'message' => 'Registration successful',
    'user' => ['id' => $userId, 'name' => $name, 'email' => $email],
    'token' => $token
], 201);
