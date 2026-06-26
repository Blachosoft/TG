import axios from 'axios'

const baseURL =
  (typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL) ||
  '/api/v1'

const api = axios.create({
  baseURL,
  timeout: 120000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Interceptor para requests
api.interceptors.request.use(
  (config) => {
    // Aquí se pueden agregar headers adicionales como tokens de autenticación
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Interceptor para responses
api.interceptors.response.use(
  (response) => {
    return response.data
  },
  (error) => {
    // Manejo de errores global
    const message = error.response?.data?.message || 'Error en la petición'
    console.error('API Error:', message)
    return Promise.reject(error)
  }
)

export default api
