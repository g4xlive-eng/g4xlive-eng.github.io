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
export const metadata: Metadata = { title: 'ICMF · 事件、温度与复盘工作台', description: '在线查看事件日历、资产温度研究与事件后证据复盘。' };
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) { return <html lang="zh-CN" data-reading-size="large"><body>{children}</body></html>; }

