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
import type { IncomeEntry, Preorder, TariffSettings } from '../types/calculator';
import { DEFAULT_TARIFFS } from './calculations';
import {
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

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function buildSanitizedDetails(entry: IncomeEntry): Record<string, unknown> | undefined {
  if (!entry.details) return undefined;
  const d = entry.details;
  const cleaned = stripUndefined({
    workType: d.workType,
    loadersCount: clamp(d.loadersCount, 1, 100, 2),
    hours: d.hours,
    minutes: d.minutes,
    hourlyIndividualEnabled: d.hourlyIndividualEnabled,
    hourlyMemberDurations: d.hourlyMemberDurations
      ? d.hourlyMemberDurations.slice(0, 20).map((m) => ({
          hours: clamp(m.hours, 0, 24, 1),
          minutes: clamp(m.minutes, 0, 59, 0),
        }))
      : undefined,
    hourlyMyMemberIndex:
      typeof d.hourlyMyMemberIndex === 'number'
        ? clamp(d.hourlyMyMemberIndex, 0, 100, 0)
        : undefined,
    walkUpEnabled: d.walkUpEnabled,
    walkUpFloor: d.walkUpFloor,
    walkUpHours: d.walkUpHours,
    walkUpMinutes: d.walkUpMinutes,
    walkUpSynced: d.walkUpSynced,
    hourlyHeavyEnabled: d.hourlyHeavyEnabled,
    hourlyHeavySurcharge:
      typeof d.hourlyHeavySurcharge === 'number'
        ? clamp(d.hourlyHeavySurcharge, 0, 1000000, 0)
        : undefined,
    hourlyHeavyComment:
      typeof d.hourlyHeavyComment === 'string' && d.hourlyHeavyComment.trim()
        ? truncate(d.hourlyHeavyComment, 200)
        : undefined,
    materialsFloor: d.materialsFloor,
    bags30: d.bags30,
    bags40: d.bags40,
    drywall: d.drywall,
    rollsCount: d.rollsCount,
    roofingFloor: d.roofingFloor,
    roofAccessEnabled: d.roofAccessEnabled,
    roofAccessFeePerLoader: d.roofAccessFeePerLoader,
    pianoEnabled: d.pianoEnabled,
    pianoNorm: d.pianoNorm,
    pianoTotalFloors: d.pianoTotalFloors,
    heavyItems: d.heavyItems ? d.heavyItems.slice(0, 50) : undefined,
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

  if (typeof entry.orderTotal === 'number') {
    payload.orderTotal = clamp(entry.orderTotal, 0, 100000000, 0);
  }
  if (typeof entry.tipsTotal === 'number') {
    payload.tipsTotal = clamp(entry.tipsTotal, 0, 1000000, 0);
  }
  if (typeof entry.tipsPerLoader === 'number') {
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
  if (typeof entry.loadersCount === 'number') {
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
      typeof entry.orderTotal === 'number'
        ? clamp(entry.orderTotal, 0, 100000000, 0)
        : deleteField(),
    tipsTotal:
      typeof entry.tipsTotal === 'number'
        ? clamp(entry.tipsTotal, 0, 1000000, 0)
        : deleteField(),
    tipsPerLoader:
      typeof entry.tipsPerLoader === 'number'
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
      typeof entry.loadersCount === 'number'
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

export function docToIncomeEntry(data: DocumentData): IncomeEntry | null {
  if (!data || typeof data.id !== 'string' || typeof data.date !== 'string') {
    return null;
  }
  const entry: IncomeEntry = {
    id: data.id,
    date: data.date,
    amount: typeof data.amount === 'number' ? data.amount : 0,
    summary: typeof data.summary === 'string' ? data.summary : 'Заказ',
    createdAt:
      typeof data.clientCreatedAt === 'string'
        ? data.clientCreatedAt
        : new Date().toISOString(),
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
  tariffs: TariffSettings | null;
  sourceTags: string[] | null;
  suppressedAddresses: string[] | null;
}

export async function ensureUserProfile(
  uid: string,
  tariffs: TariffSettings,
  sourceTags?: string[],
  suppressedAddresses?: string[]
): Promise<CloudUserProfileResult> {
  if (!db) {
    return { tariffs: null, sourceTags: null, suppressedAddresses: null };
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { tariffs: null, sourceTags: null, suppressedAddresses: null };
    }
    const data = snap.data();
    return {
      tariffs:
        data?.tariffs && typeof data.tariffs === 'object'
          ? sanitizeTariffs({ ...DEFAULT_TARIFFS, ...data.tariffs })
          : null,
      sourceTags: Array.isArray(data?.sourceTags)
        ? sanitizeSourceTagsList(data.sourceTags)
        : null,
      suppressedAddresses: Array.isArray(data?.suppressedAddresses)
        ? sanitizeSuppressedAddressesList(data.suppressedAddresses)
        : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export async function syncOnSignIn(
  uid: string,
  localEntries: IncomeEntry[],
  localTariffs: TariffSettings,
  localSourceTags: string[] = [],
  localSuppressedAddresses: string[] = []
): Promise<{
  mergedEntries: IncomeEntry[];
  cloudTariffs: TariffSettings | null;
  cloudSourceTags: string[] | null;
  cloudSuppressedAddresses: string[] | null;
  uploadedCount: number;
  downloadedCount: number;
}> {
  if (!db) {
    return {
      mergedEntries: localEntries,
      cloudTariffs: null,
      cloudSourceTags: null,
      cloudSuppressedAddresses: null,
      uploadedCount: 0,
      downloadedCount: 0,
    };
  }
  const profile = await ensureUserProfile(
    uid,
    localTariffs,
    localSourceTags,
    localSuppressedAddresses
  );
  const cloudTariffs = profile.tariffs;

  // Merge local & cloud sourceTags / suppressedAddresses cleanly
  let mergedSourceTags: string[] | null = profile.sourceTags;
  if (localSourceTags.length > 0 && profile.sourceTags !== null) {
    const combined = sanitizeSourceTagsList([
      ...profile.sourceTags,
      ...localSourceTags,
    ]);
    if (combined.length > profile.sourceTags.length) {
      mergedSourceTags = combined;
      void pushSourceTags(uid, combined);
    }
  } else if (localSourceTags.length > 0 && profile.sourceTags === null) {
    mergedSourceTags = sanitizeSourceTagsList(localSourceTags);
    void pushSourceTags(uid, mergedSourceTags);
  }

  let mergedSuppressed: string[] | null = profile.suppressedAddresses;
  if (
    localSuppressedAddresses.length > 0 &&
    profile.suppressedAddresses !== null
  ) {
    const combined = sanitizeSuppressedAddressesList([
      ...profile.suppressedAddresses,
      ...localSuppressedAddresses,
    ]);
    if (combined.length > profile.suppressedAddresses.length) {
      mergedSuppressed = combined;
      void pushSuppressedAddresses(uid, combined);
    }
  } else if (
    localSuppressedAddresses.length > 0 &&
    profile.suppressedAddresses === null
  ) {
    mergedSuppressed = sanitizeSuppressedAddressesList(localSuppressedAddresses);
    void pushSuppressedAddresses(uid, mergedSuppressed);
  }

  const entriesPath = `users/${uid}/entries`;
  let cloudEntries: IncomeEntry[] = [];

  try {
    const q = query(
      collection(db, 'users', uid, 'entries'),
      where('ownerId', '==', uid),
      limit(1000)
    );
    const snap = await getDocs(q);
    cloudEntries = snap.docs
      .map((d) => docToIncomeEntry(d.data()))
      .filter((item): item is IncomeEntry => item !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, entriesPath);
  }

  const cloudById = new Map<string, IncomeEntry>();
  for (const item of cloudEntries) {
    cloudById.set(item.id, item);
  }

  const toUpload: IncomeEntry[] = [];
  for (const local of localEntries) {
    const safe = safeId(local.id);
    if (!cloudById.has(safe)) {
      toUpload.push({ ...local, id: safe });
    }
  }

  if (toUpload.length > 0) {
    try {
      for (let i = 0; i < toUpload.length; i += 350) {
        const chunk = toUpload.slice(i, i + 350);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const ref = doc(db, 'users', uid, 'entries', item.id);
          batch.set(ref, buildEntryCreatePayload(item, uid));
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, entriesPath);
    }
  }

  const localIds = new Set(localEntries.map((e) => safeId(e.id)));
  const downloadedCount = cloudEntries.filter((e) => !localIds.has(e.id)).length;

  const mergedMap = new Map<string, IncomeEntry>();
  for (const item of cloudEntries) mergedMap.set(item.id, item);
  for (const item of toUpload) mergedMap.set(item.id, item);

  const mergedEntries = Array.from(mergedMap.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  return {
    mergedEntries,
    cloudTariffs,
    cloudSourceTags: mergedSourceTags,
    cloudSuppressedAddresses: mergedSuppressed,
    uploadedCount: toUpload.length,
    downloadedCount,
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

export async function pushEntryCreate(uid: string, entry: IncomeEntry): Promise<void> {
  if (!db) return;
  const id = safeId(entry.id);
  const path = `users/${uid}/entries/${id}`;
  try {
    await ensureUserProfile(uid, DEFAULT_TARIFFS);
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
    if (mode === 'replace' && existingIdsInCloud.length > 0) {
      for (let i = 0; i < existingIdsInCloud.length; i += 350) {
        const chunk = existingIdsInCloud.slice(i, i + 350);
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
        batch.set(doc(db, 'users', uid, 'entries', id), buildEntryCreatePayload(item, uid));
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

export async function syncPreordersOnSignIn(
  uid: string,
  localPreorders: Preorder[]
): Promise<Preorder[]> {
  if (!db) return sortPreorders(localPreorders);
  const path = `users/${uid}/preorders`;
  let cloudPreorders: Preorder[] = [];

  try {
    const q = query(
      collection(db, 'users', uid, 'preorders'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    cloudPreorders = snap.docs
      .map((d) => docToPreorder(d.data()))
      .filter((item): item is Preorder => item !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  const cloudById = new Map<string, Preorder>();
  for (const item of cloudPreorders) {
    cloudById.set(item.id, item);
  }

  const toUpload: Preorder[] = [];
  for (const local of localPreorders) {
    const safe = safeId(local.id);
    if (!cloudById.has(safe)) {
      toUpload.push({ ...local, id: safe });
    }
  }

  if (toUpload.length > 0) {
    try {
      await ensureUserProfile(uid, DEFAULT_TARIFFS);
      for (let i = 0; i < toUpload.length; i += 350) {
        const chunk = toUpload.slice(i, i + 350);
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.set(
            doc(db, 'users', uid, 'preorders', item.id),
            buildPreorderCreatePayload(item, uid)
          );
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  const mergedMap = new Map<string, Preorder>();
  for (const item of cloudPreorders) mergedMap.set(item.id, item);
  for (const item of toUpload) mergedMap.set(item.id, item);

  return sortPreorders(Array.from(mergedMap.values()));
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

export async function pushPreorderCreate(uid: string, preorder: Preorder): Promise<void> {
  if (!db) return;
  const id = safeId(preorder.id);
  const path = `users/${uid}/preorders/${id}`;
  try {
    await ensureUserProfile(uid, DEFAULT_TARIFFS);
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
  existingIdsInCloud: string[]
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/preorders`;
  try {
    await ensureUserProfile(uid, DEFAULT_TARIFFS);
    if (mode === 'replace' && existingIdsInCloud.length > 0) {
      for (let i = 0; i < existingIdsInCloud.length; i += 350) {
        const chunk = existingIdsInCloud.slice(i, i + 350);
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
        batch.set(
          doc(db, 'users', uid, 'preorders', id),
          buildPreorderCreatePayload(item, uid)
        );
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
