# Manual release acceptance

Record OS, browser version, device, build, result and observed issue for each check. Physical-device acceptance is pending.

- [ ] On a physical iPhone and iPad, open the HTTPS deployment in Safari, add to Home Screen, launch standalone and check the home icon and safe-area layout.
- [ ] Install on Android and supported Windows and macOS browsers. Check standalone launch, title, icon and keyboard focus.
- [ ] Wait for offline readiness, enable airplane mode, close the app, relaunch from the home screen and finish a session.
- [ ] Lock and unlock during a question. Switch applications, resume and answer. Inspect the backup for a null timing and a single attempt.
- [ ] Test audio and vibration with device sound, silent mode and feedback preferences.
- [ ] Use VoiceOver or TalkBack to enter an answer, hear correction, navigate all destinations and inspect a matrix cell. Test keyboard-only use, zoom, reduced motion and both themes.
- [ ] Export through the share sheet, cancel a share, export to Files, then import the JSON from iOS Files. Compare attempt counts and raw records.
- [ ] Restore a backup to a second device. Merge it twice. Try a conflicting ID. Confirm the original and restored records remain recoverable.
- [ ] Publish a new release on the same origin while practising. Verify that a question survives and the update can be applied after pausing.
- [ ] Export a backup, clear site storage, reinstall and restore it. Verify raw attempts, settings and historical scores.
- [ ] Exercise persistent-storage grant and denial. Check low-storage failure feedback on an expendable browser profile.
