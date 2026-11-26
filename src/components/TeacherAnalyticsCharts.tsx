import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import type {
  ExamItemAnalysis,
  ExamPackage,
  StudentSubmission,
} from '../types/exam';
import {
  buildDifficultySummaryData,
  buildExamAverageChartData,
  buildItemDifficultyChartData,
  buildScoreDistributionChartData,
  type DifficultySummaryPoint,
  type ExamAverageChartPoint,
  type ItemDifficultyChartPoint,
  type ScoreDistributionBucket,
} from '../utils/teacherAnalytics';
import { QUESTION_TYPE_LABELS } from '../utils/examScoring';

interface ExamAverageScoreChartProps {
  exams: ExamPackage[];
  submissions: StudentSubmission[];
  selectedExamId?: string;
  onGoToExams?: () => void;
  onOpenFullAnalysis?: () => void;
}

interface CustomTooltipPayloadItem<T> {
  payload?: T;
  name?: string;
  value?: number;
}

function ExamAverageTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem<ExamAverageChartPoint>[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm text-xs space-y-1 max-w-[260px]">
      <div className="font-bold text-slate-900 leading-snug">{d.title}</div>
      <div className="text-slate-500">
        {d.subject} · {d.participantCount} Peserta
      </div>
      <div className="pt-1 border-t border-slate-100 space-y-0.5 tabular-nums font-mono">
        <div className="flex justify-between gap-4 text-sky-700 font-semibold">
          <span>Rata-Rata:</span>
          <span>{d.averageScore}</span>
        </div>
        <div className="flex justify-between gap-4 text-emerald-700">
          <span>Tertinggi:</span>
          <span>{d.highestScore}</span>
        </div>
        <div className="flex justify-between gap-4 text-red-700">
          <span>Terendah:</span>
          <span>{d.lowestScore}</span>
        </div>
      </div>
    </div>
  );
}

function ScoreDistributionTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem<ScoreDistributionBucket>[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm text-xs space-y-1">
      <div className="font-bold text-slate-900">
        Rentang Nilai {d.range} ({d.label})
      </div>
      <div className="text-slate-700 font-mono tabular-nums">
        {d.count} Siswa ({d.percentage}%)
      </div>
    </div>
  );
}

function ItemDifficultyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem<ItemDifficultyChartPoint>[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm text-xs space-y-1.5 max-w-[280px]">
      <div className="flex items-center justify-between gap-3">
        <span className="font-bold text-slate-900">
          Soal {d.questionNumber} ({QUESTION_TYPE_LABELS[d.type]})
        </span>
        <span
          className="font-bold"
          style={{ color: d.fill }}
        >
          {d.difficultyLabel}
        </span>
      </div>
      <p className="text-slate-600 leading-snug line-clamp-2">{d.promptPreview}</p>
      <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-3 font-mono tabular-nums">
        <span className="text-emerald-700 font-semibold">Benar: {d.correctCount}</span>
        <span className="text-red-700 font-semibold">Salah: {d.wrongCount}</span>
        <span className="text-slate-900 font-bold">
          {d.totalAttempted > 0 ? `${d.percentCorrect}%` : 'Belum dinilai'}
        </span>
      </div>
    </div>
  );
}

function DifficultySummaryTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem<DifficultySummaryPoint>[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm text-xs space-y-1">
      <div className="font-bold text-slate-900">
        Kategori {d.category} ({d.rangeLabel})
      </div>
      <div className="text-slate-700 font-mono tabular-nums">
        {d.count} Butir Soal ({d.percentage}%)
      </div>
    </div>
  );
}

export const ExamAverageScoreChart: React.FC<ExamAverageScoreChartProps> = ({
  exams,
  submissions,
  selectedExamId,
  onGoToExams,
  onOpenFullAnalysis,
}) => {
  const avgData = useMemo(
    () => buildExamAverageChartData(exams, submissions),
    [exams, submissions]
  );

  if (avgData.length === 0) {
    return (
      <section
        aria-label="Grafik Nilai Rata-Rata Siswa"
        className="bg-white border border-slate-200 rounded-xl p-6 text-center"
      >
        <BarChart3 className="w-8 h-8 text-slate-400 mx-auto" />
        <h2 className="mt-2.5 text-sm font-bold text-slate-900">
          Grafik Nilai Rata-Rata Siswa Belum Tersedia
        </h2>
        <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
          Statistik nilai rata-rata, tertinggi, dan terendah akan tampil otomatis setelah ada siswa yang mengumpulkan ujian.
        </p>
        {onGoToExams && (
          <button
            type="button"
            onClick={onGoToExams}
            className="mt-4 px-4 py-2 bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Bagikan Link Ujian ke Siswa
          </button>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="Grafik Nilai Rata-Rata Siswa"
      className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Grafik Statistik Nilai Rata-Rata Siswa per Paket Ujian
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Perbandingan nilai rata-rata, nilai tertinggi, dan nilai terendah seluruh peserta ujian.
          </p>
        </div>
        {onOpenFullAnalysis && (
          <button
            type="button"
            onClick={onOpenFullAnalysis}
            className="px-3.5 py-1.5 border border-sky-700 text-sky-800 hover:bg-sky-50 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lihat Tingkat Kesulitan Soal
          </button>
        )}
      </div>

      <div className="h-68 w-full min-w-0" data-testid="chart-exam-averages">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={avgData}
            margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
            barGap={4}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="shortLabel"
              tick={{ fill: '#475569', fontSize: 12 }}
              axisLine={{ stroke: '#cbd5e1' }}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              tick={{ fill: '#475569', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={36}
            />
            <Tooltip content={<ExamAverageTooltip />} />
            <Legend
              wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
            />
            <ReferenceLine
              y={70}
              stroke="#64748b"
              strokeDasharray="4 4"
              label={{
                value: 'Target 70',
                position: 'insideTopRight',
                fill: '#475569',
                fontSize: 11,
              }}
            />
            <Bar
              dataKey="averageScore"
              name="Rata-Rata"
              fill="#0369a1"
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
            >
              {avgData.map((entry) => (
                <Cell
                  key={entry.examId}
                  fill={entry.examId === selectedExamId ? '#0369a1' : '#0284c7'}
                />
              ))}
            </Bar>
            <Bar
              dataKey="highestScore"
              name="Tertinggi"
              fill="#16a34a"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
            <Bar
              dataKey="lowestScore"
              name="Terendah"
              fill="#f59e0b"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};

interface TeacherEvaluationChartsGridProps {
  exams: ExamPackage[];
  submissions: StudentSubmission[];
  analysis: ExamItemAnalysis;
  onGoToExams?: () => void;
}

export const TeacherEvaluationChartsGrid: React.FC<TeacherEvaluationChartsGridProps> = ({
  exams,
  submissions,
  analysis,
  onGoToExams,
}) => {
  const [scoreChartView, setScoreChartView] = useState<'exam_comparison' | 'score_distribution'>(
    'exam_comparison'
  );
  const [difficultyView, setDifficultyView] = useState<'per_item' | 'hardest_only' | 'summary'>(
    'per_item'
  );

  const avgExamData = useMemo(
    () => buildExamAverageChartData(exams, submissions),
    [exams, submissions]
  );

  const distributionData = useMemo(
    () => buildScoreDistributionChartData(submissions, analysis.exam.id),
    [submissions, analysis.exam.id]
  );

  const itemDifficultyAll = useMemo(
    () => buildItemDifficultyChartData(analysis.questions),
    [analysis.questions]
  );

  const difficultySummary = useMemo(
    () => buildDifficultySummaryData(analysis.questions),
    [analysis.questions]
  );

  const filteredItemDifficulty = useMemo(() => {
    if (difficultyView === 'hardest_only') {
      return itemDifficultyAll.filter(
        (d) => d.difficultyLabel === 'Sukar' || d.difficultyLabel === 'Sedang'
      );
    }
    return itemDifficultyAll;
  }, [difficultyView, itemDifficultyAll]);

  const hasSubmissionsForSelected = analysis.studentRows.length > 0;
  const hasAnySubmissions = avgExamData.length > 0;

  if (!hasAnySubmissions && !hasSubmissionsForSelected) {
    return (
      <section
        aria-label="Grafik Evaluasi Hasil Ujian"
        className="bg-white border border-slate-200 rounded-xl p-8 text-center"
      >
        <BarChart3 className="w-9 h-9 text-slate-400 mx-auto" />
        <h2 className="mt-3 text-base font-bold text-slate-900">
          Grafik Nilai Rata-Rata &amp; Tingkat Kesulitan Soal
        </h2>
        <p className="mt-1 text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
          Belum ada jawaban murid yang masuk. Begitu siswa mulai mengerjakan dan mengumpulkan ujian, grafik nilai rata-rata per paket ujian, sebaran nilai, serta grafik tingkat kesulitan tiap butir soal akan muncul otomatis di sini.
        </p>
        {onGoToExams && (
          <button
            type="button"
            onClick={onGoToExams}
            className="mt-4 px-4 py-2 bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Buka Paket Ujian &amp; Link
          </button>
        )}
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
      {/* Left Chart: Average Student Scores & Distribution */}
      <section
        aria-label="Grafik Statistik Nilai Rata-Rata Siswa"
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Statistik Nilai Rata-Rata Siswa
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {scoreChartView === 'exam_comparison'
                ? 'Rata-rata, nilai tertinggi, dan nilai terendah antar paket ujian.'
                : `Sebaran nilai peserta pada paket ${analysis.exam.title}.`}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Mode Grafik Nilai"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scoreChartView === 'exam_comparison'}
              onClick={() => setScoreChartView('exam_comparison')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                scoreChartView === 'exam_comparison'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per Paket Ujian
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scoreChartView === 'score_distribution'}
              onClick={() => setScoreChartView('score_distribution')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                scoreChartView === 'score_distribution'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sebaran Nilai
            </button>
          </div>
        </div>

        <div className="h-72 w-full min-w-0" data-testid="chart-student-scores">
          {scoreChartView === 'exam_comparison' ? (
            avgExamData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Belum ada nilai siswa yang tercatat.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={avgExamData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
                  barGap={3}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fill: '#475569', fontSize: 11 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: '#475569', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={32}
                  />
                  <Tooltip content={<ExamAverageTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                  <ReferenceLine y={70} stroke="#64748b" strokeDasharray="4 4" />
                  <Bar
                    dataKey="averageScore"
                    name="Rata-Rata"
                    fill="#0369a1"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                  />
                  <Bar
                    dataKey="highestScore"
                    name="Tertinggi"
                    fill="#16a34a"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                  <Bar
                    dataKey="lowestScore"
                    name="Terendah"
                    fill="#f59e0b"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            )
          ) : !hasSubmissionsForSelected ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              Belum ada peserta pada paket ujian ini.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={distributionData}
                margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="range"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={32}
                />
                <Tooltip content={<ScoreDistributionTooltip />} />
                <Bar
                  dataKey="count"
                  name="Jumlah Siswa"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                >
                  {distributionData.map((b) => (
                    <Cell key={b.range} fill={b.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
          <span>
            Paket dipilih: <strong className="text-slate-900">{analysis.exam.shareCode}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Rata-rata:{' '}
            <strong className="text-sky-700 font-mono">
              {analysis.summary.averageScore !== null ? analysis.summary.averageScore : '-'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Rentang:{' '}
            <strong className="font-mono text-slate-800">
              {analysis.summary.lowestScore ?? '-'} – {analysis.summary.highestScore ?? '-'}
            </strong>
          </span>
        </div>
      </section>

      {/* Right Chart: Item Difficulty Level */}
      <section
        aria-label="Grafik Tingkat Kesulitan Soal"
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Tingkat Kesulitan Soal (% Jawaban Benar)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hijau = Mudah (≥70%) · Biru = Sedang (30–69%) · Merah = Sukar (&lt;30%)
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Mode Grafik Kesulitan Soal"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={difficultyView === 'per_item'}
              onClick={() => setDifficultyView('per_item')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                difficultyView === 'per_item'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per Butir
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={difficultyView === 'hardest_only'}
              onClick={() => setDifficultyView('hardest_only')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                difficultyView === 'hardest_only'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Perlu Evaluasi
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={difficultyView === 'summary'}
              onClick={() => setDifficultyView('summary')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                difficultyView === 'summary'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ringkasan
            </button>
          </div>
        </div>

        <div className="h-72 w-full min-w-0" data-testid="chart-item-difficulty">
          {!hasSubmissionsForSelected ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              Belum ada peserta pada paket ujian ini untuk mengukur tingkat kesulitan soal.
            </div>
          ) : difficultyView === 'summary' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={difficultySummary}
                margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="category"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={32}
                />
                <Tooltip content={<DifficultySummaryTooltip />} />
                <Bar
                  dataKey="count"
                  name="Jumlah Soal"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={52}
                >
                  {difficultySummary.map((entry) => (
                    <Cell key={entry.category} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : filteredItemDifficulty.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-emerald-700 font-medium">
              Semua butir soal pada paket ini tergolong Mudah (≥ 70% benar).
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={filteredItemDifficulty}
                margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                  interval={filteredItemDifficulty.length > 16 ? 1 : 0}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={38}
                />
                <Tooltip content={<ItemDifficultyTooltip />} />
                <ReferenceLine y={70} stroke="#16a34a" strokeDasharray="4 4" />
                <ReferenceLine y={30} stroke="#dc2626" strokeDasharray="4 4" />
                <Bar
                  dataKey="percentCorrect"
                  name="% Siswa Benar"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                >
                  {filteredItemDifficulty.map((entry) => (
                    <Cell key={entry.questionId} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
          {difficultySummary.map((item, idx) => (
            <React.Fragment key={item.category}>
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span>
                <span className="font-semibold" style={{ color: item.fill }}>
                  {item.category}
                </span>
                {': '}
                <strong className="font-mono text-slate-900">{item.count} soal</strong>
              </span>
            </React.Fragment>
          ))}
        </div>
      </section>
    </div>
  );
};
