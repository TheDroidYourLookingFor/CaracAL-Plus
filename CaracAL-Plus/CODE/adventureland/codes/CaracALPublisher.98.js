/** What this script is doing, for the dashboards. Everything else CaracAL+ reads from the game client itself (character-records.js), with or without scripts. */
function caracalDescribe() {
    if (typeof mrt === "object" && mrt) {
        return { text: mrt.currentStep || mrt.action, phase: mrt.phase, paused: !!mrt.cancelRequested, currentAction: mrt.currentStep || mrt.action,
            startedAt: mrt.sessionStartedAt, goldBanked: mrt.sessionGoldBanked };
    }
    return { paused: typeof scriptPaused !== "undefined" && !!scriptPaused, startedAt: typeof sessionStartedAt !== "undefined" ? sessionStartedAt : null };
}

/** Has every record written at once, for something the user is waiting to see. */
function caracalPublishNow() {
    try { parent.caracalNative.hurry(); } catch (_) { }
}

if (alNativeRecords()) parent.caracalNative.describe = caracalDescribe;
