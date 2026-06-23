import React from 'react'

type HeaderProps = {
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  onSearch: () => void; // 👈 add this to your HeaderProps and pass it from parent
}

function Header({ searchQuery, setSearchQuery, onSearch }: HeaderProps) {
  return (
    <header className="
      bg-[#222227] border-b border-white/[0.07] rounded-xl  shrink-0
      flex flex-col gap-2 px-4 py-2.5
      sm:flex-row sm:items-center sm:h-14 sm:py-0 sm:px-5 sm:gap-4 sm:relative
    ">

      {/* Top row — logo + avatar (mobile only) */}
      <div className="flex items-center justify-between sm:justify-start sm:shrink-0">
        <span className="text-[17px] font-bold tracking-tight ">
          DukaanOps<span className="text-white/35 font-medium">AI</span>
        </span>

        <button
          aria-label="User profile"
          className="sm:hidden w-[30px] h-[30px] rounded-full bg-[#2e2e35] border border-white/10
                     flex items-center justify-center hover:border-white/25 transition-colors duration-150"
        >
          <svg className="w-3.5 h-3.5 text-white/50" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
          </svg>
        </button>
      </div>

      {/* Search — full width mobile, centered desktop */}
      <div className="w-full sm:absolute sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-[800px] sm:px-4">
        <div className="flex items-center gap-2 h-9 px-3 bg-white/[0.05] border border-white/10
                        rounded-[10px] focus-within:border-white/25 focus-within:bg-white/[0.08] transition-colors duration-150">

          {/* Search icon */}
          <svg className="w-3.5 h-3.5 text-white/30 shrink-0" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSearch()}
            placeholder="Search tasks..."
            className="flex-1 bg-transparent border-none outline-none text-[13px] text-white/90 placeholder:text-white/30"
          />

          {/* Clear button — only when there's a query */}
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="text-white/25 hover:text-white/60 transition-colors duration-150 shrink-0"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          )}

          {/* Divider */}
          <div className="w-px h-4 bg-white/10 shrink-0" />

          {/* Search button */}
          <button
            onClick={onSearch}
            aria-label="Run search"
            className="flex items-center gap-1.5 px-2.5 h-6 rounded-md text-[11px] font-medium
                       bg-white text-black hover:bg-white/85 active:scale-95
                       transition-all duration-150 shrink-0"
          >
            Search
          </button>
        </div>
      </div>

      {/* Spacer + Avatar — desktop only */}
      <div className="hidden sm:flex flex-1 justify-end">
        <button
          aria-label="User profile"
          className="w-[30px] h-[30px] rounded-full bg-[#2e2e35] border border-white/10
                     flex items-center justify-center hover:border-white/25 transition-colors duration-150"
        >
          <svg className="w-3.5 h-3.5 text-white/50" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
          </svg>
        </button>
      </div>

    </header>
  )
}

export default Header