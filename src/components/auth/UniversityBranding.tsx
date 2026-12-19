import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { ENV } from '@/config/env';
import huLogo from '@/assets/hu-logo.jpg';

const MOTTO_WORDS = ['"Building', 'the', 'Basis', 'for', 'Development."'];

export const AnimatedUniversityMotto: React.FC = () => {
  return (
    <div className="mt-2 text-center">
      <div className="inline-flex flex-col items-center">
        <p
          aria-label="Building the Basis for Development."
          className="text-sm font-bold tracking-wide text-[#075B91] sm:text-base"
        >
          {MOTTO_WORDS.map((word, idx) => (
            <span
              key={`${word}-${idx}`}
              style={{ animationDelay: `${120 + idx * 95}ms` }}
              className="animate-hu-word mr-1.5 last:mr-0"
            >
              {word}
            </span>
          ))}
        </p>
        <span className="mt-1 h-0.5 w-16 rounded-full bg-gradient-to-r from-[#075B91] via-[#116FA8] to-sky-400" />
      </div>
    </div>
  );
};

export const UniversityBranding: React.FC = () => {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative">
        <div className="absolute -inset-1 rounded-full bg-gradient-to-tr from-[#075B91]/30 to-sky-300/40 blur-sm" />
        <img
          src={huLogo}
          alt="Haramaya University Official Logo"
          className="relative h-14 w-14 rounded-full border-2 border-[#075B91]/20 bg-white object-cover p-0.5 shadow-md"
        />
      </div>

      <p className="mt-2 text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#075B91]">
        HARAMAYA UNIVERSITY
      </p>
      <div className="mt-0.5 flex items-center gap-2">
        <h1 className="text-xl font-extrabold tracking-tight text-[#0B3657] sm:text-2xl">
          HU-SPMS
        </h1>
        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-[#F3F7FA] px-2 py-0.5 text-[10px] font-bold text-[#075B91]">
          <ShieldCheck className="h-3 w-3" />
          Official Portal
        </span>
      </div>

      <AnimatedUniversityMotto />

      <p className="mt-1.5 max-w-sm text-[11px] leading-snug text-[#64748B]">
        Strategic Planning, Performance Monitoring, Evaluation &amp; Decision Support System
      </p>
    </div>
  );
};

export const LoginFooter: React.FC = () => {
  return (
    <footer className="mt-4 flex flex-col items-center justify-between gap-1.5 border-t border-slate-100 pt-3 text-center text-[10px] text-[#64748B] sm:flex-row sm:text-left">
      <span>
        &copy; {new Date().getFullYear()} Haramaya University · Strategic Planning &amp; Development Office
      </span>
      <span className="inline-flex items-center gap-1.5 font-medium text-[#075B91]">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            ENV.USE_MOCK_API ? 'bg-amber-500' : 'bg-[#16A36A]'
          }`}
        />
        {ENV.USE_MOCK_API ? 'Dev Adapter Mode' : 'Live API Connected'}
      </span>
    </footer>
  );
};
