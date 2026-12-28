/**
 * Pure calculation utilities for ClassPulse analytics.
 * All metrics are derived strictly from underlying records — never hardcoded.
 */

function roundTo(value, decimals = 1) {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function percent(numerator, denominator, decimals = 1) {
  if (!denominator || denominator <= 0) return 0;
  return roundTo((numerator / denominator) * 100, decimals);
}

/**
 * Consistent performance thresholds across topics and students:
 * >= 75%: good (Green)
 * 60% - 74.9%: attention (Yellow)
 * < 60%: critical (Red)
 */
function getPerformanceStatus(accuracyPct) {
  if (accuracyPct >= 75) {
    return { status: "good", label: "Good performance" };
  }
  if (accuracyPct >= 60) {
    return { status: "attention", label: "Needs attention" };
  }
  return { status: "critical", label: "Critical learning gap" };
}

function getStudentStatus(accuracyPct) {
  if (accuracyPct >= 75) {
    return { status: "good", label: "On Track" };
  }
  if (accuracyPct >= 60) {
    return { status: "attention", label: "Needs Review" };
  }
  return { status: "critical", label: "At Risk" };
}

function getCommonWrongAnswers(questionResponses, limit = 3) {
  const counts = new Map();
  for (const r of questionResponses) {
    if (!r.isCorrect) {
      const ans = String(r.submittedAnswer || "").trim() || "(Blank)";
      counts.set(ans, (counts.get(ans) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([answer, count]) => ({ answer, count }));
}

function computeQuestionStats(questions, responses, worksheetMap) {
  const byQuestion = new Map();
  for (const r of responses) {
    if (!byQuestion.has(r.questionId)) byQuestion.set(r.questionId, []);
    byQuestion.get(r.questionId).push(r);
  }

  return questions.map((q) => {
    const qResponses = byQuestion.get(q.id) || [];
    const totalAttempts = qResponses.length;
    const correctCount = qResponses.filter((r) => r.isCorrect).length;
    const incorrectCount = totalAttempts - correctCount;
    const marksSum = qResponses.reduce((sum, r) => sum + (Number(r.marksAwarded) || 0), 0);
    const maxMarksSum = qResponses.reduce((sum, r) => sum + (Number(r.maxMarks) || q.maxMarks), 0);
    const accuracy = percent(correctCount, totalAttempts, 1);
    const ws = worksheetMap.get(q.worksheetId);

    return {
      ...q,
      worksheetTitle: ws ? ws.title : q.worksheetId,
      submissionDate: ws ? ws.submissionDate : null,
      totalAttempts,
      correctCount,
      incorrectCount,
      accuracy,
      averageMarks: totalAttempts > 0 ? roundTo(marksSum / totalAttempts, 2) : 0,
      averageMarksPct: percent(marksSum, maxMarksSum, 1),
      commonWrongAnswers: getCommonWrongAnswers(qResponses),
      status: getPerformanceStatus(accuracy).status,
      statusLabel: getPerformanceStatus(accuracy).label
    };
  });
}

function computeTopicStats(questionsWithStats, responses, questionMap, overallAccuracy) {
  const topics = Array.from(new Set(questionsWithStats.map((q) => q.topic)));

  return topics.map((topic) => {
    const topicQuestions = questionsWithStats.filter((q) => q.topic === topic);
    const topicQIds = new Set(topicQuestions.map((q) => q.id));
    const topicResponses = responses.filter((r) => topicQIds.has(r.questionId));

    const totalAttempts = topicResponses.length;
    const correctCount = topicResponses.filter((r) => r.isCorrect).length;
    const incorrectCount = totalAttempts - correctCount;
    const marksSum = topicResponses.reduce((sum, r) => sum + (Number(r.marksAwarded) || 0), 0);
    const maxMarksSum = topicResponses.reduce((sum, r) => sum + (Number(r.maxMarks) || 0), 0);

    const accuracy = percent(correctCount, totalAttempts, 1);
    const averageMarksPct = percent(marksSum, maxMarksSum, 1);
    const perf = getPerformanceStatus(accuracy);

    // Count students struggling (< 60% accuracy on this topic)
    const byStudent = new Map();
    for (const r of topicResponses) {
      if (!byStudent.has(r.studentId)) byStudent.set(r.studentId, { correct: 0, total: 0 });
      const entry = byStudent.get(r.studentId);
      entry.total += 1;
      if (r.isCorrect) entry.correct += 1;
    }

    let studentsStruggling = 0;
    for (const [, st] of byStudent.entries()) {
      if (percent(st.correct, st.total, 1) < 60) {
        studentsStruggling += 1;
      }
    }

    const sortedQuestions = [...topicQuestions].sort((a, b) => a.accuracy - b.accuracy);
    const hardestQuestion = sortedQuestions[0] || null;

    return {
      topic,
      accuracy,
      averageMarksPct,
      correctCount,
      incorrectCount,
      totalAttempts,
      questionCount: topicQuestions.length,
      studentsEvaluated: byStudent.size,
      studentsStruggling,
      diffFromClassAvg: roundTo(accuracy - overallAccuracy, 1),
      status: perf.status,
      statusLabel: perf.label,
      hardestQuestion: hardestQuestion
        ? {
            id: hardestQuestion.id,
            text: hardestQuestion.text,
            subtopic: hardestQuestion.subtopic,
            accuracy: hardestQuestion.accuracy,
            worksheetId: hardestQuestion.worksheetId
          }
        : null
    };
  });
}

function computeStudentStats(students, responses, questionMap, totalWorksheets) {
  const byStudent = new Map();
  for (const r of responses) {
    if (!byStudent.has(r.studentId)) byStudent.set(r.studentId, []);
    byStudent.get(r.studentId).push(r);
  }

  return students.map((student) => {
    const sResponses = byStudent.get(student.id) || [];
    const totalAttempts = sResponses.length;
    const correctCount = sResponses.filter((r) => r.isCorrect).length;
    const marksAwarded = sResponses.reduce((sum, r) => sum + (Number(r.marksAwarded) || 0), 0);
    const maxMarks = sResponses.reduce((sum, r) => sum + (Number(r.maxMarks) || 0), 0);

    const overallAccuracy = percent(correctCount, totalAttempts, 1);
    const averageMarks = percent(marksAwarded, maxMarks, 1);
    const completedWorksheetIds = new Set(sResponses.map((r) => r.worksheetId));

    // Per-topic accuracy for strongest & weakest topic
    const topicAccMap = new Map();
    for (const r of sResponses) {
      const q = questionMap.get(r.questionId);
      if (!q) continue;
      if (!topicAccMap.has(q.topic)) {
        topicAccMap.set(q.topic, { correct: 0, total: 0, marks: 0, max: 0 });
      }
      const t = topicAccMap.get(q.topic);
      t.total += 1;
      if (r.isCorrect) t.correct += 1;
      t.marks += Number(r.marksAwarded) || 0;
      t.max += Number(r.maxMarks) || 0;
    }

    const topicBreakdown = Array.from(topicAccMap.entries()).map(([topic, d]) => ({
      topic,
      accuracy: percent(d.correct, d.total, 1),
      marksPct: percent(d.marks, d.max, 1),
      correctCount: d.correct,
      totalAttempts: d.total
    }));

    const sortedByAcc = [...topicBreakdown].sort((a, b) => b.accuracy - a.accuracy);
    const strongestTopic = sortedByAcc[0] || { topic: "N/A", accuracy: 0 };
    const weakestTopic = sortedByAcc[sortedByAcc.length - 1] || { topic: "N/A", accuracy: 0 };
    const perf = getStudentStatus(overallAccuracy);

    return {
      ...student,
      averageMarks,
      marksAwarded,
      maxMarks,
      overallAccuracy,
      correctCount,
      totalAttempts,
      completedWorksheets: completedWorksheetIds.size,
      totalWorksheets,
      strongestTopic: strongestTopic.topic,
      strongestTopicAccuracy: strongestTopic.accuracy,
      weakestTopic: weakestTopic.topic,
      weakestTopicAccuracy: weakestTopic.accuracy,
      topicBreakdown,
      status: perf.status,
      statusLabel: perf.label
    };
  });
}

function computeWorksheetStats(worksheets, questionsWithStats, responses, totalStudents) {
  return worksheets.map((ws) => {
    const wsResponses = responses.filter((r) => r.worksheetId === ws.id);
    const submissionStudents = new Set(wsResponses.map((r) => r.studentId));
    const submissionCount = submissionStudents.size;
    const marksSum = wsResponses.reduce((sum, r) => sum + (Number(r.marksAwarded) || 0), 0);
    const maxMarksSum = wsResponses.reduce((sum, r) => sum + (Number(r.maxMarks) || 0), 0);
    const correctCount = wsResponses.filter((r) => r.isCorrect).length;

    const averageMarks = submissionCount > 0 ? roundTo(marksSum / submissionCount, 1) : 0;
    const averageMarksPct = percent(marksSum, maxMarksSum, 1);
    const accuracy = percent(correctCount, wsResponses.length, 1);

    const wsQuestions = questionsWithStats.filter((q) => q.worksheetId === ws.id);

    return {
      ...ws,
      questionCount: wsQuestions.length,
      submissionCount,
      totalStudents,
      completionRate: percent(submissionCount, totalStudents, 1),
      averageMarks,
      averageMarksPct,
      accuracy
    };
  });
}

function computeScoreDistribution(studentStats) {
  const buckets = [
    { label: "Exceeding (85-100%)", min: 85, max: 100.1, count: 0, color: "#10b981" },
    { label: "Proficient (70-84%)", min: 70, max: 85, count: 0, color: "#4f46e5" },
    { label: "Developing (60-69%)", min: 60, max: 70, count: 0, color: "#f59e0b" },
    { label: "Needs Attention (<60%)", min: 0, max: 60, count: 0, color: "#ef4444" }
  ];

  for (const s of studentStats) {
    for (const b of buckets) {
      if (s.overallAccuracy >= b.min && s.overallAccuracy < b.max) {
        b.count += 1;
        break;
      }
    }
  }
  return buckets;
}

module.exports = {
  roundTo,
  percent,
  getPerformanceStatus,
  getStudentStatus,
  getCommonWrongAnswers,
  computeQuestionStats,
  computeTopicStats,
  computeStudentStats,
  computeWorksheetStats,
  computeScoreDistribution
};
