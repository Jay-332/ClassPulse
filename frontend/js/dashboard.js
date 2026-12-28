/**
 * Overview Dashboard Module — Stitch Dark-Mode Layout
 * Powered strictly by live calculated API records (no hardcoded metrics).
 */
(function (global) {
  const { escapeHtml, statusBadge, renderLoading, renderError } = global.ClassPulseAPI;
  const chartInstances = {};

  function destroyCharts() {
    for (const key of Object.keys(chartInstances)) {
      if (chartInstances[key]) {
        chartInstances[key].destroy();
        delete chartInstances[key];
      }
    }
  }

  function getGreeting() {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  }

  function shortDate(dateStr) {
    if (!dateStr) return "—";
    try {
      const d = new Date(dateStr + "T00:00:00");
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    } catch (_) {
      return dateStr;
    }
  }

  async function renderDashboard(container, currentClass) {
    container.innerHTML = renderLoading("Calculating Grade 8A metrics from student records...");
    destroyCharts();

    try {
      // Load dashboard, worksheets, and critical students in parallel (all real API data)
      const [data, wsData, atRiskData] = await Promise.all([
        global.ClassPulseAPI.getDashboard(currentClass),
        global.ClassPulseAPI.getWorksheets(currentClass),
        global.ClassPulseAPI.getStudents({
          class: currentClass,
          status: "critical",
          sortBy: "accuracy",
          sortOrder: "asc"
        })
      ]);

      const { kpis, priorityInsight, trends, topicComparison, studentDistribution, classInfo } = data;
      const worksheets = (wsData.worksheets || []).slice().sort((a, b) =>
        (b.submissionDate || "").localeCompare(a.submissionDate || "")
      );
      const priorityStudents = (atRiskData.students || []).slice(0, 4);

      if (global.ClassPulseApp && global.ClassPulseApp.setNotifications) {
        global.ClassPulseApp.setNotifications(data.notifications || []);
      }

      const incorrectRate = priorityInsight
        ? (100 - Number(priorityInsight.topicAccuracy)).toFixed(1)
        : "0.0";
      const diffSign =
        priorityInsight && priorityInsight.differenceFromClassAvg > 0 ? "+" : "";

      // Map topic status to Stitch bar color (Good=green, Mid=blue/amber, Critical=red)
      function getTopicBarClass(topic) {
        if (topic.status === "critical") return "critical";
        if (topic.accuracy >= 75) return "good";
        if (topic.accuracy >= 70) return "blue";
        return "attention";
      }

      container.innerHTML = `
        <!-- Greeting Hero Header -->
        <section class="hero-header">
          <div>
            <h2 class="hero-title">${getGreeting()}, Clara</h2>
            <p class="hero-subtitle">Here's what's happening with your class today.</p>
          </div>
          <div class="hero-chips">
            <span class="context-chip">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
              ${escapeHtml(classInfo.name)} · ${escapeHtml(classInfo.subject)}
            </span>
            <span class="context-chip">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              ${escapeHtml(classInfo.academicTerm)}
            </span>
            <span class="badge badge-indigo">${escapeHtml(data.datasetLabel)}</span>
          </div>
        </section>

        <!-- 5 KPI Cards -->
        <section class="kpi-grid" aria-label="Key Performance Indicators">
          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Total Students</span>
              <div class="kpi-icon indigo">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
              </div>
            </div>
            <div class="kpi-value">${kpis.totalStudents}</div>
            <div class="kpi-meta">Active enrolled students</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Class Average</span>
              <div class="kpi-icon indigo">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
              </div>
            </div>
            <div class="kpi-value">${kpis.classAverage}%</div>
            <div class="kpi-meta">Across ${kpis.worksheetsCompleted.completed} graded submissions</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Overall Accuracy</span>
              <div class="kpi-icon teal">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/></svg>
              </div>
            </div>
            <div class="kpi-value">${Number(kpis.overallAccuracy).toFixed(1)}%</div>
            <div class="kpi-meta">Across all graded items</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Submissions Graded</span>
              <div class="kpi-icon green">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
              </div>
            </div>
            <div class="kpi-value">${kpis.worksheetsCompleted.completed} <span style="font-size:18px;font-weight:500;color:#64748b;">/ ${kpis.worksheetsCompleted.total}</span></div>
            <div class="kpi-meta success">student submissions (${kpis.worksheetsCompleted.completionRate}%)</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Needs Attention</span>
              <div class="kpi-icon amber">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>
              </div>
            </div>
            <div class="kpi-value">${kpis.studentsRequiringAttention.count}</div>
            <div class="kpi-meta warning">${kpis.studentsRequiringAttention.percentage}% below 60% threshold</div>
          </div>
        </section>

        <!-- High-Priority Learning Gap Alert Banner -->
        ${
          priorityInsight
            ? `
          <section class="priority-card" aria-label="Priority Class Insight">
            <div class="priority-left">
              <div class="priority-icon-wrap" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              </div>
              <div>
                <div class="priority-headline-row">
                  <h3 class="priority-headline">Learning gap detected</h3>
                  <span class="badge badge-neutral" style="border-color:#78350f;color:#fde68a;background:#3a2709;">High Priority</span>
                </div>
                <p class="priority-desc">
                  <strong>${escapeHtml(priorityInsight.topic)}: ${priorityInsight.topicAccuracy}% accuracy</strong> — ${Math.abs(priorityInsight.differenceFromClassAvg)}% below class average (${priorityInsight.classAverageAccuracy}%).
                  ${priorityInsight.hardestQuestion ? `Inspect ${escapeHtml(priorityInsight.hardestQuestion.id)} (${escapeHtml(priorityInsight.hardestQuestion.subtopic.toLowerCase())}) responses.` : ""}
                </p>
              </div>
            </div>
            <div class="priority-right">
              <div class="priority-metrics">
                <div class="priority-stat">
                  <span class="priority-stat-label">Topic Accuracy</span>
                  <span class="priority-stat-value">${priorityInsight.topicAccuracy}%</span>
                </div>
                <div class="priority-stat">
                  <span class="priority-stat-label">Students Struggling</span>
                  <span class="priority-stat-value">${priorityInsight.studentsStruggling}</span>
                </div>
                <div class="priority-stat">
                  <span class="priority-stat-label">Incorrect Rate</span>
                  <span class="priority-stat-value negative">${incorrectRate}%</span>
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button class="btn btn-primary" id="investigatePriorityBtn">
                  Inspect Source Records →
                </button>
                <button class="btn btn-secondary btn-sm" style="height:36px;" id="openTopicInsightBtn">
                  Topic Deep-Dive
                </button>
              </div>
            </div>
          </section>
        `
            : ""
        }

        <!-- Main Analytics Row (Trend + Topic-wise Performance) -->
        <section class="overview-main-grid">
          <div class="card">
            <div class="card-header">
              <div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <h3 class="card-title">Class Performance Trend</h3>
                  <span class="badge badge-neutral">Live Dataset</span>
                </div>
                <p class="card-subtitle">Sequential worksheet accuracy &amp; marks average</p>
              </div>
              <div style="display:flex;align-items:center;gap:14px;font-size:12px;color:#94a3b8;">
                <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:50%;background:#818cf8;"></span>Accuracy</span>
                <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:50%;background:#4ade80;"></span>Marks Avg</span>
              </div>
            </div>
            <div class="card-body">
              <div class="chart-container"><canvas id="trendChart"></canvas></div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Topic-wise Performance</h3>
                <p class="card-subtitle">Accuracy across 5 core curriculum topics</p>
              </div>
              <button class="inline-link-btn" id="viewAllTopicsLink">View all</button>
            </div>
            <div class="card-body">
              <div class="comparison-list">
                ${topicComparison
                  .map((t) => {
                    const barCls = getTopicBarClass(t);
                    const accColor =
                      barCls === "critical"
                        ? "#f87171"
                        : barCls === "attention"
                        ? "#fbbf24"
                        : barCls === "blue"
                        ? "#60a5fa"
                        : "#4ade80";
                    return `
                      <div class="comparison-row" data-topic-drill="${escapeHtml(t.topic)}">
                        <div class="comparison-row-head">
                          <span class="comparison-topic-name">${escapeHtml(t.topic)}</span>
                          <span class="tabular" style="font-size:12.5px;font-weight:600;color:${accColor};">${t.accuracy}%</span>
                        </div>
                        <div class="progress-track">
                          <div class="progress-fill ${barCls}" style="width:${t.accuracy}%"></div>
                        </div>
                        <div style="display:flex;justify-content:space-between;font-size:11px;color:#64748b;">
                          <span>${t.correctCount}/${t.totalAttempts} correct</span>
                          <span>${t.studentsStruggling} struggling</span>
                        </div>
                      </div>
                    `;
                  })
                  .join("")}
              </div>
            </div>
          </div>
        </section>

        <!-- Bottom 3-Column Row (Score Distribution, Recent Worksheets, Students Requiring Attention) -->
        <section class="overview-bottom-grid">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Score Distribution</h3>
                <p class="card-subtitle">${kpis.totalStudents} students grouped by accuracy band</p>
              </div>
            </div>
            <div class="card-body" style="padding:16px;">
              <div class="chart-container" style="height:215px;"><canvas id="distributionChart"></canvas></div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Recent Worksheets</h3>
                <p class="card-subtitle">${kpis.worksheetsCompleted.completed} / ${kpis.worksheetsCompleted.total} student submissions graded</p>
              </div>
              <button class="inline-link-btn" id="viewAllWsLink">View all</button>
            </div>
            <div class="table-wrap">
              <table class="compact-table">
                <thead>
                  <tr>
                    <th>Worksheet</th>
                    <th>Avg</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  ${worksheets
                    .map(
                      (w) => `
                    <tr class="clickable-row" data-open-ws="${escapeHtml(w.id)}">
                      <td>
                        <div style="font-weight:600;color:#f1f5f9;">${escapeHtml(w.id)} · ${escapeHtml(w.topics.slice(0, 2).join(" & "))}</div>
                        <div style="font-size:11px;color:#64748b;">${w.submissionCount}/${w.totalStudents} graded</div>
                      </td>
                      <td class="tabular" style="font-weight:600;color:${
                        w.averageMarksPct >= 75 ? "#4ade80" : w.averageMarksPct >= 60 ? "#fbbf24" : "#f87171"
                      };">${w.averageMarksPct}%</td>
                      <td style="color:#94a3b8;white-space:nowrap;">${escapeHtml(shortDate(w.submissionDate))}</td>
                    </tr>
                  `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Students Requiring Attention</h3>
                <p class="card-subtitle">Top priority follow-ups in ${escapeHtml(classInfo.name)}</p>
              </div>
              <span class="badge badge-critical">${kpis.studentsRequiringAttention.count}</span>
            </div>
            <div class="table-wrap">
              <table class="compact-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Avg</th>
                    <th>Weakest</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${priorityStudents
                    .map(
                      (st) => `
                    <tr class="clickable-row" data-open-student="${escapeHtml(st.id)}">
                      <td><strong style="color:#f1f5f9;">${escapeHtml(st.name)}</strong></td>
                      <td class="tabular" style="color:#f1f5f9;">${st.overallAccuracy}%</td>
                      <td style="color:#94a3b8;">${escapeHtml(st.weakestTopic)}</td>
                      <td>${statusBadge(st.status, st.overallAccuracy < 45 ? "Critical" : "Attention")}</td>
                    </tr>
                  `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      `;

      // Wire interactive CTAs
      const investigateBtn = document.getElementById("investigatePriorityBtn");
      if (investigateBtn && priorityInsight) {
        investigateBtn.addEventListener("click", () => {
          global.ClassPulseApp.navigate("workbench", {
            topic: priorityInsight.topic,
            questionId: priorityInsight.hardestQuestion ? priorityInsight.hardestQuestion.id : null
          });
        });
      }

      const topicDeepDiveBtn = document.getElementById("openTopicInsightBtn");
      if (topicDeepDiveBtn && priorityInsight) {
        topicDeepDiveBtn.addEventListener("click", () => {
          global.ClassPulseApp.navigate("insights", { topic: priorityInsight.topic });
        });
      }

      const viewAllTopicsLink = document.getElementById("viewAllTopicsLink");
      if (viewAllTopicsLink) {
        viewAllTopicsLink.addEventListener("click", () => global.ClassPulseApp.navigate("insights"));
      }

      const viewAllWsLink = document.getElementById("viewAllWsLink");
      if (viewAllWsLink) {
        viewAllWsLink.addEventListener("click", () => global.ClassPulseApp.navigate("worksheets"));
      }

      container.querySelectorAll("[data-topic-drill]").forEach((el) => {
        el.addEventListener("click", () => {
          global.ClassPulseApp.navigate("insights", { topic: el.getAttribute("data-topic-drill") });
        });
      });

      container.querySelectorAll("[data-open-ws]").forEach((el) => {
        el.addEventListener("click", () => {
          global.ClassPulseApp.navigate("worksheets", { worksheetId: el.getAttribute("data-open-ws") });
        });
      });

      container.querySelectorAll("[data-open-student]").forEach((el) => {
        el.addEventListener("click", () => {
          global.ClassPulseApp.navigate("students", { studentId: el.getAttribute("data-open-student") });
        });
      });

      renderCharts(trends, studentDistribution);
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  function renderCharts(trends, studentDistribution) {
    if (typeof Chart === "undefined") return;

    Chart.defaults.font.family = '"Inter", system-ui, sans-serif';
    Chart.defaults.color = "#94a3b8";

    // 1. Trend Line Chart (Dark-Mode Stitch Aesthetic)
    const trendCtx = document.getElementById("trendChart");
    if (trendCtx) {
      const ctx2d = trendCtx.getContext("2d");
      const gradient = ctx2d.createLinearGradient(0, 0, 0, 240);
      gradient.addColorStop(0, "rgba(129, 140, 248, 0.28)");
      gradient.addColorStop(1, "rgba(129, 140, 248, 0.0)");

      chartInstances.trend = new Chart(trendCtx, {
        type: "line",
        data: {
          labels: trends.map((t) => `${t.worksheetId} (${shortDate(t.submissionDate)})`),
          datasets: [
            {
              label: "Overall Accuracy (%)",
              data: trends.map((t) => t.accuracy),
              borderColor: "#818cf8",
              backgroundColor: gradient,
              borderWidth: 2.5,
              pointRadius: 5,
              pointHoverRadius: 7,
              pointBackgroundColor: "#0b1120",
              pointBorderColor: "#818cf8",
              pointBorderWidth: 2.5,
              tension: 0.25,
              fill: true
            },
            {
              label: "Average Marks (%)",
              data: trends.map((t) => t.averageMarksPct),
              borderColor: "#4ade80",
              backgroundColor: "transparent",
              borderWidth: 2,
              borderDash: [5, 4],
              pointRadius: 4,
              pointBackgroundColor: "#4ade80",
              tension: 0.25
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: "#111827",
              borderColor: "#334155",
              borderWidth: 1,
              titleColor: "#f1f5f9",
              bodyColor: "#cbd5e1",
              padding: 10,
              callbacks: {
                afterLabel: (ctx) => {
                  const item = trends[ctx.dataIndex];
                  return `${item.title} (${item.submissionCount} graded)`;
                }
              }
            }
          },
          scales: {
            y: {
              min: 40,
              max: 100,
              ticks: { color: "#64748b", callback: (v) => `${v}%` },
              grid: { color: "#1e293b" },
              border: { display: false }
            },
            x: {
              ticks: { color: "#94a3b8" },
              grid: { display: false },
              border: { display: false }
            }
          }
        }
      });
    }

    // 2. Score Distribution Vertical Bar Chart (Reversed weakest -> strongest matching Stitch)
    const distCtx = document.getElementById("distributionChart");
    if (distCtx) {
      const ordered = [...studentDistribution].reverse();
      const shortLabels = ["<60%", "60-69%", "70-84%", "85-100%"];
      const colors = ["#f87171", "#fbbf24", "#818cf8", "#4ade80"];

      chartInstances.distribution = new Chart(distCtx, {
        type: "bar",
        data: {
          labels: shortLabels,
          datasets: [
            {
              label: "Students",
              data: ordered.map((b) => b.count),
              backgroundColor: colors,
              borderRadius: 6,
              barPercentage: 0.65
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: "#111827",
              borderColor: "#334155",
              borderWidth: 1,
              titleColor: "#f1f5f9",
              bodyColor: "#cbd5e1",
              callbacks: {
                title: (items) => ordered[items[0].dataIndex].label,
                label: (ctx) => `${ctx.raw} students`
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { color: "#64748b", precision: 0 },
              grid: { color: "#1e293b" },
              border: { display: false }
            },
            x: {
              ticks: { color: "#94a3b8", font: { size: 11 } },
              grid: { display: false },
              border: { display: false }
            }
          }
        }
      });
    }
  }

  global.ClassPulseDashboard = {
    render: renderDashboard,
    destroyCharts
  };
})(window);
