BIKE FUND QUEST - your own money app
====================================

What it is
- A small app that runs entirely on your own device. No account, no server, no tracking.
- Your numbers are encrypted with a passcode you choose. The app makes no network requests.
- It is just a few files in this folder. Nothing in here contains your personal numbers.

Try it on a computer (2 minutes)
1. Unzip this folder.
2. Double-click index.html. It opens in your browser.
3. Create a passcode (8+ characters, a phrase of several words is best).
4. Press "Import starting data" and load my-starting-data-PRIVATE.json
   (paste its text, or choose the file, then press "Restore from text").
Your data stays in that browser on that computer.

Put it on your phone as an app
A phone needs the files to be served from an https web address once.
Any free static host works, for example Netlify Drop, GitHub Pages or Cloudflare Pages.
1. Upload ONLY this folder (not my-starting-data-PRIVATE.json).
2. Open the address it gives you on your phone.
3. iPhone (Safari): Share, then Add to Home Screen.
   Android (Chrome): menu, then Install app or Add to Home screen.
4. Open it from the home screen, create your passcode, import your starting data.
Hosting only stores these code files. Your numbers never go to the host.
The address will be public, so do not put personal data in these files.

Keeping your data safe
- Lock now: the button at the top. It also locks itself after you are away
  for the time you choose in Settings.
- Forgot the passcode: the data cannot be recovered. Keep an encrypted backup.
- Backups: Settings, Copy encrypted backup. Paste it into a note to yourself once a month.
  To restore, paste it back with the passcode it was made with.
- Your data belongs to one device and one web address. A new address, a new phone
  or cleared browser data means a fresh start, so restore from a backup.
- A short PIN only stops casual snooping. A long phrase protects you much better.

Google Sheets
Settings, Google Sheets: press a button to copy a table, then paste into cell A1 of a
sheet. There is no automatic sync, because that would send your data to another service.

Updating the app later
Replace the files on your host. In sw.js, change 'bfq-v1' to 'bfq-v2' so phones pick up the new version.
