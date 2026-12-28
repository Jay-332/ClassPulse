const path = require("path");
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const dashboardRoutes = require("./routes/dashboard");
const insightsRoutes = require("./routes/insights");
const studentsRoutes = require("./routes/students");
const worksheetsRoutes = require("./routes/worksheets");
const aiRoutes = require("./routes/ai");
const analyticsService = require("./services/analyticsService");

const app = express();
const PORT = process.env.PORT || 5000;

// Configurable CORS: set CORS_ORIGIN (comma-separated) for cross-origin production setups.
// When unset, allows same-origin Vercel requests and local dev origins cleanly.
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors(
    allowedOrigins.length > 0
      ? {
          origin(origin, callback) {
            if (!origin || allowedOrigins.includes(origin)) {
              return callback(null, true);
            }
            return callback(new Error(`Origin ${origin} not allowed by CORS`));
          }
        }
      : undefined
  )
);
app.use(express.json());

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "ClassPulse API",
    dataset: "Demo Dataset (Grade 8A)",
    dataSource: analyticsService.getActiveDataSource(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim())
  });
});

// Core API routes
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/insights", insightsRoutes);
app.use("/api/students", studentsRoutes);
app.use("/api/worksheets", worksheetsRoutes);
app.use("/api/ai", aiRoutes);

// Question-level response traceability endpoint
app.get("/api/questions/:id/responses", async (req, res, next) => {
  try {
    const classFilter = req.query.class || "Grade 8A";
    const data = await analyticsService.getQuestionResponses(req.params.id, classFilter);
    if (!data) {
      return res.status(404).json({
        error: "Question not found",
        message: `No question found with ID "${req.params.id}".`
      });
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// Serve frontend static assets when running unified local or traditional Node host
if (!process.env.VERCEL) {
  const frontendDir = path.join(__dirname, "..", "frontend");
  app.use(express.static(frontendDir));

  app.get("*", (req, res) => {
    if (req.path.startsWith("/api/")) {
      return res.status(404).json({
        error: "Endpoint not found",
        message: `API route ${req.method} ${req.originalUrl} does not exist.`
      });
    }
    res.sendFile(path.join(frontendDir, "index.html"));
  });
} else {
  // On Vercel, static assets are served by CDN; handle unmatched /api/* routes here
  app.use("/api", (req, res) => {
    res.status(404).json({
      error: "Endpoint not found",
      message: `API route ${req.method} ${req.originalUrl} does not exist.`
    });
  });
}

// Centralized error handler
app.use((err, req, res, next) => {
  console.error("[ClassPulse API Error]", err);
  res.status(err.status || 500).json({
    error: "Internal Server Error",
    message: err.message || "An unexpected error occurred while processing analytics."
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`ClassPulse backend server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
