import "./font-face.css";
import type { Metadata } from 'next';
import './globals.css';
import './enhancements.css';
import './readability.css';
import './calendar-layout.css';
import './light-workspace.css';
import './wide-calendar.css';
import './corporate-monitor.css';
import './semantic-theme.css';
import './fintech-redesign.css';
export const metadata: Metadata = {
  title: 'ICMF · 美股重点事件、高管增持与常规盘温度投研台',
  description: '聚焦美股核心标的（ANT / SPCX / TSLA 等）重大事件监测、SEC Form 4 高管公开市场增持、FRED 宏观实值与常规盘五因子温度研究。',
};
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) { return <html lang="zh-CN" data-reading-size="large" data-theme="charcoal"><body>{children}</body></html>; }

