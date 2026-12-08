interface ViruLogoProps {
  sizeClass?: string;
}

export function ViruLogo({ sizeClass = "w-[46px] h-[46px]" }: ViruLogoProps) {
  return (
    <div
      className={`${sizeClass} shrink-0 rounded-[14px] bg-white p-[5px] border border-[#334155] shadow-sm flex items-center justify-center`}
      aria-label="Logotipo de Virú Business"
    >
      <img
        src="/assets/logo-viru-symbol.png"
        alt="Virú Business"
        className="w-full h-full object-contain"
      />
    </div>
  );
}
