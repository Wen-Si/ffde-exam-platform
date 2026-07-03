<?php
/**
 * Exam History API
 */
require_once __DIR__ . '/../db.php';

$user = requireAuth();

$db = getDB();
$stmt = $db->prepare("SELECT id, exam_type, exam_name, total_questions, correct_answers, percentage, passed, show_score, timed_out, created_at FROM exam_results WHERE user_id = ? ORDER BY created_at DESC LIMIT 50");
$stmt->execute([$user['id']]);
$results = $stmt->fetchAll();

$history = [];
foreach ($results as $r) {
    $history[] = [
        'id' => $r['id'],
        'type' => $r['exam_type'],
        'name' => $r['exam_name'],
        'date' => $r['created_at'],
        'total_questions' => intval($r['total_questions']),
        'correct_answers' => intval($r['correct_answers']),
        'percentage' => intval($r['percentage']),
        'passed' => $r['passed'] == 1,
        'show_score' => $r['show_score'] == 1,
        'timed_out' => $r['timed_out'] == 1
    ];
}

sendJson(['success' => true, 'history' => $history]);
