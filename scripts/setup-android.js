// Runs after `npx cap sync`: adds RishtaOS icons, splash, exact-alarm and camera permissions.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const main = path.join(root, 'android', 'app', 'src', 'main');
if (!fs.existsSync(main)) process.exit(0);

fs.cpSync(path.join(root, 'android-res'), path.join(main, 'res'), { recursive: true });

const file = path.join(main, 'AndroidManifest.xml');
let xml = fs.readFileSync(file, 'utf8');
const perms = [
  // on-time reminders: Android 12 and 12L, then Android 13+
  '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32" />',
  '<uses-permission android:name="android.permission.USE_EXACT_ALARM" />',
  // Sync chat: camera for scanning the pairing QR code
  '<uses-permission android:name="android.permission.CAMERA" />',
  '<uses-feature android:name="android.hardware.camera" android:required="false" />',
];
for (const p of perms) {
  const name = p.match(/android:name="([^"]+)"/)[1];
  if (!xml.includes(name)) xml = xml.replace('</manifest>', `    ${p}\n</manifest>`);
}
fs.writeFileSync(file, xml);
// Plum system bars, app kept clear of the status bar and keyboard (also on Android 15).
const stylesFile = path.join(main, 'res', 'values', 'styles.xml');
let styles = fs.readFileSync(stylesFile, 'utf8');
const bars = [
  ['android:windowOptOutEdgeToEdgeEnforcement', 'true'],
  ['android:windowBackground', '@color/rishta_plum'],
  ['android:statusBarColor', '@color/rishta_plum'],
  ['android:navigationBarColor', '@color/rishta_plum'],
  ['android:windowLightStatusBar', 'false'],
].map(([k, v]) => `        <item name="${k}">${v}</item>\n`).join('');
if (!styles.includes('rishta_plum')) {
  styles = styles.replace(/(<style name="AppTheme\.NoActionBar" [^>]*>\n)/, `$1${bars}`);
  fs.writeFileSync(stylesFile, styles);
}

console.log('RishtaOS: Android icons, colors and permissions applied.');
