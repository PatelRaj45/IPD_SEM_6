import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import api from '../lib/axios'

type Friend = { id: string, name: string, email: string }

export default function FriendsLobby() {
  const nav = useNavigate()
  const loc = useLocation()
  const [requests, setRequests] = useState<any[]>([])
  const [friends, setFriends] = useState<Friend[]>(() => {
    try { return JSON.parse(localStorage.getItem('friends')||'[]') } catch { return [] }
  })
  const [email, setEmail] = useState('')
  const currentUser = (() => { try { return JSON.parse(localStorage.getItem('currentUser')||'null') } catch { return null } })()
  const [msg, setMsg] = useState(() => {
    const s = (loc.state as any)?.msg
    return typeof s === 'string' ? s : ''
  })

  useEffect(() => {
    api.get('/notifications').then(async r=>{
      const incoming = (r.data||[]).filter((n:any)=>n.type==='system' && String(n.title||'').toLowerCase().includes('friend'))
      const dismissed = (()=>{ try { return JSON.parse(localStorage.getItem('friends_dismissed_requests')||'[]') } catch { return [] } })()
      const seen = new Set<string>()
      const dedup:any[] = []
      for (const n of incoming) {
        let sender = ''
        try { const m = String(n.message||''); const match = m.match(/from:([^\s]+)/); sender = match?match[1]:'' } catch {}
        const key = String(n.id || sender || '').toLowerCase()
        if (!key) continue
        if (dismissed.includes(key)) continue
        if (!seen.has(key)) { seen.add(key); dedup.push({ ...n, __from_email: sender }) }
      }
      setRequests(dedup)
      const accepted = (r.data||[]).filter((n:any)=>n.type==='system' && String(n.title||'').toLowerCase().includes('accepted'))
      for (const a of accepted) {
        try {
          const raw = String(a.message||'')
          const m = raw.match(/by:([^\s]+)/)
          const email = m ? m[1] : ''
          if (!email) continue
          const u = await api.get('/users/lookup', { params: { email } })
          const exists = friends.some(f=>f.email===u.data.email)
          if (!exists) {
            const nf = [...friends, { id: u.data.id, name: u.data.name, email: u.data.email }]
            setFriends(nf)
            localStorage.setItem('friends', JSON.stringify(nf))
          }
        } catch {}
      }
    }).catch(()=>setRequests([]))
  }, [])

  const sendRequest = async () => {
    setMsg('')
    try {
      const target = String(email||'').trim().toLowerCase()
      if (!target) { setMsg('Email required'); return }
      if (String(currentUser?.email||'').toLowerCase() === target) { setMsg('You cannot send a friend request to yourself'); return }
      const u = await api.get('/users/lookup', { params: { email } })
      await api.post('/notifications', { userId: u.data.id, type: 'system', title: 'Friend Request', message: `from:${currentUser?.email}` })
      setMsg('Request sent')
    } catch (e:any) {
      setMsg(e?.response?.data?.error || 'Failed to send request')
    }
  }

  const acceptRequest = async (req:any) => {
    setMsg('')
    try {
      const raw = String(req.message||'')
      const match = raw.match(/from:([^\s]+)/)
      const senderEmail = match ? match[1] : ''
      if (!senderEmail) { setMsg('Invalid request'); return }
      const u = await api.get('/users/lookup', { params: { email: senderEmail } })
      const exists = friends.some(f=>f.email===u.data.email)
      const newFriends = exists ? friends : [...friends, { id: u.data.id, name: u.data.name, email: u.data.email }]
      setFriends(newFriends)
      localStorage.setItem('friends', JSON.stringify(newFriends))
      try { await api.post('/notifications', { userId: u.data.id, type: 'system', title: 'Friend Accepted', message: `by:${currentUser?.email}` }) } catch {}
      const key = String(req.id || senderEmail).toLowerCase()
      setRequests(prev => prev.filter(x => String(x.id || x.__from_email || '').toLowerCase() !== key))
      try {
        const dismissed = (()=>{ try { return JSON.parse(localStorage.getItem('friends_dismissed_requests')||'[]') } catch { return [] } })()
        if (!dismissed.includes(key)) dismissed.push(key)
        localStorage.setItem('friends_dismissed_requests', JSON.stringify(dismissed))
        const ns = (()=>{ try { return JSON.parse(localStorage.getItem('notifications')||'[]') } catch { return [] } })()
        const filtered = ns.filter((n:any) => String(n.id||'').toLowerCase() !== String(req.id||'').toLowerCase())
        localStorage.setItem('notifications', JSON.stringify(filtered))
      } catch {}
      setMsg('Friend added')
    } catch (e:any) {
      setMsg(e?.response?.data?.error || 'Failed to accept')
    }
  }

  const createRoom = () => {
    try {
      const rawUser = localStorage.getItem('currentUser')
      const user = rawUser ? JSON.parse(rawUser) : null
      if (!user?.id) { setMsg('Login required'); return }
      const rawFriends = localStorage.getItem('friends')
      const friendList: Friend[] = rawFriends ? JSON.parse(rawFriends) : []
      const memberObjs = Array.from(new Set((friendList||[]).map(f=>f.email))).map(email => {
        const f = (friendList||[]).find(x=>x.email===email)
        return { userId: f?.id || '', email: f?.email || '', role: 'MEMBER', status: 'PENDING' }
      })
      const rid = Math.random().toString(36).slice(2, 10)
      const key = `room_${rid}`
      const rooms = (()=>{ try { return JSON.parse(localStorage.getItem('rooms')||'{}') } catch { return {} } })()
      rooms[key] = { captainId: user.id, members: [{ userId: user.id, email: user.email || '', role: 'CAPTAIN', status: 'ACCEPTED' }, ...memberObjs] }
      localStorage.setItem('rooms', JSON.stringify(rooms))
      console.log('ROOM CREATED', rooms[key])
      nav(`/room/${rid}`)
    } catch (e:any) {
      setMsg('Failed to create room')
    }
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white p-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="text-2xl font-semibold">Friends & Lobby</div>
        {msg && <div className="text-sm text-red-400">{msg}</div>}
        <div className="bg-slate-800 rounded p-4 space-y-2">
          <div className="font-medium">Send Friend Request</div>
          <div className="flex gap-2">
            <input className="flex-1 px-3 py-2 rounded bg-slate-700" placeholder="friend@example.com" value={email} onChange={e=>setEmail(e.target.value)} />
            <button className="px-3 py-2 rounded bg-black text-white" onClick={sendRequest}>Send</button>
          </div>
        </div>
        <div className="bg-slate-800 rounded p-4 space-y-2">
          <div className="font-medium">Incoming Requests</div>
          <div className="space-y-2">
            {requests.map(r=> (
              <div key={r.id} className="flex items-center justify-between bg-slate-700 rounded px-3 py-2">
                <div>
                  <div className="text-sm">{r.title}</div>
                  <div className="text-xs text-slate-300">{r.message}</div>
                </div>
                <button className="px-2 py-1 rounded bg-black" onClick={()=>acceptRequest(r)}>Accept</button>
              </div>
            ))}
            {requests.length===0 && <div className="text-xs text-slate-300">No requests</div>}
          </div>
        </div>
        <div className="bg-slate-800 rounded p-4 space-y-2">
          <div className="font-medium">Friends</div>
          <div className="space-y-2">
            {friends.map(f=> (
              <div key={f.id} className="bg-slate-700 rounded px-3 py-2">
                <div className="text-sm">{f.name}</div>
                <div className="text-xs text-slate-300">{f.email}</div>
              </div>
            ))}
            {friends.length===0 && <div className="text-xs text-slate-300">Add a friend to continue</div>}
          </div>
          <button className={`px-3 py-2 rounded ${friends.length>0?'bg-emerald-500 text-black':'bg-gray-600 text-white'}`} onClick={createRoom} disabled={friends.length===0}>Create Room</button>
        </div>
      </div>
    </div>
  )
}