import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { io } from 'socket.io-client'
import api from '../lib/axios'

type Msg = { id?: string; room_id: string; user_id: string; message: string; created_at?: string }
type RoomInfo = { captainId?: string; members?: string[] }

export default function RoomFoundation() {
  const { roomId: raw } = useParams()
  const roomKey = useMemo(() => raw ? `room_${raw}` : '', [raw])
  const [messages, setMessages] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [members, setMembers] = useState<string[]>([])
  const [disabled, setDisabled] = useState(false)
  const listRef = useRef<HTMLDivElement | null>(null)

  const currentUser = useMemo(() => {
    try { return JSON.parse(localStorage.getItem('currentUser')||'null') } catch { return null }
  }, [])
  const friends = useMemo(() => {
    try { return JSON.parse(localStorage.getItem('friends')||'[]') } catch { return [] }
  }, [])

  const emailOf = (id?: string) => {
    if (!id) return ''
    if (currentUser?.id === id) return currentUser?.email || ''
    const f = (friends||[]).find((x:any) => x.id === id)
    return f?.email || id
  }

  useEffect(() => {
    if (!roomKey) return
    try { localStorage.setItem('currentRoomId', roomKey) } catch {}
    api.get(`/chat/room/${roomKey}`).then(r => {
      const list: Msg[] = (r.data||[]).map((m:any)=>({ id: m.id, room_id: m.room_id, user_id: m.user_id, message: m.message, created_at: m.created_at }))
      setMessages(list)
    }).catch(()=>{})
    const base = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '')
    const s = io(`${base}/users`, { path: '/socket.io', transports: ['websocket'] })
    s.on('connect', () => { s.emit('join_room', { roomId: roomKey, userId: currentUser?.id, userEmail: currentUser?.email }) })
    s.on('receive_message', (data: any) => {
      setMessages(prev => [...prev, { id: data.id, room_id: data.room_id, user_id: data.user_id, message: data.message, created_at: data.timestamp }])
    })
    return () => { s.disconnect() }
  }, [roomKey])

  useEffect(() => {
    try {
      const rooms = JSON.parse(localStorage.getItem('rooms')||'{}')
      const r: RoomInfo = rooms[roomKey] || {}
      const list = Array.isArray(r.members) ? r.members : []
      setMembers(list)
      setDisabled(list.length === 0)
    } catch {
      setMembers([])
      setDisabled(true)
    }
  }, [roomKey])

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages])

  const send = () => {
    if (!text.trim() || disabled) return
    const base = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '')
    const s = io(`${base}/users`, { path: '/socket.io' })
    s.emit('send_message', { roomId: roomKey, userId: currentUser?.id, email: currentUser?.email, message: text })
    setMessages(prev => [...prev, { room_id: roomKey, user_id: currentUser?.id, message: text, created_at: new Date().toISOString() }])
    setText('')
    s.disconnect()
  }

  return (
    <div style={{ minHeight: '100vh', background: '#0f172a', color: 'white', padding: 24 }}>
      <div style={{ maxWidth: 900, margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr', gap: 16 }}>
        <div style={{ background: '#1f2937', borderRadius: 8, padding: 16 }}>
          <div style={{ fontWeight: 600 }}>Members</div>
          <div style={{ marginTop: 8, display: 'grid', gap: 6 }}>
            {members.map((m) => (
              <div key={m} style={{ background: '#374151', borderRadius: 6, padding: '8px 12px', fontSize: 12 }}>{emailOf(m)}</div>
            ))}
            {members.length===0 && <div style={{ fontSize: 12, color: '#cbd5e1' }}>No members in this room</div>}
          </div>
        </div>
        <div style={{ background: '#1f2937', borderRadius: 8, padding: 16 }}>
          <div style={{ fontWeight: 600 }}>Chat</div>
          <div ref={listRef} style={{ height: 260, overflow: 'auto', background: '#374151', borderRadius: 8, padding: 8, marginTop: 8 }}>
            {messages.map((m, idx) => (
              <div key={idx} style={{ fontSize: 12, marginBottom: 6 }}>
                <span style={{ color: '#cbd5e1' }}>{emailOf(m.user_id)}</span>: {m.message} <span style={{ color: '#9ca3af', marginLeft: 8 }}>{m.created_at ? new Date(m.created_at).toLocaleTimeString() : ''}</span>
              </div>
            ))}
            {messages.length===0 && <div style={{ fontSize: 12, color: '#cbd5e1' }}>No messages yet</div>}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <input value={text} onChange={e=>setText(e.target.value)} placeholder={disabled? 'Room not ready' : 'Type a message'} disabled={disabled} style={{ flex: 1, padding: '8px 12px', borderRadius: 6, background: '#374151', color: 'white', border: 'none' }} />
            <button onClick={send} disabled={disabled} style={{ padding: '8px 12px', borderRadius: 6, background: '#000', color: 'white' }}>Send</button>
          </div>
        </div>
      </div>
    </div>
  )
}