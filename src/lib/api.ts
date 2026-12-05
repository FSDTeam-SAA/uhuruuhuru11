import axios from "axios";
import { getApiUrl } from "@/lib/api-url";

export const api = axios.create({
  timeout: 10_000,
  maxRedirects: 0,
  withCredentials: true,
});

api.interceptors.request.use(
  (config) => {
    const baseURL = getApiUrl();
    const target = new URL(config.url ?? "", `${baseURL}/`);
    const allowed = new URL(baseURL);
    if (
      target.origin !== allowed.origin ||
      target.username ||
      target.password
    ) {
      throw new Error("API requests must use the configured backend origin");
    }
    if (config.url !== "/sample" || config.method !== "get") throw new Error("Unsupported backend request");
    config.baseURL = "/api";
    config.headers.delete("Authorization");
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);
