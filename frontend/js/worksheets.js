/**
 * Worksheets Inspection Module — Worksheet Cards, Original Questions & Student Submissions
 */
(function (global) {
  const { escapeHtml, statusBadge, renderLoading, renderError, formatDateTime } =
    global.ClassPulseAPI;

  async function renderWorksheets(container, currentClass, options = {}) {
    if (options.worksheetId) {
      return renderWorksheetDetail(container, currentClass, options.worksheetId);
    }

    container.innerHTML = renderLoading("Loading worksheet records...");
    try {
      const data = await global.ClassPulseAPI.getWorksheets(currentClass);

      container.innerHTML = `
        <div class="demo-strip">
          <div>
            <strong>Worksheet Records (${escapeHtml(data.className)}):</strong>
            Inspect original worksheet questions, official answer keys, question-wise accuracy, and individual student submissions.
          </div>
          <span class="badge badge-neutral">${escapeHtml(data.datasetLabel)}</span>
        </div>

        <section class="worksheet-grid">
          ${data.worksheets
            .map(
              (w) => `
            <div class="worksheet-card" data-ws-id="${escapeHtml(w.id)}">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <span class="badge badge-indigo">${escapeHtml(w.id)} · ${escapeHtml(w.subject)}</span>
                  <span style="font-size:12px;color:#94a3b8;">${escapeHtml(w.submissionDate)}</span>
                </div>
                <h3 style="margin:0 0 8px;font-size:16px;font-weight:700;color:#f1f5f9;">${escapeHtml(w.title)}</h3>
                <div class="tag-row" style="margin-bottom:12px;">
                  ${w.topics.map((t) => `<span class="topic-tag">${escapeHtml(t)}</span>`).join("")}
                </div>
              </div>

              <div style="border-top:1px solid #1e293b;padding-top:12px;">
                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;">
                  <div>
                    <div style="font-size:11px;color:#94a3b8;">Questions</div>
                    <div class="tabular" style="font-weight:700;color:#f1f5f9;">${w.questionCount}</div>
                  </div>
                  <div>
                    <div style="font-size:11px;color:#94a3b8;">Submissions</div>
                    <div class="tabular" style="font-weight:700;color:#f1f5f9;">${w.submissionCount}/${w.totalStudents}</div>
                  </div>
                  <div>
                    <div style="font-size:11px;color:#94a3b8;">Avg Marks</div>
                    <div class="tabular" style="font-weight:700;color:#f1f5f9;">${w.averageMarks}/${w.maxMarks} (${w.averageMarksPct}%)</div>
                  </div>
                </div>
                <button class="btn btn-secondary btn-sm" style="width:100%;">Inspect Worksheet &amp; Submissions →</button>
              </div>
            </div>
          `
            )
            .join("")}
        </section>
      `;

      container.querySelectorAll("[data-ws-id]").forEach((card) => {
        card.addEventListener("click", () => {
          const wsId = card.getAttribute("data-ws-id");
          renderWorksheetDetail(container, currentClass, wsId);
        });
      });
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  async function renderWorksheetDetail(container, currentClass, worksheetId) {
    container.innerHTML = renderLoading(`Loading ${worksheetId} questions and submissions...`);
    try {
      const data = await global.ClassPulseAPI.getWorksheetDetail(worksheetId, currentClass);
      const w = data.worksheet;

      container.innerHTML = `
        <div class="detail-header-bar">
          <button class="back-link" id="backToWorksheetsBtn">← Back to All Worksheets</button>
          <span class="badge badge-indigo">Source Worksheet Record · ${escapeHtml(w.id)}</span>
        </div>

        <section class="kpi-grid">
          <div class="kpi-card" style="grid-column: span 2;">
            <div class="kpi-top"><span class="kpi-label">${escapeHtml(w.id)} · ${escapeHtml(w.subject)}</span></div>
            <div class="kpi-value" style="font-size:18px;">${escapeHtml(w.title)}</div>
            <div class="kpi-meta">Topics: ${w.topics.map(escapeHtml).join(", ")} · Submission Date: ${escapeHtml(w.submissionDate)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Submissions</span></div>
            <div class="kpi-value">${w.submissionCount}<span style="font-size:15px;color:#64748b;">/${w.totalStudents}</span></div>
            <div class="kpi-meta">${w.completionRate}% completion</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Average Marks</span></div>
            <div class="kpi-value">${w.averageMarks}<span style="font-size:15px;color:#64748b;">/${w.maxMarks}</span></div>
            <div class="kpi-meta">${w.averageMarksPct}% average score</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Worksheet Accuracy</span></div>
            <div class="kpi-value">${w.accuracy}%</div>
            <div class="kpi-meta">${w.questionCount} questions evaluated</div>
          </div>
        </section>

        <!-- Original Questions & Answer Key -->
        <div class="card" style="margin-bottom:20px;">
          <div class="card-header">
            <div>
              <h3 class="card-title">Original Questions &amp; Question-Wise Accuracy</h3>
              <p class="card-subtitle">Click "View Responses" on any question to inspect all submitted student answers</p>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Topic</th>
                  <th>Original Question Text</th>
                  <th>Correct Answer</th>
                  <th>Accuracy</th>
                  <th>Attempts</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                ${data.questions
                  .map(
                    (q) => `
                  <tr class="clickable-row" data-trace-q="${escapeHtml(q.id)}">
                    <td><strong>${escapeHtml(q.id)}</strong></td>
                    <td><span class="topic-tag">${escapeHtml(q.topic)}</span></td>
                    <td style="max-width:360px;">
                      <div style="font-weight:600;color:#f1f5f9;">${escapeHtml(q.text)}</div>
                      <div style="font-size:11.5px;color:#94a3b8;">Subtopic: ${escapeHtml(q.subtopic)} · ${q.maxMarks} marks</div>
                    </td>
                    <td><span class="answer-chip expected">${escapeHtml(q.correctAnswer)}</span></td>
                    <td class="tabular">
                      ${statusBadge(q.status, `${q.accuracy}%`)}
                    </td>
                    <td class="tabular">${q.correctCount}/${q.totalAttempts} correct</td>
                    <td>
                      <button class="btn btn-primary btn-sm" data-trace-q="${escapeHtml(q.id)}">View Responses</button>
                    </td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Individual Student Submissions -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Individual Student Submissions (${data.submissions.length})</h3>
              <p class="card-subtitle">Sorted lowest score first — click any submission to inspect question-by-question answers</p>
            </div>
            ${
              data.missingStudents.length > 0
                ? `<span class="badge badge-attention">${data.missingStudents.length} Missing: ${data.missingStudents
                    .map((m) => escapeHtml(m.name))
                    .join(", ")}</span>`
                : `<span class="badge badge-good">100% Submitted</span>`
            }
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Student Name</th>
                  <th>Marks Obtained</th>
                  <th>Accuracy</th>
                  <th>Submitted Timestamp</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${data.submissions
                  .map(
                    (sub, idx) => `
                  <tr class="clickable-row" data-inspect-sub="${idx}">
                    <td class="mono" style="color:#94a3b8;"><strong>${escapeHtml(sub.studentId)}</strong></td>
                    <td><strong>${escapeHtml(sub.studentName)}</strong></td>
                    <td class="tabular"><strong>${sub.marksObtained}/${sub.maxMarks}</strong> (${sub.percentage}%)</td>
                    <td class="tabular">${statusBadge(
                      sub.accuracy >= 75 ? "good" : sub.accuracy >= 60 ? "attention" : "critical",
                      `${sub.accuracy}% (${sub.correctCount}/${sub.questionCount})`
                    )}</td>
                    <td style="font-size:12px;color:#94a3b8;">${escapeHtml(formatDateTime(sub.submittedAt))}</td>
                    <td><button class="btn btn-secondary btn-sm">Inspect Submission →</button></td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById("backToWorksheetsBtn").addEventListener("click", () => {
        renderWorksheets(container, currentClass);
      });

      container.querySelectorAll("[data-trace-q]").forEach((el) => {
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          const qId = el.getAttribute("data-trace-q");
          global.ClassPulseApp.openQuestionTraceabilityDrawer(
            qId,
            `Worksheet (${w.id}) → Question (${qId}) → Student Responses`
          );
        });
      });

      container.querySelectorAll("[data-inspect-sub]").forEach((row) => {
        row.addEventListener("click", () => {
          const idx = Number(row.getAttribute("data-inspect-sub"));
          const submission = data.submissions[idx];
          if (submission) {
            global.ClassPulseApp.openSubmissionInspectorDrawer(w, submission);
          }
        });
      });
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  global.ClassPulseWorksheets = {
    render: renderWorksheets
  };
})(window);
