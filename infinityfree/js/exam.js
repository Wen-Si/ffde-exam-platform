/**
 * FFDE Exam Platform - Exam Module (PHP API version)
 * Fetches questions from MySQL via PHP API
 */

let allQuestions = [];
let currentExam = null;
let examTimer = null;
let currentUser = null;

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

// API helper with auth
async function apiCall(url, options = {}) {
    const token = getToken();
    const headers = {
        'Content-Type': 'application/json',
        ...options.headers
    };
    if (token) {
        headers['Authorization'] = 'Bearer ' + token;
    }
    const response = await fetch(url, { ...options, headers });
    const data = await response.json();
    if (response.status === 401) {
        clearSession();
        window.location.href = 'index.html';
        return null;
    }
    return { ok: response.ok, status: response.status, data };
}

// Initialize on page load
window.addEventListener('DOMContentLoaded', async () => {
    currentUser = getCurrentUser();
    if (!currentUser || !getToken()) {
        window.location.href = 'index.html';
        return;
    }

    document.getElementById('user-name-display').textContent = currentUser.email;
    document.getElementById('welcome-name').textContent = currentUser.name;
    document.getElementById('user-avatar').textContent = currentUser.name.charAt(0).toUpperCase();

    // Hide loading screen and show dashboard
    document.getElementById('loading-screen').style.display = 'none';
    document.getElementById('dashboard-view').style.display = 'block';

    // Render exam history
    renderExamHistory();
});

function startExam(type) {
    const config = EXAM_CONFIG[type];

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

async function initExam(type) {
    const config = EXAM_CONFIG[type];

    // Show loading
    document.getElementById('dashboard-view').style.display = 'none';
    document.getElementById('exam-view').style.display = 'block';
    document.getElementById('exam-title-text').textContent = config.name;
    document.getElementById('question-card').innerHTML = '<div style="text-align:center; padding:40px;"><div class="spinner" style="width:40px;height:40px;border:4px solid #e2e8f0;border-top-color:var(--accent);border-radius:50%;animation:spin 0.8s linear infinite;margin:0 auto 16px;"></div><p>Loading questions from database...</p></div>';

    // Fetch questions from PHP API
    const result = await apiCall(`api/questions.php?count=${config.questionCount}&type=${type}`);

    if (!result || !result.ok || !result.data.questions) {
        document.getElementById('question-card').innerHTML = '<div style="text-align:center; padding:40px;"><p style="color:var(--danger);">Failed to load questions. Please try again.</p><button class="btn-nav btn-next" onclick="returnToDashboard()">Back to Dashboard</button></div>';
        return;
    }

    const selectedQuestions = result.data.questions;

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

    renderQuestionGrid();
    renderQuestion();
    startTimer();
    updateProgress();
}

function renderQuestionGrid() {
    const grid = document.getElementById('question-grid');
    grid.innerHTML = '';
    const cols = currentExam.questions.length > 100 ? 8 : 6;
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

    for (let i = 0; i < currentExam.questions.length; i++) {
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.textContent = i + 1;
        cell.onclick = () => goToQuestion(i);
        grid.appendChild(cell);
    }
    updateGridStates();
}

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
        <div class="question-number">Question ${currentExam.currentIndex + 1} of ${currentExam.questions.length}</div>
        <div class="question-text">${q.question}</div>
        <div class="question-options">${optionsHtml}</div>
    `;

    document.getElementById('btn-prev').disabled = currentExam.currentIndex === 0;

    if (currentExam.currentIndex === currentExam.questions.length - 1) {
        document.getElementById('btn-next').style.display = 'none';
        document.getElementById('btn-submit').style.display = 'block';
    } else {
        document.getElementById('btn-next').style.display = 'block';
        document.getElementById('btn-submit').style.display = 'none';
    }

    document.getElementById('current-q-num').textContent = currentExam.currentIndex + 1;
    updateGridStates();

    const progress = ((currentExam.currentIndex + 1) / currentExam.questions.length) * 100;
    document.getElementById('progress-fill').style.width = progress + '%';
}

function selectAnswer(optionIndex) {
    currentExam.answers[currentExam.currentIndex] = optionIndex;
    renderQuestion();
    updateProgress();
    updateGridStates();
}

function nextQuestion() {
    if (currentExam.currentIndex < currentExam.questions.length - 1) {
        currentExam.currentIndex++;
        renderQuestion();
    }
}

function prevQuestion() {
    if (currentExam.currentIndex > 0) {
        currentExam.currentIndex--;
        renderQuestion();
    }
}

function goToQuestion(index) {
    currentExam.currentIndex = index;
    renderQuestion();
}

function updateProgress() {
    const answered = currentExam.answers.filter(a => a !== null).length;
    const total = currentExam.questions.length;
    document.getElementById('answered-count').textContent = `${answered} / ${total}`;
    document.getElementById('remaining-count').textContent = total - answered;
}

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

    const timerEl = document.getElementById('exam-timer');
    timerEl.classList.remove('warning', 'danger');
    if (remaining < 5 * 60 * 1000) {
        timerEl.classList.add('danger');
    } else if (remaining < 15 * 60 * 1000) {
        timerEl.classList.add('warning');
    }
}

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

// Submit exam - calls PHP API which saves to MySQL and sends email for official exams
async function submitExam(timedOut) {
    clearInterval(examTimer);
    currentExam.submitted = true;

    // Show submitting modal
    showModal(`
        <div class="modal-icon info">&#9203;</div>
        <h2>Submitting Exam...</h2>
        <p>Your exam is being submitted. Please wait.</p>
        <div style="text-align:center; padding:20px;"><div class="spinner" style="width:36px;height:36px;border:4px solid #e2e8f0;border-top-color:var(--accent);border-radius:50%;animation:spin 0.8s linear infinite;margin:0 auto;"></div></div>
    `);

    // Submit to PHP API
    const result = await apiCall('api/submit-exam.php', {
        method: 'POST',
        body: JSON.stringify({
            exam_type: currentExam.type,
            answers: currentExam.answers,
            questions: currentExam.questions,
            timed_out: timedOut
        })
    });

    if (!result || !result.ok) {
        showModal(`
            <div class="modal-icon info">&#10060;</div>
            <h2>Submission Error</h2>
            <p>There was an error submitting your exam. Please try again or contact support.</p>
            <div class="modal-actions">
                <button class="btn-confirm" style="background: var(--accent);" onclick="closeModal(); returnToDashboard()">Back to Dashboard</button>
            </div>
        `);
        return;
    }

    const data = result.data;
    const percentage = data.percentage;
    const correct = data.correct_answers;
    const total = data.total_questions;
    const passed = data.passed;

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
        // Official exam: DON'T show score
        const emailSent = data.email_sent;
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

    reviewHtml += `<div class="exam-nav"><button class="btn-nav btn-next" style="width: 100%;" onclick="returnToDashboard()">Back to Dashboard</button></div>`;

    document.querySelector('.exam-sidebar').style.display = 'none';
    document.querySelector('.exam-main').style.maxWidth = '100%';
    card.innerHTML = reviewHtml;
    document.getElementById('btn-prev').style.display = 'none';
    document.getElementById('btn-next').style.display = 'none';
    document.getElementById('btn-submit').style.display = 'none';
}

function returnToDashboard() {
    currentExam = null;
    document.getElementById('exam-view').style.display = 'none';
    document.getElementById('dashboard-view').style.display = 'block';

    const sidebar = document.querySelector('.exam-sidebar');
    if (sidebar) sidebar.style.display = '';
    const main = document.querySelector('.exam-main');
    if (main) main.style.maxWidth = '';

    document.getElementById('btn-prev').style.display = '';
    document.getElementById('btn-next').style.display = '';
    document.getElementById('btn-submit').style.display = 'none';

    renderExamHistory();
}

// Fetch exam history from PHP API
async function renderExamHistory() {
    const container = document.getElementById('history-content');
    container.innerHTML = '<div class="no-history">Loading exam history...</div>';

    const result = await apiCall('api/history.php');

    if (!result || !result.ok) {
        container.innerHTML = '<div class="no-history">Failed to load exam history.</div>';
        return;
    }

    const history = result.data.history || [];

    if (history.length === 0) {
        container.innerHTML = '<div class="no-history">No exam history yet. Start an exam to see your results here.</div>';
        return;
    }

    let html = `<table class="history-table"><thead><tr>
        <th>Date</th><th>Exam Type</th><th>Questions</th><th>Score</th><th>Result</th>
    </tr></thead><tbody>`;

    for (const entry of history) {
        const date = new Date(entry.date + ' UTC').toLocaleString();
        const scoreText = entry.show_score
            ? `${entry.percentage}% (${entry.correct_answers}/${entry.total_questions})`
            : 'Hidden';
        const resultBadge = entry.show_score
            ? (entry.passed
                ? '<span class="score-badge score-pass">PASS</span>'
                : '<span class="score-badge score-fail">FAIL</span>')
            : '<span class="score-badge score-hidden">Submitted</span>';

        html += `<tr><td>${date}</td><td>${entry.name}</td><td>${entry.total_questions}</td><td>${scoreText}</td><td>${resultBadge}</td></tr>`;
    }

    html += '</tbody></table>';
    container.innerHTML = html;
}

function showModal(html) {
    document.getElementById('modal').innerHTML = html;
    document.getElementById('modal-overlay').classList.add('show');
}

function closeModal() {
    document.getElementById('modal-overlay').classList.remove('show');
}

document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-overlay')) {
        if (!currentExam?.submitted) {
            closeModal();
        }
    }
});

window.addEventListener('beforeunload', (e) => {
    if (currentExam && !currentExam.submitted) {
        e.preventDefault();
        e.returnValue = '';
    }
});
