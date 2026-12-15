
import { useState } from "react";
import axios from "axios";
import "./App.css";

const API = "http://127.0.0.1:8000/api/auth";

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

  const logout = () => {
    localStorage.removeItem("access_token");
    setToken(null);
    setUser(null);
    setMessage("Logged out successfully");
  };

  const register = async (e) => {
    e.preventDefault();
    setMessage("");

    try {
      await axios.post(`${API}/register`, {
        username,
        email,
        password
      });

      setMessage("Registration successful! Please login.");
      setMode("login");
    } catch (error) {
      setMessage(
        error.response?.data?.detail || "Registration failed"
      );
    }
  };

  const login = async (e) => {
    e.preventDefault();
    setMessage("");

    try {
      const form = new URLSearchParams();
      form.append("username", email);
      form.append("password", password);

      const response = await axios.post(
        `${API}/login`,
        form,
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded"
          }
        }
      );

      const accessToken = response.data.access_token;

      localStorage.setItem("access_token", accessToken);
      setToken(accessToken);
      await getProfile(accessToken);

    } catch (error) {
      setMessage(
        error.response?.data?.detail || "Login failed"
      );
    }
  };

  const getProfile = async (accessToken = token) => {
    try {
      const response = await axios.get(`${API}/me`, {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      });

      setUser(response.data);
      setMessage("Welcome to Echoes Of The Net!");
    } catch {
      logout();
      setMessage("Session expired. Please login again.");
    }
  };

  // Load profile when a token exists
  // The initial token is loaded from localStorage.
  if (token && !user) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <h2>Checking session...</h2>
          <button onClick={() => getProfile(token)}>
            Load Profile
          </button>
          <button onClick={logout}>Logout</button>
          <p>{message}</p>
        </div>
      </main>
    );
  }

  if (token && user) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <h1>Welcome!</h1>
          <h2>{user.username}</h2>
          <p>{user.email}</p>
          <button onClick={logout}>Logout</button>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>ECHOES <span>OF THE NET</span></h1>
        <p>One World. Infinite Stories.</p>

        <div className="tabs">
          <button onClick={() => setMode("login")}>
            Login
          </button>
          <button onClick={() => setMode("register")}>
            Register
          </button>
        </div>

        <form onSubmit={mode === "login" ? login : register}>
          {mode === "register" && (
            <input
              placeholder="Username"
              value={username}
              onChange={e => setUsername(e.target.value)}
              minLength={3}
              required
            />
          )}

          <input
            type="email"
            placeholder="Email Address"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />

          <div className="password-field">
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Password (minimum 8 characters)"
              value={password}
              onChange={e => setPassword(e.target.value)}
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

          <button className="submit-btn" type="submit">
            {mode === "login" ? "Login" : "Create Account"}
          </button>
        </form>

        <p>{message}</p>
      </div>
    </main>
  );
}

export default App;
