import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../lib/axios'

export default function LockerLanding() {
  const nav = useNavigate()
  const [bookings, setBookings] = useState<any[]>([])
  useEffect(() => {
    api.get('/bookings').then(r=>setBookings(r.data || [])).catch(()=>setBookings([]))
  }, [])
  return (
    <div className="min-h-screen bg-slate-900 text-white p-6">
      <div className="max-w-2xl mx-auto">
        <div className="text-2xl font-semibold">Locker Room</div>
        <div className="text-slate-300 text-sm">Select a booking to enter</div>
        <div className="mt-4 space-y-2">
          {bookings.map(b => (
            <button key={b.id} onClick={()=>nav(`/locker-room/${b.id}`)} className="w-full text-left px-3 py-2 rounded bg-slate-700 hover:bg-slate-600">
              <div className="font-semibold">{b.turf_name}</div>
              <div className="text-xs text-slate-300">{new Date(b.start_time).toLocaleString()}</div>
            </button>
          ))}
          {bookings.length===0 && (
            <div className="text-sm text-slate-400">No bookings found. Create one from Dashboard.</div>
          )}
        </div>
      </div>
    </div>
  )
}