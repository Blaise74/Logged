// Builds the Android test APK.
//   node tools/android-build.mjs          Play Store build: Google Maps with satellite and hybrid
//   node tools/android-build.mjs huawei   Huawei AppGallery build: no Google code, OpenStreetMap map
// The Huawei build leaves expo-maps (Google Maps) out of the app entirely while it builds.
import { execSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';

const huawei = process.argv[2] === 'huawei';
const pkgText = readFileSync('package.json', 'utf8');
const env = { ...process.env, CI: '1', LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8', ANDROID_HOME: process.env.ANDROID_HOME ?? `${homedir()}/Library/Android/sdk` };
if (huawei) env.LOGGED_STORE = 'huawei';
const run = (cmd, cwd = '.') => execSync(cmd, { stdio: 'inherit', env, cwd });

try {
  if (huawei) {
    const pkg = JSON.parse(pkgText);
    pkg.expo = { autolinking: { android: { exclude: ['expo-maps'] } } };
    writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
  }
  run('npx expo prebuild -p android --clean');
  // Prebuild rewrites package.json scripts; put back our copy (with the Huawei exclusion if any).
  if (huawei) {
    const pkg = JSON.parse(pkgText);
    pkg.expo = { autolinking: { android: { exclude: ['expo-maps'] } } };
    writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
  } else writeFileSync('package.json', pkgText);
  run('./gradlew assembleRelease', 'android');
  const out = huawei ? 'build/Logged-huawei.apk' : 'build/Logged-test.apk';
  copyFileSync('android/app/build/outputs/apk/release/app-release.apk', out);
  console.log(`\nBuilt ${out}`);
} finally {
  writeFileSync('package.json', pkgText);
}
