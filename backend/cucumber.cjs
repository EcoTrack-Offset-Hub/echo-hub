module.exports = {
  default: {
    paths: ['tests/features/*.feature'],
    require: ['tests/features/steps/*.js'],
    format: ['progress'],
    parallel: 0,
  },
};
