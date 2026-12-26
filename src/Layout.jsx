// src/components/Layout.jsx
import NavBar from './components/NavBar';
import Footer from './components/Footer';
import HolidayDecor from './holiday/HolidayDecor';
import FooterScene from './holiday/FooterScene';
import { HOLIDAY_THEME } from './holiday/theme';
import { Outlet } from 'react-router-dom';

const Layout = () => {
  return (
    <>
      {HOLIDAY_THEME && <HolidayDecor />}
      <NavBar />
      <Outlet />
      <Footer />
      {HOLIDAY_THEME && <FooterScene />}
    </>
  );
};

export default Layout;
