const express = require("express");
const router = express.Router();
const analyticsService = require("../services/analyticsService");

// GET /api/students
router.get("/", async (req, res, next) => {
  try {
    const data = await analyticsService.getAllStudents(req.query);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// GET /api/students/:id
router.get("/:id", async (req, res, next) => {
  try {
    const classFilter = req.query.class || "Grade 8A";
    const data = await analyticsService.getStudentDetail(req.params.id, classFilter);
    if (!data) {
      return res.status(404).json({
        error: "Student not found",
        message: `No student found with ID "${req.params.id}".`
      });
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
