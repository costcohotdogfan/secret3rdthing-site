// Act 1 -> Act 2 handoff. Act 1 writes a small snapshot of what Alder Bend charged you;
// Act 2 reads it to seed the NeighborPitch fund. Storage key lives in data, not here.

export function snapshotAct1(state, offices = {}) {
  return {
    version: 1,
    totalPaid: state.totalPaid,
    finesCount: state.finesCount,
    rejections: state.rejections,
    day: state.day,
    minute: state.minute,
    receipts: state.rows
      .filter((r) => r.feePaid > 0)
      .map((r) => ({
        id: r.formId,
        name: r.name,
        office: offices[r.office]?.shortName || r.office,
        feePaid: r.feePaid,
        isCitation: Boolean(r.isCitation),
      })),
    // What came in the mail and is already leaning against the garage wall: [{ item, quantity, from }].
    inherited: Array.isArray(state.inherited) ? state.inherited.map((g) => ({ ...g })) : [],
  };
}

export function saveHandoff(storageKey, snapshot) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(snapshot));
    return true;
  } catch (_) {
    return false;
  }
}

export function loadHandoff(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && Array.isArray(parsed.receipts) && parsed.receipts.length ? parsed : null;
  } catch (_) {
    return null;
  }
}
