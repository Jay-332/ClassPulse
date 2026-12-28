/**
 * ClassPulse API Client & Shared UI Helpers
 */
(function (global) {
  const DEFAULT_LOCAL_API = "http://localhost:5000";

  function resolveDefaultBaseUrl() {
    const saved = localStorage.getItem("classpulse_api_base");
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, "");
    }
    if (window.location.protocol === "file:") {
      return DEFAULT_LOCAL_API;
    }
    // If served via Express on port 5000 (or unified Vercel/Render host), use same origin.
    // If served via a separate static dev port (e.g. 5500, 8080, 3000), point to backend :5000.
    const { port, hostname } = window.location;
    const isLocalHost = hostname === "localhost" || hostname === "127.0.0.1";
    if (port && port !== "5000" && isLocalHost) {
      return DEFAULT_LOCAL_API;
    }
    return window.location.origin;
  }

  let apiBaseUrl = resolveDefaultBaseUrl();

  function setApiBaseUrl(url) {
    if (!url || !url.trim()) {
      localStorage.removeItem("classpulse_api_base");
      apiBaseUrl = resolveDefaultBaseUrl();
      return apiBaseUrl;
    }
    const clean = url.trim().replace(/\/+$/, "");
    localStorage.setItem("classpulse_api_base", clean);
    apiBaseUrl = clean;
    return apiBaseUrl;
  }

  function getApiBaseUrl() {
    return apiBaseUrl;
  }

  async function apiFetch(path) {
    const url = `${apiBaseUrl}${path}`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        const errBody = await response.json();
        message = errBody.message || errBody.error || message;
      } catch (_) {}
      throw new Error(message);
    }
    return response.json();
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function statusBadge(status, label) {
    const cls =
      status === "good"
        ? "badge-good"
        : status === "attention"
        ? "badge-attention"
        : "badge-critical";
    return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
  }

  function renderLoading(message = "Loading analytics...") {
    return `
      <div class="loading-state">
        <div class="spinner"></div>
        <span>${escapeHtml(message)}</span>
      </div>
    `;
  }

  function renderError(message, retryFnName) {
    return `
      <div class="card">
        <div class="error-state">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>
          </svg>
          <div>
            <strong style="color:#f1f5f9;display:block;margin-bottom:4px;">Unable to load analytics data</strong>
            <span>${escapeHtml(message)}</span>
          </div>
          ${
            retryFnName
              ? `<button class="btn btn-secondary btn-sm" onclick="${retryFnName}">Retry</button>`
              : ""
          }
        </div>
      </div>
    `;
  }

  function formatDateTime(isoStr) {
    if (!isoStr) return "—";
    try {
      const d = new Date(isoStr);
      return d.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (_) {
      return isoStr;
    }
  }

  global.ClassPulseAPI = {
    getApiBaseUrl,
    setApiBaseUrl,
    escapeHtml,
    statusBadge,
    renderLoading,
    renderError,
    formatDateTime,
    getHealth: () => apiFetch("/api/health"),
    getDashboard: (cls = "Grade 8A") =>
      apiFetch(`/api/dashboard?class=${encodeURIComponent(cls)}`),
    getInsights: (cls = "Grade 8A") =>
      apiFetch(`/api/insights?class=${encodeURIComponent(cls)}`),
    getTopicDetail: (topic, cls = "Grade 8A") =>
      apiFetch(`/api/insights/${encodeURIComponent(topic)}?class=${encodeURIComponent(cls)}`),
    getStudents: (params = {}) => {
      const q = new URLSearchParams();
      if (params.class) q.set("class", params.class);
      if (params.search) q.set("search", params.search);
      if (params.status) q.set("status", params.status);
      if (params.sortBy) q.set("sortBy", params.sortBy);
      if (params.sortOrder) q.set("sortOrder", params.sortOrder);
      return apiFetch(`/api/students?${q.toString()}`);
    },
    getStudentDetail: (id, cls = "Grade 8A") =>
      apiFetch(`/api/students/${encodeURIComponent(id)}?class=${encodeURIComponent(cls)}`),
    getWorksheets: (cls = "Grade 8A") =>
      apiFetch(`/api/worksheets?class=${encodeURIComponent(cls)}`),
    getWorksheetDetail: (id, cls = "Grade 8A") =>
      apiFetch(`/api/worksheets/${encodeURIComponent(id)}?class=${encodeURIComponent(cls)}`),
    getQuestionResponses: (id, cls = "Grade 8A") =>
      apiFetch(`/api/questions/${encodeURIComponent(id)}/responses?class=${encodeURIComponent(cls)}`),
    getAiRecommendations: (cls = "Grade 8A") =>
      apiFetch(`/api/ai/recommendations?class=${encodeURIComponent(cls)}`)
  };
})(window);
