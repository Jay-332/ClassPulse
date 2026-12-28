const fs = require("fs");
const path = require("path");
const {
  roundTo,
  percent,
  getPerformanceStatus,
  getCommonWrongAnswers,
  computeQuestionStats,
  computeTopicStats,
  computeStudentStats,
  computeWorksheetStats,
  computeScoreDistribution
} = require("../utils/calculations");

const { getFirestoreDb, isFirestoreConfigured } = require("./firestoreClient");

const DATA_DIR = path.join(__dirname, "..", "data");
const CACHE_TTL_MS = 60 * 1000;
let firestoreCache = { data: null, expiresAt: 0 };

/**
 * Data Access Abstraction.
 * Reads from Cloud Firestore when server-side Firebase Admin credentials are set,
 * otherwise falls back transparently to backend/data/*.json demo records.
 */
function readJsonFile(filename) {
  const fullPath = path.join(DATA_DIR, filename);
  const raw = fs.readFileSync(fullPath, "utf8").replace(/^\uFEFF/, "");
  return JSON.parse(raw);
}

async function readRawCollections() {
  const db = getFirestoreDb();
  if (db) {
    const now = Date.now();
    if (firestoreCache.data && now < firestoreCache.expiresAt) {
      return firestoreCache.data;
    }
    try {
      const [studentsSnap, worksheetsSnap, questionsSnap, responsesSnap] = await Promise.all([
        db.collection("students").get(),
        db.collection("worksheets").get(),
        db.collection("questions").get(),
        db.collection("responses").get()
      ]);

      // Guard against an empty unseeded Firestore DB so the live app never blanks out
      if (!studentsSnap.empty && !responsesSnap.empty) {
        const result = {
          source: "firestore",
          allStudents: studentsSnap.docs.map((d) => d.data()),
          allWorksheets: worksheetsSnap.docs.map((d) => d.data()),
          allQuestions: questionsSnap.docs.map((d) => d.data()),
          allResponses: responsesSnap.docs.map((d) => d.data())
        };
        firestoreCache = { data: result, expiresAt: now + CACHE_TTL_MS };
        return result;
      }
      console.warn("[ClassPulse Firestore] Collections empty; falling back to local JSON dataset.");
    } catch (err) {
      console.warn("[ClassPulse Firestore] Read error; falling back to local JSON dataset:", err.message);
    }
  }

  return {
    source: "json-demo",
    allStudents: readJsonFile("students.json"),
    allWorksheets: readJsonFile("worksheets.json"),
    allQuestions: readJsonFile("questions.json"),
    allResponses: readJsonFile("responses.json")
  };
}

function getActiveDataSource() {
  return isFirestoreConfigured() ? "firestore (configured)" : "json-demo";
}

async function loadDataset(classFilter = "Grade 8A") {
  const { source, allStudents, allWorksheets, allQuestions, allResponses } =
    await readRawCollections();

  const students = classFilter
    ? allStudents.filter((s) => s.class === classFilter)
    : allStudents;
  const studentIds = new Set(students.map((s) => s.id));

  const worksheets = classFilter
    ? allWorksheets.filter((w) => w.class === classFilter)
    : allWorksheets;
  const worksheetIds = new Set(worksheets.map((w) => w.id));

  const questions = allQuestions.filter((q) => worksheetIds.has(q.worksheetId));
  const responses = allResponses.filter(
    (r) => studentIds.has(r.studentId) && worksheetIds.has(r.worksheetId)
  );

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const worksheetMap = new Map(worksheets.map((w) => [w.id, w]));
  const questionMap = new Map(questions.map((q) => [q.id, q]));

  return {
    source,
    students,
    worksheets,
    questions,
    responses,
    studentMap,
    worksheetMap,
    questionMap
  };
}

function buildCoreAnalytics(dataset) {
  const { students, worksheets, questions, responses, worksheetMap, questionMap } = dataset;

  const totalResponses = responses.length;
  const correctResponses = responses.filter((r) => r.isCorrect).length;
  const totalMarks = responses.reduce((sum, r) => sum + (Number(r.marksAwarded) || 0), 0);
  const totalMaxMarks = responses.reduce((sum, r) => sum + (Number(r.maxMarks) || 0), 0);

  const overallAccuracy = percent(correctResponses, totalResponses, 1);
  const classAverage = percent(totalMarks, totalMaxMarks, 1);

  const questionsWithStats = computeQuestionStats(questions, responses, worksheetMap);
  const topicStats = computeTopicStats(questionsWithStats, responses, questionMap, overallAccuracy);
  const studentStats = computeStudentStats(students, responses, questionMap, worksheets.length);
  const worksheetStats = computeWorksheetStats(
    worksheets,
    questionsWithStats,
    responses,
    students.length
  );

  const sortedTopicsAsc = [...topicStats].sort((a, b) => a.accuracy - b.accuracy);
  const weakestTopic = sortedTopicsAsc[0] || null;
  const strongestTopic = sortedTopicsAsc[sortedTopicsAsc.length - 1] || null;

  const completedSubmissions = worksheetStats.reduce((sum, w) => sum + w.submissionCount, 0);
  const possibleSubmissions = students.length * worksheets.length;

  const studentsRequiringAttention = studentStats.filter((s) => s.overallAccuracy < 60);

  return {
    overallAccuracy,
    classAverage,
    totalResponses,
    correctResponses,
    questionsWithStats,
    topicStats,
    studentStats,
    worksheetStats,
    weakestTopic,
    strongestTopic,
    completedSubmissions,
    possibleSubmissions,
    studentsRequiringAttention
  };
}

async function getDashboardAnalytics(classFilter = "Grade 8A") {
  const dataset = await loadDataset(classFilter);
  const core = buildCoreAnalytics(dataset);

  const weakest = core.weakestTopic;
  const priorityInsight = weakest
    ? {
        topic: weakest.topic,
        headline: `${weakest.topic} is currently the weakest topic in ${classFilter}.`,
        topicAccuracy: weakest.accuracy,
        studentsStruggling: weakest.studentsStruggling,
        questionsAttempted: weakest.totalAttempts,
        distinctQuestions: weakest.questionCount,
        classAverageAccuracy: core.overallAccuracy,
        differenceFromClassAvg: weakest.diffFromClassAvg,
        status: weakest.status,
        hardestQuestion: weakest.hardestQuestion
      }
    : null;

  const trends = [...core.worksheetStats]
    .sort((a, b) => a.submissionDate.localeCompare(b.submissionDate))
    .map((w, idx) => ({
      worksheetId: w.id,
      label: `WS-${idx + 1}: ${w.submissionDate}`,
      title: w.title,
      submissionDate: w.submissionDate,
      averageMarksPct: w.averageMarksPct,
      accuracy: w.accuracy,
      submissionCount: w.submissionCount
    }));

  const topicComparison = [...core.topicStats].sort((a, b) => a.accuracy - b.accuracy);
  const studentDistribution = computeScoreDistribution(core.studentStats);

  const notifications = [];
  if (weakest) {
    notifications.push({
      id: "notif-weakest",
      severity: "critical",
      title: `Critical Gap: ${weakest.topic} (${weakest.accuracy}%)`,
      description: `${weakest.studentsStruggling} of ${dataset.students.length} students are scoring below 60% in ${weakest.topic}.`,
      action: { type: "topic", target: weakest.topic }
    });
  }
  const hardestQ = [...core.questionsWithStats].sort((a, b) => a.accuracy - b.accuracy)[0];
  if (hardestQ) {
    notifications.push({
      id: "notif-hardest-q",
      severity: "warning",
      title: `High Error Question: ${hardestQ.id} (${hardestQ.accuracy}% accuracy)`,
      description: `${hardestQ.incorrectCount} incorrect responses on ${hardestQ.subtopic}.`,
      action: { type: "question", target: hardestQ.id }
    });
  }
  const missingTotal = core.possibleSubmissions - core.completedSubmissions;
  if (missingTotal > 0) {
    notifications.push({
      id: "notif-missing",
      severity: "info",
      title: `${missingTotal} Pending Worksheet Submissions`,
      description: `${core.completedSubmissions} of ${core.possibleSubmissions} total worksheet submissions recorded.`,
      action: { type: "worksheets", target: "all" }
    });
  }

  return {
    datasetLabel: "Demo Dataset",
    dataSource: dataset.source || "json-demo",
    classInfo: {
      name: classFilter,
      subject: "Mathematics",
      teacher: "Ms. Clara Vance",
      academicTerm: "Term 2 · Dec 2026"
    },
    kpis: {
      totalStudents: dataset.students.length,
      classAverage: core.classAverage,
      overallAccuracy: core.overallAccuracy,
      worksheetsCompleted: {
        completed: core.completedSubmissions,
        total: core.possibleSubmissions,
        worksheetCount: dataset.worksheets.length,
        completionRate: percent(core.completedSubmissions, core.possibleSubmissions, 1)
      },
      studentsRequiringAttention: {
        count: core.studentsRequiringAttention.length,
        percentage: percent(core.studentsRequiringAttention.length, dataset.students.length, 1)
      }
    },
    priorityInsight,
    trends,
    topicComparison,
    studentDistribution,
    notifications
  };
}

async function getAllTopicInsights(classFilter = "Grade 8A") {
  const dataset = await loadDataset(classFilter);
  const core = buildCoreAnalytics(dataset);

  return {
    datasetLabel: "Demo Dataset",
    className: classFilter,
    classAverageAccuracy: core.overallAccuracy,
    topics: [...core.topicStats].sort((a, b) => a.accuracy - b.accuracy)
  };
}

async function getTopicInsightDetail(topicParam, classFilter = "Grade 8A") {
  const dataset = await loadDataset(classFilter);
  const core = buildCoreAnalytics(dataset);

  const normalized = String(topicParam || "").trim().toLowerCase();
  const topicSummary = core.topicStats.find((t) => t.topic.toLowerCase() === normalized);
  if (!topicSummary) {
    return null;
  }

  const topicQuestions = core.questionsWithStats
    .filter((q) => q.topic.toLowerCase() === normalized)
    .sort((a, b) => a.accuracy - b.accuracy);

  const topicQIds = new Set(topicQuestions.map((q) => q.id));
  const topicResponses = dataset.responses.filter((r) => topicQIds.has(r.questionId));

  // Build struggling students list for this topic
  const byStudent = new Map();
  for (const r of topicResponses) {
    if (!byStudent.has(r.studentId)) {
      byStudent.set(r.studentId, []);
    }
    byStudent.get(r.studentId).push(r);
  }

  const strugglingStudents = [];
  for (const [studentId, sResps] of byStudent.entries()) {
    const correct = sResps.filter((r) => r.isCorrect).length;
    const total = sResps.length;
    const acc = percent(correct, total, 1);
    if (acc < 60) {
      const student = dataset.studentMap.get(studentId);
      const wrongQs = sResps
        .filter((r) => !r.isCorrect)
        .map((r) => ({
          questionId: r.questionId,
          submittedAnswer: r.submittedAnswer
        }));
      strugglingStudents.push({
        id: studentId,
        name: student ? student.name : studentId,
        topicAccuracy: acc,
        correctCount: correct,
        incorrectCount: total - correct,
        totalAttempts: total,
        incorrectQuestions: wrongQs
      });
    }
  }
  strugglingStudents.sort((a, b) => a.topicAccuracy - b.topicAccuracy);

  return {
    datasetLabel: "Demo Dataset",
    className: classFilter,
    classAverageAccuracy: core.overallAccuracy,
    summary: topicSummary,
    questions: topicQuestions,
    mostDifficultQuestion: topicQuestions[0] || null,
    strugglingStudents,
    responseDistribution: {
      correct: topicSummary.correctCount,
      incorrect: topicSummary.incorrectCount
    }
  };
}

async function getAllStudents(query = {}) {
  const classFilter = query.class || "Grade 8A";
  const dataset = await loadDataset(classFilter);
  const core = buildCoreAnalytics(dataset);

  let list = core.studentStats;

  if (query.search) {
    const term = String(query.search).trim().toLowerCase();
    list = list.filter(
      (s) => s.name.toLowerCase().includes(term) || s.id.toLowerCase().includes(term)
    );
  }

  if (query.status && query.status !== "all") {
    list = list.filter((s) => s.status === query.status);
  }

  const sortBy = query.sortBy || "id";
  const sortOrder = query.sortOrder === "desc" ? -1 : 1;

  list = [...list].sort((a, b) => {
    if (sortBy === "marks") return (a.averageMarks - b.averageMarks) * sortOrder;
    if (sortBy === "accuracy") return (a.overallAccuracy - b.overallAccuracy) * sortOrder;
    if (sortBy === "name") return a.name.localeCompare(b.name) * sortOrder;
    return a.rollNumber - b.rollNumber;
  });

  return {
    datasetLabel: "Demo Dataset",
    className: classFilter,
    totalCount: core.studentStats.length,
    filteredCount: list.length,
    students: list
  };
}

async function getStudentDetail(studentId, classFilter = "Grade 8A") {
  const dataset = await loadDataset(classFilter);
  const core = buildCoreAnalytics(dataset);

  const studentSummary = core.studentStats.find(
    (s) => s.id.toLowerCase() === String(studentId).trim().toLowerCase()
  );
  if (!studentSummary) return null;

  const sResponses = dataset.responses.filter((r) => r.studentId === studentSummary.id);

  const worksheetHistory = dataset.worksheets.map((ws) => {
    const wsQuestions = dataset.questions.filter((q) => q.worksheetId === ws.id);
    const wsResps = sResponses.filter((r) => r.worksheetId === ws.id);
    const submitted = wsResps.length > 0;
    const marksObtained = wsResps.reduce((sum, r) => sum + (Number(r.marksAwarded) || 0), 0);
    const maxMarks = wsQuestions.reduce((sum, q) => sum + q.maxMarks, 0);
    const correctCount = wsResps.filter((r) => r.isCorrect).length;

    return {
      worksheetId: ws.id,
      title: ws.title,
      topics: ws.topics,
      submissionDate: ws.submissionDate,
      submittedAt: submitted ? wsResps[0].submittedAt : null,
      status: submitted ? "Completed" : "Not Submitted",
      marksObtained,
      maxMarks,
      percentage: submitted ? percent(marksObtained, maxMarks, 1) : 0,
      accuracy: submitted ? percent(correctCount, wsResps.length, 1) : 0
    };
  });

  const detailedResponses = sResponses.map((r) => {
    const q = dataset.questionMap.get(r.questionId);
    const ws = dataset.worksheetMap.get(r.worksheetId);
    return {
      responseId: r.id,
      worksheetId: r.worksheetId,
      worksheetTitle: ws ? ws.title : r.worksheetId,
      questionId: r.questionId,
      topic: q ? q.topic : "Unknown",
      subtopic: q ? q.subtopic : "",
      questionText: q ? q.text : "",
      correctAnswer: q ? q.correctAnswer : "",
      submittedAnswer: r.submittedAnswer,
      isCorrect: r.isCorrect,
      marksAwarded: r.marksAwarded,
      maxMarks: r.maxMarks,
      submissionDate: r.submissionDate,
      submittedAt: r.submittedAt
    };
  });

  return {
    datasetLabel: "Demo Dataset",
    classAverageAccuracy: core.overallAccuracy,
    student: studentSummary,
    worksheetHistory,
    responses: detailedResponses
  };
}

async function getAllWorksheets(classFilter = "Grade 8A") {
  const dataset = await loadDataset(classFilter);
  const core = buildCoreAnalytics(dataset);

  return {
    datasetLabel: "Demo Dataset",
    className: classFilter,
    worksheets: core.worksheetStats
  };
}

async function getWorksheetDetail(worksheetId, classFilter = "Grade 8A") {
  const dataset = await loadDataset(classFilter);
  const core = buildCoreAnalytics(dataset);

  const wsSummary = core.worksheetStats.find(
    (w) => w.id.toLowerCase() === String(worksheetId).trim().toLowerCase()
  );
  if (!wsSummary) return null;

  const wsQuestions = core.questionsWithStats.filter((q) => q.worksheetId === wsSummary.id);
  const wsResponses = dataset.responses.filter((r) => r.worksheetId === wsSummary.id);

  // Build individual student submissions
  const byStudent = new Map();
  for (const r of wsResponses) {
    if (!byStudent.has(r.studentId)) byStudent.set(r.studentId, []);
    byStudent.get(r.studentId).push(r);
  }

  const submissions = [];
  const missingStudents = [];

  for (const student of dataset.students) {
    const sResps = byStudent.get(student.id);
    if (!sResps || sResps.length === 0) {
      missingStudents.push({ id: student.id, name: student.name });
      continue;
    }
    const marksObtained = sResps.reduce((sum, r) => sum + (Number(r.marksAwarded) || 0), 0);
    const maxMarks = sResps.reduce((sum, r) => sum + (Number(r.maxMarks) || 0), 0);
    const correctCount = sResps.filter((r) => r.isCorrect).length;

    submissions.push({
      studentId: student.id,
      studentName: student.name,
      marksObtained,
      maxMarks,
      percentage: percent(marksObtained, maxMarks, 1),
      correctCount,
      questionCount: sResps.length,
      accuracy: percent(correctCount, sResps.length, 1),
      submissionDate: sResps[0].submissionDate,
      submittedAt: sResps[0].submittedAt,
      answers: sResps.map((r) => {
        const q = dataset.questionMap.get(r.questionId);
        return {
          questionId: r.questionId,
          topic: q ? q.topic : "",
          questionText: q ? q.text : "",
          submittedAnswer: r.submittedAnswer,
          correctAnswer: q ? q.correctAnswer : "",
          isCorrect: r.isCorrect,
          marksAwarded: r.marksAwarded,
          maxMarks: r.maxMarks
        };
      })
    });
  }

  submissions.sort((a, b) => a.percentage - b.percentage);

  return {
    datasetLabel: "Demo Dataset",
    worksheet: wsSummary,
    questions: wsQuestions,
    submissions,
    missingStudents
  };
}

async function getQuestionResponses(questionId, classFilter = "Grade 8A") {
  const dataset = await loadDataset(classFilter);
  const q = dataset.questions.find(
    (item) => item.id.toLowerCase() === String(questionId).trim().toLowerCase()
  );
  if (!q) return null;

  const ws = dataset.worksheetMap.get(q.worksheetId);
  const qResponses = dataset.responses.filter((r) => r.questionId === q.id);

  const totalAttempts = qResponses.length;
  const correctResponses = qResponses.filter((r) => r.isCorrect).length;
  const incorrectResponses = totalAttempts - correctResponses;
  const marksSum = qResponses.reduce((sum, r) => sum + (Number(r.marksAwarded) || 0), 0);
  const accuracy = percent(correctResponses, totalAttempts, 1);

  const records = qResponses.map((r) => {
    const student = dataset.studentMap.get(r.studentId);
    return {
      responseId: r.id,
      studentId: r.studentId,
      studentName: student ? student.name : r.studentId,
      submittedAnswer: r.submittedAnswer,
      correctAnswer: q.correctAnswer,
      isCorrect: r.isCorrect,
      marksAwarded: r.marksAwarded,
      maxMarks: r.maxMarks,
      submissionDate: r.submissionDate,
      submittedAt: r.submittedAt
    };
  });

  // Show incorrect responses first so teachers immediately inspect errors
  records.sort((a, b) => {
    if (a.isCorrect !== b.isCorrect) return a.isCorrect ? 1 : -1;
    return a.studentName.localeCompare(b.studentName);
  });

  return {
    datasetLabel: "Demo Dataset",
    question: {
      id: q.id,
      worksheetId: q.worksheetId,
      worksheetTitle: ws ? ws.title : q.worksheetId,
      submissionDate: ws ? ws.submissionDate : null,
      topic: q.topic,
      subtopic: q.subtopic,
      text: q.text,
      correctAnswer: q.correctAnswer,
      maxMarks: q.maxMarks,
      difficulty: q.difficulty
    },
    summary: {
      totalAttempts,
      correctResponses,
      incorrectResponses,
      accuracy,
      averageMarks: totalAttempts > 0 ? roundTo(marksSum / totalAttempts, 2) : 0,
      status: getPerformanceStatus(accuracy).status,
      commonWrongAnswers: getCommonWrongAnswers(qResponses)
    },
    responses: records
  };
}

function buildRuleBasedRecommendations(dataset, core) {
  const sortedTopics = [...core.topicStats].sort((a, b) => a.accuracy - b.accuracy);
  const recommendations = [];

  for (const topic of sortedTopics) {
    const topicQuestions = core.questionsWithStats
      .filter((q) => q.topic === topic.topic)
      .sort((a, b) => a.accuracy - b.accuracy);
    const hardest = topicQuestions[0];
    const commonWrong =
      hardest && hardest.commonWrongAnswers.length > 0
        ? hardest.commonWrongAnswers.map((w) => `"${w.answer}" (${w.count} students)`).join(", ")
        : "varied calculation errors";

    let summary = "";
    let teachingAction = "";
    let practiceActivity = "";
    let priority = "Medium";

    if (topic.topic === "Fractions") {
      priority = "High";
      summary = `Fractions has the lowest class accuracy at ${topic.accuracy}% (${Math.abs(
        topic.diffFromClassAvg
      )}% below the class average of ${core.overallAccuracy}%). ${topic.studentsStruggling} students scored below 60%, with the highest error rate on ${
        hardest ? hardest.subtopic : "equivalent fractions"
      } (${hardest ? hardest.id : "Q-06"}: ${hardest ? hardest.accuracy : 0}% accuracy). Frequent wrong answers include ${commonWrong}.`;
      teachingAction =
        "Conduct a 20-minute targeted reteach on equivalent fractions and common denominators using visual fraction bars and area models before advancing to algebraic fractions.";
      practiceActivity =
        "10-minute guided pair activity: Fraction Wall Matching & Simplification Sprint (8 scaffolded problems starting from visual ratios like 3/4 = 15/20).";
    } else if (topic.topic === "Algebra") {
      priority = topic.accuracy < 60 ? "High" : "Medium";
      summary = `Algebra accuracy stands at ${topic.accuracy}% (${topic.incorrectCount} incorrect out of ${topic.totalAttempts} attempts). ${topic.studentsStruggling} students need support, particularly on ${
        hardest ? hardest.subtopic : "multi-step equations"
      } (${hardest ? hardest.id : ""}: ${hardest ? hardest.accuracy : 0}% accuracy).`;
      teachingAction =
        "Model step-by-step variable isolation with color-coded balance equations, emphasizing sign changes when moving terms across the equals sign.";
      practiceActivity =
        "Error-analysis warm-up: Give students 4 worked equations containing typical sign/distribution mistakes (e.g., 4(2x - 3) + 5x) and ask them to diagnose and fix each step.";
    } else if (topic.topic === "Geometry") {
      priority = topic.accuracy < 60 ? "High" : "Medium";
      summary = `Geometry is currently at ${topic.accuracy}% accuracy with ${topic.studentsStruggling} students struggling. The most missed item is ${
        hardest ? hardest.id : ""
      } (${hardest ? hardest.subtopic : "Geometry"} at ${hardest ? hardest.accuracy : 0}% accuracy), where common errors include ${commonWrong}.`;
      teachingAction =
        "Reinforce the distinction between perimeter, area, and circumference formulas using labeled geometric sketches before plugging in numbers.";
      practiceActivity =
        "Formula-to-Diagram sorting drill: Students match real-world word problems to sketches and identify the required formula before computing.";
    } else if (topic.topic === "Decimals") {
      priority = topic.accuracy < 75 ? "Medium" : "Low";
      summary = `Decimals shows ${topic.accuracy}% accuracy (${topic.correctCount}/${topic.totalAttempts} correct). Most students are confident, though ${
        hardest ? hardest.id : "decimal rounding/multiplication"
      } (${hardest ? hardest.accuracy : 0}% accuracy) tripped up ${hardest ? hardest.incorrectCount : 0} students on place-value alignment.`;
      teachingAction =
        "Do a brief 5-minute place-value check focusing on decimal point placement when multiplying tenths/hundredths and rounding fractions like 7/8.";
      practiceActivity =
        "Quick exit ticket: 3 estimation-first decimal problems where students predict the magnitude before calculating.";
    } else {
      priority = topic.accuracy < 75 ? "Medium" : "Low";
      summary = `Percentages is a class strength at ${topic.accuracy}% accuracy (${topic.diffFromClassAvg >= 0 ? "+" : ""}${topic.diffFromClassAvg}% vs class average). Only ${topic.studentsStruggling} students scored under 60%, mainly on ${
        hardest ? hardest.subtopic : "discount calculations"
      }.`;
      teachingAction =
        "Use Percentages as a confidence anchor and connect percentage benchmarks (25%, 15%) back to equivalent fractions (1/4, 3/20) to reinforce the weaker Fractions unit.";
      practiceActivity =
        "Bridge challenge: Convert common store discounts (15%, 25%, 75%) between fractions, decimals, and percentages in a 5-minute relay.";
    }

    recommendations.push({
      id: `REC-${topic.topic.toUpperCase()}`,
      topic: topic.topic,
      priority,
      status: topic.status,
      learningGap: `${topic.topic} — ${hardest ? hardest.subtopic : topic.statusLabel}`,
      explanation: summary,
      supportingStats: {
        topicAccuracy: topic.accuracy,
        classAverageAccuracy: core.overallAccuracy,
        diffFromClassAvg: topic.diffFromClassAvg,
        studentsStruggling: topic.studentsStruggling,
        correctResponses: topic.correctCount,
        incorrectResponses: topic.incorrectCount,
        totalAttempts: topic.totalAttempts,
        hardestQuestionId: hardest ? hardest.id : null,
        hardestQuestionAccuracy: hardest ? hardest.accuracy : null
      },
      suggestedAction: teachingAction,
      recommendedActivity: practiceActivity
    });
  }

  return recommendations;
}

async function generateGeminiExplanations(ruleBasedRecs, core, classFilter) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return { mode: "rule-based", model: null, recommendations: ruleBasedRecs };
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  // Send ONLY aggregated, anonymized metrics — never student PII or raw personal records
  const metricsPayload = {
    className: classFilter,
    overallAccuracy: core.overallAccuracy,
    classAverageMarksPct: core.classAverage,
    studentsRequiringAttentionCount: core.studentsRequiringAttention.length,
    topics: ruleBasedRecs.map((r) => ({
      topic: r.topic,
      learningGap: r.learningGap,
      stats: r.supportingStats
    }))
  };

  const prompt = [
    "You are an expert Grade 8 Mathematics instructional coach.",
    "Explain the calculated learning gaps and suggest concise, practical teaching actions and classroom practice activities based ONLY on the JSON metrics provided below.",
    "CRITICAL RULES:",
    "1. Do NOT invent, alter, or extrapolate any numbers or statistics. Only cite numbers present in the input JSON.",
    "2. Return a strict JSON array of objects, one per topic in the same order, each with keys: topic, explanation, suggestedAction, recommendedActivity.",
    "3. Keep each field concise (1-2 sentences).",
    "",
    `Metrics JSON:\n${JSON.stringify(metricsPayload, null, 2)}`
  ].join("\n");

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json"
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API HTTP ${response.status}`);
    }

    const data = await response.json();
    const rawText =
      data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = JSON.parse(rawText);

    if (!Array.isArray(parsed)) {
      throw new Error("Gemini response was not a JSON array");
    }

    const merged = ruleBasedRecs.map((rec) => {
      const aiItem = parsed.find(
        (item) => String(item.topic || "").toLowerCase() === rec.topic.toLowerCase()
      );
      if (!aiItem) return rec;
      return {
        ...rec,
        explanation: aiItem.explanation || rec.explanation,
        suggestedAction: aiItem.suggestedAction || rec.suggestedAction,
        recommendedActivity: aiItem.recommendedActivity || rec.recommendedActivity
      };
    });

    return { mode: "gemini", model, recommendations: merged };
  } catch (err) {
    console.warn("Gemini API unavailable or failed, using deterministic fallback:", err.message);
    return {
      mode: "rule-based",
      fallbackReason: err.message,
      model: null,
      recommendations: ruleBasedRecs
    };
  }
}

async function getAiRecommendations(classFilter = "Grade 8A") {
  const dataset = await loadDataset(classFilter);
  const core = buildCoreAnalytics(dataset);
  const ruleBasedRecs = buildRuleBasedRecommendations(dataset, core);
  const result = await generateGeminiExplanations(ruleBasedRecs, core, classFilter);

  return {
    datasetLabel: "Demo Dataset",
    className: classFilter,
    generatedAt: new Date().toISOString(),
    mode: result.mode,
    model: result.model,
    weakestTopic: core.weakestTopic ? core.weakestTopic.topic : null,
    recommendations: result.recommendations
  };
}

module.exports = {
  getActiveDataSource,
  getDashboardAnalytics,
  getAllTopicInsights,
  getTopicInsightDetail,
  getAllStudents,
  getStudentDetail,
  getAllWorksheets,
  getWorksheetDetail,
  getQuestionResponses,
  getAiRecommendations
};
