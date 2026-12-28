/**
 * ClassPulse Shared Plotly.js Theme & Helper Module
 * Dark-mode Stitch palette · Interactive hover, zoom, pan & PNG download
 */
(function (global) {
  const MODEBAR_CONFIG = {
    responsive: true,
    displaylogo: false,
    displayModeBar: "hover",
    modeBarButtonsToRemove: ["lasso2d", "select2d", "autoScale2d", "toggleSpikelines"],
    toImageButtonOptions: {
      format: "png",
      scale: 2,
      backgroundColor: "#0b1120"
    }
  };

  function baseLayout(overrides = {}) {
    return {
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      font: {
        family: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        color: "#94a3b8",
        size: 12
      },
      hoverlabel: {
        bgcolor: "#111827",
        bordercolor: "#475569",
        font: {
          family: '"Inter", system-ui, sans-serif',
          color: "#f1f5f9",
          size: 12
        }
      },
      margin: { t: 24, r: 18, b: 40, l: 44 },
      ...overrides
    };
  }

  function render(elId, traces, layoutOverrides = {}, configOverrides = {}) {
    if (typeof Plotly === "undefined") return null;
    const el = typeof elId === "string" ? document.getElementById(elId) : elId;
    if (!el) return null;

    const layout = baseLayout(layoutOverrides);
    const config = {
      ...MODEBAR_CONFIG,
      ...configOverrides,
      toImageButtonOptions: {
        ...MODEBAR_CONFIG.toImageButtonOptions,
        ...(configOverrides.toImageButtonOptions || {})
      }
    };

    Plotly.newPlot(el, traces, layout, config);
    return el;
  }

  function purge(elId) {
    if (typeof Plotly === "undefined") return;
    const el = typeof elId === "string" ? document.getElementById(elId) : elId;
    if (el && el.data) {
      Plotly.purge(el);
    }
  }

  function purgeAll(ids) {
    ids.forEach((id) => purge(id));
  }

  global.ClassPulseCharts = {
    render,
    purge,
    purgeAll,
    baseLayout,
    MODEBAR_CONFIG
  };
})(window);
