import type { BuildOptions } from 'vite'

// Route components split at import() boundaries. Cache large, stable dependencies separately.
export const bundle: BuildOptions = {
  target: 'es2022',
  cssCodeSplit: true,
  rolldownOptions: {
    output: {
      codeSplitting: {
        groups: [
          { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          { name: 'indexed-db', test: /node_modules[\\/]dexie[\\/]/ },
        ],
      },
    },
  },
}
