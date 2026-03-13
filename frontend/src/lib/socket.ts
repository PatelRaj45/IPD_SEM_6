import { io } from 'socket.io-client'

export const userSocket = io('http://localhost:5000/users', {
  autoConnect: false
})