/**
 * Class Insights Module — Stitch Dark-Mode Topic Matrix & Deep-Dive View
 */
(function (global) {
  const { escapeHtml, statusBadge, renderLoading, renderError } = global.ClassPulseAPI;
  function destroyCharts() {
    if (global.ClassPulseCharts) {
      global.ClassPulseCharts.purgeAll(["topicDistChart", "topicQuestionErrorChart"]);
    }
  }

  function dotClass(topic) {
    if (topic.status === "critical") return "critical";
    if (topic.accuracy >= 75) return "good";
    if (topic.accuracy >= 70) return "blue";
    return "attention";
  }

  async function renderInsights(container, currentClass, options = {}) {
    container.innerHTML = renderLoading("Analyzing topic-level performance records...");
    destroyCharts();

    try {
      const overview = await global.ClassPulseAPI.getInsights(currentClass);
      const selectedTopic = options.topic || null;

      if (selectedTopic) {
        const topicDetail = await global.ClassPulseAPI.getTopicDetail(selectedTopic, currentClass);
        renderTopicDetailView(container, currentClass, overview, topicDetail);
      } else {
        renderTopicsMatrixView(container, currentClass, overview);
      }
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  function renderTopicsMatrixView(container, currentClass, overview) {
    const weakest = overview.topics[0];

    container.innerHTML = `
      <section class="hero-header">
        <div>
          <h2 class="hero-title">Class Insights</h2>
          <p class="hero-subtitle">Understand how your students are performing across different learning topics.</p>
        </div>
        <div class="hero-chips">
          <span class="context-chip">Class Avg: <strong class="tabular" style="color:#f1f5f9;">${overview.classAverageAccuracy}%</strong></span>
          <span class="badge badge-neutral">${escapeHtml(overview.datasetLabel)}</span>
        </div>
      </section>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Curriculum Topics — ${escapeHtml(overview.className)}</h3>
          </div>
          <span style="font-size:12px;color:#94a3b8;">Sorted by lowest accuracy first</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Topic</th>
                <th style="min-width:190px;">Accuracy</th>
                <th>Correct</th>
                <th>Incorrect</th>
                <th>Struggling</th>
                <th>Status</th>
                <th style="text-align:right;">Action</th>
              </tr>
            </thead>
            <tbody>
              ${overview.topics
                .map((t, idx) => {
                  const dc = dotClass(t);
                  const isTopGap = idx === 0;
                  return `
                    <tr class="clickable-row ${isTopGap ? "hardest-row" : ""}" data-topic-row="${escapeHtml(t.topic)}">
                      <td>
                        <div style="display:flex;align-items:center;gap:10px;">
                          <span class="topic-dot ${dc}"></span>
                          <strong style="color:${isTopGap ? "#818cf8" : "#f1f5f9"};">${escapeHtml(t.topic)}</strong>
                        </div>
                      </td>
                      <td>
                        <div style="display:flex;align-items:center;gap:12px;">
                          <div class="progress-track" style="flex:1;min-width:90px;">
                            <div class="progress-fill ${dc}" style="width:${t.accuracy}%"></div>
                          </div>
                          <span class="tabular" style="font-weight:600;width:46px;text-align:right;">${t.accuracy}%</span>
                        </div>
                      </td>
                      <td class="tabular">${t.correctCount}</td>
                      <td class="tabular" style="color:${t.status === "critical" ? "#f87171" : "#f1f5f9"};">${t.incorrectCount}</td>
                      <td class="tabular" style="font-weight:600;">${t.studentsStruggling} students</td>
                      <td>${statusBadge(t.status, t.status === "critical" ? "Critical Gap" : t.status === "attention" ? "Needs Attention" : "On Track")}</td>
                      <td style="text-align:right;">
                        <button class="btn ${isTopGap ? "btn-primary" : "btn-secondary"} btn-sm">
                          Analyze Topic ${isTopGap ? "→" : ""}
                        </button>
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      ${
        weakest
          ? `
        <section class="topic-preview-card">
          <div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#818cf8;margin-bottom:4px;">
              Selected Topic · Priority Diagnostic Preview
            </div>
            <h3 style="margin:0 0 6px;font-size:18px;font-weight:700;color:#f1f5f9;">
              ${escapeHtml(weakest.topic)} — Diagnostic Preview
            </h3>
            <p style="margin:0;font-size:13.5px;color:#94a3b8;max-width:680px;">
              ${weakest.studentsStruggling} of ${weakest.studentsEvaluated} students scored below 60% on ${escapeHtml(weakest.topic)}.
              ${
                weakest.hardestQuestion
                  ? `Question <strong>${escapeHtml(weakest.hardestQuestion.id)}</strong> (${escapeHtml(weakest.hardestQuestion.subtopic)}) has the lowest accuracy at <strong>${weakest.hardestQuestion.accuracy}%</strong>.`
                  : ""
              }
            </p>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button class="btn btn-primary" id="openWeakestDeepDiveBtn">
              Open ${escapeHtml(weakest.topic)} Deep-Dive →
            </button>
            <button class="btn btn-secondary" id="openWeakestWorkbenchBtn">
              Trace in Workbench
            </button>
          </div>
        </section>
      `
          : ""
      }
    `;

    container.querySelectorAll("[data-topic-row]").forEach((row) => {
      row.addEventListener("click", () => {
        renderInsights(container, currentClass, { topic: row.getAttribute("data-topic-row") });
      });
    });

    const deepDiveBtn = document.getElementById("openWeakestDeepDiveBtn");
    if (deepDiveBtn && weakest) {
      deepDiveBtn.addEventListener("click", () => {
        renderInsights(container, currentClass, { topic: weakest.topic });
      });
    }

    const wbBtn = document.getElementById("openWeakestWorkbenchBtn");
    if (wbBtn && weakest) {
      wbBtn.addEventListener("click", () => {
        global.ClassPulseApp.navigate("workbench", {
          topic: weakest.topic,
          questionId: weakest.hardestQuestion ? weakest.hardestQuestion.id : null
        });
      });
    }
  }

  function renderTopicDetailView(container, currentClass, overview, detail) {
    const s = detail.summary;
    const hardest = detail.mostDifficultQuestion;
    const diffSign = s.diffFromClassAvg >= 0 ? "+" : "";

    container.innerHTML = `
      <div class="detail-header-bar">
        <div>
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:4px;">
            <h2 class="hero-title" style="margin:0;">${escapeHtml(s.topic)}</h2>
            ${statusBadge(s.status, s.status === "critical" ? "Critical Gap" : s.status === "attention" ? "Needs Attention" : "Good Performance")}
          </div>
          <p class="hero-subtitle">Detailed analysis of student understanding and question-level performance.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-secondary" id="backToAllTopicsBtn">← Back to Class Insights</button>
          <button class="btn btn-primary" id="openInWorkbenchBtn">Open in Source Workbench</button>
        </div>
      </div>

      <!-- 4 KPI Cards matching Stitch Topic Detail -->
      <section class="kpi-grid-4">
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Topic Accuracy</span></div>
          <div class="kpi-value">${s.accuracy}%</div>
          <div class="kpi-meta ${s.diffFromClassAvg < 0 ? "danger" : "success"}">
            ${diffSign}${s.diffFromClassAvg}% vs Class Average (${detail.classAverageAccuracy}%)
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Students Struggling</span></div>
          <div class="kpi-value">${s.studentsStruggling}</div>
          <div class="kpi-meta warning">
            ${Math.round((s.studentsStruggling / (s.studentsEvaluated || 1)) * 1000) / 10}% of ${escapeHtml(detail.className)}
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Total Attempts</span></div>
          <div class="kpi-value">${s.totalAttempts}</div>
          <div class="kpi-meta">${s.studentsEvaluated} students · ${s.questionCount} questions</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Incorrect Responses</span></div>
          <div class="kpi-value">${s.incorrectCount}</div>
          <div class="kpi-meta danger">${(100 - s.accuracy).toFixed(1)}% incorrect response rate</div>
        </div>
      </section>

      <!-- Indigo Conceptual Misconception Callout -->
      ${
        hardest
          ? `
        <section class="misconception-card">
          <div class="misconception-left">
            <div class="misconception-icon" aria-hidden="true">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg>
            </div>
            <div>
              <h3 style="margin:0 0 4px;font-size:15.5px;font-weight:600;color:#c7d2fe;">Conceptual Misconception Identified</h3>
              <p style="margin:0;font-size:13.5px;color:#e2e8f0;line-height:1.5;">
                Students are finding <strong>${escapeHtml(hardest.subtopic.toLowerCase())} (${escapeHtml(hardest.id)})</strong> particularly difficult — only <strong>${hardest.accuracy}% accuracy</strong> across ${hardest.totalAttempts} attempts (${hardest.incorrectCount} students incorrect).
              </p>
            </div>
          </div>
          <button class="btn btn-primary" data-trace-question="${escapeHtml(hardest.id)}">
            View Student Responses →
          </button>
        </section>
      `
          : ""
      }

      <!-- Question-Level Analysis Table -->
      <div class="card" style="margin-bottom:20px;">
        <div class="card-header">
          <div>
            <h3 class="card-title">Question-Level Analysis</h3>
            <p class="card-subtitle">${escapeHtml(s.topic)} · Sorted lowest accuracy first</p>
          </div>
          ${
            hardest
              ? `<span class="badge badge-critical">${escapeHtml(hardest.id)} has highest incorrect rate (${(100 - hardest.accuracy).toFixed(1)}%)</span>`
              : ""
          }
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Question</th>
                <th>Concept &amp; Prompt</th>
                <th>Attempts</th>
                <th>Correct</th>
                <th>Incorrect</th>
                <th>Accuracy</th>
                <th>Difficulty</th>
                <th style="text-align:right;">Action</th>
              </tr>
            </thead>
            <tbody>
              ${detail.questions
                .map((q, idx) => {
                  const isHardest = idx === 0;
                  return `
                    <tr class="clickable-row ${isHardest ? "hardest-row" : ""}" data-trace-question="${escapeHtml(q.id)}">
                      <td><strong class="mono" style="color:${isHardest ? "#f87171" : "#f1f5f9"};">${escapeHtml(q.id)}</strong></td>
                      <td style="max-width:340px;">
                        <div style="font-weight:600;color:#f1f5f9;">${escapeHtml(q.subtopic)}</div>
                        <div style="font-size:12px;color:#94a3b8;">${escapeHtml(q.text)}</div>
                      </td>
                      <td class="tabular">${q.totalAttempts}</td>
                      <td class="tabular" style="color:#4ade80;font-weight:600;">${q.correctCount}</td>
                      <td class="tabular" style="color:#f87171;font-weight:600;">${q.incorrectCount}</td>
                      <td class="tabular"><strong style="color:${q.accuracy < 60 ? "#f87171" : q.accuracy < 75 ? "#fbbf24" : "#4ade80"};">${q.accuracy}%</strong></td>
                      <td>
                        <span class="badge ${
                          q.difficulty === "Hard" ? "badge-critical" : q.difficulty === "Medium" ? "badge-attention" : "badge-indigo"
                        }">${escapeHtml(q.difficulty)}</span>
                      </td>
                      <td style="text-align:right;">
                        <button class="btn ${isHardest ? "btn-primary" : "btn-secondary"} btn-sm" data-trace-question="${escapeHtml(q.id)}">
                          Inspect Responses ${isHardest ? "→" : ""}
                        </button>
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Response Distribution + Question Error Rate Chart -->
      <section class="charts-grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Correct vs. Incorrect Distribution</h3>
              <p class="card-subtitle">${s.correctCount} correct · ${s.incorrectCount} incorrect responses</p>
            </div>
          </div>
          <div class="card-body" style="padding:12px;">
            <div class="chart-container" style="height:230px;" id="topicDistChart"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Question Error-Rate Comparison</h3>
              <p class="card-subtitle">Percentage of students who answered incorrectly per item</p>
            </div>
          </div>
          <div class="card-body" style="padding:12px;">
            <div class="chart-container" style="height:230px;" id="topicQuestionErrorChart"></div>
          </div>
        </div>
      </section>

      <!-- Struggling Students Table -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Students Who Struggled (${detail.strugglingStudents.length})</h3>
            <p class="card-subtitle">Scoring below 60% in ${escapeHtml(s.topic)} — click to open profile</p>
          </div>
        </div>
        <div class="table-wrap" style="max-height:280px;overflow-y:auto;">
          ${
            detail.strugglingStudents.length === 0
              ? `<div class="empty-state">No students scored below 60% in ${escapeHtml(s.topic)}.</div>`
              : `
            <table class="compact-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>${escapeHtml(s.topic)} Acc</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                ${detail.strugglingStudents
                  .map(
                    (st) => `
                  <tr class="clickable-row" data-open-student="${escapeHtml(st.id)}">
                    <td>
                      <strong>${escapeHtml(st.name)}</strong>
                      <div class="mono" style="font-size:11px;color:#64748b;">${escapeHtml(st.id)}</div>
                    </td>
                    <td><span class="badge badge-critical">${st.topicAccuracy}%</span></td>
                    <td class="tabular">${st.correctCount}/${st.totalAttempts}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          `
          }
        </div>
      </section>
    `;

    document.getElementById("backToAllTopicsBtn").addEventListener("click", () => {
      renderInsights(container, currentClass, { topic: null });
    });

    document.getElementById("openInWorkbenchBtn").addEventListener("click", () => {
      global.ClassPulseApp.navigate("workbench", {
        topic: s.topic,
        questionId: hardest ? hardest.id : null
      });
    });

    container.querySelectorAll("[data-trace-question]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const qId = el.getAttribute("data-trace-question");
        global.ClassPulseApp.openQuestionTraceabilityDrawer(
          qId,
          `Class Insights → ${s.topic} → ${qId} → Student Responses`
        );
      });
    });

    container.querySelectorAll("[data-open-student]").forEach((el) => {
      el.addEventListener("click", () => {
        global.ClassPulseApp.navigate("students", { studentId: el.getAttribute("data-open-student") });
      });
    });

    renderTopicDistributionChart(detail.responseDistribution, detail.questions);
  }

  function renderTopicDistributionChart(dist, questions) {
    const P = global.ClassPulseCharts;
    if (!P) return;

    P.render(
      "topicDistChart",
      [
        {
          type: "pie",
          hole: 0.65,
          labels: ["Correct", "Incorrect"],
          values: [dist.correct, dist.incorrect],
          marker: {
            colors: ["#4ade80", "#f87171"],
            line: { color: "#111827", width: 3 }
          },
          textinfo: "percent",
          textfont: { color: "#0b1120", size: 12 },
          hovertemplate: "<b>%{label}</b>: %{value} responses (%{percent})<extra></extra>"
        }
      ],
      {
        margin: { t: 12, r: 12, b: 28, l: 12 },
        showlegend: true,
        legend: { orientation: "h", x: 0.25, y: -0.08, font: { color: "#cbd5e1", size: 11.5 } }
      }
    );

    const qs = [...(questions || [])].sort((a, b) => a.accuracy - b.accuracy);
    P.render(
      "topicQuestionErrorChart",
      [
        {
          type: "bar",
          orientation: "h",
          y: qs.map((q) => q.id).reverse(),
          x: qs.map((q) => Math.round((100 - q.accuracy) * 10) / 10).reverse(),
          text: qs.map((q) => `${(100 - q.accuracy).toFixed(1)}% wrong`).reverse(),
          textposition: "auto",
          textfont: { color: "#0b1120", size: 11 },
          marker: {
            color: qs.map((q) => (q.accuracy < 60 ? "#f87171" : q.accuracy < 75 ? "#fbbf24" : "#4ade80")).reverse()
          },
          customdata: qs.map((q) => q.subtopic).reverse(),
          hovertemplate: "<b>%{y}</b> — %{customdata}<br>Incorrect Rate: <b>%{x:.1f}%</b><extra></extra>"
        }
      ],
      {
        margin: { t: 14, r: 18, b: 36, l: 54 },
        xaxis: { range: [0, 100], ticksuffix: "%", gridcolor: "#1e293b", color: "#64748b" },
        yaxis: { color: "#e2e8f0", gridcolor: "rgba(0,0,0,0)" }
      }
    );
  }

  global.ClassPulseInsights = {
    render: renderInsights,
    destroyCharts
  };
})(window);
