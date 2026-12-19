import * as path from 'node:path';
import { register } from 'tsconfig-paths';

register({
  baseUrl: __dirname,
  paths: {
    '@/*': ['*'],
  },
});
