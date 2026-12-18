import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const api = axios.create({ baseURL: API_URL });
const saved = JSON.parse(localStorage.getItem('findit_auth') || 'null');
if (saved?.token) api.defaults.headers.common.Authorization = `Bearer ${saved.token}`;
export default api;
