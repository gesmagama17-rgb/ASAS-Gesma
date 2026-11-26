import assert from 'node:assert/strict';
import test from 'node:test';
import type { ExamPackage, StudentSubmission } from '../types/exam';
import {
  buildCsvExportFilename,
  buildStudentScoresCsv,
  sanitizeCsvCell,
} from './submissionCsvExport';

const sampleExam: ExamPackage = {
  id: 'exam-1',
  shareCode: 'IPAS-V-01',
  title: 'Latihan ASAS IPAS Kelas V',
  subject: 'IPAS',
  assessmentType: 'ASAS Ganjil',
  gradeLevel: 'V',
  academicYear: '2026/2027',
  schoolName: 'UPT SDN 2 Makale Selatan',
  durationMinutes: 60,
  token: '',
  isActive: true,
  showResultsToStudent: true,
  shuffleQuestions: false,
  shuffleOptions: false,
  selectionMode: 'auto',
  countsByType: {
    pg: 5,
    pg_kompleks: 0,
    benar_salah: 0,
    isian_singkat: 0,
    uraian: 1,
  },
  questionIds: ['q1', 'q2'],
  instructions: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const sampleSubmissions: StudentSubmission[] = [
  {
    id: 'sub-1',
    examId: 'exam-1',
    examCode: 'IPAS-V-01',
    examTitle: 'Latihan ASAS IPAS Kelas V',
    subject: 'IPAS',
    studentName: 'Budi "Santoso", S.',
    studentClass: 'V A',
    studentAbsen: '03',
    answers: {},
    flaggedQuestionIds: [],
    startedAt: '2026-11-20T01:00:00.000Z',
    submittedAt: '2026-11-20T01:25:30.000Z',
    durationUsedSeconds: 1530,
    objectiveCorrectCount: 4,
    objectiveTotalCount: 5,
    objectiveScore: 80,
    essayScores: { q2: 4 },
    essayTotalCount: 1,
    essayScore: 100,
    finalScore: 88,
    gradingStatus: 'selesai',
    teacherNote: 'Bagus sekali',
  },
  {
    id: 'sub-2',
    examId: 'exam-1',
    examCode: 'IPAS-V-01',
    examTitle: 'Latihan ASAS IPAS Kelas V',
    subject: 'IPAS',
    studentName: '=SUM(A1:A5)',
    studentClass: 'V B',
    studentAbsen: '12',
    answers: {},
    flaggedQuestionIds: [],
    startedAt: '2026-11-20T02:00:00.000Z',
    submittedAt: '2026-11-20T02:10:00.000Z',
    durationUsedSeconds: 600,
    objectiveCorrectCount: 3,
    objectiveTotalCount: 5,
    objectiveScore: 60,
    essayScores: {},
    essayTotalCount: 1,
    essayScore: null,
    finalScore: null,
    gradingStatus: 'menunggu_koreksi_uraian',
  },
];

test('sanitizeCsvCell escapes quotes and neutralizes spreadsheet formulas', () => {
  assert.equal(sanitizeCsvCell('Budi "A"'), '"Budi ""A"""');
  assert.equal(sanitizeCsvCell('=cmd|calc'), '"\'=cmd|calc"');
  assert.equal(sanitizeCsvCell('+1+2'), '"\'+1+2"');
  assert.equal(sanitizeCsvCell('-'), '"-"');
  assert.equal(sanitizeCsvCell(88), '88');
  assert.equal(sanitizeCsvCell(null), '""');
});

test('buildStudentScoresCsv starts with UTF-8 BOM and formats headers and rows', () => {
  const csv = buildStudentScoresCsv({
    submissions: sampleSubmissions,
    exams: [sampleExam],
  });

  assert.equal(csv.startsWith('\uFEFF'), true);
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^"No","Nama Siswa","Kelas","No Absen","Kode Paket"/);
  assert.match(lines[1], /^1,"Budi ""Santoso"", S\.","V A","03","IPAS-V-01"/);
  assert.match(lines[1], /,80,1,100,88,25\.5,"Selesai","Bagus sekali",/);
  assert.match(lines[2], /^2,"'=SUM\(A1:A5\)","V B","12","IPAS-V-01"/);
  assert.match(lines[2], /,60,1,"-","-",10,"Menunggu Koreksi Uraian","-",/);
});

test('buildCsvExportFilename generates specific names per filter', () => {
  const date = new Date('2026-11-26T10:00:00.000Z');
  assert.equal(
    buildCsvExportFilename('Semua', [sampleExam], 'Semua', date),
    'nilai-ujian-semua-paket-2026-11-26.csv'
  );
  assert.equal(
    buildCsvExportFilename('exam-1', [sampleExam], 'V A', date),
    'nilai-ujian-ipas-v-01-kelas-v-a-2026-11-26.csv'
  );
});
