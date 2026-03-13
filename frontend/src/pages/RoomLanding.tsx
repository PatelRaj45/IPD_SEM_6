import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import api from '../lib/axios'
import { io } from 'socket.io-client'

export default function RoomLanding() {
  const { roomId } = useParams()
  const nav = useNavigate()
  const [messages, setMessages] = useState<Array<any>>([])
  const [text, setText] = useState('')
  const currentUser = (() => { try { return JSON.parse(localStorage.getItem('currentUser')||'null') } catch { return null } })()
  const listRef = useRef<HTMLDivElement | null>(null)
  const [pollTopic, setPollTopic] = useState<'time'|'turf'>('time')
  const [pollOptions, setPollOptions] = useState('10AM,12PM')
  const [currentPollOptions, setCurrentPollOptions] = useState<string[]>([])
  const [decidedTime, setDecidedTime] = useState<string|undefined>(undefined)
  const [decidedTurf, setDecidedTurf] = useState<string|undefined>(undefined)
  const [candidates, setCandidates] = useState<any[]>([])
  const [aiMsg, setAiMsg] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [invited, setInvited] = useState<Record<string, boolean>>({})
  const [bookingMsg, setBookingMsg] = useState('')
  const [locked, setLocked] = useState(false)
  const [dataVersion, setDataVersion] = useState(0)
  const roomData = useMemo(() => {
    try {
      const rooms = JSON.parse(localStorage.getItem('rooms')||'{}')
      const r = roomId ? rooms[String(roomId)] : undefined
      if (r && Array.isArray(r.members) && typeof r.members[0] === 'object') return r
      if (r && Array.isArray(r.members)) {
        const friends = JSON.parse(localStorage.getItem('friends')||'[]')
        const objs = r.members.map((id:any)=>{
          const f = (friends||[]).find((x:any)=>x.id===id)
          return { userId: id, email: f?.email || '', role: 'MEMBER', status: 'PENDING' }
        })
        const captainObj = { userId: r.captainId, email: currentUser?.email || '', role: 'CAPTAIN', status: 'ACCEPTED' }
        const transformed = { captainId: r.captainId, members: [captainObj, ...objs] }
        rooms[String(roomId)] = transformed
        localStorage.setItem('rooms', JSON.stringify(rooms))
        return transformed
      }
      const friends = JSON.parse(localStorage.getItem('friends')||'[]')
      const captainObj = { userId: currentUser?.id, email: currentUser?.email || '', role: 'CAPTAIN', status: 'ACCEPTED' }
      const memberObjs = (friends||[]).map((f:any)=>({ userId: f.id, email: f.email, role: 'MEMBER', status: 'PENDING' }))
      const draft = { captainId: currentUser?.id, members: [captainObj, ...memberObjs] }
      return draft
    } catch {
      return { captainId: currentUser?.id, members: [{ userId: currentUser?.id, email: currentUser?.email || '', role: 'CAPTAIN', status: 'ACCEPTED' }] }
    }
  }, [roomId])
  const isCaptain = useMemo(() => currentUser?.id && roomData?.captainId && currentUser.id === roomData.captainId, [currentUser, roomData])

  useEffect(() => {
    if (!roomId) return
    try { localStorage.setItem('currentRoomId', String(roomId)) } catch {}
    api.get(`/chat/room/${roomId}`).then(r=>{
      setMessages(r.data||[])
    }).catch(()=>{})
    const base = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '')
    const s = io(`${base}/users`, { path: '/socket.io', transports: ['websocket'] })
    s.on('connect', () => { s.emit('join_room', { roomId, userId: currentUser?.id }) })
    s.on('receive_message', (data:any) => {
      setMessages(prev => [...prev, { id: data.id, room_id: data.room_id, user_id: data.user_id, message: data.message, created_at: data.timestamp }])
    })
    return () => { s.disconnect() }
  }, [roomId])

  useEffect(() => {
    try { if (!roomId) nav('/friends', { replace: true }) } catch {}
  }, [roomId])

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages])

  useEffect(() => {
    try {
      const lastStart = [...messages].reverse().find(m => typeof m.message === 'string' && m.message.startsWith('POLL:START|'))
      if (!lastStart) { setCurrentPollOptions([]); return }
      const parts = String(lastStart.message).split('|')
      // formats: POLL:START|topic|a,b or legacy POLL:START|a,b
      if (parts.length >= 3) {
        const topic = parts[1]
        const opts = parts[2].split(',').map(s=>s.trim()).filter(Boolean)
        if (topic === pollTopic) setCurrentPollOptions(opts)
        else setCurrentPollOptions([])
      } else if (parts.length === 2) {
        const opts = parts[1].split(',').map(s=>s.trim()).filter(Boolean)
        setCurrentPollOptions(opts)
      } else {
        setCurrentPollOptions([])
      }
    } catch { setCurrentPollOptions([]) }
  }, [messages, pollTopic])

  useEffect(() => {
    try {
      const aiMsg = [...messages].reverse().find(m => typeof m.message === 'string' && m.message.startsWith('AI:RECOMMEND|'))
      if (!aiMsg) return
      const raw = String(aiMsg.message)
      const body = raw.replace('AI:RECOMMEND|', '')
      const items = body.split(',').map(s=>s.trim()).filter(Boolean)
      const list = items.map(it => {
        const [id, name, email, skill] = it.split(';')
        return { id, name, email, skill_score: Number(skill||'0') }
      })
      setCandidates(list)
    } catch {}
  }, [messages])

  

  const send = async () => {
    const base = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '')
    const s = io(`${base}/users`, { path: '/socket.io' })
    s.emit('send_message', { roomId, userId: currentUser?.id, message: text })
    setMessages(prev => [...prev, { room_id: roomId, user_id: currentUser?.id, message: text, created_at: new Date().toISOString() }])
    setText('')
    s.disconnect()
  }

  const startPoll = async () => {
    const opts = pollOptions.split(',').map(s=>s.trim()).filter(Boolean)
    if (opts.length === 0) return
    await api.post('/poll/start', { roomId, options: opts, topic: pollTopic })
    setCurrentPollOptions(opts)
  }

  const votePoll = async (opt: string) => {
    await api.post('/poll/vote', { roomId, option: opt, topic: pollTopic })
  }

  const closePoll = async () => {
    const { data } = await api.post('/poll/close', { roomId, topic: pollTopic })
    if (pollTopic === 'time') setDecidedTime(data.decided)
    else setDecidedTurf(data.decided)
  }

  const createBookingFromPoll = async () => {
    setBookingMsg('')
    try {
      if (!decidedTime || !decidedTurf) { setBookingMsg('Decide time and turf first'); return }
      const { data: turfs } = await api.get('/turfs')
      const pick = (turfs||[]).find((t:any)=> String(t.name||'').toLowerCase() === String(decidedTurf||'').toLowerCase()) || (turfs||[])[0]
      if (!pick?.id) { setBookingMsg('No turf available'); return }
      const m = String(decidedTime).match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i)
      const hourRaw = m ? parseInt(m[1], 10) : 10
      const ampm = m && m[3] ? m[3].toUpperCase() : 'AM'
      let hour = hourRaw % 12
      if (ampm === 'PM') hour += 12
      const start = new Date(Date.now() + 86400000)
      start.setHours(hour, 0, 0, 0)
      const end = new Date(start)
      end.setHours(start.getHours() + 1)
      const { data: booking } = await api.post('/bookings', { turfId: pick.id, startTime: start.toISOString(), endTime: end.toISOString() })
      try {
        const bindings = (()=>{ try { return JSON.parse(localStorage.getItem('room_bindings')||'{}') } catch { return {} } })()
        bindings[String(roomId)] = booking.id
        localStorage.setItem('room_bindings', JSON.stringify(bindings))
      } catch {}
      nav(`/locker-room/${booking.id}`)
    } catch (e:any) {
      setBookingMsg(e?.response?.data?.error || 'Failed to create booking')
    }
  }

  useEffect(() => {
    if (!roomId) return
    setAiMsg('')
    setAiLoading(true)
    try {
      const cache = (()=>{ try { return JSON.parse(localStorage.getItem('ai_cache')||'{}') } catch { return {} } })()
      const cached = cache[String(roomId)] || null
      const memberIds = Array.isArray(roomData?.members) ? roomData.members.map((m:any)=> typeof m==='object' ? m.userId : m) : []
      const exclude = new Set([currentUser?.id, ...memberIds])
      const applyFilter = (list: any[]) => (list||[]).filter(u => !exclude.has(u.id))
      if (cached) {
        setCandidates(applyFilter(cached))
        setAiLoading(false)
        return
      }
      api.post('/matchmaking/predict', { captainId: currentUser?.id }).then(({ data }) => {
        const filtered = applyFilter(data || [])
        setCandidates(filtered)
        try {
          const c = (()=>{ try { return JSON.parse(localStorage.getItem('ai_cache')||'{}') } catch { return {} } })()
          c[String(roomId)] = data || []
          localStorage.setItem('ai_cache', JSON.stringify(c))
        } catch {}
        if (!filtered || filtered.length === 0) setAiMsg('No suggestions found')
        try {
          const alreadyAnnounced = messages.some(m => typeof m.message==='string' && m.message.startsWith('AI:RECOMMEND|'))
          if (isCaptain && !alreadyAnnounced && filtered && filtered.length > 0) {
            const base = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '')
            const s = io(`${base}/users`, { path: '/socket.io' })
            const payload = filtered.map(u=>`${u.id};${u.name};${u.email};${u.skill_score||0}`).join(',')
            s.emit('send_message', { roomId, userId: currentUser?.id, message: `AI:RECOMMEND|${payload}` })
            s.disconnect()
          }
        } catch {}
      }).catch(() => {
        setCandidates([])
        setAiMsg('No suggestions found')
      }).finally(() => setAiLoading(false))
    } catch {
      setCandidates([])
      setAiMsg('No suggestions found')
      setAiLoading(false)
    }
  }, [roomId])

  useEffect(() => {
    try {
      const bindings = JSON.parse(localStorage.getItem('room_bindings')||'{}')
      const bid = roomId ? bindings[String(roomId)] : null
      if (!bid) { setLocked(false); return }
      api.get(`/bookings/${bid}`).then(r=>{
        setLocked((r.data?.room_state||'OPEN') === 'LOCKED')
      }).catch(()=>setLocked(false))
    } catch { setLocked(false) }
  }, [roomId])

  const inviteCandidate = async (u: any) => {
    if (currentUser?.id !== roomData?.captainId) return
    try {
      await api.post('/notifications', { userId: u.id, type: 'system', title: 'Friend Invite', message: `Join my room ${roomId}` })
      setInvited(s => ({ ...s, [u.id]: true }))
    } catch (e:any) {
      setAiMsg(e?.response?.data?.error || 'Failed to send invite')
    }
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white p-6">
      <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-800 rounded p-4 space-y-2 md:col-span-2">
          <div className="font-medium">Members</div>
          <div className="space-y-2 mb-4">
            <div>
              <div className="text-xs text-slate-300">Captain</div>
              <div className="bg-slate-700 rounded px-3 py-2 text-xs">
                {(() => {
                  const cap = (roomData.members||[]).find((m:any)=>m.role==='CAPTAIN')
                  return cap ? `${cap.email||cap.userId}` : '—'
                })()}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-300">Team Members</div>
              <div className="space-y-1">
                {(roomData.members||[]).filter((m:any)=>m.role==='MEMBER' && m.status==='ACCEPTED').map((m:any)=> (
                  <div key={m.userId} className="bg-slate-700 rounded px-3 py-2 text-xs">{m.email||m.userId}</div>
                ))}
                {(roomData.members||[]).filter((m:any)=>m.role==='MEMBER' && m.status==='ACCEPTED').length===0 && (
                  <div className="text-xs text-slate-400">None</div>
                )}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-300">Pending Invites</div>
              <div className="space-y-1">
                {(roomData.members||[]).filter((m:any)=>m.role==='MEMBER' && m.status==='PENDING').map((m:any)=> (
                  <div key={m.userId} className="bg-slate-700 rounded px-3 py-2 text-xs">{m.email||m.userId} <span className="ml-2 text-[10px] text-slate-300">Waiting for response</span></div>
                ))}
                {(roomData.members||[]).filter((m:any)=>m.role==='MEMBER' && m.status==='PENDING').length===0 && (
                  <div className="text-xs text-slate-400">None</div>
                )}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-300">Rejected</div>
              <div className="space-y-1">
                {(roomData.members||[]).filter((m:any)=>m.status==='REJECTED').map((m:any)=> (
                  <div key={m.userId} className="bg-slate-600 rounded px-3 py-2 text-xs text-slate-300">{m.email||m.userId}</div>
                ))}
                {(roomData.members||[]).filter((m:any)=>m.status==='REJECTED').length===0 && (
                  <div className="text-xs text-slate-400">None</div>
                )}
              </div>
            </div>
          </div>
          <div className="font-medium">Chat</div>
          <div ref={listRef} className="h-64 overflow-auto space-y-1 bg-slate-700 rounded p-2">
            {messages.map((m:any, idx:number)=> (
              <div key={idx} className="text-xs"><span className="text-slate-300">{m.user_id}</span>: {m.message}</div>
            ))}
          </div>
          <div className="flex gap-2">
            <input className="flex-1 px-3 py-2 rounded bg-slate-700" value={text} onChange={e=>setText(e.target.value)} placeholder="Say hi" />
            <button className="px-3 py-2 rounded bg-black text-white" onClick={send}>Send</button>
          </div>
        </div>
        {!locked && (
        <div className="bg-slate-800 rounded p-4 space-y-2 md:col-span-2">
          <div className="font-medium">AI Recommendations</div>
          <div className="text-xs text-slate-300">Suggested players based on captain profile</div>
          {aiMsg && <div className="text-xs text-red-400">{aiMsg}</div>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {candidates.map(u => (
              <div key={u.id} className="bg-slate-700 rounded px-3 py-2 flex items-center justify-between">
                <div>
                  <div className="text-sm">{u.name} <span className="text-[10px] px-2 py-1 rounded bg-slate-500 ml-2">AI Suggested</span></div>
                  <div className="text-xs text-slate-300">{u.email}</div>
                  <div className="text-[11px] text-slate-300">Skill: {Math.round((u.skill_score||1000)/20)} • Role: Flexible • Availability: Available</div>
                </div>
                {isCaptain && (
                  <button disabled={invited[u.id]} className={`px-2 py-1 rounded ${invited[u.id]?'bg-slate-600 text-slate-300':'bg-black text-white'}`} onClick={()=>inviteCandidate(u)}>{invited[u.id]?'Invited':'Invite'}</button>
                )}
              </div>
            ))}
          </div>
          {aiLoading && <div className="text-xs text-slate-300">Loading suggestions...</div>}
          {!aiLoading && candidates.length===0 && !aiMsg && <div className="text-xs text-slate-300">No suggestions found</div>}
        </div>
        )}
        <div className="bg-slate-800 rounded p-4 space-y-2 md:col-span-2">
          <div className="font-medium">Polls</div>
          <div className="text-xs text-slate-300">Topic</div>
          <div className="flex gap-2">
            <button className={`px-3 py-2 rounded ${pollTopic==='time'?'bg-black text-white':'bg-slate-700'}`} onClick={()=>setPollTopic('time')}>Time</button>
            <button className={`px-3 py-2 rounded ${pollTopic==='turf'?'bg-black text-white':'bg-slate-700'}`} onClick={()=>setPollTopic('turf')}>Turf</button>
          </div>
          <div className="flex gap-2">
            <input className="flex-1 px-3 py-2 rounded bg-slate-700" value={pollOptions} onChange={e=>setPollOptions(e.target.value)} placeholder={pollTopic==='time'?'10AM,12PM':'Turf A,Turf B'} />
            {isCaptain && (
              <button className="px-3 py-2 rounded bg-black text-white" onClick={startPoll}>Start Poll</button>
            )}
            {isCaptain && (
              <button className="px-3 py-2 rounded bg-black text-white" onClick={closePoll}>Close Poll</button>
            )}
          </div>
          <div className="flex gap-2 flex-wrap">
            {currentPollOptions.map(opt => (
              <button key={opt} className="px-3 py-2 rounded bg-slate-700" onClick={()=>votePoll(opt)}>{opt}</button>
            ))}
            {currentPollOptions.length===0 && <div className="text-xs text-slate-300">No active poll</div>}
          </div>
          <div className="text-sm">
            {typeof decidedTime !== 'undefined' && <div>Time decided: {decidedTime}</div>}
            {typeof decidedTurf !== 'undefined' && <div>Turf decided: {decidedTurf}</div>}
          </div>
          {isCaptain && (
          <div className="mt-2">
            <button className="px-3 py-2 rounded bg-emerald-500 text-black" onClick={createBookingFromPoll}>Create Booking</button>
            {bookingMsg && <div className="text-xs text-red-400 mt-2">{bookingMsg}</div>}
          </div>
          )}
        </div>
      </div>
    </div>
  )
}