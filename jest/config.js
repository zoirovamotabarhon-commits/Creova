module.exports = {
  rootDir: "..",
  preset: "jest-expo",
  testPathIgnorePatterns: [
    "<rootDir>/workers/video-renderer/test/renderer.test.mjs",
  ],
  transformIgnorePatterns: [
    "node_modules/(?!(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|react-native-url-polyfill)/",
  ],
};
