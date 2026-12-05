import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import type { Session } from '@supabase/supabase-js'
import type { AppData } from '../types'
import { validateAppData } from '../services/backup'
import { createShareToken, hashShareToken, supabase, supabaseConfigured } from '../services/supabase'
import type { useHousingStore } from './housing'

type HousingStore = ReturnType<typeof useHousingStore>
type CloudMode = 'local' | 'owner' | 'read-only'
type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error'

const tokenStorageKey = (userId: string): string => `komunalka-share-token:${userId}`

export const useCloudStore = defineStore('cloud', () => {
  const configured = ref(supabaseConfigured)
  const session = ref<Session | null>(null)
  const mode = ref<CloudMode>('local')
  const syncStatus = ref<SyncStatus>('idle')
  const errorMessage = ref('')
  const shareUrl = ref('')
  const activeToken = ref('')
  const busy = ref(false)

  let housing: HousingStore | null = null
  let stopDataWatch: (() => void) | null = null
  let syncTimeout: ReturnType<typeof setTimeout> | null = null
  let sharedRefresh: ReturnType<typeof setInterval> | null = null
  let authSubscription: { unsubscribe: () => void } | null = null
  let syncingRemoteData = false

  const clearSyncWatch = () => {
    stopDataWatch?.()
    stopDataWatch = null
    if (syncTimeout) clearTimeout(syncTimeout)
    syncTimeout = null
    window.removeEventListener('online', syncOnReconnect)
  }

  const setError = (error: unknown) => {
    errorMessage.value = error instanceof Error ? error.message : 'Сталася невідома помилка.'
    syncStatus.value = 'error'
  }

  const saveOwnerData = async (data: AppData, ownerId: string) => {
    if (!supabase) throw new Error('Supabase не налаштовано.')
    syncStatus.value = 'syncing'
    const { error } = await supabase
      .from('households')
      .upsert(
        { owner_id: ownerId, data, updated_at: new Date().toISOString() },
        { onConflict: 'owner_id' },
      )
    if (error) throw error
    syncStatus.value = 'synced'
    errorMessage.value = ''
  }

  const loadOwnerData = async (currentSession: Session) => {
    if (!supabase || !housing) return
    busy.value = true
    clearSyncWatch()
    try {
      const { data: row, error } = await supabase
        .from('households')
        .select('data, share_token_hash')
        .eq('owner_id', currentSession.user.id)
        .maybeSingle()
      if (error) throw error
      if (row) {
        if (!validateAppData(row.data)) {
          throw new Error('Дані у хмарному сховищі мають неочікуваний формат.')
        }
        syncingRemoteData = true
        housing.replaceData(row.data)
        await Promise.resolve()
        syncingRemoteData = false
      } else {
        await saveOwnerData(housing.data, currentSession.user.id)
      }

      mode.value = 'owner'
      syncStatus.value = 'synced'
      errorMessage.value = ''
      let storedToken = localStorage.getItem(tokenStorageKey(currentSession.user.id)) ?? ''
      if (storedToken) {
        const storedHash = await hashShareToken(storedToken)
        if (!row?.share_token_hash || storedHash !== row.share_token_hash) {
          localStorage.removeItem(tokenStorageKey(currentSession.user.id))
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
          if (syncTimeout) clearTimeout(syncTimeout)
          syncTimeout = setTimeout(() => {
            if (housing && session.value) {
              void saveOwnerData(
                JSON.parse(JSON.stringify(data)) as AppData,
                session.value.user.id,
              ).catch(setError)
            }
          }, 600)
        },
        { deep: true },
      )
      window.addEventListener('online', syncOnReconnect)
      if (session.value?.user.id === currentSession.user.id) {
        housing.setReadOnly(false)
      }
    } finally {
      busy.value = false
    }
  }

  const syncOnReconnect = () => {
    if (mode.value === 'owner' && session.value && housing) {
      void saveOwnerData(
        JSON.parse(JSON.stringify(housing.data)) as AppData,
        session.value.user.id,
      ).catch(setError)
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
    await Promise.resolve()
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
    housing.setReadOnly(true)
    if (!supabase) {
      mode.value = 'local'
      return
    }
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
        housing?.setReadOnly(true)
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
    initialize,
    openSharedView,
    signIn,
    signUp,
    signOut,
    createOrRotateShareLink,
    revokeShareLink,
  }
})
