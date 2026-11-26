import type {
  ExamPackage,
  ItemAnalysisQuestionStat,
  QuestionType,
  StudentSubmission,
} from '../types/exam';

export interface ExamAverageChartPoint {
  examId: string;
  shareCode: string;
  shortLabel: string;
  title: string;
  subject: string;
  participantCount: number;
  averageScore: number;
  highestScore: number;
  lowestScore: number;
}

export interface ItemDifficultyChartPoint {
  label: string;
  questionNumber: number;
  questionId: string;
  type: QuestionType;
  subject: string;
  promptPreview: string;
  percentCorrect: number;
  correctCount: number;
  wrongCount: number;
  ungradedCount: number;
  totalAttempted: number;
  difficultyLabel: 'Mudah' | 'Sedang' | 'Sukar' | 'Belum Dinilai';
  fill: string;
}

export interface DifficultySummaryPoint {
  category: 'Mudah' | 'Sedang' | 'Sukar' | 'Belum Dinilai';
  rangeLabel: string;
  count: number;
  percentage: number;
  fill: string;
}

export interface ScoreDistributionBucket {
  range: string;
  label: string;
  count: number;
  percentage: number;
  fill: string;
}

export const DIFFICULTY_COLORS: Record<
  'Mudah' | 'Sedang' | 'Sukar' | 'Belum Dinilai',
  string
> = {
  Mudah: '#16A34A',
  Sedang: '#0369A1',
  Sukar: '#DC2626',
  'Belum Dinilai': '#94A3B8',
};

function getEffectiveSubmissionScore(sub: StudentSubmission): number | null {
  const candidate = sub.finalScore ?? sub.objectiveScore;
  return typeof candidate === 'number' && !Number.isNaN(candidate) ? candidate : null;
}

function buildCompactExamLabel(exam: ExamPackage): string {
  if (exam.subject && exam.subject !== 'Campuran') {
    return exam.subject.length > 18 ? `${exam.subject.slice(0, 16)}…` : exam.subject;
  }
  return exam.title.length > 18 ? `${exam.title.slice(0, 16)}…` : exam.title;
}

export function buildExamAverageChartData(
  exams: ExamPackage[],
  submissions: StudentSubmission[]
): ExamAverageChartPoint[] {
  const byExam = new Map<string, number[]>();

  for (const sub of submissions) {
    const score = getEffectiveSubmissionScore(sub);
    if (score === null) continue;
    const list = byExam.get(sub.examId) || [];
    list.push(score);
    byExam.set(sub.examId, list);
  }

  const points: ExamAverageChartPoint[] = [];

  for (const exam of exams) {
    const scores = byExam.get(exam.id);
    if (!scores || scores.length === 0) continue;

    const sum = scores.reduce((acc, val) => acc + val, 0);
    const averageScore = Math.round((sum / scores.length) * 10) / 10;
    const highestScore = Math.round(Math.max(...scores) * 10) / 10;
    const lowestScore = Math.round(Math.min(...scores) * 10) / 10;

    points.push({
      examId: exam.id,
      shareCode: exam.shareCode,
      shortLabel: buildCompactExamLabel(exam),
      title: exam.title,
      subject: exam.subject,
      participantCount: scores.length,
      averageScore,
      highestScore,
      lowestScore,
    });
  }

  return points;
}

export function buildItemDifficultyChartData(
  questions: ItemAnalysisQuestionStat[]
): ItemDifficultyChartPoint[] {
  return questions.map((q) => {
    const cleanPrompt = q.prompt.replace(/\s+/g, ' ').trim();
    const promptPreview =
      cleanPrompt.length > 68 ? `${cleanPrompt.slice(0, 66)}…` : cleanPrompt;
    return {
      label: `S${q.questionNumber}`,
      questionNumber: q.questionNumber,
      questionId: q.questionId,
      type: q.type,
      subject: q.subject,
      promptPreview,
      percentCorrect: q.totalAttempted > 0 ? q.percentCorrect : 0,
      correctCount: q.correctCount,
      wrongCount: q.wrongCount,
      ungradedCount: q.ungradedCount,
      totalAttempted: q.totalAttempted,
      difficultyLabel: q.difficultyLabel,
      fill: DIFFICULTY_COLORS[q.difficultyLabel],
    };
  });
}

export function buildDifficultySummaryData(
  questions: ItemAnalysisQuestionStat[]
): DifficultySummaryPoint[] {
  const counts: Record<'Mudah' | 'Sedang' | 'Sukar' | 'Belum Dinilai', number> = {
    Mudah: 0,
    Sedang: 0,
    Sukar: 0,
    'Belum Dinilai': 0,
  };

  for (const q of questions) {
    counts[q.difficultyLabel] += 1;
  }

  const total = questions.length;
  const defs: Array<{
    category: 'Mudah' | 'Sedang' | 'Sukar' | 'Belum Dinilai';
    rangeLabel: string;
  }> = [
    { category: 'Mudah', rangeLabel: '≥ 70% benar' },
    { category: 'Sedang', rangeLabel: '30–69% benar' },
    { category: 'Sukar', rangeLabel: '< 30% benar' },
    { category: 'Belum Dinilai', rangeLabel: 'Menunggu nilai' },
  ];

  return defs
    .filter((d) => d.category !== 'Belum Dinilai' || counts['Belum Dinilai'] > 0)
    .map((d) => ({
      category: d.category,
      rangeLabel: d.rangeLabel,
      count: counts[d.category],
      percentage: total > 0 ? Math.round((counts[d.category] / total) * 1000) / 10 : 0,
      fill: DIFFICULTY_COLORS[d.category],
    }));
}

export function buildScoreDistributionChartData(
  submissions: StudentSubmission[],
  examId?: string
): ScoreDistributionBucket[] {
  const filtered = examId
    ? submissions.filter((s) => s.examId === examId)
    : submissions;
  const scores = filtered
    .map(getEffectiveSubmissionScore)
    .filter((n): n is number => n !== null);

  const buckets = [
    { range: '0–49', label: 'Perlu Bimbingan', min: 0, max: 49.999, fill: '#DC2626', count: 0 },
    { range: '50–69', label: 'Cukup', min: 50, max: 69.999, fill: '#D97706', count: 0 },
    { range: '70–84', label: 'Baik', min: 70, max: 84.999, fill: '#0369A1', count: 0 },
    { range: '85–100', label: 'Sangat Baik', min: 85, max: 100.001, fill: '#16A34A', count: 0 },
  ];

  for (const score of scores) {
    const clamped = Math.max(0, Math.min(100, score));
    const bucket = buckets.find((b) => clamped >= b.min && clamped <= b.max);
    if (bucket) bucket.count += 1;
  }

  const total = scores.length;
  return buckets.map((b) => ({
    range: b.range,
    label: b.label,
    count: b.count,
    percentage: total > 0 ? Math.round((b.count / total) * 1000) / 10 : 0,
    fill: b.fill,
  }));
}
