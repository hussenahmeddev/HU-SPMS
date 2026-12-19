import React, { useEffect, useState } from 'react';
import huBuilding from '@/assets/campus/hu-building.jpg';
import huGate from '@/assets/campus/hu-gate.jpg';
import huKalloHall from '@/assets/campus/hu-kallo-hall.jpg';
import huDorms from '@/assets/campus/hu-dorms.jpg';
import huStadium from '@/assets/campus/hu-stadium.jpg';
import huGraduation from '@/assets/campus/hu-graduation.jpg';

export interface CampusSlide {
  src: string;
  label: string;
  caption: string;
}

const CAMPUS_SLIDES: CampusSlide[] = [
  {
    src: huBuilding,
    label: 'Main Campus Complex',
    caption: 'Academic & Administrative Center',
  },
  {
    src: huGate,
    label: 'Haramaya Main Gate',
    caption: 'Historic University Entrance',
  },
  {
    src: huKalloHall,
    label: 'Afran Kallo Hall',
    caption: 'Institutional Assembly & Conference Hub',
  },
  {
    src: huDorms,
    label: 'Student Residence Village',
    caption: 'Main Campus Dormitory Complex',
  },
  {
    src: huStadium,
    label: 'University Main Stadium',
    caption: 'Athletics & Campus Recreation',
  },
  {
    src: huGraduation,
    label: 'Convocation Ceremony',
    caption: 'Academic Excellence & Graduation',
  },
];

const SLIDE_INTERVAL_MS = 7000; // 7 seconds visible per photograph

export const UniversityBackgroundCarousel: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const mediaQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mediaQuery?.matches) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % CAMPUS_SLIDES.length);
    }, SLIDE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, []);

  const currentSlide = CAMPUS_SLIDES[activeIndex];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-screen w-screen overflow-hidden bg-[#0B3657]"
    >
      {CAMPUS_SLIDES.map((slide, idx) => {
        const isActive = idx === activeIndex;
        // Preload first & next image eagerly; lazy-load remaining photographs
        const isNear = idx === 0 || idx === activeIndex || idx === (activeIndex + 1) % CAMPUS_SLIDES.length;

        return (
          <div
            key={slide.label}
            className={`absolute inset-0 transition-opacity duration-[1800ms] ease-in-out ${
              isActive ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <img
              src={slide.src}
              alt=""
              loading={isNear ? 'eager' : 'lazy'}
              decoding="async"
              className={`h-full w-full object-cover object-center ${
                isActive ? 'animate-hu-kenburns' : ''
              }`}
            />
          </div>
        );
      })}

      {/* Deep Haramaya institutional blue gradient scrim for contrast & readability */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#0B3657]/80 via-[#075B91]/60 to-[#0B3657]/85" />

      {/* Subtle ambient decorative glow */}
      <div className="animate-hu-float absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#116FA8]/25 blur-3xl" />
      <div className="animate-hu-float absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-sky-400/15 blur-3xl" />

      {/* Subtle bottom-left campus photo caption + slide indicators (desktop) */}
      <div className="absolute bottom-5 left-6 hidden items-center gap-3 rounded-full border border-white/15 bg-[#0B3657]/55 px-4 py-2 text-xs text-white/90 backdrop-blur-md lg:flex">
        <span className="h-2 w-2 rounded-full bg-sky-300" />
        <span className="font-semibold">{currentSlide.label}</span>
        <span className="text-white/60">· {currentSlide.caption}</span>
        <div className="ml-2 flex items-center gap-1">
          {CAMPUS_SLIDES.map((s, i) => (
            <span
              key={s.label}
              className={`h-1.5 rounded-full transition-all duration-500 ${
                i === activeIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/40'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
