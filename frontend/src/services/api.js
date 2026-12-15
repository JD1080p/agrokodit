import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:3000/api"
});

api.interceptors.request.use(config => {
  const token = sessionStorage.getItem("agrokodit_token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  respuesta => respuesta,
  error => {
    const url = error.config?.url || "";
    if (error.response?.status === 401 && !url.includes("/auth/login")) {
      sessionStorage.removeItem("agrokodit_token");
      window.location.reload();
    }
    return Promise.reject(error);
  }
);

export default api;