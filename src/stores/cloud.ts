import { defineStore } from 'pinia'
import { nextTick, ref, watch } from 'vue'
import type { Session } from '@supabase/supabase-js'
import type { AppData } from '../types'
import { validateAppData } from '../services/backup'
import { createShareToken, hashShareToken, supabase, supabaseConfigured } from '../services/supabase'
import type { useHousingStore } from './housing'

type HousingStore = ReturnType<typeof useHousingStore>
type CloudMode = 'local' | 'owner' | 'read-only'
type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error'

const tokenStorageKey = (userId: string): string => `komunalka-share-token:${userId}`
const pendingSyncKey = (userId: string): string => `komunalka-pending-sync:${userId}`

const extractErrorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message) return error.message
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string' &&
    (error as { message: string }).message.trim()
  ) {
    return (error as { message: string }).message
  }
  return 'Сталася невідома помилка.'
}

const cloneAppData = (data: AppData): AppData => JSON.parse(JSON.stringify(data)) as AppData

export const useCloudStore = defineStore('cloud', () => {
  const configured = ref(supabaseConfigured)
  const session = ref<Session | null>(null)
  const mode = ref<CloudMode>('local')
  const syncStatus = ref<SyncStatus>('idle')
  const errorMessage = ref('')
  const shareUrl = ref('')
  const activeToken = ref('')
  const busy = ref(false)
  const lastSyncedAt = ref<string | null>(null)
  const hasPendingChanges = ref(false)

  let housing: HousingStore | null = null
  let stopDataWatch: (() => void) | null = null
  let syncTimeout: ReturnType<typeof setTimeout> | null = null
  let sharedRefresh: ReturnType<typeof setInterval> | null = null
  let authSubscription: { unsubscribe: () => void } | null = null
  let syncingRemoteData = false
  let savingInFlight = false
  let saveQueued = false
  let remoteUpdatedAt = ''
  let lastPullAt = 0

  const setPendingSync = (userId: string, pending: boolean) => {
    hasPendingChanges.value = pending
    try {
      if (pending) localStorage.setItem(pendingSyncKey(userId), new Date().toISOString())
      else localStorage.removeItem(pendingSyncKey(userId))
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  const readPendingSync = (userId: string): boolean => {
    try {
      return Boolean(localStorage.getItem(pendingSyncKey(userId)))
    } catch {
      return false
    }
  }

  const clearSyncWatch = () => {
    stopDataWatch?.()
    stopDataWatch = null
    if (syncTimeout) clearTimeout(syncTimeout)
    syncTimeout = null
    window.removeEventListener('online', handleOnline)
    window.removeEventListener('focus', handleFocus)
    window.removeEventListener('pagehide', handlePageHide)
    window.removeEventListener('beforeunload', handleBeforeUnload)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }

  const setError = (error: unknown) => {
    errorMessage.value = extractErrorMessage(error)
    syncStatus.value = 'error'
  }

  const saveOwnerData = async (data: AppData, ownerId: string) => {
    if (!supabase) throw new Error('Supabase не налаштовано.')
    const updatedAt = new Date().toISOString()
    syncStatus.value = 'syncing'
    const { error } = await supabase
      .from('households')
      .upsert(
        { owner_id: ownerId, data, updated_at: updatedAt },
        { onConflict: 'owner_id' },
      )
    if (error) throw error
    remoteUpdatedAt = updatedAt
    lastSyncedAt.value = updatedAt
    errorMessage.value = ''
  }

  const flushPendingSave = async (): Promise<void> => {
    if (syncTimeout) {
      clearTimeout(syncTimeout)
      syncTimeout = null
    }
    if (mode.value !== 'owner' || !session.value || !housing) return
    if (savingInFlight) {
      saveQueued = true
      return
    }
    const ownerId = session.value.user.id
    savingInFlight = true
    saveQueued = false
    try {
      await saveOwnerData(cloneAppData(housing.data), ownerId)
      if (!saveQueued) {
        setPendingSync(ownerId, false)
        syncStatus.value = 'synced'
      }
    } catch (error) {
      setPendingSync(ownerId, true)
      setError(error)
      throw error
    } finally {
      savingInFlight = false
      if (saveQueued && mode.value === 'owner' && session.value) {
        saveQueued = false
        void flushPendingSave().catch(() => {})
      }
    }
  }

  const scheduleSave = () => {
    if (mode.value !== 'owner' || !session.value) return
    setPendingSync(session.value.user.id, true)
    syncStatus.value = 'syncing'
    if (syncTimeout) clearTimeout(syncTimeout)
    syncTimeout = setTimeout(() => {
      syncTimeout = null
      void flushPendingSave().catch(() => {})
    }, 400)
  }

  const refreshOwnerData = async (force = false): Promise<void> => {
    if (!supabase || !housing || !session.value || mode.value !== 'owner') return
    if (savingInFlight || syncTimeout || hasPendingChanges.value) {
      await flushPendingSave()
      return
    }
    const now = Date.now()
    if (!force && now - lastPullAt < 3000) return
    lastPullAt = now
    const { data: row, error } = await supabase
      .from('households')
      .select('data, updated_at')
      .eq('owner_id', session.value.user.id)
      .maybeSingle()
    if (error) throw error
    if (!row) return
    if (row.updated_at && row.updated_at === remoteUpdatedAt && !force) return
    if (!validateAppData(row.data)) {
      throw new Error('Дані у хмарному сховищі мають неочікуваний формат.')
    }
    syncingRemoteData = true
    housing.replaceData(row.data)
    await nextTick()
    syncingRemoteData = false
    remoteUpdatedAt = row.updated_at ?? remoteUpdatedAt
    lastSyncedAt.value = row.updated_at ?? new Date().toISOString()
    syncStatus.value = 'synced'
    errorMessage.value = ''
  }

  const handleOnline = () => {
    if (mode.value !== 'owner' || !session.value) return
    if (hasPendingChanges.value || syncTimeout || syncStatus.value === 'error') {
      void flushPendingSave().catch(() => {})
    } else {
      void refreshOwnerData(true).catch(setError)
    }
  }

  const handleFocus = () => {
    if (mode.value !== 'owner' || !session.value) return
    if (hasPendingChanges.value || syncTimeout) {
      void flushPendingSave().catch(() => {})
    } else {
      void refreshOwnerData(false).catch(setError)
    }
  }

  const handleVisibilityChange = () => {
    if (mode.value !== 'owner' || !session.value) return
    if (document.visibilityState === 'hidden') {
      if (syncTimeout || hasPendingChanges.value) {
        void flushPendingSave().catch(() => {})
      }
    } else if (document.visibilityState === 'visible') {
      if (hasPendingChanges.value || syncTimeout) {
        void flushPendingSave().catch(() => {})
      } else {
        void refreshOwnerData(false).catch(setError)
      }
    }
  }

  const handlePageHide = () => {
    if (mode.value === 'owner' && session.value && (syncTimeout || hasPendingChanges.value)) {
      void flushPendingSave().catch(() => {})
    }
  }

  const handleBeforeUnload = (event: BeforeUnloadEvent) => {
    if (mode.value === 'owner' && (syncTimeout || savingInFlight || hasPendingChanges.value)) {
      void flushPendingSave().catch(() => {})
      event.preventDefault()
    }
  }

  const loadOwnerData = async (currentSession: Session) => {
    if (!supabase || !housing) return
    busy.value = true
    clearSyncWatch()
    try {
      const ownerId = currentSession.user.id
      const { data: row, error } = await supabase
        .from('households')
        .select('data, share_token_hash, updated_at')
        .eq('owner_id', ownerId)
        .maybeSingle()
      if (error) throw error

      const localHasUnsyncedChanges = readPendingSync(ownerId)
      if (localHasUnsyncedChanges || !row) {
        await saveOwnerData(cloneAppData(housing.data), ownerId)
        setPendingSync(ownerId, false)
      } else {
        if (!validateAppData(row.data)) {
          throw new Error('Дані у хмарному сховищі мають неочікуваний формат.')
        }
        syncingRemoteData = true
        housing.replaceData(row.data)
        await nextTick()
        syncingRemoteData = false
        remoteUpdatedAt = row.updated_at ?? ''
        lastSyncedAt.value = row.updated_at ?? new Date().toISOString()
        setPendingSync(ownerId, false)
      }

      mode.value = 'owner'
      syncStatus.value = 'synced'
      errorMessage.value = ''
      let storedToken = localStorage.getItem(tokenStorageKey(ownerId)) ?? ''
      if (storedToken) {
        const storedHash = await hashShareToken(storedToken)
        if (!row?.share_token_hash || storedHash !== row.share_token_hash) {
          localStorage.removeItem(tokenStorageKey(ownerId))
          storedToken = ''
        }
      }
      activeToken.value = storedToken
      shareUrl.value = storedToken
        ? `${location.origin}/shared/${storedToken}/dashboard`
        : ''
      stopDataWatch = watch(
        () => housing?.data,
        (data) => {
          if (!data || syncingRemoteData || mode.value !== 'owner') return
          scheduleSave()
        },
        { deep: true },
      )
      window.addEventListener('online', handleOnline)
      window.addEventListener('focus', handleFocus)
      window.addEventListener('pagehide', handlePageHide)
      window.addEventListener('beforeunload', handleBeforeUnload)
      document.addEventListener('visibilitychange', handleVisibilityChange)
      if (session.value?.user.id === ownerId) {
        housing.setReadOnly(false)
      }
    } finally {
      busy.value = false
    }
  }

  const syncNow = async () => {
    if (mode.value !== 'owner' || !session.value) return
    try {
      if (hasPendingChanges.value || syncTimeout || syncStatus.value === 'error') {
        await flushPendingSave()
      } else {
        await refreshOwnerData(true)
      }
    } catch (error) {
      setError(error)
      throw error
    }
  }

  const stopSharedRefresh = () => {
    if (sharedRefresh) clearInterval(sharedRefresh)
    sharedRefresh = null
  }

  const refreshSharedData = async (token: string) => {
    if (!supabase || !housing) throw new Error('Хмарний доступ не налаштовано.')
    const { data, error } = await supabase.rpc('read_shared_household', {
      p_token: token,
    })
    if (error) throw error
    if (!validateAppData(data)) {
      throw new Error('Посилання недійсне або власник відкликав доступ.')
    }
    syncingRemoteData = true
    housing.replaceData(data)
    housing.setReadOnly(true)
    await nextTick()
    syncingRemoteData = false
    syncStatus.value = 'synced'
    errorMessage.value = ''
  }

  const openSharedView = async (token: string, housingStore: HousingStore) => {
    housing = housingStore
    clearSyncWatch()
    stopSharedRefresh()
    mode.value = 'read-only'
    activeToken.value = token
    busy.value = true
    try {
      await refreshSharedData(token)
      sharedRefresh = setInterval(() => {
        void refreshSharedData(token).catch(setError)
      }, 30_000)
    } catch (error) {
      setError(error)
      throw error
    } finally {
      busy.value = false
    }
  }

  const initialize = async (housingStore: HousingStore) => {
    housing = housingStore
    if (!supabase) {
      mode.value = 'local'
      housing.setReadOnly(false)
      return
    }
    housing.setReadOnly(true)
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    session.value = data.session
    if (data.session) await loadOwnerData(data.session)
    else housing.setReadOnly(true)
    authSubscription?.unsubscribe()
    const { data: authState } = supabase.auth.onAuthStateChange((event, nextSession) => {
      session.value = nextSession
      if (event === 'SIGNED_OUT' || !nextSession) {
        clearSyncWatch()
        stopSharedRefresh()
        mode.value = 'local'
        syncStatus.value = 'idle'
        shareUrl.value = ''
        activeToken.value = ''
        lastSyncedAt.value = null
        hasPendingChanges.value = false
        housing?.setReadOnly(true)
      } else if (event === 'SIGNED_IN' && mode.value !== 'owner' && !busy.value) {
        void loadOwnerData(nextSession).catch(setError)
      }
    })
    authSubscription = authState.subscription
  }

  const signIn = async (email: string, password: string) => {
    if (!supabase || !housing) throw new Error('Supabase не налаштовано.')
    busy.value = true
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      session.value = data.session
      if (data.session) await loadOwnerData(data.session)
    } catch (error) {
      setError(error)
      throw error
    } finally {
      busy.value = false
    }
  }

  const signUp = async (email: string, password: string) => {
    if (!supabase || !housing) throw new Error('Supabase не налаштовано.')
    busy.value = true
    try {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) throw error
      if (data.session) {
        session.value = data.session
        await loadOwnerData(data.session)
      }
      return Boolean(data.session)
    } catch (error) {
      setError(error)
      throw error
    } finally {
      busy.value = false
    }
  }

  const signOut = async () => {
    if (!supabase) return
    if (mode.value === 'owner' && session.value && (hasPendingChanges.value || syncTimeout)) {
      await flushPendingSave().catch(() => {})
    }
    const { error } = await supabase.auth.signOut()
    if (error) {
      setError(error)
      throw error
    }
    clearSyncWatch()
    stopSharedRefresh()
    session.value = null
    mode.value = 'local'
    syncStatus.value = 'idle'
    shareUrl.value = ''
    activeToken.value = ''
    lastSyncedAt.value = null
    hasPendingChanges.value = false
    housing?.setReadOnly(true)
  }

  const createOrRotateShareLink = async () => {
    if (!supabase || !session.value) throw new Error('Спочатку увійдіть як власник.')
    busy.value = true
    try {
      const token = createShareToken()
      const tokenHash = await hashShareToken(token)
      const { error } = await supabase
        .from('households')
        .update({ share_token_hash: tokenHash })
        .eq('owner_id', session.value.user.id)
      if (error) throw error
      localStorage.setItem(tokenStorageKey(session.value.user.id), token)
      activeToken.value = token
      shareUrl.value = `${location.origin}/shared/${token}/dashboard`
    } catch (error) {
      setError(error)
      throw error
    } finally {
      busy.value = false
    }
  }

  const revokeShareLink = async () => {
    if (!supabase || !session.value) throw new Error('Спочатку увійдіть як власник.')
    busy.value = true
    try {
      const { error } = await supabase
        .from('households')
        .update({ share_token_hash: null })
        .eq('owner_id', session.value.user.id)
      if (error) throw error
      localStorage.removeItem(tokenStorageKey(session.value.user.id))
      activeToken.value = ''
      shareUrl.value = ''
    } catch (error) {
      setError(error)
      throw error
    } finally {
      busy.value = false
    }
  }

  return {
    configured,
    session,
    mode,
    syncStatus,
    errorMessage,
    shareUrl,
    activeToken,
    busy,
    lastSyncedAt,
    hasPendingChanges,
    initialize,
    openSharedView,
    syncNow,
    signIn,
    signUp,
    signOut,
    createOrRotateShareLink,
    revokeShareLink,
  }
})
