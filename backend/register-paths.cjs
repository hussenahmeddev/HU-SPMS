const path = require('node:path');
const tsConfigPaths = require('tsconfig-paths');

tsConfigPaths.register({
  baseUrl: path.resolve(__dirname, 'dist'),
  paths: {
    '@/*': ['*'],
  },
});
