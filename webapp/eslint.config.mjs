import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'

export default defineConfig([
  ...nextVitals,
  {
    // The two hook rules this config has always run stay on. These came with
    // eslint-plugin-react-hooks 7 and judge code for the React Compiler, which this app
    // does not use: they flag a mount-time read of the session or the media query.
    rules: {
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
    },
  },
  globalIgnores(['.next/**', 'next-env.d.ts']),
  {
    files: ['components/site/**', 'app/(showcase)/**'],
    rules: { '@next/next/no-img-element': 'off' },
  },
])
