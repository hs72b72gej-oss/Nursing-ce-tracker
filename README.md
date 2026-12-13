# Nursing CE Tracker

A personal log for nurses who earn continuing education from more than one provider. Track contact hours within a renewal period, find missing certificates, and export a course list. The tracker runs in a browser without an account, server, or installation.

## Tracking more than one renewal cycle?

The [multi-goal edition](multi-goal/) supports overlapping license and certification periods, printable reports and imports from the single-cycle tracker. Download the [portable HTML file](multi-goal/Nurse-CE-Tracker.html) using **Download raw file** and open it in your browser. This edition has its own [MIT license](multi-goal/LICENSE) and saves records separately.

## Get started

1. [Download the project ZIP](https://github.com/hs72b72gej-oss/Nursing-ce-tracker/archive/refs/heads/main.zip) and extract it to a folder you plan to keep.
2. Open **index.html** in a current desktop browser. Keep the CSS and JavaScript files together with it.
3. Choose **Set goal** to enter your credential, target hours, start date, and renewal date. You can also log courses without a goal.
4. Choose **Add course** and copy the provider, completion date, and contact hours from your course record. Check the certificate box only after saving your proof separately.
5. Use **Backups → Download backup** after updating the log. Keep the backup somewhere private.

For local development, run `python3 -m http.server 8000 --bind 127.0.0.1` in this folder and visit [the local tracker](http://127.0.0.1:8000/). Opening the file directly and serving it from a local address can create separate logs. Use a backup to move your data.

## Reading your totals

- The summary counts all courses dated within the selected period, including both boundary dates. If you skip goal setup, it counts all courses.
- A missing certificate is a reminder to find the document. It does not remove the course from the total.
- Search and certificate filters only affect the log and CSV. The summary stays tied to the selected period. Select **All dates** to see courses outside that period.
- Editing or clearing the goal keeps all courses. One goal is active at a time.

The app expects **contact hours**. If a provider lists another unit, verify the equivalent hours with that provider. Check credit eligibility and renewal rules with your licensing board or certifying organization. The tracker cannot determine whether you qualify for renewal.

## Your records and backups

| Action | What it includes |
| --- | --- |
| Export CSV | Visible courses for a spreadsheet, including provider, date, hours, and certificate status |
| Download backup | All courses and your goal in a JSON file |
| Restore a backup | Validates a JSON backup and asks before replacing the log and goal |

Records stay in browser storage on this device. Storage can vary by browser, profile, address, and local file path. Private browsing, clearing site data, switching devices, or moving the app can make records unavailable. Save a backup before any change. Test a restore with fictional data before relying on the tracker.

The app makes no external requests and provides no independent encryption. Keep it on a trusted device. Store your original certificates separately. Never enter patient information. Keep license numbers, personal records, and backups out of this public repository, including screenshots and bug reports.

## Development

The tracker uses plain HTML, CSS, and JavaScript. There is no build step. The calculation and validation functions live in `tracker.js`. The browser interface and local storage code live in `app.js`.

Run the tests with Node.js 20 or later.

```sh
node --test tracker.test.js
```

### Manual checks

Use a separate browser profile with fictional records.

- Set a goal of 10 hours. Add two courses worth 1.25 and 2.5 hours in the period and one outside it. Check for a total of 3.75 hours and 6.25 remaining.
- Leave one in-period certificate unchecked. Filter the log for missing certificates and verify the exported CSV contains only the matching course.
- Download a JSON backup. Delete a course, reload the page, then restore the backup. Check that all three courses and the goal return.
- Try an invalid backup and verify that the log stays unchanged. Check the course form and log at narrow and wide screen sizes.

To report a bug, [open an issue](https://github.com/hs72b72gej-oss/Nursing-ce-tracker/issues) with your browser version, steps to reproduce, and expected and actual results. Use fictional records only.
