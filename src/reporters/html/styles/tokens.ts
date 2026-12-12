export const TOKENS_AND_LAYOUT_CSS: string = `
:root {
  color-scheme: light;
  --background: 0 0% 100%;
  --foreground: 240 10% 3.9%;
  --card: 0 0% 100%;
  --card-foreground: 240 10% 3.9%;
  --popover: 0 0% 100%;
  --popover-foreground: 240 10% 3.9%;
  --primary: 240 5.9% 10%;
  --primary-foreground: 0 0% 98%;
  --secondary: 240 4.8% 95.9%;
  --secondary-foreground: 240 5.9% 10%;
  --muted: 240 4.8% 95.9%;
  --muted-foreground: 240 3.8% 46.1%;
  --accent: 240 4.8% 95.9%;
  --accent-foreground: 240 5.9% 10%;
  --border: 240 5.9% 90%;
  --input: 240 5.9% 90%;
  --ring: 240 5.9% 10%;
  --destructive: 0 84.2% 60.2%;
  --destructive-foreground: 0 0% 98%;
  --destructive-soft: 0 86% 97%;
  --destructive-border: 0 93% 89%;
  --warning: 32 95% 44%;
  --warning-soft: 48 96% 96%;
  --warning-border: 45 93% 84%;
  --success: 142 76% 36%;
  --success-soft: 138 76% 96%;
  --success-border: 141 79% 85%;
  --brand: 240 5.9% 10%;
  --brand-soft: 240 4.8% 95.9%;
  --cyan: 188 86% 43%;
  --violet: 262 83% 58%;
  --blue: 221 83% 53%;

  --radius: 0.5rem;
  --radius-sm: calc(var(--radius) - 2px);
  --radius-lg: 0.75rem;
  --shadow-xs: 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --shadow-sm: 0 1px 3px 0 rgb(0 0 0 / 0.08), 0 1px 2px -1px rgb(0 0 0 / 0.06);
  --font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --font-heading: var(--font-sans);
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
}

html[data-theme="dark"] {
  color-scheme: dark;
  --background: 240 10% 3.9%;
  --foreground: 0 0% 98%;
  --card: 240 10% 5.5%;
  --card-foreground: 0 0% 98%;
  --popover: 240 10% 5.5%;
  --popover-foreground: 0 0% 98%;
  --primary: 0 0% 98%;
  --primary-foreground: 240 5.9% 10%;
  --secondary: 240 3.7% 15.9%;
  --secondary-foreground: 0 0% 98%;
  --muted: 240 3.7% 15.9%;
  --muted-foreground: 240 5% 64.9%;
  --accent: 240 3.7% 15.9%;
  --accent-foreground: 0 0% 98%;
  --border: 240 3.7% 15.9%;
  --input: 240 3.7% 15.9%;
  --ring: 240 4.9% 83.9%;
  --destructive: 0 84% 65%;
  --destructive-foreground: 0 0% 98%;
  --destructive-soft: 0 48% 12%;
  --destructive-border: 0 48% 24%;
  --warning: 38 92% 60%;
  --warning-soft: 38 50% 12%;
  --warning-border: 38 48% 24%;
  --success: 142 71% 52%;
  --success-soft: 142 42% 11%;
  --success-border: 142 40% 24%;
  --brand: 0 0% 98%;
  --brand-soft: 240 3.7% 15.9%;
  --cyan: 188 86% 58%;
  --violet: 262 83% 72%;
  --blue: 217 91% 68%;
  --shadow-xs: 0 1px 2px 0 rgb(0 0 0 / 0.35);
  --shadow-sm: 0 1px 3px 0 rgb(0 0 0 / 0.45), 0 1px 2px -1px rgb(0 0 0 / 0.35);
}

* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  min-height: 100vh;
  font: 14px/1.5 var(--font-sans);
  color: hsl(var(--foreground));
  background: hsl(var(--background));
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  font-feature-settings: "rlig" 1, "calt" 1;
}
button, input, select { font: inherit; color: inherit; }
a { color: inherit; }

.page {
  width: min(1120px, calc(100vw - 48px));
  margin: 0 auto;
  padding: 28px 0 72px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 0 20px;
  margin-bottom: 32px;
  border-bottom: 1px solid hsl(var(--border));
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  font-family: var(--font-heading);
  font-weight: 600;
  letter-spacing: -0.02em;
  font-size: 16px;
}
.brand-logo {
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
  display: block;
  border-radius: var(--radius);
  border: 1px solid hsl(var(--border));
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
  background: hsl(var(--muted-foreground) / 0.45);
}

.theme-toggle {
  appearance: none;
  width: 36px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid hsl(var(--input));
  border-radius: var(--radius-sm);
  background: hsl(var(--background));
  color: hsl(var(--foreground));
  box-shadow: var(--shadow-xs);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.theme-toggle:hover {
  background: hsl(var(--accent));
  color: hsl(var(--accent-foreground));
}
.theme-toggle:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px hsl(var(--background)), 0 0 0 4px hsl(var(--ring));
}
.theme-toggle svg {
  width: 16px;
  height: 16px;
}
html[data-theme="dark"] .theme-icon-moon { display: none; }
html:not([data-theme="dark"]) .theme-icon-sun { display: none; }

.hero {
  display: grid;
  gap: 24px;
  margin-bottom: 32px;
}

.eyebrow {
  font-family: var(--font-heading);
  font-size: 12px;
  font-weight: 500;
  color: hsl(var(--muted-foreground));
  letter-spacing: 0.02em;
  margin-bottom: 2px;
}

.hero-copy { display: grid; gap: 10px; }

.hero-title {
  margin: 0;
  font-family: var(--font-heading);
  font-size: 30px;
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.025em;
  color: hsl(var(--foreground));
}
.hero-title.pass { color: hsl(var(--foreground)); }
.hero-title.fail { color: hsl(var(--foreground)); }

.hero-subtitle {
  color: hsl(var(--muted-foreground));
  font-size: 14px;
  line-height: 1.6;
  max-width: 72ch;
}

.status-indicator {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 10px;
  border-radius: 9999px;
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.02em;
  border: 1px solid transparent;
  width: fit-content;
}
.status-indicator.pass {
  background: hsl(var(--success-soft));
  color: hsl(var(--success));
  border-color: hsl(var(--success-border));
}
.status-indicator.warn {
  background: hsl(var(--warning-soft));
  color: hsl(var(--warning));
  border-color: hsl(var(--warning-border));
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
