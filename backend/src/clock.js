/** The programme runs on Indian time, whatever time zone the server uses. */
const IST_OFFSET_MS = 5.5 * 3600 * 1000;
const istNow = () => new Date(Date.now() + IST_OFFSET_MS);

/** Today's date in India as YYYY-MM-DD. */
export const todayStr = () => istNow().toISOString().slice(0, 10);

/** Today's date in India as a date-only UTC value, comparable with parseDate(). */
export const todayDate = () => new Date(`${todayStr()}T00:00:00Z`);

/** Time in India as HH:MM. */
export const timeStr = () => istNow().toISOString().slice(11, 16);

/** Date and time in India as YYYY-MM-DDTHH:MM:SS. */
export const localDateTime = () => istNow().toISOString().slice(0, 19);
