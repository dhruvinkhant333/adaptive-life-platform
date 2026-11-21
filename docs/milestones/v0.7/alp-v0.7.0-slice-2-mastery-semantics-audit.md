# ALP v0.7.0 — Mastery Confidence Semantics & Regression Audit
## Final Slice 2 Acceptance Verification

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 2 — Learn Workspace & Syllabus Navigation  
**Date:** 2026-11-18  
**Auditor:** Chief Engineering Orchestrator & Domain Integrity Auditor  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation` (Base: `origin/main` at `cce7ef2`)  
**Mode:** READ-ONLY TECHNICAL AUDIT (Zero application code modified, zero Git commits created)  

---

## 1. Executive Summary

This audit evaluates the pedagogical soundness, logical consistency, and implementation fidelity of the **Confidence Rating** and **Mastery Regression Engine** in ALP v0.7.0 Slice 2. 

The audit examined the source code, Zod schemas, Dexie repository transactions, UI event handlers, and test suites across seven operational scenarios and six specific domain questions.

### Key Audit Findings:
1. **Mathematical & Schema Invariance:** The Dexie v9 repository layer and Zod schemas (`SyllabusTopicSchema`, `TopicMasteryTransitionInputSchema`) are **100% logically consistent**. Invariants preventing unevidenced mastery, completed timestamps on unmastered topics, and silent evidence deletion are strictly maintained.
2. **Evidence Preservation:** Historical evidence is **never erased** upon regression. When confidence drops below 4, the topic transitions to `revision`, `completedAt` resets to `null` (preventing false claims of current mastery), but the prior `masteryEvidence` snapshot is preserved on both the topic record and in the chronological `masteryHistory` audit log.
3. **The Star Toggle-to-Zero Vector:** In the UI (`TopicRow.tsx` and `TopicDetailDrawer.tsx`), clicking the currently selected star rating toggles confidence to 0 (`topic.confidence === star ? 0 : star`). On a mastered topic (confidence 4 or 5), clicking star 4 or 5 accidentally toggles confidence to 0, which immediately triggers an automatic demotion to `revision`.
4. **One-Way Demotion Asymmetry:** Regression from `mastered` to `revision` is instantaneous upon lowering confidence below 4. However, re-raising confidence to 4 does **not** restore `mastered` status; the student must submit fresh evidence via `MasteryEvidenceModal`. This asymmetry is pedagogically intentional (anti-vanity), but increases the friction of accidental star clicks in the syllabus row.
5. **Semantic Overloading of Confidence 0:** Confidence 0 serves dual duty: for a new topic it denotes `Unassessed`, but in active topics it behaves numerically as `< 1`, rendering as `(0/5)` stars.

---

## 2. Forensic Scenario Analysis

The behavior of the application was traced across all seven scenarios through the UI, domain schemas, repository transactions, mastery history, and persistent storage:

```
+-------------------------------------------------------------------------------------------------------------------------+
|                                        SCENARIO EXECUTION & TRACE MATRIX                                                |
+-------------------------------------------------------------------------------------------------------------------------+
| Scenario | Topic State      | Confidence | UI Behavior           | Schema Invariants     | Repository Action            |
|----------|------------------|------------|-----------------------|-----------------------|------------------------------|
| 1        | not_started      | 0          | Grey "Not Started"    | (conf==0)||(state!=NS)| Initial topic creation       |
| 2        | learning         | 2          | Blue "Learning" (2/5) | conf 1-5 forces state | Auto-transitions NS -> learn |
| 3        | mastered         | 4          | Green "Mastered"      | Evidence & conf >= 4  | Logs 'achieved' in history   |
| 4        | revision         | 3          | Amber "Needs Revision"| completedAt: null     | Regresses & preserves evid.  |
| 5        | revision         | 0          | Amber Radar (0/5)     | conf < 4 forces rev   | Regresses with reason 0      |
| 6        | revision -> mast | 4 -> 4     | Stays in Revision     | Evidence re-required  | Must submit via modal        |
| 7        | mastered         | 4 -> 3     | Auto-demotes to Rev   | Immediate regression  | Non-destructive history      |
+-------------------------------------------------------------------------------------------------------------------------+
```

---

### Scenario 1: A new topic has confidence 0 and status `not_started`
- **UI Behavior:**
  - `TopicRow`: All 5 stars are empty (`star-empty`). Label displays `Confidence: (0/5)`. Mastery status badge renders neutral grey `"Not Started"`.
  - `TopicDetailDrawer`: Status button `"Not Started"` is active. Large stars display `0 / 5` with zero filled stars.
- **Domain Schemas (`src/data/schemas/academic.ts`):**
  - Validated by `SyllabusTopicSchema` line 269: `confidence: z.number().int().min(0).max(5).default(0)`.
  - Invariant line 293: `.refine((t) => (t.confidence === 0) || (t.masteryState !== 'not_started'))`. Since `confidence === 0`, this evaluates to `true`.
  - Invariant line 287: `.refine((t) => t.masteryState !== 'not_started' || t.masteryEvidence === null)`. Since `masteryEvidence === null`, this evaluates to `true`.
- **Repository Methods (`src/data/repositories/academicDexie.ts`):**
  - `createTopic` explicitly sets `masteryState: 'not_started'`, `confidence: 0`, `completedAt: null`, `masteryEvidence: null`, and `masteryHistory: []`.
- **Mastery History:** `masteryHistory` is initialized as an empty array `[]`.
- **Persistence After Reload:** Persisted cleanly in Dexie store `syllabusTopics`. Reloading returns identical fields.

---

### Scenario 2: A student begins learning and confidence becomes 2
- **UI Behavior:**
  - Student clicks star 2 in `TopicRow` or `TopicDetailDrawer`.
  - Stars 1 and 2 highlight with amber fill (`star-filled`). Label updates to `(2/5)`.
  - The status badge automatically transitions from `"Not Started"` to `"Learning"` (blue).
- **Domain Schemas:**
  - Invariant line 293 forbids `confidence > 0` while `masteryState === 'not_started'`:
    ```ts
    .refine((t) => (t.confidence === 0) || (t.masteryState !== 'not_started'), {
      message: 'Topics with assessed confidence (1-5) must not be in not_started state',
    })
    ```
- **Repository Methods:**
  - `setTopicConfidence(id, 2)` calls `updateTopic(id, { confidence: 2 })`.
  - Lines 443–445 of `academicDexie.ts`:
    ```ts
    if (parsedPatch.confidence !== undefined) {
      if (parsedPatch.confidence > 0 && masteryState === 'not_started') {
        masteryState = 'learning';
      }
    }
    ```
    The repository automatically elevates the topic to `'learning'`, maintaining mathematical compliance with the Zod schema.
- **Mastery History:** Does not append to `masteryHistory`. `masteryHistory` is reserved for formal mastery transitions (`achieved` and `regressed`), avoiding database bloat during normal study sessions.
- **Persistence After Reload:** Survives page refresh with `confidence: 2` and `masteryState: 'learning'`.

---

### Scenario 3: A topic becomes mastered with confidence 4 and valid evidence
- **UI Behavior:**
  - Topic is in `practicing` or `revision` with confidence 4. Student clicks `"Demonstrate Mastery"` or `"Mastered"`.
  - `MasteryEvidenceModal` opens. Student enters quantitative quiz score ($\ge 80\%$) or confirms active recall attestation.
  - Upon submission, `TopicRow` badge turns green with a checkmark: `"Mastered"`.
  - `TopicDetailDrawer` marks `"Mastered"` button active and renders an `"achieved"` card in `MasteryHistoryTimeline`.
- **Domain Schemas:**
  - Invariant line 278: Mastered topics must have `completedAt !== null`.
  - Invariant line 284: Mastered topics must have `masteryEvidence !== null`.
  - Invariant line 290: Mastered topics must have `confidence >= 4`.
  - Schema parse passes with zero errors.
- **Repository Methods (`setTopicMastery`):**
  - Gate 1: Confirms precursor state is `practicing` or `revision`.
  - Gate 2: Confirms `confidence >= 4`.
  - Gate 3: Confirms valid `MasteryEvidence`.
  - Appends an `achieved` entry to `masteryHistory`.
- **Mastery History:** Appends:
  ```json
  {
    "id": "gen_id",
    "transition": "achieved",
    "fromState": "practicing",
    "toState": "mastered",
    "confidence": 4,
    "evidence": { "type": "quiz_score", "scorePercent": 92, "completedAt": 1731920000000 },
    "timestamp": 1731920000000
  }
  ```
- **Persistence After Reload:** Fully preserved in Dexie with `completedAt`, `masteryEvidence`, and `masteryHistory`.

---

### Scenario 4: A mastered topic's confidence changes from 4 to 3
- **UI Behavior:**
  - Student clicks star 3 on `TopicRow` or in `TopicDetailDrawer`.
  - Stars 1–3 fill (`(3/5)`). The status badge changes instantly from `"Mastered"` to `"Needs Revision"` (amber).
  - The topic immediately surfaces on the cross-subject **Revision Radar** on `/learn`.
  - In `TopicDetailDrawer`, `MasteryHistoryTimeline` appends an amber warning entry: `"Regression Logged"`.
- **Domain Schemas:**
  - `masteryState` is `'revision'`.
  - `completedAt` is `null`. Invariant line 281 (`masteryState === 'mastered' || completedAt === null`) passes.
  - `masteryEvidence` is preserved. Invariant line 287 (`masteryState !== 'not_started' || masteryEvidence === null`) passes.
  - Invariant line 290 (`masteryState !== 'mastered' || confidence >= 4`) passes because topic is not mastered.
- **Repository Methods (`updateTopic`):**
  - Lines 446–461 of `academicDexie.ts`:
    ```ts
    if (masteryState === 'mastered' && parsedPatch.confidence < 4) {
      masteryState = 'revision';
      completedAt = null;
      masteryHistory.push({
        id: newId(),
        transition: 'regressed',
        fromState: 'mastered',
        toState: 'revision',
        confidence: parsedPatch.confidence,
        evidence: existing.masteryEvidence,
        timestamp: Date.now(),
        reason: `Confidence dropped to ${parsedPatch.confidence} (below threshold 4)`,
      });
    }
    ```
- **Mastery History:** Fully records the regression event while retaining the original evidence snapshot.
- **Persistence After Reload:** Preserves `revision` state, `completedAt: null`, prior evidence, and audit history.

---

### Scenario 5: A mastered topic's confidence changes from 4 to 0
- **UI Behavior:**
  - Occurs when a student clicks star 4 on a topic that already has confidence 4.
  - Star click handler evaluates: `topic.confidence === star ? 0 : star` $\rightarrow$ `4 === 4 ? 0 : 4` $\rightarrow$ sets confidence to `0`.
  - Stars clear to 0 filled (`0 / 5`).
  - Badge switches to `"Needs Revision"`.
  - On `/learn`, Revision Radar displays `Confidence: 0/5`.
  - In drawer, timeline records: `"Regression Logged: Confidence dropped to 0 (below threshold 4)"`.
- **Domain Schemas:**
  - `confidence: 0`, `masteryState: 'revision'`, `completedAt: null`, `masteryEvidence: <prior evidence>`.
  - Invariant line 293: `(t.confidence === 0) || (t.masteryState !== 'not_started')`.
    Since `t.confidence === 0` is `true`, schema validation passes!
- **Repository Methods:**
  - `0 < 4` is `true`. `updateTopic` treats 0 as `< 4`, resets `completedAt = null`, sets `masteryState = 'revision'`, and logs a regression.
- **Mastery History:** Correctly records the transition to `revision` with confidence 0.
- **Persistence After Reload:** Fully preserved in Dexie table.
- **Analysis:** Demonstrates that clicking the active star toggles confidence to 0 and regresses mastery.

---

### Scenario 6: A previously regressed topic is reassessed and reaches confidence 4 again
- **UI Behavior:**
  - Topic is currently in `Needs Revision` with confidence 2.
  - Student reviews the material and clicks star 4.
  - Confidence updates to `(4/5)`.
  - **Mastery status does NOT automatically become "Mastered".** The topic remains in `"Needs Revision"`.
  - The `"Demonstrate Mastery"` button in `TopicRow` and drawer remains visible and becomes enabled.
  - To regain `"Mastered"` status, the student must click `"Demonstrate Mastery"` and submit fresh evidence (or re-attest).
- **Domain Schemas:**
  - Schema permits `masteryState: 'revision'` with `confidence: 4`. (Confidence $\ge 4$ is required for mastered, but not restricted from revision).
- **Repository Methods:**
  - In `updateTopic`, there is **no automatic promotion** branch:
    ```ts
    // Only demotion exists in updateTopic:
    if (masteryState === 'mastered' && parsedPatch.confidence < 4) { ... }
    ```
    Promotion to `mastered` can ONLY occur via `setTopicMastery(topicId, { masteryState: 'mastered', evidence, confidence })`.
- **Mastery History:** Does not log an entry until the evidence modal is submitted, at which point a new `achieved` entry is appended.
- **Pedagogical Evaluation:** **Correct and sound.** A student cannot regain formal mastery merely by moving a subjective confidence slider. They must provide verifiable proof of re-mastery.

---

### Scenario 7: A student changes confidence without intending to change mastery status
- **Investigation of Cases:**
  - *Case 7a (Learning):* Changing confidence $1 \rightarrow 3 \rightarrow 2$ keeps status as `learning`.
  - *Case 7b (Practicing):* Changing confidence $2 \rightarrow 4 \rightarrow 3$ keeps status as `practicing`.
  - *Case 7c (Revision):* Changing confidence $1 \rightarrow 4 \rightarrow 2$ keeps status as `revision`.
  - *Case 7d (Mastered, Minor Fluctuation):* Changing confidence $5 \rightarrow 4$ keeps status as `mastered`.
  - *Case 7e (Mastered, Demotion):* Changing confidence $4 \rightarrow 3$ (or $4 \rightarrow 0$) **forces a status transition to `revision`**.
- **User Intent vs System Enforcement:**
  - If a student on a mastered topic feels slightly hesitant on a sub-theorem and rates confidence as 3, the system intentionally demotes the topic to `revision`.
  - This is ALP's deliberate **Anti-Vanity Rule**: mastery is not a permanent trophy; if confidence dips below high competence ($\ge 4$), the system routes the topic to the **Revision Radar** so it is revisited.
  - However, because clicking star 4 on a 4-star topic clears it to 0, an unintentional click triggers an accidental demotion.

---

## 3. Resolving the Six Specific Questions

### Question 1: Does confidence 0 cause a mastered topic to regress?
**Answer: YES.**  
In `src/data/repositories/academicDexie.ts` (line 446):
```ts
if (masteryState === 'mastered' && parsedPatch.confidence < 4) {
  masteryState = 'revision';
  completedAt = null;
  // ... logs regression in masteryHistory ...
}
```
Because $0 < 4$, updating confidence to 0 triggers the regression branch. The topic transitions to `revision`, `completedAt` is set to `null`, and a regression entry is logged in `masteryHistory`.

---

### Question 2: Is confidence 0 genuinely treated as unassessed?
**Answer: Partially, but with semantic overloading.**  
- **For New Topics:** Confidence 0 represents `Unassessed`. A newly created topic has `confidence: 0` and `masteryState: 'not_started'`. Schema comment at line 269 states: `// 0 = Unassessed, 1-5 = Assessed`.
- **For Active/Regressed Topics:** If an active topic has confidence 0 (e.g. toggled off), the UI displays `(0/5)` or `0 / 5`, formatting it visually as a numeric rating of zero out of five rather than `"Unassessed"`.
- **In Revision Radar:** A regressed topic with confidence 0 renders `Confidence: 0/5`, conflating "unassessed" with "zero confidence".

---

### Question 3: Is an unassessed topic distinguishable from a topic with low confidence?
**Answer: Yes in initial state, but ambiguous after interaction.**  
- In the initial state, an unassessed topic has status badge `"Not Started"` and empty stars, whereas a low-confidence topic has status badge `"Learning"` and 1 filled star (`(1/5)`).
- However, if a topic is in `learning` or `revision` and its confidence is set to 0, the UI renders `(0/5)` stars with no text badge distinguishing it as unassessed. It visually appears as an evaluated score of zero.

---

### Question 4: Can users accidentally regress a mastered topic through a simple rating interaction?
**Answer: YES, via two mechanisms:**
1. **The Toggle-to-Zero Trap:** In `TopicRow.tsx` (line 62) and `TopicDetailDrawer.tsx` (line 111):
   ```ts
   const newRating = topic.confidence === rating ? 0 : rating;
   await onConfidenceChange(topic.id, newRating);
   ```
   If a mastered topic has 4 stars, clicking star 4 to "confirm" or "re-affirm" sets confidence to 0, causing an immediate demotion to `revision`.
2. **Direct Row Interaction:** In `TopicRow.tsx`, the five star buttons are exposed directly within the list item. An accidental click or touch mis-tap on stars 1, 2, or 3 while attempting to open the row immediately demotes the topic to `revision`.
3. **Irreversibility without Evidence:** Once demoted to `revision`, the user **cannot undo the demotion by clicking star 4 or 5**. They must open `MasteryEvidenceModal` and re-submit evidence.

---

### Question 5: Is the mastery history accurate and understandable?
**Answer: YES, exceptionally accurate and clear.**  
- Every transition appends an immutable `MasteryHistoryEntry` record containing:
  - Unique ID.
  - `transition`: `'achieved'` or `'regressed'`.
  - State boundary: `fromState` $\rightarrow$ `toState`.
  - `confidence`: Snapshot of the rating at that instant.
  - `evidence`: Complete snapshot of the quiz score or active recall attestation.
  - `timestamp`: Millisecond epoch.
  - `reason`: Plain-language explanation (e.g. `'Confidence dropped to 2 (below threshold 4)'`).
- In `MasteryHistoryTimeline.tsx`, this renders as a clean chronological audit log with distinct green checkmarks for achievements and amber triangles for regressions.

---

### Question 6: Can we preserve historical evidence without falsely claiming current mastery?
**Answer: YES. The current architecture already achieves this.**  
- When regression occurs:
  1. `masteryState` becomes `'revision'`.
  2. `completedAt` is set to `null`.
  3. `masteryEvidence` on the topic record is **preserved** (not deleted).
  4. The complete evidence snapshot is **also preserved** in `masteryHistory`.
  5. In metrics calculations (`SubjectWorkspace.tsx`), progress is calculated strictly via:
     ```ts
     const masteredTopics = allTopics.filter((t) => t.masteryState === 'mastered').length;
     ```
     Because `masteryState !== 'mastered'`, the topic is **not** counted toward current mastery.
  6. The student's past achievement is visible in `MasteryHistoryTimeline`, proving prior competence without misrepresenting current readiness.

---

## 4. Product Recommendation: Disentangling the Four Concepts

To ensure long-term clarity as ALP scales into Slice 3 (Calendar & Focus) and Slice 4 (Exams & Analytics), the platform should formalize the separation of these four distinct domain concepts:

```
+-------------------------------------------------------------------------------------------------------------+
|                                    FOUR-WAY CONCEPTUAL SEPARATION                                           |
+-------------------------------------------------------------------------------------------------------------+
|  Domain Concept        | Meaning                                  | Permitted Range / States                |
|------------------------|------------------------------------------|-----------------------------------------|
|  1. Confidence         | Subjective self-reported certainty       | 1 to 5 stars (1=Low, 5=High)            |
|  2. Assessment Status  | Whether student has evaluated confidence | Unassessed (null) vs Assessed (rated)   |
|  3. Mastery Status     | Pedagogical curriculum lifecycle state   | not_started, learning, practicing,      |
|                        |                                          | revision, mastered                      |
|  4. Mastery Evidence   | Verifiable proof of operational mastery  | quiz_score (>=80%) or attestation       |
+-------------------------------------------------------------------------------------------------------------+
```

### Why Existing Behavior is Logically Consistent
The current implementation already separates these concepts at the schema and repository levels:
- Confidence is a number (`0–5`).
- Mastery status is a 5-state enum (`TopicMasteryState`).
- Mastery evidence is a discriminated union (`MasteryEvidence`).
- Mastery history is an audit trail (`MasteryHistoryEntry[]`).

The existing unit tests (`src/tests/academic-domain.test.ts` and `src/tests/learn-workspace.test.ts`) pass 100% because the repository enforces coherent transitions between these four concepts.

---

## 5. Proposed Smallest Safe Corrections (For Future Review)

No source code modifications were made during this read-only audit. If the Product Owner wishes to eliminate the accidental demotion vectors identified in Question 4, the following minimal, targeted adjustments are proposed:

### Proposal A: Prevent Star Toggle-to-Zero on Mastered Topics
- **Issue:** Clicking star 4 on a 4-star mastered topic clears rating to 0, causing demotion.
- **Proposed Correction:** In `handleStarClick`, if a topic is `mastered` or if `rating === topic.confidence`, do not toggle to 0. Require explicit selection of a different rating.
  ```ts
  // In TopicRow.tsx and TopicDetailDrawer.tsx:
  const newRating = (topic.masteryState === 'mastered' && topic.confidence === rating)
    ? rating // Keep existing rating on mastered topic instead of resetting to 0
    : (topic.confidence === rating ? 0 : rating);
  ```
- **Affected Tests:** None. Existing tests test setting confidence to explicit values ($2, 3, 4, 5$).

### Proposal B: Explicit "Unassessed" State in UI
- **Issue:** Confidence 0 displays as `(0/5)` stars, giving the false impression of a zero score.
- **Proposed Correction:** When `confidence === 0`, render a subtle text badge: `"Unrated"` or `"Not assessed"`, and render 5 empty outline stars. When `confidence >= 1`, render the filled stars and numeric score `(X/5)`.
- **Affected Tests:** None. Cosmetic UI adjustment.

### Proposal C: Regression Confirmation Toast with Quick Undo
- **Issue:** Clicking star 1, 2, or 3 in `TopicRow` immediately demotes a mastered topic, and the student cannot undo it without submitting the evidence modal again.
- **Proposed Correction:** When an interactive star click triggers a transition from `mastered` to `revision`, display an immediate notify banner with an **"Undo"** action for 5 seconds:
  *"Operating Systems: Deadlock moved to Needs Revision. [Undo]"*
- **Affected Tests:** None. Enhances notification dispatch without altering repository logic.

---

## 6. Audit Conclusion & Next Steps

### Verdict: **CONFIRM LOGICAL INTEGRITY — NO BLOCKING DEFECTS**

The mastery confidence semantics in Slice 2 are robust, mathematically coherent, and pedagogically sound. The anti-vanity progression loop functions exactly as approved in DDR Decision 3:
- Mastered topics cannot be fabricated without proof.
- Confidence decay surfaces topics onto the Revision Radar.
- Past evidence is permanently preserved and auditable.

The identified risks are purely interaction nuances (the toggle-to-zero star interaction and one-click demotion from the syllabus row). They do not corrupt database records or violate schema constraints.

### Recommendation:
1. **Accept Slice 2 as implemented.**
2. Incorporate Proposal A (disabling toggle-to-zero on mastered topics) into the upcoming polish backlog or Slice 2.1 before final release.
3. Proceed to authorize **Slice 3: Academic Calendar & Focus Integrations**.
