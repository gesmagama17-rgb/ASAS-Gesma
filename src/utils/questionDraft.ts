import type { Question, QuestionOption, QuestionType } from '../types/exam';

export interface QuestionDraftInput {
  subject: string;
  customSubject?: string;
  type: QuestionType;
  prompt: string;
  passage?: string;
  options: QuestionOption[];
  singleKey: string;
  complexKeys: string[];
  rubric?: string;
  maxScore: number;
  weight: number;
}

export type QuestionDraftValidation =
  | { valid: true; payload: Partial<Question> }
  | { valid: false; reason: string };

export function validateQuestionDraft(input: QuestionDraftInput): QuestionDraftValidation {
  const resolvedSubject =
    input.subject === '__CUSTOM__' ? (input.customSubject || '').trim() : input.subject.trim();
  if (!resolvedSubject) {
    return { valid: false, reason: 'Mata pelajaran wajib diisi.' };
  }
  if (!input.prompt.trim()) {
    return { valid: false, reason: 'Teks pertanyaan wajib diisi.' };
  }
  if (!Number.isFinite(input.maxScore) || input.maxScore <= 0) {
    return { valid: false, reason: 'Skor maksimal soal harus lebih besar dari 0.' };
  }
  if (!Number.isFinite(input.weight) || input.weight <= 0) {
    return { valid: false, reason: 'Bobot soal harus lebih besar dari 0.' };
  }

  let finalCorrectAnswer: string | string[] = input.singleKey;
  let finalOptions: QuestionOption[] | undefined = undefined;

  if (input.type === 'pg' || input.type === 'pg_kompleks') {
    if (input.options.some((o) => !o.text.trim())) {
      return { valid: false, reason: 'Semua pilihan jawaban A, B, C, dan D harus diisi.' };
    }
    finalOptions = input.options.map((o) => ({ id: o.id, text: o.text.trim() }));
    if (input.type === 'pg_kompleks') {
      if (input.complexKeys.length === 0) {
        return {
          valid: false,
          reason: 'Pilih minimal satu kunci jawaban untuk Pilihan Ganda Kompleks.',
        };
      }
      finalCorrectAnswer = [...input.complexKeys];
    } else {
      finalCorrectAnswer = input.singleKey || 'A';
    }
  } else if (input.type === 'benar_salah') {
    finalOptions = [
      { id: 'BENAR', text: 'Benar' },
      { id: 'SALAH', text: 'Salah' },
    ];
    finalCorrectAnswer = input.singleKey === 'SALAH' ? 'SALAH' : 'BENAR';
  } else if (input.type === 'isian_singkat') {
    if (!input.singleKey.trim()) {
      return { valid: false, reason: 'Kunci jawaban isian singkat wajib diisi.' };
    }
    finalCorrectAnswer = input.singleKey.trim();
  } else if (input.type === 'uraian') {
    finalCorrectAnswer = input.singleKey.trim() || 'Sesuai pedoman rubrik guru.';
  }

  return {
    valid: true,
    payload: {
      subject: resolvedSubject,
      type: input.type,
      prompt: input.prompt.trim(),
      passage: input.passage?.trim() || undefined,
      options: finalOptions,
      correctAnswer: finalCorrectAnswer,
      rubric: input.rubric?.trim() || undefined,
      maxScore: Number(input.maxScore) || (input.type === 'uraian' ? 4 : 1),
      weight: Number(input.weight) || 1,
    },
  };
}

export function serializeQuestionPayload(payload: Partial<Question>): string {
  return JSON.stringify({
    subject: payload.subject || '',
    type: payload.type || 'pg',
    prompt: payload.prompt || '',
    passage: payload.passage || '',
    options: payload.options || null,
    correctAnswer: payload.correctAnswer ?? '',
    rubric: payload.rubric || '',
    maxScore: payload.maxScore ?? 1,
    weight: payload.weight ?? 1,
  });
}
