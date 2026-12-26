import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

import '../cssComponents/NavBar.css';
import logo from '../assets/1-removebg-preview.png';

const linkClass = ({ isActive }) => (isActive ? 'nav-link active' : 'nav-link');

const NavBar = () => {
  const navigate = useNavigate();
  const { key } = useLocation();
  const barRef = useRef(null);

  // Phone menu: remembers the page visit it was opened on, so going to another
  // page (also with the Back button) closes it.
  const [openedOn, setOpenedOn] = useState(null);
  const isOpen = openedOn === key;
  const close = () => setOpenedOn(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setOpenedOn(null);
      barRef.current.querySelector('.nav-bar__toggle').focus();
    };
    const onPointerDown = (event) => {
      if (!barRef.current.contains(event.target)) setOpenedOn(null);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isOpen]);

  const goTo = (path) => {
    close();
    navigate(path);
  };

  return (
    <div ref={barRef} className={isOpen ? 'nav-bar is-open' : 'nav-bar'}>
      <div className="my_logo">
        <NavLink to="/" onClick={close}>
          <img className="logo" src={logo} alt="Thirsty Lion" />
        </NavLink>
      </div>

      {/* Only shown on small screens */}
      <button
        type="button"
        className="nav-bar__toggle"
        aria-label={isOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={isOpen}
        aria-controls="nav-bar-menu"
        onClick={() => setOpenedOn(isOpen ? null : key)}
      >
        <span />
        <span />
        <span />
      </button>

      <div id="nav-bar-menu" className="nav-bar__menu">
        <div className="nav-bar__links">
          <NavLink to="/home" className={linkClass} onClick={close}>Home</NavLink>
          <NavLink to="/about" className={linkClass} onClick={close}>About</NavLink>
          <NavLink to="/contact" className={linkClass} onClick={close}>Contact</NavLink>
        </div>
        <div className="nav-bar__buttons">
          <button className="nav-bar__buttons--login" onClick={() => goTo('/auth/login')}>Login</button>
          <button className="nav-bar__buttons--signup" onClick={() => goTo('/auth/signup')}>Sign Up</button>
        </div>
      </div>
    </div>
  );
};

export default NavBar;
