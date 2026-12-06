import { io } from 'socket.io-client'
import { API_URL, TOKEN_KEY } from './api'

// The auth function runs on every connect attempt, including automatic reconnects
export const socket = io(API_URL, {
  autoConnect: false,
  auth: (cb) => cb({ token: localStorage.getItem(TOKEN_KEY) }),
})