<?php
/**
 * User Login API
 */
require_once __DIR__ . '/../db.php';

$data = getJsonInput();

$email = trim(strtolower($data['email'] ?? ''));
$password = $data['password'] ?? '';

if (empty($email) || empty($password)) {
    sendJson(['error' => 'Please enter both email and password.'], 400);
}

$db = getDB();

$stmt = $db->prepare("SELECT id, name, email, password_hash FROM users WHERE email = ?");
$stmt->execute([$email]);
$user = $stmt->fetch();

if (!$user || !verifyPassword($password, $user['password_hash'])) {
    sendJson(['error' => 'Invalid email or password.'], 401);
}

// Create session
$token = generateToken();
$expiresAt = date('Y-m-d H:i:s', time() + 86400 * 7);
$stmt = $db->prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)");
$stmt->execute([$token, $user['id'], $expiresAt]);

sendJson([
    'success' => true,
    'user' => ['id' => $user['id'], 'name' => $user['name'], 'email' => $user['email']],
    'token' => $token
]);
