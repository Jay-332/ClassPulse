const express = require("express");
const router = express.Router();
const analyticsService = require("../services/analyticsService");

// GET /api/worksheets
router.get("/", async (req, res, next) => {
  try {
    const classFilter = req.query.class || "Grade 8A";
    const data = await analyticsService.getAllWorksheets(classFilter);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// GET /api/worksheets/:id
router.get("/:id", async (req, res, next) => {
  try {
    const classFilter = req.query.class || "Grade 8A";
    const data = await analyticsService.getWorksheetDetail(req.params.id, classFilter);
    if (!data) {
      return res.status(404).json({
        error: "Worksheet not found",
        message: `No worksheet found with ID "${req.params.id}".`
      });
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
