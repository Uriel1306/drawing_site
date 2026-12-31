/** Unix time in seconds, the unit of every timestamp column. */
export const nowSeconds = (): number => Math.floor(Date.now() / 1000);
