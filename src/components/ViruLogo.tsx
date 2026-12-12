interface ViruLogoProps {
  sizeClass?: string;
}

export function ViruLogo({ sizeClass = "w-[46px] h-[46px]" }: ViruLogoProps) {
  return (
    <div
      className={`${sizeClass} shrink-0 flex items-center justify-center`}
      aria-label="Logotipo de Virú Business"
    >
      <img
        src="/assets/logo-viru-symbol.png?v=2"
        alt="Virú Business"
        className="w-full h-full object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
      />
    </div>
  );
}
