import axios from 'axios';

const employeeApi = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || '/api/v1',
  headers: { 'Content-Type': 'application/json' },
});

employeeApi.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const url = config.url || '';
    const isPublic = url.includes('/employee/auth/login');
    if (!isPublic) {
      const token = localStorage.getItem('employee_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
  }
  return config;
});

employeeApi.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (!path.includes('/employee/login')) {
        localStorage.removeItem('employee_token');
        localStorage.removeItem('employee_user');
        window.location.href = '/employee/login';
      }
    }
    return Promise.reject(error);
  }
);

export default employeeApi;

export const empGet = async <T>(url: string, params?: Record<string, unknown>) => {
  const { data } = await employeeApi.get<{ success: boolean; data: T; message?: string }>(url, { params });
  return data.data;
};

export const empPost = async <T>(url: string, body?: unknown, config?: object) => {
  const { data } = await employeeApi.post<{ success: boolean; data: T; message?: string }>(url, body, config);
  return data.data;
};

export const empPut = async <T>(url: string, body?: unknown) => {
  const { data } = await employeeApi.put<{ success: boolean; data: T; message?: string }>(url, body);
  return data.data;
};

export const empDelete = async <T>(url: string) => {
  const { data } = await employeeApi.delete<{ success: boolean; data: T; message?: string }>(url);
  return data.data;
};
