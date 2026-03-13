import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import api from '../lib/axios'

type AuthContextType = {
  accessToken: string | null
  refreshToken: string | null
  setTokens: (access: string | null, refresh: string | null) => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [accessToken, setAccessToken] = useState<string | null>(() => localStorage.getItem('accessToken'))
  const [refreshToken, setRefreshToken] = useState<string | null>(() => localStorage.getItem('refreshToken'))
  const isRefreshing = useRef(false)
  const queuedRequests: Array<() => void> = []

  const setTokens = (access: string | null, refresh: string | null) => {
    setAccessToken(access)
    setRefreshToken(refresh)
    if (access) localStorage.setItem('accessToken', access); else localStorage.removeItem('accessToken')
    if (refresh) localStorage.setItem('refreshToken', refresh); else localStorage.removeItem('refreshToken')
  }

  useEffect(() => {
    // Request interceptor removed; handled globally in axios.ts

    api.interceptors.response.use(
      (resp) => resp,
      async (error) => {
        const originalRequest = error.config
        if (error.response?.status === 401 && !originalRequest._retry && refreshToken) {
          originalRequest._retry = true
          if (isRefreshing.current) {
            return new Promise((resolve) => {
              queuedRequests.push(() => resolve(api(originalRequest)))
            })
          }
          isRefreshing.current = true
          try {
            const { data } = await api.post('/auth/refresh', { refreshToken })
            setTokens(data.accessToken, refreshToken)
            queuedRequests.splice(0).forEach(cb => cb())
            originalRequest.headers['Authorization'] = `Bearer ${data.accessToken}`
            return api(originalRequest)
          } catch (e) {
            setTokens(null, null)
            throw e
          } finally {
            isRefreshing.current = false
          }
        }
        throw error
      }
    )
  }, [accessToken, refreshToken])

  const value = useMemo<AuthContextType>(() => ({ accessToken, refreshToken, setTokens }), [accessToken, refreshToken])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}