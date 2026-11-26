import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRemainingSeconds,
  countAnsweredQuestions,
  createClientSubmissionId,
  createOfflineExamStore,
  type ActiveExamSession,
  type StorageLike,
} from './offlineExamStorage';
import type { StudentExamSummary, StudentQuestion } from '../types/exam';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

const sampleExam: StudentExamSummary = {
  id: 'exam-ipas-1',
  shareCode: 'ASAS-IPAS-V',
  title: 'ASAS Ganjil IPAS Kelas V',
  subject: 'IPAS',
  assessmentType: 'ASAS Ganjil',
  gradeLevel: 'V (Lima) / Fase C',
  academicYear: '2026/2027',
  schoolName: 'UPT SDN 2 Makale Selatan',
  durationMinutes: 60,
  requiresToken: false,
  questionCount: 2,
  countsByType: { pg: 1, pg_kompleks: 0, benar_salah: 0, isian_singkat: 0, uraian: 1 },
  showResultsToStudent: true,
  instructions: ['Baca soal dengan teliti.'],
};

const sampleQuestions: StudentQuestion[] = [
  {
    id: 'q1',
    subject: 'IPAS',
    type: 'pg',
    prompt: 'Sumber energi utama di bumi adalah...',
    options: [
      { id: 'A', text: 'Bulan' },
      { id: 'B', text: 'Matahari' },
    ],
    maxScore: 1,
  },
  {
    id: 'q2',
    subject: 'IPAS',
    type: 'uraian',
    prompt: 'Jelaskan proses fotosintesis!',
    maxScore: 4,
  },
];

test('computeRemainingSeconds and countAnsweredQuestions calculate accurate progress', () => {
  assert.equal(computeRemainingSeconds(100_000, 75_100), 25);
  assert.equal(computeRemainingSeconds(100_000, 120_000), 0);

  assert.equal(
    countAnsweredQuestions(sampleQuestions, { q1: 'B', q2: '   ' }),
    1
  );
  assert.equal(
    countAnsweredQuestions(sampleQuestions, { q1: 'B', q2: 'Dengan bantuan cahaya matahari' }),
    2
  );
});

test('createClientSubmissionId generates unique prefixed IDs', () => {
  const a = createClientSubmissionId();
  const b = createClientSubmissionId();
  assert.ok(a.startsWith('csub-'));
  assert.ok(b.startsWith('csub-'));
  assert.notEqual(a, b);
});

test('offline store persists catalog, bundle, and active session in LocalStorage fallback', async () => {
  const ls = createMemoryStorage();
  const store = createOfflineExamStore({ localStorage: ls, indexedDB: null });

  await store.saveExamCatalog([sampleExam]);
  const catalog = await store.getExamCatalog();
  assert.ok(catalog);
  assert.equal(catalog.exams.length, 1);
  assert.equal(catalog.exams[0].shareCode, 'ASAS-IPAS-V');

  await store.saveExamBundle(sampleExam, sampleQuestions);
  const bundle = await store.getExamBundle('asas-ipas-v');
  assert.ok(bundle);
  assert.equal(bundle.questions.length, 2);

  const session: ActiveExamSession = {
    examCode: 'asas-ipas-v',
    clientSubmissionId: 'csub-test-1',
    examSummary: sampleExam,
    questions: sampleQuestions,
    studentName: 'Raka Pratama',
    studentClass: 'V-A',
    studentAbsen: '12',
    answers: { q1: 'B', q2: 'Proses pembuatan makanan oleh tumbuhan' },
    flaggedQuestionIds: ['q2'],
    currentIndex: 1,
    startedAt: '2026-11-26T00:00:00.000Z',
    deadlineAtMs: Date.now() + 1800_000,
    updatedAt: Date.now(),
  };

  await store.saveActiveExamSession(session);
  const restored = await store.getActiveExamSession('ASAS-IPAS-V');
  assert.ok(restored);
  assert.equal(restored.studentName, 'Raka Pratama');
  assert.equal(restored.answers.q1, 'B');
  assert.deepEqual(restored.flaggedQuestionIds, ['q2']);
  assert.equal(restored.currentIndex, 1);

  await store.clearActiveExamSession('ASAS-IPAS-V');
  const cleared = await store.getActiveExamSession('ASAS-IPAS-V');
  assert.equal(cleared, null);
});

test('offline store recovers gracefully from corrupted LocalStorage data', async () => {
  const ls = createMemoryStorage();
  ls.setItem('tka_offline_v1:session:ASAS-IPAS-V', '{corrupted-json');
  ls.setItem('tka_offline_v1:outbox', 'not-an-array');

  const store = createOfflineExamStore({ localStorage: ls, indexedDB: null });
  assert.equal(await store.getActiveExamSession('ASAS-IPAS-V'), null);
  assert.deepEqual(await store.getPendingSubmissions(), []);
});

test('outbox queues offline submissions, deduplicates by clientSubmissionId, and syncs upon reconnect', async () => {
  const ls = createMemoryStorage();
  let networkOnline = false;
  let serverReceiveCount = 0;

  const mockFetch: typeof fetch = async (_input, init) => {
    if (!networkOnline) {
      throw new Error('Network unreachable');
    }
    serverReceiveCount += 1;
    const body = JSON.parse(String(init?.body || '{}'));
    return new Response(
      JSON.stringify({
        showResults: true,
        submission: {
          id: 'sub-server-1',
          examId: 'exam-ipas-1',
          examCode: body.examCode,
          examTitle: 'ASAS Ganjil IPAS Kelas V',
          subject: 'IPAS',
          studentName: body.studentName,
          studentClass: body.studentClass,
          studentAbsen: body.studentAbsen,
          answers: body.answers,
          flaggedQuestionIds: body.flaggedQuestionIds,
          startedAt: body.startedAt,
          submittedAt: '2026-11-26T01:00:00.000Z',
          durationUsedSeconds: body.durationUsedSeconds,
          objectiveCorrectCount: 1,
          objectiveTotalCount: 1,
          objectiveScore: 100,
          essayScores: {},
          essayTotalCount: 1,
          essayScore: null,
          finalScore: null,
          gradingStatus: 'menunggu_koreksi_uraian',
          clientSubmissionId: body.clientSubmissionId,
        },
      }),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const store = createOfflineExamStore({
    localStorage: ls,
    indexedDB: null,
    fetchFn: mockFetch,
  });

  const payload = {
    clientSubmissionId: 'csub-offline-001',
    examCode: 'ASAS-IPAS-V',
    studentName: 'Siti Aminah',
    studentClass: 'V-B',
    studentAbsen: '04',
    answers: { q1: 'B', q2: 'Tumbuhan hijau' },
    flaggedQuestionIds: [],
    questionOrderIds: ['q1', 'q2'],
    startedAt: '2026-11-26T00:10:00.000Z',
    durationUsedSeconds: 900,
  };

  await store.queueSubmission({
    payload,
    examTitle: sampleExam.title,
    subject: sampleExam.subject,
    answeredCount: 2,
    totalQuestions: 2,
    lastError: 'Offline',
  });
  // Queueing same clientSubmissionId updates rather than duplicating
  await store.queueSubmission({
    payload,
    examTitle: sampleExam.title,
    subject: sampleExam.subject,
    answeredCount: 2,
    totalQuestions: 2,
    lastError: 'Offline retry',
  });

  let pending = await store.getPendingSubmissions();
  assert.equal(pending.length, 1);

  // Sync while still offline keeps item in outbox
  const offlineSync = await store.syncPendingSubmissions();
  assert.equal(offlineSync.synced.length, 0);
  assert.equal(offlineSync.remainingCount, 1);
  assert.equal(offlineSync.failedCount, 1);

  // Connection restored -> auto sync completes & clears outbox
  networkOnline = true;
  const onlineSync = await store.syncPendingSubmissions();
  assert.equal(serverReceiveCount, 1);
  assert.equal(onlineSync.synced.length, 1);
  assert.equal(onlineSync.synced[0].result.submission.id, 'sub-server-1');
  assert.equal(onlineSync.remainingCount, 0);

  pending = await store.getPendingSubmissions();
  assert.equal(pending.length, 0);
});
