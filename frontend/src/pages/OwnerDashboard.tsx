import { useEffect, useState } from 'react'
import api from '../lib/axios'

type Turf = {
  id: string
  name: string
  address: string
  price_per_hour: number
  description?: string
}

export default function OwnerDashboard() {
  const [tab, setTab] = useState<'add'|'list'|'availability'>('add')
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [pricePerHour, setPricePerHour] = useState('')
  const [description, setDescription] = useState('')
  const [venues, setVenues] = useState<Turf[]>([])
  const [message, setMessage] = useState('')
  const [selectedTurf, setSelectedTurf] = useState('')
  const currentUser = (() => {
    try { return JSON.parse(localStorage.getItem('currentUser')||'null') } catch { return null }
  })()

  const loadVenues = async () => {
    const { data } = await api.get('/turfs/my')
    setVenues(data)
  }

  useEffect(() => {
    if (tab === 'list' || tab === 'availability') loadVenues()
  }, [tab])

  const onAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')
    if (currentUser?.role !== 'owner') { setMessage('You must be logged in as an Owner to create a venue'); return }
    try {
      await api.post('/turfs', { name, address, pricePerHour: Number(pricePerHour), description })
      setName(''); setAddress(''); setPricePerHour(''); setDescription('')
      setMessage('Venue created')
    } catch (err: any) {
      setMessage(err?.response?.data?.error || 'Error')
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="flex gap-4 mb-6">
        <button className={`px-3 py-2 border rounded ${tab==='add'?'bg-white':''}`} onClick={()=>setTab('add')}>Add Venue</button>
        <button className={`px-3 py-2 border rounded ${tab==='list'?'bg-white':''}`} onClick={()=>setTab('list')}>My Venues</button>
        <button className={`px-3 py-2 border rounded ${tab==='availability'?'bg-white':''}`} onClick={()=>setTab('availability')}>Manage Availability</button>
      </div>

      {tab==='add' && (
        <form onSubmit={onAdd} className="max-w-lg bg-white shadow rounded p-6 space-y-3">
          {currentUser?.role !== 'owner' && (
            <div className="text-sm text-red-600">Insufficient permissions — switch to an Owner account to add venues.</div>
          )}
          {message && <div className="text-sm">{message}</div>}
          <input className="w-full border rounded px-3 py-2" placeholder="Name" value={name} onChange={e=>setName(e.target.value)} />
          <input className="w-full border rounded px-3 py-2" placeholder="Location" value={address} onChange={e=>setAddress(e.target.value)} />
          <input className="w-full border rounded px-3 py-2" placeholder="Price per hour" value={pricePerHour} onChange={e=>setPricePerHour(e.target.value)} />
          <textarea className="w-full border rounded px-3 py-2" placeholder="Description" value={description} onChange={e=>setDescription(e.target.value)} />
          <button disabled={currentUser?.role!=='owner'} className={`rounded px-4 py-2 ${currentUser?.role!=='owner'?'bg-gray-300 text-gray-600':'bg-black text-white'}`}>Create</button>
        </form>
      )}

      {tab==='list' && (
        <div className="grid gap-3">
          {venues.map(v => (
            <div key={v.id} className="bg-white shadow rounded p-4">
              <div className="font-medium">{v.name}</div>
              <div className="text-sm">{v.address}</div>
              <div className="text-sm">₹{v.price_per_hour}</div>
              {v.description && <div className="text-sm">{v.description}</div>}
            </div>
          ))}
        </div>
      )}

      {tab==='availability' && (
        <div className="max-w-lg bg-white shadow rounded p-6 space-y-3">
          {message && <div className="text-sm">{message}</div>}
          <div className="font-medium">Generate Slots</div>
          <div className="text-sm">Generate slots for the next 30 days based on your operating hours.</div>
          <select className="w-full border rounded px-3 py-2" value={selectedTurf} onChange={e=>setSelectedTurf(e.target.value)}>
            <option value="">Select a turf</option>
            {venues.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <button disabled={!selectedTurf} className={`rounded px-4 py-2 ${!selectedTurf?'bg-gray-300 text-gray-600':'bg-black text-white'}`} onClick={async()=>{
            setMessage('')
            try {
              const { data } = await api.post(`/turfs/${selectedTurf}/slots/generate`, {})
              setMessage(`Generated ${data.generated} slots`)
            } catch (err: any) {
              setMessage(err?.response?.data?.error || 'Error')
            }
          }}>Generate Slots</button>
        </div>
      )}
    </div>
  )
}