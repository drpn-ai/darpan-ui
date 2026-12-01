// DAR-DOCS-010. Tenant Settings' API keys: the tenant's GraphQL keys (names, state and dates, read through the cache),
// and create, rotate and disable. A new key comes back from create or rotate once; this hands it to the caller and
// keeps no copy, so it lives only in the popup that shows it. A failed or refused list says so and never reads as
// "No API keys".
import { ref } from 'vue'
import { ApiCallError, isAbortError } from '../lib/api/client'
import { settingsFacade } from '../lib/api/facade'
import type { GraphqlApiKey } from '../lib/api/facadeTypes'
import { graphqlApiKeys as graphqlApiKeysQuery, ReadRefused } from '../lib/api/queries'
import { cachedRead } from '../lib/api/readCache'
import type { ApiTimestamp } from '../lib/api/types'

const LOAD_ERROR = 'Could not load API keys.'
const CREATE_ERROR = 'Could not create the key.'
const ROTATE_ERROR = 'Could not rotate the key.'
const DISABLE_ERROR = 'Could not disable the key.'
/** The backend's ceiling until the list says otherwise. */
const DEFAULT_MAX_EXPIRE_DAYS = 90

/** A key just minted: shown once, then dropped. */
export interface NewApiKey {
  apiKey: string
  expireDate?: ApiTimestamp
  /** Rotate only: when the replaced key stops working. */
  oldKeyExpireDate?: ApiTimestamp
}

export type ApiKeyOutcome = { ok: true; key: NewApiKey } | { ok: false; error: string }

function failure(error: unknown, fallback: string): string {
  return error instanceof ApiCallError || error instanceof ReadRefused ? error.message : fallback
}

export function useGraphqlApiKeys(signal: AbortSignal) {
  const apiKeys = ref<GraphqlApiKey[]>([])
  const maxExpireDays = ref(DEFAULT_MAX_EXPIRE_DAYS)
  const loaded = ref(false)
  const loadError = ref<string | null>(null)
  const disableError = ref<string | null>(null)
  const disablingApiKeyId = ref<string | null>(null)

  async function loadApiKeys(): Promise<void> {
    try {
      await cachedRead(graphqlApiKeysQuery.key, () => graphqlApiKeysQuery.fetch(signal), (response) => {
        if (signal.aborted) return
        apiKeys.value = response.apiKeys ?? []
        maxExpireDays.value = response.maxExpireDays ?? DEFAULT_MAX_EXPIRE_DAYS
        loadError.value = null
        loaded.value = true
      })
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return
      loadError.value = failure(error, LOAD_ERROR)
    }
  }

  /** The raw key on success; an error the popup shows otherwise. */
  async function createApiKey(clientName: string, expireDays?: number): Promise<ApiKeyOutcome> {
    try {
      const response = await settingsFacade.createGraphqlApiKey(
        expireDays === undefined ? { clientName } : { clientName, expireDays }, signal)
      if (!response.ok || !response.apiKey) return { ok: false, error: response.errors?.[0] ?? CREATE_ERROR }
      void loadApiKeys()
      return { ok: true, key: { apiKey: response.apiKey, expireDate: response.expireDate } }
    } catch (error) {
      return { ok: false, error: failure(error, CREATE_ERROR) }
    }
  }

  /** A new key for the same integration; the old one keeps working for the backend's grace (an hour). */
  async function rotateApiKey(apiKeyId: string): Promise<ApiKeyOutcome> {
    try {
      const response = await settingsFacade.rotateGraphqlApiKey({ apiKeyId }, signal)
      if (!response.ok || !response.apiKey) return { ok: false, error: response.errors?.[0] ?? ROTATE_ERROR }
      void loadApiKeys()
      return {
        ok: true,
        key: { apiKey: response.apiKey, expireDate: response.expireDate, oldKeyExpireDate: response.oldKeyExpireDate },
      }
    } catch (error) {
      return { ok: false, error: failure(error, ROTATE_ERROR) }
    }
  }

  /** True when the key is off. */
  async function disableApiKey(apiKeyId: string): Promise<boolean> {
    if (disablingApiKeyId.value) return false
    disablingApiKeyId.value = apiKeyId
    disableError.value = null
    try {
      const response = await settingsFacade.disableGraphqlApiKey({ apiKeyId }, signal)
      if (signal.aborted) return false
      if (!response.ok) {
        disableError.value = response.errors?.[0] ?? DISABLE_ERROR
        return false
      }
      apiKeys.value = apiKeys.value.map((key) => (key.apiKeyId === apiKeyId ? { ...key, enabled: false, active: false } : key))
      void loadApiKeys()
      return true
    } catch (error) {
      if (!signal.aborted) disableError.value = failure(error, DISABLE_ERROR)
      return false
    } finally {
      disablingApiKeyId.value = null
    }
  }

  return {
    apiKeys, maxExpireDays, loaded, loadError, disableError, disablingApiKeyId,
    loadApiKeys, createApiKey, rotateApiKey, disableApiKey,
  }
}
