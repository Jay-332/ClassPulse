/**
 * Overview Dashboard Module — Stitch Dark-Mode Layout + Plotly.js Analytics
 * Powered strictly by live calculated API records (no hardcoded metrics).
 */
(function (global) {
  const { escapeHtml, statusBadge, renderLoading, renderError } = global.ClassPulseAPI;
  const CHART_IDS = ["trendChart", "distributionChart", "topicBoxChart", "studentHeatmapChart"];

  function destroyCharts() {
    if (global.ClassPulseCharts) {
      global.ClassPulseCharts.purgeAll(CHART_IDS);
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
      const [data, wsData, allStudentsData] = await Promise.all([
        global.ClassPulseAPI.getDashboard(currentClass),
        global.ClassPulseAPI.getWorksheets(currentClass),
        global.ClassPulseAPI.getStudents({
          class: currentClass,
          sortBy: "accuracy",
          sortOrder: "asc"
        })
      ]);

      const { kpis, priorityInsight, trends, topicComparison, studentDistribution, classInfo } = data;
      const worksheets = (wsData.worksheets || []).slice().sort((a, b) =>
        (b.submissionDate || "").localeCompare(a.submissionDate || "")
      );
      const allStudents = allStudentsData.students || [];
      const priorityStudents = allStudents.filter((s) => s.status === "critical").slice(0, 4);

      if (global.ClassPulseApp && global.ClassPulseApp.setNotifications) {
        global.ClassPulseApp.setNotifications(data.notifications || []);
      }

      const incorrectRate = priorityInsight
        ? (100 - Number(priorityInsight.topicAccuracy)).toFixed(1)
        : "0.0";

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
            <span class="badge badge-indigo">Plotly Interactive · ${escapeHtml(data.datasetLabel)}</span>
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
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>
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
                <div style="margin-top:8px;font-size:11.5px;color:#fde68a;opacity:0.88;">
                  Demo path: Learning Gap → Question Responses → Original Worksheet Record
                </div>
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
                  <span class="badge badge-neutral">Hover to zoom · PNG</span>
                </div>
                <p class="card-subtitle">Sequential worksheet accuracy &amp; marks average</p>
              </div>
              <div style="display:flex;align-items:center;gap:14px;font-size:12px;color:#94a3b8;">
                <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:50%;background:#818cf8;"></span>Accuracy</span>
                <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:50%;background:#4ade80;"></span>Marks Avg</span>
              </div>
            </div>
            <div class="card-body" style="padding:12px 14px;">
              <div class="chart-container" id="trendChart"></div>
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

        <!-- Plotly Topic Box & Strip Distribution Plot -->
        <section class="card" style="margin-bottom:20px;">
          <div class="card-header">
            <div>
              <div style="display:flex;align-items:center;gap:8px;">
                <h3 class="card-title">Score Spread by Topic (Box &amp; Strip Plot)</h3>
                <span class="badge badge-indigo">Median · Quartiles · Outliers</span>
              </div>
              <p class="card-subtitle">Every dot represents one student's accuracy in that topic across all ${kpis.totalStudents} enrolled students</p>
            </div>
            <span style="font-size:11.5px;color:#64748b;">Hover any box or dot for exact student breakdown</span>
          </div>
          <div class="card-body" style="padding:12px 14px;">
            <div class="plotly-box-wrap" id="topicBoxChart"></div>
          </div>
        </section>

        <!-- Plotly Student × Topic Performance Heatmap -->
        <section class="card" style="margin-bottom:20px;">
          <div class="card-header">
            <div>
              <div style="display:flex;align-items:center;gap:8px;">
                <h3 class="card-title">Student × Topic Performance Heatmap</h3>
                <span class="badge badge-critical">Spot Class Struggles Instantly</span>
              </div>
              <p class="card-subtitle">All ${allStudents.length} students sorted lowest average first (top = most urgent). Click any cell to open that student's profile.</p>
            </div>
            <div style="display:flex;align-items:center;gap:10px;font-size:11.5px;color:#94a3b8;">
              <span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:10px;height:10px;border-radius:2px;background:#ef4444;"></span>0%</span>
              <span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:10px;height:10px;border-radius:2px;background:#fbbf24;"></span>58%</span>
              <span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:10px;height:10px;border-radius:2px;background:#818cf8;"></span>75%</span>
              <span style="display:inline-flex;align-items:center;gap:4px;"><span style="width:10px;height:10px;border-radius:2px;background:#4ade80;"></span>100%</span>
            </div>
          </div>
          <div class="card-body" style="padding:10px 14px;">
            <div class="plotly-heatmap-wrap" id="studentHeatmapChart"></div>
          </div>
        </section>

        <!-- Bottom 3-Column Row -->
        <section class="overview-bottom-grid">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Score Distribution</h3>
                <p class="card-subtitle">${kpis.totalStudents} students grouped by accuracy band</p>
              </div>
            </div>
            <div class="card-body" style="padding:12px;">
              <div class="chart-container" style="height:220px;" id="distributionChart"></div>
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
                      <td>${statusBadge(st.status, st.statusLabel)}</td>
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

      document.getElementById("viewAllTopicsLink")?.addEventListener("click", () =>
        global.ClassPulseApp.navigate("insights")
      );
      document.getElementById("viewAllWsLink")?.addEventListener("click", () =>
        global.ClassPulseApp.navigate("worksheets")
      );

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

      renderPlotlyCharts(trends, topicComparison, studentDistribution, allStudents);
    } catch (err) {
      container.innerHTML = renderError(err.message, "window.ClassPulseApp.refreshCurrentView()");
    }
  }

  function renderPlotlyCharts(trends, topicComparison, studentDistribution, allStudents) {
    const P = global.ClassPulseCharts;
    if (!P) return;

    // 1. Class Performance Trend Line Chart
    P.render(
      "trendChart",
      [
        {
          name: "Overall Accuracy",
          type: "scatter",
          mode: "lines+markers+text",
          x: trends.map((t) => `${t.worksheetId} (${shortDate(t.submissionDate)})`),
          y: trends.map((t) => t.accuracy),
          text: trends.map((t) => `${t.accuracy}%`),
          textposition: "top center",
          textfont: { color: "#c7d2fe", size: 11 },
          line: { color: "#818cf8", width: 2.5, shape: "spline" },
          marker: { size: 9, color: "#0b1120", line: { color: "#818cf8", width: 2.5 } },
          fill: "tozeroy",
          fillcolor: "rgba(129, 140, 248, 0.14)",
          customdata: trends.map((t) => [t.title, t.submissionCount]),
          hovertemplate:
            "<b>%{x}</b><br>%{customdata[0]}<br>Accuracy: <b>%{y:.1f}%</b><br>Graded: %{customdata[1]} students<extra></extra>"
        },
        {
          name: "Average Marks",
          type: "scatter",
          mode: "lines+markers",
          x: trends.map((t) => `${t.worksheetId} (${shortDate(t.submissionDate)})`),
          y: trends.map((t) => t.averageMarksPct),
          line: { color: "#4ade80", width: 2, dash: "dash", shape: "spline" },
          marker: { size: 7, color: "#4ade80" },
          hovertemplate: "<b>%{x}</b><br>Marks Avg: <b>%{y:.1f}%</b><extra></extra>"
        }
      ],
      {
        showlegend: false,
        margin: { t: 26, r: 24, b: 44, l: 56 },
        xaxis: { gridcolor: "rgba(0,0,0,0)", color: "#94a3b8", automargin: true },
        yaxis: {
          range: [40, 102],
          ticksuffix: "%",
          gridcolor: "#1e293b",
          zeroline: false,
          color: "#64748b",
          automargin: true
        }
      }
    );

    // 2. Topic Score Distribution Box & Strip Plot
    const topicOrder = topicComparison.map((t) => t.topic);
    const topicColors = {
      Fractions: "#f87171",
      Algebra: "#fbbf24",
      Geometry: "#60a5fa",
      Percentages: "#2dd4bf",
      Decimals: "#4ade80"
    };

    const boxTraces = topicOrder.map((topicName) => {
      const pts = allStudents
        .map((s) => {
          const tb = (s.topicBreakdown || []).find((b) => b.topic === topicName);
          return tb ? { name: s.name, id: s.id, acc: tb.accuracy, c: tb.correctCount, n: tb.totalAttempts } : null;
        })
        .filter(Boolean);

      return {
        type: "box",
        name: topicName,
        y: pts.map((p) => p.acc),
        text: pts.map((p) => `${p.name} (${p.id}): ${p.c}/${p.n}`),
        boxpoints: "all",
        jitter: 0.45,
        pointpos: 0,
        marker: {
          color: topicColors[topicName] || "#818cf8",
          size: 5,
          opacity: 0.72
        },
        line: { color: topicColors[topicName] || "#818cf8", width: 1.8 },
        fillcolor: "rgba(30, 41, 59, 0.55)",
        hovertemplate: "<b>%{text}</b><br>" + topicName + ": <b>%{y:.1f}%</b><extra></extra>"
      };
    });

    P.render("topicBoxChart", boxTraces, {
      showlegend: false,
      margin: { t: 18, r: 18, b: 36, l: 48 },
      xaxis: { color: "#e2e8f0", gridcolor: "rgba(0,0,0,0)" },
      yaxis: {
        range: [-5, 108],
        ticksuffix: "%",
        gridcolor: "#1e293b",
        zeroline: false,
        color: "#64748b"
      }
    });

    // 3. Student × Topic Performance Heatmap (40 students × 5 topics, weakest at top)
    const heatStudents = [...allStudents].sort((a, b) => b.overallAccuracy - a.overallAccuracy);
    const yLabels = heatStudents.map((s) => `${s.name} (${s.overallAccuracy}%)`);
    const zMatrix = heatStudents.map((s) =>
      topicOrder.map((tName) => {
        const tb = (s.topicBreakdown || []).find((b) => b.topic === tName);
        return tb ? tb.accuracy : null;
      })
    );
    const customMatrix = heatStudents.map((s) =>
      topicOrder.map((tName) => {
        const tb = (s.topicBreakdown || []).find((b) => b.topic === tName);
        return tb ? [s.id, s.name, `${tb.correctCount}/${tb.totalAttempts}`] : [s.id, s.name, "No data"];
      })
    );

    const hmEl = P.render(
      "studentHeatmapChart",
      [
        {
          type: "heatmap",
          x: topicOrder,
          y: yLabels,
          z: zMatrix,
          zmin: 0,
          zmax: 100,
          customdata: customMatrix,
          colorscale: [
            [0, "#991b1b"],
            [0.35, "#ef4444"],
            [0.58, "#f59e0b"],
            [0.75, "#6366f1"],
            [1, "#22c55e"]
          ],
          xgap: 2,
          ygap: 2,
          colorbar: {
            ticksuffix: "%",
            thickness: 12,
            len: 0.75,
            tickfont: { color: "#94a3b8", size: 11 },
            outlinecolor: "#334155"
          },
          hovertemplate:
            "<b>%{customdata[1]}</b> (%{customdata[0]})<br>Topic: <b>%{x}</b><br>Accuracy: <b>%{z:.1f}%</b> (%{customdata[2]})<br><i>Click to open student profile</i><extra></extra>"
        }
      ],
      {
        margin: { t: 42, r: 64, b: 28, l: 175 },
        xaxis: { side: "top", color: "#f1f5f9", tickfont: { size: 12 }, automargin: true },
        yaxis: {
          color: "#cbd5e1",
          tickfont: { size: 10.5 },
          automargin: true
        }
      }
    );

    if (hmEl && hmEl.on) {
      hmEl.on("plotly_click", (evt) => {
        const pt = evt.points && evt.points[0];
        if (pt && pt.customdata && pt.customdata[0]) {
          global.ClassPulseApp.navigate("students", { studentId: pt.customdata[0] });
        }
      });
    }

    // 4. Score Distribution Vertical Bar Chart
    const ordered = [...studentDistribution].reverse();
    P.render(
      "distributionChart",
      [
        {
          type: "bar",
          x: ["<60%", "60–69%", "70–84%", "85–100%"],
          y: ordered.map((b) => b.count),
          text: ordered.map((b) => String(b.count)),
          textposition: "outside",
          textfont: { color: "#f1f5f9", size: 12 },
          marker: {
            color: ["#f87171", "#fbbf24", "#818cf8", "#4ade80"],
            line: { width: 0 }
          },
          customdata: ordered.map((b) => b.label),
          hovertemplate: "<b>%{customdata}</b><br>Students: <b>%{y}</b><extra></extra>"
        }
      ],
      {
        showlegend: false,
        margin: { t: 22, r: 10, b: 34, l: 30 },
        xaxis: { color: "#94a3b8", gridcolor: "rgba(0,0,0,0)" },
        yaxis: {
          color: "#64748b",
          gridcolor: "#1e293b",
          zeroline: false,
          dtick: 5,
          range: [0, Math.max(...ordered.map((b) => b.count), 5) + 4]
        }
      }
    );
  }

  global.ClassPulseDashboard = {
    render: renderDashboard,
    destroyCharts
  };
})(window);
