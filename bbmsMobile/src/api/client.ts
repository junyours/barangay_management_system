import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

// Use your actual API URL
const API_URL = "https://ivory-narwhal-758437.hostingersite.com/api/mobile";

const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",

    Accept: "application/json",
  },
  timeout: 30000,
});

// Request interceptor to add token
api.interceptors.request.use(
  async (config) => {
    const token = await AsyncStorage.getItem("access_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      await AsyncStorage.removeItem("access_token");
      await AsyncStorage.removeItem("user");
      await AsyncStorage.removeItem("user_roles");
      // You can emit an event here to navigate to login
    }

    // Log error for debugging
    console.error("API Error:", {
      url: error.config?.url,
      method: error.config?.method,
      status: error.response?.status,
      data: error.response?.data,
      message: error.message,
    });

    return Promise.reject(error);
  },
);

export default api;
