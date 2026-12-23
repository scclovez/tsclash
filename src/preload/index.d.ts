import type { TsClashApi } from '@shared/ipc'

declare global {
  interface Window {
    tsclash: TsClashApi
  }
}

export {}
