import type { CalendarEvent } from '@/types';
import { getEventPriority } from '@/lib/event-priority';
import { getCompanyResearch } from '@/lib/corporate-events';
import { getResearchImportance } from '@/lib/importance-level';
import ImportanceStars from './importance-stars';
import './corporate-event-evidence.css';

export function CorporateStars({event}:{event:CalendarEvent}) {
  const info=event.corporate;
  if(!info)return null;
  return <span className="company-dual-stars" aria-label={`市场传导${info.marketStars}星，行业传导${info.sectorStars}星，满分5星；研究分档，不是概率`}><span className={`importance-market importance-${info.marketStars}`}>市★{info.marketStars}</span><span className={`importance-sector importance-${info.sectorStars}`}>行★{info.sectorStars}</span></span>;
}
export function CorporateEventEvidence({event,referenceDate}:{event:CalendarEvent;referenceDate:string}) {
  const info=event.corporate;
  if(!info)return null;
  const profile=getCompanyResearch(event.symbols[0]||'');
  const priority=getEventPriority(event,referenceDate);
  const importance=getResearchImportance(event,referenceDate);
  const tone=priority.urgency>=90?'urgent':priority.urgency>=65?'near':priority.urgency>0?'planned':'review';
  const scopes={market:'跨市场观察候选',sector:'行业观察候选',company:'公司层面备查'};
  return <section className="company-event-evidence" aria-label="公司事件传导研究">
    <header><h3>影响范围与研究价值</h3><span>{scopes[info.scope]}</span></header>
    <div className="company-research-level" title={importance.description}><span>研究分档</span><ImportanceStars stars={importance.stars} compact/><small>按市场／行业较高星级排序</small></div>
    <div className="company-impact-pair">{([['市场传导',info.marketStars,'跨市场盈利与风险偏好线索'],['行业传导',info.sectorStars,'所属细分产业链的信息价值']] as const).map(([label,stars,note])=><div key={label}><strong>{label}</strong><ImportanceStars stars={stars}/><small>{note}</small></div>)}</div>
    <p className="company-impact-definition">两组星级分别表示编辑研究优先级；分档筛选取两者较高值，行业高星不代表大盘高影响，均不是涨跌方向、收益概率或实际指数权重。</p>
    <div className={`company-impact-urgency ${tone}`}><span>时间紧迫度</span><div role="progressbar" aria-label={`${priority.label}，仅表示时间临近`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={priority.urgency}><i style={{width:`${priority.urgency}%`}}/></div><b>{priority.urgency}/100</b></div><p className="company-impact-distance">{priority.label}</p>
    <h4>具体观察与传导</h4><p>{info.readThrough||profile.readThrough}</p><ul>{event.stages.during.checks.slice(0,3).map(check=><li key={check}>{check}</li>)}</ul>
    <h4>解释边界与反证</h4><p>{info.limits||profile.limits}</p>
  </section>;
}

