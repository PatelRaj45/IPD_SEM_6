import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../lib/axios'
import { useAuth } from '../state/AuthProvider'

export default function Register() {
  const nav = useNavigate()
  const { setTokens } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<'user'|'owner'>('user')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await api.post('/auth/register', { name, email, password, phone, role })
      const { data } = await api.post('/auth/login', { email, password })
      setTokens(data.accessToken, data.refreshToken)
      localStorage.setItem('currentUser', JSON.stringify(data.user))
      const r = (data.user.role || '').toUpperCase()
      if (r === 'OWNER') nav('/owner-dashboard')
      else if (r === 'ADMIN') nav('/admin-dashboard')
      else nav('/friends')
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Register failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm bg-white shadow rounded p-6 space-y-4">
        <h2 className="text-xl font-semibold">Create Account</h2>
        {error && <div className="text-red-600 text-sm">{error}</div>}
        <input className="w-full border rounded px-3 py-2" placeholder="Name" value={name} onChange={e=>setName(e.target.value)} />
        <input className="w-full border rounded px-3 py-2" placeholder="Email" type="email" value={email} onChange={e=>setEmail(e.target.value)} />
        <input className="w-full border rounded px-3 py-2" placeholder="Password" type="password" value={password} onChange={e=>setPassword(e.target.value)} />
        <input className="w-full border rounded px-3 py-2" placeholder="Phone" value={phone} onChange={e=>setPhone(e.target.value)} />
        <div className="flex gap-3">
          <button type="button" className={`flex-1 border rounded px-3 py-2 ${role==='user'?'bg-gray-100':''}`} onClick={()=>setRole('user')}>Player</button>
          <button type="button" className={`flex-1 border rounded px-3 py-2 ${role==='owner'?'bg-gray-100':''}`} onClick={()=>setRole('owner')}>Owner</button>
        </div>
        <button disabled={loading} className="w-full bg-black text-white rounded py-2">{loading ? 'Creating...' : 'Register'}</button>
        <div className="text-sm text-center">
          <a className="text-blue-600" href="/login">Already have an account</a>
        </div>
      </form>
    </div>
  )
}