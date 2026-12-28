const express = require("express");
const router = express.Router();
const analyticsService = require("../services/analyticsService");

// GET /api/insights
router.get("/", async (req, res, next) => {
  try {
    const classFilter = req.query.class || "Grade 8A";
    const data = await analyticsService.getAllTopicInsights(classFilter);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// GET /api/insights/:topic
router.get("/:topic", async (req, res, next) => {
  try {
    const classFilter = req.query.class || "Grade 8A";
    const data = await analyticsService.getTopicInsightDetail(req.params.topic, classFilter);
    if (!data) {
      return res.status(404).json({
        error: "Topic not found",
        message: `No analytics records found for topic "${req.params.topic}".`
      });
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
