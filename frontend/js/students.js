/**
 * Student Performance Module — Roster Table, Search/Filter/Sort & Student Detail View
 */
(function (global) {
  const { escapeHtml, statusBadge, renderLoading, renderError, formatDateTime } =
    global.ClassPulseAPI;
  let studentTopicChart = null;

  const state = {
    search: "",
    status: "all",
    sortBy: "id",
    sortOrder: "asc"
  };

  function destroyCharts() {
    if (studentTopicChart) {
      studentTopicChart.destroy();
      studentTopicChart = null;
    }
  }

  async function renderStudents(container, currentClass, options = {}) {
    destroyCharts();
    if (options.studentId) {
      return renderStudentDetail(container, currentClass, options.studentId);
    }

    container.innerHTML = renderLoading("Loading Grade 8A student performance records...");
    await loadAndRenderTable(container, currentClass);
  }

  async function loadAndRenderTable(container, currentClass) {
    try {
      const data = await global.ClassPulseAPI.getStudents({
        class: currentClass,
        search: state.search,
        status: state.status,
        sortBy: state.sortBy,
        sortOrder: state.sortOrder
      });

      container.innerHTML = `
        <div class="demo-strip">
          <div>
            <strong>Student Roster (${escapeHtml(data.className)}):</strong>
            Showing <strong>${data.filteredCount}</strong> of ${data.totalCount} students. Click any student row to inspect topic strengths and question-level answers.
          </div>
          <span class="badge badge-neutral">${escapeHtml(data.datasetLabel)}</span>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Student Performance Directory</h3>
              <p class="card-subtitle">All averages and topic tags are calculated directly from submitted worksheet responses</p>
            </div>
          </div>
          <div class="card-body" style="padding-bottom:8px;">
            <div class="toolbar">
              <div class="toolbar-group">
                <input
                  type="search"
                  id="studentSearchInput"
                  class="input-control"
                  style="width:240px;"
                  placeholder="Search by name or ID..."
                  value="${escapeHtml(state.search)}"
                />
                <select id="studentStatusFilter" class="select-control">
                  <option value="all" ${state.status === "all" ? "selected" : ""}>All Statuses</option>
                  <option value="good" ${state.status === "good" ? "selected" : ""}>On Track (≥75%)</option>
                  <option value="attention" ${state.status === "attention" ? "selected" : ""}>Needs Review (60–74%)</option>
                  <option value="critical" ${state.status === "critical" ? "selected" : ""}>At Risk (&lt;60%)</option>
                </select>
              </div>
              <div class="toolbar-group">
                <label for="studentSortBy" style="font-size:12px;color:#64748b;">Sort by:</label>
                <select id="studentSortBy" class="select-control">
                  <option value="id" ${state.sortBy === "id" ? "selected" : ""}>Student ID</option>
                  <option value="marks" ${state.sortBy === "marks" ? "selected" : ""}>Average Marks</option>
                  <option value="accuracy" ${state.sortBy === "accuracy" ? "selected" : ""}>Overall Accuracy</option>
                  <option value="name" ${state.sortBy === "name" ? "selected" : ""}>Student Name</option>
                </select>
                <button class="btn btn-secondary btn-sm" id="studentSortOrderBtn" title="Toggle ascending/descending">
                  ${state.sortOrder === "asc" ? "↑ Asc" : "↓ Desc"}
                </button>
              </div>
            </div>
          </div>

          ${
            data.students.length === 0
              ? `<div class="empty-state">No students match the current search or filter criteria.</div>`
              : `
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Student Name</th>
                    <th>Average Marks</th>
                    <th>Overall Accuracy</th>
                    <th>Strongest Topic</th>
                    <th>Weakest Topic</th>
                    <th>Performance Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${data.students
                    .map(
                      (s) => `
                    <tr class="clickable-row" data-student-id="${escapeHtml(s.id)}">
                      <td class="mono" style="color:#94a3b8;"><strong>${escapeHtml(s.id)}</strong></td>
                      <td>
                        <div style="font-weight:600;color:#f1f5f9;">${escapeHtml(s.name)}</div>
                        <div style="font-size:11.5px;color:#64748b;">${s.completedWorksheets}/${s.totalWorksheets} worksheets</div>
                      </td>
                      <td class="tabular"><strong>${s.averageMarks}%</strong> <span style="color:#94a3b8;font-size:11.5px;">(${s.marksAwarded}/${s.maxMarks})</span></td>
                      <td class="tabular"><strong>${s.overallAccuracy}%</strong></td>
                      <td><span class="badge badge-good">${escapeHtml(s.strongestTopic)} (${s.strongestTopicAccuracy}%)</span></td>
                      <td><span class="badge ${s.weakestTopicAccuracy < 60 ? "badge-critical" : "badge-attention"}">${escapeHtml(s.weakestTopic)} (${s.weakestTopicAccuracy}%)</span></td>
                      <td>${statusBadge(s.status, s.statusLabel)}</td>
                    </tr>
                  `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          `
          }
        </div>
      `;

      // Bind search/filter/sort
      const searchInput = document.getElementById("studentSearchInput");
      let debounceTimer = null;
      if (searchInput) {
        searchInput.addEventListener("input", (e) => {
          state.search = e.target.value;
          clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => {
            loadAndRenderTable(container, currentClass).then(() => {
              const el = document.getElementById("studentSearchInput");
              if (el) {
                el.focus();
                el.setSelectionRange(el.value.length, el.value.length);
              }
            });
          }, 220);
        });
      }

      const statusSel = document.getElementById("studentStatusFilter");
      if (statusSel) {
        statusSel.addEventListener("change", (e) => {
          state.status = e.target.value;
          loadAndRenderTable(container, currentClass);
        });
      }

      const sortSel = document.getElementById("studentSortBy");
      if (sortSel) {
        sortSel.addEventListener("change", (e) => {
          state.sortBy = e.target.value;
          loadAndRenderTable(container, currentClass);
        });
      }

      const sortOrderBtn = document.getElementById("studentSortOrderBtn");
      if (sortOrderBtn) {
        sortOrderBtn.addEventListener("click", () => {
          state.sortOrder = state.sortOrder === "asc" ? "desc" : "asc";
          loadAndRenderTable(container, currentClass);
        });
      }

      container.querySelectorAll("[data-student-id]").forEach((row) => {
        row.addEventListener("click", () => {
          const sid = row.getAttribute("data-student-id");
          renderStudentDetail(container, currentClass, sid);
        });
      });
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  async function renderStudentDetail(container, currentClass, studentId) {
    container.innerHTML = renderLoading(`Loading ${studentId} learning record...`);
    destroyCharts();

    try {
      const data = await global.ClassPulseAPI.getStudentDetail(studentId, currentClass);
      const s = data.student;

      container.innerHTML = `
        <div class="detail-header-bar">
          <button class="back-link" id="backToStudentsBtn">← Back to Students Directory</button>
          <span class="badge badge-indigo">${escapeHtml(data.datasetLabel)} · ${escapeHtml(s.id)}</span>
        </div>

        <!-- Student Summary KPIs -->
        <section class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Student</span></div>
            <div class="kpi-value" style="font-size:18px;">${escapeHtml(s.name)}</div>
            <div class="kpi-meta">${escapeHtml(s.class)} · Roll #${s.rollNumber}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Average Marks</span></div>
            <div class="kpi-value">${s.averageMarks}%</div>
            <div class="kpi-meta">${s.marksAwarded} / ${s.maxMarks} total marks</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Overall Accuracy</span></div>
            <div class="kpi-value">${s.overallAccuracy}%</div>
            <div class="kpi-meta">${s.correctCount}/${s.totalAttempts} questions correct (Class avg: ${data.classAverageAccuracy}%)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Strongest Topic</span></div>
            <div class="kpi-value" style="font-size:18px;color:#4ade80;">${escapeHtml(s.strongestTopic)}</div>
            <div class="kpi-meta">${s.strongestTopicAccuracy}% accuracy</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Weakest Topic</span></div>
            <div class="kpi-value" style="font-size:18px;color:${s.weakestTopicAccuracy < 60 ? "#f87171" : "#fbbf24"};">${escapeHtml(s.weakestTopic)}</div>
            <div class="kpi-meta">${s.weakestTopicAccuracy}% accuracy · ${statusBadge(s.status, s.statusLabel)}</div>
          </div>
        </section>

        <!-- Topic Breakdown & Worksheet Completion -->
        <section class="charts-grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Topic-Wise Strengths &amp; Weaknesses</h3>
                <p class="card-subtitle">Accuracy percentage across all 5 curriculum topics</p>
              </div>
            </div>
            <div class="card-body">
              <div class="chart-container" style="height:240px;"><canvas id="studentTopicChart"></canvas></div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Worksheet Completion</h3>
                <p class="card-subtitle">${s.completedWorksheets} of ${s.totalWorksheets} worksheets submitted</p>
              </div>
            </div>
            <div class="card-body">
              <div style="display:flex;flex-direction:column;gap:12px;">
                ${data.worksheetHistory
                  .map(
                    (ws) => `
                  <div style="padding:12px 14px;background:#0b1120;border:1px solid #334155;border-radius:8px;display:flex;justify-content:space-between;align-items:center;gap:12px;cursor:pointer;" data-open-ws="${escapeHtml(ws.worksheetId)}">
                    <div>
                      <div style="font-weight:600;color:#f1f5f9;">${escapeHtml(ws.worksheetId)}: ${escapeHtml(ws.title)}</div>
                      <div style="font-size:12px;color:#94a3b8;">Due: ${escapeHtml(ws.submissionDate)} ${ws.submittedAt ? `· Submitted ${escapeHtml(formatDateTime(ws.submittedAt))}` : ""}</div>
                    </div>
                    <div style="text-align:right;">
                      ${
                        ws.status === "Completed"
                          ? `<div class="tabular" style="font-weight:700;color:#f1f5f9;">${ws.marksObtained}/${ws.maxMarks} (${ws.percentage}%)</div>
                             <span class="badge ${ws.accuracy >= 75 ? "badge-good" : ws.accuracy >= 60 ? "badge-attention" : "badge-critical"}">${ws.accuracy}% acc</span>`
                          : `<span class="badge badge-neutral">Not Submitted</span>`
                      }
                    </div>
                  </div>
                `
                  )
                  .join("")}
              </div>
            </div>
          </div>
        </section>

        <!-- Question-Level Answers -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Question-Level Response Log (${data.responses.length} Records)</h3>
              <p class="card-subtitle">Click any question row to compare against class-wide responses</p>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Worksheet</th>
                  <th>Topic</th>
                  <th>Question</th>
                  <th>Submitted Answer</th>
                  <th>Correct Answer</th>
                  <th>Marks</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${data.responses
                  .map(
                    (r) => `
                  <tr class="clickable-row" data-trace-q="${escapeHtml(r.questionId)}">
                    <td><span class="badge badge-neutral">${escapeHtml(r.worksheetId)}</span></td>
                    <td><strong>${escapeHtml(r.topic)}</strong></td>
                    <td style="max-width:300px;">
                      <div class="mono" style="font-weight:600;font-size:12px;color:#818cf8;">${escapeHtml(r.questionId)}</div>
                      <div style="font-size:12.5px;color:#cbd5e1;">${escapeHtml(r.questionText)}</div>
                    </td>
                    <td><span class="answer-chip ${r.isCorrect ? "correct" : "incorrect"}">${escapeHtml(r.submittedAnswer)}</span></td>
                    <td><span class="answer-chip expected">${escapeHtml(r.correctAnswer)}</span></td>
                    <td class="tabular"><strong>${r.marksAwarded}</strong> / ${r.maxMarks}</td>
                    <td>${r.isCorrect ? '<span class="badge badge-good">Correct</span>' : '<span class="badge badge-critical">Incorrect</span>'}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById("backToStudentsBtn").addEventListener("click", () => {
        renderStudents(container, currentClass);
      });

      container.querySelectorAll("[data-open-ws]").forEach((el) => {
        el.addEventListener("click", () => {
          const wsId = el.getAttribute("data-open-ws");
          global.ClassPulseApp.navigate("worksheets", { worksheetId: wsId });
        });
      });

      container.querySelectorAll("[data-trace-q]").forEach((row) => {
        row.addEventListener("click", () => {
          const qId = row.getAttribute("data-trace-q");
          global.ClassPulseApp.openQuestionTraceabilityDrawer(
            qId,
            `Student (${s.name}) → Question (${qId}) → Class Responses`
          );
        });
      });

      renderStudentTopicChart(s.topicBreakdown);
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  function renderStudentTopicChart(topicBreakdown) {
    const ctx = document.getElementById("studentTopicChart");
    if (!ctx || typeof Chart === "undefined") return;

    studentTopicChart = new Chart(ctx, {
      type: "bar",
      data: {
        labels: topicBreakdown.map((t) => t.topic),
        datasets: [
          {
            label: "Student Accuracy (%)",
            data: topicBreakdown.map((t) => t.accuracy),
            backgroundColor: topicBreakdown.map((t) =>
              t.accuracy >= 75 ? "#4ade80" : t.accuracy >= 60 ? "#fbbf24" : "#f87171"
            ),
            borderRadius: 6,
            barThickness: 28
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { min: 0, max: 100, ticks: { color: "#64748b", callback: (v) => `${v}%` }, grid: { color: "#1e293b" }, border: { display: false } },
          x: { ticks: { color: "#94a3b8" }, grid: { display: false }, border: { display: false } }
        }
      }
    });
  }

  global.ClassPulseStudents = {
    render: renderStudents,
    destroyCharts
  };
})(window);
