'use client';

import { useEffect, useState } from 'react';

type ReadingSize = 'standard' | 'large' | 'xlarge';
export type EyeTheme = 'charcoal' | 'paper' | 'mist';

const SIZE_KEY = 'icmf-reading-size-v1';
const THEME_KEY = 'icmf-eye-theme-v1';

const THEMES: { id: EyeTheme; label: string; title: string }[] = [
  { id: 'charcoal', label: '深炭', title: '深炭暗夜护眼（类 TradingView 低对比深灰，消除宽屏白光）' },
  { id: 'paper', label: '暖纸', title: '暖砂纸感护眼（类 Claude / 电子纸暖米灰，无纯白反光）' },
  { id: 'mist', label: '雾灰', title: '柔和雾灰护眼（类 macOS 低亮度冷雾灰，低饱和莫兰迪色）' },
];

export default function DisplayControls() {
  const [size, setSize] = useState<ReadingSize>('large');
  const [theme, setTheme] = useState<EyeTheme>('charcoal');

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlTheme = params.get('theme') as EyeTheme | null;
      if (urlTheme === 'charcoal' || urlTheme === 'paper' || urlTheme === 'mist') {
        setTheme(urlTheme);
      } else {
        const storedTheme = localStorage.getItem(THEME_KEY) as EyeTheme | null;
        if (storedTheme === 'charcoal' || storedTheme === 'paper' || storedTheme === 'mist') {
          setTheme(storedTheme);
        }
      }
      const storedSize = localStorage.getItem(SIZE_KEY) as ReadingSize | null;
      if (storedSize === 'standard' || storedSize === 'large' || storedSize === 'xlarge') {
        setSize(storedSize);
      }
    } catch {
      // Ignore storage access errors in restricted privacy modes
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.readingSize = size;
  }, [size]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const selectTheme = (next: EyeTheme) => {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Optional preference persistence
    }
  };

  return (
    <div className="ft-display-bar">
      <div className="ft-theme-switcher" role="radiogroup" aria-label="护眼配色切换">
        {THEMES.map(item => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={theme === item.id}
            className={`ft-theme-btn ${theme === item.id ? 'is-active' : ''}`}
            title={item.title}
            onClick={() => selectTheme(item.id)}
          >
            <i className={`ft-theme-swatch swatch-${item.id}`} aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <label className="display-controls">
        <span>字号</span>
        <select
          aria-label="界面字号"
          value={size}
          onChange={event => {
            const next = event.target.value as ReadingSize;
            setSize(next);
            try {
              localStorage.setItem(SIZE_KEY, next);
            } catch {
              // Optional display preference only
            }
          }}
        >
          <option value="standard">紧凑</option>
          <option value="large">标准</option>
          <option value="xlarge">大字</option>
        </select>
      </label>
    </div>
  );
}
