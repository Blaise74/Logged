/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = () => ({
  type: 'watch',
  name: 'LoggedWatch',
  displayName: 'Logged',
  bundleIdentifier: '.watchkitapp',
  deploymentTarget: '10.0',
  icon: '../../assets/images/icon.png',
  colors: { $accent: '#4fd6e0' },
  frameworks: ['SwiftUI', 'WatchConnectivity'],
});
