import type {
  StudentAnswerValue,
  StudentExamSummary,
  StudentQuestion,
  SubmissionResultSummary,
} from '../types/exam';

export const OFFLINE_DB_NAME = 'tka_asas_sd_offline_v1';
export const OFFLINE_DB_VERSION = 1;
export const OFFLINE_STORAGE_CHANGED_EVENT = 'tka-offline-storage-changed';

const LS_PREFIX = 'tka_offline_v1:';
const LS_CATALOG_KEY = `${LS_PREFIX}catalog_list`;
const LS_BUNDLE_PREFIX = `${LS_PREFIX}bundle:`;
const LS_SESSION_PREFIX = `${LS_PREFIX}session:`;
const LS_OUTBOX_KEY = `${LS_PREFIX}outbox`;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CachedExamCatalog {
  exams: StudentExamSummary[];
  updatedAt: number;
}

export interface CachedExamBundle {
  examCode: string;
  exam: StudentExamSummary;
  questions: StudentQuestion[];
  updatedAt: number;
}

export interface ActiveExamSession {
  examCode: string;
  clientSubmissionId: string;
  examSummary: StudentExamSummary;
  questions: StudentQuestion[];
  studentName: string;
  studentClass: string;
  studentAbsen: string;
  answers: Record<string, StudentAnswerValue>;
  flaggedQuestionIds: string[];
  currentIndex: number;
  startedAt: string;
  deadlineAtMs: number;
  updatedAt: number;
}

export interface OfflineSubmissionPayload {
  clientSubmissionId: string;
  examCode: string;
  studentName: string;
  studentClass: string;
  studentAbsen: string;
  answers: Record<string, StudentAnswerValue>;
  flaggedQuestionIds: string[];
  questionOrderIds: string[];
  startedAt: string;
  durationUsedSeconds: number;
}

export interface QueuedSubmissionRecord {
  clientSubmissionId: string;
  examCode: string;
  examTitle: string;
  subject: string;
  answeredCount: number;
  totalQuestions: number;
  payload: OfflineSubmissionPayload;
  createdAt: string;
  updatedAt: number;
  attemptCount: number;
  lastAttemptAt?: string;
  lastError?: string;
  permanentError?: boolean;
}

export interface SyncedSubmissionOutcome {
  clientSubmissionId: string;
  examCode: string;
  result: SubmissionResultSummary;
}

export interface SyncOutboxSummary {
  synced: SyncedSubmissionOutcome[];
  remainingCount: number;
  failedCount: number;
}

export function normalizeExamCodeKey(code: string): string {
  return code.trim().toUpperCase();
}

export function createClientSubmissionId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `csub-${globalThis.crypto.randomUUID()}`;
  }
  const timePart = Date.now().toString(36);
  const randPart = Math.random().toString(36).slice(2, 10);
  return `csub-${timePart}-${randPart}`;
}

export function computeRemainingSeconds(deadlineAtMs: number, nowMs = Date.now()): number {
  if (!Number.isFinite(deadlineAtMs)) return 0;
  return Math.max(0, Math.ceil((deadlineAtMs - nowMs) / 1000));
}

export function isStudentAnswerFilled(val: StudentAnswerValue | undefined): boolean {
  if (val === undefined || val === null) return false;
  if (Array.isArray(val)) return val.length > 0;
  return typeof val === 'string' && val.trim().length > 0;
}

export function countAnsweredQuestions(
  questions: Array<Pick<StudentQuestion, 'id'>>,
  answers: Record<string, StudentAnswerValue>
): number {
  let count = 0;
  for (const q of questions) {
    if (isStudentAnswerFilled(answers[q.id])) {
      count += 1;
    }
  }
  return count;
}

export function isRetryableSyncStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function isValidExamSummary(value: unknown): value is StudentExamSummary {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<StudentExamSummary>;
  return Boolean(
    typeof v.id === 'string' &&
      typeof v.shareCode === 'string' &&
      typeof v.title === 'string' &&
      typeof v.durationMinutes === 'number'
  );
}

function isValidActiveSession(value: unknown): value is ActiveExamSession {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<ActiveExamSession>;
  return Boolean(
    typeof v.examCode === 'string' &&
      typeof v.clientSubmissionId === 'string' &&
      isValidExamSummary(v.examSummary) &&
      Array.isArray(v.questions) &&
      v.questions.length > 0 &&
      typeof v.studentName === 'string' &&
      typeof v.studentClass === 'string' &&
      v.answers &&
      typeof v.answers === 'object' &&
      Array.isArray(v.flaggedQuestionIds) &&
      typeof v.startedAt === 'string' &&
      typeof v.deadlineAtMs === 'number' &&
      typeof v.updatedAt === 'number'
  );
}

function isValidExamBundle(value: unknown): value is CachedExamBundle {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<CachedExamBundle>;
  return Boolean(
    typeof v.examCode === 'string' &&
      isValidExamSummary(v.exam) &&
      Array.isArray(v.questions) &&
      v.questions.length > 0 &&
      typeof v.updatedAt === 'number'
  );
}

function isValidQueuedRecord(value: unknown): value is QueuedSubmissionRecord {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<QueuedSubmissionRecord>;
  return Boolean(
    typeof v.clientSubmissionId === 'string' &&
      typeof v.examCode === 'string' &&
      v.payload &&
      typeof v.payload === 'object' &&
      typeof v.payload.examCode === 'string' &&
      typeof v.payload.studentName === 'string'
  );
}

function safeJsonParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export interface OfflineExamStoreOptions {
  localStorage?: StorageLike | null;
  indexedDB?: IDBFactory | null;
  fetchFn?: typeof fetch;
  onChange?: () => void;
}

export function createOfflineExamStore(options: OfflineExamStoreOptions = {}) {
  const ls: StorageLike | null =
    options.localStorage !== undefined
      ? options.localStorage
      : typeof window !== 'undefined'
        ? (() => {
            try {
              return window.localStorage;
            } catch {
              return null;
            }
          })()
        : null;

  const idbFactory: IDBFactory | null =
    options.indexedDB !== undefined
      ? options.indexedDB
      : typeof indexedDB !== 'undefined'
        ? indexedDB
        : null;

  const fetchImpl: typeof fetch | null =
    options.fetchFn !== undefined
      ? options.fetchFn
      : typeof fetch === 'function'
        ? fetch.bind(globalThis)
        : null;

  let dbPromise: Promise<IDBDatabase | null> | null = null;
  let activeSyncPromise: Promise<SyncOutboxSummary> | null = null;

  const notifyChanged = () => {
    try {
      options.onChange?.();
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent(OFFLINE_STORAGE_CHANGED_EVENT));
      }
    } catch {
      // Ignore notification errors
    }
  };

  const readLs = <T>(key: string): T | null => {
    if (!ls) return null;
    try {
      return safeJsonParse<T>(ls.getItem(key));
    } catch {
      return null;
    }
  };

  const writeLs = (key: string, value: unknown): boolean => {
    if (!ls) return false;
    try {
      ls.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  };

  const removeLs = (key: string): void => {
    if (!ls) return;
    try {
      ls.removeItem(key);
    } catch {
      // Ignore removal error
    }
  };

  const openDb = (): Promise<IDBDatabase | null> => {
    if (!idbFactory) return Promise.resolve(null);
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 2500);

      try {
        const request = idbFactory.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('catalog')) {
            db.createObjectStore('catalog', { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains('sessions')) {
            db.createObjectStore('sessions', { keyPath: 'examCode' });
          }
          if (!db.objectStoreNames.contains('outbox')) {
            db.createObjectStore('outbox', { keyPath: 'clientSubmissionId' });
          }
        };
        request.onsuccess = () => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            const db = request.result;
            db.onversionchange = () => {
              db.close();
              dbPromise = null;
            };
            resolve(db);
          }
        };
        request.onerror = () => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            dbPromise = null;
            resolve(null);
          }
        };
        request.onblocked = () => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            resolve(null);
          }
        };
      } catch {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          dbPromise = null;
          resolve(null);
        }
      }
    });

    return dbPromise;
  };

  const idbGet = async <T>(storeName: string, key: string): Promise<T | null> => {
    const db = await openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  };

  const idbPut = async (storeName: string, value: unknown): Promise<boolean> => {
    const db = await openDb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.put(value);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  };

  const idbDelete = async (storeName: string, key: string): Promise<boolean> => {
    const db = await openDb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  };

  const idbGetAll = async <T>(storeName: string): Promise<T[] | null> => {
    const db = await openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  };

  // --- Exam Catalog & Bundle Caching ---
  const saveExamCatalog = async (exams: StudentExamSummary[]): Promise<void> => {
    const record: CachedExamCatalog = { exams, updatedAt: Date.now() };
    writeLs(LS_CATALOG_KEY, record);
    await idbPut('catalog', { key: 'exams_list', ...record });
  };

  const getExamCatalog = async (): Promise<CachedExamCatalog | null> => {
    const fromLs = readLs<CachedExamCatalog>(LS_CATALOG_KEY);
    const fromIdb = await idbGet<CachedExamCatalog & { key: string }>('catalog', 'exams_list');

    const validLs = fromLs && Array.isArray(fromLs.exams) ? fromLs : null;
    const validIdb = fromIdb && Array.isArray(fromIdb.exams) ? fromIdb : null;

    if (validIdb && validLs) {
      return validIdb.updatedAt >= validLs.updatedAt
        ? { exams: validIdb.exams, updatedAt: validIdb.updatedAt }
        : validLs;
    }
    if (validIdb) return { exams: validIdb.exams, updatedAt: validIdb.updatedAt };
    return validLs;
  };

  const saveExamBundle = async (
    exam: StudentExamSummary,
    questions: StudentQuestion[]
  ): Promise<void> => {
    if (!questions.length) return;
    const normalizedCode = normalizeExamCodeKey(exam.shareCode);
    const record: CachedExamBundle = {
      examCode: normalizedCode,
      exam,
      questions,
      updatedAt: Date.now(),
    };
    writeLs(`${LS_BUNDLE_PREFIX}${normalizedCode}`, record);
    await idbPut('catalog', { key: `bundle:${normalizedCode}`, ...record });
  };

  const getExamBundle = async (examCode: string): Promise<CachedExamBundle | null> => {
    const normalizedCode = normalizeExamCodeKey(examCode);
    if (!normalizedCode) return null;

    const rawLs = readLs<unknown>(`${LS_BUNDLE_PREFIX}${normalizedCode}`);
    const validLs = isValidExamBundle(rawLs) ? rawLs : null;

    const rawIdb = await idbGet<unknown>('catalog', `bundle:${normalizedCode}`);
    const validIdb = isValidExamBundle(rawIdb) ? rawIdb : null;

    if (validIdb && validLs) {
      return validIdb.updatedAt >= validLs.updatedAt ? validIdb : validLs;
    }
    return validIdb || validLs;
  };

  const getCachedExamSummary = async (examCode: string): Promise<StudentExamSummary | null> => {
    const bundle = await getExamBundle(examCode);
    if (bundle) return bundle.exam;
    const catalog = await getExamCatalog();
    if (!catalog) return null;
    const normalizedCode = normalizeExamCodeKey(examCode);
    return (
      catalog.exams.find(
        (e) =>
          normalizeExamCodeKey(e.shareCode) === normalizedCode ||
          normalizeExamCodeKey(e.id) === normalizedCode
      ) || null
    );
  };

  // --- Active Exam Session Persistence ---
  const saveActiveExamSessionSync = (session: ActiveExamSession): void => {
    const normalized: ActiveExamSession = {
      ...session,
      examCode: normalizeExamCodeKey(session.examCode),
      updatedAt: session.updatedAt || Date.now(),
    };
    writeLs(`${LS_SESSION_PREFIX}${normalized.examCode}`, normalized);
    void idbPut('sessions', normalized);
  };

  const saveActiveExamSession = async (session: ActiveExamSession): Promise<void> => {
    const normalized: ActiveExamSession = {
      ...session,
      examCode: normalizeExamCodeKey(session.examCode),
      updatedAt: Date.now(),
    };
    writeLs(`${LS_SESSION_PREFIX}${normalized.examCode}`, normalized);
    await idbPut('sessions', normalized);
  };

  const getActiveExamSession = async (examCode: string): Promise<ActiveExamSession | null> => {
    const normalizedCode = normalizeExamCodeKey(examCode);
    if (!normalizedCode) return null;

    const rawLs = readLs<unknown>(`${LS_SESSION_PREFIX}${normalizedCode}`);
    const validLs = isValidActiveSession(rawLs) ? rawLs : null;

    const rawIdb = await idbGet<unknown>('sessions', normalizedCode);
    const validIdb = isValidActiveSession(rawIdb) ? rawIdb : null;

    if (validIdb && validLs) {
      return validIdb.updatedAt >= validLs.updatedAt ? validIdb : validLs;
    }
    return validIdb || validLs;
  };

  const clearActiveExamSession = async (examCode: string): Promise<void> => {
    const normalizedCode = normalizeExamCodeKey(examCode);
    if (!normalizedCode) return;
    removeLs(`${LS_SESSION_PREFIX}${normalizedCode}`);
    await idbDelete('sessions', normalizedCode);
  };

  // --- Submission Outbox Queue ---
  const readOutboxLs = (): QueuedSubmissionRecord[] => {
    const raw = readLs<unknown>(LS_OUTBOX_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.filter(isValidQueuedRecord);
  };

  const writeOutboxLs = (records: QueuedSubmissionRecord[]): void => {
    writeLs(LS_OUTBOX_KEY, records);
  };

  const getPendingSubmissions = async (): Promise<QueuedSubmissionRecord[]> => {
    const lsRecords = readOutboxLs();
    const idbRecordsRaw = await idbGetAll<unknown>('outbox');

    if (idbRecordsRaw === null) {
      return lsRecords.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }

    const idbRecords = idbRecordsRaw.filter(isValidQueuedRecord);
    const byId = new Map<string, QueuedSubmissionRecord>();
    for (const item of lsRecords) {
      byId.set(item.clientSubmissionId, item);
    }
    for (const item of idbRecords) {
      const existing = byId.get(item.clientSubmissionId);
      if (!existing || item.updatedAt >= existing.updatedAt) {
        byId.set(item.clientSubmissionId, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  };

  const getPendingSubmissionsForExam = async (
    examCode: string
  ): Promise<QueuedSubmissionRecord[]> => {
    const code = normalizeExamCodeKey(examCode);
    const all = await getPendingSubmissions();
    return all.filter((r) => normalizeExamCodeKey(r.examCode) === code);
  };

  const queueSubmission = async (params: {
    payload: OfflineSubmissionPayload;
    examTitle: string;
    subject: string;
    answeredCount: number;
    totalQuestions: number;
    lastError?: string;
  }): Promise<QueuedSubmissionRecord> => {
    const now = Date.now();
    const normalizedCode = normalizeExamCodeKey(params.payload.examCode);
    const existingList = await getPendingSubmissions();
    const existing = existingList.find(
      (r) => r.clientSubmissionId === params.payload.clientSubmissionId
    );

    const record: QueuedSubmissionRecord = {
      clientSubmissionId: params.payload.clientSubmissionId,
      examCode: normalizedCode,
      examTitle: params.examTitle,
      subject: params.subject,
      answeredCount: params.answeredCount,
      totalQuestions: params.totalQuestions,
      payload: {
        ...params.payload,
        examCode: normalizedCode,
      },
      createdAt: existing?.createdAt || new Date(now).toISOString(),
      updatedAt: now,
      attemptCount: existing?.attemptCount ?? 0,
      lastAttemptAt: existing?.lastAttemptAt,
      lastError: params.lastError,
      permanentError: false,
    };

    const updatedList = [
      ...existingList.filter((r) => r.clientSubmissionId !== record.clientSubmissionId),
      record,
    ];
    writeOutboxLs(updatedList);
    await idbPut('outbox', record);
    notifyChanged();
    return record;
  };

  const updateQueuedSubmission = async (record: QueuedSubmissionRecord): Promise<void> => {
    const list = await getPendingSubmissions();
    const next = list.map((r) =>
      r.clientSubmissionId === record.clientSubmissionId ? record : r
    );
    writeOutboxLs(next);
    await idbPut('outbox', record);
    notifyChanged();
  };

  const removeQueuedSubmission = async (clientSubmissionId: string): Promise<void> => {
    const lsFiltered = readOutboxLs().filter((r) => r.clientSubmissionId !== clientSubmissionId);
    writeOutboxLs(lsFiltered);
    await idbDelete('outbox', clientSubmissionId);
    notifyChanged();
  };

  const syncPendingSubmissions = async (opts?: {
    includePermanentErrors?: boolean;
  }): Promise<SyncOutboxSummary> => {
    if (activeSyncPromise) {
      return activeSyncPromise;
    }

    activeSyncPromise = (async () => {
      if (!fetchImpl) {
        const current = await getPendingSubmissions();
        return { synced: [], remainingCount: current.length, failedCount: 0 };
      }

      const records = await getPendingSubmissions();
      const candidates = opts?.includePermanentErrors
        ? records
        : records.filter((r) => !r.permanentError);

      const synced: SyncedSubmissionOutcome[] = [];
      let failedCount = 0;

      for (const record of candidates) {
        try {
          const res = await fetchImpl('/api/student/submissions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(record.payload),
          });

          if (res.ok) {
            const data = (await res.json()) as SubmissionResultSummary;
            await removeQueuedSubmission(record.clientSubmissionId);
            synced.push({
              clientSubmissionId: record.clientSubmissionId,
              examCode: record.examCode,
              result: data,
            });
            continue;
          }

          failedCount += 1;
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          const permanent = !isRetryableSyncStatus(res.status);
          await updateQueuedSubmission({
            ...record,
            updatedAt: Date.now(),
            attemptCount: record.attemptCount + 1,
            lastAttemptAt: new Date().toISOString(),
            lastError: errData.error || `Server merespons status ${res.status}`,
            permanentError: permanent,
          });
        } catch {
          failedCount += 1;
          await updateQueuedSubmission({
            ...record,
            updatedAt: Date.now(),
            attemptCount: record.attemptCount + 1,
            lastAttemptAt: new Date().toISOString(),
            lastError: 'Koneksi internet belum tersedia.',
            permanentError: false,
          });
        }
      }

      const remaining = await getPendingSubmissions();
      return {
        synced,
        remainingCount: remaining.length,
        failedCount,
      };
    })().finally(() => {
      activeSyncPromise = null;
    });

    return activeSyncPromise;
  };

  return {
    saveExamCatalog,
    getExamCatalog,
    saveExamBundle,
    getExamBundle,
    getCachedExamSummary,
    saveActiveExamSessionSync,
    saveActiveExamSession,
    getActiveExamSession,
    clearActiveExamSession,
    getPendingSubmissions,
    getPendingSubmissionsForExam,
    queueSubmission,
    removeQueuedSubmission,
    syncPendingSubmissions,
  };
}

export const offlineExamStore = createOfflineExamStore();
