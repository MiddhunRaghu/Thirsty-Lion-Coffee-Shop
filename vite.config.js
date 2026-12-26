import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Every page address in src/main.jsx. Add new pages here too.
const PAGES = ['home', 'about', 'contact', 'auth/login', 'auth/signup']

// GitHub Pages only serves files that exist, so opening or refreshing /about
// would show its 404 page. This gives each page its own copy of index.html,
// and 404.html catches every other address.
const pagesForGitHub = () => ({
  name: 'pages-for-github',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const { source } = bundle['index.html']
      for (const page of [...PAGES, '404']) {
        this.emitFile({ type: 'asset', fileName: `${page}.html`, source })
      }
    },
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), pagesForGitHub()],
  base: '/Thirsty-Lion-Coffee-Shop/', // Set the base path for GitHub Pages
})
