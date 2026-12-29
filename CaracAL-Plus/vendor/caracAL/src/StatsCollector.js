"use strict";

/** Keep saved JSON stable even when two maps have the same counters in a different order. */
function sameCounters(a, b) {
  const keys = Object.keys(a), previous = Object.keys(b);
  if (keys.length !== previous.length) return false;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key !== previous[i] || a[key] !== b[key]) return false;
  }
  return true;
}

/** A sample owns its scalar fields. Only adjacent observations in the same session can share immutable counts. */
function shareCounters(sample, previous) {
  const sameSession = previous?.sessionKey === sample.sessionKey && previous.version === sample.version;
  for (const member of sample.characters) {
    const prior = sameSession && previous.characters.find(other =>
      other.name === member.name && other.startedAt === member.startedAt);
    for (const field of ["itemCounts", "mobKills"]) {
      const counts = member[field];
      member[field] = prior && sameCounters(counts, prior[field]) ? prior[field] : Object.freeze(counts);
    }
  }
  return sample;
}

/** Share as we load a chronological file so startup does not retain every duplicate until the final thinning pass. */
function restoreSamples(raw, normalize) {
  if (!Array.isArray(raw)) return [];
  const deduped = new Map();
  let previous, lastAt = -Infinity, ordered = true;
  for (const entry of raw) {
    const sample = normalize(entry);
    if (!sample) continue;
    const at = Date.parse(sample.at);
    if (at <= lastAt) ordered = false;
    if (ordered) shareCounters(sample, previous);
    deduped.set(`${sample.sessionKey}\u0000${sample.at}`, sample);
    previous = sample;
    lastAt = at;
  }
  const samples = Array.from(deduped.values());
  if (!ordered) {
    samples.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    for (let i = 0; i < samples.length; i++) shareCounters(samples[i], samples[i - 1]);
  }
  return samples;
}

/** Append the collector's normalized minute without sorting the full history. A replacement follows other sessions in the same minute. */
function insertSample(samples, sample) {
  const at = Date.parse(sample.at);
  let end = samples.length;
  while (end && Date.parse(samples[end - 1].at) > at) end--;
  let replace = -1;
  for (let i = end - 1; i >= 0 && samples[i].at === sample.at; i--) {
    if (samples[i].sessionKey === sample.sessionKey) {
      replace = i;
      break;
    }
  }
  const next = samples.slice();
  if (replace >= 0) {
    next.splice(replace, 1);
    end--;
  }
  next.splice(end, 0, shareCounters(sample, next[end - 1]));
  return next;
}

module.exports = { restoreSamples, insertSample };
