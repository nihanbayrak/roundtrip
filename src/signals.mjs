// The device's state when the tester pressed send: battery, free disk, network,
// how long the app had been open. Apple reports these with every screenshot and
// crash. They are hints for whoever fixes the report, never a diagnosis: a low
// battery next to a slow screen is a correlation, not a cause.
//
// Apple also sends the tester's name and email. Roundtrip never reads them:
// case files are meant to be shared, and a tester's identity is not evidence.

/** The fields kept from a feedback record. Name and email are absent on purpose. */
export const DEVICE_FIELDS = [
  "deviceFamily", "architecture", "locale", "timeZone", "connectionType", "batteryPercentage",
  "diskBytesAvailable", "diskBytesTotal", "appUptimeInMilliseconds", "pairedAppleWatch",
  "screenWidthInPoints", "screenHeightInPoints",
];

const LOW_BATTERY = 20; // percent
const LOW_DISK = 2 * 1024 ** 3; // bytes
const JUST_OPENED = 60 * 1000; // ms
const LONG_OPEN = 30 * 60 * 1000; // ms

export function deviceState(attributes = {}) {
  const out = {};
  for (const field of DEVICE_FIELDS) if (attributes[field] != null) out[field] = attributes[field];
  return out;
}

const gb = (bytes) => `${(bytes / 1024 ** 3).toFixed(bytes < 10 * 1024 ** 3 ? 1 : 0)} GB`;
const minutes = (ms) => (ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60000)} min`);

/** Plain-language hints worth putting in front of a fixer. Each says what it is not. */
export function hints(state = {}) {
  const out = [];
  if (state.batteryPercentage != null && state.batteryPercentage < LOW_BATTERY) {
    out.push(`Battery at ${state.batteryPercentage}%: Low Power Mode may have slowed or paused background work.`);
  }
  if (state.diskBytesAvailable != null && state.diskBytesAvailable < LOW_DISK) {
    out.push(`Only ${gb(state.diskBytesAvailable)} free: writes, caches and downloads can fail on a nearly full device.`);
  }
  if (state.connectionType && /none|offline/i.test(state.connectionType)) {
    out.push("No network connection: anything that waits on a server would stall here.");
  } else if (state.connectionType && /cellular/i.test(state.connectionType)) {
    out.push(`On ${state.connectionType}: slower or metered network, so timeouts are worth checking.`);
  }
  if (state.appUptimeInMilliseconds != null && state.appUptimeInMilliseconds < JUST_OPENED) {
    out.push(`The app had been open ${minutes(state.appUptimeInMilliseconds)}: look at launch and first-screen code first.`);
  } else if (state.appUptimeInMilliseconds != null && state.appUptimeInMilliseconds > LONG_OPEN) {
    out.push(`The app had been open ${minutes(state.appUptimeInMilliseconds)}: state built up over a long session may matter.`);
  }
  return out;
}

/** One line for the case file and the reader: what the device was doing. */
export function describe(state = {}) {
  const parts = [];
  if (state.connectionType) parts.push(state.connectionType);
  if (state.batteryPercentage != null) parts.push(`battery ${state.batteryPercentage}%`);
  if (state.diskBytesAvailable != null) parts.push(`${gb(state.diskBytesAvailable)} free`);
  if (state.appUptimeInMilliseconds != null) parts.push(`open ${minutes(state.appUptimeInMilliseconds)}`);
  if (state.locale) parts.push(state.locale);
  return parts.join(", ");
}
