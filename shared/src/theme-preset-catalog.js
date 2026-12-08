// Reusable zero-CDN local font stacks (kept DRY; referenced by presets below).
const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
const SERIF = 'Georgia, "Times New Roman", Times, serif'
const MONO = '"JetBrains Mono", "Fira Code", "SF Mono", Consolas, monospace'
const GEOMETRIC = '"Inter", "Helvetica Neue", Arial, sans-serif'
const HUMANIST = '"Segoe UI", "Open Sans", system-ui, sans-serif'

const FONT_STACK = { S: SANS, R: SERIF, M: MONO, G: GEOMETRIC, H: HUMANIST }

// Helper to keep each preset terse while filling the full token contract.
function preset(id, label, category, revealTheme, colors, fonts, radius = 8, spacingScale = 1) {
  return {
    id,
    label,
    category,
    revealTheme,
    tokens: {
      colors,
      fonts: { heading: fonts[0], body: fonts[1] },
      radius,
      spacingScale,
    },
  }
}

function fromSpec(spec) {
  const [id, label, category, revealTheme, fontPair, radius, palette, spacingScale] =
    spec.split('|')
  const [bg, surface, accent, accent2, text, muted] = palette.split(' ')
  return preset(
    id,
    label,
    category,
    revealTheme,
    { bg, surface, accent, accent2, text, muted },
    [FONT_STACK[fontPair[0]], FONT_STACK[fontPair[1]]],
    Number(radius),
    spacingScale ? Number(spacingScale) : 1
  )
}

const PRESET_SPECS = [
  // ── Minimal / clean ──────────────────────────────────────────────────────
  'minimal-white|Minimal White|minimal|white|GG|6|#ffffff #f5f5f7 #0066cc #5599dd #1d1d1f #6e6e73',
  'minimal-dark|Minimal Dark|minimal|black|GG|8|#0a0a0f #1a1a22 #6366f1 #8b5cf6 #ffffff rgba(255,255,255,0.6)',
  'swiss-grid|Swiss Grid|minimal|white|HH|0|#ffffff #eeeeee #e30613 #111111 #111111 #666666',
  'mono-paper|Mono Paper|minimal|simple|MM|2|#fafafa #f0f0f0 #222222 #555555 #1a1a1a #888888',
  'soft-gray|Soft Gray|minimal|simple|SS|6|#f8f9fa #e9ecef #495057 #adb5bd #212529 #868e96',

  // ── Editorial / academic ─────────────────────────────────────────────────
  'editorial-serif|Editorial Serif|editorial|serif|RR|4|#fcfcf9 #f0ede4 #8b2e2e #c4915c #1a1a1a #6b6b6b',
  'academic-paper|Academic Paper|editorial|serif|RR|2|#ffffff #f7f7f5 #003366 #6688aa #222222 #777777',
  'magazine-bold|Magazine Bold|editorial|white|GR|0|#ffffff #1a1a1a #ff2d55 #ffcc00 #111111 #888888',
  'manuscript|Manuscript|editorial|beige|RR|4|#f4ecd8 #e8dcc0 #7b3f00 #a0522d #3a2e1f #8a7a5c',
  'newsprint|Newsprint|editorial|simple|RS|0|#f5f5f0 #e0e0d8 #1a1a1a #8b0000 #1a1a1a #666660',

  // ── Developer / dark code ────────────────────────────────────────────────
  'dracula|Dracula|developer|dracula|MS|8|#282a36 #44475a #bd93f9 #ff79c6 #f8f8f2 #6272a4',
  'tokyo-night|Tokyo Night|developer|night|MS|8|#1a1b26 #24283b #7aa2f7 #bb9af7 #c0caf5 #565f89',
  'nord|Nord|developer|night|SS|6|#2e3440 #3b4252 #88c0d0 #81a1c1 #eceff4 #8a93a5',
  'monokai|Monokai|developer|black|MM|6|#272822 #3e3d32 #a6e22e #f92672 #f8f8f2 #75715e',
  'one-dark|One Dark|developer|black|MS|8|#282c34 #3a3f4b #61afef #c678dd #abb2bf #5c6370',
  'github-dark|GitHub Dark|developer|black|SS|6|#0d1117 #161b22 #58a6ff #3fb950 #c9d1d9 #8b949e',
  'solarized-dark|Solarized Dark|developer|solarized|MS|6|#002b36 #073642 #268bd2 #2aa198 #eee8d5 #586e75',
  'latent|Latent Dark|developer|black|MH|6|#0d1117 #151c26 #f28e2b #3fb6a8 #eef3f8 #8d99a6',

  // ── Corporate / professional ─────────────────────────────────────────────
  'corporate-clean|Corporate Clean|corporate|white|SS|6|#ffffff #f0f4f8 #0052cc #00b8d9 #172b4d #5e6c84',
  'pitch-deck-vc|Pitch Deck VC|corporate|black|GS|10|#0b1437 #16204a #00d4ff #7c4dff #ffffff #8493c4',
  'blueprint|Blueprint|corporate|night|SS|4|#0a2540 #13385e #00b4d8 #90e0ef #e0f4ff #7da3c0',
  'executive-navy|Executive Navy|corporate|night|RS|4|#1b2a4a #26395f #c9a227 #e0c050 #f5f5f5 #9aa6c0',
  'finance-green|Finance Green|corporate|white|SS|6|#ffffff #eef6f0 #0b6e4f #3fae6e #13231b #5c7165',
  'consulting-slate|Consulting Slate|corporate|white|SS|4|#ffffff #eef1f5 #34495e #5d6d7e #1c2833 #7b8a99',
  'datum|Datum CAD|corporate|white|HS|2|#f2f4f3 #e7ebed #c63a2c #1f5aa6 #18212b #5d6974',

  // ── Vibrant / creative ───────────────────────────────────────────────────
  'cyberpunk-neon|Cyberpunk Neon|creative|black|MS|4|#0d0221 #1a0b38 #ff00a0 #00f0ff #f0e9ff #7a5fb0',
  'sunset-warm|Sunset Warm|creative|blood|GS|12|#2b1717 #43201e #ff6b35 #f7c548 #fff3e6 #c79a83',
  'neo-brutalism|Neo Brutalism|creative|white|GG|0|#ffeb3b #ffffff #000000 #ff0000 #000000 #444444',
  'glassmorphism|Glassmorphism|creative|night|GS|16|#1e2a52 rgba(255,255,255,0.1) #a78bfa #f0abfc #f5f3ff #b4b0d4',
  'vaporwave|Vaporwave|creative|black|MS|8|#2d1b4e #3d2766 #ff71ce #01cdfe #fffb96 #b967ff',
  'forest-calm|Forest Calm|creative|moon|RS|10|#1a2f23 #26412f #7cb342 #aed581 #eaf3ea #8fa890',
  'ocean-breeze|Ocean Breeze|creative|white|SS|12|#e0f7fa #b2ebf2 #00838f #26c6da #06343b #4f7e85',
  'coral-pop|Coral Pop|creative|white|GS|14|#fff5f3 #ffe0d9 #ff5252 #ff9e80 #3e1f1a #9c7068',

  // ── Earthy / muted ───────────────────────────────────────────────────────
  'terracotta|Terracotta|earthy|beige|RS|8|#f5ede4 #e8d5c4 #c0613f #8a9b6e #3d2c20 #8a7560',
  'sage-stone|Sage Stone|earthy|beige|SS|6|#f0f0e8 #dde0d0 #6b8e6b #a3b18a #2f3a2f #788578',
  'autumn-rust|Autumn Rust|earthy|blood|RS|6|#2e1d14 #4a2f1f #d2691e #cd853f #f5e6d3 #b89070',
  'clay-warm|Clay Warm|earthy|beige|RR|8|#faf3eb #ecdcc8 #a0522d #deb887 #3a2a1a #8c7355',

  // ── High contrast / bold ─────────────────────────────────────────────────
  'midnight-gold|Midnight Gold|bold|black|RS|4|#0a0a0a #1a1a1a #ffd700 #ffeb99 #ffffff #999999',
  'crimson-dark|Crimson Dark|bold|blood|GS|6|#1a0808 #330f0f #dc143c #ff6b6b #fff0f0 #b08080',
  'electric-violet|Electric Violet|bold|black|GS|8|#13002b #250450 #9d4edd #e0aaff #f3e9ff #9080b0',
  'hi-contrast-mono|Hi-Contrast Mono|bold|black|GG|0|#000000 #1a1a1a #ffffff #cccccc #ffffff #888888',
]

const THEME_PRESETS = PRESET_SPECS.map(fromSpec)

module.exports = {
  SANS,
  SERIF,
  MONO,
  GEOMETRIC,
  HUMANIST,
  preset,
  THEME_PRESETS,
}
