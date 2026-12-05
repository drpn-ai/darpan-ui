/// <reference types="vite/client" />

import 'vue-router'

declare global {
  interface ImportMetaEnv {
    /** Optional build version stamped into error reports (see lib/observability/report.ts). */
    readonly VITE_APP_VERSION?: string
    /** DAR-UI-177: PostHog project key (public by design). Set in .env.production only: prod is the one site tracked. */
    readonly VITE_POSTHOG_KEY?: string
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv
  }
}

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean
    requiresReconciliationRun?: boolean
    requiresTenantEdit?: boolean
    reconciliationRunRedirectName?: RouteRecordName
    tenantEditRedirectName?: RouteRecordName
    surfaceMode?: 'static' | 'workflow'
    /** DAR-UI-074. A static page that uses the whole screen: the shell keeps its padding and drops its width cap. */
    wide?: boolean
    staticPageLabel?: string
    /** A query change keeps the page: the same instance (App's RouterView key) and the same scroll. */
    queryKeepsPage?: boolean
  }
}
