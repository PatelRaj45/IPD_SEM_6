import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import api from '../lib/axios'
import { userSocket } from '../lib/socket'
import { Users, Copy, User as UserIcon, Star } from 'lucide-react'

type Participant = { id: string; name: string; email: string; role: 'captain'|'member' }
type BookingDetail = { id: string; turf_name: string; start_time: string; end_time: string; user_id: string; captain_id?: string; participants?: Participant[] }
type PaymentOrder = { id: string; amount: number; currency: string; receipt: string }
type Candidate = { id: string; name: string; email: string; skill_score: number }
type Message = { userId: string; message: string; timestamp?: string; system?: boolean }

export default function LockerRoom() {
  const { bookingId } = useParams()
  const nav = useNavigate()
  const [booking, setBooking] = useState<BookingDetail | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [chat, setChat] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const roomId = useMemo(()=>`room_${bookingId}`, [bookingId])
  const currentUser = useMemo(()=>{
    const raw = localStorage.getItem('currentUser')
    return raw ? JSON.parse(raw) : null
  }, [])
  const connected = useRef(false)
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const [loadingAI, setLoadingAI] = useState(false)
  const [sentInvites, setSentInvites] = useState<Record<string, boolean>>({})
  const [cachedAI, setCachedAI] = useState<Record<string, Candidate[]>>({})
  const [actionMsg, setActionMsg] = useState('')

  const [pollDecided, setPollDecided] = useState(false)
  const [roomState, setRoomState] = useState<'OPEN'|'DECIDED'|'PENDING_PAYMENT'|'LOCKED'>('OPEN')
  const [stateBanner, setStateBanner] = useState('')
  const prevState = useRef<'OPEN'|'DECIDED'|'PENDING_PAYMENT'|'LOCKED'>('OPEN')
  const [payMsg, setPayMsg] = useState('')
  const [order, setOrder] = useState<PaymentOrder | null>(null)
  useEffect(() => {
    if (!bookingId) return
    api.get(`/bookings/${bookingId}`).then(r=>{
      setBooking(r.data); setRoomState(r.data.room_state || 'OPEN')
      try {
        const rooms = (()=>{ try { return JSON.parse(localStorage.getItem('rooms')||'{}') } catch { return {} } })()
        const members = (r.data.participants||[]).map((p:any)=>p.id)
        rooms[`room_${bookingId}`] = { captainId: r.data.user_id, members }
        localStorage.setItem('rooms', JSON.stringify(rooms))
      } catch {}
    })
    Promise.all([
      api.get(`/chat/room/${roomId}`).then(res=> res.data || []).catch(()=>[]),
      (async ()=>{
        try {
          const bindings = JSON.parse(localStorage.getItem('room_bindings')||'{}')
          const preRoomId = Object.keys(bindings).find(k => String(bindings[k]) === String(bookingId))
          if (!preRoomId) return []
          const { data } = await api.get(`/chat/room/${preRoomId}`)
          return data || []
        } catch { return [] }
      })()
    ]).then(([cur, prev]) => {
      const norm = (arr:any[]) => arr.map((m:any)=>({ userId: m.user_id, message: m.message, timestamp: m.created_at }))
      const merged = [...norm(prev), ...norm(cur)]
      merged.sort((a,b)=> new Date(a.timestamp||0).getTime() - new Date(b.timestamp||0).getTime())
      setChat(merged)
      const decidedMsg = merged.find((m:any)=> typeof m.message==='string' && m.message.startsWith('POLL:DECIDED'))
      setPollDecided(!!decidedMsg)
    })
  }, [bookingId])

  useEffect(() => {
    try {
      const rooms = JSON.parse(localStorage.getItem('rooms')||'{}')
      const hasRoom = !!rooms[`room_${bookingId}`]
      const bindings = JSON.parse(localStorage.getItem('room_bindings')||'{}')
      const hasBinding = Object.values(bindings).some((b:any) => String(b) === String(bookingId))
      if (!hasRoom && !hasBinding) {
        nav('/friends', { replace: true, state: { msg: 'Create or join a room first' } })
      }
    } catch {
      nav('/friends', { replace: true, state: { msg: 'Create or join a room first' } })
    }
  }, [bookingId])

  useEffect(() => {
    if (!bookingId) return
    const id = setInterval(async () => {
      try {
        const r = await api.get(`/bookings/${bookingId}`)
        const rs = r.data.room_state || 'OPEN'
        if (rs !== roomState) {
          prevState.current = roomState
          setRoomState(rs)
        }
      } catch {}
    }, 5000)
    return () => clearInterval(id)
  }, [bookingId, roomState])

  useEffect(() => {
    if (prevState.current==='DECIDED' && roomState==='PENDING_PAYMENT') {
      setStateBanner('Payment initiated')
      const t = setTimeout(()=>setStateBanner(''), 3000)
      return () => clearTimeout(t)
    }
    if (prevState.current==='PENDING_PAYMENT' && roomState==='LOCKED') {
      setStateBanner('Room locked after payment')
      const t = setTimeout(()=>setStateBanner(''), 3000)
      return () => clearTimeout(t)
    }
  }, [roomState])

  useEffect(() => {
    if (!connected.current) {
      userSocket.connect()
      userSocket.on('connect', () => {
        console.log('Connected to Socket')
      })
      userSocket.emit('join_room', { roomId, userId: currentUser?.id })
      userSocket.on('receive_message', (data: any) => {
        setChat((prev)=>[...prev, { userId: data.userId, message: data.message, timestamp: data.timestamp }])
      })
      userSocket.on('user_joined', (data: any) => {
        setChat((prev)=>[...prev, { userId: data.userId, message: 'joined the squad', system: true }])
      })
      userSocket.on('ROOM_LOCKED', (data: any) => {
        if (data?.bookingId === bookingId) setRoomState('LOCKED')
      })
      connected.current = true
    }
    return () => {
      userSocket.off('receive_message')
      userSocket.off('user_joined')
      userSocket.off('ROOM_LOCKED')
    }
  }, [roomId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chat])

  const onSend = () => {
    if (!input.trim()) return
    userSocket.emit('send_message', { roomId, userId: currentUser?.id, message: input })
    setInput('')
  }

  const [aiMessage, setAiMessage] = useState('')
  const findTeammates = async () => {
    try {
      const cache = JSON.parse(localStorage.getItem('ai_cache')||'{}')
      if (cache[roomId]) { setCandidates(cache[roomId]); return }
    } catch {}
    if (cachedAI[roomId]) { setCandidates(cachedAI[roomId]); return }
    setLoadingAI(true)
    setAiMessage('')
    try {
      const { data } = await api.post('/matchmaking/predict', { bookingId })
      if (!data || data.length === 0) setAiMessage('No recommendations found')
      setCandidates(data || [])
      setCachedAI(s => ({ ...s, [roomId]: data || [] }))
      try {
        const cache = (()=>{ try { return JSON.parse(localStorage.getItem('ai_cache')||'{}') } catch { return {} } })()
        cache[roomId] = data || []
        localStorage.setItem('ai_cache', JSON.stringify(cache))
      } catch {}
    } catch (e) {
      setAiMessage('No recommendations found')
      setCandidates([])
    } finally {
      setLoadingAI(false)
    }
  }

  const startPoll = async () => {
    setActionMsg('')
    try {
      await api.post('/poll/start', { bookingId, options: ['2v2','5v5'] })
      const res = await api.get(`/chat/room/${roomId}`)
      const msgs = res.data.map((m:any)=>({ userId: m.user_id, message: m.message, timestamp: m.created_at }))
      setChat(msgs)
    } catch (e:any) {
      setActionMsg(e?.response?.data?.error || 'Unable to start poll')
    }
  }
  const vote = async (opt:string) => {
    setActionMsg('')
    try {
      await api.post('/poll/vote', { bookingId, option: opt })
      const res = await api.get(`/chat/room/${roomId}`)
      const msgs = res.data.map((m:any)=>({ userId: m.user_id, message: m.message, timestamp: m.created_at }))
      setChat(msgs)
    } catch (e:any) {
      setActionMsg(e?.response?.data?.error || 'Unable to vote')
    }
  }
  const closePoll = async () => {
    setActionMsg('')
    try {
      const { data } = await api.post('/poll/close', { bookingId })
      setPollDecided(true)
      setCandidates(data.suggestions || [])
    } catch (e:any) {
      setActionMsg(e?.response?.data?.error || 'Unable to close poll')
    }
  }

  const invite = async (u: Candidate) => {
    if (!booking || currentUser?.id !== booking.user_id || roomState==='LOCKED') return
    await api.post('/notifications', { userId: u.id, type: 'system', title: 'Team Invite', message: `Booking ${bookingId}` })
    setSentInvites(s => ({ ...s, [u.id]: true }))
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="bg-slate-800 rounded shadow p-4 space-y-3">
        <div className="flex items-center gap-2 text-emerald-400">
          <Users size={18} />
          <div className="font-semibold">Team Squad</div>
        </div>
        {actionMsg && <div className="text-xs text-red-400">{actionMsg}</div>}
        <div className="text-xs">Room State: <span className={`px-2 py-1 rounded ${roomState==='LOCKED'?'bg-red-600':roomState==='PENDING_PAYMENT'?'bg-orange-500':roomState==='DECIDED'?'bg-blue-500':'bg-slate-600'}`}>{roomState}</span></div>
        {roomState==='LOCKED' && (
          <div className="mt-2 px-3 py-2 rounded bg-red-700 animate-pulse text-sm">Room Locked — chat is read-only and roster frozen</div>
        )}
        {stateBanner && (
          <div className="mt-2 px-3 py-2 rounded bg-indigo-700 animate-pulse text-sm">{stateBanner}</div>
        )}
        {booking && (
          <div className="text-sm space-y-2">
            <div className="text-xs">Captain {booking.captain_name}</div>
            <div className="flex items-center gap-2">
              <span className="text-xs">Team Code: {booking.id.substring(0,8)}</span>
              <button className="p-1 rounded bg-slate-700 hover:bg-slate-600" onClick={()=>navigator.clipboard.writeText(booking.id.substring(0,8))}>
                <Copy size={14} />
              </button>
            </div>
            <div className="text-xs">Turf: {booking.turf_name}</div>
            <div className="text-xs">Start: {new Date(booking.start_time).toLocaleString()}</div>
            <div className="text-xs">End: {new Date(booking.end_time).toLocaleString()}</div>
            <div className="mt-3 space-y-2">
              {(booking.participants || []).map(p => (
                <div key={p.id} className="flex items-center gap-3 bg-slate-700 rounded px-3 py-2">
                  <div className="w-8 h-8 rounded-full bg-slate-600 flex items-center justify-center">
                    <UserIcon size={16} />
                  </div>
                  <div className="flex-1">
                    <div className="font-semibold text-sm">{p.name}</div>
                    <div className="text-xs text-slate-300">{p.email}</div>
                  </div>
                  <span className="text-xs px-2 py-1 rounded bg-slate-500">Member</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="bg-slate-800 rounded shadow p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-semibold">Decision & AI</div>
          <div className="flex items-center gap-2">
            {booking && currentUser?.id === booking.user_id && (
              <>
                <button title={roomState!=='OPEN'?'Only in OPEN state':''} disabled={roomState!=='OPEN'} className={`px-3 py-2 rounded ${roomState==='OPEN'?'bg-blue-500 text-black':'bg-slate-600 text-slate-300'}`} onClick={startPoll}>Start Poll</button>
                <button title={roomState!=='OPEN'?'Only in OPEN state':''} disabled={roomState!=='OPEN'} className={`px-3 py-2 rounded ${roomState==='OPEN'?'bg-indigo-500 text-black':'bg-slate-600 text-slate-300'}`} onClick={closePoll}>Close Poll</button>
              </>
            )}
            <button title={roomState==='LOCKED'?'Room is locked':''} disabled={roomState==='LOCKED'} className={`px-3 py-2 rounded ${roomState==='LOCKED'?'bg-slate-600 text-slate-300':'bg-slate-500 text-white'}`} onClick={()=>vote('2v2')}>Vote 2v2</button>
            <button title={roomState==='LOCKED'?'Room is locked':''} disabled={roomState==='LOCKED'} className={`px-3 py-2 rounded ${roomState==='LOCKED'?'bg-slate-600 text-slate-300':'bg-slate-500 text-white'}`} onClick={()=>vote('5v5')}>Vote 5v5</button>
            <button title={!pollDecided?'Requires poll decision':''} disabled={!pollDecided || roomState==='LOCKED'} className={`px-3 py-2 rounded ${pollDecided && roomState!=='LOCKED'?'bg-emerald-500 text-black':'bg-slate-600 text-slate-300'}`} onClick={findTeammates}>{loadingAI?'Scanning...':'Find Teammates'}</button>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs">
          <div className={`px-2 py-1 rounded ${'bg-slate-700'}`}>Chat</div>
          <span>→</span>
          <div className={`px-2 py-1 rounded ${pollDecided?'bg-blue-500':'bg-slate-700'}`}>Poll</div>
          <span>→</span>
          <div className={`px-2 py-1 rounded ${(pollDecided && roomState!=='LOCKED')?'bg-emerald-500':'bg-slate-700'}`}>AI</div>
          <span>→</span>
          <div className={`px-2 py-1 rounded ${(roomState==='PENDING_PAYMENT' || roomState==='LOCKED')?'bg-orange-500':'bg-slate-700'}`}>Payment</div>
          <span>→</span>
          <div className={`px-2 py-1 rounded ${roomState==='LOCKED'?'bg-red-600':'bg-slate-700'}`}>Locked</div>
        </div>
        {(roomState!=='OPEN' || !pollDecided) && (
          <div className="text-xs text-slate-300 mt-2">
            {roomState==='LOCKED' ? 'Room is locked' : (!pollDecided ? 'Poll not decided yet' : (roomState==='PENDING_PAYMENT' ? 'Awaiting payment confirmation' : ''))}
          </div>
        )}
        {loadingAI && (
          <div className="h-24 flex items-center justify-center">
            <div className="w-12 h-12 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin" />
          </div>
        )}
        {aiMessage && !loadingAI && (
          <div className="text-slate-300 text-sm">{aiMessage}</div>
        )}
        <div className="grid md:grid-cols-2 gap-3">
          {candidates.map(c => {
            const stars = Math.max(1, Math.min(5, Math.round((c.skill_score || 1000) / 300)))
            const match = Math.min(99, Math.max(50, Math.round((c.skill_score || 1000) / 20)))
            return (
              <div key={c.id} className="bg-slate-700 rounded p-3">
                <div className="font-semibold">{c.name}</div>
                <div className="text-xs text-slate-300">{c.email}</div>
                <div className="text-xs text-slate-400 mt-1">Suggested due to skill balance and availability</div>
                {(c.email||'').includes('example.com') && (
                  <div className="text-[10px] mt-1 px-2 py-1 rounded bg-slate-500 inline-block">AI Demo Player</div>
                )}
                <div className="flex items-center gap-1 mt-2 text-emerald-400">
                  {Array.from({ length: stars }).map((_,i)=>(<Star key={i} size={16} fill="#10b981" color="#10b981" />))}
                </div>
                <div className="text-xs mt-1">{match}% Match</div>
                <button disabled={sentInvites[c.id] || !booking || currentUser?.id !== booking.user_id || roomState==='LOCKED'} onClick={()=>invite(c)} className={`mt-2 px-3 py-2 rounded ${sentInvites[c.id] || !booking || currentUser?.id !== booking.user_id || roomState==='LOCKED'?'bg-slate-600 text-slate-300':'bg-emerald-500 text-black'}`}>{sentInvites[c.id]?'Sent':'Invite'}</button>
              </div>
            )
          })}
        </div>
      </div>

      <div className="bg-slate-800 rounded shadow p-4 flex flex-col">
        <div className="font-semibold mb-2">Chat</div>
        <div className="flex-1 overflow-y-auto bg-slate-900 rounded p-3 space-y-2">
          {chat.map((m, idx) => {
            const mine = m.userId === currentUser?.id
            if (m.system) return <div key={idx} className="text-center text-slate-400 text-xs">{m.message}</div>
            return (
              <div key={idx} className={`max-w-xs ${mine?'ml-auto':''}`}>
                <div className={`px-3 py-2 rounded ${mine?'bg-emerald-500 text-black':'bg-white text-black'}`}>{m.message}</div>
                <div className="text-[10px] text-slate-400 mt-1">{m.timestamp ? new Date(m.timestamp).toLocaleTimeString() : ''}</div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <input disabled={roomState==='LOCKED'} title={roomState==='LOCKED'?'Room is locked (read-only)':''} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{ if (e.key==='Enter') { e.preventDefault(); onSend() } }} className={`flex-1 rounded px-3 py-2 ${roomState==='LOCKED'?'bg-slate-600 text-slate-300':'bg-slate-700'}`} placeholder="Type a message" />
          <button disabled={roomState==='LOCKED'} className={`px-3 py-2 rounded ${roomState==='LOCKED'?'bg-slate-600 text-slate-300':'bg-emerald-500 text-black'}`} onClick={onSend}>Send</button>
        </div>
        {roomState==='LOCKED' && (
          <div className="text-xs text-slate-400 mt-2">Room is locked. Chat is read-only. Booking summary is shown.</div>
        )}
        {booking && (
          <div className="mt-4 bg-slate-700 rounded p-3 space-y-2">
            <div className="font-semibold">Payment</div>
            {payMsg && <div className="text-xs text-red-400">{payMsg}</div>}
            <div className="text-xs">Amount: ₹{(booking as any).amount || '—'}</div>
            <div className="flex gap-2">
              <button disabled={!booking || currentUser?.id !== booking.user_id || roomState==='LOCKED'} className={`px-3 py-2 rounded ${!booking || currentUser?.id !== booking.user_id || roomState==='LOCKED'?'bg-slate-600 text-slate-300':'bg-orange-500 text-black'}`} onClick={async()=>{
                setPayMsg('')
                try {
                  const { data } = await api.post('/payments/order', { bookingId, amount: (booking as any).amount })
                  setOrder(data)
                  setRoomState('PENDING_PAYMENT')
                } catch (e:any) {
                  setPayMsg(e?.response?.data?.error || 'Failed to create payment order')
                }
              }}>Pay Now</button>
              <button disabled={!booking || currentUser?.id !== booking.user_id} className={`px-3 py-2 rounded ${!booking || currentUser?.id !== booking.user_id?'bg-slate-600 text-slate-300':'bg-emerald-500 text-black'}`} onClick={async()=>{
                setPayMsg('')
                try {
                  await api.post(`/bookings/finalize/${bookingId}`)
                  setRoomState('LOCKED')
                } catch (e:any) {
                  setPayMsg(e?.response?.data?.error || 'Failed to confirm booking')
                }
              }}>Confirm Booking</button>
            </div>
            {order && (
              <div className="text-[11px] text-slate-300">Order: {order.id} • Amount: ₹{Math.round((order.amount||0)/100)}</div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}