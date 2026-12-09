// Lets the REST API close a room that is currently live in the socket layer
let closer = () => {}

export const setRoomCloser = (fn) => {
  closer = fn
}

export const closeRoomLive = (code) => closer(code)