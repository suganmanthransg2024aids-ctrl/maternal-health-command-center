/** Today's date in India as YYYY-MM-DD, whatever the device's time zone. */
export const todayInIndia = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
