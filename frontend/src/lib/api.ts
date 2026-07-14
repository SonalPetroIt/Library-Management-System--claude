import axios from 'axios';

const API_URL = (import.meta.env.VITE_API_URL as string) ?? 'http://localhost:4000/api';

export const api = axios.create({ baseURL: API_URL, withCredentials: true });

let accessToken: string | null = null;
export const setAccessToken = (t: string | null) => { accessToken = t; };
export const getAccessToken = () => accessToken;

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// Silent refresh on 401 (JWT 15-min access TTL — A8).
let refreshing: Promise<string | null> | null = null;
api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry && !original.url?.includes('/auth/')) {
      original._retry = true;
      if (!refreshing) {
        refreshing = api
          .post('/auth/refresh')
          .then((res) => { setAccessToken(res.data.accessToken); return res.data.accessToken as string; })
          .catch(() => { setAccessToken(null); return null; })
          .finally(() => { refreshing = null; });
      }
      const token = await refreshing;
      if (token) {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      }
    }
    return Promise.reject(error);
  },
);

export function apiError(e: unknown): string {
  if (axios.isAxiosError(e)) {
    const data = e.response?.data as { error?: { message?: string; details?: { issues?: { path: string; message: string }[]; failed?: string[] } } };
    const err = data?.error;
    if (err?.details?.issues?.length) return err.details.issues.map((i) => `${i.path}: ${i.message}`).join('; ');
    if (err?.details?.failed?.length) return err.details.failed.join('; ');
    return err?.message ?? e.message;
  }
  return (e as Error)?.message ?? 'Unexpected error';
}
