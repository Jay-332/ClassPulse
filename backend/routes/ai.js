const express = require("express");
const router = express.Router();
const analyticsService = require("../services/analyticsService");

// GET /api/ai/recommendations
router.get("/recommendations", async (req, res, next) => {
  try {
    const classFilter = req.query.class || "Grade 8A";
    const data = await analyticsService.getAiRecommendations(classFilter);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
