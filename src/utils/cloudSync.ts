import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  type DocumentData,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  IncomeEntry,
  Preorder,
  TariffSettings,
  WorkBlockType,
} from '../types/calculator';
import { DEFAULT_TARIFFS } from './calculations';
import {
  sanitizeCustomAddressesList,
  sanitizeSourceTagsList,
  sanitizeSuppressedAddressesList,
} from './storage';

const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.min(max, Math.max(min, n));
};

const safeId = (raw: string): string => {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `entry-${Date.now()}`;
};

const truncate = (text: string, maxLen: number): string =>
  text.trim().slice(0, maxLen);

const ALLOWED_WORK_TYPES: readonly WorkBlockType[] = [
  'hourly',
  'materials',
  'roofing',
  'piano',
];

export function sanitizeTariffs(t: TariffSettings): TariffSettings {
  return {
    firstHourRate: clamp(t.firstHourRate, 0, 100000, DEFAULT_TARIFFS.firstHourRate),
    subsequentHourRate: clamp(t.subsequentHourRate, 0, 100000, DEFAULT_TARIFFS.subsequentHourRate),
    extraFloorRate: clamp(t.extraFloorRate, 0, 100000, DEFAULT_TARIFFS.extraFloorRate),
    pianoBaseRate: clamp(t.pianoBaseRate, 0, 100000, DEFAULT_TARIFFS.pianoBaseRate),
    pianoFloorRate: clamp(t.pianoFloorRate, 0, 100000, DEFAULT_TARIFFS.pianoFloorRate),
    pianoDefaultNorm: clamp(t.pianoDefaultNorm, 1, 50, DEFAULT_TARIFFS.pianoDefaultNorm),
    roofingPerRollFloorRate: clamp(
      t.roofingPerRollFloorRate,
      0,
      100000,
      DEFAULT_TARIFFS.roofingPerRollFloorRate
    ),
    roofingDefaultRoofSurcharge: clamp(
      t.roofingDefaultRoofSurcharge,
      0,
      100000,
      DEFAULT_TARIFFS.roofingDefaultRoofSurcharge
    ),
    nightWeekendMultiplier: clamp(
      t.nightWeekendMultiplier,
      1,
      10,
      DEFAULT_TARIFFS.nightWeekendMultiplier
    ),
    suburbPerLoaderRate: clamp(
      t.suburbPerLoaderRate,
      0,
      100000,
      DEFAULT_TARIFFS.suburbPerLoaderRate
    ),
  };
}

export function areTariffsEqual(a: TariffSettings, b: TariffSettings): boolean {
  const sa = sanitizeTariffs(a);
  const sb = sanitizeTariffs(b);
  return (
    sa.firstHourRate === sb.firstHourRate &&
    sa.subsequentHourRate === sb.subsequentHourRate &&
    sa.extraFloorRate === sb.extraFloorRate &&
    sa.pianoBaseRate === sb.pianoBaseRate &&
    sa.pianoFloorRate === sb.pianoFloorRate &&
    sa.pianoDefaultNorm === sb.pianoDefaultNorm &&
    sa.roofingPerRollFloorRate === sb.roofingPerRollFloorRate &&
    sa.roofingDefaultRoofSurcharge === sb.roofingDefaultRoofSurcharge &&
    sa.nightWeekendMultiplier === sb.nightWeekendMultiplier &&
    sa.suburbPerLoaderRate === sb.suburbPerLoaderRate
  );
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeMaterialCounter(
  raw: unknown
): { price: number; qty: number } | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as { price?: unknown; qty?: unknown };
  return {
    price: clamp(obj.price, 0, 1000000, 0),
    qty: clamp(obj.qty, 0, 100000, 0),
  };
}

function buildSanitizedDetails(entry: IncomeEntry): Record<string, unknown> | undefined {
  if (!entry.details) return undefined;
  const d = entry.details;
  const workType: WorkBlockType = ALLOWED_WORK_TYPES.includes(d.workType)
    ? d.workType
    : 'hourly';

  const cleaned = stripUndefined({
    workType,
    loadersCount: clamp(d.loadersCount, 1, 100, 2),
    hours:
      typeof d.hours === 'number' && Number.isFinite(d.hours)
        ? clamp(d.hours, 0, 100, 0)
        : undefined,
    minutes:
      typeof d.minutes === 'number' && Number.isFinite(d.minutes)
        ? clamp(d.minutes, 0, 59, 0)
        : undefined,
    hourlyIndividualEnabled:
      typeof d.hourlyIndividualEnabled === 'boolean'
        ? d.hourlyIndividualEnabled
        : undefined,
    hourlyMemberDurations: Array.isArray(d.hourlyMemberDurations)
      ? d.hourlyMemberDurations.slice(0, 20).map((m) => ({
          hours: clamp(m?.hours, 0, 24, 1),
          minutes: clamp(m?.minutes, 0, 59, 0),
        }))
      : undefined,
    hourlyMyMemberIndex:
      typeof d.hourlyMyMemberIndex === 'number' && Number.isFinite(d.hourlyMyMemberIndex)
        ? clamp(d.hourlyMyMemberIndex, 0, 100, 0)
        : undefined,
    walkUpEnabled:
      typeof d.walkUpEnabled === 'boolean' ? d.walkUpEnabled : undefined,
    walkUpFloor:
      typeof d.walkUpFloor === 'number' && Number.isFinite(d.walkUpFloor)
        ? clamp(d.walkUpFloor, 1, 100, 1)
        : undefined,
    walkUpHours:
      typeof d.walkUpHours === 'number' && Number.isFinite(d.walkUpHours)
        ? clamp(d.walkUpHours, 0, 100, 0)
        : undefined,
    walkUpMinutes:
      typeof d.walkUpMinutes === 'number' && Number.isFinite(d.walkUpMinutes)
        ? clamp(d.walkUpMinutes, 0, 59, 0)
        : undefined,
    walkUpSynced:
      typeof d.walkUpSynced === 'boolean' ? d.walkUpSynced : undefined,
    hourlyHeavyEnabled:
      typeof d.hourlyHeavyEnabled === 'boolean' ? d.hourlyHeavyEnabled : undefined,
    hourlyHeavySurcharge:
      typeof d.hourlyHeavySurcharge === 'number' && Number.isFinite(d.hourlyHeavySurcharge)
        ? clamp(d.hourlyHeavySurcharge, 0, 1000000, 0)
        : undefined,
    hourlyHeavyComment:
      typeof d.hourlyHeavyComment === 'string' && d.hourlyHeavyComment.trim()
        ? truncate(d.hourlyHeavyComment, 200)
        : undefined,
    materialsFloor:
      typeof d.materialsFloor === 'number' && Number.isFinite(d.materialsFloor)
        ? clamp(d.materialsFloor, 0, 100, 0)
        : undefined,
    bags30: sanitizeMaterialCounter(d.bags30),
    bags40: sanitizeMaterialCounter(d.bags40),
    drywall: sanitizeMaterialCounter(d.drywall),
    rollsCount:
      typeof d.rollsCount === 'number' && Number.isFinite(d.rollsCount)
        ? clamp(d.rollsCount, 0, 100000, 0)
        : undefined,
    roofingFloor:
      typeof d.roofingFloor === 'number' && Number.isFinite(d.roofingFloor)
        ? clamp(d.roofingFloor, 0, 100, 0)
        : undefined,
    roofAccessEnabled:
      typeof d.roofAccessEnabled === 'boolean' ? d.roofAccessEnabled : undefined,
    roofAccessFeePerLoader:
      typeof d.roofAccessFeePerLoader === 'number' &&
      Number.isFinite(d.roofAccessFeePerLoader)
        ? clamp(d.roofAccessFeePerLoader, 0, 100000, 0)
        : undefined,
    pianoEnabled:
      typeof d.pianoEnabled === 'boolean' ? d.pianoEnabled : undefined,
    pianoNorm:
      typeof d.pianoNorm === 'number' && Number.isFinite(d.pianoNorm)
        ? clamp(d.pianoNorm, 0, 100, 0)
        : undefined,
    pianoTotalFloors:
      typeof d.pianoTotalFloors === 'number' && Number.isFinite(d.pianoTotalFloors)
        ? clamp(d.pianoTotalFloors, 0, 100, 0)
        : undefined,
    heavyItems: Array.isArray(d.heavyItems)
      ? d.heavyItems
          .filter((item) => item && typeof item === 'object')
          .slice(0, 50)
          .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : `h-${idx}`,
            title: typeof item.title === 'string' ? item.title.slice(0, 120) : '',
            price: clamp(item.price, 0, 1000000, 0),
          }))
      : undefined,
    doubleRateEnabled: Boolean(d.doubleRateEnabled),
    suburbEnabled: Boolean(d.suburbEnabled),
  });
  return cleaned;
}

function buildEntryCreatePayload(entry: IncomeEntry, uid: string): DocumentData {
  const id = safeId(entry.id);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(entry.date)
    ? entry.date
    : new Date().toISOString().slice(0, 10);
  const summary = truncate(entry.summary || 'Заказ', 300) || 'Заказ';
  const clientCreatedAt =
    entry.createdAt && entry.createdAt.length >= 10
      ? entry.createdAt.slice(0, 64)
      : new Date().toISOString();

  const payload: DocumentData = {
    id,
    ownerId: uid,
    date: validDate,
    amount: clamp(entry.amount, 0, 10000000, 0),
    summary,
    clientCreatedAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof entry.orderTotal === 'number' && Number.isFinite(entry.orderTotal)) {
    payload.orderTotal = clamp(entry.orderTotal, 0, 100000000, 0);
  }
  if (typeof entry.tipsTotal === 'number' && Number.isFinite(entry.tipsTotal)) {
    payload.tipsTotal = clamp(entry.tipsTotal, 0, 1000000, 0);
  }
  if (typeof entry.tipsPerLoader === 'number' && Number.isFinite(entry.tipsPerLoader)) {
    payload.tipsPerLoader = clamp(entry.tipsPerLoader, 0, 1000000, 0);
  }
  if (entry.tipsComment && entry.tipsComment.trim()) {
    payload.tipsComment = truncate(entry.tipsComment, 300);
  }
  if (entry.address && entry.address.trim()) {
    payload.address = truncate(entry.address, 300);
  }
  if (entry.source && entry.source.trim()) {
    payload.source = truncate(entry.source, 100);
  }
  if (entry.orderComment && entry.orderComment.trim()) {
    payload.orderComment = truncate(entry.orderComment, 500);
  }
  if (typeof entry.loadersCount === 'number' && Number.isFinite(entry.loadersCount)) {
    payload.loadersCount = clamp(entry.loadersCount, 1, 100, 2);
  }
  if (typeof entry.doubleRateEnabled === 'boolean') {
    payload.doubleRateEnabled = entry.doubleRateEnabled;
  }
  if (typeof entry.suburbEnabled === 'boolean') {
    payload.suburbEnabled = entry.suburbEnabled;
  }
  if (typeof entry.roofAccessEnabled === 'boolean') {
    payload.roofAccessEnabled = entry.roofAccessEnabled;
  }
  const details = buildSanitizedDetails(entry);
  if (details) {
    payload.details = details;
  }

  return payload;
}

function buildEntryUpdatePayload(entry: IncomeEntry): DocumentData {
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(entry.date)
    ? entry.date
    : new Date().toISOString().slice(0, 10);
  const summary = truncate(entry.summary || 'Заказ', 300) || 'Заказ';

  const details = buildSanitizedDetails(entry);

  return {
    date: validDate,
    amount: clamp(entry.amount, 0, 10000000, 0),
    summary,
    orderTotal:
      typeof entry.orderTotal === 'number' && Number.isFinite(entry.orderTotal)
        ? clamp(entry.orderTotal, 0, 100000000, 0)
        : deleteField(),
    tipsTotal:
      typeof entry.tipsTotal === 'number' && Number.isFinite(entry.tipsTotal)
        ? clamp(entry.tipsTotal, 0, 1000000, 0)
        : deleteField(),
    tipsPerLoader:
      typeof entry.tipsPerLoader === 'number' && Number.isFinite(entry.tipsPerLoader)
        ? clamp(entry.tipsPerLoader, 0, 1000000, 0)
        : deleteField(),
    tipsComment:
      entry.tipsComment && entry.tipsComment.trim()
        ? truncate(entry.tipsComment, 300)
        : deleteField(),
    address:
      entry.address && entry.address.trim()
        ? truncate(entry.address, 300)
        : deleteField(),
    source:
      entry.source && entry.source.trim()
        ? truncate(entry.source, 100)
        : deleteField(),
    orderComment:
      entry.orderComment && entry.orderComment.trim()
        ? truncate(entry.orderComment, 500)
        : deleteField(),
    loadersCount:
      typeof entry.loadersCount === 'number' && Number.isFinite(entry.loadersCount)
        ? clamp(entry.loadersCount, 1, 100, 2)
        : deleteField(),
    doubleRateEnabled:
      typeof entry.doubleRateEnabled === 'boolean'
        ? entry.doubleRateEnabled
        : deleteField(),
    suburbEnabled:
      typeof entry.suburbEnabled === 'boolean'
        ? entry.suburbEnabled
        : deleteField(),
    roofAccessEnabled:
      typeof entry.roofAccessEnabled === 'boolean'
        ? entry.roofAccessEnabled
        : deleteField(),
    details: details ?? deleteField(),
    updatedAt: serverTimestamp(),
  };
}

function readServerTimestampISO(ts: unknown): string | undefined {
  if (
    ts &&
    typeof ts === 'object' &&
    typeof (ts as { toMillis?: unknown }).toMillis === 'function'
  ) {
    const ms = (ts as { toMillis: () => number }).toMillis();
    if (Number.isFinite(ms) && ms > 0) {
      return new Date(ms).toISOString();
    }
  }
  return undefined;
}

export function docToIncomeEntry(data: DocumentData): IncomeEntry | null {
  if (!data || typeof data.id !== 'string' || typeof data.date !== 'string') {
    return null;
  }
  const updatedAtISO = readServerTimestampISO(data.updatedAt);
  const entry: IncomeEntry = {
    id: data.id,
    date: data.date,
    amount: typeof data.amount === 'number' ? data.amount : 0,
    summary: typeof data.summary === 'string' ? data.summary : 'Заказ',
    createdAt:
      typeof data.clientCreatedAt === 'string'
        ? data.clientCreatedAt
        : new Date().toISOString(),
    ...(updatedAtISO ? { updatedAt: updatedAtISO } : {}),
  };
  if (typeof data.orderTotal === 'number') entry.orderTotal = data.orderTotal;
  if (typeof data.tipsTotal === 'number') entry.tipsTotal = data.tipsTotal;
  if (typeof data.tipsPerLoader === 'number') entry.tipsPerLoader = data.tipsPerLoader;
  if (typeof data.tipsComment === 'string' && data.tipsComment) {
    entry.tipsComment = data.tipsComment;
  }
  if (typeof data.address === 'string' && data.address) {
    entry.address = data.address;
  }
  if (typeof data.source === 'string' && data.source) {
    entry.source = data.source;
  }
  if (typeof data.orderComment === 'string' && data.orderComment) {
    entry.orderComment = data.orderComment;
  }
  if (typeof data.loadersCount === 'number') entry.loadersCount = data.loadersCount;
  if (typeof data.doubleRateEnabled === 'boolean') {
    entry.doubleRateEnabled = data.doubleRateEnabled;
  }
  if (typeof data.suburbEnabled === 'boolean') entry.suburbEnabled = data.suburbEnabled;
  if (typeof data.roofAccessEnabled === 'boolean') {
    entry.roofAccessEnabled = data.roofAccessEnabled;
  }
  if (data.details && typeof data.details === 'object') {
    entry.details = data.details as IncomeEntry['details'];
  }
  return entry;
}

export interface CloudUserProfileResult {
  exists: boolean;
  tariffs: TariffSettings | null;
  sourceTags: string[] | null;
  suppressedAddresses: string[] | null;
  customAddresses: string[] | null;
}

function extractUserProfileData(data: DocumentData | undefined): CloudUserProfileResult {
  if (!data) {
    return {
      exists: false,
      tariffs: null,
      sourceTags: null,
      suppressedAddresses: null,
      customAddresses: null,
    };
  }
  return {
    exists: true,
    tariffs:
      data.tariffs && typeof data.tariffs === 'object'
        ? sanitizeTariffs({ ...DEFAULT_TARIFFS, ...data.tariffs })
        : null,
    sourceTags: Array.isArray(data.sourceTags)
      ? sanitizeSourceTagsList(data.sourceTags)
      : null,
    suppressedAddresses: Array.isArray(data.suppressedAddresses)
      ? sanitizeSuppressedAddressesList(data.suppressedAddresses)
      : null,
    customAddresses: Array.isArray(data.customAddresses)
      ? sanitizeCustomAddressesList(data.customAddresses)
      : null,
  };
}

export async function ensureUserProfile(
  uid: string,
  tariffs: TariffSettings,
  sourceTags?: string[],
  suppressedAddresses?: string[],
  customAddresses?: string[]
): Promise<CloudUserProfileResult> {
  if (!db) {
    return {
      exists: false,
      tariffs: null,
      sourceTags: null,
      suppressedAddresses: null,
      customAddresses: null,
    };
  }
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        tariffs: sanitizeTariffs(tariffs),
        ...(sourceTags && sourceTags.length > 0
          ? { sourceTags: sanitizeSourceTagsList(sourceTags) }
          : {}),
        ...(suppressedAddresses && suppressedAddresses.length > 0
          ? { suppressedAddresses: sanitizeSuppressedAddressesList(suppressedAddresses) }
          : {}),
        ...(customAddresses && customAddresses.length > 0
          ? { customAddresses: sanitizeCustomAddressesList(customAddresses) }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        exists: false,
        tariffs: null,
        sourceTags: null,
        suppressedAddresses: null,
        customAddresses: null,
      };
    }
    return extractUserProfileData(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: CloudUserProfileResult) => void,
  onSyncError: (err: Error) => void
): () => void {
  if (!db) return () => {};
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  return onSnapshot(
    userRef,
    (snapshot) => {
      if (!snapshot.exists()) return;
      onData(extractUserProfileData(snapshot.data()));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, userPath);
      } catch (wrapped) {
        onSyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export interface LocalSyncState {
  entries: IncomeEntry[];
  preorders: Preorder[];
  tariffs: TariffSettings;
  sourceTags: string[];
  suppressedAddresses: string[];
  customAddresses: string[];
}

export interface CloudStateSnapshot {
  profileExists: boolean;
  tariffs: TariffSettings | null;
  sourceTags: string[] | null;
  suppressedAddresses: string[] | null;
  customAddresses: string[] | null;
  entries: IncomeEntry[];
  preorders: Preorder[];
}

export type SyncResolutionChoice = 'merge' | 'use-cloud' | 'use-local';

export interface SyncAnalysisResult {
  needsUserChoice: boolean;
  recommendedChoice: SyncResolutionChoice;
  localOnlyEntriesCount: number;
  cloudOnlyEntriesCount: number;
  divergentEntriesCount: number;
  localOnlyPreordersCount: number;
  cloudOnlyPreordersCount: number;
  divergentPreordersCount: number;
  tariffsConflict: boolean;
}

export async function fetchCloudState(uid: string): Promise<CloudStateSnapshot> {
  if (!db) {
    return {
      profileExists: false,
      tariffs: null,
      sourceTags: null,
      suppressedAddresses: null,
      customAddresses: null,
      entries: [],
      preorders: [],
    };
  }

  const userPath = `users/${uid}`;
  const entriesPath = `users/${uid}/entries`;
  const preordersPath = `users/${uid}/preorders`;

  let profile: CloudUserProfileResult = {
    exists: false,
    tariffs: null,
    sourceTags: null,
    suppressedAddresses: null,
    customAddresses: null,
  };
  try {
    const profileSnap = await getDoc(doc(db, 'users', uid));
    if (profileSnap.exists()) {
      profile = extractUserProfileData(profileSnap.data());
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let entries: IncomeEntry[] = [];
  try {
    const entriesQuery = query(
      collection(db, 'users', uid, 'entries'),
      where('ownerId', '==', uid),
      limit(1000)
    );
    const entriesSnap = await getDocs(entriesQuery);
    entries = entriesSnap.docs
      .map((d) => docToIncomeEntry(d.data()))
      .filter((item): item is IncomeEntry => item !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, entriesPath);
  }

  let preorders: Preorder[] = [];
  try {
    const preordersQuery = query(
      collection(db, 'users', uid, 'preorders'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const preordersSnap = await getDocs(preordersQuery);
    preorders = sortPreorders(
      preordersSnap.docs
        .map((d) => docToPreorder(d.data()))
        .filter((item): item is Preorder => item !== null)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, preordersPath);
  }

  return {
    profileExists: profile.exists,
    tariffs: profile.tariffs,
    sourceTags: profile.sourceTags,
    suppressedAddresses: profile.suppressedAddresses,
    customAddresses: profile.customAddresses,
    entries,
    preorders,
  };
}

function getRecordTimestampMs(item: { updatedAt?: string; createdAt: string }): number {
  const raw = item.updatedAt || item.createdAt;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function areEntriesMateriallyEqual(a: IncomeEntry, b: IncomeEntry): boolean {
  return (
    a.date === b.date &&
    a.amount === b.amount &&
    a.summary === b.summary &&
    (a.orderTotal ?? null) === (b.orderTotal ?? null) &&
    (a.tipsTotal ?? null) === (b.tipsTotal ?? null) &&
    (a.tipsComment ?? '') === (b.tipsComment ?? '') &&
    (a.address ?? '') === (b.address ?? '') &&
    (a.source ?? '') === (b.source ?? '') &&
    (a.orderComment ?? '') === (b.orderComment ?? '') &&
    (a.loadersCount ?? null) === (b.loadersCount ?? null)
  );
}

function arePreordersMateriallyEqual(a: Preorder, b: Preorder): boolean {
  return (
    a.orderDate === b.orderDate &&
    a.orderTime === b.orderTime &&
    (a.alarmTime ?? '') === (b.alarmTime ?? '') &&
    a.address === b.address &&
    (a.source ?? '') === (b.source ?? '') &&
    (a.comment ?? '') === (b.comment ?? '')
  );
}

export function analyzeSyncState(
  local: LocalSyncState,
  cloud: CloudStateSnapshot
): SyncAnalysisResult {
  const hasNonDefaultLocalTariffs = !areTariffsEqual(local.tariffs, DEFAULT_TARIFFS);
  const localHasRecords =
    local.entries.length > 0 || local.preorders.length > 0;
  const localHasAnyState =
    localHasRecords ||
    local.sourceTags.length > 0 ||
    local.customAddresses.length > 0 ||
    local.suppressedAddresses.length > 0 ||
    hasNonDefaultLocalTariffs;

  const cloudHasRecords =
    cloud.entries.length > 0 || cloud.preorders.length > 0;
  const cloudHasAnyState = cloud.profileExists || cloudHasRecords;

  const cloudEntriesById = new Map<string, IncomeEntry>();
  for (const e of cloud.entries) cloudEntriesById.set(safeId(e.id), e);
  const localEntriesById = new Map<string, IncomeEntry>();
  for (const e of local.entries) localEntriesById.set(safeId(e.id), e);

  let localOnlyEntriesCount = 0;
  let divergentEntriesCount = 0;
  for (const [id, le] of localEntriesById.entries()) {
    const ce = cloudEntriesById.get(id);
    if (!ce) {
      localOnlyEntriesCount += 1;
    } else if (!areEntriesMateriallyEqual(le, ce)) {
      divergentEntriesCount += 1;
    }
  }
  let cloudOnlyEntriesCount = 0;
  for (const id of cloudEntriesById.keys()) {
    if (!localEntriesById.has(id)) cloudOnlyEntriesCount += 1;
  }

  const cloudPreordersById = new Map<string, Preorder>();
  for (const p of cloud.preorders) cloudPreordersById.set(safeId(p.id), p);
  const localPreordersById = new Map<string, Preorder>();
  for (const p of local.preorders) localPreordersById.set(safeId(p.id), p);

  let localOnlyPreordersCount = 0;
  let divergentPreordersCount = 0;
  for (const [id, lp] of localPreordersById.entries()) {
    const cp = cloudPreordersById.get(id);
    if (!cp) {
      localOnlyPreordersCount += 1;
    } else if (!arePreordersMateriallyEqual(lp, cp)) {
      divergentPreordersCount += 1;
    }
  }
  let cloudOnlyPreordersCount = 0;
  for (const id of cloudPreordersById.keys()) {
    if (!localPreordersById.has(id)) cloudOnlyPreordersCount += 1;
  }

  const tariffsConflict = Boolean(
    cloud.tariffs &&
      hasNonDefaultLocalTariffs &&
      !areTariffsEqual(local.tariffs, cloud.tariffs)
  );

  // Empty local storage (e.g., new PC) + existing cloud -> strictly pull cloud cleanly
  if (!localHasAnyState && cloudHasAnyState) {
    return {
      needsUserChoice: false,
      recommendedChoice: 'use-cloud',
      localOnlyEntriesCount,
      cloudOnlyEntriesCount,
      divergentEntriesCount,
      localOnlyPreordersCount,
      cloudOnlyPreordersCount,
      divergentPreordersCount,
      tariffsConflict: false,
    };
  }

  // Empty cloud + existing local -> push local cleanly
  if (localHasAnyState && !cloudHasAnyState) {
    return {
      needsUserChoice: false,
      recommendedChoice: 'use-local',
      localOnlyEntriesCount,
      cloudOnlyEntriesCount,
      divergentEntriesCount,
      localOnlyPreordersCount,
      cloudOnlyPreordersCount,
      divergentPreordersCount,
      tariffsConflict: false,
    };
  }

  const bothHaveIndependentRecords =
    (localOnlyEntriesCount > 0 && cloudOnlyEntriesCount > 0) ||
    (localOnlyPreordersCount > 0 && cloudOnlyPreordersCount > 0);
  const hasAnyDivergence =
    divergentEntriesCount > 0 || divergentPreordersCount > 0 || tariffsConflict;

  const needsUserChoice =
    cloudHasAnyState &&
    localHasAnyState &&
    (bothHaveIndependentRecords || hasAnyDivergence);

  return {
    needsUserChoice,
    recommendedChoice: 'merge',
    localOnlyEntriesCount,
    cloudOnlyEntriesCount,
    divergentEntriesCount,
    localOnlyPreordersCount,
    cloudOnlyPreordersCount,
    divergentPreordersCount,
    tariffsConflict,
  };
}

export interface SyncExecutionResult {
  entries: IncomeEntry[];
  preorders: Preorder[];
  tariffs: TariffSettings;
  sourceTags: string[];
  suppressedAddresses: string[];
  customAddresses: string[];
  uploadedCount: number;
  downloadedCount: number;
}

export function computeResolvedSyncData(
  strategy: SyncResolutionChoice,
  local: LocalSyncState,
  cloud: CloudStateSnapshot
): {
  finalState: LocalSyncState;
  entriesToCreate: IncomeEntry[];
  entriesToUpdate: IncomeEntry[];
  entryIdsToDelete: string[];
  preordersToCreate: Preorder[];
  preordersToUpdate: Preorder[];
  preorderIdsToDelete: string[];
  shouldWriteProfile: boolean;
  uploadedCount: number;
  downloadedCount: number;
} {
  const cloudEntriesById = new Map<string, IncomeEntry>();
  for (const e of cloud.entries) cloudEntriesById.set(safeId(e.id), e);
  const localEntriesById = new Map<string, IncomeEntry>();
  for (const e of local.entries) {
    const id = safeId(e.id);
    localEntriesById.set(id, { ...e, id });
  }

  const cloudPreordersById = new Map<string, Preorder>();
  for (const p of cloud.preorders) cloudPreordersById.set(safeId(p.id), p);
  const localPreordersById = new Map<string, Preorder>();
  for (const p of local.preorders) {
    const id = safeId(p.id);
    localPreordersById.set(id, { ...p, id });
  }

  if (strategy === 'use-cloud') {
    const finalEntries = [...cloud.entries].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const finalPreorders = sortPreorders(cloud.preorders);
    const finalTariffs = cloud.tariffs
      ? sanitizeTariffs(cloud.tariffs)
      : local.tariffs;
    const finalTags = cloud.sourceTags ?? [];
    const finalSuppressed = cloud.suppressedAddresses ?? [];
    const finalCustom = cloud.customAddresses ?? [];

    const downloadedCount =
      cloud.entries.filter((e) => !localEntriesById.has(safeId(e.id))).length +
      cloud.preorders.filter((p) => !localPreordersById.has(safeId(p.id))).length;

    return {
      finalState: {
        entries: finalEntries,
        preorders: finalPreorders,
        tariffs: finalTariffs,
        sourceTags: finalTags,
        suppressedAddresses: finalSuppressed,
        customAddresses: finalCustom,
      },
      entriesToCreate: [],
      entriesToUpdate: [],
      entryIdsToDelete: [],
      preordersToCreate: [],
      preordersToUpdate: [],
      preorderIdsToDelete: [],
      shouldWriteProfile: !cloud.profileExists,
      uploadedCount: 0,
      downloadedCount,
    };
  }

  if (strategy === 'use-local') {
    const finalEntries = Array.from(localEntriesById.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const finalPreorders = sortPreorders(Array.from(localPreordersById.values()));
    const finalTariffs = sanitizeTariffs(local.tariffs);
    const finalTags = sanitizeSourceTagsList(local.sourceTags);
    const finalSuppressed = sanitizeSuppressedAddressesList(
      local.suppressedAddresses
    );
    const finalCustom = sanitizeCustomAddressesList(local.customAddresses);

    const entriesToCreate = finalEntries.filter((e) => !cloudEntriesById.has(e.id));
    const entriesToUpdate = finalEntries.filter((e) => {
      const ce = cloudEntriesById.get(e.id);
      return Boolean(ce && !areEntriesMateriallyEqual(e, ce));
    });
    const entryIdsToDelete = cloud.entries
      .map((e) => safeId(e.id))
      .filter((id) => !localEntriesById.has(id));

    const preordersToCreate = finalPreorders.filter(
      (p) => !cloudPreordersById.has(p.id)
    );
    const preordersToUpdate = finalPreorders.filter((p) => {
      const cp = cloudPreordersById.get(p.id);
      return Boolean(cp && !arePreordersMateriallyEqual(p, cp));
    });
    const preorderIdsToDelete = cloud.preorders
      .map((p) => safeId(p.id))
      .filter((id) => !localPreordersById.has(id));

    return {
      finalState: {
        entries: finalEntries,
        preorders: finalPreorders,
        tariffs: finalTariffs,
        sourceTags: finalTags,
        suppressedAddresses: finalSuppressed,
        customAddresses: finalCustom,
      },
      entriesToCreate,
      entriesToUpdate,
      entryIdsToDelete,
      preordersToCreate,
      preordersToUpdate,
      preorderIdsToDelete,
      shouldWriteProfile: true,
      uploadedCount:
        entriesToCreate.length +
        entriesToUpdate.length +
        preordersToCreate.length +
        preordersToUpdate.length,
      downloadedCount: 0,
    };
  }

  // Strategy: 'merge' (newer wins on same-ID conflict)
  const mergedEntriesMap = new Map<string, IncomeEntry>();
  const entriesToCreate: IncomeEntry[] = [];
  const entriesToUpdate: IncomeEntry[] = [];

  for (const ce of cloud.entries) {
    mergedEntriesMap.set(safeId(ce.id), ce);
  }
  for (const [id, le] of localEntriesById.entries()) {
    const ce = cloudEntriesById.get(id);
    if (!ce) {
      mergedEntriesMap.set(id, le);
      entriesToCreate.push(le);
    } else if (!areEntriesMateriallyEqual(le, ce)) {
      const localMs = getRecordTimestampMs(le);
      const cloudMs = getRecordTimestampMs(ce);
      if (localMs > cloudMs) {
        mergedEntriesMap.set(id, le);
        entriesToUpdate.push(le);
      }
    }
  }

  const mergedPreordersMap = new Map<string, Preorder>();
  const preordersToCreate: Preorder[] = [];
  const preordersToUpdate: Preorder[] = [];

  for (const cp of cloud.preorders) {
    mergedPreordersMap.set(safeId(cp.id), cp);
  }
  for (const [id, lp] of localPreordersById.entries()) {
    const cp = cloudPreordersById.get(id);
    if (!cp) {
      mergedPreordersMap.set(id, lp);
      preordersToCreate.push(lp);
    } else if (!arePreordersMateriallyEqual(lp, cp)) {
      const localMs = getRecordTimestampMs(lp);
      const cloudMs = getRecordTimestampMs(cp);
      if (localMs > cloudMs) {
        mergedPreordersMap.set(id, lp);
        preordersToUpdate.push(lp);
      }
    }
  }

  const hasNonDefaultLocalTariffs = !areTariffsEqual(local.tariffs, DEFAULT_TARIFFS);
  const finalTariffs = cloud.tariffs
    ? sanitizeTariffs(cloud.tariffs)
    : sanitizeTariffs(local.tariffs);
  const finalTags = sanitizeSourceTagsList([
    ...(cloud.sourceTags ?? []),
    ...local.sourceTags,
  ]);
  const finalSuppressed = sanitizeSuppressedAddressesList([
    ...(cloud.suppressedAddresses ?? []),
    ...local.suppressedAddresses,
  ]);
  const finalCustom = sanitizeCustomAddressesList([
    ...(cloud.customAddresses ?? []),
    ...local.customAddresses,
  ]);

  const downloadedCount =
    cloud.entries.filter((e) => !localEntriesById.has(safeId(e.id))).length +
    cloud.preorders.filter((p) => !localPreordersById.has(safeId(p.id))).length;

  const profileChanged =
    !cloud.profileExists ||
    (cloud.tariffs === null && hasNonDefaultLocalTariffs) ||
    finalTags.length > (cloud.sourceTags?.length ?? 0) ||
    finalSuppressed.length > (cloud.suppressedAddresses?.length ?? 0) ||
    finalCustom.length > (cloud.customAddresses?.length ?? 0);

  return {
    finalState: {
      entries: Array.from(mergedEntriesMap.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      ),
      preorders: sortPreorders(Array.from(mergedPreordersMap.values())),
      tariffs: finalTariffs,
      sourceTags: finalTags,
      suppressedAddresses: finalSuppressed,
      customAddresses: finalCustom,
    },
    entriesToCreate,
    entriesToUpdate,
    entryIdsToDelete: [],
    preordersToCreate,
    preordersToUpdate,
    preorderIdsToDelete: [],
    shouldWriteProfile: profileChanged,
    uploadedCount:
      entriesToCreate.length +
      entriesToUpdate.length +
      preordersToCreate.length +
      preordersToUpdate.length,
    downloadedCount,
  };
}

export async function executeSyncResolution(
  uid: string,
  strategy: SyncResolutionChoice,
  local: LocalSyncState,
  cloud: CloudStateSnapshot
): Promise<SyncExecutionResult> {
  const plan = computeResolvedSyncData(strategy, local, cloud);

  if (!db) {
    return {
      ...plan.finalState,
      uploadedCount: 0,
      downloadedCount: 0,
    };
  }

  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  if (plan.shouldWriteProfile || plan.entriesToCreate.length > 0 || plan.preordersToCreate.length > 0) {
    try {
      if (!cloud.profileExists) {
        await setDoc(userRef, {
          ownerId: uid,
          tariffs: sanitizeTariffs(plan.finalState.tariffs),
          ...(plan.finalState.sourceTags.length > 0
            ? { sourceTags: plan.finalState.sourceTags }
            : {}),
          ...(plan.finalState.suppressedAddresses.length > 0
            ? { suppressedAddresses: plan.finalState.suppressedAddresses }
            : {}),
          ...(plan.finalState.customAddresses.length > 0
            ? { customAddresses: plan.finalState.customAddresses }
            : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (plan.shouldWriteProfile) {
        await updateDoc(userRef, {
          tariffs: sanitizeTariffs(plan.finalState.tariffs),
          sourceTags: plan.finalState.sourceTags,
          suppressedAddresses: plan.finalState.suppressedAddresses,
          customAddresses: plan.finalState.customAddresses,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }

  const entriesPath = `users/${uid}/entries`;
  try {
    for (let i = 0; i < plan.entryIdsToDelete.length; i += 350) {
      const chunk = plan.entryIdsToDelete.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'users', uid, 'entries', id));
      }
      await batch.commit();
    }
    for (let i = 0; i < plan.entriesToCreate.length; i += 350) {
      const chunk = plan.entriesToCreate.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(
          doc(db, 'users', uid, 'entries', safeId(item.id)),
          buildEntryCreatePayload(item, uid)
        );
      }
      await batch.commit();
    }
    for (let i = 0; i < plan.entriesToUpdate.length; i += 350) {
      const chunk = plan.entriesToUpdate.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.update(
          doc(db, 'users', uid, 'entries', safeId(item.id)),
          buildEntryUpdatePayload(item)
        );
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, entriesPath);
  }

  const preordersPath = `users/${uid}/preorders`;
  try {
    for (let i = 0; i < plan.preorderIdsToDelete.length; i += 350) {
      const chunk = plan.preorderIdsToDelete.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'users', uid, 'preorders', id));
      }
      await batch.commit();
    }
    for (let i = 0; i < plan.preordersToCreate.length; i += 350) {
      const chunk = plan.preordersToCreate.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(
          doc(db, 'users', uid, 'preorders', safeId(item.id)),
          buildPreorderCreatePayload(item, uid)
        );
      }
      await batch.commit();
    }
    for (let i = 0; i < plan.preordersToUpdate.length; i += 350) {
      const chunk = plan.preordersToUpdate.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.update(
          doc(db, 'users', uid, 'preorders', safeId(item.id)),
          buildPreorderUpdatePayload(item)
        );
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, preordersPath);
  }

  return {
    ...plan.finalState,
    uploadedCount: plan.uploadedCount,
    downloadedCount: plan.downloadedCount,
  };
}

export function subscribeUserEntries(
  uid: string,
  onData: (entries: IncomeEntry[]) => void,
  onSyncError: (err: Error) => void
): () => void {
  if (!db) return () => {};
  const entriesPath = `users/${uid}/entries`;
  const q = query(
    collection(db, 'users', uid, 'entries'),
    where('ownerId', '==', uid),
    limit(1000)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => docToIncomeEntry(d.data()))
        .filter((item): item is IncomeEntry => item !== null)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, entriesPath);
      } catch (wrapped) {
        onSyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function pushEntryCreate(
  uid: string,
  entry: IncomeEntry,
  fallbackTariffs: TariffSettings = DEFAULT_TARIFFS
): Promise<void> {
  if (!db) return;
  const id = safeId(entry.id);
  const path = `users/${uid}/entries/${id}`;
  try {
    await ensureUserProfile(uid, fallbackTariffs);
    await setDoc(doc(db, 'users', uid, 'entries', id), buildEntryCreatePayload(entry, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function pushEntryUpdate(uid: string, entry: IncomeEntry): Promise<void> {
  if (!db) return;
  const id = safeId(entry.id);
  const path = `users/${uid}/entries/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'entries', id);
    await updateDoc(ref, buildEntryUpdatePayload(entry));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushEntryDelete(uid: string, entryId: string): Promise<void> {
  if (!db) return;
  const id = safeId(entryId);
  const path = `users/${uid}/entries/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'entries', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pushTariffs(uid: string, tariffs: TariffSettings): Promise<void> {
  if (!db) return;
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    const cleaned = sanitizeTariffs(tariffs);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        tariffs: cleaned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        tariffs: cleaned,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushSourceTags(
  uid: string,
  sourceTags: string[],
  fallbackTariffs: TariffSettings = DEFAULT_TARIFFS
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const cleaned = sanitizeSourceTagsList(sourceTags);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        tariffs: sanitizeTariffs(fallbackTariffs),
        sourceTags: cleaned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        sourceTags: cleaned,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushSuppressedAddresses(
  uid: string,
  suppressedAddresses: string[],
  fallbackTariffs: TariffSettings = DEFAULT_TARIFFS
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const cleaned = sanitizeSuppressedAddressesList(suppressedAddresses);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        tariffs: sanitizeTariffs(fallbackTariffs),
        suppressedAddresses: cleaned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        suppressedAddresses: cleaned,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushCustomAddresses(
  uid: string,
  customAddresses: string[],
  fallbackTariffs: TariffSettings = DEFAULT_TARIFFS
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const cleaned = sanitizeCustomAddressesList(customAddresses);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        tariffs: sanitizeTariffs(fallbackTariffs),
        customAddresses: cleaned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        customAddresses: cleaned,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushImportedEntries(
  uid: string,
  entries: IncomeEntry[],
  mode: 'merge' | 'replace',
  existingIdsInCloud: string[],
  tariffs?: TariffSettings
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/entries`;
  try {
    await ensureUserProfile(uid, tariffs ?? DEFAULT_TARIFFS);
    if (tariffs) {
      await pushTariffs(uid, tariffs);
    }
    const existingSet = new Set(existingIdsInCloud.map(safeId));
    if (mode === 'replace' && existingIdsInCloud.length > 0) {
      const nextIds = new Set(entries.map((e) => safeId(e.id)));
      const toDelete = existingIdsInCloud.filter((id) => !nextIds.has(safeId(id)));
      for (let i = 0; i < toDelete.length; i += 350) {
        const chunk = toDelete.slice(i, i + 350);
        const batch = writeBatch(db);
        for (const id of chunk) {
          batch.delete(doc(db, 'users', uid, 'entries', safeId(id)));
        }
        await batch.commit();
      }
    }
    for (let i = 0; i < entries.length; i += 350) {
      const chunk = entries.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const id = safeId(item.id);
        const ref = doc(db, 'users', uid, 'entries', id);
        if (existingSet.has(id)) {
          batch.update(ref, buildEntryUpdatePayload(item));
        } else {
          batch.set(ref, buildEntryCreatePayload(item, uid));
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildPreorderCreatePayload(preorder: Preorder, uid: string): DocumentData {
  const id = safeId(preorder.id);
  const orderDate = /^\d{4}-\d{2}-\d{2}$/.test(preorder.orderDate)
    ? preorder.orderDate
    : new Date().toISOString().slice(0, 10);
  const orderTime = /^\d{2}:\d{2}$/.test(preorder.orderTime)
    ? preorder.orderTime
    : '09:00';
  const alarmTime =
    preorder.alarmTime && /^\d{2}:\d{2}$/.test(preorder.alarmTime)
      ? preorder.alarmTime
      : '00:00';
  const trimmedAddress = preorder.address.trim();
  const address = trimmedAddress ? trimmedAddress.slice(0, 300) : '—';
  const clientCreatedAt =
    preorder.createdAt && preorder.createdAt.length >= 10
      ? preorder.createdAt.slice(0, 64)
      : new Date().toISOString();

  const payload: DocumentData = {
    id,
    ownerId: uid,
    orderDate,
    orderTime,
    alarmTime,
    address,
    clientCreatedAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (preorder.source && preorder.source.trim()) {
    payload.source = truncate(preorder.source, 100);
  }
  if (preorder.comment && preorder.comment.trim()) {
    payload.comment = truncate(preorder.comment, 500);
  }

  return payload;
}

function buildPreorderUpdatePayload(preorder: Preorder): DocumentData {
  const orderDate = /^\d{4}-\d{2}-\d{2}$/.test(preorder.orderDate)
    ? preorder.orderDate
    : new Date().toISOString().slice(0, 10);
  const orderTime = /^\d{2}:\d{2}$/.test(preorder.orderTime)
    ? preorder.orderTime
    : '09:00';
  const alarmTime =
    preorder.alarmTime && /^\d{2}:\d{2}$/.test(preorder.alarmTime)
      ? preorder.alarmTime
      : '00:00';
  const trimmedAddress = preorder.address.trim();
  const address = trimmedAddress ? trimmedAddress.slice(0, 300) : '—';

  return {
    orderDate,
    orderTime,
    alarmTime,
    address,
    source:
      preorder.source && preorder.source.trim()
        ? truncate(preorder.source, 100)
        : deleteField(),
    comment:
      preorder.comment && preorder.comment.trim()
        ? truncate(preorder.comment, 500)
        : deleteField(),
    updatedAt: serverTimestamp(),
  };
}

export function docToPreorder(data: DocumentData): Preorder | null {
  if (
    !data ||
    typeof data.id !== 'string' ||
    typeof data.orderDate !== 'string' ||
    typeof data.orderTime !== 'string'
  ) {
    return null;
  }
  const rawAddress = typeof data.address === 'string' ? data.address : '';
  const updatedAtISO = readServerTimestampISO(data.updatedAt);
  const preorder: Preorder = {
    id: data.id,
    orderDate: data.orderDate,
    orderTime: data.orderTime,
    ...(typeof data.alarmTime === 'string' && data.alarmTime !== '00:00'
      ? { alarmTime: data.alarmTime }
      : {}),
    address: rawAddress === '—' ? '' : rawAddress,
    createdAt:
      typeof data.clientCreatedAt === 'string'
        ? data.clientCreatedAt
        : new Date().toISOString(),
    ...(updatedAtISO ? { updatedAt: updatedAtISO } : {}),
  };
  if (typeof data.source === 'string' && data.source) {
    preorder.source = data.source;
  }
  if (typeof data.comment === 'string' && data.comment) {
    preorder.comment = data.comment;
  }
  return preorder;
}

export function sortPreorders(list: Preorder[]): Preorder[] {
  return [...list].sort((a, b) => {
    const byDate = a.orderDate.localeCompare(b.orderDate);
    if (byDate !== 0) return byDate;
    const byTime = a.orderTime.localeCompare(b.orderTime);
    if (byTime !== 0) return byTime;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function subscribeUserPreorders(
  uid: string,
  onData: (preorders: Preorder[]) => void,
  onSyncError: (err: Error) => void
): () => void {
  if (!db) return () => {};
  const path = `users/${uid}/preorders`;
  const q = query(
    collection(db, 'users', uid, 'preorders'),
    where('ownerId', '==', uid),
    limit(500)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = sortPreorders(
        snapshot.docs
          .map((d) => docToPreorder(d.data()))
          .filter((item): item is Preorder => item !== null)
      );
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onSyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function pushPreorderCreate(
  uid: string,
  preorder: Preorder,
  fallbackTariffs: TariffSettings = DEFAULT_TARIFFS
): Promise<void> {
  if (!db) return;
  const id = safeId(preorder.id);
  const path = `users/${uid}/preorders/${id}`;
  try {
    await ensureUserProfile(uid, fallbackTariffs);
    await setDoc(
      doc(db, 'users', uid, 'preorders', id),
      buildPreorderCreatePayload(preorder, uid)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function pushPreorderUpdate(uid: string, preorder: Preorder): Promise<void> {
  if (!db) return;
  const id = safeId(preorder.id);
  const path = `users/${uid}/preorders/${id}`;
  try {
    await updateDoc(
      doc(db, 'users', uid, 'preorders', id),
      buildPreorderUpdatePayload(preorder)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushPreorderDelete(uid: string, preorderId: string): Promise<void> {
  if (!db) return;
  const id = safeId(preorderId);
  const path = `users/${uid}/preorders/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'preorders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pushImportedPreorders(
  uid: string,
  preorders: Preorder[],
  mode: 'merge' | 'replace',
  existingIdsInCloud: string[],
  fallbackTariffs: TariffSettings = DEFAULT_TARIFFS
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/preorders`;
  try {
    await ensureUserProfile(uid, fallbackTariffs);
    const existingSet = new Set(existingIdsInCloud.map(safeId));
    if (mode === 'replace' && existingIdsInCloud.length > 0) {
      const nextIds = new Set(preorders.map((p) => safeId(p.id)));
      const toDelete = existingIdsInCloud.filter((id) => !nextIds.has(safeId(id)));
      for (let i = 0; i < toDelete.length; i += 350) {
        const chunk = toDelete.slice(i, i + 350);
        const batch = writeBatch(db);
        for (const id of chunk) {
          batch.delete(doc(db, 'users', uid, 'preorders', safeId(id)));
        }
        await batch.commit();
      }
    }
    for (let i = 0; i < preorders.length; i += 350) {
      const chunk = preorders.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const id = safeId(item.id);
        const ref = doc(db, 'users', uid, 'preorders', id);
        if (existingSet.has(id)) {
          batch.update(ref, buildPreorderUpdatePayload(item));
        } else {
          batch.set(ref, buildPreorderCreatePayload(item, uid));
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
