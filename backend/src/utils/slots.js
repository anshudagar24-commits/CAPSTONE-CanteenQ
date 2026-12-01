const PICKUP_SLOTS = [
  { id: '09:00', label: '9:00 AM', shortLabel: '9:00', period: 'Morning' },
  { id: '10:00', label: '10:00 AM', shortLabel: '10:00', period: 'Morning' },
  { id: '11:00', label: '11:00 AM', shortLabel: '11:00', period: 'Morning' },
  { id: '12:00', label: '12:00 PM', shortLabel: '12:00', period: 'Lunch' },
  { id: '13:00', label: '1:00 PM', shortLabel: '1:00', period: 'Lunch' },
  { id: '14:00', label: '2:00 PM', shortLabel: '2:00', period: 'Lunch' },
  { id: '15:00', label: '3:00 PM', shortLabel: '3:00', period: 'Afternoon' },
  { id: '16:00', label: '4:00 PM', shortLabel: '4:00', period: 'Evening' },
  { id: '17:00', label: '5:00 PM', shortLabel: '5:00', period: 'Evening' },
  { id: '18:00', label: '6:00 PM', shortLabel: '6:00', period: 'Evening' },
];

const SLOT_ALIAS_MAP = new Map();
for (const slot of PICKUP_SLOTS) {
  SLOT_ALIAS_MAP.set(slot.id.toLowerCase(), slot.id);
  SLOT_ALIAS_MAP.set(slot.label.toLowerCase(), slot.id);
  SLOT_ALIAS_MAP.set(slot.shortLabel.toLowerCase(), slot.id);
}
// Extra common formats like "01:00" -> "13:00" for canteen daytime hours
SLOT_ALIAS_MAP.set('01:00', '13:00');
SLOT_ALIAS_MAP.set('02:00', '14:00');
SLOT_ALIAS_MAP.set('03:00', '15:00');
SLOT_ALIAS_MAP.set('04:00', '16:00');
SLOT_ALIAS_MAP.set('05:00', '17:00');
SLOT_ALIAS_MAP.set('06:00', '18:00');
SLOT_ALIAS_MAP.set('9:00', '09:00');

function normalizePickupSlot(rawSlot) {
  if (typeof rawSlot !== 'string') return null;
  const cleaned = rawSlot.trim().toLowerCase();
  return SLOT_ALIAS_MAP.get(cleaned) || null;
}

function getSlotMeta(slotId) {
  return PICKUP_SLOTS.find((s) => s.id === slotId) || null;
}

function getTodayDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatTokenCode(tokenNumber) {
  return `Q-${String(tokenNumber).padStart(3, '0')}`;
}

module.exports = {
  PICKUP_SLOTS,
  normalizePickupSlot,
  getSlotMeta,
  getTodayDateKey,
  formatTokenCode,
};
