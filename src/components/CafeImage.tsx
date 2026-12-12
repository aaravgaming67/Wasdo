import { useState } from 'react';
import { Monitor } from 'lucide-react';

interface CafeImageProps {
  src?: string;
  alt: string;
  cafeName: string;
  location: string;
  className?: string;
}

export function CafeImage({
  src,
  alt,
  cafeName,
  location,
  className = 'w-full aspect-[4/3]',
}: CafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} bg-[#F8F9FA] border-b border-[#E5E7EB] flex flex-col items-center justify-center p-6 text-center select-none`}
        aria-label={alt}
      >
        <div className="w-11 h-11 rounded-xl border border-[#E5E7EB] bg-white flex items-center justify-center mb-3 text-[#111827]">
          <Monitor className="w-5 h-5" strokeWidth={1.75} />
        </div>
        <p className="font-semibold text-sm text-[#111827] tracking-tight">{cafeName}</p>
        <p className="text-xs text-[#6B7280] mt-0.5">{location}</p>
      </div>
    );
  }

  return (
    <div className={`${className} overflow-hidden bg-[#F8F9FA]`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
      />
    </div>
  );
}
