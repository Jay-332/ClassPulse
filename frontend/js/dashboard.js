/**
 * Overview Dashboard Module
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

  async function renderDashboard(container, currentClass) {
    container.innerHTML = renderLoading("Calculating Grade 8A metrics from student records...");
    destroyCharts();

    try {
      const data = await global.ClassPulseAPI.getDashboard(currentClass);
      const { kpis, priorityInsight, trends, topicComparison, studentDistribution, classInfo } = data;

      // Update app notifications
      if (global.ClassPulseApp && global.ClassPulseApp.setNotifications) {
        global.ClassPulseApp.setNotifications(data.notifications || []);
      }

      const diffSign =
        priorityInsight && priorityInsight.differenceFromClassAvg > 0 ? "+" : "";

      container.innerHTML = `
        <div class="demo-strip">
          <div>
            <strong>${escapeHtml(data.datasetLabel)} Active:</strong>
            Showing live computed analytics for <strong>${escapeHtml(classInfo.name)}</strong> (${escapeHtml(classInfo.subject)} · ${escapeHtml(classInfo.academicTerm)}).
          </div>
          <span class="badge badge-indigo">Record-Backed Analytics</span>
        </div>

        <!-- KPI Cards -->
        <section class="kpi-grid" aria-label="Key Performance Indicators">
          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Total Students</span>
              <div class="kpi-icon indigo">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
              </div>
            </div>
            <div class="kpi-value">${kpis.totalStudents}</div>
            <div class="kpi-meta">${escapeHtml(classInfo.name)} enrolled roster</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Class Average</span>
              <div class="kpi-icon indigo">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
              </div>
            </div>
            <div class="kpi-value">${kpis.classAverage}%</div>
            <div class="kpi-meta">Mean marks across worksheets</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Worksheets Completed</span>
              <div class="kpi-icon green">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
              </div>
            </div>
            <div class="kpi-value">${kpis.worksheetsCompleted.completed}<span style="font-size:15px;font-weight:500;color:#64748b;">/${kpis.worksheetsCompleted.total}</span></div>
            <div class="kpi-meta">${kpis.worksheetsCompleted.completionRate}% submission rate (${kpis.worksheetsCompleted.worksheetCount} worksheets)</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Overall Accuracy</span>
              <div class="kpi-icon amber">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/></svg>
              </div>
            </div>
            <div class="kpi-value">${kpis.overallAccuracy}%</div>
            <div class="kpi-meta">Correct responses across all items</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Students Requiring Attention</span>
              <div class="kpi-icon red">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>
              </div>
            </div>
            <div class="kpi-value">${kpis.studentsRequiringAttention.count}</div>
            <div class="kpi-meta">${kpis.studentsRequiringAttention.percentage}% scoring below 60%</div>
          </div>
        </section>

        <!-- Priority Insight Card -->
        ${
          priorityInsight
            ? `
          <section class="priority-card" aria-label="Priority Class Insight">
            <div class="priority-left">
              <div class="priority-eyebrow">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>
                Priority Insight · Weakest Topic
              </div>
              <h2 class="priority-headline">${escapeHtml(priorityInsight.headline)}</h2>
              <div class="priority-metrics">
                <div class="priority-stat">
                  <span class="priority-stat-label">Topic Accuracy</span>
                  <span class="priority-stat-value negative">${priorityInsight.topicAccuracy}%</span>
                </div>
                <div class="priority-stat">
                  <span class="priority-stat-label">Students Struggling</span>
                  <span class="priority-stat-value">${priorityInsight.studentsStruggling} students</span>
                </div>
                <div class="priority-stat">
                  <span class="priority-stat-label">Questions Attempted</span>
                  <span class="priority-stat-value">${priorityInsight.questionsAttempted} responses (${priorityInsight.distinctQuestions} Qs)</span>
                </div>
                <div class="priority-stat">
                  <span class="priority-stat-label">vs. Class Average (${priorityInsight.classAverageAccuracy}%)</span>
                  <span class="priority-stat-value negative">${diffSign}${priorityInsight.differenceFromClassAvg}%</span>
                </div>
              </div>
            </div>
            <div class="priority-actions">
              <button class="btn btn-danger-outline" id="investigatePriorityBtn">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                Investigate Insight
              </button>
              <button class="btn btn-secondary btn-sm" id="viewPriorityAiBtn">View AI Teaching Action</button>
            </div>
          </section>
        `
            : ""
        }

        <!-- Charts Row 1 -->
        <section class="charts-grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Class Performance Trend</h3>
                <p class="card-subtitle">Marks average &amp; accuracy across sequential worksheets</p>
              </div>
              <span class="badge badge-neutral">3 Worksheets</span>
            </div>
            <div class="card-body">
              <div class="chart-container"><canvas id="trendChart"></canvas></div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Topic-Wise Accuracy</h3>
                <p class="card-subtitle">Color-coded by performance threshold (&lt;60% Critical, 60-74% Attention, ≥75% Good)</p>
              </div>
              <span class="badge badge-neutral">5 Topics</span>
            </div>
            <div class="card-body">
              <div class="chart-container"><canvas id="topicBarChart"></canvas></div>
            </div>
          </div>
        </section>

        <!-- Charts Row 2 -->
        <section class="charts-grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Topic Performance Comparison</h3>
                <p class="card-subtitle">Click any topic to drill down into difficult questions &amp; student responses</p>
              </div>
              <span class="badge badge-indigo">Class Avg: ${kpis.overallAccuracy}%</span>
            </div>
            <div class="card-body">
              <div class="comparison-list">
                ${topicComparison
                  .map((t) => {
                    const sign = t.diffFromClassAvg >= 0 ? "+" : "";
                    return `
                      <div class="comparison-row" data-topic-drill="${escapeHtml(t.topic)}">
                        <div class="comparison-row-head">
                          <div style="display:flex;align-items:center;gap:8px;">
                            <span class="comparison-topic-name">${escapeHtml(t.topic)}</span>
                            ${statusBadge(t.status, t.statusLabel)}
                          </div>
                          <div class="tabular" style="font-size:12.5px;color:#475569;">
                            <strong style="color:#0f172a;">${t.accuracy}%</strong>
                            <span style="margin-left:6px;color:${
                              t.diffFromClassAvg < 0 ? "#dc2626" : "#059669"
                            };">(${sign}${t.diffFromClassAvg}%)</span>
                          </div>
                        </div>
                        <div class="progress-track">
                          <div class="progress-fill ${t.status}" style="width:${t.accuracy}%"></div>
                        </div>
                        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:#64748b;">
                          <span>${t.correctCount}/${t.totalAttempts} correct responses</span>
                          <span>${t.studentsStruggling} students struggling →</span>
                        </div>
                      </div>
                    `;
                  })
                  .join("")}
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Student Performance Distribution</h3>
                <p class="card-subtitle">Distribution of all ${kpis.totalStudents} Grade 8A students by overall accuracy tier</p>
              </div>
              <button class="btn btn-secondary btn-sm" id="openStudentsFromDistBtn">View Roster</button>
            </div>
            <div class="card-body">
              <div class="chart-container"><canvas id="distributionChart"></canvas></div>
            </div>
          </div>
        </section>
      `;

      // Bind interactive actions
      const investigateBtn = document.getElementById("investigatePriorityBtn");
      if (investigateBtn && priorityInsight) {
        investigateBtn.addEventListener("click", () => {
          global.ClassPulseApp.navigate("insights", { topic: priorityInsight.topic });
        });
      }

      const aiBtn = document.getElementById("viewPriorityAiBtn");
      if (aiBtn) {
        aiBtn.addEventListener("click", () => {
          global.ClassPulseApp.navigate("ai");
        });
      }

      const openStudentsBtn = document.getElementById("openStudentsFromDistBtn");
      if (openStudentsBtn) {
        openStudentsBtn.addEventListener("click", () => {
          global.ClassPulseApp.navigate("students");
        });
      }

      container.querySelectorAll("[data-topic-drill]").forEach((el) => {
        el.addEventListener("click", () => {
          const topic = el.getAttribute("data-topic-drill");
          global.ClassPulseApp.navigate("insights", { topic });
        });
      });

      // Render Chart.js Charts
      renderCharts(trends, topicComparison, studentDistribution);
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  function renderCharts(trends, topicComparison, studentDistribution) {
    if (typeof Chart === "undefined") return;

    Chart.defaults.font.family = '"Inter", system-ui, sans-serif';
    Chart.defaults.color = "#64748b";

    // 1. Trend Line Chart
    const trendCtx = document.getElementById("trendChart");
    if (trendCtx) {
      chartInstances.trend = new Chart(trendCtx, {
        type: "line",
        data: {
          labels: trends.map((t) => t.label),
          datasets: [
            {
              label: "Overall Accuracy (%)",
              data: trends.map((t) => t.accuracy),
              borderColor: "#4f46e5",
              backgroundColor: "rgba(79, 70, 229, 0.08)",
              borderWidth: 2.5,
              pointRadius: 5,
              pointBackgroundColor: "#4f46e5",
              tension: 0.28,
              fill: true
            },
            {
              label: "Average Marks (%)",
              data: trends.map((t) => t.averageMarksPct),
              borderColor: "#10b981",
              backgroundColor: "transparent",
              borderWidth: 2,
              borderDash: [5, 4],
              pointRadius: 4,
              pointBackgroundColor: "#10b981",
              tension: 0.28
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: "bottom", labels: { boxWidth: 12, usePointStyle: true } },
            tooltip: {
              callbacks: {
                afterLabel: (ctx) => {
                  const item = trends[ctx.dataIndex];
                  return `${item.title} (${item.submissionCount} submissions)`;
                }
              }
            }
          },
          scales: {
            y: {
              min: 0,
              max: 100,
              ticks: { callback: (v) => `${v}%` },
              grid: { color: "#f1f5f9" }
            },
            x: { grid: { display: false } }
          }
        }
      });
    }

    // 2. Topic Accuracy Bar Chart
    const topicCtx = document.getElementById("topicBarChart");
    if (topicCtx) {
      const barColors = topicComparison.map((t) =>
        t.status === "good" ? "#10b981" : t.status === "attention" ? "#f59e0b" : "#ef4444"
      );

      chartInstances.topicBar = new Chart(topicCtx, {
        type: "bar",
        data: {
          labels: topicComparison.map((t) => t.topic),
          datasets: [
            {
              label: "Topic Accuracy (%)",
              data: topicComparison.map((t) => t.accuracy),
              backgroundColor: barColors,
              borderRadius: 6,
              barThickness: 32
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          onClick: (_, elements) => {
            if (elements && elements.length > 0) {
              const idx = elements[0].index;
              const topic = topicComparison[idx].topic;
              global.ClassPulseApp.navigate("insights", { topic });
            }
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const t = topicComparison[ctx.dataIndex];
                  return `Accuracy: ${t.accuracy}% (${t.correctCount}/${t.totalAttempts} correct)`;
                }
              }
            }
          },
          scales: {
            y: {
              min: 0,
              max: 100,
              ticks: { callback: (v) => `${v}%` },
              grid: { color: "#f1f5f9" }
            },
            x: { grid: { display: false } }
          }
        }
      });
    }

    // 3. Student Distribution Chart
    const distCtx = document.getElementById("distributionChart");
    if (distCtx) {
      chartInstances.distribution = new Chart(distCtx, {
        type: "doughnut",
        data: {
          labels: studentDistribution.map((b) => b.label),
          datasets: [
            {
              data: studentDistribution.map((b) => b.count),
              backgroundColor: studentDistribution.map((b) => b.color),
              borderColor: "#ffffff",
              borderWidth: 2
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "62%",
          plugins: {
            legend: { position: "right", labels: { boxWidth: 12, padding: 14 } },
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.label}: ${ctx.raw} students`
              }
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
