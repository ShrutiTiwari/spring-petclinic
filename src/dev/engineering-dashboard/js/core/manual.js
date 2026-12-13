// Manual-finding reference verification (pure). A manual observation is only as good as
// its reference: if the cited line no longer contains the anchor text, the observation
// must be re-verified by a person before it is trusted again.

export const REFERENCE_STATUS = Object.freeze({
  VERIFIED: 'verified',
  MOVED: 'moved',
  DRIFTED: 'drifted',
  UNAVAILABLE: 'unavailable',
});

export function verifyReference(text, reference) {
  if (typeof text !== 'string') {
    return { status: REFERENCE_STATUS.UNAVAILABLE, message: 'The source could not be read.' };
  }
  const lines = text.split(/\r?\n/);
  const cited = lines[reference.line - 1];
  if (cited !== undefined && cited.includes(reference.anchor)) {
    return { status: REFERENCE_STATUS.VERIFIED, message: `Line ${reference.line} still contains the cited code.`, excerpt: excerpt(lines, reference) };
  }
  const found = lines.findIndex((line) => line.includes(reference.anchor));
  if (found !== -1) {
    return {
      status: REFERENCE_STATUS.MOVED,
      message: `The cited code moved from line ${reference.line} to line ${found + 1}. Re-verify the finding.`,
      actualLine: found + 1,
      excerpt: excerpt(lines, { ...reference, line: found + 1, endLine: undefined }),
    };
  }
  return { status: REFERENCE_STATUS.DRIFTED, message: 'The cited code is no longer present. The finding must be re-verified.' };
}

export function summariseVerification(results) {
  if (results.length === 0) {
    return REFERENCE_STATUS.UNAVAILABLE;
  }
  if (results.every((result) => result.status === REFERENCE_STATUS.VERIFIED)) {
    return REFERENCE_STATUS.VERIFIED;
  }
  if (results.some((result) => result.status === REFERENCE_STATUS.DRIFTED)) {
    return REFERENCE_STATUS.DRIFTED;
  }
  if (results.some((result) => result.status === REFERENCE_STATUS.MOVED)) {
    return REFERENCE_STATUS.MOVED;
  }
  return REFERENCE_STATUS.UNAVAILABLE;
}

function excerpt(lines, reference) {
  const start = reference.line;
  const end = Math.min(reference.endLine || reference.line, start + 6, lines.length);
  const result = [];
  for (let number = start; number <= end; number += 1) {
    result.push({ number, text: lines[number - 1] });
  }
  return result;
}
