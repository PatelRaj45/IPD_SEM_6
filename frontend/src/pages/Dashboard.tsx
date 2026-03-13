import { useEffect, useState } from 'react'
import api from '../lib/axios'
import { useNavigate } from 'react-router-dom'

type Turf = { id: string; name: string; address: string; price_per_hour: number }
type Booking = { id: string; turf_name: string; amount: number; created_at: string; status: string }

export default function Dashboard() {
  const [tab, setTab] = useState<'book'|'mine'|'notifications'>('book')
  const [turfs, setTurfs] = useState<Turf[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [notifications, setNotifications] = useState<any[]>([])
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [selectedTurf, setSelectedTurf] = useState<string>('')
  const [msg, setMsg] = useState('')
  const nav = useNavigate()
  const [selectedDate, setSelectedDate] = useState('')
  const [slots, setSlots] = useState<Array<{id:string; start_time:string; end_time:string; is_booked:boolean}>>([])

  const [error, setError] = useState<string>('')
  useEffect(() => {
    api.get('/turfs')
      .then(res => setTurfs(res.data))
      .catch(err => { console.error('API ERROR:', err); setError(err?.message || 'Failed to load turfs') })
    if (tab === 'mine') api.get('/bookings').then(r=>setBookings(r.data)).catch(()=>{})
    if (tab === 'notifications') api.get('/notifications').then(r=>setNotifications(r.data)).catch(()=>{})
  }, [tab])

  useEffect(() => {
    if (!selectedTurf || !selectedDate) { setSlots([]); return }
    api.get(`/turfs/${selectedTurf}/slots`, { params: { date: selectedDate } })
      .then(r => setSlots(r.data))
      .catch(() => setSlots([]))
  }, [selectedTurf, selectedDate])

  const onBook = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg('')
    setError('')
    try {
      const { data } = await api.post('/bookings', {
        turfId: selectedTurf,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString()
      })
      setMsg('Booking created')
      try {
        const currentRoomId = localStorage.getItem('currentRoomId')
        if (currentRoomId) {
          const bindings = (()=>{ try { return JSON.parse(localStorage.getItem('room_bindings')||'{}') } catch { return {} } })()
          bindings[currentRoomId] = data.id
          localStorage.setItem('room_bindings', JSON.stringify(bindings))
        }
      } catch {}
      nav(`/locker-room/${data.id}`)
    } catch (err: any) {
      console.error('BOOKING ERROR:', err)
      const msg = err?.response?.data?.error || err?.response?.data?.message || 'Booking failed'
      setError(msg)
    }
  }

  const onPay = async (b: Booking) => {
    await api.post('/payments/order', { bookingId: b.id, amount: b.amount })
  }

  const onFinalize = async (b: Booking) => {
    try {
      await api.post(`/bookings/finalize/${b.id}`)
      setBookings(prev => prev.map(x => x.id === b.id ? { ...x, status: 'confirmed' } : x))
      setMsg('✅ Booking Confirmed')
    } catch (e) {}
  }

  const handleAcceptInvite = async (n: any) => {
    try {
      const raw = String(n.message || '')
      const match = raw.match(/[0-9a-fA-F-]{8,}/)
      const bookingId = match ? match[0] : ''
      if (!bookingId) { setMsg('Invalid invite'); return }
      await api.post('/bookings/join', { code: bookingId })
      setMsg('Joined Team!')
      nav(`/locker-room/${bookingId}`)
    } catch (err: any) {
      console.error('ACCEPT ERROR:', err)
      const emsg = err?.response?.data?.error || err?.response?.data?.message || 'Failed to join team'
      setMsg(emsg)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="flex gap-4 mb-6">
        <button className={`px-3 py-2 border rounded ${tab==='book'?'bg-white':''}`} onClick={()=>setTab('book')}>Book Turf</button>
        <button className={`px-3 py-2 border rounded ${tab==='mine'?'bg-white':''}`} onClick={()=>setTab('mine')}>My Bookings</button>
        <button className={`px-3 py-2 border rounded ${tab==='notifications'?'bg-white':''}`} onClick={()=>setTab('notifications')}>Notifications</button>
      </div>

      {tab==='book' && (
        <div className="grid md:grid-cols-3 gap-4">
          <div className="bg-white shadow rounded p-4 space-y-3">
            <div className="font-medium">Select Turf</div>
            {error && <div className="text-red-600 text-sm">{error}</div>}
            <select className="w-full border rounded px-3 py-2 bg-white text-gray-900" value={selectedTurf} onChange={e=>setSelectedTurf(e.target.value)}>
              <option value="">Choose a turf</option>
              {turfs.map(t => (
                <option key={t.id} value={t.id}>{t.name} — ₹{t.price_per_hour}</option>
              ))}
            </select>
            <div className="text-xs text-gray-600">{selectedTurf ? turfs.find(t=>t.id===selectedTurf)?.address : ''}</div>
          </div>
          <form onSubmit={onBook} className="bg-white shadow rounded p-4 space-y-3">
            {msg && <div className="text-sm">{msg}</div>}
            <input type="date" className="w-full border rounded px-3 py-2 bg-white text-gray-900" value={selectedDate} onChange={e=>setSelectedDate(e.target.value)} />
            <div className="grid grid-cols-3 gap-2">
              {slots.map(s => {
                const label = new Date(s.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                const selected = startTime && new Date(s.start_time).toISOString() === new Date(startTime).toISOString()
                return (
                  <button type="button" key={s.id} disabled={s.is_booked} onClick={()=>{ setStartTime(s.start_time); setEndTime(s.end_time) }} className={`px-2 py-2 rounded border ${s.is_booked?'bg-gray-200 text-gray-500':'bg-green-100 text-green-800'} ${selected?'ring-2 ring-black':''}`}>
                    {label}
                  </button>
                )
              })}
            </div>
            <button disabled={!selectedTurf || !startTime || !endTime} className={`rounded px-4 py-2 ${!selectedTurf||!startTime||!endTime?'bg-gray-300 text-gray-600':'bg-black text-white'}`}>Book Now</button>
          </form>
          <form className="bg-white shadow rounded p-4 space-y-3" onSubmit={async (e)=>{e.preventDefault(); const code = (e.target as any).code.value; const { data } = await api.post('/bookings/join', { code }); nav(`/locker-room/${data.bookingId}`)}}>
            <div className="font-medium">Join Team</div>
            <input name="code" className="w-full border rounded px-3 py-2 bg-white text-gray-900" placeholder="Enter Team Code" />
            <button className="bg-black text-white rounded px-4 py-2">Join</button>
          </form>
        </div>
      )}

      {tab==='mine' && (
        <div className="grid gap-3">
          {bookings.map(b => (
            <div key={b.id} className="bg-white shadow rounded p-4 flex items-center justify-between">
              <div>
                <div className="font-medium">{b.turf_name}</div>
                <div className="text-sm">₹{b.amount}</div>
              </div>
              <div className="flex gap-2">
                <button className="border px-3 py-2 rounded" onClick={()=>nav(`/locker-room/${b.id}`)}>Locker Room</button>
                {b.status === 'pending' && (
                  <>
                <button className="bg-black text-white px-3 py-2 rounded" onClick={()=>onPay(b)}>Pay Advance</button>
                <button className="border px-3 py-2 rounded" onClick={()=>onFinalize(b)}>Finalize Booking</button>
              </>
            )}
          </div>
        </div>
      ))}
        </div>
      )}

      {tab==='notifications' && (
        <div className="grid gap-3">
          {notifications.map((n:any) => (
            <div key={n.id} className="bg-white shadow rounded p-4 flex items-center justify-between">
              <div>
                <div className="font-medium">{n.title}</div>
                <div className="text-sm text-gray-600">{n.message}</div>
              </div>
              <div className="flex gap-2">
                <button className="bg-black text-white px-3 py-2 rounded" onClick={()=>handleAcceptInvite(n)}>Accept</button>
              </div>
            </div>
          ))}
          {notifications.length===0 && <div className="text-sm text-gray-600">No notifications</div>}
        </div>
      )}
    </div>
  )
}