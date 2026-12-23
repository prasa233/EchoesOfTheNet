import { useState, useEffect } from "react";
import axios from "axios";
import "./App.css";
import Home from "./pages/Home";
import { API_BASE_URL } from "./config";

const API = `${API_BASE_URL}/auth`;

function App() {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [token, setToken] = useState(
    () => localStorage.getItem("access_token")
  );

  const [user, setUser] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Format FastAPI errors safely
  const getErrorMessage = (error) => {
    const detail = error.response?.data?.detail;

    if (Array.isArray(detail)) {
      return detail.map((item) => item.msg).join(", ");
    }

    if (typeof detail === "string") {
      return detail;
    }

    return "Something went wrong. Please try again.";
  };

  // Logout
  const logout = () => {
    localStorage.removeItem("access_token");
    setToken(null);
    setUser(null);
    setMessage("Logged out successfully");
    setPassword("");
  };

  // Register
  const register = async (e) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      await axios.post(`${API}/register`, {
        username,
        email,
        password,
      });

      setMessage("Registration successful! Please login.");
      setMode("login");
      setPassword("");
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  // Login
  const login = async (e) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      // JSON request: email and password
      const response = await axios.post(`${API}/login`, {
        email,
        password,
      });


      const accessToken = response.data.access_token;
      const payload = JSON.parse(atob(accessToken.split(".")[1]));
      console.log("Logged-in User ID:", payload.sub);
      console.log("Login Email:", email);

      if (!accessToken) {
        throw new Error("Access token not received from backend.");
      }

      localStorage.setItem("access_token", accessToken);
      setToken(accessToken);
      setMessage("Login successful!");
    } catch (error) {
      setMessage(
        error.response
          ? getErrorMessage(error)
          : error.message || "Login failed."
      );
    } finally {
      setLoading(false);
    }
  };

  // Load profile when token exists
  useEffect(() => {
    const loadProfile = async () => {
      if (!token) return;

      setLoading(true);

      try {
        const response = await axios.get(`${API}/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        setUser(response.data);
      } catch (error) {
        localStorage.removeItem("access_token");
        setToken(null);
        setUser(null);
        setMessage("Session expired. Please login again.");
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [token]);

  // Loading screen
  if (token && loading && !user) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <h2>Loading Echoes Of The Net...</h2>
        </div>
      </main>
    );
  }

  // Dashboard
  if (token && user) {
    return <Home user={user} onLogout={logout} />;
  }

  // Login and Register
  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>
          ECHOES <span>OF THE NET</span>
        </h1>

        <p>One World. Infinite Stories.</p>

        <div className="tabs">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setMessage("");
            }}
          >
            Login
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("register");
              setMessage("");
            }}
          >
            Register
          </button>
        </div>

        <form onSubmit={mode === "login" ? login : register}>
          {mode === "register" && (
            <input
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={3}
              required
            />
          )}

          <input
            type="email"
            placeholder="Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <div className="password-field">
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              maxLength={128}
              required
            />

            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          <button
            className="submit-btn"
            type="submit"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : mode === "login"
              ? "Login"
              : "Create Account"}
          </button>
        </form>

        {message && (
          <p className="error-message">
            {message}
          </p>
        )}
      </div>
    </main>
  );
}

export default App;
