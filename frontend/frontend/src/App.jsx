
import { useEffect, useState } from "react";
import axios from "axios";
import "./App.css";

function App() {
  const [status, setStatus] = useState("Connecting...");
  
  useEffect(() => {
    axios.get("http://127.0.0.1:8000/api/health")
      .then((response) => {
        setStatus(response.data.status);
      })
      .catch(() => {
        setStatus("Backend Connection Failed");
      });
  }, []);

  return (
    <div className="app">
      <nav className="navbar">
        <h2>ECHOES <span>OF THE NET</span></h2>
        <div>
          <a href="/">Home</a>
          <a href="#movies">Movies</a>
          <a href="#series">Web Series</a>
          <a href="#reels">Reels</a>
        </div>
        <button>Login</button>
      </nav>

      <main className="hero">
        <p className="tagline">ONE WORLD. INFINITE STORIES.</p>
        <h1>Entertainment<br />
          Without <span>Boundaries.</span>
        </h1>
        <p>
          Discover movies, web series, reels and
          short videos from every corner of the world.
        </p>
        <button className="explore">
          Explore Entertainment
        </button>

        <p className="status">
          API Status: {status}
        </p>
      </main>
    </div>
  );
}

export default App;