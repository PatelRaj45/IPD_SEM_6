import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Register from './pages/Register'
import OwnerDashboard from './pages/OwnerDashboard'
import Dashboard from './pages/Dashboard'
import AdminDashboard from './pages/AdminDashboard'
import LockerLanding from './pages/LockerLanding'
import FriendsLobby from './pages/FriendsLobby'
import RoomLanding from './pages/RoomLanding'
import LockerRoom from './pages/LockerRoom'

function App() {
  useEffect(() => {}, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/owner-dashboard" element={<OwnerDashboard />} />
        <Route path="/admin-dashboard" element={<AdminDashboard />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/friends" element={<FriendsLobby />} />
        <Route path="/room/:roomId" element={<RoomLanding />} />
        <Route path="/locker-room" element={<Navigate to="/friends" replace />} />
        <Route path="/locker-room/:bookingId" element={<LockerRoom />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App