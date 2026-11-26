import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  ExamPackage,
  ItemAnalysisQuestionStat,
  StudentSubmission,
} from '../types/exam';
import {
  buildDifficultySummaryData,
  buildExamAverageChartData,
  buildItemDifficultyChartData,
  buildScoreDistributionChartData,
} from './teacherAnalytics';

function makeExam(
  overrides: Partial<ExamPackage> & Pick<ExamPackage, 'id' | 'title' | 'subject' | 'shareCode'>
): ExamPackage {
  return {
    assessmentType: 'ASAS Ganjil',
    gradeLevel: 'Kelas V / Fase C',
    academicYear: '2026/2027',
    schoolName: 'UPT SDN 2 Makale Selatan',
    durationMinutes: 90,
    token: '',
    isActive: true,
    showResultsToStudent: true,
    shuffleQuestions: false,
    shuffleOptions: false,
    selectionMode: 'manual',
    countsByType: { pg: 20, pg_kompleks: 0, benar_salah: 0, isian_singkat: 0, uraian: 5 },
    questionIds: [],
    instructions: [],
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
    ...overrides,
  };
}

function makeSubmission(
  overrides: Partial<StudentSubmission> &
    Pick<
      StudentSubmission,
      | 'id'
      | 'examId'
      | 'examCode'
      | 'examTitle'
      | 'subject'
      | 'studentName'
      | 'objectiveScore'
      | 'essayScore'
      | 'finalScore'
      | 'gradingStatus'
    >
): StudentSubmission {
  return {
    studentClass: 'V A',
    studentAbsen: '1',
    answers: {},
    flaggedQuestionIds: [],
    startedAt: '2026-11-26T00:45:00Z',
    submittedAt: '2026-11-26T01:00:00Z',
    durationUsedSeconds: 900,
    objectiveCorrectCount: 4,
    objectiveTotalCount: 5,
    essayScores: {},
    essayTotalCount: 0,
    ...overrides,
  };
}

const EXAMS: ExamPackage[] = [
  makeExam({
    id: 'ex-1',
    title: 'ASAS Ganjil IPAS',
    subject: 'IPAS',
    shareCode: 'ASAS-IPAS-V',
    questionIds: ['q1', 'q2'],
  }),
  makeExam({
    id: 'ex-2',
    title: 'ASAS Ganjil Matematika',
    subject: 'Matematika',
    shareCode: 'ASAS-MTK-V',
    questionIds: ['q3'],
  }),
  makeExam({
    id: 'ex-3',
    title: 'ASAS Seni Rupa (Belum Ada Peserta)',
    subject: 'Seni Rupa',
    shareCode: 'ASAS-RUPA-V',
    durationMinutes: 60,
  }),
];

const SUBMISSIONS: StudentSubmission[] = [
  makeSubmission({
    id: 'sub-1',
    examId: 'ex-1',
    examCode: 'ASAS-IPAS-V',
    examTitle: 'ASAS Ganjil IPAS',
    subject: 'IPAS',
    studentName: 'Budi',
    objectiveScore: 80,
    essayScore: 90,
    finalScore: 84,
    gradingStatus: 'selesai',
  }),
  makeSubmission({
    id: 'sub-2',
    examId: 'ex-1',
    examCode: 'ASAS-IPAS-V',
    examTitle: 'ASAS Ganjil IPAS',
    subject: 'IPAS',
    studentName: 'Siti',
    studentAbsen: '2',
    objectiveScore: 60,
    essayScore: null,
    finalScore: null,
    gradingStatus: 'menunggu_koreksi_uraian',
  }),
  makeSubmission({
    id: 'sub-3',
    examId: 'ex-2',
    examCode: 'ASAS-MTK-V',
    examTitle: 'ASAS Ganjil Matematika',
    subject: 'Matematika',
    studentName: 'Andi',
    studentClass: 'V B',
    studentAbsen: '3',
    objectiveScore: 40,
    essayScore: 55,
    finalScore: 46,
    gradingStatus: 'selesai',
  }),
];

test('buildExamAverageChartData calculates averages, min, max and skips exams without submissions', () => {
  const result = buildExamAverageChartData(EXAMS, SUBMISSIONS);
  assert.equal(result.length, 2);

  assert.equal(result[0].examId, 'ex-1');
  assert.equal(result[0].participantCount, 2);
  assert.equal(result[0].averageScore, 72); // (84 + 60) / 2
  assert.equal(result[0].highestScore, 84);
  assert.equal(result[0].lowestScore, 60);

  assert.equal(result[1].examId, 'ex-2');
  assert.equal(result[1].participantCount, 1);
  assert.equal(result[1].averageScore, 46);
});

test('buildItemDifficultyChartData & buildDifficultySummaryData classify Mudah, Sedang, Sukar, and Belum Dinilai', () => {
  const stats: ItemAnalysisQuestionStat[] = [
    {
      questionNumber: 1,
      questionId: 'q1',
      subject: 'IPAS',
      type: 'pg',
      prompt: 'Pertanyaan mudah tentang matahari',
      correctAnswerText: 'A',
      maxScore: 1,
      weight: 1,
      correctCount: 8,
      wrongCount: 2,
      ungradedCount: 0,
      totalAttempted: 10,
      percentCorrect: 80,
      difficultyLabel: 'Mudah',
    },
    {
      questionNumber: 2,
      questionId: 'q2',
      subject: 'IPAS',
      type: 'pg',
      prompt: 'Pertanyaan sedang tentang energi',
      correctAnswerText: 'B',
      maxScore: 1,
      weight: 1,
      correctCount: 5,
      wrongCount: 5,
      ungradedCount: 0,
      totalAttempted: 10,
      percentCorrect: 50,
      difficultyLabel: 'Sedang',
    },
    {
      questionNumber: 3,
      questionId: 'q3',
      subject: 'IPAS',
      type: 'isian_singkat',
      prompt: 'Pertanyaan sukar tentang pembiasan',
      correctAnswerText: 'Refraksi',
      maxScore: 2,
      weight: 1,
      correctCount: 2,
      wrongCount: 8,
      ungradedCount: 0,
      totalAttempted: 10,
      percentCorrect: 20,
      difficultyLabel: 'Sukar',
    },
    {
      questionNumber: 4,
      questionId: 'q4',
      subject: 'IPAS',
      type: 'uraian',
      prompt: 'Uraian belum dinilai',
      correctAnswerText: 'Pedoman',
      maxScore: 4,
      weight: 1,
      correctCount: 0,
      wrongCount: 0,
      ungradedCount: 10,
      totalAttempted: 0,
      percentCorrect: 0,
      difficultyLabel: 'Belum Dinilai',
    },
  ];

  const itemPoints = buildItemDifficultyChartData(stats);
  assert.equal(itemPoints.length, 4);
  assert.equal(itemPoints[0].label, 'S1');
  assert.equal(itemPoints[0].fill, '#16A34A');
  assert.equal(itemPoints[1].fill, '#0369A1');
  assert.equal(itemPoints[2].fill, '#DC2626');
  assert.equal(itemPoints[3].fill, '#94A3B8');

  const summary = buildDifficultySummaryData(stats);
  assert.equal(summary.length, 4);
  assert.deepEqual(
    summary.map((s) => ({ category: s.category, count: s.count, percentage: s.percentage })),
    [
      { category: 'Mudah', count: 1, percentage: 25 },
      { category: 'Sedang', count: 1, percentage: 25 },
      { category: 'Sukar', count: 1, percentage: 25 },
      { category: 'Belum Dinilai', count: 1, percentage: 25 },
    ]
  );
});

test('buildScoreDistributionChartData buckets student scores accurately', () => {
  const allBuckets = buildScoreDistributionChartData(SUBMISSIONS);
  assert.deepEqual(
    allBuckets.map((b) => ({ range: b.range, count: b.count })),
    [
      { range: '0–49', count: 1 },
      { range: '50–69', count: 1 },
      { range: '70–84', count: 1 },
      { range: '85–100', count: 0 },
    ]
  );

  const ex1Buckets = buildScoreDistributionChartData(SUBMISSIONS, 'ex-1');
  assert.equal(ex1Buckets[0].count, 0);
  assert.equal(ex1Buckets[1].count, 1);
  assert.equal(ex1Buckets[2].count, 1);
});
