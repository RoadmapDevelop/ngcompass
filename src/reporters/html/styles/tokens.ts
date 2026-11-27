export const TOKENS_AND_LAYOUT_CSS: string = `
:root {
  color-scheme: light;
  --background: 0 0% 100%;
  --foreground: 240 10% 3.9%;
  --card: 0 0% 100%;
  --card-foreground: 240 10% 3.9%;
  --muted: 240 4.8% 95.9%;
  --muted-foreground: 240 3.8% 46.1%;
  --border: 240 5.9% 90%;
  --input: 240 5.9% 90%;
  --ring: 240 5.9% 10%;
  --accent: 240 4.8% 95.9%;
  --accent-foreground: 240 5.9% 10%;
  --primary: 224 71% 12%;
  --primary-foreground: 0 0% 98%;
  --destructive: 0 72% 51%;
  --destructive-foreground: 0 0% 98%;
  --destructive-soft: 0 86% 97%;
  --destructive-border: 0 93% 88%;
  --warning: 38 92% 50%;
  --warning-soft: 48 96% 96%;
  --warning-border: 45 93% 85%;
  --success: 142 71% 45%;
  --success-soft: 138 76% 96%;
  --brand: 333 81% 53%;
  --brand-soft: 333 85% 96%;
  --cyan: 188 86% 43%;
  --violet: 262 83% 58%;
  --blue: 217 91% 60%;

  --radius: 0.5rem;
  --radius-lg: 0.75rem;
  --font-sans: "IBM Plex Sans", "Inter Tight", "Inter", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-heading: "Space Grotesk", var(--font-sans);
  --font-mono: "JetBrains Mono", "Cascadia Code", "SFMono-Regular", Consolas, "Liberation Mono", monospace;
}

html[data-theme="dark"] {
  color-scheme: dark;
  --background: 224 31% 7%;
  --foreground: 210 40% 98%;
  --card: 224 28% 10%;
  --card-foreground: 210 40% 98%;
  --muted: 224 24% 15%;
  --muted-foreground: 217 15% 70%;
  --border: 224 20% 20%;
  --input: 224 20% 20%;
  --ring: 188 86% 58%;
  --accent: 224 24% 15%;
  --accent-foreground: 210 40% 98%;
  --primary: 188 86% 58%;
  --primary-foreground: 224 31% 7%;
  --destructive: 0 84% 65%;
  --destructive-foreground: 0 0% 98%;
  --destructive-soft: 0 48% 14%;
  --destructive-border: 0 48% 28%;
  --warning: 42 96% 62%;
  --warning-soft: 38 54% 13%;
  --warning-border: 38 52% 26%;
  --success: 142 71% 55%;
  --success-soft: 142 42% 12%;
  --brand: 333 88% 68%;
  --brand-soft: 333 48% 15%;
  --cyan: 188 86% 58%;
  --violet: 262 83% 72%;
  --blue: 217 91% 70%;
}

* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  min-height: 100vh;
  font: 14px/1.6 var(--font-sans);
  color: hsl(var(--foreground));
  background: hsl(var(--background));
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
button, input { font: inherit; color: inherit; }
a { color: inherit; }

.page {
  width: min(1120px, calc(100vw - 48px));
  margin: 0 auto;
  padding: 36px 0 72px;
}


.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 0 36px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 14px;
  font-family: var(--font-heading);
  font-weight: 700;
  letter-spacing: -0.01em;
  font-size: 18px;
}
.brand-logo {
  width: 56px;
  height: 56px;
  flex: 0 0 auto;
  display: block;
  border-radius: 10px;
  object-fit: cover;
}

.topbar-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  color: hsl(var(--muted-foreground));
  font-size: 13px;
}
.topbar-meta .sep {
  width: 3px; height: 3px; border-radius: 999px;
  background: hsl(var(--muted-foreground) / 0.4);
}

.theme-toggle {
  appearance: none;
  width: 40px;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid hsl(var(--border));
  border-radius: var(--radius);
  background: hsl(var(--card));
  color: hsl(var(--foreground));
  cursor: pointer;
}
.theme-toggle:hover {
  border-color: hsl(var(--brand));
  background: hsl(var(--brand-soft));
}
.theme-toggle svg {
  width: 18px;
  height: 18px;
}
html[data-theme="dark"] .theme-icon-moon { display: none; }
html:not([data-theme="dark"]) .theme-icon-sun { display: none; }


.hero {
  display: grid;
  gap: 28px;
  margin-bottom: 48px;
}

.eyebrow {
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 500;
  color: hsl(var(--muted-foreground));
  letter-spacing: 0.01em;
  margin-bottom: 4px;
}

.hero-copy { display: grid; gap: 12px; }

.hero-title {
  margin: 0;
  font-family: var(--font-heading);
  font-size: 32px;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.03em;
  color: hsl(var(--foreground));
}
.hero-title.pass { color: hsl(var(--success)); }
.hero-title.fail { color: hsl(var(--destructive)); }

.hero-subtitle {
  color: hsl(var(--muted-foreground));
  font-size: 15px;
  line-height: 1.6;
  max-width: 72ch;
}

.status-indicator {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  border: 1px solid transparent;
  width: fit-content;
}
.status-indicator.pass {
  background: hsl(var(--success-soft));
  color: hsl(var(--success));
  border-color: hsl(var(--success) / 0.25);
}
.status-indicator.warn {
  background: hsl(var(--warning-soft));
  color: hsl(var(--warning));
  border-color: hsl(var(--warning) / 0.32);
}
.status-indicator.fail {
  background: hsl(var(--destructive-soft));
  color: hsl(var(--destructive));
  border-color: hsl(var(--destructive-border));
}
.status-indicator::before {
  content: '';
  width: 6px; height: 6px; border-radius: 999px;
  background: currentColor;
}

`;
