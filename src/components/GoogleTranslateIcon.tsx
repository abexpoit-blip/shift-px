import type { SVGProps } from "react";

export function GoogleTranslateIcon({ className = "h-5 w-5", ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" {...props}>
      {/* Back right slate/gray tile */}
      <rect x="9" y="6" width="13" height="15" rx="2.5" fill="#E2E8F0" />
      <path d="M12.5 11.2h6.5M15.75 9.8v1.4M17.2 11.2c-.4 2.1-1.7 3.8-3.5 4.8M14.3 13.4c.7 1 1.7 1.9 3 2.5" stroke="#475569" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      {/* Front left Google blue tile */}
      <rect x="2" y="3" width="13" height="15" rx="2.5" fill="#4285F4" />
      {/* Green/Yellow accent fold */}
      <path d="M10.5 18L15 18L12.2 20.5Z" fill="#34A853" />
      {/* Crisp white 'G' glyph */}
      <path
        d="M11.1 10.6c0-.32-.03-.62-.08-.9H8.5v1.7h1.45c-.06.34-.25.63-.53.83v.98h.86c.5-.46.82-1.15.82-2.61z"
        fill="#FFFFFF"
      />
      <path
        d="M8.5 13.8c.73 0 1.35-.24 1.8-.65l-.86-.68c-.24.16-.55.26-.94.26-.72 0-1.33-.49-1.55-1.15h-.89v.7c.44.89 1.36 1.52 2.44 1.52z"
        fill="#FBBC05"
      />
      <path
        d="M6.95 11.58a1.9 1.9 0 0 1 0-1.16v-.7h-.89a3.1 3.1 0 0 0 0 2.56l.89-.7z"
        fill="#EA4335"
      />
      <path
        d="M8.5 8.77c.4 0 .76.14 1.04.41l.78-.78A2.72 2.72 0 0 0 8.5 7.7c-1.08 0-2 .63-2.44 1.52l.89.7c.22-.66.83-1.15 1.55-1.15z"
        fill="#FFFFFF"
      />
    </svg>
  );
}
