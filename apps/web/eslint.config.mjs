import next from 'eslint-config-next';
import jsxA11y from 'eslint-plugin-jsx-a11y';

export default [
  ...next,
  { rules: { ...jsxA11y.flatConfigs.strict.rules } },
  { ignores: ['.next/**', 'e2e/**', 'next-env.d.ts'] },
];
