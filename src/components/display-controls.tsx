'use client';
import { useEffect, useState } from 'react';
type ReadingSize = 'standard' | 'large' | 'xlarge';
const KEY = 'icmf-reading-size-v1';
export default function DisplayControls() {
  const [size, setSize] = useState<ReadingSize>('large');
  useEffect(() => {
    try { const stored = localStorage.getItem(KEY); if (stored === 'standard' || stored === 'large' || stored === 'xlarge') setSize(stored); } catch { /* The current page still supports size changes. */ }
  }, []);
  useEffect(() => { document.documentElement.dataset.readingSize = size; }, [size]);
  return <label className="display-controls"><span>字号</span><select aria-label="界面字号" value={size} onChange={event => { const next = event.target.value as ReadingSize; setSize(next); try { localStorage.setItem(KEY, next); } catch { /* Optional display preference only. */ } }}><option value="standard">标准</option><option value="large">大字</option><option value="xlarge">特大</option></select></label>;
}
