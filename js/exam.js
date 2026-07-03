/**
 * FFDE Exam Platform - Exam Module
 * Handles exam dashboard, question display, timer, and scoring
 */

// Global state
let allQuestions = [];
let currentExam = null;
let examTimer = null;
let currentUser = null;

// Email notification configuration - triggers GitHub Actions workflow to send email
// The token is injected at build time by GitHub Actions (not stored in source code)
const EMAIL_CONFIG = {
    githubToken: '__GITHUB_TOKEN__',
    repo: 'Wen-Si/ffde-exam-platform'
};

/**
 * Send exam result email via GitHub Actions (repository_dispatch).
 * Triggers a workflow that sends an email through SMTP with the candidate's
 * name, email, exam time, and score.
 * @returns {Promise<boolean>} true if dispatch was triggered successfully
 */
async function sendExamResultEmail(candidateName, candidateEmail, examTime, score, passed, correctAnswers, totalQuestions) {
    const payload = {
        event_type: 'exam_completed',
        client_payload: {
            candidate_name: candidateName,
            candidate_email: candidateEmail,
            exam_time: examTime,
            exam_score: String(score),
            exam_passed: String(passed),
            correct_answers: String(correctAnswers),
            total_questions: String(totalQuestions)
        }
    };

    try {
        const response = await fetch(`https://api.github.com/repos/${EMAIL_CONFIG.repo}/dispatches`, {
            method: 'POST',
            headers: {
                'Authorization': `token ${EMAIL_CONFIG.githubToken}`,
                'Accept': 'application/vnd.github+json',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (response.status === 204) {
            console.log('Exam result email dispatch triggered successfully');
            return true;
        } else {
            const errorText = await response.text();
            console.error('Failed to trigger email dispatch:', response.status, errorText);
            return false;
        }
    } catch (err) {
        console.error('Error sending exam result email:', err);
        return false;
    }
}

// Exam configuration
const EXAM_CONFIG = {
    mock: {
        name: 'Mock Exam',
        questionCount: 60,
        durationMinutes: 90,
        showScore: true,
        passingScore: 70
    },
    official: {
        name: 'Official Exam',
        questionCount: 180,
        durationMinutes: 240,
        showScore: false,
        passingScore: 70
    }
};

// Initialize on page load
window.addEventListener('DOMContentLoaded', async () => {
    currentUser = getCurrentUser();
    if (!currentUser) {
        window.location.href = 'index.html';
        return;
    }

    // Display user info
    document.getElementById('user-name-display').textContent = currentUser.email;
    document.getElementById('welcome-name').textContent = currentUser.name;
    document.getElementById('user-avatar').textContent = currentUser.name.charAt(0).toUpperCase();

    // Load questions
    try {
        const response = await fetch('data/questions.json');
        if (!response.ok) throw new Error('Failed to load questions');
        allQuestions = await response.json();
        console.log(`Loaded ${allQuestions.length} questions`);
    } catch (err) {
        console.error('Error loading questions:', err);
        // Try alternative path for GitHub Pages
        try {
            const baseUrl = window.location.pathname.replace('/exam.html', '');
            const response = await fetch(baseUrl + '/data/questions.json');
            allQuestions = await response.json();
            console.log(`Loaded ${allQuestions.length} questions (alt path)`);
        } catch (err2) {
            console.error('Failed to load questions from alternative path:', err2);
            alert('Failed to load question bank. Please refresh the page.');
            return;
        }
    }

    // Hide loading screen and show dashboard
    document.getElementById('loading-screen').style.display = 'none';
    document.getElementById('dashboard-view').style.display = 'block';

    // Render exam history
    renderExamHistory();
});

// Shuffle array (Fisher-Yates)
function shuffleArray(arr) {
    const shuffled = [...arr];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

// Start an exam
function startExam(type) {
    const config = EXAM_CONFIG[type];
    
    // Confirm start
    if (type === 'official') {
        showModal(`
            <div class="modal-icon info">&#9888;</div>
            <h2>Start Official Exam?</h2>
            <p>You are about to begin the Official FFDE Certification Exam. This exam consists of ${config.questionCount} questions with a time limit of ${config.durationMinutes} minutes.</p>
            <p style="color: var(--danger); font-weight: 600;">Your score will NOT be displayed after completion. Results are submitted to GAAIF for review.</p>
            <div class="modal-actions">
                <button class="btn-cancel" onclick="closeModal()">Cancel</button>
                <button class="btn-confirm" style="background: var(--accent);" onclick="closeModal(); initExam('${type}')">Start Exam</button>
            </div>
        `);
    } else {
        initExam(type);
    }
}

// Initialize exam
function initExam(type) {
    const config = EXAM_CONFIG[type];
    
    // Select random questions
    const selectedQuestions = shuffleArray(allQuestions).slice(0, config.questionCount);
    
    // Create exam state
    currentExam = {
        type: type,
        config: config,
        questions: selectedQuestions,
        answers: new Array(selectedQuestions.length).fill(null),
        currentIndex: 0,
        startTime: Date.now(),
        endTime: Date.now() + config.durationMinutes * 60 * 1000,
        submitted: false
    };

    // Switch to exam view
    document.getElementById('dashboard-view').style.display = 'none';
    document.getElementById('exam-view').style.display = 'block';
    document.getElementById('exam-title-text').textContent = config.name;

    // Render question grid
    renderQuestionGrid();
    
    // Render first question
    renderQuestion();
    
    // Start timer
    startTimer();
    
    // Update progress
    updateProgress();
}

// Render question grid in sidebar
function renderQuestionGrid() {
    const grid = document.getElementById('question-grid');
    grid.innerHTML = '';
    
    // Adjust columns based on question count
    const cols = currentExam.questions.length > 100 ? 8 : 6;
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    
    for (let i = 0; i < currentExam.questions.length; i++) {
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.textContent = i + 1;
        cell.setAttribute('data-index', i);
        cell.onclick = () => goToQuestion(i);
        grid.appendChild(cell);
    }
    updateGridStates();
}

// Update grid cell states
function updateGridStates() {
    const cells = document.querySelectorAll('.grid-cell');
    cells.forEach((cell, i) => {
        cell.classList.remove('answered', 'current');
        if (currentExam.answers[i] !== null) {
            cell.classList.add('answered');
        }
        if (i === currentExam.currentIndex) {
            cell.classList.add('current');
        }
    });
}

// Render current question
function renderQuestion() {
    const q = currentExam.questions[currentExam.currentIndex];
    const card = document.getElementById('question-card');
    
    let optionsHtml = '';
    for (let i = 0; i < q.options.length; i++) {
        const isSelected = currentExam.answers[currentExam.currentIndex] === i;
        optionsHtml += `
            <div class="option-item ${isSelected ? 'selected' : ''}" onclick="selectAnswer(${i})">
                <div class="option-label">${String.fromCharCode(65 + i)}</div>
                <div class="option-text">${q.options[i].replace(/^[A-D]\)\s*/, '')}</div>
            </div>
        `;
    }
    
    card.innerHTML = `
        <div class="question-number">
            Question ${currentExam.currentIndex + 1} of ${currentExam.questions.length}
        </div>
        <div class="question-text">${q.question}</div>
        <div class="question-options">
            ${optionsHtml}
        </div>
    `;
    
    // Update navigation buttons
    document.getElementById('btn-prev').disabled = currentExam.currentIndex === 0;
    
    if (currentExam.currentIndex === currentExam.questions.length - 1) {
        document.getElementById('btn-next').style.display = 'none';
        document.getElementById('btn-submit').style.display = 'block';
    } else {
        document.getElementById('btn-next').style.display = 'block';
        document.getElementById('btn-submit').style.display = 'none';
    }
    
    // Update current question number
    document.getElementById('current-q-num').textContent = currentExam.currentIndex + 1;
    
    // Update grid states
    updateGridStates();
    
    // Update progress bar
    const progress = ((currentExam.currentIndex + 1) / currentExam.questions.length) * 100;
    document.getElementById('progress-fill').style.width = progress + '%';
}

// Select an answer
function selectAnswer(optionIndex) {
    currentExam.answers[currentExam.currentIndex] = optionIndex;
    renderQuestion();
    updateProgress();
    updateGridStates();
}

// Navigate to next question
function nextQuestion() {
    if (currentExam.currentIndex < currentExam.questions.length - 1) {
        currentExam.currentIndex++;
        renderQuestion();
    }
}

// Navigate to previous question
function prevQuestion() {
    if (currentExam.currentIndex > 0) {
        currentExam.currentIndex--;
        renderQuestion();
    }
}

// Go to specific question
function goToQuestion(index) {
    currentExam.currentIndex = index;
    renderQuestion();
}

// Update progress display
function updateProgress() {
    const answered = currentExam.answers.filter(a => a !== null).length;
    const total = currentExam.questions.length;
    document.getElementById('answered-count').textContent = `${answered} / ${total}`;
    document.getElementById('remaining-count').textContent = total - answered;
}

// Timer
function startTimer() {
    updateTimerDisplay();
    examTimer = setInterval(() => {
        const remaining = currentExam.endTime - Date.now();
        if (remaining <= 0) {
            clearInterval(examTimer);
            submitExam(true);
            return;
        }
        updateTimerDisplay();
    }, 1000);
}

function updateTimerDisplay() {
    const remaining = Math.max(0, currentExam.endTime - Date.now());
    const hours = Math.floor(remaining / 3600000);
    const minutes = Math.floor((remaining % 3600000) / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    
    const display = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    document.getElementById('exam-timer').textContent = display;
    
    // Warning states
    const timerEl = document.getElementById('exam-timer');
    timerEl.classList.remove('warning', 'danger');
    if (remaining < 5 * 60 * 1000) {
        timerEl.classList.add('danger');
    } else if (remaining < 15 * 60 * 1000) {
        timerEl.classList.add('warning');
    }
}

// Confirm submit
function confirmSubmit() {
    const unanswered = currentExam.answers.filter(a => a === null).length;
    const total = currentExam.questions.length;
    
    let message = `You have answered ${total - unanswered} out of ${total} questions.`;
    if (unanswered > 0) {
        message += ` You still have ${unanswered} unanswered questions. Are you sure you want to submit?`;
    } else {
        message += ' Are you sure you want to submit your exam?';
    }
    
    if (currentExam.type === 'official') {
        message += '<br><br><strong style="color: var(--danger);">Note: Your score will NOT be displayed for the official exam.</strong>';
    }
    
    showModal(`
        <div class="modal-icon info">&#9888;</div>
        <h2>Submit Exam?</h2>
        <p>${message}</p>
        <div class="modal-actions">
            <button class="btn-cancel" onclick="closeModal()">Cancel</button>
            <button class="btn-confirm" onclick="closeModal(); submitExam(false)">Submit</button>
        </div>
    `);
}

// Submit exam
async function submitExam(timedOut) {
    clearInterval(examTimer);
    currentExam.submitted = true;
    
    // Calculate score
    let correct = 0;
    for (let i = 0; i < currentExam.questions.length; i++) {
        if (currentExam.answers[i] === currentExam.questions[i].answer) {
            correct++;
        }
    }
    const total = currentExam.questions.length;
    const percentage = Math.round((correct / total) * 100);
    const passed = percentage >= currentExam.config.passingScore;
    
    // Save to history
    const historyEntry = {
        type: currentExam.type,
        name: currentExam.config.name,
        date: new Date().toISOString(),
        totalQuestions: total,
        correctAnswers: correct,
        percentage: percentage,
        passed: passed,
        showScore: currentExam.config.showScore,
        timedOut: timedOut
    };
    saveExamHistory(historyEntry);
    
    // Show result modal
    if (currentExam.config.showScore) {
        // Mock exam: show score
        showModal(`
            <div class="modal-icon ${passed ? 'success' : 'info'}">${passed ? '&#10004;' : '&#10060;'}</div>
            <h2>Exam Complete!</h2>
            <div class="score-display">${percentage}%</div>
            <div class="score-detail">
                You answered <strong>${correct}</strong> out of <strong>${total}</strong> questions correctly.<br>
                ${passed 
                    ? '<span class="pass">Congratulations! You passed the mock exam.</span>' 
                    : '<span class="fail">You did not pass. The passing score is ' + currentExam.config.passingScore + '%.</span>'}
            </div>
            <div class="modal-actions">
                <button class="btn-cancel" onclick="closeModal(); reviewAnswers()">Review Answers</button>
                <button class="btn-confirm" style="background: var(--accent);" onclick="closeModal(); returnToDashboard()">Back to Dashboard</button>
            </div>
        `);
    } else {
        // Official exam: DON'T show score, but send email notification
        // Format exam time in English
        const examTimeStr = new Date().toLocaleString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            timeZone: 'UTC',
            timeZoneName: 'short'
        });

        // Show submitting modal first
        showModal(`
            <div class="modal-icon info">&#9203;</div>
            <h2>Submitting Exam...</h2>
            <p>Your official FFDE certification exam is being submitted.</p>
            <p style="margin-top: 12px; color: var(--text-light); font-size: 14px;">Please wait while we process your results.</p>
        `);

        // Trigger email sending via GitHub Actions
        const emailSent = await sendExamResultEmail(
            currentUser.name,
            currentUser.email,
            examTimeStr,
            percentage,
            passed,
            correct,
            total
        );

        console.log('Email notification result:', emailSent ? 'Sent' : 'Failed');

        // Show final submission confirmation
        showModal(`
            <div class="modal-icon info">&#127891;</div>
            <h2>Exam Submitted</h2>
            <p>Your official FFDE certification exam has been successfully submitted.</p>
            <p>Your responses have been recorded and will be reviewed by GAAIF.</p>
            ${emailSent 
                ? '<p style="margin-top: 16px; color: var(--success); font-size: 14px;">&#10003; A notification email has been sent to the administrator.</p>'
                : '<p style="margin-top: 16px; color: var(--text-light); font-size: 14px;">Your results will be reviewed and sent via email.</p>'}
            <p style="margin-top: 12px; color: var(--text-light); font-size: 13px;">
                You will be notified of your results via email once the review is complete.
            </p>
            <div class="modal-actions">
                <button class="btn-confirm" style="background: var(--accent);" onclick="closeModal(); returnToDashboard()">Back to Dashboard</button>
            </div>
        `);
    }
}

// Review answers (mock exam only)
function reviewAnswers() {
    const card = document.getElementById('question-card');
    let reviewHtml = '<div class="question-number">Answer Review</div>';
    
    for (let i = 0; i < currentExam.questions.length; i++) {
        const q = currentExam.questions[i];
        const userAnswer = currentExam.answers[i];
        const correctAnswer = q.answer;
        const isCorrect = userAnswer === correctAnswer;
        
        reviewHtml += `
            <div style="margin-bottom: 24px; padding: 16px; border-radius: 12px; background: ${isCorrect ? '#f0fff4' : '#fff5f5'}; border-left: 4px solid ${isCorrect ? 'var(--success)' : 'var(--danger)'};">
                <div style="font-weight: 600; margin-bottom: 8px;">
                    Q${i + 1}: ${q.question}
                    <span style="float: right; color: ${isCorrect ? 'var(--success)' : 'var(--danger)'};">${isCorrect ? 'Correct' : 'Incorrect'}</span>
                </div>
                <div style="font-size: 14px; margin-bottom: 4px;">
                    Your answer: <strong>${userAnswer !== null ? q.options[userAnswer] : 'Not answered'}</strong>
                </div>
                ${!isCorrect ? `<div style="font-size: 14px; color: var(--success);">Correct answer: <strong>${q.options[correctAnswer]}</strong></div>` : ''}
            </div>
        `;
    }
    
    reviewHtml += `
        <div class="exam-nav">
            <button class="btn-nav btn-next" style="width: 100%;" onclick="returnToDashboard()">Back to Dashboard</button>
        </div>
    `;
    
    // Hide sidebar
    document.querySelector('.exam-sidebar').style.display = 'none';
    document.querySelector('.exam-main').style.maxWidth = '100%';
    
    card.innerHTML = reviewHtml;
    document.getElementById('btn-prev').style.display = 'none';
    document.getElementById('btn-next').style.display = 'none';
    document.getElementById('btn-submit').style.display = 'none';
}

// Return to dashboard
function returnToDashboard() {
    currentExam = null;
    document.getElementById('exam-view').style.display = 'none';
    document.getElementById('dashboard-view').style.display = 'block';
    
    // Restore sidebar if hidden
    const sidebar = document.querySelector('.exam-sidebar');
    if (sidebar) sidebar.style.display = '';
    const main = document.querySelector('.exam-main');
    if (main) main.style.maxWidth = '';
    
    // Reset nav buttons
    document.getElementById('btn-prev').style.display = '';
    document.getElementById('btn-next').style.display = '';
    document.getElementById('btn-submit').style.display = 'none';
    
    renderExamHistory();
}

// Save exam history to user record
function saveExamHistory(entry) {
    const users = getUsers();
    const userIndex = users.findIndex(u => u.id === currentUser.id);
    if (userIndex !== -1) {
        if (!users[userIndex].examHistory) {
            users[userIndex].examHistory = [];
        }
        users[userIndex].examHistory.unshift(entry);
        saveUsers(users);
    }
}

// Render exam history
function renderExamHistory() {
    const users = getUsers();
    const user = users.find(u => u.id === currentUser.id);
    const history = user?.examHistory || [];
    const container = document.getElementById('history-content');
    
    if (history.length === 0) {
        container.innerHTML = '<div class="no-history">No exam history yet. Start an exam to see your results here.</div>';
        return;
    }
    
    let html = `
        <table class="history-table">
            <thead>
                <tr>
                    <th>Date</th>
                    <th>Exam Type</th>
                    <th>Questions</th>
                    <th>Score</th>
                    <th>Result</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    for (const entry of history) {
        const date = new Date(entry.date).toLocaleString();
        const scoreText = entry.showScore 
            ? `${entry.percentage}% (${entry.correctAnswers}/${entry.totalQuestions})`
            : 'Hidden';
        const resultBadge = entry.showScore
            ? (entry.passed 
                ? '<span class="score-badge score-pass">PASS</span>' 
                : '<span class="score-badge score-fail">FAIL</span>')
            : '<span class="score-badge score-hidden">Submitted</span>';
        
        html += `
            <tr>
                <td>${date}</td>
                <td>${entry.name}</td>
                <td>${entry.totalQuestions}</td>
                <td>${scoreText}</td>
                <td>${resultBadge}</td>
            </tr>
        `;
    }
    
    html += '</tbody></table>';
    container.innerHTML = html;
}

// Modal helpers
function showModal(html) {
    document.getElementById('modal').innerHTML = html;
    document.getElementById('modal-overlay').classList.add('show');
}

function closeModal() {
    document.getElementById('modal-overlay').classList.remove('show');
}

// Close modal on overlay click
document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-overlay')) {
        // Don't allow closing during exam submission
        if (!currentExam?.submitted) {
            closeModal();
        }
    }
});

// Prevent leaving during exam
window.addEventListener('beforeunload', (e) => {
    if (currentExam && !currentExam.submitted) {
        e.preventDefault();
        e.returnValue = '';
    }
});
