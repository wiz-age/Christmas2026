import { defineConfig } from 'vite'

// base 用相对路径，GitHub Pages 子目录、COS、自有域名都能直接放。
export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three\/build\/three\.core\.js$/ },
            { name: 'three-webgl', test: /three\/build\/three\.module\.js$/ },
          ],
        },
      },
    },
  },
})
