import React from "react";
import ReactDOM from "react-dom/client";
import axios from "axios";
import "@/index.css";
import App from "@/App";

// Always send cookies alongside requests (belt-and-suspenders)
axios.defaults.withCredentials = true;

// Primary auth: attach stored JWT as Authorization header on every request.
// This works reliably in all proxy/Kubernetes environments where cookies
// may be stripped or blocked.
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers = config.headers || {};
    config.headers["Authorization"] = `Bearer ${token}`;
  }
  return config;
});

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
