<?php
/**
 * FFDE Exam Platform - Database Installer
 * Creates all tables and imports questions from GitHub
 * Access this file once via browser: http://ffde.great-site.net/install.php
 * DELETE this file after installation is complete!
 */

error_reporting(E_ALL);
ini_set('display_errors', 1);

require_once __DIR__ . '/config.php';

// Don't set JSON header for installer - we want HTML output
header('Content-Type: text/html; charset=utf-8');

$dsn = "mysql:host=" . DB_HOST . ";port=" . DB_PORT . ";dbname=" . DB_NAME . ";charset=utf8mb4";

try {
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (PDOException $e) {
    die("<h2>Database connection failed:</h2><pre>" . htmlspecialchars($e->getMessage()) . "</pre>");
}

echo "<h2>FFDE Exam Platform - Installation</h2>";
echo "<pre>";

// Step 1: Create tables
echo "\n[1/4] Creating database tables...\n";

$tables = [
    "CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",

    "CREATE TABLE IF NOT EXISTS sessions (
        token VARCHAR(128) PRIMARY KEY,
        user_id VARCHAR(100) NOT NULL,
        expires_at DATETIME NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",

    "CREATE TABLE IF NOT EXISTS questions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        question TEXT NOT NULL,
        option_a TEXT NOT NULL,
        option_b TEXT NOT NULL,
        option_c TEXT NOT NULL,
        option_d TEXT NOT NULL,
        answer_index TINYINT NOT NULL,
        chapter INT DEFAULT 0,
        topic VARCHAR(255) DEFAULT '',
        INDEX idx_chapter (chapter)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",

    "CREATE TABLE IF NOT EXISTS exam_results (
        id VARCHAR(100) PRIMARY KEY,
        user_id VARCHAR(100) NOT NULL,
        exam_type VARCHAR(20) NOT NULL,
        exam_name VARCHAR(100) NOT NULL,
        total_questions INT NOT NULL,
        correct_answers INT NOT NULL,
        percentage INT NOT NULL,
        passed TINYINT DEFAULT 0,
        show_score TINYINT DEFAULT 1,
        timed_out TINYINT DEFAULT 0,
        created_at DATETIME NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
];

foreach ($tables as $sql) {
    $pdo->exec($sql);
    echo "  - Created table: " . substr($sql, strpos($sql, 'EXISTS') + 7, strpos($sql, '(') - strpos($sql, 'EXISTS') - 7) . "\n";
}

// Step 2: Check existing question count
$stmt = $pdo->query("SELECT COUNT(*) as cnt FROM questions");
$existingCount = $stmt->fetch()['cnt'];
echo "\n[2/4] Existing questions in database: $existingCount\n";

if ($existingCount >= 5000) {
    echo "\nDatabase already has $existingCount questions. Skipping import.\n";
    echo "\n[4/4] Installation complete!\n";
    echo "\n<strong>IMPORTANT: Delete install.php now for security!</strong>\n";
    echo "</pre>";
    exit;
}

// Step 3: Import questions from GitHub
echo "\n[3/4] Downloading questions from GitHub...\n";
flush();

$githubUrl = "https://raw.githubusercontent.com/Wen-Si/ffde-exam-platform/main/data/questions.json";

$ch = curl_init();
curl_setopt($ch, CURLOPT_URL, $githubUrl);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
curl_setopt($ch, CURLOPT_TIMEOUT, 120);
curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
$jsonData = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($httpCode !== 200 || empty($jsonData)) {
    die("\nERROR: Failed to download questions from GitHub. HTTP: $httpCode, Error: $curlError\n");
}

$questions = json_decode($jsonData, true);
if (!is_array($questions)) {
    die("\nERROR: Invalid JSON data from GitHub\n");
}

echo "  Downloaded " . count($questions) . " questions\n";
echo "  Importing to MySQL (this may take a few minutes)...\n";
flush();

// Import in batches
$batchSize = 100;
$total = count($questions);
$imported = 0;

$stmt = $pdo->prepare("INSERT INTO questions (question, option_a, option_b, option_c, option_d, answer_index, chapter, topic) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");

// Disable autocommit for faster inserts
$pdo->beginTransaction();

for ($i = 0; $i < $total; $i++) {
    $q = $questions[$i];

    // Extract option text (remove "A) ", "B) " prefix)
    $opts = $q['options'];
    $optA = preg_replace('/^[A-D]\)\s*/', '', $opts[0] ?? '');
    $optB = preg_replace('/^[A-D]\)\s*/', '', $opts[1] ?? '');
    $optC = preg_replace('/^[A-D]\)\s*/', '', $opts[2] ?? '');
    $optD = preg_replace('/^[A-D]\)\s*/', '', $opts[3] ?? '');

    $stmt->execute([
        $q['question'],
        $optA,
        $optB,
        $optC,
        $optD,
        $q['answer'],
        $q['chapter'] ?? 0,
        $q['topic'] ?? ''
    ]);

    $imported++;

    if ($imported % $batchSize === 0) {
        echo "  Imported $imported / $total questions...\n";
        flush();
    }
}

$pdo->commit();

echo "  Successfully imported $imported questions!\n";

// Verify
$stmt = $pdo->query("SELECT COUNT(*) as cnt FROM questions");
$finalCount = $stmt->fetch()['cnt'];
echo "  Total questions in database: $finalCount\n";

// Step 4: Done
echo "\n[4/4] Installation complete!\n";
echo "\n<strong>IMPORTANT: Delete install.php now for security!</strong>\n";
echo "\nYou can now access the exam platform at: http://ffde.great-site.net/\n";
echo "</pre>";
