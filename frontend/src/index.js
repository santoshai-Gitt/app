import React from "react";
import ReactDOM from "react-dom/client";
import axios from "axios";
import "@/index.css";
import App from "@/App";

// Ensure cookies are always sent with every axios request
axios.defaults.withCredentials = true;

// Global 401 interceptor — if any non-auth request gets Unauthorized,
// do a full page reload to /login so React state is cleared cleanly.
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const url = error.config?.url || '';
      // Let auth endpoints handle their own 401s (login form errors, initial session check)
      if (!url.includes('/auth/login') && !url.includes('/auth/me')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
