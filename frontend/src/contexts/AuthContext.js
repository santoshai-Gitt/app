import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import axios from 'axios';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const TOKEN_KEY = 'access_token';
const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(undefined);
  const userRef = useRef(undefined);

  useEffect(() => { userRef.current = user; }, [user]);

  useEffect(() => {
    // Restore session from localStorage on page load
    const stored = localStorage.getItem(TOKEN_KEY);
    if (!stored) {
      setUser(null);
      return;
    }
    // Validate stored token with the server
    axios.get(`${API}/auth/me`)
      .then(({ data }) => setUser(data))
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setUser(null);
      });

    // 401 response interceptor — only fires when user IS confirmed logged in.
    // Clears stored token and resets React state so ProtectedRoute redirects cleanly.
    const respInterceptor = axios.interceptors.response.use(
      (res) => res,
      (err) => {
        if (err.response?.status === 401) {
          const url = err.config?.url || '';
          const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/me');
          if (!isAuthEndpoint && userRef.current) {
            localStorage.removeItem(TOKEN_KEY);
            setUser(null);
          }
        }
        return Promise.reject(err);
      }
    );

    return () => axios.interceptors.response.eject(respInterceptor);
  }, []);

  const login = async (email, password) => {
    const { data } = await axios.post(`${API}/auth/login`, { email, password });
    if (data.token) {
      localStorage.setItem(TOKEN_KEY, data.token);
    }
    setUser(data);
    return data;
  };

  const logout = async () => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    try { await axios.post(`${API}/auth/logout`); } catch { /* ignore */ }
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
