import type { ExamPackage, StudentSubmission } from '../types/exam';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '""';
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '""';
    return String(value);
  }
  const str = String(value);
  // Protect spreadsheet users from CSV formula injection while keeping '-' placeholder untouched
  const guarded =
    str !== '-' && FORMULA_PREFIX_RE.test(str) ? `'${str}` : str;
  return `"${guarded.replace(/"/g, '""')}"`;
}

function formatDateTimeId(iso: string | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDurationMinutes(seconds: number | undefined): number {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return 0;
  }
  return Math.round((seconds / 60) * 10) / 10;
}

export interface BuildCsvOptions {
  submissions: StudentSubmission[];
  exams?: ExamPackage[];
}

export function buildStudentScoresCsv({
  submissions,
  exams = [],
}: BuildCsvOptions): string {
  const examCodeById = new Map<string, string>(
    exams.map((ex) => [ex.id, ex.shareCode])
  );

  const headers = [
    'No',
    'Nama Siswa',
    'Kelas',
    'No Absen',
    'Kode Paket',
    'Paket Ujian',
    'Mata Pelajaran',
    'Objektif Benar',
    'Total Objektif',
    'Nilai Objektif',
    'Jumlah Soal Uraian',
    'Nilai Uraian',
    'Nilai Akhir',
    'Durasi Pengerjaan (Menit)',
    'Status Koreksi',
    'Catatan Guru',
    'Waktu Mulai',
    'Waktu Dikumpulkan',
  ];

  const rows = submissions.map((s, index) => {
    const shareCode = examCodeById.get(s.examId) || s.examCode || '-';
    return [
      index + 1,
      s.studentName,
      s.studentClass,
      s.studentAbsen || '-',
      shareCode,
      s.examTitle,
      s.subject,
      s.objectiveCorrectCount,
      s.objectiveTotalCount,
      s.objectiveScore !== null ? s.objectiveScore : '-',
      s.essayTotalCount,
      s.essayScore !== null ? s.essayScore : '-',
      s.finalScore !== null ? s.finalScore : '-',
      formatDurationMinutes(s.durationUsedSeconds),
      s.gradingStatus === 'selesai' ? 'Selesai' : 'Menunggu Koreksi Uraian',
      s.teacherNote?.trim() ? s.teacherNote.trim() : '-',
      formatDateTimeId(s.startedAt),
      formatDateTimeId(s.submittedAt),
    ];
  });

  const csvBody = [headers, ...rows]
    .map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','))
    .join('\r\n');

  return '\uFEFF' + csvBody;
}

function slugifyPart(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
}

export function buildCsvExportFilename(
  examFilter: string,
  exams: ExamPackage[],
  classFilter = 'Semua',
  dateOverride?: Date
): string {
  const datePart = (dateOverride || new Date()).toISOString().slice(0, 10);
  const parts: string[] = ['nilai-ujian'];

  if (examFilter && examFilter !== 'Semua') {
    const matched = exams.find((ex) => ex.id === examFilter);
    if (matched?.shareCode) {
      parts.push(slugifyPart(matched.shareCode));
    } else if (matched?.title) {
      parts.push(slugifyPart(matched.title));
    } else {
      parts.push(slugifyPart(examFilter));
    }
  } else {
    parts.push('semua-paket');
  }

  if (classFilter && classFilter !== 'Semua') {
    const clsSlug = slugifyPart(classFilter);
    if (clsSlug) parts.push(`kelas-${clsSlug}`);
  }

  parts.push(datePart);
  return `${parts.filter(Boolean).join('-')}.csv`;
}

export function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
