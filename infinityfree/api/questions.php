<?php
/**
 * Questions API - Get random questions for exam
 * GET /api/questions.php?count=60&type=mock
 */
require_once __DIR__ . '/../db.php';

$user = requireAuth();

$count = intval($_GET['count'] ?? 60);
$type = $_GET['type'] ?? 'mock';

// Limit count to reasonable values
if ($count < 1 || $count > 200) {
    sendJson(['error' => 'Invalid question count'], 400);
}

$db = getDB();

// Get random questions
$stmt = $db->prepare("SELECT id, question, option_a, option_b, option_c, option_d, answer_index, chapter, topic FROM questions ORDER BY RAND() LIMIT ?");
$stmt->execute([$count]);
$rows = $stmt->fetchAll();

$questions = [];
foreach ($rows as $row) {
    $questions[] = [
        'id' => $row['id'],
        'question' => $row['question'],
        'options' => [
            'A) ' . $row['option_a'],
            'B) ' . $row['option_b'],
            'C) ' . $row['option_c'],
            'D) ' . $row['option_d']
        ],
        'answer' => intval($row['answer_index']),
        'chapter' => intval($row['chapter']),
        'topic' => $row['topic']
    ];
}

sendJson([
    'success' => true,
    'count' => count($questions),
    'type' => $type,
    'questions' => $questions
]);
