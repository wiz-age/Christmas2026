import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: ['chrome111', 'safari16.4', 'firefox114'],
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'three-core', test: /three\/build\/three\.core\.js/ },
            { name: 'three-webgl', test: /three\/build\/three\.module\.js/ }
          ]
        }
      }
    }
  }
})
