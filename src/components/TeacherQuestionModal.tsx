import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Trash2, X } from 'lucide-react';
import {
  STANDARD_SUBJECTS,
  type Question,
  type QuestionOption,
  type QuestionType,
} from '../types/exam';
import { QUESTION_TYPE_LABELS } from '../utils/examScoring';
import {
  serializeQuestionPayload,
  validateQuestionDraft,
} from '../utils/questionDraft';

interface TeacherQuestionModalProps {
  initialQuestion?: Question | null;
  onClose: () => void;
  onSave: (payload: Partial<Question>, editId?: string) => Promise<Question | void>;
  onDelete?: (id: string) => Promise<void>;
}

const DEFAULT_OPTIONS: QuestionOption[] = [
  { id: 'A', text: '' },
  { id: 'B', text: '' },
  { id: 'C', text: '' },
  { id: 'D', text: '' },
];

const NEW_QUESTION_DRAFT_KEY = 'tka_draft_new_question';

interface SavedFormDraft {
  subject: string;
  customSubject: string;
  type: QuestionType;
  prompt: string;
  passage: string;
  options: QuestionOption[];
  singleKey: string;
  complexKeys: string[];
  rubric: string;
  maxScore: number;
  weight: number;
}

function readStoredNewDraft(): Partial<SavedFormDraft> | null {
  try {
    const raw = window.localStorage.getItem(NEW_QUESTION_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<SavedFormDraft>;
  } catch {
    return null;
  }
}

export const TeacherQuestionModal: React.FC<TeacherQuestionModalProps> = ({
  initialQuestion,
  onClose,
  onSave,
  onDelete,
}) => {
  const restoredDraft = useMemo(
    () => (initialQuestion ? null : readStoredNewDraft()),
    [initialQuestion]
  );

  const [subject, setSubject] = useState(
    initialQuestion?.subject || restoredDraft?.subject || 'IPAS'
  );
  const [customSubject, setCustomSubject] = useState(
    initialQuestion?.subject && !STANDARD_SUBJECTS.includes(initialQuestion.subject)
      ? initialQuestion.subject
      : restoredDraft?.customSubject || ''
  );
  const [type, setType] = useState<QuestionType>(
    initialQuestion?.type || restoredDraft?.type || 'pg'
  );
  const [prompt, setPrompt] = useState(initialQuestion?.prompt || restoredDraft?.prompt || '');
  const [passage, setPassage] = useState(initialQuestion?.passage || restoredDraft?.passage || '');
  const [options, setOptions] = useState<QuestionOption[]>(
    initialQuestion?.options && initialQuestion.options.length > 0
      ? initialQuestion.options
      : restoredDraft?.options && restoredDraft.options.length > 0
        ? restoredDraft.options
        : DEFAULT_OPTIONS
  );
  const [singleKey, setSingleKey] = useState<string>(
    typeof initialQuestion?.correctAnswer === 'string'
      ? initialQuestion.correctAnswer
      : restoredDraft?.singleKey ?? 'A'
  );
  const [complexKeys, setComplexKeys] = useState<string[]>(
    Array.isArray(initialQuestion?.correctAnswer)
      ? initialQuestion.correctAnswer
      : restoredDraft?.complexKeys || ['A', 'B']
  );
  const [rubric, setRubric] = useState(initialQuestion?.rubric || restoredDraft?.rubric || '');
  const [maxScore, setMaxScore] = useState<number>(
    initialQuestion?.maxScore ??
      restoredDraft?.maxScore ??
      (initialQuestion?.type === 'uraian' ? 4 : 1)
  );
  const [weight, setWeight] = useState<number>(
    initialQuestion?.weight ?? restoredDraft?.weight ?? 1
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<
    'idle' | 'saving' | 'saved' | 'incomplete' | 'error'
  >(initialQuestion ? 'saved' : 'idle');

  const persistedIdRef = useRef<string | undefined>(initialQuestion?.id);
  const initialSig = useMemo(() => {
    if (!initialQuestion) return '';
    return serializeQuestionPayload({
      subject: initialQuestion.subject,
      type: initialQuestion.type,
      prompt: initialQuestion.prompt,
      passage: initialQuestion.passage,
      options: initialQuestion.options,
      correctAnswer: initialQuestion.correctAnswer,
      rubric: initialQuestion.rubric,
      maxScore: initialQuestion.maxScore ?? (initialQuestion.type === 'uraian' ? 4 : 1),
      weight: initialQuestion.weight ?? 1,
    });
  }, [initialQuestion]);
  const lastSavedSigRef = useRef<string>(initialSig);
  const saveInFlightRef = useRef<Promise<void> | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const currentValidation = useMemo(
    () =>
      validateQuestionDraft({
        subject,
        customSubject,
        type,
        prompt,
        passage,
        options,
        singleKey,
        complexKeys,
        rubric,
        maxScore,
        weight,
      }),
    [
      subject,
      customSubject,
      type,
      prompt,
      passage,
      options,
      singleKey,
      complexKeys,
      rubric,
      maxScore,
      weight,
    ]
  );

  // Persist local draft if new question is not yet persisted to server
  useEffect(() => {
    if (persistedIdRef.current) return;
    if (!prompt && !passage && options.every((o) => !o.text)) return;
    try {
      const snapshot: SavedFormDraft = {
        subject,
        customSubject,
        type,
        prompt,
        passage,
        options,
        singleKey,
        complexKeys,
        rubric,
        maxScore,
        weight,
      };
      window.localStorage.setItem(NEW_QUESTION_DRAFT_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    subject,
    customSubject,
    type,
    prompt,
    passage,
    options,
    singleKey,
    complexKeys,
    rubric,
    maxScore,
    weight,
  ]);

  const persistIfNeeded = useCallback(
    async (validationResult: typeof currentValidation) => {
      if (!validationResult.valid) {
        if (isMountedRef.current && (prompt.trim() || persistedIdRef.current)) {
          setAutoSaveState('incomplete');
        }
        return false;
      }

      const nextSig = serializeQuestionPayload(validationResult.payload);
      if (persistedIdRef.current && nextSig === lastSavedSigRef.current) {
        if (isMountedRef.current) setAutoSaveState('saved');
        return true;
      }

      if (saveInFlightRef.current) {
        await saveInFlightRef.current;
      }

      const run = (async () => {
        if (isMountedRef.current) setAutoSaveState('saving');
        try {
          const saved = await onSave(validationResult.payload, persistedIdRef.current);
          if (saved && saved.id) {
            persistedIdRef.current = saved.id;
          }
          lastSavedSigRef.current = nextSig;
          try {
            window.localStorage.removeItem(NEW_QUESTION_DRAFT_KEY);
          } catch {
            // Ignore
          }
          if (isMountedRef.current) {
            setError('');
            setAutoSaveState('saved');
          }
        } catch (err) {
          if (isMountedRef.current) {
            setAutoSaveState('error');
            setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan soal.');
          }
          throw err;
        }
      })();

      saveInFlightRef.current = run.finally(() => {
        saveInFlightRef.current = null;
      });

      await saveInFlightRef.current;
      return true;
    },
    [onSave, prompt]
  );

  // Debounced auto-save on any valid edit or complete new question
  useEffect(() => {
    if (!currentValidation.valid) {
      if (prompt.trim() || persistedIdRef.current) {
        setAutoSaveState('incomplete');
      }
      return;
    }
    const nextSig = serializeQuestionPayload(currentValidation.payload);
    if (persistedIdRef.current && nextSig === lastSavedSigRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      void persistIfNeeded(currentValidation).catch(() => {});
    }, 650);
    return () => window.clearTimeout(timer);
  }, [currentValidation, persistIfNeeded, prompt]);

  const handleTypeChange = (nextType: QuestionType) => {
    setType(nextType);
    if (nextType === 'pg') {
      setOptions(options.length >= 4 ? options : DEFAULT_OPTIONS);
      setSingleKey('A');
      setMaxScore(1);
    } else if (nextType === 'pg_kompleks') {
      setOptions(options.length >= 4 ? options : DEFAULT_OPTIONS);
      setComplexKeys(['A', 'B']);
      setMaxScore(1);
    } else if (nextType === 'benar_salah') {
      setOptions([
        { id: 'BENAR', text: 'Benar' },
        { id: 'SALAH', text: 'Salah' },
      ]);
      setSingleKey('BENAR');
      setMaxScore(1);
    } else if (nextType === 'isian_singkat') {
      setSingleKey('');
      setMaxScore(1);
    } else if (nextType === 'uraian') {
      setSingleKey('');
      setMaxScore(4);
    }
  };

  const handleCloseWithFlush = async () => {
    if (currentValidation.valid) {
      setSaving(true);
      try {
        await persistIfNeeded(currentValidation);
      } catch {
        // Error surfaced in modal banner
        setSaving(false);
        return;
      }
      setSaving(false);
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!currentValidation.valid) {
      setError(currentValidation.reason);
      return;
    }

    setSaving(true);
    try {
      await persistIfNeeded(currentValidation);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan soal.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCurrent = async () => {
    const idToDelete = persistedIdRef.current;
    if (!idToDelete || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(idToDelete);
      try {
        window.localStorage.removeItem(NEW_QUESTION_DRAFT_KEY);
      } catch {
        // Ignore
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus soal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-6 my-8 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 id="question-modal-title" className="text-lg font-bold text-slate-900">
              {initialQuestion || persistedIdRef.current ? 'Edit Soal Bank' : 'Tambah Soal Baru'}
            </h2>
            <div className="mt-1 flex items-center gap-1.5 text-xs">
              {autoSaveState === 'saving' ? (
                <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Menyimpan perubahan otomatis...</span>
                </span>
              ) : autoSaveState === 'saved' ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Tersimpan otomatis di Bank Soal (tetap tersimpan kecuali dihapus)</span>
                </span>
              ) : autoSaveState === 'incomplete' ? (
                <span className="text-amber-700">
                  Draft tersimpan sementara — lengkapi semua isian wajib agar masuk permanen ke Bank Soal
                </span>
              ) : (
                <span className="text-slate-500">
                  Setiap soal &amp; perubahan otomatis tersimpan setelah diisi lengkap
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup modal soal"
            onClick={() => void handleCloseWithFlush()}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div role="alert" className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="q-subject" className="block text-xs font-semibold text-slate-700 mb-1">
                Mata Pelajaran
              </label>
              <select
                id="q-subject"
                value={STANDARD_SUBJECTS.includes(subject) ? subject : '__CUSTOM__'}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {STANDARD_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
                <option value="__CUSTOM__">Mata Pelajaran Lainnya...</option>
              </select>
              {subject === '__CUSTOM__' && (
                <input
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="Nama mata pelajaran"
                  className="mt-2 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              )}
            </div>

            <div>
              <label htmlFor="q-type" className="block text-xs font-semibold text-slate-700 mb-1">
                Bentuk Soal
              </label>
              <select
                id="q-type"
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                  <option key={t} value={t}>
                    {QUESTION_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="q-passage" className="block text-xs font-semibold text-slate-700 mb-1">
              Teks Bacaan / Kutipan Pendukung (Opsional)
            </label>
            <textarea
              id="q-passage"
              rows={2}
              value={passage}
              onChange={(e) => setPassage(e.target.value)}
              placeholder="Tempel kutipan cerita, kasus, atau pernyataan jika ada..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div>
            <label htmlFor="q-prompt" className="block text-xs font-semibold text-slate-700 mb-1">
              Pertanyaan
            </label>
            <textarea
              id="q-prompt"
              rows={3}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Tuliskan pertanyaan untuk siswa..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          {(type === 'pg' || type === 'pg_kompleks') && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-700">
                Pilihan Jawaban &amp; Kunci (
                {type === 'pg_kompleks' ? 'centang semua yang benar' : 'pilih satu yang benar'})
              </div>
              {options.map((opt, idx) => {
                const isChecked =
                  type === 'pg' ? singleKey === opt.id : complexKeys.includes(opt.id);
                return (
                  <div key={opt.id} className="flex items-center gap-2.5">
                    <input
                      type={type === 'pg' ? 'radio' : 'checkbox'}
                      name="pg-key"
                      checked={isChecked}
                      aria-label={`Tandai opsi ${opt.id} sebagai kunci jawaban`}
                      onChange={() => {
                        if (type === 'pg') {
                          setSingleKey(opt.id);
                        } else {
                          setComplexKeys((prev) =>
                            prev.includes(opt.id)
                              ? prev.filter((x) => x !== opt.id)
                              : [...prev, opt.id]
                          );
                        }
                      }}
                      className="w-4 h-4 accent-sky-700 shrink-0"
                    />
                    <span className="text-xs font-bold text-slate-700 w-5">{opt.id}.</span>
                    <input
                      type="text"
                      value={opt.text}
                      onChange={(e) => {
                        const next = [...options];
                        next[idx] = { ...opt, text: e.target.value };
                        setOptions(next);
                      }}
                      placeholder={`Isi pilihan ${opt.id}`}
                      className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                );
              })}
            </div>
          )}

          {type === 'benar_salah' && (
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kunci Jawaban Benar / Salah
              </span>
              <div className="flex items-center gap-4">
                {['BENAR', 'SALAH'].map((val) => (
                  <label key={val} className="inline-flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="radio"
                      name="bs-key"
                      checked={singleKey === val}
                      onChange={() => setSingleKey(val)}
                      className="accent-sky-700"
                    />
                    <span>{val === 'BENAR' ? 'Benar' : 'Salah'}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {type === 'isian_singkat' && (
            <div>
              <label htmlFor="q-short-key" className="block text-xs font-semibold text-slate-700 mb-1">
                Kunci Jawaban Singkat (pisahkan variasi dengan tanda |, misal: matahari|Matahari)
              </label>
              <input
                id="q-short-key"
                type="text"
                value={singleKey}
                onChange={(e) => setSingleKey(e.target.value)}
                placeholder="Contoh: produsen|Produsen"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          )}

          {type === 'uraian' && (
            <div>
              <label htmlFor="q-essay-key" className="block text-xs font-semibold text-slate-700 mb-1">
                Kunci / Contoh Jawaban Uraian
              </label>
              <textarea
                id="q-essay-key"
                rows={2}
                value={singleKey}
                onChange={(e) => setSingleKey(e.target.value)}
                placeholder="Tuliskan pedoman jawaban benar..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          )}

          {/* Score & Weight Configuration for ALL Question Types */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="text-xs font-bold text-slate-800">
              Pengaturan Skor, Bobot &amp; Pembahasan Soal
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="q-maxscore" className="block text-xs font-semibold text-slate-700 mb-1">
                  Skor Maksimal
                </label>
                <input
                  id="q-maxscore"
                  type="number"
                  min={0.5}
                  max={100}
                  step={0.5}
                  value={maxScore}
                  onChange={(e) => setMaxScore(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="q-weight" className="block text-xs font-semibold text-slate-700 mb-1">
                  Bobot Soal (Pengali)
                </label>
                <input
                  id="q-weight"
                  type="number"
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={weight}
                  onChange={(e) => setWeight(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm tabular-nums"
                />
              </div>
              <div className="flex flex-col justify-end">
                <div className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-600 tabular-nums">
                  Poin Penuh:{' '}
                  <strong className="text-slate-900 font-mono">
                    {Math.round(maxScore * weight * 100) / 100}
                  </strong>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="q-rubric" className="block text-xs font-semibold text-slate-700 mb-1">
                Rubrik Penskoran / Pembahasan (Opsional)
              </label>
              <input
                id="q-rubric"
                type="text"
                value={rubric}
                onChange={(e) => setRubric(e.target.value)}
                placeholder="Contoh: Skor 4 jika lengkap, 2 jika sebagian"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              {persistedIdRef.current && onDelete && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDeleteCurrent()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-200 text-red-700 hover:bg-red-50 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Soal</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCloseWithFlush()}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-lg text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan & Tutup'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
