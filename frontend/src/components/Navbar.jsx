import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import './Navbar.css';

const NAV_ITEMS = [
  { to: '/feed', icon: '⬡', label: 'Feed' },
  { to: '/discover', icon: '◈', label: 'Discover' },
  { to: '/graph', icon: '⬢', label: 'Graph View' },
  { to: '/profile', icon: '◎', label: 'Profile' },
];

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  return (
    <>
      <nav className="sidebar">
        {/* Logo */}
        <div className="sidebar-logo">
          <div className="logo-icon">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
              <circle cx="14" cy="7" r="3" fill="var(--cyan)" />
              <circle cx="5" cy="21" r="3" fill="var(--cyan)" opacity="0.7" />
              <circle cx="23" cy="21" r="3" fill="var(--cyan)" opacity="0.7" />
              <line x1="14" y1="10" x2="5" y2="18" stroke="var(--cyan)" strokeWidth="1.5" opacity="0.5" />
              <line x1="14" y1="10" x2="23" y2="18" stroke="var(--cyan)" strokeWidth="1.5" opacity="0.5" />
              <line x1="8" y1="21" x2="20" y2="21" stroke="var(--cyan)" strokeWidth="1.5" opacity="0.3" />
            </svg>
          </div>
          <div className="logo-text">
            <span className="logo-name">GraphSocial</span>
            <span className="logo-sub mono">neo4j powered</span>
          </div>
        </div>

        {/* Nav links */}
        <ul className="nav-list">
          {NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-label">{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Bottom user area */}
        <div className="sidebar-footer">
          <NavLink to="/profile" className="user-area">
            <div className="avatar avatar-sm">
              <img src={user?.avatar} alt={user?.name} />
            </div>
            <div className="user-info">
              <span className="user-name">{user?.name}</span>
              <span className="user-email mono">{user?.email}</span>
            </div>
          </NavLink>
          <button className="logout-btn" onClick={handleLogout} title="Sign out">
            ⎋
          </button>
        </div>
      </nav>

      {/* Mobile bottom bar */}
      <nav className="bottom-bar">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
}
