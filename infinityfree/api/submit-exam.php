<?php
/**
 * Submit Exam API - Save exam results and send email notification for official exams
 */
require_once __DIR__ . '/../db.php';

$user = requireAuth();
$data = getJsonInput();

$examType = $data['exam_type'] ?? '';
$answers = $data['answers'] ?? [];
$questions = $data['questions'] ?? [];
$timedOut = $data['timed_out'] ?? false;

if (!in_array($examType, ['mock', 'official'])) {
    sendJson(['error' => 'Invalid exam type'], 400);
}
if (empty($questions) || empty($answers)) {
    sendJson(['error' => 'Missing exam data'], 400);
}

// Calculate score
$correct = 0;
$total = count($questions);
foreach ($questions as $i => $q) {
    if (isset($answers[$i]) && $answers[$i] === $q['answer']) {
        $correct++;
    }
}
$percentage = $total > 0 ? round(($correct / $total) * 100) : 0;
$passed = $percentage >= 70;
$showScore = ($examType === 'mock');
$examTime = date('Y-m-d H:i:s');

// Save to exam_results
$db = getDB();
$resultId = 'r_' . time() . '_' . bin2hex(random_bytes(4));

$stmt = $db->prepare("INSERT INTO exam_results (id, user_id, exam_type, exam_name, total_questions, correct_answers, percentage, passed, show_score, timed_out, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())");

$examName = ($examType === 'mock') ? 'Mock Exam' : 'Official Exam';
$stmt->execute([$resultId, $user['id'], $examType, $examName, $total, $correct, $percentage, $passed ? 1 : 0, $showScore ? 1 : 0, $timedOut ? 1 : 0]);

// For official exam: send email notification
$emailSent = false;
if ($examType === 'official') {
    $examTimeStr = date('F j, Y, g:i:s A T');

    // Try sending email via GitHub Actions dispatch
    $payload = json_encode([
        'event_type' => 'exam_completed',
        'client_payload' => [
            'candidate_name' => $user['name'],
            'candidate_email' => $user['email'],
            'exam_time' => $examTimeStr,
            'exam_score' => strval($percentage),
            'exam_passed' => $passed ? 'true' : 'false',
            'correct_answers' => strval($correct),
            'total_questions' => strval($total)
        ]
    ]);

    $ch = curl_init("https://api.github.com/repos/" . GITHUB_REPO . "/dispatches");
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'POST');
    curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        'Authorization: token ' . GITHUB_TOKEN,
        'Accept: application/vnd.github+json',
        'Content-Type: application/json',
        'User-Agent: FFDE-Exam-Platform'
    ]);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    $emailSent = ($httpCode === 204);
}

// Build response
$response = [
    'success' => true,
    'result_id' => $resultId,
    'total_questions' => $total,
    'correct_answers' => $correct,
    'percentage' => $percentage,
    'passed' => $passed,
    'show_score' => $showScore
];

if ($examType === 'official') {
    $response['email_sent'] = $emailSent;
}

sendJson($response);
