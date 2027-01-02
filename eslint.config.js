import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(
  { ignores: ['**/node_modules/**', '**/.output/**', '**/.wxt/**', '**/.next/**', 'apps/web/generated/**', 'apps/web/next-env.d.ts'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
)
