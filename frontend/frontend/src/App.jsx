
import { useState, useEffect } from "react";
import axios from "axios";
import "./App.css";
import Home from "./pages/Home";
import { API_BASE_URL } from "./config";
import { trackWebsitePageView } from "./services/api";

const API = `${API_BASE_URL}/auth`;

function App() {
  // ========================================
  // INITIAL URL PARAMETERS
  // ========================================

  const query = new URLSearchParams(window.location.search);

  const initialMode =
    query.get("mode") === "reset-password"
      ? "reset-password"
      : "login";

  // ========================================
  // STATES
  // ========================================

  const [mode, setMode] = useState(initialMode);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [resetPassword, setResetPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [resetToken, setResetToken] = useState(
    query.get("token") || ""
  );

  const [showPassword, setShowPassword] = useState(false);

  const [token, setToken] = useState(
    () => localStorage.getItem("access_token")
  );

  const [user, setUser] = useState(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let visitorId = localStorage.getItem("eon_analytics_visitor_id");
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      localStorage.setItem("eon_analytics_visitor_id", visitorId);
    }
    trackWebsitePageView({
      visitor_id: visitorId,
      page_name: "app",
      page_path: window.location.pathname,
      is_authenticated: Boolean(token)
    }).catch((error) => {
      console.warn("Website analytics tracking failed:", error.message);
    });
  }, []);

  // ========================================
  // ERROR HANDLING
  // ========================================

  const getErrorMessage = (error) => {
    const detail = error.response?.data?.detail;

    if (Array.isArray(detail)) {
      return detail.map((item) => item.msg).join(", ");
    }

    if (typeof detail === "string") {
      return detail;
    }

    return (
      error.message ||
      "Something went wrong. Please try again."
    );
  };

  // ========================================
  // CLEAR URL QUERY PARAMETERS
  // ========================================

  useEffect(() => {
    if (initialMode === "reset-password") {
      window.history.replaceState(
        {},
        "",
        window.location.pathname
      );
    }
  }, []);

  // ========================================
  // CHANGE AUTH MODE
  // ========================================

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setMessage("");
    setMessageType("error");

    if (nextMode !== "reset-password") {
      setResetToken("");
      setResetPassword("");
      setConfirmPassword("");
    }

    window.history.replaceState(
      {},
      "",
      window.location.pathname
    );
  };

  // ========================================
  // REGISTER
  // ========================================

  const register = async (e) => {
    e.preventDefault();

    setMessage("");
    setLoading(true);

    try {
      await axios.post(`${API}/register`, {
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
      });

      setMessage("Registration successful! Please login.");
      setMessageType("success");

      setMode("login");
      setPassword("");

    } catch (error) {
      setMessage(getErrorMessage(error));
      setMessageType("error");

    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // LOGIN
  // ========================================

  const login = async (e) => {
    e.preventDefault();

    setMessage("");
    setLoading(true);

    try {
      const response = await axios.post(`${API}/login`, {
        email: email.trim().toLowerCase(),
        password,
      });

      const accessToken = response.data.access_token;

      if (!accessToken) {
        throw new Error("Access token not received.");
      }

      localStorage.setItem("access_token", accessToken);

      setToken(accessToken);
      setMessage("");
      setPassword("");

    } catch (error) {
      setMessage(getErrorMessage(error));
      setMessageType("error");

    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // FORGOT PASSWORD
  // ========================================

const forgotPassword = async (e) => {
  e.preventDefault();

  if (!email.trim()) {
    setMessage("Please enter your registered email.");
    setMessageType("error");
    return;
  }

  setLoading(true);
  setMessage("");

  try {
    const response = await axios.post(
      `${API}/forgot-password`,
      {
        email: email.trim().toLowerCase(),
      },
      {
        headers: {
          "Content-Type": "application/json",
        },
      }
    );

    const receivedToken = response.data.reset_token;

    if (receivedToken) {
      // Development mode: use the returned reset token.
      setResetToken(receivedToken);
      setResetPassword("");
      setConfirmPassword("");

      setMessage(
        "Reset token generated successfully. Create your new password."
      );
      setMessageType("success");

      setMode("reset-password");
    } else {
      setMessage(
        response.data.message ||
        "If the email exists, password reset instructions will be sent."
      );
      setMessageType("success");
    }

  } catch (error) {
    console.error(
      "Forgot Password Error:",
      error.response?.data || error.message
    );

    setMessage(getErrorMessage(error));
    setMessageType("error");

  } finally {
    setLoading(false);
  }
};

const handleResetPassword = async (e) => {
  e.preventDefault();

  if (!resetToken.trim()) {
    setMessage("Reset token is missing. Please request a new password reset.");
    setMessageType("error");
    return;
  }

  if (resetPassword.length < 8) {
    setMessage("Password must contain at least 8 characters.");
    setMessageType("error");
    return;
  }

  if (resetPassword !== confirmPassword) {
    setMessage("Passwords do not match.");
    setMessageType("error");
    return;
  }

  setLoading(true);
  setMessage("");

  try {
    const response = await axios.post(
      `${API}/reset-password`,
      {
        token: resetToken,
        new_password: resetPassword,
      },
      {
        headers: {
          "Content-Type": "application/json",
        },
      }
    );

    setMessage(
      response.data.message || "Password reset successfully. Please login."
    );
    setMessageType("success");

    setResetPassword("");
    setConfirmPassword("");
    setResetToken("");

    setTimeout(() => {
      setMode("login");
      setMessage("");
    }, 1500);
  } catch (error) {
    console.error(
      "Reset Password Error:",
      error.response?.data || error.message
    );

    setMessage(getErrorMessage(error));
    setMessageType("error");
  } finally {
    setLoading(false);
  }
};


  
   
   
  

    
   

     


  // ========================================
  // LOAD USER PROFILE
  // ========================================

  useEffect(() => {
    const loadProfile = async () => {
      if (!token) {
        setUser(null);
        return;
      }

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
        setMessageType("error");

      } finally {
        setLoading(false);
      }
    };

    loadProfile();

  }, [token]);

  // ========================================
  // LOGOUT
  // ========================================

  const logout = () => {
    localStorage.removeItem("access_token");

    setToken(null);
    setUser(null);
    setPassword("");
    setMessage("");
    setMode("login");

    window.history.replaceState(
      {},
      "",
      window.location.pathname
    );
  };

  // ========================================
  // LOADING SCREEN
  // ========================================

  if (token && loading && !user) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <h2>Loading Echoes Of The Net...</h2>
        </div>
      </main>
    );
  }

  // ========================================
  // USER DASHBOARD
  // ========================================

  if (token && user) {
    return (
      <Home
        user={user}
        onLogout={logout}
      />
    );
  }

  // ========================================
  // AUTHENTICATION UI
  // ========================================

  return (
    <main className="auth-page">

      <div className="auth-card">

        <h1>
          ECHOES <span>OF THE NET</span>
        </h1>

        <p>One World. Infinite Stories.</p>

        {/* LOGIN AND REGISTER */}

        {mode === "login" || mode === "register" ? (
          <>

            <div className="tabs">

              <button
                type="button"
                onClick={() => changeMode("login")}
              >
                Login
              </button>

              <button
                type="button"
                onClick={() => changeMode("register")}
              >
                Register
              </button>

            </div>

            <form
              onSubmit={mode === "login" ? login : register}
            >

              {mode === "register" && (
                <input
                  type="text"
                  placeholder="Username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  minLength={3}
                  maxLength={100}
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
                  minLength={mode === "register" ? 6 : 1}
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

              {mode === "login" && (
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => changeMode("forgot-password")}
                >
                  Forgot Password?
                </button>
              )}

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

          </>

        ) : mode === "forgot-password" ? (

          // FORGOT PASSWORD

          <>

            <h2>Forgot Password?</h2>

           <p>
  Enter your registered email address
  to reset your password securely.
</p>

            <form onSubmit={forgotPassword}>

              <input
                type="email"
                placeholder="Registered Email Address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <button
                className="submit-btn"
                type="submit"
                disabled={loading}
              >
                {loading ? "Sending..." : "Send Reset Link"}
              </button>

            </form>

            <button
              type="button"
              className="text-btn"
              onClick={() => changeMode("login")}
            >
              Back to Login
            </button>

          </>

        ) : (

          // RESET PASSWORD

          <>

            <h2>Reset Password</h2>

            <p>
              Enter your new password below.
            </p>

            {!resetToken ? (

              <p className="error-message">
                Reset token is missing.
                Please request a new reset link.
              </p>

            ) : (

             <form onSubmit={handleResetPassword}>

                <input
                  type="password"
                  placeholder="New Password"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  minLength={8}
                  maxLength={128}
                  required
                />

                <input
                  type="password"
                  placeholder="Confirm New Password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={8}
                  maxLength={128}
                  required
                />

                <button
                  className="submit-btn"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? "Updating..." : "Reset Password"}
                </button>

              </form>

            )}

          </>

        )}

        {/* SUCCESS AND ERROR MESSAGE */}

        {message && (
          <p
            className={
              messageType === "success"
                ? "success-message"
                : "error-message"
            }
            role="status"
          >
            {message}
          </p>
        )}

      </div>

    </main>
  );
}

export default App;
