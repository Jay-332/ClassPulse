/**
 * ClassPulse Insight-to-Source Workbench
 * Mirrors the Stitch 3-pane traceability workbench using 100% live calculated API data:
 * Topic Pulse -> 1. Class Insight -> 2. Select Question -> 3. Student Responses -> 4. Original Source Record
 */
(function (global) {
  const { escapeHtml, statusBadge, renderLoading, renderError, formatDateTime } =
    global.ClassPulseAPI;
  let wbTrendChart = null;

  function destroyCharts() {
    if (wbTrendChart) {
      wbTrendChart.destroy();
      wbTrendChart = null;
    }
  }

  async function renderWorkbench(container, currentClass, options = {}) {
    container.innerHTML = renderLoading("Loading Insight-to-Source Workbench...");
    destroyCharts();

    try {
      const [dashboard, insights] = await Promise.all([
        global.ClassPulseAPI.getDashboard(currentClass),
        global.ClassPulseAPI.getInsights(currentClass)
      ]);

      const topics = insights.topics || [];
      let selectedTopic =
        options.topic ||
        (dashboard.priorityInsight ? dashboard.priorityInsight.topic : topics[0]?.topic);
      let topicDetail = await global.ClassPulseAPI.getTopicDetail(selectedTopic, currentClass);

      let selectedQuestionId =
        options.questionId ||
        (topicDetail.mostDifficultQuestion ? topicDetail.mostDifficultQuestion.id : topicDetail.questions[0]?.id);
      let questionData = selectedQuestionId
        ? await global.ClassPulseAPI.getQuestionResponses(selectedQuestionId, currentClass)
        : null;

      let activeFilter = "all"; // 'all' | 'correct' | 'incorrect' | exact wrong answer string
      let selectedResponseId =
        questionData && questionData.responses.length > 0
          ? questionData.responses[0].responseId
          : null;

      function getFilteredResponses() {
        if (!questionData) return [];
        return questionData.responses.filter((r) => {
          if (activeFilter === "all") return true;
          if (activeFilter === "correct") return r.isCorrect;
          if (activeFilter === "incorrect") return !r.isCorrect;
          return !r.isCorrect && String(r.submittedAnswer) === activeFilter;
        });
      }

      function renderShell() {
        const filteredResponses = getFilteredResponses();
        const activeResponse =
          filteredResponses.find((r) => r.responseId === selectedResponseId) ||
          filteredResponses[0] ||
          null;
        if (activeResponse) selectedResponseId = activeResponse.responseId;

        const q = questionData?.question;
        const qSum = questionData?.summary;
        const ts = topicDetail.summary;
        const commonWrong = (qSum?.commonWrongAnswers || []).slice(0, 2);

        container.innerHTML = `
          <!-- Top Strip: 5 Topic Pulse Cards + Compact Trend -->
          <section class="workbench-top-grid">
            <div class="card" style="padding:16px 18px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
                  <h2 style="margin:0;font-size:15px;font-weight:600;color:#f1f5f9;">Class-Level Topic Pulse</h2>
                </div>
                <span style="font-size:12px;color:#94a3b8;">Select a topic to trace insights to source records</span>
              </div>
              <div class="topic-cards-grid" style="margin-bottom:0;">
                ${topics
                  .map((t) => {
                    const isSelected = t.topic.toLowerCase() === selectedTopic.toLowerCase();
                    const dot = t.status === "critical" ? "critical" : t.accuracy >= 75 ? "good" : t.accuracy >= 70 ? "blue" : "attention";
                    const accCol = dot === "critical" ? "#f87171" : dot === "attention" ? "#fbbf24" : dot === "blue" ? "#60a5fa" : "#4ade80";
                    return `
                      <button class="topic-card ${isSelected ? `selected ${t.status === "critical" ? "critical" : ""}` : ""}" data-wb-topic="${escapeHtml(t.topic)}">
                        <div class="topic-card-top">
                          <span class="topic-card-name">${escapeHtml(t.topic)}</span>
                          <span class="topic-dot ${dot}"></span>
                        </div>
                        <div class="topic-card-acc" style="color:${accCol};">${t.accuracy}%</div>
                        <div class="progress-track">
                          <div class="progress-fill ${dot}" style="width:${t.accuracy}%"></div>
                        </div>
                      </button>
                    `;
                  })
                  .join("")}
              </div>
            </div>

            <div class="card" style="padding:16px 18px;display:flex;flex-direction:column;justify-content:space-between;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
                <div>
                  <div style="font-size:12px;color:#94a3b8;">Class Average Trend</div>
                  <div style="display:flex;align-items:baseline;gap:8px;">
                    <span class="tabular" style="font-size:22px;font-weight:700;color:#f1f5f9;">${dashboard.kpis.overallAccuracy}%</span>
                    <span style="font-size:12px;color:#94a3b8;">overall accuracy</span>
                  </div>
                </div>
                <span class="badge badge-attention">${dashboard.kpis.studentsRequiringAttention.count} need attention</span>
              </div>
              <div style="position:relative;height:95px;width:100%;"><canvas id="wbTrendChart"></canvas></div>
            </div>
          </section>

          <!-- 3-Pane Traceability Workbench -->
          <section class="workbench-3pane">
            <!-- Pane 1: Class Insight + Select Question -->
            <div class="wb-pane">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                  <span class="wb-step-label">1 · Class Insight Detected</span>
                  <span class="badge badge-attention">${ts.studentsStruggling} struggling</span>
                </div>
                <h3 style="margin:0 0 4px;font-size:16px;font-weight:700;color:#f1f5f9;">
                  ${escapeHtml(ts.topic)} is ${Math.abs(ts.diffFromClassAvg)}% ${ts.diffFromClassAvg < 0 ? "below" : "above"} class average
                </h3>
                <p style="margin:0;font-size:12.5px;color:#94a3b8;">
                  ${ts.incorrectCount} of ${ts.totalAttempts} responses were incorrect across ${ts.questionCount} questions.
                </p>
              </div>

              <div style="border-top:1px solid #1e293b;padding-top:12px;">
                <span class="wb-step-label muted" style="display:block;margin-bottom:10px;">2 · Select Question to Inspect</span>
                <div class="wb-question-list">
                  ${topicDetail.questions
                    .map((item) => {
                      const active = item.id === selectedQuestionId;
                      return `
                        <button class="wb-q-item ${active ? "active" : ""}" data-wb-q="${escapeHtml(item.id)}">
                          <div style="min-width:0;">
                            <div style="font-size:13px;font-weight:600;color:${active ? "#c7d2fe" : "#f1f5f9"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                              ${escapeHtml(item.id)} · ${escapeHtml(item.subtopic)}
                            </div>
                            <div style="font-size:11.5px;color:#94a3b8;">
                              ${item.correctCount}/${item.totalAttempts} correct · ${item.incorrectCount} incorrect
                            </div>
                          </div>
                          <span class="badge ${item.accuracy < 60 ? "badge-critical" : item.accuracy < 75 ? "badge-attention" : "badge-good"} tabular">${item.accuracy}%</span>
                        </button>
                      `;
                    })
                    .join("")}
                </div>
              </div>
            </div>

            <!-- Pane 2: Student Responses for Selected Question -->
            <div class="wb-pane">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="wb-step-label indigo">3 · Student Responses (${escapeHtml(selectedQuestionId || "—")})</span>
                ${q ? `<span class="badge badge-good mono">Ans: ${escapeHtml(q.correctAnswer)}</span>` : ""}
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <button class="filter-pill ${activeFilter === "all" ? "active" : ""}" data-wb-filter="all">All (${qSum?.totalAttempts || 0})</button>
                <button class="filter-pill ${activeFilter === "incorrect" ? "active" : ""}" data-wb-filter="incorrect">Incorrect (${qSum?.incorrectResponses || 0})</button>
                ${commonWrong
                  .map(
                    (w) => `
                  <button class="filter-pill mono ${activeFilter === w.answer ? "active" : ""}" data-wb-filter="${escapeHtml(w.answer)}">
                    ${escapeHtml(w.answer)} (${w.count})
                  </button>
                `
                  )
                  .join("")}
                <button class="filter-pill ${activeFilter === "correct" ? "active" : ""}" data-wb-filter="correct">Correct (${qSum?.correctResponses || 0})</button>
              </div>

              <div class="wb-resp-list">
                ${
                  filteredResponses.length === 0
                    ? `<div class="empty-state" style="padding:28px 12px;">No responses match this filter.</div>`
                    : filteredResponses
                        .map((r) => {
                          const isAct = activeResponse && r.responseId === activeResponse.responseId;
                          return `
                            <button class="wb-resp-item ${isAct ? "active" : ""}" data-wb-resp="${escapeHtml(r.responseId)}">
                              <div style="min-width:0;">
                                <div style="font-size:13px;font-weight:600;color:${isAct ? "#c7d2fe" : "#f1f5f9"};">${escapeHtml(r.studentName)}</div>
                                <div class="mono" style="font-size:11px;color:#64748b;">${escapeHtml(r.studentId)} · ${escapeHtml(r.submissionDate)}</div>
                              </div>
                              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                                <span class="mono" style="font-size:12px;font-weight:600;color:${r.isCorrect ? "#4ade80" : "#f87171"};">${escapeHtml(r.submittedAnswer)}</span>
                                <span class="badge ${r.isCorrect ? "badge-good" : r.marksAwarded > 0 ? "badge-attention" : "badge-critical"}">${r.isCorrect ? "Correct" : r.marksAwarded > 0 ? "Partial" : "Incorrect"}</span>
                              </div>
                            </button>
                          `;
                        })
                        .join("")
                }
              </div>
            </div>

            <!-- Pane 3: Original Source Record -->
            <div class="wb-pane">
              ${
                activeResponse && q
                  ? `
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <span class="wb-step-label muted">4 · Original Source Record</span>
                    <h3 style="margin:4px 0 2px;font-size:18px;font-weight:700;color:#f1f5f9;">${escapeHtml(activeResponse.studentName)}</h3>
                    <div class="mono" style="font-size:11.5px;color:#94a3b8;">
                      ${escapeHtml(activeResponse.studentId)} · ${escapeHtml(q.worksheetId)} · ${escapeHtml(formatDateTime(activeResponse.submittedAt))}
                    </div>
                  </div>
                  ${statusBadge(
                    activeResponse.isCorrect ? "good" : activeResponse.marksAwarded > 0 ? "attention" : "critical",
                    activeResponse.isCorrect ? "Correct" : activeResponse.marksAwarded > 0 ? "Partial" : "Incorrect"
                  )}
                </div>

                <div class="wb-source-prompt-box">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <span style="font-size:12px;font-weight:600;color:#94a3b8;">${escapeHtml(q.worksheetTitle)}</span>
                    <span class="mono" style="font-size:11px;color:#64748b;">${escapeHtml(activeResponse.responseId)}</span>
                  </div>
                  <div style="font-size:11px;color:#64748b;margin-bottom:3px;">Original Question (${escapeHtml(q.id)})</div>
                  <div style="font-size:13.5px;font-weight:500;color:#f1f5f9;line-height:1.45;">
                    ${escapeHtml(q.text)}
                  </div>
                </div>

                <div class="wb-compare-grid">
                  <div class="wb-compare-cell ${activeResponse.isCorrect ? "correct" : "incorrect"}">
                    <div style="font-size:11px;color:${activeResponse.isCorrect ? "#86efac" : "#fca5a5"};margin-bottom:4px;">Submitted</div>
                    <div class="mono" style="font-size:13.5px;font-weight:700;color:#f1f5f9;">${escapeHtml(activeResponse.submittedAnswer)}</div>
                  </div>
                  <div class="wb-compare-cell correct">
                    <div style="font-size:11px;color:#86efac;margin-bottom:4px;">Expected</div>
                    <div class="mono" style="font-size:13.5px;font-weight:700;color:#f1f5f9;">${escapeHtml(q.correctAnswer)}</div>
                  </div>
                  <div class="wb-compare-cell">
                    <div style="font-size:11px;color:#94a3b8;margin-bottom:4px;">Marks</div>
                    <div class="tabular" style="font-size:13.5px;font-weight:700;color:#f1f5f9;">${activeResponse.marksAwarded} / ${activeResponse.maxMarks}</div>
                  </div>
                </div>

                <div class="wb-gap-note">
                  <div style="font-size:11.5px;font-weight:600;color:#fbbf24;margin-bottom:3px;">
                    ${activeResponse.isCorrect ? "Mastery Verified" : "Diagnosed Learning Gap"}
                  </div>
                  <div style="font-size:12.5px;color:#e2e8f0;line-height:1.45;">
                    ${
                      activeResponse.isCorrect
                        ? `${escapeHtml(activeResponse.studentName)} answered ${escapeHtml(q.subtopic.toLowerCase())} accurately on ${escapeHtml(q.worksheetId)}.`
                        : `${escapeHtml(activeResponse.studentName)} submitted "${escapeHtml(activeResponse.submittedAnswer)}" instead of "${escapeHtml(q.correctAnswer)}" on ${escapeHtml(q.subtopic.toLowerCase())} (${qSum.incorrectResponses} of ${qSum.totalAttempts} students missed this item).`
                    }
                  </div>
                </div>

                <div style="display:flex;flex-direction:column;gap:8px;margin-top:auto;">
                  <button class="btn btn-primary" id="wbOpenWsBtn" style="width:100%;">
                    Open Original Worksheet (${escapeHtml(q.worksheetId)}) →
                  </button>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                    <button class="btn btn-secondary btn-sm" id="wbOpenStudentBtn">Student Profile</button>
                    <button class="btn btn-secondary btn-sm" id="wbOpenAiBtn">AI Action Plan</button>
                  </div>
                </div>
              `
                  : `<div class="empty-state">Select a student response to inspect the original source record.</div>`
              }
            </div>
          </section>
        `;

        // Bind events
        container.querySelectorAll("[data-wb-topic]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            selectedTopic = btn.getAttribute("data-wb-topic");
            topicDetail = await global.ClassPulseAPI.getTopicDetail(selectedTopic, currentClass);
            selectedQuestionId = topicDetail.mostDifficultQuestion
              ? topicDetail.mostDifficultQuestion.id
              : topicDetail.questions[0]?.id;
            questionData = selectedQuestionId
              ? await global.ClassPulseAPI.getQuestionResponses(selectedQuestionId, currentClass)
              : null;
            activeFilter = "all";
            selectedResponseId = questionData?.responses[0]?.responseId || null;
            renderShell();
          });
        });

        container.querySelectorAll("[data-wb-q]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            selectedQuestionId = btn.getAttribute("data-wb-q");
            questionData = await global.ClassPulseAPI.getQuestionResponses(selectedQuestionId, currentClass);
            activeFilter = "all";
            selectedResponseId = questionData?.responses[0]?.responseId || null;
            renderShell();
          });
        });

        container.querySelectorAll("[data-wb-filter]").forEach((btn) => {
          btn.addEventListener("click", () => {
            activeFilter = btn.getAttribute("data-wb-filter");
            const nextList = getFilteredResponses();
            selectedResponseId = nextList[0]?.responseId || null;
            renderShell();
          });
        });

        container.querySelectorAll("[data-wb-resp]").forEach((btn) => {
          btn.addEventListener("click", () => {
            selectedResponseId = btn.getAttribute("data-wb-resp");
            renderShell();
          });
        });

        const openWsBtn = document.getElementById("wbOpenWsBtn");
        if (openWsBtn && q) {
          openWsBtn.addEventListener("click", () => {
            global.ClassPulseApp.navigate("worksheets", { worksheetId: q.worksheetId });
          });
        }

        const openStudentBtn = document.getElementById("wbOpenStudentBtn");
        if (openStudentBtn && activeResponse) {
          openStudentBtn.addEventListener("click", () => {
            global.ClassPulseApp.navigate("students", { studentId: activeResponse.studentId });
          });
        }

        const openAiBtn = document.getElementById("wbOpenAiBtn");
        if (openAiBtn) {
          openAiBtn.addEventListener("click", () => {
            global.ClassPulseApp.navigate("ai");
          });
        }

        renderCompactTrend(dashboard.trends || []);
      }

      renderShell();
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  function renderCompactTrend(trends) {
    destroyCharts();
    const ctx = document.getElementById("wbTrendChart");
    if (!ctx || typeof Chart === "undefined") return;

    const c2d = ctx.getContext("2d");
    const grad = c2d.createLinearGradient(0, 0, 0, 95);
    grad.addColorStop(0, "rgba(129, 140, 248, 0.3)");
    grad.addColorStop(1, "rgba(129, 140, 248, 0)");

    wbTrendChart = new Chart(ctx, {
      type: "line",
      data: {
        labels: trends.map((t) => t.worksheetId),
        datasets: [
          {
            data: trends.map((t) => t.accuracy),
            borderColor: "#818cf8",
            backgroundColor: grad,
            borderWidth: 2,
            pointRadius: 4,
            pointBackgroundColor: "#818cf8",
            fill: true,
            tension: 0.25
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { display: false, min: 40, max: 100 },
          x: {
            ticks: { color: "#94a3b8", font: { size: 11 } },
            grid: { display: false },
            border: { display: false }
          }
        }
      }
    });
  }

  global.ClassPulseWorkbench = {
    render: renderWorkbench,
    destroyCharts
  };
})(window);
