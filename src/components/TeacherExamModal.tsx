import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import {
  STANDARD_SUBJECTS,
  type AssessmentType,
  type CountsByType,
  type ExamPackage,
  type ParsedWordQuestion,
  type Question,
  type QuestionType,
  type ScoringMode,
} from '../types/exam';
import { QUESTION_TYPE_LABELS } from '../utils/examScoring';

interface TeacherExamModalProps {
  initialExam?: ExamPackage | null;
  initialSourceMode?: 'bank' | 'word';
  authToken?: string;
  allQuestions: Question[];
  onClose: () => void;
  onSave: (payload: Partial<ExamPackage>, editId?: string) => Promise<void>;
  onAutoSave?: (payload: Partial<ExamPackage>, editId: string) => Promise<void>;
  onWordExamCreated?: (result: { exam: ExamPackage; questionCount: number }) => void;
}

const ASSESSMENT_TYPES: AssessmentType[] = [
  'ASAS Ganjil',
  'Simulasi TKA',
  'Latihan Harian',
  'Tryout Terpadu',
];

function deriveExamTitleFromFileName(fileName: string): string {
  const base = fileName
    .replace(/\.docx?$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return 'Paket Ujian Word';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export const TeacherExamModal: React.FC<TeacherExamModalProps> = ({
  initialExam,
  initialSourceMode = 'bank',
  authToken = '',
  allQuestions,
  onClose,
  onSave,
  onAutoSave,
  onWordExamCreated,
}) => {
  const [activeExam, setActiveExam] = useState<ExamPackage | null>(initialExam || null);
  const [sourceMode, setSourceMode] = useState<'bank' | 'word'>(
    initialExam ? 'bank' : initialSourceMode
  );

  const [title, setTitle] = useState(initialExam?.title || '');
  const [subject, setSubject] = useState<string>(initialExam?.subject || 'IPAS');
  const [customSubject, setCustomSubject] = useState('');
  const [assessmentType, setAssessmentType] = useState<AssessmentType>(
    initialExam?.assessmentType || 'Latihan Harian'
  );
  const [durationMinutes, setDurationMinutes] = useState(
    initialExam?.durationMinutes ?? 60
  );
  const [token, setToken] = useState(initialExam?.token || '');
  const [selectionMode, setSelectionMode] = useState<'auto' | 'manual'>(
    initialExam?.selectionMode || 'auto'
  );
  const [countsByType, setCountsByType] = useState<CountsByType>(
    initialExam?.countsByType || {
      pg: 10,
      pg_kompleks: 0,
      benar_salah: 0,
      isian_singkat: 0,
      uraian: 2,
    }
  );
  const [manualIds, setManualIds] = useState<string[]>(initialExam?.questionIds || []);
  const [shuffleQuestions, setShuffleQuestions] = useState(
    initialExam?.shuffleQuestions ?? false
  );
  const [shuffleOptions, setShuffleOptions] = useState(
    initialExam?.shuffleOptions ?? false
  );
  const [showResultsToStudent, setShowResultsToStudent] = useState(
    initialExam?.showResultsToStudent ?? true
  );
  const [isActive, setIsActive] = useState(initialExam?.isActive ?? true);
  const [scoringMode, setScoringMode] = useState<ScoringMode>(
    initialExam?.scoringMode || 'weighted_split'
  );
  const [objectiveWeightPercent, setObjectiveWeightPercent] = useState<number>(
    initialExam?.objectiveWeightPercent ?? 60
  );
  const [essayWeightPercent, setEssayWeightPercent] = useState<number>(
    initialExam?.essayWeightPercent ?? 40
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>(
    initialExam ? 'saved' : 'idle'
  );

  // Word upload & instant creation state
  const [wordUploading, setWordUploading] = useState(false);
  const [wordStepText, setWordStepText] = useState('');
  const [wordDragging, setWordDragging] = useState(false);
  const [createdWordQuestions, setCreatedWordQuestions] = useState<Question[]>([]);
  const [wordCreatedSummary, setWordCreatedSummary] = useState<{
    fileName: string;
    questionCount: number;
    warningCount: number;
    countsByType: CountsByType;
  } | null>(null);
  const wordInputRef = useRef<HTMLInputElement | null>(null);
  const lastSavedSigRef = useRef<string>('');

  const resolvedSubject =
    subject === '__CUSTOM__' ? customSubject.trim() || 'Umum' : subject;

  const mergedQuestions = useMemo(() => {
    if (createdWordQuestions.length === 0) return allQuestions;
    const seen = new Set(allQuestions.map((q) => q.id));
    const extras = createdWordQuestions.filter((q) => !seen.has(q.id));
    return [...extras, ...allQuestions];
  }, [allQuestions, createdWordQuestions]);

  const availableSubjects = useMemo(() => {
    const set = new Set([...STANDARD_SUBJECTS, ...mergedQuestions.map((q) => q.subject)]);
    return ['Campuran', ...Array.from(set)];
  }, [mergedQuestions]);

  const subjectQuestions = useMemo(() => {
    return resolvedSubject === 'Campuran'
      ? mergedQuestions
      : mergedQuestions.filter((q) => q.subject === resolvedSubject);
  }, [mergedQuestions, resolvedSubject]);

  const availableCounts = useMemo(() => {
    const map: CountsByType = {
      pg: 0,
      pg_kompleks: 0,
      benar_salah: 0,
      isian_singkat: 0,
      uraian: 0,
    };
    for (const q of subjectQuestions) {
      map[q.type] = (map[q.type] || 0) + 1;
    }
    return map;
  }, [subjectQuestions]);

  const totalAutoSelected = useMemo(() => {
    return (Object.keys(countsByType) as QuestionType[]).reduce(
      (sum, t) => sum + Math.min(countsByType[t] || 0, availableCounts[t] || 0),
      0
    );
  }, [countsByType, availableCounts]);

  const currentPayload = useMemo<Partial<ExamPackage>>(
    () => ({
      title: title.trim(),
      subject: resolvedSubject,
      assessmentType,
      durationMinutes: Number(durationMinutes) || 60,
      token: token.trim().toUpperCase(),
      selectionMode,
      countsByType,
      questionIds: manualIds,
      shuffleQuestions,
      shuffleOptions,
      showResultsToStudent,
      isActive,
      scoringMode,
      objectiveWeightPercent,
      essayWeightPercent,
    }),
    [
      title,
      resolvedSubject,
      assessmentType,
      durationMinutes,
      token,
      selectionMode,
      countsByType,
      manualIds,
      shuffleQuestions,
      shuffleOptions,
      showResultsToStudent,
      isActive,
      scoringMode,
      objectiveWeightPercent,
      essayWeightPercent,
    ]
  );

  useEffect(() => {
    if (!activeExam) return;
    if (!lastSavedSigRef.current) {
      lastSavedSigRef.current = JSON.stringify({
        title: activeExam.title || '',
        subject: activeExam.subject || 'IPAS',
        assessmentType: activeExam.assessmentType || 'Latihan Harian',
        durationMinutes: activeExam.durationMinutes ?? 60,
        token: (activeExam.token || '').trim().toUpperCase(),
        selectionMode: activeExam.selectionMode || 'auto',
        countsByType: activeExam.countsByType,
        questionIds: activeExam.questionIds || [],
        shuffleQuestions: activeExam.shuffleQuestions ?? false,
        shuffleOptions: activeExam.shuffleOptions ?? false,
        showResultsToStudent: activeExam.showResultsToStudent ?? true,
        isActive: activeExam.isActive ?? true,
        scoringMode: activeExam.scoringMode || 'weighted_split',
        objectiveWeightPercent: activeExam.objectiveWeightPercent ?? 60,
        essayWeightPercent: activeExam.essayWeightPercent ?? 40,
      });
    }
  }, [activeExam]);

  useEffect(() => {
    if (!activeExam?.id || !onAutoSave) return;
    if (!title.trim()) return;
    if (selectionMode === 'auto' && totalAutoSelected === 0) return;
    if (selectionMode === 'manual' && manualIds.length === 0) return;

    const nextSig = JSON.stringify(currentPayload);
    if (!lastSavedSigRef.current || nextSig === lastSavedSigRef.current) return;

    const timer = window.setTimeout(async () => {
      setAutoSaveState('saving');
      try {
        await onAutoSave(currentPayload, activeExam.id);
        lastSavedSigRef.current = nextSig;
        setAutoSaveState('saved');
      } catch {
        setAutoSaveState('error');
      }
    }, 700);

    return () => window.clearTimeout(timer);
  }, [
    activeExam,
    onAutoSave,
    title,
    selectionMode,
    totalAutoSelected,
    manualIds.length,
    currentPayload,
  ]);

  const handleDownloadWordTemplate = async () => {
    setError('');
    try {
      const res = await fetch('/api/teacher/questions/word-template', {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (!res.ok) {
        setError('Gagal mengunduh template Word.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'template-bank-soal-tka-sd.docx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setError('Gagal mengunduh template Word.');
    }
  };

  const handleWordFileUpload = async (file: File | null) => {
    if (!file || wordUploading) return;
    setError('');

    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.doc')) {
      setError(
        'Format .doc lama belum didukung langsung. Simpan ulang file di Microsoft Word sebagai format .docx lalu unggah kembali.'
      );
      return;
    }
    if (!lowerName.endsWith('.docx')) {
      setError('Hanya file Microsoft Word berformat .docx yang didukung.');
      return;
    }

    setWordUploading(true);
    setWordStepText('Membaca dan memvalidasi soal dari file Word...');
    try {
      const targetSubject = resolvedSubject === 'Campuran' ? 'IPAS' : resolvedSubject;
      const formData = new FormData();
      formData.append('file', file);
      formData.append('subject', targetSubject);

      const authHeaders: Record<string, string> = authToken
        ? { Authorization: `Bearer ${authToken}` }
        : {};

      const parseRes = await fetch('/api/teacher/questions/parse-word', {
        method: 'POST',
        headers: authHeaders,
        body: formData,
      });
      const parseData = await parseRes.json();
      if (!parseRes.ok) {
        setError(parseData.error || 'Gagal membaca file Word.');
        return;
      }

      const parsed: ParsedWordQuestion[] = parseData.questions || [];
      if (parsed.length === 0) {
        setError('Tidak ditemukan butir soal bernomor di dalam file Word.');
        return;
      }

      setWordStepText(`Menyimpan ${parsed.length} soal ke Bank Soal...`);
      const payloadQuestions: Array<Partial<Question>> = parsed.map((it) => ({
        subject: it.subject?.trim() || targetSubject,
        type: it.type,
        prompt: it.prompt.trim(),
        passage: it.passage?.trim() || undefined,
        tableData: it.tableData,
        options: it.options,
        correctAnswer: it.correctAnswer,
        rubric: it.rubric?.trim() || undefined,
        maxScore:
          Number(it.maxScore) > 0 ? Number(it.maxScore) : it.type === 'uraian' ? 4 : 1,
        weight: Number(it.weight) > 0 ? Number(it.weight) : 1,
      }));

      const bulkRes = await fetch('/api/teacher/questions/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          subject: targetSubject,
          questions: payloadQuestions,
        }),
      });
      const bulkData = await bulkRes.json();
      if (!bulkRes.ok) {
        setError(bulkData.error || 'Naskah terbaca namun gagal menyimpan soal.');
        return;
      }

      const createdQuestions = (bulkData.questions || []) as Question[];
      const createdIds = createdQuestions.map((q) => q.id);
      if (createdIds.length === 0) {
        setError('Tidak ada soal valid yang tersimpan dari file Word.');
        return;
      }

      const resolvedTitle = title.trim() || deriveExamTitleFromFileName(file.name);
      const examSubject =
        resolvedSubject === 'Campuran'
          ? 'Campuran'
          : createdQuestions[0]?.subject || targetSubject;

      setWordStepText('Menyimpan paket ujian baru...');
      const examPayload: Partial<ExamPackage> = {
        title: resolvedTitle,
        subject: examSubject,
        assessmentType,
        durationMinutes: Math.max(5, Math.min(180, Number(durationMinutes) || 60)),
        token: token.trim().toUpperCase(),
        selectionMode: 'manual',
        questionIds: createdIds,
        shuffleQuestions,
        shuffleOptions,
        showResultsToStudent,
        isActive,
        scoringMode,
        objectiveWeightPercent,
        essayWeightPercent,
      };

      const examRes = await fetch('/api/teacher/exams', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify(examPayload),
      });
      const examData = await examRes.json();
      if (!examRes.ok || !examData.exam) {
        setError(examData.error || 'Soal tersimpan, namun gagal membuat paket ujian.');
        return;
      }

      const createdExam = examData.exam as ExamPackage;
      setCreatedWordQuestions(createdQuestions);
      setTitle(createdExam.title);
      setSubject(createdExam.subject);
      setSelectionMode('manual');
      setManualIds(createdExam.questionIds);
      setCountsByType(createdExam.countsByType);
      lastSavedSigRef.current = JSON.stringify({
        title: createdExam.title || '',
        subject: createdExam.subject || 'IPAS',
        assessmentType: createdExam.assessmentType || 'Latihan Harian',
        durationMinutes: createdExam.durationMinutes ?? 60,
        token: (createdExam.token || '').trim().toUpperCase(),
        selectionMode: 'manual',
        countsByType: createdExam.countsByType,
        questionIds: createdExam.questionIds || [],
        shuffleQuestions: createdExam.shuffleQuestions ?? false,
        shuffleOptions: createdExam.shuffleOptions ?? false,
        showResultsToStudent: createdExam.showResultsToStudent ?? true,
        isActive: createdExam.isActive ?? true,
        scoringMode: createdExam.scoringMode || 'weighted_split',
        objectiveWeightPercent: createdExam.objectiveWeightPercent ?? 60,
        essayWeightPercent: createdExam.essayWeightPercent ?? 40,
      });
      setAutoSaveState('saved');
      setActiveExam(createdExam);
      setSourceMode('bank');
      setWordCreatedSummary({
        fileName: file.name,
        questionCount: createdQuestions.length,
        warningCount: parsed.filter((item) => Boolean(item.warning)).length,
        countsByType: createdExam.countsByType,
      });
      onWordExamCreated?.({
        exam: createdExam,
        questionCount: createdQuestions.length,
      });
    } catch {
      setError('Terjadi kesalahan saat mengunggah file Word.');
    } finally {
      setWordUploading(false);
      setWordStepText('');
      if (wordInputRef.current) {
        wordInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Judul paket ujian wajib diisi.');
      return;
    }
    if (selectionMode === 'auto' && totalAutoSelected === 0) {
      setError('Pilih minimal 1 soal dari bentuk soal yang tersedia.');
      return;
    }
    if (selectionMode === 'manual' && manualIds.length === 0) {
      setError('Centang minimal 1 soal pada mode pilih manual.');
      return;
    }

    setSaving(true);
    try {
      await onSave(currentPayload, activeExam?.id);
      lastSavedSigRef.current = JSON.stringify(currentPayload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan paket ujian.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-6 my-8 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 id="exam-modal-title" className="text-lg font-bold text-slate-900">
              {activeExam ? 'Kelola Paket Ujian' : 'Buat Paket Ujian & Link Siswa'}
            </h2>
            {activeExam && onAutoSave && (
              <div className="mt-1 text-xs flex items-center gap-1">
                {autoSaveState === 'saving' ? (
                  <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Menyimpan perubahan otomatis...</span>
                  </span>
                ) : autoSaveState === 'error' ? (
                  <span className="text-red-600 font-medium">Gagal menyimpan perubahan otomatis</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Perubahan paket ujian tersimpan otomatis</span>
                  </span>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label="Tutup modal paket ujian"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Creation Mode Switcher when creating a brand new exam package */}
        {!activeExam && (
          <div className="mt-4 grid grid-cols-2 gap-2 p-1 bg-slate-100 border border-slate-200 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setSourceMode('bank');
                setError('');
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                sourceMode === 'bank'
                  ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dari Bank Soal
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceMode('word');
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                sourceMode === 'word'
                  ? 'bg-white text-sky-800 border border-sky-200 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload File Word (.docx)</span>
            </button>
          </div>
        )}

        {wordCreatedSummary && activeExam && (
          <div
            role="status"
            className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="min-w-0 text-xs text-emerald-950 space-y-1">
                <div className="font-bold text-sm text-emerald-900">
                  Paket ujian baru langsung dibuat &amp; tersimpan!
                </div>
                <p>
                  File <span className="font-mono font-semibold">{wordCreatedSummary.fileName}</span>{' '}
                  berhasil diimpor ({wordCreatedSummary.questionCount} soal tersimpan ke Bank Soal dan
                  terpasang ke paket ujian ini, kode paket{' '}
                  <span className="font-mono font-bold">{activeExam.shareCode}</span>).
                </p>
                {wordCreatedSummary.warningCount > 0 && (
                  <p className="text-amber-800 font-medium">
                    Catatan: {wordCreatedSummary.warningCount} soal memiliki kunci jawaban kosong dan
                    menggunakan nilai default — silakan tinjau di Bank Soal bila perlu.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="exam-title" className="block text-xs font-semibold text-slate-700 mb-1">
              {sourceMode === 'word' && !activeExam
                ? 'Judul Paket Ujian (Opsional — otomatis dari nama file Word jika kosong)'
                : 'Judul Paket Ujian / Latihan'}
            </label>
            <input
              id="exam-title"
              type="text"
              required={sourceMode === 'bank' || Boolean(activeExam)}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                sourceMode === 'word' && !activeExam
                  ? 'Kosongkan untuk pakai nama file Word, atau tulis judul paket...'
                  : 'Contoh: Latihan Persiapan ASAS IPAS Kelas V'
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exam-subject" className="block text-xs font-semibold text-slate-700 mb-1">
                Mata Pelajaran
              </label>
              <select
                id="exam-subject"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setManualIds([]);
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {availableSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
                {!activeExam && sourceMode === 'word' && (
                  <option value="__CUSTOM__">+ Mata Pelajaran Lainnya...</option>
                )}
              </select>
              {subject === '__CUSTOM__' && (
                <input
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="Tulis nama mata pelajaran..."
                  className="mt-2 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              )}
            </div>
            <div>
              <label htmlFor="exam-kind" className="block text-xs font-semibold text-slate-700 mb-1">
                Jenis Asesmen
              </label>
              <select
                id="exam-kind"
                value={assessmentType}
                onChange={(e) => setAssessmentType(e.target.value as AssessmentType)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {ASSESSMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exam-duration" className="block text-xs font-semibold text-slate-700 mb-1">
                Durasi Pengerjaan (Menit)
              </label>
              <input
                id="exam-duration"
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="exam-token" className="block text-xs font-semibold text-slate-700 mb-1">
                Token Masuk (Opsional — kosongkan jika tanpa token)
              </label>
              <input
                id="exam-token"
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value.toUpperCase())}
                placeholder="Contoh: SD2026"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono uppercase"
              />
            </div>
          </div>

          {/* Either Word Upload Dropzone OR Question Selection from Bank */}
          {!activeExam && sourceMode === 'word' ? (
            <div className="p-4 bg-sky-50/70 border border-sky-200 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Unggah Naskah Soal Word (.docx)
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Setelah file dipilih, soal otomatis disimpan ke Bank Soal dan langsung dibuat sebagai paket ujian baru.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadWordTemplate()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-sky-300 hover:bg-sky-50 text-sky-800 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Template (.docx)</span>
                </button>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
                <div className="font-semibold text-slate-900">Ringkasan Format yang Didukung:</div>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                  <li>
                    Awali setiap butir dengan nomor (<code className="font-mono">1.</code>, <code className="font-mono">2.</code>, ...), opsi pilihan ganda dengan <code className="font-mono">A. B. C. D.</code>
                  </li>
                  <li>
                    Opsional tambahkan <code className="font-mono">Tipe: PG / PG Kompleks / Benar Salah / Isian Singkat / Uraian</code> dan <code className="font-mono">Kunci: ...</code>
                  </li>
                </ul>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setWordDragging(true);
                }}
                onDragLeave={() => setWordDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setWordDragging(false);
                  const dropped = e.dataTransfer.files?.[0] || null;
                  void handleWordFileUpload(dropped);
                }}
                className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
                  wordDragging
                    ? 'border-sky-600 bg-sky-100/70'
                    : 'border-sky-300 bg-white hover:border-sky-500'
                }`}
              >
                <input
                  ref={wordInputRef}
                  id="exam-word-file-input"
                  type="file"
                  accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  disabled={wordUploading}
                  onChange={(e) => void handleWordFileUpload(e.target.files?.[0] || null)}
                  className="sr-only"
                />
                {wordUploading ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 className="w-7 h-7 text-sky-700 animate-spin" />
                    <div className="text-sm font-semibold text-slate-900">{wordStepText}</div>
                    <div className="text-xs text-slate-500">Mohon tunggu sebentar...</div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <FileText className="w-8 h-8 text-sky-700" />
                    <div className="text-sm font-semibold text-slate-900">
                      Pilih atau seret file Word (.docx) ke sini
                    </div>
                    <p className="text-xs text-slate-500">
                      Paket ujian langsung terbuat dan tersimpan otomatis begitu file selesai diunggah.
                    </p>
                    <label
                      htmlFor="exam-word-file-input"
                      className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Pilih File Word (.docx)</span>
                    </label>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Question Form & Count Configuration */
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">
                  Pengaturan Bentuk & Jumlah Soal
                </span>
                <div className="flex items-center gap-1 p-0.5 bg-slate-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setSelectionMode('auto')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                      selectionMode === 'auto'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Atur Jumlah Otomatis
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectionMode('manual')}
                    className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                      selectionMode === 'manual'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Pilih Soal Manual
                  </button>
                </div>
              </div>

              {selectionMode === 'auto' ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((qType) => (
                      <div
                        key={qType}
                        className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2"
                      >
                        <div className="min-w-0">
                          <label
                            htmlFor={`count-${qType}`}
                            className="block text-xs font-semibold text-slate-800 truncate"
                          >
                            {QUESTION_TYPE_LABELS[qType]}
                          </label>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            Tersedia: {availableCounts[qType]} soal
                          </span>
                        </div>
                        <input
                          id={`count-${qType}`}
                          type="number"
                          min={0}
                          max={availableCounts[qType]}
                          value={countsByType[qType] || 0}
                          onChange={(e) =>
                            setCountsByType((prev) => ({
                              ...prev,
                              [qType]: Math.max(0, Number(e.target.value)),
                            }))
                          }
                          className="w-16 px-2 py-1 border border-slate-300 rounded-md text-sm text-right tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="text-xs font-semibold text-sky-800 tabular-nums">
                    Total soal terpilih: {totalAutoSelected} soal
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-slate-600 tabular-nums">
                    Terpilih: <strong>{manualIds.length}</strong> dari {subjectQuestions.length} soal tersedia
                  </div>
                  <div className="max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {subjectQuestions.map((q) => {
                      const checked = manualIds.includes(q.id);
                      return (
                        <label
                          key={q.id}
                          className="flex items-start gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setManualIds((prev) =>
                                prev.includes(q.id)
                                  ? prev.filter((id) => id !== q.id)
                                  : [...prev, q.id]
                              )
                            }
                            className="mt-0.5 accent-sky-700"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-500">
                              {q.subject} · {QUESTION_TYPE_LABELS[q.type]}
                            </div>
                            <div className="text-slate-800 line-clamp-2">{q.prompt}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Scoring Weight Configuration */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                Pengaturan Bobot Nilai Akhir Paket
              </span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setScoringMode('weighted_split')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                    scoringMode === 'weighted_split'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Persentase Bagian
                </button>
                <button
                  type="button"
                  onClick={() => setScoringMode('total_points')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                    scoringMode === 'total_points'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Total Skor × Bobot Soal
                </button>
              </div>
            </div>

            {scoringMode === 'weighted_split' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="obj-weight-pct" className="block text-xs font-semibold text-slate-700 mb-1">
                    Bobot Soal Objektif (%)
                  </label>
                  <input
                    id="obj-weight-pct"
                    type="number"
                    min={0}
                    max={100}
                    value={objectiveWeightPercent}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(100, Number(e.target.value)));
                      setObjectiveWeightPercent(val);
                      setEssayWeightPercent(100 - val);
                    }}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="essay-weight-pct" className="block text-xs font-semibold text-slate-700 mb-1">
                    Bobot Soal Uraian (%)
                  </label>
                  <input
                    id="essay-weight-pct"
                    type="number"
                    min={0}
                    max={100}
                    value={essayWeightPercent}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(100, Number(e.target.value)));
                      setEssayWeightPercent(val);
                      setObjectiveWeightPercent(100 - val);
                    }}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm tabular-nums"
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                Nilai akhir dihitung langsung dari jumlah (Skor Diperoleh × Bobot Soal) dibagi total poin maksimal seluruh butir soal.
              </p>
            )}
          </div>

          {/* Behavioral Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="accent-sky-700"
              />
              <span className="text-slate-700">Acak urutan soal</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
                className="accent-sky-700"
              />
              <span className="text-slate-700">Acak opsi pilihan ganda</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showResultsToStudent}
                onChange={(e) => setShowResultsToStudent(e.target.checked)}
                className="accent-sky-700"
              />
              <span className="text-slate-700">Tampilkan nilai &amp; pembahasan ke murid</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-sky-700"
              />
              <span className="text-slate-700">Aktif (dapat diakses murid)</span>
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {wordCreatedSummary ? 'Tutup' : 'Batal'}
            </button>
            {(!activeExam && sourceMode === 'word') ? null : (
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-lg text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {saving
                  ? 'Menyimpan...'
                  : wordCreatedSummary
                    ? 'Selesai & Tutup'
                    : 'Simpan Paket Ujian'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
