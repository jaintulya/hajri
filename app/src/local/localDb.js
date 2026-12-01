import AsyncStorage from '@react-native-async-storage/async-storage';
import { dayOfWeek, eachDateInRange, getTodayKolkata, isValidYMD } from './dates';
import {
  ATTENDANCE_STATUSES,
  ENTRY_TYPES,
  PAYMENT_METHODS,
  calculateCycleSalary,
  canMarkCycleAsPaid,
  getCycleForDate,
  getEmployedRange,
  getNextCycle,
  getOldestUnpaidCycle,
  getPreviousCycle,
  validateAttendanceMark,
  validateEntryDate,
} from './salary';

const DB_KEY = '@hajri_local_db_v1';

let storageImpl = AsyncStorage;
let memoryDb = null;
let opQueue = Promise.resolve();
let idCounter = 0;

export function setStorageAdapter(adapter) {
  storageImpl = adapter;
  memoryDb = null;
}

function nextId(prefix) {
  idCounter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${idCounter}_${rand}`;
}

function createHttpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function emptyDb() {
  return {
    workers: [],
    attendance: [],
    entries: [],
    settlements: [],
  };
}

async function readDb() {
  if (memoryDb) return memoryDb;
  const raw = await storageImpl.getItem(DB_KEY);
  if (!raw) {
    memoryDb = emptyDb();
    return memoryDb;
  }
  try {
    const parsed = JSON.parse(raw);
    memoryDb = {
      workers: Array.isArray(parsed.workers) ? parsed.workers : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      settlements: Array.isArray(parsed.settlements) ? parsed.settlements : [],
    };
  } catch {
    memoryDb = emptyDb();
  }
  return memoryDb;
}

async function writeDb(db) {
  memoryDb = db;
  await storageImpl.setItem(DB_KEY, JSON.stringify(db));
}

function withQueue(fn) {
  const next = opQueue.then(fn, fn);
  opQueue = next.catch(() => {});
  return next;
}

export async function clearAllLocalData() {
  return withQueue(async () => {
    const fresh = emptyDb();
    await writeDb(fresh);
    return { cleared: true };
  });
}

export async function getLocalStats() {
  return withQueue(async () => {
    const db = await readDb();
    return {
      workersCount: db.workers.length,
      activeCount: db.workers.filter((w) => !w.leftDate).length,
      attendanceCount: db.attendance.length,
      settlementsCount: db.settlements.length,
    };
  });
}

export async function exportLocalBackup() {
  return withQueue(async () => {
    const db = await readDb();
    return JSON.stringify(
      {
        app: 'hajri',
        version: 1,
        exportedAt: new Date().toISOString(),
        data: {
          workers: db.workers,
          attendance: db.attendance,
          entries: db.entries,
          settlements: db.settlements,
        },
      },
      null,
      2
    );
  });
}

export function parseBackupPayload(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw createHttpError('Paste backup text first.', 400);
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText.trim());
  } catch {
    throw createHttpError('Invalid backup text. Please paste the full JSON exported from Hajri.', 400);
  }
  const source = parsed && typeof parsed === 'object' && parsed.data && typeof parsed.data === 'object'
    ? parsed.data
    : parsed;
  if (
    !source ||
    typeof source !== 'object' ||
    !Array.isArray(source.workers) ||
    !Array.isArray(source.attendance) ||
    !Array.isArray(source.entries) ||
    !Array.isArray(source.settlements)
  ) {
    throw createHttpError('Backup format does not match Hajri data.', 400);
  }

  for (const w of source.workers) {
    if (!w || typeof w !== 'object' || !w.id || typeof w.name !== 'string' || !isValidYMD(w.startDate)) {
      throw createHttpError('Backup contains an invalid worker record.', 400);
    }
  }

  return {
    workers: source.workers,
    attendance: source.attendance,
    entries: source.entries,
    settlements: source.settlements,
  };
}

export async function importLocalBackup(rawText) {
  const nextDb = parseBackupPayload(rawText);
  return withQueue(async () => {
    await writeDb(nextDb);
    return {
      workersCount: nextDb.workers.length,
      attendanceCount: nextDb.attendance.length,
      entriesCount: nextDb.entries.length,
      settlementsCount: nextDb.settlements.length,
    };
  });
}

// --- Input validators ---

function validateText(raw, label, maxLength = 80) {
  if (typeof raw !== 'string') return { ok: false, message: `${label} is required.` };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, message: `${label} is required.` };
  if (trimmed.length > maxLength) {
    return { ok: false, message: `${label} must be at most ${maxLength} characters.` };
  }
  return { ok: true, value: trimmed };
}

function validateMobile(raw, { required = true } = {}) {
  if (!required && (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === ''))) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string' || !/^\d{10}$/.test(raw.trim())) {
    return { ok: false, message: 'Mobile number must be 10 digits.' };
  }
  return { ok: true, value: raw.trim() };
}

function validateCategory(raw) {
  if (raw !== 'house' && raw !== 'business') {
    return { ok: false, message: 'Category must be house or business.' };
  }
  return { ok: true, value: raw };
}

function validateWholeRupees(raw, label = 'Amount') {
  let num = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, message: `${label} must be a whole rupee amount above 0.` };
    }
    num = Number(trimmed);
  }
  if (typeof num !== 'number' || !Number.isInteger(num) || num <= 0 || num > 100000000) {
    return { ok: false, message: `${label} must be a whole rupee amount above 0.` };
  }
  return { ok: true, value: num };
}

function validateCycleStartDay(raw) {
  let num = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, message: 'Cycle start day must be a whole number from 1 to 31.' };
    }
    num = Number(trimmed);
  }
  if (typeof num !== 'number' || !Number.isInteger(num) || num < 1 || num > 31) {
    return { ok: false, message: 'Cycle start day must be a whole number from 1 to 31.' };
  }
  return { ok: true, value: num };
}

function validateWeeklyOff(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: null };
  }
  let num = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, message: 'Weekly off must be a day from 0 (Sunday) to 6 (Saturday), or none.' };
    }
    num = Number(trimmed);
  }
  if (typeof num !== 'number' || !Number.isInteger(num) || num < 0 || num > 6) {
    return { ok: false, message: 'Weekly off must be a day from 0 (Sunday) to 6 (Saturday), or none.' };
  }
  return { ok: true, value: num };
}

function validateDateString(raw, label = 'Date') {
  if (!isValidYMD(raw)) {
    return { ok: false, message: `${label} must be a valid YYYY-MM-DD date.` };
  }
  return { ok: true, value: raw };
}

function serializeWorker(worker, paidCycleStarts = []) {
  const oldestUnpaid = getOldestUnpaidCycle({
    startDate: worker.startDate,
    leftDate: worker.leftDate || null,
    cycleStartDay: worker.cycleStartDay,
    paidCycleStarts,
  });

  let nextSalaryDate = null;
  if (oldestUnpaid) {
    const employed = getEmployedRange({
      cycleStart: oldestUnpaid.cycleStart,
      cycleEnd: oldestUnpaid.cycleEnd,
      startDate: worker.startDate,
      leftDate: worker.leftDate || null,
    });
    nextSalaryDate = employed.employedEnd || oldestUnpaid.cycleEnd;
  }

  return {
    id: worker.id,
    name: worker.name,
    mobile: worker.mobile || null,
    category: worker.category,
    role: worker.role,
    monthlySalary: worker.monthlySalary,
    cycleStartDay: worker.cycleStartDay,
    startDate: worker.startDate,
    weeklyOff: worker.weeklyOff === undefined ? null : worker.weeklyOff,
    leftDate: worker.leftDate || null,
    hasSettlements: paidCycleStarts.length > 0,
    nextSalaryDate,
    createdAt: worker.createdAt,
    updatedAt: worker.updatedAt,
  };
}

function serializeSettlement(doc, canReopen = false) {
  return {
    id: doc.id,
    workerId: doc.workerId,
    cycleStart: doc.cycleStart,
    cycleEnd: doc.cycleEnd,
    breakdown: doc.breakdown,
    payable: doc.payable,
    paidOn: doc.paidOn,
    method: doc.method,
    canReopen,
    createdAt: doc.createdAt,
  };
}

function validateWorkerPayload(body, existingWorker = null) {
  const fields = {};

  if (!existingWorker || body.name !== undefined) {
    const check = validateText(body.name, 'Worker name', 80);
    if (!check.ok) return check;
    fields.name = check.value;
  }
  if (!existingWorker || body.mobile !== undefined) {
    const check = validateMobile(body.mobile, { required: false });
    if (!check.ok) return check;
    fields.mobile = check.value;
  }
  if (!existingWorker || body.category !== undefined) {
    const check = validateCategory(body.category);
    if (!check.ok) return check;
    fields.category = check.value;
  }
  if (!existingWorker || body.role !== undefined) {
    const check = validateText(body.role, 'Role', 50);
    if (!check.ok) return check;
    fields.role = check.value;
  }
  if (!existingWorker || body.monthlySalary !== undefined) {
    const check = validateWholeRupees(body.monthlySalary, 'Monthly salary');
    if (!check.ok) return check;
    fields.monthlySalary = check.value;
  }
  if (!existingWorker || body.cycleStartDay !== undefined) {
    const check = validateCycleStartDay(body.cycleStartDay);
    if (!check.ok) return check;
    fields.cycleStartDay = check.value;
  }
  if (!existingWorker || body.startDate !== undefined) {
    const check = validateDateString(body.startDate, 'Start date');
    if (!check.ok) return check;
    fields.startDate = check.value;
  }
  if (!existingWorker || body.weeklyOff !== undefined) {
    const check = validateWeeklyOff(body.weeklyOff);
    if (!check.ok) return check;
    fields.weeklyOff = check.value;
  }

  return { ok: true, fields };
}

function isCyclePaidForDate(db, worker, date) {
  const cycle = getCycleForDate(date, worker.cycleStartDay);
  return db.settlements.some(
    (s) => s.workerId === worker.id && s.cycleStart === cycle.cycleStart
  );
}

function parseUrlPath(rawPath) {
  const [pathname, queryStr = ''] = rawPath.split('?');
  const params = {};
  if (queryStr) {
    for (const part of queryStr.split('&')) {
      if (!part) continue;
      const [k, v = ''] = part.split('=');
      params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
    }
  }
  return { pathname, query: params };
}

export async function handleLocalRequest(
  path,
  { method = 'GET', body = undefined, getToday = getTodayKolkata } = {}
) {
  return withQueue(async () => {
    const db = await readDb();
    const { pathname, query } = parseUrlPath(path);
    const upperMethod = method.toUpperCase();
    const today = getToday();

    // GET /api/today
    if (upperMethod === 'GET' && pathname === '/api/today') {
      let targetDate = today;
      if (query.date !== undefined && query.date !== '') {
        const dc = validateDateString(query.date, 'Date');
        if (!dc.ok) throw createHttpError(dc.message, 400);
        targetDate = dc.value;
      }

      let active = db.workers.filter(
        (w) => w.startDate <= targetDate && (!w.leftDate || w.leftDate >= targetDate)
      );
      if (query.category !== undefined && query.category !== '') {
        const cc = validateCategory(query.category);
        if (!cc.ok) throw createHttpError(cc.message, 400);
        active = active.filter((w) => w.category === cc.value);
      }
      active.sort((a, b) => a.name.localeCompare(b.name));

      const dow = dayOfWeek(targetDate);
      let marked = 0;
      let pending = 0;
      let weeklyOffUnmarked = 0;

      const items = active.map((w) => {
        const att = db.attendance.find((a) => a.workerId === w.id && a.date === targetDate);
        const status = att ? att.status : null;
        const isWeeklyOff = w.weeklyOff !== null && w.weeklyOff !== undefined && w.weeklyOff === dow;
        const cycle = getCycleForDate(targetDate, w.cycleStartDay);
        const isLocked = db.settlements.some(
          (s) => s.workerId === w.id && s.cycleStart === cycle.cycleStart
        );

        if (status) marked += 1;
        else if (isWeeklyOff) weeklyOffUnmarked += 1;
        else pending += 1;

        return {
          id: w.id,
          name: w.name,
          category: w.category,
          role: w.role,
          monthlySalary: w.monthlySalary,
          weeklyOff: w.weeklyOff === undefined ? null : w.weeklyOff,
          isWeeklyOff,
          startDate: w.startDate,
          leftDate: w.leftDate || null,
          cycleStart: cycle.cycleStart,
          cycleEnd: cycle.cycleEnd,
          status,
          isLocked,
        };
      });

      return {
        date: targetDate,
        today,
        isFuture: targetDate > today,
        counts: { total: items.length, marked, pending, weeklyOffUnmarked },
        workers: items,
      };
    }

    // PUT /api/attendance
    if (upperMethod === 'PUT' && pathname === '/api/attendance') {
      const { workerId, date, status } = body || {};
      const worker = db.workers.find((w) => w.id === workerId);
      if (!worker) throw createHttpError('Worker not found.', 404);

      const validation = validateAttendanceMark({ date, status, worker, today });
      if (!validation.ok) throw createHttpError(validation.message, 400);

      if (isCyclePaidForDate(db, worker, date)) {
        throw createHttpError(
          'This salary cycle is already marked as paid. Reopen the payment before changing attendance.',
          409
        );
      }

      const existing = db.attendance.find((a) => a.workerId === worker.id && a.date === date);
      const previousStatus = existing ? existing.status : null;
      let record;
      if (existing) {
        existing.status = status;
        record = existing;
      } else {
        record = { id: nextId('att'), workerId: worker.id, date, status };
        db.attendance.push(record);
      }
      await writeDb(db);

      return {
        attendance: { id: record.id, workerId: record.workerId, date: record.date, status: record.status },
        previousStatus,
      };
    }

    // DELETE /api/attendance
    if (upperMethod === 'DELETE' && pathname === '/api/attendance') {
      const workerId = query.workerId || (body && body.workerId);
      const date = query.date || (body && body.date);

      const worker = db.workers.find((w) => w.id === workerId);
      if (!worker) throw createHttpError('Worker not found.', 404);

      const dc = validateDateString(date, 'Date');
      if (!dc.ok) throw createHttpError(dc.message, 400);

      if (isCyclePaidForDate(db, worker, dc.value)) {
        throw createHttpError(
          'This salary cycle is already marked as paid. Attendance cannot be cleared.',
          409
        );
      }

      const idx = db.attendance.findIndex((a) => a.workerId === worker.id && a.date === dc.value);
      const previousStatus = idx >= 0 ? db.attendance[idx].status : null;
      if (idx >= 0) {
        db.attendance.splice(idx, 1);
        await writeDb(db);
      }
      return { cleared: true, workerId: worker.id, date: dc.value, previousStatus };
    }

    // POST /api/attendance/bulk
    if (upperMethod === 'POST' && pathname === '/api/attendance/bulk') {
      const { date, status, workerIds, category, overwrite = false, skipWeeklyOff = false } =
        body || {};

      const dc = validateDateString(date, 'Date');
      if (!dc.ok) throw createHttpError(dc.message, 400);
      if (!ATTENDANCE_STATUSES.includes(status)) {
        throw createHttpError('Invalid attendance status.', 400);
      }
      if (dc.value > today && (status === 'present' || status === 'half' || status === 'absent')) {
        throw createHttpError(
          'Present, Half, and Absent cannot be marked on future dates. Only Paid leave and Holiday can be set in advance.',
          400
        );
      }

      let targets = [];
      if (Array.isArray(workerIds)) {
        if (workerIds.length === 0) throw createHttpError('Select at least one worker.', 400);
        const uniqueIds = [...new Set(workerIds.map(String))];
        targets = db.workers.filter((w) => uniqueIds.includes(w.id));
        if (targets.length !== uniqueIds.length) {
          throw createHttpError('One or more workers were not found.', 404);
        }
        const ineligible = targets.find(
          (w) => w.startDate > dc.value || (w.leftDate && w.leftDate < dc.value)
        );
        if (ineligible) {
          throw createHttpError(`${ineligible.name} was not employed on ${dc.value}.`, 400);
        }
      } else {
        targets = db.workers.filter(
          (w) => w.startDate <= dc.value && (!w.leftDate || w.leftDate >= dc.value)
        );
        if (category !== undefined && category !== '') {
          const cc = validateCategory(category);
          if (!cc.ok) throw createHttpError(cc.message, 400);
          targets = targets.filter((w) => w.category === cc.value);
        }
      }

      const dow = dayOfWeek(dc.value);
      const toUpdate = [];
      let skippedCount = 0;

      for (const worker of targets) {
        const existing = db.attendance.find((a) => a.workerId === worker.id && a.date === dc.value);
        const existingStatus = existing ? existing.status : null;
        const isWeeklyOff =
          worker.weeklyOff !== null && worker.weeklyOff !== undefined && worker.weeklyOff === dow;

        if (skipWeeklyOff && isWeeklyOff) {
          skippedCount += 1;
          continue;
        }
        if (!overwrite && existingStatus !== null) {
          skippedCount += 1;
          continue;
        }
        if (isCyclePaidForDate(db, worker, dc.value)) {
          if (Array.isArray(workerIds)) {
            throw createHttpError(
              `${worker.name}'s salary cycle for ${dc.value} is already paid and locked.`,
              409
            );
          }
          skippedCount += 1;
          continue;
        }
        toUpdate.push({ worker, previousStatus: existingStatus, existing });
      }

      for (const { worker, existing } of toUpdate) {
        if (existing) {
          existing.status = status;
        } else {
          db.attendance.push({ id: nextId('att'), workerId: worker.id, date: dc.value, status });
        }
      }
      if (toUpdate.length > 0) {
        await writeDb(db);
      }

      return {
        date: dc.value,
        status,
        updatedCount: toUpdate.length,
        skippedCount,
        updatedWorkerIds: toUpdate.map((u) => u.worker.id),
        previous: toUpdate.map((u) => ({ workerId: u.worker.id, previousStatus: u.previousStatus })),
      };
    }

    // GET /api/workers
    if (upperMethod === 'GET' && pathname === '/api/workers') {
      let list = [...db.workers];
      if (query.category !== undefined && query.category !== '') {
        const cc = validateCategory(query.category);
        if (!cc.ok) throw createHttpError(cc.message, 400);
        list = list.filter((w) => w.category === cc.value);
      }

      let serialized = list.map((w) => {
        const paidCycleStarts = db.settlements
          .filter((s) => s.workerId === w.id)
          .map((s) => s.cycleStart);
        return serializeWorker(w, paidCycleStarts);
      });

      const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';
      if (search) {
        serialized = serialized.filter(
          (w) =>
            w.name.toLowerCase().includes(search) ||
            w.role.toLowerCase().includes(search) ||
            (w.mobile && w.mobile.includes(search))
        );
      }

      serialized.sort((a, b) => {
        const aLeft = a.leftDate ? 1 : 0;
        const bLeft = b.leftDate ? 1 : 0;
        if (aLeft !== bLeft) return aLeft - bLeft;
        if (aLeft === 1 && a.leftDate !== b.leftDate) {
          return b.leftDate.localeCompare(a.leftDate);
        }
        return a.name.localeCompare(b.name);
      });

      return { workers: serialized };
    }

    // POST /api/workers
    if (upperMethod === 'POST' && pathname === '/api/workers') {
      const parsed = validateWorkerPayload(body || {}, null);
      if (!parsed.ok) throw createHttpError(parsed.message, 400);

      const nowIso = new Date().toISOString();
      const worker = {
        id: nextId('wrk'),
        ...parsed.fields,
        leftDate: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.workers.push(worker);
      await writeDb(db);
      return { worker: serializeWorker(worker, []) };
    }

    // Worker-scoped routes: /api/workers/:id...
    const workerMatch = pathname.match(/^\/api\/workers\/([^/]+)(\/.*)?$/);
    if (workerMatch) {
      const workerId = workerMatch[1];
      const sub = workerMatch[2] || '';
      const worker = db.workers.find((w) => w.id === workerId);
      if (!worker) throw createHttpError('Worker not found.', 404);

      // GET /api/workers/:id
      if (upperMethod === 'GET' && sub === '') {
        const paidCycleStarts = db.settlements
          .filter((s) => s.workerId === worker.id)
          .map((s) => s.cycleStart);
        return { worker: serializeWorker(worker, paidCycleStarts) };
      }

      // PUT /api/workers/:id
      if (upperMethod === 'PUT' && sub === '') {
        const parsed = validateWorkerPayload(body || {}, worker);
        if (!parsed.ok) throw createHttpError(parsed.message, 400);

        const paidCycleStarts = db.settlements
          .filter((s) => s.workerId === worker.id)
          .map((s) => s.cycleStart);
        const hasSettlements = paidCycleStarts.length > 0;

        if (hasSettlements) {
          if (parsed.fields.startDate !== undefined && parsed.fields.startDate !== worker.startDate) {
            throw createHttpError(
              'Start date cannot be changed after the first salary payment.',
              400
            );
          }
          if (
            parsed.fields.cycleStartDay !== undefined &&
            parsed.fields.cycleStartDay !== worker.cycleStartDay
          ) {
            throw createHttpError(
              'Salary cycle start day cannot be changed after the first salary payment.',
              400
            );
          }
        }

        const nextStartDate =
          parsed.fields.startDate !== undefined ? parsed.fields.startDate : worker.startDate;
        if (worker.leftDate && nextStartDate > worker.leftDate) {
          throw createHttpError('Start date cannot be after the worker\'s leaving date.', 400);
        }

        if (nextStartDate > worker.startDate) {
          const hasEarlier =
            db.attendance.some((a) => a.workerId === worker.id && a.date < nextStartDate) ||
            db.entries.some((e) => e.workerId === worker.id && e.date < nextStartDate);
          if (hasEarlier) {
            throw createHttpError(
              'Start date cannot be moved after existing attendance or money entries.',
              400
            );
          }
        }

        Object.assign(worker, parsed.fields, { updatedAt: new Date().toISOString() });
        await writeDb(db);
        return { worker: serializeWorker(worker, paidCycleStarts) };
      }

      // DELETE /api/workers/:id
      if (upperMethod === 'DELETE' && sub === '') {
        db.workers = db.workers.filter((w) => w.id !== worker.id);
        db.attendance = db.attendance.filter((a) => a.workerId !== worker.id);
        db.entries = db.entries.filter((e) => e.workerId !== worker.id);
        db.settlements = db.settlements.filter((s) => s.workerId !== worker.id);
        await writeDb(db);
        return { deleted: true, id: worker.id };
      }

      // POST /api/workers/:id/left
      if (upperMethod === 'POST' && sub === '/left') {
        let leftDate = today;
        if (body && body.leftDate !== undefined) {
          const dc = validateDateString(body.leftDate, 'Leaving date');
          if (!dc.ok) throw createHttpError(dc.message, 400);
          leftDate = dc.value;
        }
        if (leftDate < worker.startDate) {
          throw createHttpError('Leaving date cannot be before the worker\'s start date.', 400);
        }

        const paidCycleStarts = db.settlements
          .filter((s) => s.workerId === worker.id)
          .map((s) => s.cycleStart);
        if (paidCycleStarts.some((cs) => cs > leftDate)) {
          throw createHttpError(
            'Leaving date cannot be before an already paid salary cycle.',
            400
          );
        }
        if (db.entries.some((e) => e.workerId === worker.id && e.date > leftDate)) {
          throw createHttpError(
            'Cannot set leaving date before an existing advance or extra entry.',
            400
          );
        }

        db.attendance = db.attendance.filter(
          (a) => !(a.workerId === worker.id && a.date > leftDate)
        );
        worker.leftDate = leftDate;
        worker.updatedAt = new Date().toISOString();
        await writeDb(db);
        return { worker: serializeWorker(worker, paidCycleStarts) };
      }

      // POST /api/workers/:id/rejoin
      if (upperMethod === 'POST' && sub === '/rejoin') {
        const paidCycleStarts = db.settlements
          .filter((s) => s.workerId === worker.id)
          .map((s) => s.cycleStart);
        worker.leftDate = null;
        worker.updatedAt = new Date().toISOString();
        await writeDb(db);
        return { worker: serializeWorker(worker, paidCycleStarts) };
      }

      // GET /api/workers/:id/cycle
      if (upperMethod === 'GET' && sub === '/cycle') {
        let targetDate = worker.leftDate && worker.leftDate < today ? worker.leftDate : today;
        if (query.date !== undefined && query.date !== '') {
          const dc = validateDateString(query.date, 'Date');
          if (!dc.ok) throw createHttpError(dc.message, 400);
          targetDate = dc.value;
        }

        const cycle = getCycleForDate(targetDate, worker.cycleStartDay);
        const firstCycle = getCycleForDate(worker.startDate, worker.cycleStartDay);
        const previousCycle = getPreviousCycle(cycle.cycleStart, worker.cycleStartDay);
        const nextCycle = getNextCycle(cycle.cycleStart, worker.cycleStartDay);

        const attendanceRows = db.attendance.filter(
          (a) =>
            a.workerId === worker.id && a.date >= cycle.cycleStart && a.date <= cycle.cycleEnd
        );
        const entryRows = db.entries
          .filter(
            (e) =>
              e.workerId === worker.id && e.date >= cycle.cycleStart && e.date <= cycle.cycleEnd
          )
          .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

        const settlements = db.settlements
          .filter((s) => s.workerId === worker.id)
          .sort((a, b) => b.cycleStart.localeCompare(a.cycleStart));

        const paidCycleStarts = settlements.map((s) => s.cycleStart);
        const settlementForCycle =
          settlements.find((s) => s.cycleStart === cycle.cycleStart) || null;
        const latestSettlement = settlements.length > 0 ? settlements[0] : null;
        const canReopen = Boolean(
          settlementForCycle && latestSettlement && settlementForCycle.id === latestSettlement.id
        );

        const oldestUnpaid = getOldestUnpaidCycle({
          startDate: worker.startDate,
          leftDate: worker.leftDate || null,
          cycleStartDay: worker.cycleStartDay,
          paidCycleStarts,
        });

        const liveSummary = calculateCycleSalary({
          worker,
          cycleStart: cycle.cycleStart,
          cycleEnd: cycle.cycleEnd,
          attendance: attendanceRows,
          entries: entryRows,
          today,
        });
        const summary = settlementForCycle ? settlementForCycle.breakdown : liveSummary;

        const attendanceMap = new Map(attendanceRows.map((a) => [a.date, a.status]));
        const weeklyOff = worker.weeklyOff === undefined ? null : worker.weeklyOff;

        const days = eachDateInRange(cycle.cycleStart, cycle.cycleEnd).map((d) => {
          const dow = dayOfWeek(d);
          const isEmployed = Boolean(
            liveSummary.employedStart &&
              d >= liveSummary.employedStart &&
              d <= liveSummary.employedEnd
          );
          return {
            date: d,
            dayOfWeek: dow,
            isWeeklyOff: weeklyOff !== null && dow === weeklyOff,
            isEmployed,
            isFuture: d > today,
            status: attendanceMap.get(d) || null,
          };
        });

        const markPaidCheck = canMarkCycleAsPaid({
          worker,
          cycleStart: cycle.cycleStart,
          cycleEnd: cycle.cycleEnd,
          oldestUnpaidCycleStart: oldestUnpaid ? oldestUnpaid.cycleStart : null,
          isAlreadyPaid: Boolean(settlementForCycle),
          today,
        });

        return {
          today,
          worker: serializeWorker(worker, paidCycleStarts),
          cycle: {
            cycleStart: cycle.cycleStart,
            cycleEnd: cycle.cycleEnd,
            cycleDays: cycle.cycleDays,
            previousCycleDate: previousCycle.cycleStart,
            nextCycleDate: nextCycle.cycleStart,
            hasPreviousCycle: cycle.cycleStart > firstCycle.cycleStart,
            hasNextCycle: !worker.leftDate || nextCycle.cycleStart <= worker.leftDate,
          },
          days,
          entries: entryRows,
          summary,
          isPaid: Boolean(settlementForCycle),
          settlement: settlementForCycle ? serializeSettlement(settlementForCycle, canReopen) : null,
          isOldestUnpaid: Boolean(
            !settlementForCycle && oldestUnpaid && oldestUnpaid.cycleStart === cycle.cycleStart
          ),
          canMarkPaid: markPaidCheck.ok,
          markPaidBlockedReason: markPaidCheck.ok ? null : markPaidCheck.message,
          canReopen,
        };
      }

      // POST /api/workers/:id/entries
      if (upperMethod === 'POST' && sub === '/entries') {
        const { type, amount, date, note } = body || {};
        if (!ENTRY_TYPES.includes(type)) {
          throw createHttpError('Entry type must be advance or extra.', 400);
        }
        const amountCheck = validateWholeRupees(amount, 'Amount');
        if (!amountCheck.ok) throw createHttpError(amountCheck.message, 400);

        const dateCheck = validateEntryDate({ date, worker });
        if (!dateCheck.ok) throw createHttpError(dateCheck.message, 400);

        let cleanNote = '';
        if (note !== undefined && note !== null) {
          if (typeof note !== 'string') throw createHttpError('Note must be text.', 400);
          cleanNote = note.trim().slice(0, 200);
        }

        if (isCyclePaidForDate(db, worker, date)) {
          throw createHttpError(
            'This salary cycle is already marked as paid. Entries cannot be added.',
            409
          );
        }

        const entry = {
          id: nextId('ent'),
          workerId: worker.id,
          type,
          amount: amountCheck.value,
          date,
          note: cleanNote,
          carriedFrom: null,
          createdAt: new Date().toISOString(),
        };
        db.entries.push(entry);
        await writeDb(db);
        return { entry };
      }

      // GET /api/workers/:id/settlements
      if (upperMethod === 'GET' && sub === '/settlements') {
        const settlements = db.settlements
          .filter((s) => s.workerId === worker.id)
          .sort((a, b) => b.cycleStart.localeCompare(a.cycleStart));
        return {
          settlements: settlements.map((s, idx) => serializeSettlement(s, idx === 0)),
        };
      }

      // POST /api/workers/:id/settlements
      if (upperMethod === 'POST' && sub === '/settlements') {
        const { cycleStart, method: payMethod, paidOn: rawPaidOn } = body || {};
        const csc = validateDateString(cycleStart, 'Cycle start date');
        if (!csc.ok) throw createHttpError(csc.message, 400);

        if (!PAYMENT_METHODS.includes(payMethod)) {
          throw createHttpError('Payment method must be cash, upi, or bank.', 400);
        }

        let paidOn = today;
        if (rawPaidOn !== undefined && rawPaidOn !== '') {
          const poc = validateDateString(rawPaidOn, 'Paid date');
          if (!poc.ok) throw createHttpError(poc.message, 400);
          paidOn = poc.value;
        }

        const expectedCycle = getCycleForDate(csc.value, worker.cycleStartDay);
        if (expectedCycle.cycleStart !== csc.value) {
          throw createHttpError('Invalid cycleStart for this worker\'s salary cycle.', 400);
        }

        const settlements = db.settlements.filter((s) => s.workerId === worker.id);
        const paidCycleStarts = settlements.map((s) => s.cycleStart);
        const isAlreadyPaid = paidCycleStarts.includes(expectedCycle.cycleStart);
        const oldestUnpaid = getOldestUnpaidCycle({
          startDate: worker.startDate,
          leftDate: worker.leftDate || null,
          cycleStartDay: worker.cycleStartDay,
          paidCycleStarts,
        });

        const paidCheck = canMarkCycleAsPaid({
          worker,
          cycleStart: expectedCycle.cycleStart,
          cycleEnd: expectedCycle.cycleEnd,
          oldestUnpaidCycleStart: oldestUnpaid ? oldestUnpaid.cycleStart : null,
          isAlreadyPaid,
          today,
        });
        if (!paidCheck.ok) {
          throw createHttpError(paidCheck.message, isAlreadyPaid ? 409 : 400);
        }

        const attendanceRows = db.attendance.filter(
          (a) =>
            a.workerId === worker.id &&
            a.date >= expectedCycle.cycleStart &&
            a.date <= expectedCycle.cycleEnd
        );
        const entryRows = db.entries.filter(
          (e) =>
            e.workerId === worker.id &&
            e.date >= expectedCycle.cycleStart &&
            e.date <= expectedCycle.cycleEnd
        );

        const summary = calculateCycleSalary({
          worker,
          cycleStart: expectedCycle.cycleStart,
          cycleEnd: expectedCycle.cycleEnd,
          attendance: attendanceRows,
          entries: entryRows,
          today,
        });

        const settlement = {
          id: nextId('stl'),
          workerId: worker.id,
          cycleStart: expectedCycle.cycleStart,
          cycleEnd: expectedCycle.cycleEnd,
          breakdown: summary,
          payable: summary.paymentAmount,
          paidOn,
          method: payMethod,
          createdAt: new Date().toISOString(),
        };
        db.settlements.push(settlement);

        let carriedEntry = null;
        if (summary.carryForwardAmount > 0 && summary.carryForwardDate) {
          carriedEntry = {
            id: nextId('ent'),
            workerId: worker.id,
            type: 'advance',
            amount: summary.carryForwardAmount,
            date: summary.carryForwardDate,
            note: `Carried forward from ${expectedCycle.cycleStart} to ${expectedCycle.cycleEnd}`,
            carriedFrom: settlement.id,
            createdAt: new Date().toISOString(),
          };
          db.entries.push(carriedEntry);
        }

        await writeDb(db);
        return {
          settlement: serializeSettlement(settlement, true),
          carriedEntry,
        };
      }
    }

    // DELETE /api/entries/:id
    const entryMatch = pathname.match(/^\/api\/entries\/([^/]+)$/);
    if (upperMethod === 'DELETE' && entryMatch) {
      const entryId = entryMatch[1];
      const idx = db.entries.findIndex((e) => e.id === entryId);
      if (idx < 0) throw createHttpError('Entry not found.', 404);

      const entry = db.entries[idx];
      if (entry.carriedFrom) {
        throw createHttpError(
          'This advance was carried forward from a paid cycle. Reopen that settlement to remove it.',
          409
        );
      }

      const worker = db.workers.find((w) => w.id === entry.workerId);
      if (!worker) throw createHttpError('Worker not found.', 404);

      if (isCyclePaidForDate(db, worker, entry.date)) {
        throw createHttpError(
          'This salary cycle is already marked as paid. Entries cannot be deleted.',
          409
        );
      }

      db.entries.splice(idx, 1);
      await writeDb(db);
      return { deleted: true, id: entry.id };
    }

    // DELETE /api/settlements/:id
    const settlementMatch = pathname.match(/^\/api\/settlements\/([^/]+)$/);
    if (upperMethod === 'DELETE' && settlementMatch) {
      const settlementId = settlementMatch[1];
      const settlement = db.settlements.find((s) => s.id === settlementId);
      if (!settlement) throw createHttpError('Settlement not found.', 404);

      const workerSettlements = db.settlements
        .filter((s) => s.workerId === settlement.workerId)
        .sort((a, b) => b.cycleStart.localeCompare(a.cycleStart));

      if (!workerSettlements[0] || workerSettlements[0].id !== settlement.id) {
        throw createHttpError('Only the latest settlement can be reopened.', 409);
      }

      db.entries = db.entries.filter((e) => e.carriedFrom !== settlement.id);
      db.settlements = db.settlements.filter((s) => s.id !== settlement.id);
      await writeDb(db);

      return {
        reopened: true,
        id: settlement.id,
        workerId: settlement.workerId,
        cycleStart: settlement.cycleStart,
      };
    }

    throw createHttpError('API route not found.', 404);
  });
}
