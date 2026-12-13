# Nurse CE Tracker for multiple renewal goals

Keep one continuing education log for a nursing license and specialty certifications with different renewal dates. Assign a course to each goal it qualifies for. The full log counts that course once.

## Open the tracker

Download [Nurse-CE-Tracker.html](Nurse-CE-Tracker.html) with GitHub's **Download raw file** button. Save the file in a folder you plan to keep. Open it in a current browser with JavaScript and local storage enabled. The file includes all the code it needs to run offline. You can also extract the project ZIP and open the same file in the `multi-goal` folder.

## Log a course

1. Select **New goal**. Enter a name, target contact hours and cycle dates. Add a separate goal for each renewal period.
2. Select **Add course**. Copy the title, provider, completion date and contact hours from your certificate. Use contact hours as stated by the provider.
3. Check each applicable goal. Both dates of a cycle count. Courses outside a cycle remain in **All courses**.
4. Keep the certificate separately. Mark the checkbox when it is on file. Use the certificate filter to find missing documents.
5. Choose **All courses** or a specific goal and select **Print report** or **Export CSV**. Both use the currently visible rows. Clear the search and filters for a full report.

For example, a 1.5-hour course assigned to two overlapping cycles contributes 1.5 hours to each goal and 1.5 hours to the full log. Search and certificate filters leave the goal summary unchanged. Deleting a goal keeps all courses.

This is a personal record. Check credit eligibility, contact-hour conversions, cycle dates and other requirements with your provider, board or certifier.

## Protect your data

The app stores records in the current browser profile. It sends no records to a server and provides no encryption. Keep the device and exported files private. Do not include patient details, license numbers, personal records or real certificates in this repository or in bug reports.

Use **Backups** and **Download backup** after changes and before moving or updating the app. Clearing browser data, using a private window, changing the file path or switching devices can make records unavailable. A browser may restrict storage for local files. Try a fictional course and verify that it survives a reload before relying on the log.

### Import from the single-cycle version

Download a JSON backup from the original tracker first. In this edition, open **Backups**, choose the JSON file and review the counts. Restoring replaces the current log after confirmation. Download the current log first if you need to keep it.

The importer copies the original goal, assigns courses completed within its dates and retains other courses in the full log. The two apps use separate storage. Updates do not sync between them. Multi-goal backups use version 2 and cannot be read by the original app. CSV is for spreadsheets. Use JSON for restores.

## Development

Open `index.html` with the source files in the same directory. The project has no external runtime dependencies. Use Node.js 20 or later from this directory to regenerate the portable file and run the tests.

```sh
node build.js
node --test tests/core.test.js
```

The tests check date boundaries, exact hundredths of an hour, overlapping goals, certificate filters, CSV quoting, backup validation, migration and the portable file. For interface changes, try a narrow phone screen and a desktop, print a filtered report, then save and restore a fictional course. Include expected and actual results with a bug report.

The files in this directory are distributed under the [MIT License](LICENSE).
