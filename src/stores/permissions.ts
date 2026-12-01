import { computed } from 'vue'
import { defineStore } from 'pinia'
import { buildUiPermissionPolicy, useAuthStore } from './auth'

export const usePermissionsStore = defineStore('permissions', () => {
  const authStore = useAuthStore()

  const policy = computed(() => buildUiPermissionPolicy(authStore.sessionInfo))

  const canViewTenantSettings = computed(() => policy.value.canViewTenantSettings)
  const canRunActiveTenantReconciliation = computed(() => policy.value.canRunActiveTenantReconciliation)
  const canEditTenantSettings = computed(() => policy.value.canEditTenantSettings)
  const canManageConnections = computed(() => policy.value.canManageConnections)
  const canManageGlobalSettings = computed(() => policy.value.canManageGlobalSettings)
  const canManageConfigSharing = computed(() => policy.value.canManageConfigSharing)
  const canScheduleQueries = computed(() => policy.value.canScheduleQueries)
  const canManageApiKeys = computed(() => policy.value.canManageApiKeys)

  return {
    canViewTenantSettings,
    canRunActiveTenantReconciliation,
    canEditTenantSettings,
    canManageConnections,
    canManageGlobalSettings,
    canManageConfigSharing,
    canScheduleQueries,
    canManageApiKeys,
  }
})
