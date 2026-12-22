
import "./Navbar.css";
import { useState } from "react";

import {
  Home,
  Film,
  Tv,
  Clapperboard,
  Bookmark,
  Bell,
  Search,
  User,
  LogOut,
  Menu,
  X,
  Images,
  ShieldCheck
} from "lucide-react";

function Navbar({
  user,
  onLogout,
  onNavigate,
  activePage = "Home",
  unreadNotificationCount = 0,
  languages = [],
  globalLanguage = "",
  onLanguageChange
}) {
  const [menuOpen, setMenuOpen] = useState(false);

    const navItems = [
    { name: "Home", icon: Home },
    { name: "Movies", icon: Film },
    { name: "Web Series", icon: Tv },
    { name: "My List", icon: Bookmark },
    { name: "Notifications", icon: Bell },
    { name: "Reels", icon: Clapperboard },
    { name: "Short Videos", icon: Clapperboard },
    { name: "Slideshow", icon: Images },

    ...(user?.role === "admin"
      ? [{ name: "Admin Dashboard", icon: ShieldCheck }]
      : [])
  ];
  return (
    <nav className="ott-navbar">
      <div className="nav-brand">
        <h2>
          ECHOES <span>OF THE NET</span>
        </h2>
      </div>

      <button
        className="mobile-menu-btn"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-label="Toggle navigation"
      >
        {menuOpen ? <X /> : <Menu />}
      </button>

      <div className={`nav-links ${menuOpen ? "open" : ""}`}>
        {navItems.map((item) => {
          const Icon = item.icon;

          return (
            <button
              key={item.name}
              className={`nav-link ${
                activePage === item.name ? "active" : ""
              }`}
              onClick={() => {
                onNavigate?.(item.name);
                setMenuOpen(false);
              }}
            >
              <Icon size={17} />
<span>{item.name}</span>

{item.name === "Notifications" &&
  unreadNotificationCount > 0 && (
    <span className="nav-notification-badge">
      {unreadNotificationCount > 99
        ? "99+"
        : unreadNotificationCount}
    </span>
)}
            </button>
          );
        })}
      </div>

      <div className="nav-actions">
        <div className="nav-language">
  <select
    value={globalLanguage}
    onChange={(e) => onLanguageChange?.(e.target.value)}
    aria-label="Select preferred language"
  >
    <option value="">All Languages</option>

    {languages.map((language) => (
      <option key={language.id} value={language.id}>
        {language.name}
      </option>
    ))}
  </select>
</div>
        <button
          className="nav-icon-btn"
          aria-label="Search"
          onClick={() => onNavigate?.("Search")}
        >
          <Search size={20} />
        </button>

        <div className="nav-user">
          <User size={18} />
          <span>{user?.username || "Viewer"}</span>
        </div>

        <button
  type="button"
  className="logout-btn"
  onClick={() => {
    setMenuOpen(false);
    onLogout?.();
  }}
  aria-label="Logout"
>
  <LogOut size={17} />
  <span>Logout</span>
</button>
      </div>
    </nav>
  );
}

export default Navbar;
