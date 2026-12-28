/**
 * ClassPulse Main Application Controller
 * Handles Navigation, Global Search, Notifications, Traceability Drawer, AI Recommendations & Settings
 */
(function (global) {
  const { escapeHtml, statusBadge, renderLoading, renderError, formatDateTime } =
    global.ClassPulseAPI;

  const appState = {
    currentPage: "overview",
    currentClass: "Grade 8A",
    pageOptions: {},
    notifications: [],
    searchIndexCache: null
  };

  const PAGE_META = {
    overview: {
      title: "Overview",
      breadcrumb: "Grade 8A · Mathematics · Live Computed Summary"
    },
    insights: {
      title: "Class Insights",
      breadcrumb: "Topic-Level Performance & Gap Identification"
    },
    students: {
      title: "Students",
      breadcrumb: "Individual Student Mastery & Response Records"
    },
    worksheets: {
      title: "Worksheets",
      breadcrumb: "Source Worksheets, Answer Keys & Submissions"
    },
    ai: {
      title: "AI Recommendations",
      breadcrumb: "Grounded Teaching Actions from Calculated Metrics"
    },
    settings: {
      title: "Settings",
      breadcrumb: "Dataset Source, API Endpoint & Threshold Configuration"
    }
  };

  function navigate(page, options = {}) {
    appState.currentPage = page;
    appState.pageOptions = options;

    // Update sidebar active state
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-nav") === page);
    });

    // Update topbar header
    const meta = PAGE_META[page] || PAGE_META.overview;
    document.getElementById("pageTitle").textContent = meta.title;
    document.getElementById("pageBreadcrumb").textContent = options.topic
      ? `${meta.breadcrumb} → ${options.topic}`
      : options.studentId
      ? `${meta.breadcrumb} → ${options.studentId}`
      : options.worksheetId
      ? `${meta.breadcrumb} → ${options.worksheetId}`
      : meta.breadcrumb;

    // Close mobile sidebar if open
    document.getElementById("sidebar").classList.remove("open");

    renderCurrentPage();
  }

  function renderCurrentPage() {
    const container = document.getElementById("mainContent");
    const cls = appState.currentClass;
    const opts = appState.pageOptions || {};

    if (global.ClassPulseDashboard) global.ClassPulseDashboard.destroyCharts();
    if (global.ClassPulseInsights) global.ClassPulseInsights.destroyCharts();
    if (global.ClassPulseStudents) global.ClassPulseStudents.destroyCharts();

    switch (appState.currentPage) {
      case "overview":
        global.ClassPulseDashboard.render(container, cls);
        break;
      case "insights":
        global.ClassPulseInsights.render(container, cls, opts);
        break;
      case "students":
        global.ClassPulseStudents.render(container, cls, opts);
        break;
      case "worksheets":
        global.ClassPulseWorksheets.render(container, cls, opts);
        break;
      case "ai":
        renderAiRecommendationsPage(container, cls);
        break;
      case "settings":
        renderSettingsPage(container);
        break;
      default:
        global.ClassPulseDashboard.render(container, cls);
    }
  }

  function refreshCurrentView() {
    renderCurrentPage();
  }

  /* ========================================================================
     DATA TRACEABILITY DRAWER: Question -> Student Responses -> Worksheet
     ======================================================================== */
  function showDrawer() {
    document.getElementById("traceDrawerBackdrop").classList.remove("hidden");
    document.getElementById("traceDrawer").classList.remove("hidden");
  }

  function closeDrawer() {
    document.getElementById("traceDrawerBackdrop").classList.add("hidden");
    document.getElementById("traceDrawer").classList.add("hidden");
  }

  async function openQuestionTraceabilityDrawer(
    questionId,
    traceChain = "Dashboard → Topic → Question → Student Responses"
  ) {
    const body = document.getElementById("drawerBody");
    document.getElementById("drawerTraceChain").textContent = traceChain;
    document.getElementById("drawerTitle").textContent = `Question ${questionId} — Source Response Trace`;
    body.innerHTML = renderLoading("Tracing question records and student responses...");
    showDrawer();

    try {
      const data = await global.ClassPulseAPI.getQuestionResponses(questionId, appState.currentClass);
      const q = data.question;
      const sum = data.summary;

      let activeFilter = "all";

      function renderDrawerContent() {
        const filtered = data.responses.filter((r) => {
          if (activeFilter === "incorrect") return !r.isCorrect;
          if (activeFilter === "correct") return r.isCorrect;
          return true;
        });

        body.innerHTML = `
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:16px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
              <div style="display:flex;gap:6px;align-items:center;">
                <span class="badge badge-indigo">${escapeHtml(q.topic)}</span>
                <span class="badge badge-neutral">${escapeHtml(q.subtopic)}</span>
                <span class="badge badge-neutral">${escapeHtml(q.difficulty)}</span>
              </div>
              <button class="btn btn-secondary btn-sm" id="drawerOpenWorksheetBtn">
                Original Worksheet (${escapeHtml(q.worksheetId)}) →
              </button>
            </div>
            <div style="font-size:15px;font-weight:600;color:#0f172a;margin-bottom:10px;">
              ${escapeHtml(q.text)}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:16px;font-size:12.5px;color:#475569;">
              <div>Correct Answer: <span class="answer-chip expected">${escapeHtml(q.correctAnswer)}</span></div>
              <div>Max Marks: <strong>${q.maxMarks}</strong></div>
              <div>Source: <strong>${escapeHtml(q.worksheetTitle)}</strong> (${escapeHtml(q.submissionDate)})</div>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px;">
            <div style="padding:10px 12px;border:1px solid #e2e8f0;border-radius:8px;">
              <div style="font-size:11px;color:#64748b;">Total Attempts</div>
              <div class="tabular" style="font-size:18px;font-weight:700;">${sum.totalAttempts}</div>
            </div>
            <div style="padding:10px 12px;border:1px solid #a7f3d0;background:#ecfdf5;border-radius:8px;">
              <div style="font-size:11px;color:#059669;">Correct</div>
              <div class="tabular" style="font-size:18px;font-weight:700;color:#059669;">${sum.correctResponses}</div>
            </div>
            <div style="padding:10px 12px;border:1px solid #fecaca;background:#fef2f2;border-radius:8px;">
              <div style="font-size:11px;color:#dc2626;">Incorrect</div>
              <div class="tabular" style="font-size:18px;font-weight:700;color:#dc2626;">${sum.incorrectResponses}</div>
            </div>
            <div style="padding:10px 12px;border:1px solid #e2e8f0;border-radius:8px;">
              <div style="font-size:11px;color:#64748b;">Accuracy</div>
              <div class="tabular" style="font-size:18px;font-weight:700;">${sum.accuracy}%</div>
            </div>
          </div>

          ${
            sum.commonWrongAnswers && sum.commonWrongAnswers.length > 0
              ? `
            <div style="margin-bottom:16px;font-size:12.5px;color:#475569;">
              <strong>Most Frequent Wrong Answers:</strong>
              ${sum.commonWrongAnswers
                .map(
                  (w) =>
                    `<span class="answer-chip incorrect" style="margin-left:6px;">${escapeHtml(w.answer)} (${w.count})</span>`
                )
                .join("")}
            </div>
          `
              : ""
          }

          <div class="toolbar" style="margin-bottom:10px;">
            <div style="font-weight:700;font-size:13.5px;color:#0f172a;">Student Responses (${filtered.length})</div>
            <div class="toolbar-group">
              <button class="btn btn-sm ${activeFilter === "all" ? "btn-primary" : "btn-secondary"}" data-resp-filter="all">All (${data.responses.length})</button>
              <button class="btn btn-sm ${activeFilter === "incorrect" ? "btn-primary" : "btn-secondary"}" data-resp-filter="incorrect">Incorrect (${sum.incorrectResponses})</button>
              <button class="btn btn-sm ${activeFilter === "correct" ? "btn-primary" : "btn-secondary"}" data-resp-filter="correct">Correct (${sum.correctResponses})</button>
            </div>
          </div>

          <div class="card">
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student Name</th>
                    <th>Submitted Answer</th>
                    <th>Correct Answer</th>
                    <th>Marks Awarded</th>
                    <th>Submission Date</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map(
                      (r) => `
                    <tr class="clickable-row" data-drawer-student="${escapeHtml(r.studentId)}">
                      <td>
                        <div style="font-weight:600;color:#0f172a;">${escapeHtml(r.studentName)}</div>
                        <div style="font-size:11px;color:#64748b;">${escapeHtml(r.studentId)}</div>
                      </td>
                      <td><span class="answer-chip ${r.isCorrect ? "correct" : "incorrect"}">${escapeHtml(r.submittedAnswer)}</span></td>
                      <td><span class="answer-chip expected">${escapeHtml(r.correctAnswer)}</span></td>
                      <td class="tabular"><strong>${r.marksAwarded}</strong> / ${r.maxMarks}</td>
                      <td style="font-size:12px;color:#64748b;">${escapeHtml(formatDateTime(r.submittedAt))}</td>
                    </tr>
                  `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        `;

        document.getElementById("drawerOpenWorksheetBtn").addEventListener("click", () => {
          closeDrawer();
          navigate("worksheets", { worksheetId: q.worksheetId });
        });

        body.querySelectorAll("[data-resp-filter]").forEach((btn) => {
          btn.addEventListener("click", () => {
            activeFilter = btn.getAttribute("data-resp-filter");
            renderDrawerContent();
          });
        });

        body.querySelectorAll("[data-drawer-student]").forEach((row) => {
          row.addEventListener("click", () => {
            const sid = row.getAttribute("data-drawer-student");
            closeDrawer();
            navigate("students", { studentId: sid });
          });
        });
      }

      renderDrawerContent();
    } catch (err) {
      body.innerHTML = renderError(err.message);
    }
  }

  function openSubmissionInspectorDrawer(worksheet, submission) {
    const body = document.getElementById("drawerBody");
    document.getElementById("drawerTraceChain").textContent =
      `Worksheets → ${worksheet.id} → ${submission.studentName} Submission`;
    document.getElementById("drawerTitle").textContent = `${submission.studentName} — ${worksheet.title}`;

    body.innerHTML = `
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div>
          <div style="font-weight:700;color:#0f172a;">${escapeHtml(submission.studentName)} (${escapeHtml(submission.studentId)})</div>
          <div style="font-size:12px;color:#64748b;">Submitted: ${escapeHtml(formatDateTime(submission.submittedAt))}</div>
        </div>
        <div style="text-align:right;">
          <div class="tabular" style="font-size:18px;font-weight:700;">${submission.marksObtained} / ${submission.maxMarks} (${submission.percentage}%)</div>
          <button class="btn btn-secondary btn-sm" id="drawerGoStudentBtn" style="margin-top:4px;">Open Full Student Profile →</button>
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Question</th>
                <th>Submitted Answer</th>
                <th>Correct Answer</th>
                <th>Marks</th>
              </tr>
            </thead>
            <tbody>
              ${submission.answers
                .map(
                  (a) => `
                <tr>
                  <td style="max-width:280px;">
                    <div style="font-weight:600;font-size:12px;color:#4f46e5;">${escapeHtml(a.questionId)} · ${escapeHtml(a.topic)}</div>
                    <div style="font-size:12.5px;color:#334155;">${escapeHtml(a.questionText)}</div>
                  </td>
                  <td><span class="answer-chip ${a.isCorrect ? "correct" : "incorrect"}">${escapeHtml(a.submittedAnswer)}</span></td>
                  <td><span class="answer-chip expected">${escapeHtml(a.correctAnswer)}</span></td>
                  <td class="tabular"><strong>${a.marksAwarded}</strong> / ${a.maxMarks}</td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    showDrawer();
    document.getElementById("drawerGoStudentBtn").addEventListener("click", () => {
      closeDrawer();
      navigate("students", { studentId: submission.studentId });
    });
  }

  /* ========================================================================
     AI RECOMMENDATIONS PAGE
     ======================================================================== */
  async function renderAiRecommendationsPage(container, currentClass) {
    container.innerHTML = renderLoading("Generating teaching recommendations from calculated metrics...");

    try {
      const data = await global.ClassPulseAPI.getAiRecommendations(currentClass);
      const isGemini = data.mode === "gemini";

      container.innerHTML = `
        <div class="ai-banner">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
              <span class="badge ${isGemini ? "badge-good" : "badge-indigo"}">
                ${isGemini ? `Google Gemini AI (${escapeHtml(data.model)})` : "Deterministic Rule-Based Engine (API Key Not Set)"}
              </span>
              <span class="badge badge-neutral">${escapeHtml(data.datasetLabel)}</span>
            </div>
            <h2 style="margin:0 0 4px;font-size:17px;font-weight:700;color:#0f172a;">
              Actionable Teaching Recommendations for ${escapeHtml(data.className)}
            </h2>
            <p style="margin:0;font-size:12.5px;color:#475569;">
              Every recommendation strictly explains calculated dataset metrics. No statistics are invented or extrapolated.
            </p>
          </div>
          <button class="btn btn-secondary" id="refreshAiBtn">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
            Refresh Analysis
          </button>
        </div>

        <section class="ai-rec-list">
          ${data.recommendations
            .map((rec) => {
              const st = rec.supportingStats;
              const diffSign = st.diffFromClassAvg >= 0 ? "+" : "";
              return `
                <article class="ai-rec-card ${rec.priority === "High" ? "high-priority" : ""}">
                  <div class="ai-rec-head">
                    <div>
                      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                        <span class="badge ${
                          rec.priority === "High"
                            ? "badge-critical"
                            : rec.priority === "Medium"
                            ? "badge-attention"
                            : "badge-good"
                        }">${escapeHtml(rec.priority)} Priority</span>
                        <span style="font-size:12px;color:#64748b;">Identified Learning Gap</span>
                      </div>
                      <h3 style="margin:0;font-size:16px;font-weight:700;color:#0f172a;">
                        ${escapeHtml(rec.learningGap)}
                      </h3>
                    </div>

                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button class="btn btn-secondary btn-sm" data-ai-topic="${escapeHtml(rec.topic)}">
                        Inspect Topic
                      </button>
                      ${
                        st.hardestQuestionId
                          ? `<button class="btn btn-primary btn-sm" data-ai-question="${escapeHtml(st.hardestQuestionId)}" data-ai-topic-name="${escapeHtml(rec.topic)}">
                              Trace ${escapeHtml(st.hardestQuestionId)} Responses →
                            </button>`
                          : ""
                      }
                    </div>
                  </div>

                  <p style="margin:0 0 12px;font-size:13.5px;color:#334155;line-height:1.55;">
                    ${escapeHtml(rec.explanation)}
                  </p>

                  <!-- Supporting Statistics Strip -->
                  <div style="display:flex;flex-wrap:wrap;gap:18px;padding:10px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:12px;">
                    <div><span style="color:#64748b;">Topic Accuracy:</span> <strong class="tabular">${st.topicAccuracy}%</strong></div>
                    <div><span style="color:#64748b;">vs Class Avg (${st.classAverageAccuracy}%):</span> <strong class="tabular">${diffSign}${st.diffFromClassAvg}%</strong></div>
                    <div><span style="color:#64748b;">Students Struggling:</span> <strong class="tabular">${st.studentsStruggling}</strong></div>
                    <div><span style="color:#64748b;">Responses:</span> <strong class="tabular">${st.correctResponses}/${st.totalAttempts} correct</strong></div>
                    ${
                      st.hardestQuestionId
                        ? `<div><span style="color:#64748b;">Hardest Question:</span> <strong class="tabular">${escapeHtml(st.hardestQuestionId)} (${st.hardestQuestionAccuracy}%)</strong></div>`
                        : ""
                    }
                  </div>

                  <div class="ai-rec-grid">
                    <div class="ai-action-box">
                      <div class="ai-action-label">Suggested Teaching Action</div>
                      <div style="font-size:13px;color:#0f172a;">${escapeHtml(rec.suggestedAction)}</div>
                    </div>
                    <div class="ai-action-box">
                      <div class="ai-action-label">Recommended Practice Activity</div>
                      <div style="font-size:13px;color:#0f172a;">${escapeHtml(rec.recommendedActivity)}</div>
                    </div>
                  </div>
                </article>
              `;
            })
            .join("")}
        </section>
      `;

      document.getElementById("refreshAiBtn").addEventListener("click", () => {
        renderAiRecommendationsPage(container, currentClass);
      });

      container.querySelectorAll("[data-ai-topic]").forEach((btn) => {
        btn.addEventListener("click", () => {
          navigate("insights", { topic: btn.getAttribute("data-ai-topic") });
        });
      });

      container.querySelectorAll("[data-ai-question]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const qId = btn.getAttribute("data-ai-question");
          const topicName = btn.getAttribute("data-ai-topic-name");
          openQuestionTraceabilityDrawer(
            qId,
            `AI Recommendations → ${topicName} → ${qId} → Student Responses`
          );
        });
      });
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  /* ========================================================================
     SETTINGS PAGE
     ======================================================================== */
  async function renderSettingsPage(container) {
    container.innerHTML = renderLoading("Checking backend API & dataset health...");
    let health = null;
    let healthError = null;
    try {
      health = await global.ClassPulseAPI.getHealth();
    } catch (err) {
      healthError = err.message;
    }

    container.innerHTML = `
      <section class="charts-grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Data Source &amp; Architecture</h3>
              <p class="card-subtitle">Fictional dataset configuration &amp; future database readiness</p>
            </div>
            <span class="badge badge-indigo">Demo Dataset</span>
          </div>
          <div class="card-body">
            <div style="display:flex;flex-direction:column;gap:12px;font-size:13px;">
              <div style="display:flex;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid #e2e8f0;">
                <span style="color:#64748b;">Active Storage Provider</span>
                <strong>Local JSON Repository (backend/data/*.json)</strong>
              </div>
              <div style="display:flex;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid #e2e8f0;">
                <span style="color:#64748b;">Future Database Adapter</span>
                <strong>Supabase PostgreSQL (Ready via analyticsService.js)</strong>
              </div>
              <div style="display:flex;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid #e2e8f0;">
                <span style="color:#64748b;">Backend Health Status</span>
                ${
                  health
                    ? `<span class="badge badge-good">Connected · ${escapeHtml(health.service)}</span>`
                    : `<span class="badge badge-critical">Error: ${escapeHtml(healthError)}</span>`
                }
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span style="color:#64748b;">Gemini AI Integration</span>
                ${
                  health && health.geminiConfigured
                    ? `<span class="badge badge-good">API Key Configured</span>`
                    : `<span class="badge badge-neutral">Rule-Based Fallback Active</span>`
                }
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Backend API Endpoint (Deployment)</h3>
              <p class="card-subtitle">Configure API URL when hosting frontend (Vercel) separately from backend (Render)</p>
            </div>
          </div>
          <div class="card-body">
            <label for="apiUrlInput" style="display:block;font-size:12px;font-weight:600;margin-bottom:6px;color:#475569;">
              API Base URL
            </label>
            <div style="display:flex;gap:8px;margin-bottom:10px;">
              <input id="apiUrlInput" type="url" class="input-control" style="flex:1;" value="${escapeHtml(
                global.ClassPulseAPI.getApiBaseUrl()
              )}" />
              <button class="btn btn-primary" id="saveApiUrlBtn">Save &amp; Test</button>
              <button class="btn btn-secondary" id="resetApiUrlBtn">Reset</button>
            </div>
            <div id="apiTestStatus" style="font-size:12px;color:#64748b;"></div>
          </div>
        </div>
      </section>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Performance Status Thresholds</h3>
            <p class="card-subtitle">Standardized scoring rules applied across all topics, questions, and students</p>
          </div>
        </div>
        <div class="card-body" style="display:flex;flex-wrap:wrap;gap:16px;">
          <div style="flex:1;min-width:220px;padding:14px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;">
            <strong style="color:#059669;">≥ 75% · Good Performance</strong>
            <p style="margin:4px 0 0;font-size:12.5px;color:#065f46;">Students demonstrate solid mastery of the topic.</p>
          </div>
          <div style="flex:1;min-width:220px;padding:14px;border-radius:8px;background:#fffbeb;border:1px solid #fde68a;">
            <strong style="color:#d97706;">60% – 74.9% · Needs Attention</strong>
            <p style="margin:4px 0 0;font-size:12.5px;color:#92400e;">Targeted practice recommended on missed subtopics.</p>
          </div>
          <div style="flex:1;min-width:220px;padding:14px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;">
            <strong style="color:#dc2626;">&lt; 60% · Critical Learning Gap</strong>
            <p style="margin:4px 0 0;font-size:12.5px;color:#991b1b;">Immediate whole-class or small-group intervention needed.</p>
          </div>
        </div>
      </div>
    `;

    document.getElementById("saveApiUrlBtn").addEventListener("click", async () => {
      const val = document.getElementById("apiUrlInput").value;
      global.ClassPulseAPI.setApiBaseUrl(val);
      const statusEl = document.getElementById("apiTestStatus");
      statusEl.textContent = "Testing connection...";
      try {
        const res = await global.ClassPulseAPI.getHealth();
        statusEl.style.color = "#059669";
        statusEl.textContent = `Connected successfully to ${res.service} (${res.dataset}).`;
      } catch (e) {
        statusEl.style.color = "#dc2626";
        statusEl.textContent = `Connection failed: ${e.message}`;
      }
    });

    document.getElementById("resetApiUrlBtn").addEventListener("click", () => {
      const resetUrl = global.ClassPulseAPI.setApiBaseUrl("");
      document.getElementById("apiUrlInput").value = resetUrl;
      renderSettingsPage(container);
    });
  }

  /* ========================================================================
     GLOBAL SEARCH & NOTIFICATIONS
     ======================================================================== */
  async function ensureSearchIndex() {
    if (appState.searchIndexCache) return appState.searchIndexCache;
    try {
      const [studentsRes, insightsRes, worksheetsRes] = await Promise.all([
        global.ClassPulseAPI.getStudents({ class: appState.currentClass }),
        global.ClassPulseAPI.getInsights(appState.currentClass),
        global.ClassPulseAPI.getWorksheets(appState.currentClass)
      ]);
      appState.searchIndexCache = {
        students: studentsRes.students || [],
        topics: insightsRes.topics || [],
        worksheets: worksheetsRes.worksheets || []
      };
    } catch (_) {
      appState.searchIndexCache = { students: [], topics: [], worksheets: [] };
    }
    return appState.searchIndexCache;
  }

  function setupGlobalSearch() {
    const input = document.getElementById("globalSearchInput");
    const resultsBox = document.getElementById("globalSearchResults");
    if (!input || !resultsBox) return;

    input.addEventListener("input", async () => {
      const query = input.value.trim().toLowerCase();
      if (!query) {
        resultsBox.classList.add("hidden");
        return;
      }

      const idx = await ensureSearchIndex();
      const matchedTopics = idx.topics.filter((t) => t.topic.toLowerCase().includes(query));
      const matchedStudents = idx.students
        .filter((s) => s.name.toLowerCase().includes(query) || s.id.toLowerCase().includes(query))
        .slice(0, 6);
      const matchedWorksheets = idx.worksheets.filter(
        (w) => w.title.toLowerCase().includes(query) || w.id.toLowerCase().includes(query)
      );

      if (
        matchedTopics.length === 0 &&
        matchedStudents.length === 0 &&
        matchedWorksheets.length === 0
      ) {
        resultsBox.innerHTML = `<div style="padding:14px;text-align:center;font-size:12.5px;color:#64748b;">No matching topics, students, or worksheets.</div>`;
        resultsBox.classList.remove("hidden");
        return;
      }

      let html = "";
      if (matchedTopics.length > 0) {
        html += `<div class="search-result-group">Topics</div>`;
        html += matchedTopics
          .map(
            (t) => `
            <button class="search-result-item" data-gs-type="topic" data-gs-val="${escapeHtml(t.topic)}">
              <span class="search-result-title">${escapeHtml(t.topic)}</span>
              <span class="search-result-sub">${t.accuracy}% accuracy</span>
            </button>
          `
          )
          .join("");
      }
      if (matchedStudents.length > 0) {
        html += `<div class="search-result-group">Students</div>`;
        html += matchedStudents
          .map(
            (s) => `
            <button class="search-result-item" data-gs-type="student" data-gs-val="${escapeHtml(s.id)}">
              <span class="search-result-title">${escapeHtml(s.name)}</span>
              <span class="search-result-sub">${escapeHtml(s.id)} · ${s.overallAccuracy}%</span>
            </button>
          `
          )
          .join("");
      }
      if (matchedWorksheets.length > 0) {
        html += `<div class="search-result-group">Worksheets</div>`;
        html += matchedWorksheets
          .map(
            (w) => `
            <button class="search-result-item" data-gs-type="worksheet" data-gs-val="${escapeHtml(w.id)}">
              <span class="search-result-title">${escapeHtml(w.title)}</span>
              <span class="search-result-sub">${escapeHtml(w.id)}</span>
            </button>
          `
          )
          .join("");
      }

      resultsBox.innerHTML = html;
      resultsBox.classList.remove("hidden");

      resultsBox.querySelectorAll("[data-gs-type]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const type = btn.getAttribute("data-gs-type");
          const val = btn.getAttribute("data-gs-val");
          resultsBox.classList.add("hidden");
          input.value = "";
          if (type === "topic") navigate("insights", { topic: val });
          if (type === "student") navigate("students", { studentId: val });
          if (type === "worksheet") navigate("worksheets", { worksheetId: val });
        });
      });
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".global-search-wrap")) {
        resultsBox.classList.add("hidden");
      }
    });
  }

  function setNotifications(notifications) {
    appState.notifications = notifications || [];
    const countEl = document.getElementById("notifCount");
    const listEl = document.getElementById("notificationList");
    if (countEl) countEl.textContent = appState.notifications.length;
    if (!listEl) return;

    if (appState.notifications.length === 0) {
      listEl.innerHTML = `<div style="padding:18px;text-align:center;color:#64748b;font-size:12.5px;">No active alerts.</div>`;
      return;
    }

    listEl.innerHTML = appState.notifications
      .map(
        (n, idx) => `
      <div class="notif-item" data-notif-idx="${idx}">
        <div class="notif-title">${escapeHtml(n.title)}</div>
        <div class="notif-desc">${escapeHtml(n.description)}</div>
      </div>
    `
      )
      .join("");

    listEl.querySelectorAll("[data-notif-idx]").forEach((el) => {
      el.addEventListener("click", () => {
        const idx = Number(el.getAttribute("data-notif-idx"));
        const notif = appState.notifications[idx];
        document.getElementById("notificationPopover").classList.add("hidden");
        if (!notif || !notif.action) return;
        if (notif.action.type === "topic") {
          navigate("insights", { topic: notif.action.target });
        } else if (notif.action.type === "question") {
          openQuestionTraceabilityDrawer(
            notif.action.target,
            `Alert → Question (${notif.action.target}) → Student Responses`
          );
        } else if (notif.action.type === "worksheets") {
          navigate("worksheets");
        }
      });
    });
  }

  /* ========================================================================
     INITIALIZATION
     ======================================================================== */
  function init() {
    // Sidebar navigation buttons
    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        const page = el.getAttribute("data-nav");
        navigate(page);
      });
    });

    // Mobile sidebar controls
    const sidebar = document.getElementById("sidebar");
    document.getElementById("mobileMenuBtn").addEventListener("click", () => {
      sidebar.classList.add("open");
    });
    document.getElementById("sidebarCloseBtn").addEventListener("click", () => {
      sidebar.classList.remove("open");
    });

    // Class selector
    document.getElementById("classSelector").addEventListener("change", (e) => {
      appState.currentClass = e.target.value;
      appState.searchIndexCache = null;
      refreshCurrentView();
    });

    // Notifications toggle
    const notifBtn = document.getElementById("notificationBtn");
    const notifPop = document.getElementById("notificationPopover");
    notifBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      notifPop.classList.toggle("hidden");
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".notification-wrap")) {
        notifPop.classList.add("hidden");
      }
    });

    // Traceability drawer controls
    document.getElementById("closeDrawerBtn").addEventListener("click", closeDrawer);
    document.getElementById("traceDrawerBackdrop").addEventListener("click", closeDrawer);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDrawer();
    });

    setupGlobalSearch();
    navigate("overview");
  }

  global.ClassPulseApp = {
    navigate,
    refreshCurrentView,
    openQuestionTraceabilityDrawer,
    openSubmissionInspectorDrawer,
    setNotifications
  };

  document.addEventListener("DOMContentLoaded", init);
})(window);
