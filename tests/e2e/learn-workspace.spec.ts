import { expect, test } from '@playwright/test';

test.describe('Learn & Academics Workspace (Slice 2)', () => {
  test.beforeEach(async ({ page }) => {
    // Clear IndexedDB before each test to guarantee fresh state
    await page.goto('/');
    await page.evaluate(async () => {
      const dbs = await window.indexedDB.databases();
      for (const db of dbs) {
        if (db.name) window.indexedDB.deleteDatabase(db.name);
      }
    });
  });

  test('academic onboarding, profile setup, and course creation flow', async ({ page }) => {
    await page.goto('/learn');

    // 1. Verify Onboarding State
    await expect(page.getByRole('heading', { name: 'Welcome to Learn & Academics' })).toBeVisible();
    const setupBtn = page.getByRole('button', { name: 'Set Up Academic Profile' });
    await expect(setupBtn).toBeVisible();

    // 2. Open Academic Profile Dialog and submit
    await setupBtn.click();
    const profileDialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await expect(profileDialog).toBeVisible();

    await profileDialog.getByLabel('Institution / University').fill('Massachusetts Institute of Technology');
    await profileDialog.getByLabel('Degree / Program Name').fill('B.S. Computer Science');
    await profileDialog.getByLabel('Current Semester').fill('3');
    await profileDialog.getByLabel('Total Semesters').fill('8');
    await profileDialog.getByLabel('Grading Scale').selectOption('gpa_10');
    await profileDialog.getByLabel(/Target GPA/).fill('9.25');

    await profileDialog.getByRole('button', { name: 'Complete Setup' }).click();
    await expect(profileDialog).not.toBeVisible();

    // 3. Verify Profile Summary in Hero
    await expect(page.getByRole('heading', { name: 'B.S. Computer Science' })).toBeVisible();
    await expect(page.getByText('Massachusetts Institute of Technology')).toBeVisible();
    await expect(page.getByText('Semester 3 of 8')).toBeVisible();
    await expect(page.getByText('Target: 9.25 / 10.0 GPA')).toBeVisible();

    // 4. Create First Subject
    const addSubjectBtn = page.getByRole('button', { name: 'Add Subject' });
    await addSubjectBtn.click();

    const subjectDialog = page.getByRole('dialog', { name: 'Add New Subject' });
    await expect(subjectDialog).toBeVisible();

    await subjectDialog.getByLabel('Subject Name').fill('Operating Systems');
    await subjectDialog.getByLabel('Course Code').fill('CS304');
    await subjectDialog.getByLabel('Credits').fill('4');
    await subjectDialog.getByLabel('Semester').fill('3');

    await subjectDialog.getByRole('button', { name: 'Add Subject' }).click();
    await expect(subjectDialog).not.toBeVisible();

    // 5. Verify Subject Card on Overview
    const subjectCard = page.getByRole('button', { name: /Operating Systems/ });
    await expect(subjectCard).toBeVisible();
    await expect(subjectCard.getByText('CS304')).toBeVisible();
    await expect(subjectCard.getByText('Sem 3')).toBeVisible();
    await expect(subjectCard.getByText('4 Credits')).toBeVisible();
  });

  test('subject syllabus building, units, and topic management', async ({ page }) => {
    await page.goto('/learn');

    // Create profile
    await page.getByRole('button', { name: 'Set Up Academic Profile' }).click();
    const profileDialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await profileDialog.getByLabel('Institution / University').fill('Stanford University');
    await profileDialog.getByLabel('Degree / Program Name').fill('B.S. Artificial Intelligence');
    await profileDialog.getByRole('button', { name: 'Complete Setup' }).click();

    // Create subject
    await page.getByRole('button', { name: 'Add Subject' }).click();
    const subjectDialog = page.getByRole('dialog', { name: 'Add New Subject' });
    await subjectDialog.getByLabel('Subject Name').fill('Machine Learning');
    await subjectDialog.getByLabel('Course Code').fill('CS229');
    await subjectDialog.getByRole('button', { name: 'Add Subject' }).click();

    // Click into Subject Workspace
    await page.getByRole('button', { name: /Machine Learning/ }).click();
    await expect(page).toHaveURL(/\/learn\/subjects\//);

    // Verify Course Hero
    await expect(page.getByRole('heading', { name: 'Machine Learning' })).toBeVisible();
    await expect(page.getByText('CS229')).toBeVisible();

    // Verify Empty Syllabus
    await expect(page.getByRole('heading', { name: 'No syllabus units yet' })).toBeVisible();

    // Add Syllabus Unit
    await page.getByRole('button', { name: 'Add First Unit' }).click();
    const unitDialog = page.getByRole('dialog', { name: 'Add Syllabus Unit' });
    await unitDialog.getByLabel('Unit Title').fill('Supervised Learning');
    await unitDialog.getByLabel('Description / Objectives').fill('Linear regression, logistic regression, SVMs');
    await unitDialog.getByLabel(/Exam Weightage/).fill('35');
    await unitDialog.getByRole('button', { name: 'Add Unit' }).click();
    await expect(unitDialog).not.toBeVisible();

    // Verify Unit Accordion
    await expect(page.getByText('Unit 1', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Supervised Learning' })).toBeVisible();
    await expect(page.getByText('35% exam')).toBeVisible();

    // Add Topic to Unit 1
    await page.getByRole('button', { name: 'Add Topic to Unit 1', exact: true }).click();
    const topicDialog = page.getByRole('dialog', { name: 'Add Syllabus Topic' });
    await topicDialog.getByLabel('Topic Title / Concept').fill('Gradient Descent Optimization');
    await topicDialog.getByLabel('Est. Study Time (Mins)').fill('45');
    await topicDialog.getByLabel('Difficulty').selectOption('medium');
    await topicDialog.getByRole('button', { name: 'Add Topic' }).click();
    await expect(topicDialog).not.toBeVisible();

    // Verify Topic Row
    const topicRow = page.getByRole('group', { name: 'Topic: Gradient Descent Optimization' });
    await expect(topicRow).toBeVisible();
    await expect(topicRow.getByText('MEDIUM')).toBeVisible();
    await expect(topicRow.getByText('45m')).toBeVisible();
    await expect(topicRow.getByText('Not Started')).toBeVisible();
  });

  test('mastery tri-gate lifecycle, confidence regression, and revision radar', async ({ page }) => {
    await page.goto('/learn');

    // Create profile and subject
    await page.getByRole('button', { name: 'Set Up Academic Profile' }).click();
    const profileDialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await profileDialog.getByLabel('Institution / University').fill('UC Berkeley');
    await profileDialog.getByLabel('Degree / Program Name').fill('EECS');
    await profileDialog.getByRole('button', { name: 'Complete Setup' }).click();

    await page.getByRole('button', { name: 'Add Subject' }).click();
    const subjectDialog = page.getByRole('dialog', { name: 'Add New Subject' });
    await subjectDialog.getByLabel('Subject Name').fill('Computer Security');
    await subjectDialog.getByLabel('Course Code').fill('CS161');
    await subjectDialog.getByRole('button', { name: 'Add Subject' }).click();

    // Enter Subject Workspace
    await page.getByRole('button', { name: /Computer Security/ }).click();

    // Add Unit and Topic
    await page.getByRole('button', { name: 'Add First Unit' }).click();
    const unitDialog = page.getByRole('dialog', { name: 'Add Syllabus Unit' });
    await unitDialog.getByLabel('Unit Title').fill('Cryptography');
    await unitDialog.getByRole('button', { name: 'Add Unit' }).click();

    await page.getByRole('button', { name: 'Add Topic to Unit 1', exact: true }).click();
    const topicDialog = page.getByRole('dialog', { name: 'Add Syllabus Topic' });
    await topicDialog.getByLabel('Topic Title / Concept').fill('RSA Public Key Encryption');
    await topicDialog.getByRole('button', { name: 'Add Topic' }).click();

    // 1. Open Topic Detail Drawer by clicking the topic title
    await page.getByRole('button', { name: 'Open topic: RSA Public Key Encryption' }).click();
    const drawer = page.getByRole('dialog', { name: /Topic details: RSA Public Key Encryption/ });
    await expect(drawer).toBeVisible();

    // 2. Set Status to Practicing
    await drawer.getByRole('button', { name: 'Practicing' }).click();

    // 3. Set Confidence to 4 stars
    const star4 = drawer.getByRole('button', { name: 'Set confidence to 4 of 5' });
    await star4.click();
    await expect(drawer.getByText('4 / 5')).toBeVisible();

    // 4. Record Mastery via Evidence Modal
    const demonstrateBtn = drawer.getByRole('button', { name: 'Demonstrate Mastery' });
    await demonstrateBtn.click();

    const evidenceModal = page.getByRole('dialog', { name: 'Demonstrate Topic Mastery' });
    await expect(evidenceModal).toBeVisible();

    // Switch to Quantitative Quiz Score
    await evidenceModal.getByRole('button', { name: 'Quantitative Quiz Score' }).click();
    await evidenceModal.getByLabel(/Quiz Score/).fill('95');
    await evidenceModal.getByLabel(/Quiz Summary/).fill('Midterm Crypto Quiz');
    await evidenceModal.getByRole('button', { name: 'Confirm Mastery' }).click();
    await expect(evidenceModal).not.toBeVisible();

    // Verify Mastered in Drawer
    await expect(drawer.getByRole('button', { name: 'Mastered' })).toHaveClass(/active/);
    await expect(drawer.getByText('Quiz score: 95%')).toBeVisible();

    // 5. Anti-Vanity Regression: Lower Confidence to 2 stars triggers confirmation modal
    const star2 = drawer.getByRole('button', { name: 'Set confidence to 2 of 5' });
    await star2.click();

    // Confirm Regression in Dialog
    const confirmDialog = page.getByRole('dialog', { name: 'Move Topic to Needs Revision?' });
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog.getByText('historical mastery evidence will be preserved')).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Move to Needs Revision' }).click();
    await expect(confirmDialog).not.toBeVisible();

    // Status should automatically regress to Needs Revision
    await expect(drawer.getByRole('button', { name: 'Needs Revision' })).toHaveClass(/active/);
    await expect(drawer.getByText('Regression Logged')).toBeVisible();

    // Close drawer
    await drawer.getByRole('button', { name: 'Close drawer' }).click();
    await expect(drawer).not.toBeVisible();

    // 6. Navigate back to Learn Overview
    await page.getByRole('button', { name: 'Back to Learn overview' }).click();
    await expect(page).toHaveURL('/learn');

    // Verify Revision Radar on Overview displays the regressed topic!
    const radar = page.getByRole('region', { name: 'Revision radar' });
    await expect(radar).toBeVisible();
    await expect(radar.getByText('RSA Public Key Encryption')).toBeVisible();
    await expect(radar.getByText('CS161')).toBeVisible();
    await expect(radar.getByText('Confidence: 2/5')).toBeVisible();
  });

  test('bi-directional notes and focus integration without duplicate tables', async ({ page }) => {
    await page.goto('/learn');

    // Setup profile & subject
    await page.getByRole('button', { name: 'Set Up Academic Profile' }).click();
    const profileDialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await profileDialog.getByLabel('Institution / University').fill('Georgia Tech');
    await profileDialog.getByLabel('Degree / Program Name').fill('M.S. Computer Science');
    await profileDialog.getByRole('button', { name: 'Complete Setup' }).click();

    await page.getByRole('button', { name: 'Add Subject' }).click();
    const subjectDialog = page.getByRole('dialog', { name: 'Add New Subject' });
    await subjectDialog.getByLabel('Subject Name').fill('Database Systems');
    await subjectDialog.getByLabel('Course Code').fill('CS6400');
    await subjectDialog.getByRole('button', { name: 'Add Subject' }).click();

    // Open subject workspace
    await page.getByRole('button', { name: /Database Systems/ }).click();

    // Add unit & topic
    await page.getByRole('button', { name: 'Add First Unit' }).click();
    const unitDialog = page.getByRole('dialog', { name: 'Add Syllabus Unit' });
    await unitDialog.getByLabel('Unit Title').fill('Transactions');
    await unitDialog.getByRole('button', { name: 'Add Unit' }).click();

    await page.getByRole('button', { name: 'Add Topic to Unit 1', exact: true }).click();
    const topicDialog = page.getByRole('dialog', { name: 'Add Syllabus Topic' });
    await topicDialog.getByLabel('Topic Title / Concept').fill('Strict 2-Phase Locking');
    await topicDialog.getByRole('button', { name: 'Add Topic' }).click();

    // 1. Open drawer and add note
    await page.getByRole('button', { name: 'Open topic: Strict 2-Phase Locking' }).click();
    const drawer = page.getByRole('dialog', { name: /Topic details: Strict 2-Phase Locking/ });

    await drawer.getByRole('button', { name: 'New Note' }).click();
    const noteDialog = page.getByRole('dialog', { name: 'New Topic Note' });
    await expect(noteDialog).toBeVisible();

    await noteDialog.getByLabel('Title').fill('2PL Locking Rules');
    await noteDialog.getByLabel('Content').fill('All locks acquired before first lock release. Prevents cascading aborts.');
    await noteDialog.getByRole('button', { name: 'Save Note' }).click();
    await expect(noteDialog).not.toBeVisible();

    // Verify note listed in drawer
    await expect(drawer.getByText('2PL Locking Rules')).toBeVisible();

    // Close drawer
    await drawer.getByRole('button', { name: 'Close drawer' }).click();

    // 2. Check Study Notes Tab in Subject Workspace
    await page.getByRole('tab', { name: /Study Notes/ }).click();
    await expect(page.getByText('2PL Locking Rules')).toBeVisible();
    await expect(page.getByText('Topic: Strict 2-Phase Locking')).toBeVisible();

    // 3. Start Focus for the topic
    await page.getByRole('tab', { name: /Syllabus/ }).click();
    const topicRow = page.getByRole('group', { name: 'Topic: Strict 2-Phase Locking' });
    await topicRow.getByRole('button', { name: 'Study' }).click();

    // Should navigate to /focus
    await expect(page).toHaveURL('/focus');
  });

  test('mastery interaction hardening: star-toggle protection, regression confirmation, unassessed display, and re-mastery', async ({ page }) => {
    await page.goto('/learn');

    // 1. Setup profile & course
    await page.getByRole('button', { name: 'Set Up Academic Profile' }).click();
    const profileDialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await profileDialog.getByLabel('Institution / University').fill('MIT');
    await profileDialog.getByLabel('Degree / Program Name').fill('Computer Science');
    await profileDialog.getByRole('button', { name: 'Complete Setup' }).click();

    await page.getByRole('button', { name: 'Add Subject' }).click();
    const subjectDialog = page.getByRole('dialog', { name: 'Add New Subject' });
    await subjectDialog.getByLabel('Subject Name').fill('Distributed Systems');
    await subjectDialog.getByLabel('Course Code').fill('6.824');
    await subjectDialog.getByRole('button', { name: 'Add Subject' }).click();

    await page.getByRole('button', { name: /Distributed Systems/ }).click();

    // 2. Add Unit and Topic
    await page.getByRole('button', { name: 'Add First Unit' }).click();
    const unitDialog = page.getByRole('dialog', { name: 'Add Syllabus Unit' });
    await unitDialog.getByLabel('Unit Title').fill('Consensus Protocols');
    await unitDialog.getByRole('button', { name: 'Add Unit' }).click();

    await page.getByRole('button', { name: 'Add Topic to Unit 1', exact: true }).click();
    const topicDialog = page.getByRole('dialog', { name: 'Add Syllabus Topic' });
    await topicDialog.getByLabel('Topic Title / Concept').fill('Raft Consensus Algorithm');
    await topicDialog.getByRole('button', { name: 'Add Topic' }).click();

    const topicRow = page.getByRole('group', { name: 'Topic: Raft Consensus Algorithm' });
    await expect(topicRow).toBeVisible();

    // 3. Verify Unassessed display on TopicRow
    await expect(topicRow.getByText('Unassessed')).toBeVisible();

    // 4. Open drawer and verify Unassessed display
    await page.getByRole('button', { name: 'Open topic: Raft Consensus Algorithm' }).click();
    const drawer = page.getByRole('dialog', { name: /Topic details: Raft Consensus Algorithm/ });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText('Unassessed')).toBeVisible();

    // 5. Promote to Practicing with 4 stars
    await drawer.getByRole('button', { name: 'Practicing' }).click();
    await drawer.getByRole('button', { name: 'Set confidence to 4 of 5' }).click();
    await expect(drawer.getByText('4 / 5')).toBeVisible();

    // 6. Master topic with quiz score
    await drawer.getByRole('button', { name: 'Demonstrate Mastery' }).click();
    const evidenceModal = page.getByRole('dialog', { name: 'Demonstrate Topic Mastery' });
    await evidenceModal.getByRole('button', { name: 'Quantitative Quiz Score' }).click();
    await evidenceModal.getByLabel(/Quiz Score/).fill('95');
    await evidenceModal.getByLabel(/Quiz Summary/).fill('Raft Election & Log Replication Test');
    await evidenceModal.getByRole('button', { name: 'Confirm Mastery' }).click();
    await expect(evidenceModal).not.toBeVisible();

    await expect(drawer.getByRole('button', { name: 'Mastered' })).toHaveClass(/active/);

    // 7. Star-toggle-to-zero protection in drawer: Clicking star 4 again MUST NOT clear confidence to 0
    await drawer.getByRole('button', { name: 'Set confidence to 4 of 5' }).click();
    await expect(drawer.getByText('4 / 5')).toBeVisible();
    await expect(drawer.getByRole('button', { name: 'Mastered' })).toHaveClass(/active/);

    // Close drawer
    await drawer.getByRole('button', { name: 'Close drawer' }).click();

    // 8. Star-toggle-to-zero protection in TopicRow: Clicking star 4 MUST NOT clear confidence
    await topicRow.getByRole('button', { name: 'Rate 4 stars' }).click();
    await expect(topicRow.getByText('(4/5)')).toBeVisible();
    await expect(topicRow.getByText('Mastered')).toBeVisible();

    // 9. Accidental regression protection: Clicking star 3 on TopicRow MUST show confirmation dialog
    await topicRow.getByRole('button', { name: 'Rate 3 stars' }).click();
    const confirmModal = page.getByRole('dialog', { name: 'Move Topic to Needs Revision?' });
    await expect(confirmModal).toBeVisible();
    await expect(confirmModal.getByText('historical mastery evidence will be preserved')).toBeVisible();

    // Cancel regression
    await confirmModal.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirmModal).not.toBeVisible();

    // Topic MUST remain Mastered with 4 stars
    await expect(topicRow.getByText('(4/5)')).toBeVisible();
    await expect(topicRow.getByText('Mastered')).toBeVisible();

    // 10. Confirm deliberate regression from TopicRow
    await topicRow.getByRole('button', { name: 'Rate 3 stars' }).click();
    await expect(confirmModal).toBeVisible();
    await confirmModal.getByRole('button', { name: 'Move to Needs Revision' }).click();
    await expect(confirmModal).not.toBeVisible();

    // Topic MUST now be in Needs Revision
    await expect(topicRow.getByText('(3/5)')).toBeVisible();
    await expect(topicRow.getByText('Needs Revision')).toBeVisible();

    // 11. Re-mastery workflow: Open drawer, set confidence back to 4 stars
    await page.getByRole('button', { name: 'Open topic: Raft Consensus Algorithm' }).click();
    await drawer.getByRole('button', { name: 'Set confidence to 4 of 5' }).click();

    // Setting confidence back to 4 DOES NOT automatically grant Mastered status
    await expect(drawer.getByRole('button', { name: 'Needs Revision' })).toHaveClass(/active/);

    // Must submit fresh evidence to regain Mastered
    await drawer.getByRole('button', { name: 'Demonstrate Mastery' }).click();
    await evidenceModal.getByRole('button', { name: 'Quantitative Quiz Score' }).click();
    await evidenceModal.getByLabel(/Quiz Score/).fill('98');
    await evidenceModal.getByLabel(/Quiz Summary/).fill('Raft Persistence & Replay Evaluation');
    await evidenceModal.getByRole('button', { name: 'Confirm Mastery' }).click();

    await expect(drawer.getByRole('button', { name: 'Mastered' })).toHaveClass(/active/);

    // 12. Reload page and verify state persistence
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Distributed Systems' })).toBeVisible();
    const reloadedTopicRow = page.getByRole('group', { name: 'Topic: Raft Consensus Algorithm' });
    await expect(reloadedTopicRow).toBeVisible();
    await expect(reloadedTopicRow.getByText('(4/5)')).toBeVisible();
    await expect(reloadedTopicRow.getByText('Mastered')).toBeVisible();
  });

  test('Gate 5.2 — direct navigation and hard refresh on /learn does not blank the screen', async ({ page }) => {
    // 1. Direct navigation to /learn with empty database
    await page.goto('/learn');
    await expect(page.getByRole('heading', { name: 'Welcome to Learn & Academics' })).toBeVisible();

    // 2. Hard reload on /learn
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome to Learn & Academics' })).toBeVisible();
    await expect(page.locator('body')).not.toBeEmpty();

    // 3. Navigate away and back
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today, at your pace.' })).toBeVisible();
    await page.goto('/learn');
    await expect(page.getByRole('heading', { name: 'Welcome to Learn & Academics' })).toBeVisible();
  });

  test('Gate 5.2 — mobile learning hierarchy, continue studying, native semester filter, and horizontal containment across viewports', async ({ page }) => {
    // 1. Navigate to establish origin, then seed populated profile with subjects, topics, and assessments
    await page.goto('/learn');
    const now = Date.now();
    await page.evaluate(async (timestamp) => {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open('adaptive-life');
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction([
            'academicProfiles',
            'subjects',
            'syllabusUnits',
            'syllabusTopics',
            'academicAssessments',
            'studyPlanBlocks',
          ], 'readwrite');

          tx.objectStore('academicProfiles').put({
            id: 'prof_mobile_test',
            institution: 'MIT',
            degree: 'B.S. Artificial Intelligence',
            currentSemester: 1,
            totalSemesters: 8,
            gradingScale: 'letter',
            targetGpa: 3.9,
            createdAt: timestamp,
            updatedAt: timestamp,
          });

          tx.objectStore('subjects').put({
            id: 'sub_mobile_1',
            profileId: 'prof_mobile_test',
            name: 'Linear Algebra & Optimization',
            code: '18.06',
            color: '#6366f1',
            semester: 1,
            status: 'active',
            createdAt: timestamp,
            updatedAt: timestamp,
          });

          tx.objectStore('subjects').put({
            id: 'sub_mobile_2',
            profileId: 'prof_mobile_test',
            name: 'Principles of Autonomy',
            code: '6.834',
            color: '#ec4899',
            semester: 2,
            status: 'active',
            createdAt: timestamp,
            updatedAt: timestamp,
          });

          tx.objectStore('syllabusUnits').put({
            id: 'unit_mobile_1',
            subjectId: 'sub_mobile_1',
            unitNumber: 1,
            title: 'Matrix Factorizations',
            description: '',
            weightage: null,
            createdAt: timestamp,
            updatedAt: timestamp,
          });

          tx.objectStore('syllabusTopics').put({
            id: 'top_mobile_1',
            subjectId: 'sub_mobile_1',
            unitId: 'unit_mobile_1',
            title: 'Singular Value Decomposition (SVD)',
            position: 0,
            masteryState: 'revision',
            confidence: 2,
            difficulty: 'medium',
            estimatedMinutes: 30,
            targetCompletionDate: null,
            completedAt: null,
            masteryEvidence: null,
            masteryHistory: [],
            createdAt: timestamp,
            updatedAt: timestamp,
          });

          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    }, now);

    await page.reload();
    await expect(page.getByRole('heading', { name: 'B.S. Artificial Intelligence' })).toBeVisible();

    // Test viewports: 320, 360, 375, 390, 414
    for (const width of [320, 360, 375, 390, 414]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(100);

      // Verify no horizontal overflow
      const overflow = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          hasOverflow: document.documentElement.scrollWidth > window.innerWidth,
        };
      });
      expect(overflow.hasOverflow).toBe(false);

      // Verify Continue Studying card is visible and accessible
      const continueCard = page.getByRole('region', { name: 'Continue studying recommendation' });
      await expect(continueCard).toBeVisible();
      await expect(continueCard.getByText('Singular Value Decomposition (SVD)')).toBeVisible();

      // Verify mobile semester select is visible and functional
      const semesterSelect = page.locator('#mobile-semester-filter');
      await expect(semesterSelect).toBeVisible();
      const subjectsGrid = page.locator('.learn-subjects-grid');
      await semesterSelect.selectOption('2');
      await expect(subjectsGrid.getByText('Principles of Autonomy')).toBeVisible();
      await expect(subjectsGrid.getByText('Linear Algebra & Optimization')).not.toBeVisible();
      await semesterSelect.selectOption('1');
      await expect(subjectsGrid.getByText('Linear Algebra & Optimization')).toBeVisible();
    }
  });

  test('Gate 5.2 — context-sensitive AcademicProfileDialog renders track-specific fields without schema migration', async ({ page }) => {
    await page.goto('/learn');

    // 1. Open setup dialog
    await page.getByRole('button', { name: 'Set Up Academic Profile' }).click();
    const dialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await expect(dialog).toBeVisible();

    // In student track: semesters and grading scale are visible
    await expect(dialog.getByLabel('Total Semesters')).toBeVisible();
    await expect(dialog.getByLabel('Current Semester')).toBeVisible();
    await expect(dialog.getByLabel('Grading Scale')).toBeVisible();

    // 2. Switch to Professional Certification track
    await dialog.getByLabel('Learning focus track').selectOption('professional');

    // Semesters and GPA target should be hidden
    await expect(dialog.getByLabel('Total Semesters')).not.toBeVisible();
    await expect(dialog.getByLabel('Target GPA')).not.toBeVisible();

    // Program name and institution remain visible with track-specific accessible inputs
    await dialog.locator('#academic-degree-input').fill('AWS Solutions Architect Professional');
    await dialog.locator('#academic-institution-input').fill('Amazon Web Services');
    await dialog.getByRole('button', { name: 'Complete Setup' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { name: 'AWS Solutions Architect Professional' })).toBeVisible();
    await expect(page.getByText('Amazon Web Services')).toBeVisible();

    // Reload page to verify persistence without schema rejection
    await page.reload();
    await expect(page.getByRole('heading', { name: 'AWS Solutions Architect Professional' })).toBeVisible();
  });

  test('Gate 5.2.1 — preserve academic profile metadata across track switching without synthetic data overwrite', async ({ page }) => {
    await page.goto('/learn');

    // 1. Create a University profile with genuine academic metadata
    await page.getByRole('button', { name: 'Set Up Academic Profile' }).click();
    const dialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await expect(dialog).toBeVisible();

    await dialog.locator('#academic-degree-input').fill('B.S. Computer Science');
    await dialog.locator('#academic-institution-input').fill('Stanford University');
    await dialog.getByLabel('Total Semesters').fill('8');
    await dialog.getByLabel('Current Semester').fill('4');
    await dialog.getByLabel('Grading Scale').selectOption('gpa_4');
    await dialog.getByLabel('Target GPA').fill('3.8');
    await dialog.getByRole('button', { name: 'Complete Setup' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { name: 'B.S. Computer Science' })).toBeVisible();
    await expect(page.getByText('Stanford University')).toBeVisible();
    await expect(page.getByText('Semester 4 of 8')).toBeVisible();
    await expect(page.getByText('4.0 Scale', { exact: true })).toBeVisible();
    await expect(page.getByText('Target: 3.8 / 4.0 GPA')).toBeVisible();

    // 2. Change to Professional track
    await page.getByRole('button', { name: /Edit academic profile|Edit Profile/i }).click();
    const editDialog = page.getByRole('dialog', { name: 'Edit Academic Profile' });
    await expect(editDialog).toBeVisible();

    await editDialog.getByLabel('Learning focus track').selectOption('professional');
    // Verify academic metadata fields are hidden in professional track
    await expect(editDialog.getByLabel('Total Semesters')).not.toBeVisible();
    await expect(editDialog.getByLabel('Target GPA')).not.toBeVisible();

    await editDialog.locator('#academic-degree-input').fill('AWS Solutions Architect Professional');
    await editDialog.locator('#academic-institution-input').fill('Amazon Web Services');
    await editDialog.getByRole('button', { name: 'Save Changes' }).click();

    await expect(editDialog).not.toBeVisible();
    await expect(page.getByRole('heading', { name: 'AWS Solutions Architect Professional' })).toBeVisible();
    await expect(page.getByText('Amazon Web Services')).toBeVisible();
    await expect(page.getByText('Professional Track')).toBeVisible();

    // Verify non-student track suppresses misleading academic indicators and progress bar
    await expect(page.getByText('Letter Grading')).not.toBeVisible();
    await expect(page.getByText('Letter Grade')).not.toBeVisible();
    await expect(page.locator('.learn-sem-progress-bar')).not.toBeVisible();

    // 3. Return to University (student) track and verify original academic metadata is preserved
    await page.getByRole('button', { name: /Edit academic profile|Edit Profile/i }).click();
    await expect(editDialog).toBeVisible();

    await editDialog.getByLabel('Learning focus track').selectOption('student');
    // Verify original student metadata is faithfully restored
    await expect(editDialog.locator('#academic-degree-input')).toHaveValue('B.S. Computer Science');
    await expect(editDialog.locator('#academic-institution-input')).toHaveValue('Stanford University');
    await expect(editDialog.getByLabel('Total Semesters')).toHaveValue('8');
    await expect(editDialog.getByLabel('Current Semester')).toHaveValue('4');
    await expect(editDialog.getByLabel('Grading Scale')).toHaveValue('gpa_4');
    await expect(editDialog.getByLabel('Target GPA')).toHaveValue('3.8');

    await editDialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(editDialog).not.toBeVisible();

    // Verify University view displays the restored original academic indicators
    await expect(page.getByRole('heading', { name: 'B.S. Computer Science' })).toBeVisible();
    await expect(page.getByText('Stanford University')).toBeVisible();
    await expect(page.getByText('Semester 4 of 8')).toBeVisible();
    await expect(page.getByText('Target: 3.8 / 4.0 GPA')).toBeVisible();
    await expect(page.locator('.learn-sem-progress-bar')).toBeVisible();
  });

  test('Gate 5.2.1 — create new professional profile directly without prior academic metadata', async ({ page }) => {
    // Clear storage to ensure clean state
    await page.goto('/learn');
    await page.evaluate(() => {
      window.localStorage.clear();
      return new Promise((resolve) => {
        const req = indexedDB.deleteDatabase('adaptive-life');
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      });
    });

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome to Learn & Academics' })).toBeVisible();

    // Setup new profile directly in Professional track
    await page.getByRole('button', { name: 'Set Up Academic Profile' }).click();
    const dialog = page.getByRole('dialog', { name: 'Set Up Academic Profile' });
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Learning focus track').selectOption('professional');
    await dialog.locator('#academic-degree-input').fill('PMP Project Management');
    await dialog.locator('#academic-institution-input').fill('Project Management Institute');
    await dialog.getByRole('button', { name: 'Complete Setup' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { name: 'PMP Project Management' })).toBeVisible();
    await expect(page.getByText('Project Management Institute')).toBeVisible();
    await expect(page.getByText('Professional Track')).toBeVisible();

    // Ensure zero misleading synthetic metrics
    await expect(page.getByText('Letter Grading')).not.toBeVisible();
    await expect(page.getByText('Letter Grade')).not.toBeVisible();
    await expect(page.locator('.learn-sem-progress-bar')).not.toBeVisible();
  });
});
