module.exports = {
  preset: 'jest-expo',
  // Screen tests compile much of React Native on their first render. With a cold cache (every CI run)
  // and parallel workers that can take 15-50s, so the default 5s fails at random. A real hang still fails.
  testTimeout: 60000,
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)',
  ],
};
