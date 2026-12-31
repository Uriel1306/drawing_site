const KEY = /^([A-Z][A-Z0-9_]*)=/;

/** The `KEY=value` lines of `example` whose key does not appear in `current`. @param {string} example @param {string} current */
export function missingEnvLines(example, current) {
  const keyOf = (/** @type {string} */ line) => KEY.exec(line)?.[1];
  const present = new Set(current.split(/\r?\n/).map(keyOf));
  return example.split(/\r?\n/).filter((line) => keyOf(line) && !present.has(keyOf(line)));
}
