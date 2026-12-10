import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// 기존 favicon.svg(파비콘 재디자인 때 쓰던 티켓+체크 모양, #a3282a)를 그대로 PWA 아이콘 원본으로 재사용한다.
// 실행: pnpm pwa:assets
export default defineConfig({
  preset: minimal2023Preset,
  images: ['public/favicon.svg'],
})
