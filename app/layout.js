import "./globals.css";
export const metadata = { title: "AutoOps Commander", description: "Autonomous incident response agent" };
export default function RootLayout({ children }) {
  return (<html lang="en"><body>{children}</body></html>);
}
