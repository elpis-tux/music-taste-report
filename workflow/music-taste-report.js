export const meta = { name: "music-taste-report", description: "Generate an evidence-based music taste report from a listener's own listening data (NetEase Cloud Music, Spotify, QQ Music, Apple Music, or manual lists). Combines Spotify-style audio features, the Rentfrow MUSIC model, Orphea four axes, melody-contour and chord-progression analysis, and voice / lyrics / listening-behaviour analysis. Audio-feature numbers are qualitative mappings unless measured audio data is supplied.", phases: ["Intake", "Parallel Analysis", "Synthesis", "Build Report", "Verify"] };

// ---------------------------------------------------------------------------
// music-taste-report — reusable workflow
//
// Inputs (args):
//   subject_name          string  Display name / alias for the listener.
//                                 Use an alias, not a real account ID.
//   source_platform       string  "netease" | "spotify" | "qq-music" |
//                                 "apple-music" | "manual" | other label.
//   top_songs             array   All-time most-played songs. Items may be
//                                 strings ("Title — Artist") or objects
//                                 { title, artist, plays, year?, language? }.
//   liked_songs           array   Liked / favourited songs, same shapes.
//   recent_songs          array   Recent listening (week / month), same shapes.
//   playlists             array   Playlist names or { name, songs: [...] }.
//   notes                 string  Free-text context the listener volunteers
//                                 (e.g. life stage, how they export the data).
//   measured_audio_features  object (optional)
//                                 Real measured audio features per song, if the
//                                 caller actually has them (e.g. from a DSP /
//                                 audio-features API export). When absent, ALL
//                                 audio-feature numbers in the report MUST be
//                                 labelled "qualitative mapping, not measured".
//
// Privacy: only run this on the listener's own data, or on someone else's
// data with that person's explicit consent. Never invent play counts,
// never infer sensitive attributes (health, politics, sexuality, ...) from
// song choices, and never present taste analysis as a psychological or
// medical diagnosis.
// ---------------------------------------------------------------------------

const inputs = args ?? {};
const subject = inputs.subject_name || "the listener";
const sourcePlatform = inputs.source_platform || "manual";
const topSongs = inputs.top_songs || [];
const likedSongs = inputs.liked_songs || [];
const recentSongs = inputs.recent_songs || [];
const playlists = inputs.playlists || [];
const notes = inputs.notes || "";
const measured = inputs.measured_audio_features || null;
const hasMeasuredAudio = measured !== null;

const totalSongs = topSongs.length + likedSongs.length + recentSongs.length;

// Shared guardrails, prepended to every agent prompt so no stage can drift.
const GUARDRAILS = [
  "Rules that override everything else:",
  "1. Evidence only: cite songs, artists and play counts exactly as supplied. Never invent a song, count, date, key, BPM or chord progression for a specific track; if you discuss a well-known progression pattern, frame it as a pattern the repertoire tends to use, not as a measured fact about one track.",
  "2. Audio features: " + (hasMeasuredAudio
    ? "measured audio features were supplied — you may quote them, and must say which values are measured."
    : "NO measured audio/DSP data was supplied. Every audio-feature number (valence, energy, BPM, ...) is a QUALITATIVE MAPPING inferred from genre, era and listening patterns. Label it exactly that way, give ranges instead of false precision, and never call it a measurement."),
  "3. Privacy and scope: this is a taste report about listening data the listener provided. Do not infer sensitive personal attributes, do not diagnose personality, mental health or any medical condition, and do not repeat any account IDs, emails or real names beyond the display name supplied.",
  "4. Uncertainty: state sample-size and data-gap limits plainly. A liked list shows collecting, a play-count list shows looping — do not conflate the two.",
  "5. Predictions are tendencies, not destiny: phrase future direction as 'more likely to …' with the evidence that supports it."
].join("\n");

const dataBlob = JSON.stringify({
  subject,
  source_platform: sourcePlatform,
  top_songs: topSongs,
  liked_songs: likedSongs,
  recent_songs: recentSongs,
  playlists,
  notes,
  measured_audio_features: measured
});

log("music-taste-report: platform=" + sourcePlatform + ", songs supplied=" + totalSongs + " (top=" + topSongs.length + ", liked=" + likedSongs.length + ", recent=" + recentSongs.length + "), measured_audio=" + hasMeasuredAudio);

if (totalSongs === 0) {
  return { __hatchWorkflowControl: "blocked", result: { blocked_reason: "no_listening_data", message: "No songs were supplied. Provide at least top_songs, liked_songs or recent_songs (about 15+ songs minimum for a meaningful report; 50-100 top songs is ideal). See templates/input.example.json for the expected shape." } };
}
if (totalSongs < 15) {
  log("Warning: only " + totalSongs + " songs supplied — the report must carry a low-confidence / small-sample caveat.");
}

// --- Phase 1: Intake -------------------------------------------------------
phase("Intake");
const intake = await agent(
  GUARDRAILS + "\n\nYou are the INTAKE stage of a music taste report workflow.\n" +
  "Audit the supplied listening data before any analysis happens:\n" +
  "- counts per list, and what each list can and cannot prove (plays = looping, likes = collecting, recent = current direction);\n" +
  "- time span and life-stage coverage if inferable from the data itself;\n" +
  "- language and platform distribution (source platform: " + sourcePlatform + "; NetEase, Spotify, QQ Music and Apple Music exports differ in what play counts and timestamps they expose — note what this source does not provide);\n" +
  "- top artists by presence / plays, using only supplied data;\n" +
  "- data gaps, duplicates across lists, and a confidence level (high / medium / low) with the reason;\n" +
  "- exactly which later claims must be labelled qualitative mapping.\n" +
  "Data: " + dataBlob,
  { key: "intake", label: "Intake and data audit", phase: "Intake", timeoutMs: 300000, schema: { type: "object", properties: { summary: { type: "string" }, counts: { type: "string" }, time_span: { type: "string" }, language_distribution: { type: "string" }, top_artists: { type: "array", items: { type: "string" } }, gaps: { type: "string" }, confidence: { type: "string" }, qualitative_mapping_notice: { type: "string" } }, required: ["summary", "counts", "gaps", "confidence"] } }
);

// --- Phase 2: Parallel analysis -------------------------------------------
phase("Parallel Analysis");
const dims = [
  {
    id: "audio",
    title: "Audio features (Spotify-style 12)",
    brief: "Map the repertoire onto the 12 Spotify-style audio features: valence, energy, danceability, tempo (BPM), key, mode (major/minor), acousticness, instrumentalness, liveness, speechiness, loudness, and duration tendency. Report each as a RANGE with a direction (e.g. 'valence: low-to-mid, falling in recent listening'), and split early / all-time vs recent whenever the data allows a comparison. Explain in one line what each feature means so a non-musician reader understands it."
  },
  {
    id: "frameworks",
    title: "MUSIC model x Orphea four axes",
    brief: "Score the listener 0-5 (0 = absent, 5 = defining) on BOTH frameworks, every score backed by named evidence songs: (a) Rentfrow MUSIC model — Mellow, Unpretentious, Sophisticated, Intense, Contemporary; (b) Orphea four axes — Beat (tempo/energy/groove), Lyrics (themes and depth), Structure (arrangement complexity), Emotion (mood range and intensity). Note where the two frameworks agree and where they disagree, and what that disagreement reveals."
  },
  {
    id: "melody",
    title: "Melody contour and chord progressions",
    brief: "Analyse the melodic shapes the repertoire keeps returning to: arch (verse low, chorus leap up, then fall), repetitive-cell (2-4 note cells looped with variation), descending-sigh (stepwise falling lines), and groove small-step (narrow-range, syncopated, slide-heavy). Analyse harmonic habits at the PATTERN level: the Japanese Royal Road progression (IV-V-iii-vi, bittersweet and deliberately unresolved — the tonic is sidestepped), the Komuro progression (vi-IV-V-I, minor opening resolving to major), the Axis progression (I-V-vi-IV) and any other recurring loops you can justify from the repertoire. Explain WHY a favoured pattern encourages looping (e.g. an unresolved ending pulls the listener back to the start). Cover melodic density, typical range, and ornamentation."
  },
  {
    id: "voice_lyrics",
    title: "Voice, lyrics and listening behaviour",
    brief: "Analyse three things: (1) vocal timbre preference — register, clarity, gender presentation only as heard in the voice, use of falsetto / vibrato, singer vs producer-led tracks; (2) lyric themes with relative weight (e.g. self and identity, life and death, seasons and nature imagery, love, youth and school, escape) — distinguish themes that are COLLECTED (appear in liked lists) from themes that are LOOPED (appear in high play counts); (3) listening behaviour — collecting vs looping, playlist archiving habits, deletion / pruning habits, and how taste evolved across the time span in the data. Do not turn lyric themes into claims about the listener's mental state."
  }
];
const analyses = await parallel(dims.map(d => async () => {
  return await agent(
    GUARDRAILS + "\n\nYou are the '" + d.title + "' analysis stage of a music taste report for " + subject + " (source platform: " + sourcePlatform + ").\n" + d.brief + "\n" +
    "Return findings as short, concrete statements, each tied to evidence from the data. Put anything you cannot support in caveats instead of findings.\n" +
    "Intake audit: " + JSON.stringify(intake) + "\nData: " + dataBlob,
    { key: "analysis-" + d.id, label: d.title, phase: "Parallel Analysis", timeoutMs: 600000, schema: { type: "object", properties: { title: { type: "string" }, findings: { type: "array", items: { type: "string" } }, evidence: { type: "array", items: { type: "string" } }, scores: { type: "string" }, caveats: { type: "string" } }, required: ["title", "findings"] } }
  );
}), { concurrency: 4 });

const clean = analyses.filter(Boolean);
log("Parallel analysis finished: " + clean.length + " of " + dims.length + " dimensions returned.");
if (clean.length < 2) {
  return { __hatchWorkflowControl: "blocked", result: { blocked_reason: "analysis_failed", message: "Too few analysis dimensions completed (" + clean.length + " of " + dims.length + "). Re-run the workflow; completed stages are cached by key and will be reused." } };
}

// --- Phase 3: Synthesis ----------------------------------------------------
phase("Synthesis");
const synthesis = await agent(
  GUARDRAILS + "\n\nYou are the SYNTHESIS stage. Combine the dimension analyses into ONE coherent portrait — do not just concatenate them.\n" +
  "Produce: a one-sentence verdict; a taste fingerprint (5-7 traits, each one line, each evidence-backed); an 'avoids' list (styles / melodic habits / vocal types the data shows the listener does NOT loop, however much they collect them); how the taste has changed over time; and exactly 3 future-direction predictions, each phrased as a tendency ('more likely to …') with its supporting trend (e.g. tempo falling, danceability rising, a language share shifting).\n" +
  "Analyses: " + JSON.stringify(clean),
  { key: "synthesis", label: "Synthesis and future direction", phase: "Synthesis", timeoutMs: 600000, schema: { type: "object", properties: { verdict: { type: "string" }, fingerprint: { type: "array", items: { type: "string" } }, avoids: { type: "array", items: { type: "string" } }, change_over_time: { type: "string" }, predictions: { type: "array", items: { type: "string" } } }, required: ["verdict", "fingerprint", "predictions"] } }
);

// --- Phase 4: Build report -------------------------------------------------
phase("Build Report");
const buildPrompt =
  GUARDRAILS + "\n\nYou are the BUILD REPORT stage. Produce the final music taste report for " + subject + ".\n" +
  "Preferred deliverable: a web page built with the artifact tools (web_static, titled 'Music Taste Report'). If artifact tools are unavailable in your environment, write the complete report as a Markdown file under workspace/your_files/music-taste-report/ and return that path as the deliverable.\n" +
  "Required structure, in this order:\n" +
  "1. Header: subject display name, source platform, data counts and time span, confidence level.\n" +
  "2. One-sentence verdict and taste fingerprint.\n" +
  "3. Listening overview: stages / eras, language distribution, top artists.\n" +
  "4. Audio features: all 12 features as ranges, early vs recent comparison, with the qualitative-mapping label visible in this section (or, if measured data was supplied, a clear measured-vs-mapped split).\n" +
  "5. Framework scores: MUSIC five factors and Orphea four axes, with evidence songs.\n" +
  "6. Melody and harmony: contour types, favoured chord-progression patterns and why they loop, density and range.\n" +
  "7. Voice, lyrics and behaviour: timbre preference, lyric-theme weights (collected vs looped), listening habits.\n" +
  "8. Avoids list.\n" +
  "9. Future direction: the 3 predictions.\n" +
  "10. Methods, limitations and privacy: name the methods (Spotify-style audio features, Rentfrow MUSIC model, Orphea four axes, Royal Road / Komuro progression analysis), state the sample limits from the intake audit, state that audio numbers are qualitative mapping unless measured data was supplied, and note the report was generated from data the listener provided.\n" +
  "Keep the design consistent throughout, readable on mobile, and do not add any song, count or fact that is not in the material below.\n" +
  "Intake: " + JSON.stringify(intake) + "\nAnalyses: " + JSON.stringify(clean) + "\nSynthesis: " + JSON.stringify(synthesis);
let report = await agent(buildPrompt, { key: "build-report", label: "Build report page", phase: "Build Report", timeoutMs: 900000, schema: { type: "object", properties: { deliverable: { type: "string" }, kind: { type: "string" } }, required: ["deliverable"] } });

// --- Phase 5: Verify (one bounded repair loop) -----------------------------
phase("Verify");
const verifyPrompt = (deliverable) =>
  "You are the VERIFY stage of a music taste report workflow. Check the deliverable against this checklist and report honestly:\n" +
  "a) all report sections from the build brief are present (header/verdict, overview, audio features, framework scores, melody & harmony, voice/lyrics/behaviour, avoids, predictions, methods & limitations);\n" +
  "b) every play count, song and artist named matches the source material — flag any invented or mismatched figure;\n" +
  "c) audio-feature numbers are labelled qualitative mapping (unless measured data was supplied, in which case measured and mapped values are distinguished);\n" +
  "d) no conclusion rests on genre labels alone, and no sensitive-attribute inference or diagnosis appears;\n" +
  "e) predictions are phrased as tendencies with evidence.\n" +
  "Set passed=true only if all five hold. If something fixable failed, set retryable=true and describe the exact fix in feedback.\n" +
  "Deliverable: " + JSON.stringify(deliverable) + "\nIntake: " + JSON.stringify(intake) + "\nSynthesis: " + JSON.stringify(synthesis);
let verify = await agent(verifyPrompt(report), { key: "verify-1", label: "Verify report", phase: "Verify", timeoutMs: 600000, schema: { type: "object", properties: { passed: { type: "boolean" }, retryable: { type: "boolean" }, feedback: { type: "string" }, blockers: { type: "array", items: { type: "string" } } }, required: ["passed", "feedback"] } });

if (!verify.passed && verify.retryable) {
  log("Verify failed with a retryable issue — running one repair pass. Feedback: " + verify.feedback);
  report = await agent(buildPrompt + "\n\nREPAIR PASS: a verifier rejected the previous version with this feedback — fix exactly these issues and rebuild the deliverable: " + verify.feedback, { key: "build-report-repair-2", label: "Repair report", phase: "Build Report", timeoutMs: 900000, schema: { type: "object", properties: { deliverable: { type: "string" }, kind: { type: "string" } }, required: ["deliverable"] } });
  verify = await agent(verifyPrompt(report), { key: "verify-2", label: "Re-verify report", phase: "Verify", timeoutMs: 600000, schema: { type: "object", properties: { passed: { type: "boolean" }, retryable: { type: "boolean" }, feedback: { type: "string" }, blockers: { type: "array", items: { type: "string" } } }, required: ["passed", "feedback"] } });
}

return {
  message: "Music taste report complete for " + subject + " (source: " + sourcePlatform + ", " + totalSongs + " songs, confidence per intake audit). Verdict: " + synthesis.verdict,
  deliverable: report.deliverable,
  deliverable_kind: report.kind || "",
  verified: verify.passed,
  verify_feedback: verify.feedback,
  fingerprint: synthesis.fingerprint,
  predictions: synthesis.predictions
};
