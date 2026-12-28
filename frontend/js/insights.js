/**
 * Class Insights Module — Topic Analysis & Drill-Down
 */
(function (global) {
  const { escapeHtml, statusBadge, renderLoading, renderError } = global.ClassPulseAPI;
  let topicDistChart = null;

  function destroyCharts() {
    if (topicDistChart) {
      topicDistChart.destroy();
      topicDistChart = null;
    }
  }

  async function renderInsights(container, currentClass, options = {}) {
    container.innerHTML = renderLoading("Analyzing topic-level performance records...");
    destroyCharts();

    try {
      const overview = await global.ClassPulseAPI.getInsights(currentClass);
      const selectedTopic = options.topic || null;

      let topicDetail = null;
      if (selectedTopic) {
        topicDetail = await global.ClassPulseAPI.getTopicDetail(selectedTopic, currentClass);
      }

      container.innerHTML = `
        <div class="demo-strip">
          <div>
            <strong>Topic Performance Matrix (${escapeHtml(overview.className)}):</strong>
            Class overall accuracy is <strong>${overview.classAverageAccuracy}%</strong>. Click any topic card or row to trace difficult questions and student answers.
          </div>
          <span class="badge badge-neutral">${escapeHtml(overview.datasetLabel)}</span>
        </div>

        <!-- 5 Topic Cards -->
        <section class="topic-cards-grid" aria-label="Topics Summary">
          ${overview.topics
            .map((t) => {
              const isSelected = selectedTopic && selectedTopic.toLowerCase() === t.topic.toLowerCase();
              const color =
                t.status === "good" ? "#059669" : t.status === "attention" ? "#d97706" : "#dc2626";
              return `
                <button class="topic-card ${isSelected ? "selected" : ""}" data-select-topic="${escapeHtml(t.topic)}">
                  <div class="topic-card-top">
                    <span class="topic-card-name">${escapeHtml(t.topic)}</span>
                    ${statusBadge(t.status, t.status === "good" ? "Good" : t.status === "attention" ? "Attention" : "Critical")}
                  </div>
                  <div class="topic-card-acc" style="color:${color};">${t.accuracy}%</div>
                  <div class="topic-card-meta">
                    <span>${t.correctCount}/${t.totalAttempts} correct</span>
                    <span>${t.studentsStruggling} struggling</span>
                  </div>
                </button>
              `;
            })
            .join("")}
        </section>

        ${
          topicDetail
            ? renderTopicDetailSection(topicDetail)
            : renderAllTopicsTable(overview)
        }
      `;

      // Bind topic card clicks
      container.querySelectorAll("[data-select-topic]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const t = btn.getAttribute("data-select-topic");
          renderInsights(container, currentClass, { topic: t });
        });
      });

      // Bind table row clicks
      container.querySelectorAll("[data-topic-row]").forEach((row) => {
        row.addEventListener("click", () => {
          const t = row.getAttribute("data-topic-row");
          renderInsights(container, currentClass, { topic: t });
        });
      });

      // Bind Back to All Topics button
      const backBtn = document.getElementById("backToAllTopicsBtn");
      if (backBtn) {
        backBtn.addEventListener("click", () => {
          renderInsights(container, currentClass, { topic: null });
        });
      }

      // Bind question response traceability buttons
      container.querySelectorAll("[data-trace-question]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const qId = btn.getAttribute("data-trace-question");
          const topicName = topicDetail ? topicDetail.summary.topic : "Topic";
          global.ClassPulseApp.openQuestionTraceabilityDrawer(
            qId,
            `Dashboard → ${topicName} → ${qId} → Student Responses`
          );
        });
      });

      // Bind struggling student click -> Student detail
      container.querySelectorAll("[data-open-student]").forEach((el) => {
        el.addEventListener("click", () => {
          const studentId = el.getAttribute("data-open-student");
          global.ClassPulseApp.navigate("students", { studentId });
        });
      });

      if (topicDetail) {
        renderTopicDistributionChart(topicDetail.responseDistribution);
      }
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  function renderAllTopicsTable(overview) {
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">All Topics Breakdown</h3>
            <p class="card-subtitle">Select a topic to inspect question-wise error rates and struggling students</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Topic</th>
                <th>Accuracy</th>
                <th>vs. Class Avg</th>
                <th>Correct Responses</th>
                <th>Incorrect Responses</th>
                <th>Students Struggling</th>
                <th>Performance Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${overview.topics
                .map((t) => {
                  const sign = t.diffFromClassAvg >= 0 ? "+" : "";
                  return `
                    <tr class="clickable-row" data-topic-row="${escapeHtml(t.topic)}">
                      <td><strong>${escapeHtml(t.topic)}</strong></td>
                      <td class="tabular"><strong>${t.accuracy}%</strong></td>
                      <td class="tabular" style="color:${
                        t.diffFromClassAvg < 0 ? "#dc2626" : "#059669"
                      };">${sign}${t.diffFromClassAvg}%</td>
                      <td class="tabular">${t.correctCount}</td>
                      <td class="tabular">${t.incorrectCount}</td>
                      <td class="tabular">${t.studentsStruggling} students</td>
                      <td>${statusBadge(t.status, t.statusLabel)}</td>
                      <td>
                        <button class="btn btn-secondary btn-sm">Analyze Topic →</button>
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderTopicDetailSection(detail) {
    const s = detail.summary;
    const hardest = detail.mostDifficultQuestion;
    const diffSign = s.diffFromClassAvg >= 0 ? "+" : "";

    return `
      <div class="detail-header-bar">
        <button class="back-link" id="backToAllTopicsBtn">
          ← All Topics Overview
        </button>
        <div class="badge badge-indigo">Trace Path: Class Insights → ${escapeHtml(s.topic)}</div>
      </div>

      <!-- Topic Detail Summary -->
      <section class="charts-grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${escapeHtml(s.topic)} — Topic Analysis</h3>
              <p class="card-subtitle">Calculated from ${s.totalAttempts} recorded student responses across ${s.questionCount} questions</p>
            </div>
            ${statusBadge(s.status, s.statusLabel)}
          </div>
          <div class="card-body">
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:18px;">
              <div style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
                <div style="font-size:11.5px;color:#64748b;">Topic Accuracy</div>
                <div class="tabular" style="font-size:22px;font-weight:700;color:#0f172a;">${s.accuracy}%</div>
              </div>
              <div style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
                <div style="font-size:11.5px;color:#64748b;">vs Class Avg (${detail.classAverageAccuracy}%)</div>
                <div class="tabular" style="font-size:22px;font-weight:700;color:${
                  s.diffFromClassAvg < 0 ? "#dc2626" : "#059669"
                };">${diffSign}${s.diffFromClassAvg}%</div>
              </div>
              <div style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
                <div style="font-size:11.5px;color:#64748b;">Students Struggling</div>
                <div class="tabular" style="font-size:22px;font-weight:700;color:#0f172a;">${s.studentsStruggling}</div>
              </div>
            </div>

            ${
              hardest
                ? `
              <div class="spotlight-box">
                <div class="spotlight-label">Most Difficult Question · ${escapeHtml(hardest.id)} (${escapeHtml(hardest.subtopic)})</div>
                <div class="spotlight-question">${escapeHtml(hardest.text)}</div>
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
                  <div style="font-size:12.5px;color:#475569;">
                    <strong>${hardest.accuracy}%</strong> accuracy · ${hardest.incorrectCount} incorrect of ${hardest.totalAttempts} attempts · Answer: <span class="answer-chip expected">${escapeHtml(hardest.correctAnswer)}</span>
                  </div>
                  <button class="btn btn-danger-outline btn-sm" data-trace-question="${escapeHtml(hardest.id)}">
                    View Student Responses →
                  </button>
                </div>
              </div>
            `
                : ""
            }
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Correct vs. Incorrect Distribution</h3>
              <p class="card-subtitle">${s.correctCount} correct · ${s.incorrectCount} incorrect responses</p>
            </div>
          </div>
          <div class="card-body">
            <div class="chart-container" style="height:240px;"><canvas id="topicDistChart"></canvas></div>
          </div>
        </div>
      </section>

      <!-- Question-wise Accuracy Table -->
      <div class="card" style="margin-bottom:20px;">
        <div class="card-header">
          <div>
            <h3 class="card-title">Question-Wise Accuracy in ${escapeHtml(s.topic)}</h3>
            <p class="card-subtitle">Click any question to inspect individual student answers and source worksheet records</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Question ID</th>
                <th>Subtopic &amp; Prompt</th>
                <th>Worksheet</th>
                <th>Correct Answer</th>
                <th>Accuracy</th>
                <th>Correct / Incorrect</th>
                <th>Traceability</th>
              </tr>
            </thead>
            <tbody>
              ${detail.questions
                .map(
                  (q) => `
                  <tr class="clickable-row" data-trace-question="${escapeHtml(q.id)}">
                    <td><strong>${escapeHtml(q.id)}</strong></td>
                    <td style="max-width:340px;">
                      <div style="font-weight:600;color:#0f172a;">${escapeHtml(q.subtopic)}</div>
                      <div style="font-size:12px;color:#475569;">${escapeHtml(q.text)}</div>
                    </td>
                    <td><span class="badge badge-neutral">${escapeHtml(q.worksheetId)}</span></td>
                    <td><span class="answer-chip expected">${escapeHtml(q.correctAnswer)}</span></td>
                    <td class="tabular">
                      <strong style="color:${
                        q.accuracy < 60 ? "#dc2626" : q.accuracy < 75 ? "#d97706" : "#059669"
                      };">${q.accuracy}%</strong>
                    </td>
                    <td class="tabular">${q.correctCount} / ${q.incorrectCount}</td>
                    <td>
                      <button class="btn btn-primary btn-sm" data-trace-question="${escapeHtml(q.id)}">View Responses</button>
                    </td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Students Who Struggled -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Students Who Struggled in ${escapeHtml(s.topic)} (${detail.strugglingStudents.length})</h3>
            <p class="card-subtitle">Students scoring below 60% accuracy in ${escapeHtml(s.topic)} — click a student to inspect full profile</p>
          </div>
        </div>
        ${
          detail.strugglingStudents.length === 0
            ? `<div class="empty-state">No students scored below 60% in ${escapeHtml(s.topic)}.</div>`
            : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Student Name</th>
                  <th>${escapeHtml(s.topic)} Accuracy</th>
                  <th>Score</th>
                  <th>Missed Questions</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${detail.strugglingStudents
                  .map(
                    (st) => `
                    <tr class="clickable-row" data-open-student="${escapeHtml(st.id)}">
                      <td>${escapeHtml(st.id)}</td>
                      <td><strong>${escapeHtml(st.name)}</strong></td>
                      <td class="tabular"><span class="badge badge-critical">${st.topicAccuracy}%</span></td>
                      <td class="tabular">${st.correctCount}/${st.totalAttempts} correct</td>
                      <td>
                        ${st.incorrectQuestions
                          .map(
                            (iq) =>
                              `<span class="answer-chip incorrect" style="margin-right:4px;">${escapeHtml(iq.questionId)}: ${escapeHtml(iq.submittedAnswer)}</span>`
                          )
                          .join("")}
                      </td>
                      <td><button class="btn btn-secondary btn-sm">Inspect Student →</button></td>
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
  }

  function renderTopicDistributionChart(dist) {
    const ctx = document.getElementById("topicDistChart");
    if (!ctx || typeof Chart === "undefined") return;

    topicDistChart = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: ["Correct Responses", "Incorrect Responses"],
        datasets: [
          {
            data: [dist.correct, dist.incorrect],
            backgroundColor: ["#10b981", "#ef4444"],
            borderColor: "#ffffff",
            borderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "65%",
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12 } }
        }
      }
    });
  }

  global.ClassPulseInsights = {
    render: renderInsights,
    destroyCharts
  };
})(window);
