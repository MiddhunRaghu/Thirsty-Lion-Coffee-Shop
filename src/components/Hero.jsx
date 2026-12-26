import React from 'react';
import CoffeeBig from '../assets/Barista Chillout.png'; // Import the image
import '../cssComponents/Hero.css'; // Import the CSS
import { themed } from '../holiday/theme';

const Hero = () => {
  return (
    <div className="hero-container">
        <div className="hero-overlay">
            <img src={CoffeeBig} alt="Coffee" className="hero-image" />
        </div>

      <div className="hero-content">
        <h1>{themed('Start Your Day with a Perfect Brew', 'Warm Up Your Holidays with a Perfect Brew')}</h1>
        <p>
          {themed(
            'Discover the rich taste of hand-crafted coffee, made just for you.',
            'Hand-crafted coffee with a little Christmas magic in every cup.'
          )}
        </p>
        <a href="#menu" className="hero-btn">Order Now</a>
      </div>

    </div>
    
  );
};

export default Hero;
